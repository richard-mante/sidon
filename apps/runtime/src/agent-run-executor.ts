import type {
  AgentAssignmentRecord,
  AgentCapabilityProfile,
  AgentRunRecord,
  PolicyActionRequest,
  ModelProfile
} from "@sidon/contracts";
import { getAgentProfile } from "./agent-registry.js";
import { getAgentAssignment } from "./agent-execution-store.js";
import { getOperation, type StoredOperation } from "./operation-store.js";
import {
  AgentRunWorkerError,
  claimAgentRun,
  heartbeatAgentRunLease,
  interruptAgentRunLease,
  recordAgentRunCheckpoint,
  submitAgentRunForVerification,
  type AgentRunCheckpoint,
  type AgentRunLease
} from "./agent-run-worker.js";
import { listQueuedAgentRuns } from "./agent-run-store.js";
import { getModelProfileVersion } from "./model-hub-store.js";
import Database from "better-sqlite3";

export type AgentToolInvocationInput = {
  request: Omit<PolicyActionRequest, "payloadDigest">;
  payload: unknown;
  authorizationIdempotencyKey: string;
  invocationIdempotencyKey: string;
  approvalId?: string;
};

export type AgentToolInvoker = (lease: AgentRunLease, input: AgentToolInvocationInput) => Promise<unknown>;

export type AgentRunExecutionContext = {
  run: AgentRunRecord;
  assignment: AgentAssignmentRecord;
  agent: AgentCapabilityProfile;
  operation: StoredOperation;
  modelProfile: ModelProfile | null;
  lease: AgentRunLease;
  signal: AbortSignal;
  invokeTool: (input: AgentToolInvocationInput) => Promise<unknown>;
  checkpoint: (payload: Record<string, unknown>) => Omit<AgentRunCheckpoint, "payload">;
  resumeCheckpoint?: AgentRunCheckpoint;
};

export type AgentRunExecutionResult = {
  summary: string;
  evidenceRefs: string[];
};

export type AgentRunExecutor = (
  context: AgentRunExecutionContext
) => Promise<AgentRunExecutionResult>;

export type AgentRunWorkerTickResult =
  | { state: "idle"; skipped: Array<{ runId: string; code: string }> }
  | { state: "verifying"; runId: string; evidenceCount: number }
  | { state: "interrupted" | "cancelled"; runId: string; code: string };

function errorCode(error: unknown): string {
  if (error instanceof AgentRunWorkerError) return error.code;
  if (error && typeof error === "object" && "code" in error &&
      typeof (error as { code?: unknown }).code === "string") {
    return (error as { code: string }).code.slice(0, 128);
  }
  return "AGENT_EXECUTOR_FAILED";
}

/** Claims one queued run, renews its lease, and submits evidence for independent verification. */
export async function runNextQueuedAgentRun(
  db: Database.Database,
  input: {
    workerId: string;
    leaseSeconds?: number;
    queueLimit?: number;
    heartbeatIntervalMs?: number;
    signal?: AbortSignal;
    execute: AgentRunExecutor;
    invokeTool: AgentToolInvoker;
    supportedTaskTypes?: AgentRunRecord["taskType"][];
    requirePinnedModelProfile?: boolean;
  }
): Promise<AgentRunWorkerTickResult> {
  const leaseSeconds = input.leaseSeconds ?? 30;
  const queue = listQueuedAgentRuns(db, input.queueLimit ?? 20, {
    ...(input.supportedTaskTypes ? { taskTypes: input.supportedTaskTypes } : {}),
    ...(input.requirePinnedModelProfile ? { requirePinnedModelProfile: true } : {})
  });
  const skipped: Array<{ runId: string; code: string }> = [];

  for (const candidate of queue) {
    if (input.supportedTaskTypes && !input.supportedTaskTypes.includes(candidate.taskType)) {
      skipped.push({ runId: candidate.id, code: "AGENT_TASK_UNSUPPORTED" });
      continue;
    }
    if (input.requirePinnedModelProfile &&
        (!candidate.modelProfileId || !candidate.modelProfileVersion)) {
      skipped.push({ runId: candidate.id, code: "AGENT_MODEL_PROFILE_UNAVAILABLE" });
      continue;
    }
    let lease: AgentRunLease;
    try {
      lease = claimAgentRun(db, {
        runId: candidate.id,
        scope: candidate.scope,
        workerId: input.workerId,
        leaseSeconds
      });
    } catch (error) {
      skipped.push({ runId: candidate.id, code: errorCode(error) });
      continue;
    }

    const assignment = getAgentAssignment(db, lease.run.assignmentId);
    const registered = assignment
      ? getAgentProfile(db, assignment.agentId, assignment.profileVersion)
      : null;
    const operation = assignment ? getOperation(db, assignment.operationId) : null;
    if (!assignment || !registered || registered.currentLifecycle !== "active" ||
        !operation || operation.status !== "running") {
      try {
        interruptAgentRunLease(db, {
          runId: lease.run.id,
          workerId: lease.workerId,
          leaseToken: lease.leaseToken,
          reason: "The approved assignment, active agent profile or linked operation became unavailable after the run was claimed."
        });
      } catch {
        // Expired leases are reconciled by the normal recovery path.
      }
      return { state: "interrupted", runId: lease.run.id, code: "EXECUTION_CONTEXT_UNAVAILABLE" };
    }

    const controller = new AbortController();
    const externalAbort = () => controller.abort(input.signal?.reason);
    if (input.signal?.aborted) controller.abort(input.signal.reason);
    else input.signal?.addEventListener("abort", externalAbort, { once: true });
    let heartbeatFailure: unknown;
    const maximumDurationMs = assignment.limits.maxDurationSeconds * 1000;
    const heartbeatIntervalMs = input.heartbeatIntervalMs ??
      Math.max(250, Math.min(10_000, Math.floor(Math.min(leaseSeconds * 1000, maximumDurationMs) / 3)));
    if (!Number.isInteger(heartbeatIntervalMs) || heartbeatIntervalMs < 100 ||
        heartbeatIntervalMs > 60_000) {
      interruptAgentRunLease(db, {
        runId: lease.run.id,
        workerId: lease.workerId,
        leaseToken: lease.leaseToken,
        reason: "The worker heartbeat interval was outside the supported range."
      });
      input.signal?.removeEventListener("abort", externalAbort);
      throw new AgentRunWorkerError("INVALID_HEARTBEAT_INTERVAL", "The worker heartbeat interval must be between 100 and 60000 milliseconds.");
    }

    const heartbeat = setInterval(() => {
      try {
        heartbeatAgentRunLease(db, {
          runId: lease.run.id,
          workerId: lease.workerId,
          leaseToken: lease.leaseToken,
          leaseSeconds
        });
      } catch (error) {
        heartbeatFailure = error;
        controller.abort(error);
      }
    }, heartbeatIntervalMs);
    heartbeat.unref?.();

    let execution: Promise<AgentRunExecutionResult> | undefined;
    try {
      execution = input.execute({
        run: lease.run,
        assignment,
        agent: registered.profile,
        operation,
        modelProfile: lease.run.modelProfileId && lease.run.modelProfileVersion
          ? getModelProfileVersion(db, lease.run.modelProfileId, lease.run.modelProfileVersion)
          : null,
        lease,
        signal: controller.signal,
        invokeTool: toolInput => input.invokeTool(lease, toolInput),
        ...(lease.resumeCheckpoint ? { resumeCheckpoint: lease.resumeCheckpoint } : {}),
        checkpoint: payload => recordAgentRunCheckpoint(db, {
          runId: lease.run.id,
          workerId: lease.workerId,
          leaseToken: lease.leaseToken,
          payload
        })
      });
      const aborted = new Promise<never>((_, reject) => {
        const rejectAbort = () => reject(
          heartbeatFailure ?? controller.signal.reason ?? new Error("Agent worker was stopped.")
        );
        if (controller.signal.aborted) rejectAbort();
        else controller.signal.addEventListener("abort", rejectAbort, { once: true });
      });
      const result = await Promise.race([execution, aborted]);
      if (heartbeatFailure) throw heartbeatFailure;
      const handoff = submitAgentRunForVerification(db, {
        runId: lease.run.id,
        workerId: lease.workerId,
        leaseToken: lease.leaseToken,
        summary: result.summary,
        evidenceRefs: result.evidenceRefs
      });
      return { state: "verifying", runId: handoff.runId, evidenceCount: handoff.evidenceCount };
    } catch (error) {
      if (controller.signal.aborted && execution) {
        // Executors must honor AbortSignal. Await their unwind before the runtime
        // closes the database or releases native broker resources.
        await execution.catch(() => undefined);
      }
      const code = errorCode(error);
      let terminalStatus: AgentRunRecord["status"] = "interrupted";
      try {
        const finalized = interruptAgentRunLease(db, {
          runId: lease.run.id,
          workerId: lease.workerId,
          leaseToken: lease.leaseToken,
          reason: `Agent executor stopped safely (${code}). Automatic retry is disabled; reconcile any uncertain tool receipts before resuming.`
        });
        terminalStatus = finalized.status;
      } catch {
        // Expired leases are deliberately left to crash recovery.
      }
      return { state: terminalStatus === "cancelled" ? "cancelled" : "interrupted", runId: lease.run.id, code };
    } finally {
      clearInterval(heartbeat);
      input.signal?.removeEventListener("abort", externalAbort);
    }
  }

  return { state: "idle", skipped };
}
