import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { chmodSync, existsSync, unlinkSync } from "node:fs";
import { createServer, type Server, type Socket } from "node:net";
import Database from "better-sqlite3";
import { z } from "zod";
import {
  MAX_FRAME_BYTES,
  agentCreateCommandSchema,
  agentGetCommandSchema,
  agentListCommandSchema,
  agentAssignmentCreateCommandSchema,
  agentAssignmentDecisionCommandSchema,
  agentAssignmentListCommandSchema,
  agentAssignmentIdCommandSchema,
  agentRunCreateCommandSchema,
  agentRunListCommandSchema,
  agentRunIdCommandSchema,
  operationCreateCommandSchema,
  operationListCommandSchema,
  operationIdCommandSchema,
  operationClassificationCommandSchema,
  operationTransitionCommandSchema,
  procedureCreateCommandSchema,
  procedureListCommandSchema,
  procedureIdCommandSchema,
  procedureReviewCommandSchema,
  procedureLifecycleCommandSchema,
  procedurePublicationRequestCommandSchema,
  procedurePublicationDecisionCommandSchema,
  procedurePublicationRequestsListCommandSchema,
  identityBootstrapSchema,
  identityLoginSchema,
  identityCreateSchema,
  identityStatusChangeSchema,
  identityCredentialResetSchema,
  identitySessionRevokeSchema,
  identityPasswordChangeSchema,
  conversationCreateCommandSchema,
  conversationListCommandSchema,
  conversationIdCommandSchema,
  conversationMessagesListCommandSchema,
  conversationMessageCreateCommandSchema,
  conversationReplyCommandSchema,
  knowledgeDocumentCreateCommandSchema,
  knowledgeSourcesListCommandSchema,
  knowledgeDocumentIdCommandSchema,
  knowledgeDocumentsListCommandSchema,
  knowledgeSearchCommandSchema,
  knowledgeEntityCreateCommandSchema,
  knowledgeEntitiesListCommandSchema,
  knowledgeClaimCreateCommandSchema,
  knowledgeClaimReviewCommandSchema,
  knowledgeClaimsListCommandSchema,
  knowledgeGraphQueryCommandSchema,
  nvidiaEmbeddingsCommandSchema,
  nvidiaRerankCommandSchema,
  nvidiaParseDocumentPageCommandSchema,
  nvidiaImageAnalysisCommandSchema,
  nvidiaContentSafetyCommandSchema,
  nvidiaStructuredPredictionCommandSchema,
  nvidiaPiiDetectionCommandSchema,
  nvidiaIsingCalibrationCommandSchema,
  nvidiaBnrEnhanceCommandSchema,
  PROTOCOL_VERSION,
  organizationCreateSchema,
  projectCreateSchema,
  projectListSchema,
  scopeMembershipChangeSchema,
  taskCreateSchema,
  taskListSchema,
  workspaceTaskCreateSchema,
  workspaceTaskListSchema,
  workspaceTaskStatusSchema,
  workspaceConversationCreateCommandSchema,
  workspaceConversationListCommandSchema,
  workspaceConversationMessagesListCommandSchema,
  workspaceConversationMessageCreateCommandSchema,
  workspaceConversationReplyCommandSchema,
  workspaceKnowledgeDocumentCreateCommandSchema,
  workspaceKnowledgeDocumentsListCommandSchema,
  workspaceKnowledgeSourcesListCommandSchema,
  workspaceKnowledgeSearchCommandSchema,
  workspaceKnowledgeEntityCreateCommandSchema,
  workspaceKnowledgeEntityListCommandSchema,
  workspaceKnowledgeClaimCreateCommandSchema,
  workspaceKnowledgeClaimReviewCommandSchema,
  workspaceKnowledgeClaimListCommandSchema,
  workspaceKnowledgeGraphQueryCommandSchema,
  workspaceTaskUpdateSchema,
  ventureCreateSchema,
  workspaceCreateSchema,
  personalWorkspaceCreateSchema,
  workspaceRoleChangeSchema,
  workspaceInvitationCreateSchema,
  workspaceInvitationListSchema,
  workspaceInvitationRevokeSchema,
  workspaceInvitationAcceptSchema,
  workspaceAccessGetSchema,
  workspaceMemberListSchema,
  workspaceMemberRemoveSchema,
  workspaceOwnerTransferCreateSchema,
  workspaceOwnerTransferListSchema,
  workspaceOwnerTransferAcceptSchema,
  workspaceOwnerTransferCancelSchema,
  type AgentRunRecord,
  type PolicyActionRequest,
  type RuntimeRequest,
  type RuntimeResponse,
  type Task,
  type WorkspaceTask
} from "@sidon/contracts";
import { classifyOperation, createOperation, getOperation, listOperationEvents, listOperationTransitions, listOperations, OperationTransitionError, transitionOperation } from "./operation-store.js";
import { getProcedureVersion, listProcedureLifecycleEvents, listProcedureReviews, listProcedureVersions, ProcedureRegistryError, recordProcedureReview, registerProcedureVersion, transitionProcedureLifecycle, createProcedurePublicationRequest, listPendingProcedurePublicationRequests, decideProcedurePublication, listProcedurePublicationEvents } from "./procedure-registry.js";
import {
  assertScopeAccess,
  assertOrganizationAccess,
  createOrganization,
  createWorkspaceWithVenture,
  createVenture,
  listAccessibleScopeDetails,
  resolveDefaultScope,
  OrganizationStoreError,
  setScopeMembership
} from "./organization-store.js";
import { createRuntimePrincipal, type RuntimePrincipal } from "./principal.js";
import { createProject, listProjects, ProjectStoreError } from "./project-store.js";
import { createPermissionGrant, revokePermissionGrant, PolicyStoreError } from "./policy-store.js";
import { assertWorkspacePermission, getWorkspaceRole, listWorkspacePermissions, recordWorkspaceRole, WorkspaceAuthorizationError, type WorkspacePermission } from "./workspace-authorization.js";
import { acceptWorkspaceInvitation, createWorkspaceInvitation, listWorkspaceInvitations, revokeWorkspaceInvitation, WorkspaceInvitationError } from "./workspace-invitation-store.js";
import { listWorkspaceMembers, removeWorkspaceMember, WorkspaceMembershipError } from "./workspace-membership-store.js";
import { acceptWorkspaceOwnerTransfer, cancelWorkspaceOwnerTransfer, createWorkspaceOwnerTransfer, listWorkspaceOwnerTransfers, WorkspaceOwnerTransferError } from "./workspace-owner-transfer-store.js";
import { activateAgentProfile, evaluateAgentProfile, getAgentProfile, listAgentProfiles, registerAgentProfile, RegistryError } from "./agent-registry.js";
import { AgentExecutionError, createAgentAssignment, decideAgentAssignment, getAgentAssignment, listAgentAssignmentEvents, listAgentAssignments } from "./agent-execution-store.js";
import { createAgentRun, getAgentRun, listAgentRunEvents, listAgentRuns } from "./agent-run-store.js";
import { openRuntimeDatabase } from "./database.js";
import { authorizeRepositoryInventory, authorizeRepositoryRead, evaluateAndRecordToolAuthorization, recoverInterruptedToolInvocations, ToolAuthorizationError } from "./tool-invocation-broker.js";
import { AgentRunWorkerError, assertAgentRunLeaseForInvocation, recordAgentRunVerification, recoverExpiredAgentRunLeases, requestAgentRunCancellation, resumeInterruptedAgentRun, type AgentRunLease } from "./agent-run-worker.js";
import { runNextQueuedAgentRun, type AgentRunExecutor } from "./agent-run-executor.js";

import { createRepositoryBrokerClient, type RepositoryBrokerClient } from "./repository-broker-client.js";
import { dispatchAuthorizedToolInvocation, ToolAdapterRegistry } from "./tool-adapter-registry.js";
import { registerRepositoryReadAdapter } from "./repository-read-adapter.js";
import { registerRepositoryInventoryAdapter } from "./repository-inventory-adapter.js";
import { createWorkspaceTask, listWorkspaceTasks, recordTaskStatusEvent, setWorkspaceTaskStatus, updateWorkspaceTask } from "./task-store.js";
import { createPersonalWorkspace, getWorkspaceMembership, WorkspaceMembershipRegistryError } from "./workspace-membership-registry.js";
import { getWorkspaceById, listAccessibleWorkspaces } from "./workspace-registry-store.js";
import { appendTrustedConversationReply, appendUserConversationMessage, ConversationStoreError, createConversation, getConversation, getConversationMessage, getConversationReply, listConversationMessages, listConversations } from "./conversation-store.js";
import { appendWorkspaceConversationMessage, createWorkspaceConversation, getWorkspaceConversation, listWorkspaceConversationMessages, listWorkspaceConversations } from "./workspace-conversation-store.js";
import { createWorkspaceKnowledgeDocument, getWorkspaceKnowledgeDocumentContent, listWorkspaceKnowledgeDocumentIds, listWorkspaceKnowledgeSources, searchWorkspaceKnowledge } from "./workspace-knowledge-store.js";
import { buildPersonalWorkspaceKnowledgeContext } from "./workspace-knowledge-context.js";
import { createWorkspaceKnowledgeClaim, createWorkspaceKnowledgeEntity, getWorkspaceKnowledgeGraph, listWorkspaceKnowledgeClaims, listWorkspaceKnowledgeEntities, reviewWorkspaceKnowledgeClaim, WorkspaceKnowledgeGraphError } from "./workspace-knowledge-graph-store.js";
import { createKnowledgeDocument, getKnowledgeDocument, KnowledgeStoreError, listKnowledgeDocuments, listKnowledgeSources } from "./knowledge-store.js";
import { searchKnowledgeChunks } from "./knowledge-search.js";
import { createKnowledgeClaim, createKnowledgeEntity, getKnowledgeGraph, KnowledgeGraphError, listKnowledgeClaims, listKnowledgeEntities, reviewKnowledgeClaim } from "./knowledge-graph.js";
import { generateModelResponse, ModelGatewayError } from "./model-gateway.js";
import { buildPersonalSidonSystemPrompt, buildSidonSystemPrompt } from "./sidon-context.js";
import { detectNvidiaPii, generateNvidiaEmbeddings, NvidiaSpecialistProviderError, rerankNvidiaPassages } from "./nvidia-specialist-provider.js";
import { enhanceNvidiaBnrAudio } from "./nvidia-bnr-grpc-provider.js";
import { analyzeNvidiaImage, analyzeNvidiaIsingCalibrationPlot, classifyNvidiaContentSafety, parseNvidiaDocumentPage } from "./nvidia-vision-safety-provider.js";
import { runNvidiaStructuredPrediction } from "./nvidia-structured-provider.js";
import { getOllamaStatus, listOllamaModels, OllamaProviderError } from "./ollama-provider.js";
import { NvidiaProviderError } from "./nvidia-provider.js";
import { authenticateIdentity, bootstrapFounderIdentity, changeAuthenticatedIdentityPassword, createHumanIdentity, identityBootstrapRequired, IdentityStoreError, listAuthenticatedSessions, listHumanIdentities, resolveAuthenticatedSession, revokeAuthenticatedSession, revokeOwnedAuthenticatedSession, setHumanIdentityStatus, resetHumanIdentityCredential } from "./identity-store.js";
import {
  modelProfileCreateCommandSchema,
  modelProfileListCommandSchema,
  modelTaskAssignmentCreateCommandSchema,
  modelTaskAssignmentListCommandSchema
} from "@sidon/contracts";
import {
  assignAgentModelProfile,
  createModelProfile,
  listAgentModelAssignments,
  listModelProfiles,
  ModelHubStoreError
} from "./model-hub-store.js";

type Options = {
  socketPath: string;
  databasePath: string;
  capability: string;
  repositoryBrokerSocketPath: string;
  repositoryBrokerCapability: string;
};

const repositoryBrokerClients = new WeakMap<Server, RepositoryBrokerClient>();
const runtimeToolAdapterRegistries = new WeakMap<Server, ToolAdapterRegistry>();
const runtimeDatabases = new WeakMap<Server, Database.Database>();
const agentWorkerLoops = new WeakMap<Server, { stop: () => void; done: Promise<void> }>();

/** Internal host entry point; never exposed through renderer RPC. */
export async function runNextAgentRun(
  server: Server,
  input: {
    workerId: string;
    execute: AgentRunExecutor;
    leaseSeconds?: number;
    queueLimit?: number;
    heartbeatIntervalMs?: number;
    signal?: AbortSignal;
    supportedTaskTypes?: AgentRunRecord["taskType"][];
    requirePinnedModelProfile?: boolean;
  }
) {
  const db = runtimeDatabases.get(server);
  if (!db) throw new Error("The runtime agent worker context is unavailable.");
  return runNextQueuedAgentRun(db, {
    ...input,
    invokeTool: async (lease: AgentRunLease, toolInput) => executeAgentToolInvocation(server, {
      ...toolInput,
      workerId: lease.workerId,
      leaseToken: lease.leaseToken,
      now: new Date().toISOString()
    })
  });
}

/** Starts one trusted polling loop inside the runtime process. */
export function startAgentRunWorker(
  server: Server,
  input: {
    workerId: string;
    execute: AgentRunExecutor;
    pollIntervalMs?: number;
    leaseSeconds?: number;
    queueLimit?: number;
    heartbeatIntervalMs?: number;
    supportedTaskTypes?: AgentRunRecord["taskType"][];
    requirePinnedModelProfile?: boolean;
    recoveryBatchSize?: number;
  }
): { stop: () => void; done: Promise<void> } {
  if (agentWorkerLoops.has(server)) throw new Error("An agent run worker is already active for this runtime.");
  const db = runtimeDatabases.get(server);
  if (!db) throw new Error("The runtime agent worker context is unavailable.");
  const controller = new AbortController();
  const pollIntervalMs = input.pollIntervalMs ?? 1500;
  const recoveryBatchSize = input.recoveryBatchSize ?? 20;
  if (!Number.isInteger(pollIntervalMs) || pollIntervalMs < 100 || pollIntervalMs > 60_000) {
    throw new Error("Agent worker polling interval must be between 100 and 60000 milliseconds.");
  }
  if (!Number.isInteger(recoveryBatchSize) || recoveryBatchSize < 1 || recoveryBatchSize > 100) {
    throw new Error("Agent worker recovery batch size must be between 1 and 100.");
  }
  let lastRecoveryWarningAt = 0;
  const done = (async () => {
    while (!controller.signal.aborted) {
      const recovery = recoverExpiredAgentRunLeases(db, recoveryBatchSize);
      if (recovery.failed.length > 0 && Date.now() - lastRecoveryWarningAt >= 60_000) {
        const codes = [...new Set(recovery.failed.map(item => item.code))].join(", ");
        process.stderr.write(`SIDON deferred recovery of ${recovery.failed.length} expired agent run lease(s) (${codes}).\n`);
        lastRecoveryWarningAt = Date.now();
      }
      const result = await runNextAgentRun(server, { ...input, signal: controller.signal });
      if (result.state === "idle") {
        await new Promise<void>(resolve => {
          const finish = () => {
            clearTimeout(timer);
            controller.signal.removeEventListener("abort", finish);
            resolve();
          };
          const timer = setTimeout(finish, pollIntervalMs);
          timer.unref?.();
          controller.signal.addEventListener("abort", finish, { once: true });
        });
      }
    }
  })().catch(error => {
    controller.abort(error);
    throw error;
  }).finally(() => agentWorkerLoops.delete(server));
  const handle = { stop: () => controller.abort(), done };
  agentWorkerLoops.set(server, handle);
  return handle;
}

export async function stopAgentRunWorker(server: Server): Promise<void> {
  const worker = agentWorkerLoops.get(server);
  if (!worker) return;
  worker.stop();
  try {
    await worker.done;
  } catch {
    // The run and lease records remain the recovery authority.
  }
}


/** Internal runtime integration point; not exposed through the renderer protocol. */
export function getRepositoryBrokerClient(server: Server): RepositoryBrokerClient | undefined {
  return repositoryBrokerClients.get(server);
}

export function getRuntimeToolAdapterRegistry(server: Server): ToolAdapterRegistry | undefined {
  return runtimeToolAdapterRegistries.get(server);
}

/** Internal agent-executor entry point; never callable from renderer RPC. */
export async function dispatchRuntimeToolInvocation(
  server: Server,
  input: {
    authorizationId: string;
    payload: unknown;
    idempotencyKey: string;
    now: string;
    workerId?: string;
    leaseToken?: string;
  }
) {
  const db = runtimeDatabases.get(server);
  const registry = runtimeToolAdapterRegistries.get(server);
  if (!db || !registry) throw new Error("The runtime tool execution context is unavailable.");
  return dispatchAuthorizedToolInvocation(db, registry, input);
}

/** Complete governed agent tool path for the future worker executor. */
export async function executeAgentToolInvocation(
  server: Server,
  input: {
    request: Omit<PolicyActionRequest, "payloadDigest">;
    payload: unknown;
    authorizationIdempotencyKey: string;
    invocationIdempotencyKey: string;
    workerId: string;
    leaseToken: string;
    approvalId?: string;
    now: string;
  }
) {
  const db = runtimeDatabases.get(server);
  const registry = runtimeToolAdapterRegistries.get(server);
  if (!db || !registry) throw new Error("The runtime tool execution context is unavailable.");
  if (input.request.actorType !== "agent" || !input.request.agentRunId) {
    throw new ToolAuthorizationError("AGENT_RUN_CONTEXT_REQUIRED", "Agent tool execution requires an agent actor and run identity.");
  }
  const adapter = registry.resolve(input.request.toolRef);
  const lease = assertAgentRunLeaseForInvocation(db, {
    runId: input.request.agentRunId,
    workerId: input.workerId,
    leaseToken: input.leaseToken,
    toolRef: input.request.toolRef,
    actorId: input.request.actorId,
    operationId: input.request.operationId,
    scope: input.request.scope,
    now: input.now
  });
  const authorization = evaluateAndRecordToolAuthorization(db, {
    idempotencyKey: input.authorizationIdempotencyKey,
    request: input.request,
    payload: input.payload,
    ...(input.approvalId ? { approvalId: input.approvalId } : {}),
    budgetReservationGroupId: lease.reservationGroupId,
    adapterVersion: adapter.version,
    now: input.now
  });
  if (authorization.decision.outcome !== "allow") {
    return { state: "denied" as const, authorizationId: authorization.authorizationId, decision: authorization.decision };
  }
  const invocation = await dispatchAuthorizedToolInvocation(db, registry, {
    authorizationId: authorization.authorizationId,
    payload: input.payload,
    idempotencyKey: input.invocationIdempotencyKey,
    workerId: input.workerId,
    leaseToken: input.leaseToken,
    now: input.now
  });
  return { ...invocation, authorizationId: authorization.authorizationId };
}

const send = (socket: Socket, response: RuntimeResponse) =>
  socket.write(JSON.stringify(response) + "\n");

function equalSecret(candidate: string, expected: Buffer): boolean {
  const value = Buffer.from(candidate);
  return value.length === expected.length && timingSafeEqual(value, expected);
}




function requireFounderActor(principal: RuntimePrincipal): { type: "founder"; id: string } {
  if (principal.actor.type !== "founder" || principal.actor.id !== "founder:local") {
    throw new OrganizationStoreError("ORGANIZATION_ADMIN_UNAUTHORIZED", "Only the local founder may administer organizations, ventures and memberships.");
  }
  return { type: "founder", id: "founder:local" };
}

function assertWorkspaceScopePermission(
  db: Database.Database,
  actorId: string,
  scope: Parameters<typeof assertScopeAccess>[2],
  permission: WorkspacePermission
): void {
  assertScopeAccess(db, actorId, scope);
  assertWorkspacePermission(db, actorId, scope.organizationId, permission);
}

function assertOperationVisible(db: Database.Database, actorId: string, scope: Parameters<typeof assertScopeAccess>[2]): void {
  try {
    assertScopeAccess(db, actorId, scope);
  } catch (error) {
    if (error instanceof OrganizationStoreError && error.code === "SCOPE_FORBIDDEN") {
      throw new OperationTransitionError("OPERATION_NOT_FOUND", "The operation does not exist.");
    }
    throw error;
  }
}


function assertConversationVisible(db: Database.Database, actorId: string, scope: Parameters<typeof assertScopeAccess>[2]): void {
  try {
    assertScopeAccess(db, actorId, scope);
  } catch (error) {
    if (error instanceof OrganizationStoreError) {
      throw new ConversationStoreError("CONVERSATION_NOT_FOUND", "The conversation does not exist.");
    }
    throw error;
  }
}

function assertPersonalWorkspaceTaskAccess(db: Database.Database, actorId: string, workspaceId: string): void {
  const workspace = getWorkspaceById(db, workspaceId);
  if (!workspace || workspace.kind !== "personal" || workspace.status !== "active") {
    throw new WorkspaceAuthorizationError("WORKSPACE_UNAVAILABLE", "The personal workspace is not available.");
  }
  const owner = db.prepare(
    "SELECT 1 FROM personal_workspace_owners WHERE actor_id=? AND workspace_id=?"
  ).get(actorId, workspaceId);
  const membership = getWorkspaceMembership(db, workspaceId, actorId);
  if (!owner || !membership || membership.status !== "active" || membership.role !== "owner") {
    throw new WorkspaceAuthorizationError("WORKSPACE_PERMISSION_DENIED", "Only the personal workspace owner can access its tasks.");
  }
}

function mapTask(row: Record<string, unknown>): Task {
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    ventureId: String(row.venture_id),
    title: String(row.title),
    description: String(row.description),
    status: "queued",
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at)
  };
}

function resolveOptionalDefaultScope(db: Database.Database, actorId: string) {
  try {
    return resolveDefaultScope(db, actorId);
  } catch (error) {
    if (error instanceof OrganizationStoreError && error.code === "NO_ACCESSIBLE_VENTURE") return null;
    throw error;
  }
}

async function handle(
  db: Database.Database,
  request: RuntimeRequest,
  principal: RuntimePrincipal
): Promise<RuntimeResponse> {
  const base = { version: PROTOCOL_VERSION, requestId: request.requestId };
  try {
    if (request.version !== PROTOCOL_VERSION) {
      return { ...base, ok: false, error: { code: "PROTOCOL_VERSION_UNSUPPORTED", message: "Unsupported protocol version." } };
    }

    switch (request.operation) {
      case "auth.me":
        return { ...base, ok: true, result: { identity: principal.identity, defaultScope: resolveOptionalDefaultScope(db, principal.actor.id), sessionId: principal.sessionId } };

      case "auth.logout":
        revokeAuthenticatedSession(db, principal.sessionId, principal.actor.id);
        return { ...base, ok: true, result: { loggedOut: true } };

      case "auth.sessions.list": {
        const sessions = listAuthenticatedSessions(db, principal.actor.id, principal.sessionId);
        return { ...base, ok: true, result: { sessions } };
      }

      case "auth.sessions.revoke": {
        const input = identitySessionRevokeSchema.parse(request.payload);
        revokeOwnedAuthenticatedSession(db, input.sessionId, principal.actor.id);
        const revokedCurrentSession = input.sessionId === principal.sessionId;
        return { ...base, ok: true, result: { revoked: true, currentSession: revokedCurrentSession } };
      }

      case "auth.password.change": {
        const input = identityPasswordChangeSchema.parse(request.payload);
        const identity = changeAuthenticatedIdentityPassword(db, input, principal.actor.id, principal.sessionId);
        return { ...base, ok: true, result: { identity, otherSessionsRevoked: true, currentSessionRetained: true } };
      }

      case "identities.create": {
        const input = identityCreateSchema.parse(request.payload);
        const created = db.transaction(() => {
          assertScopeAccess(db, principal.actor.id, input.scope);
          const identity = createHumanIdentity(db, input, principal.actor);
          setScopeMembership(db, {
            actorId: identity.id,
            organizationId: input.scope.organizationId,
            ventureId: input.scope.ventureId,
            state: "granted",
            reason: "Initial scope access provisioned with the identity"
          }, { type: "founder", id: "founder:local" });
          return identity;
        })();
        return { ...base, ok: true, result: { identity: created } };
      }

      case "identities.list": {
        const identities = listHumanIdentities(db, principal.actor);
        return { ...base, ok: true, result: { identities } };
      }

      case "identities.set-status": {
        const input = identityStatusChangeSchema.parse(request.payload);
        const identity = setHumanIdentityStatus(db, input, principal.actor);
        return { ...base, ok: true, result: { identity } };
      }

      case "identities.reset-credential": {
        const input = identityCredentialResetSchema.parse(request.payload);
        const identity = resetHumanIdentityCredential(db, input, principal.actor);
        return { ...base, ok: true, result: { identity } };
      }

      case "operations.create": {
        const input = operationCreateCommandSchema.parse(request.payload);
        const created = db.transaction(() => {
          assertWorkspaceScopePermission(db, principal.actor.id, input.scope, "operation.create");
          if (input.scope.projectId) {
            assertWorkspaceScopePermission(db, principal.actor.id, input.scope, "project.read");
          }
          return createOperation(db, {
            ...input,
            source: principal.actor.type,
            requestedBy: principal.actor.id
          });
        })();
        return { ...base, ok: true, result: created };
      }

      case "operations.list": {
        const input = operationListCommandSchema.parse(request.payload ?? {});
        const list = db.transaction(() => {
          const scope = input.scope;
          assertWorkspaceScopePermission(db, principal.actor.id, scope, "operation.read");
          return listOperations(db, scope, input.limit);
        });
        return { ...base, ok: true, result: { operations: list.deferred() } };
      }

      case "operations.get": {
        const input = operationIdCommandSchema.parse(request.payload);
        const operation = db.transaction(() => {
          const found = getOperation(db, input.operationId);
          if (found) {
            assertOperationVisible(db, principal.actor.id, found.scope);
            assertWorkspacePermission(db, principal.actor.id, found.scope.organizationId, "operation.read");
          }
          return found;
        }).deferred();
        if (!operation) return { ...base, ok: false, error: { code: "OPERATION_NOT_FOUND", message: "The operation does not exist." } };
        return { ...base, ok: true, result: { operation } };
      }

      case "operations.history": {
        const input = operationIdCommandSchema.parse(request.payload);
        const history = db.transaction(() => {
          const operation = getOperation(db, input.operationId);
          if (!operation) return null;
          assertOperationVisible(db, principal.actor.id, operation.scope);
          assertWorkspacePermission(db, principal.actor.id, operation.scope.organizationId, "operation.read");
          return {
            events: listOperationEvents(db, input.operationId),
            transitions: listOperationTransitions(db, input.operationId)
          };
        }).deferred();
        if (!history) return { ...base, ok: false, error: { code: "OPERATION_NOT_FOUND", message: "The operation does not exist." } };
        return { ...base, ok: true, result: history };
      }

      case "operations.classify": {
        const input = operationClassificationCommandSchema.parse(request.payload);
        const classified = db.transaction(() => {
          const operation = getOperation(db, input.operationId);
          if (!operation) throw new OperationTransitionError("OPERATION_NOT_FOUND", "The operation does not exist.");
          assertOperationVisible(db, principal.actor.id, operation.scope);
          assertWorkspacePermission(db, principal.actor.id, operation.scope.organizationId, "operation.create");
          return classifyOperation(db, {
            ...input,
            actorId: principal.actor.id,
            occurredAt: new Date().toISOString()
          });
        })();
        return { ...base, ok: true, result: { operation: classified } };
      }

      case "operations.transition": {
        const input = operationTransitionCommandSchema.parse(request.payload);
        const manualTargets = new Set(["needs_clarification", "blocked", "rejected", "cancelled", "suspended", "escalated"]);
        if (!manualTargets.has(input.to)) {
          return { ...base, ok: false, error: { code: "GOVERNED_TRANSITION_REQUIRED", message: "This state requires a governed workflow, verified evidence, or trusted execution controls." } };
        }
        const transitioned = db.transaction(() => {
          const operation = getOperation(db, input.operationId);
          if (!operation) throw new OperationTransitionError("OPERATION_NOT_FOUND", "The operation does not exist.");
          assertOperationVisible(db, principal.actor.id, operation.scope);
          assertWorkspacePermission(db, principal.actor.id, operation.scope.organizationId, "operation.create");
          return transitionOperation(db, {
            ...input,
            actorId: principal.actor.id,
            occurredAt: new Date().toISOString()
          }, {});
        })();
        return { ...base, ok: true, result: { operation: transitioned } };
      }

      case "model.profiles.create": {
        requireFounderActor(principal);
        const input = modelProfileCreateCommandSchema.parse(request.payload);
        const inventory = await listOllamaModels();
        if (!inventory.models.some(model => model.id === input.modelId)) {
          throw new ModelHubStoreError("OLLAMA_MODEL_NOT_INSTALLED", "The selected model is not currently installed in the local Ollama library.");
        }
        const profile = createModelProfile(db, input, principal.actor.id);
        return { ...base, ok: true, result: { profile } };
      }

      case "model.profiles.list": {
        requireFounderActor(principal);
        const input = modelProfileListCommandSchema.parse(request.payload ?? {});
        return { ...base, ok: true, result: { profiles: listModelProfiles(db, input) } };
      }

      case "model.agents.assign": {
        const input = modelTaskAssignmentCreateCommandSchema.parse(request.payload);
        requireFounderActor(principal);
        assertWorkspaceScopePermission(db, principal.actor.id, input.scope, "agent.manage");
        const assignment = assignAgentModelProfile(db, input, principal.actor.id);
        return { ...base, ok: true, result: { assignment } };
      }

      case "model.agents.assignments.list": {
        const input = modelTaskAssignmentListCommandSchema.parse(request.payload);
        assertWorkspaceScopePermission(db, principal.actor.id, input.scope, "agent.read");
        const assignments = listAgentModelAssignments(db, input);
        return { ...base, ok: true, result: { assignments } };
      }

      case "agents.create": {
        const input = agentCreateCommandSchema.parse(request.payload);
        const actor = principal.actor;
        const createdAt = new Date().toISOString();
        const profile = db.transaction(() => {
          assertWorkspaceScopePermission(db, principal.actor.id, input.scope, "agent.manage");
          if (input.scope.projectIds.length > 0) {
            assertWorkspaceScopePermission(db, principal.actor.id, input.scope, "project.read");
          }
          const activeProjectIds = new Set(listProjects(db, input.scope, principal.actor.id, false).map(project => project.id));
          if (input.scope.projectIds.some(projectId => !activeProjectIds.has(projectId))) {
            throw new ProjectStoreError("PROJECT_SCOPE_NOT_ACTIVE", "Agent project scope must reference active projects in the selected venture.");
          }
          if (input.enableRepositoryRead && input.scope.projectIds.length === 0) {
            throw new ProjectStoreError("PROJECT_SCOPE_REQUIRED", "Read-only repository access requires at least one explicitly scoped project.");
          }
          if (input.enableRepositoryRead && input.scope.projectIds.length > 200) {
            throw new ProjectStoreError("REPOSITORY_GRANT_SCOPE_LIMIT", "Read-only repository grants can cover at most 200 projects per agent profile.");
          }
          const repositoryToolRefs = ["repository.inventory", "repository.read"];
          const generatedGrantRefs = input.enableRepositoryRead
            ? input.scope.projectIds.map(projectId => {
                const grantId = `grant:${randomUUID()}`;
                createPermissionGrant(db, {
                  id: grantId,
                  version: 1,
                  scope: {
                    organizationId: input.scope.organizationId,
                    ventureId: input.scope.ventureId,
                    projectId
                  },
                  subjectType: "agent",
                  subjectId: input.agentId,
                  effect: "allow",
                  actionTypes: repositoryToolRefs,
                  toolRefs: repositoryToolRefs,
                  riskCeiling: "low",
                  environments: ["local"],
                  requiresApproval: false,
                  issuedBy: actor.id,
                  issuedAt: createdAt,
                  expiresAt: new Date(Date.parse(createdAt) + 90 * 24 * 60 * 60 * 1000).toISOString()
                }, { type: actor.type, id: actor.id }, "Founder explicitly enabled read-only repository research for this agent and project.");
                return grantId;
              })
            : [];
          return registerAgentProfile(db, {
            agentId: input.agentId,
            profileVersion: 1,
            name: input.name,
            role: input.role,
            lifecycle: "proposed",
            templateRef: input.templateRef ?? undefined,
            mission: input.mission ?? undefined,
            responsibilities: input.responsibilities ?? undefined,
            scope: { organizationId: input.scope.organizationId, ventureIds: [input.scope.ventureId], projectIds: input.scope.projectIds },
            skills: input.skills.map((skill) => ({ ...skill, assignedAt: createdAt, assignedBy: actor.id })),
            knowledgeCollectionRefs: input.knowledgeCollectionRefs,
            procedureRefs: input.procedureRefs,
            toolRefs: input.enableRepositoryRead
              ? [...new Set([...input.toolRefs, ...repositoryToolRefs])]
              : input.toolRefs,
            permissionGrantRefs: [...new Set([...input.permissionGrantRefs, ...generatedGrantRefs])],
            learningObjectives: input.learningObjectives,
            budgetPolicyRef: input.budgetPolicyRef ?? undefined,
            createdBy: actor.id,
            createdAt,
            updatedAt: createdAt
          });
        })();
        return { ...base, ok: true, result: { agent: { profile, currentLifecycle: "proposed" } } };
      }

      case "agents.list": {
        const input = agentListCommandSchema.parse(request.payload);
        const agents = db.transaction(() => {
          assertWorkspaceScopePermission(db, principal.actor.id, input.scope, "agent.read");
          return listAgentProfiles(db, input.scope.organizationId, input.scope.ventureId, input.limit);
        }).deferred();
        return { ...base, ok: true, result: { agents } };
      }

      case "agents.get": {
        const input = agentGetCommandSchema.parse(request.payload);
        const agent = db.transaction(() => {
          assertWorkspaceScopePermission(db, principal.actor.id, input.scope, "agent.read");
          const registered = getAgentProfile(db, input.agentId, input.profileVersion);
          if (!registered || registered.profile.scope.organizationId !== input.scope.organizationId ||
              !registered.profile.scope.ventureIds.includes(input.scope.ventureId)) return null;
          return registered;
        }).deferred();
        if (!agent) return { ...base, ok: false, error: { code: "AGENT_NOT_FOUND", message: "The agent does not exist in this venture." } };
        return { ...base, ok: true, result: { agent } };
      }

      case "agents.evaluate": {
        const input = z.object({
          scope: z.object({ organizationId: z.string().min(1), ventureId: z.string().min(1) }).strict(),
          agentId: z.string().trim().min(1).max(128),
          profileVersion: z.number().int().min(1).optional()
        }).strict().parse(request.payload);
        const actor = requireFounderActor(principal);
        const evaluation = db.transaction(() => {
          assertWorkspaceScopePermission(db, actor.id, input.scope, "agent.manage");
          const registered = getAgentProfile(db, input.agentId, input.profileVersion);
          if (!registered ||
              registered.profile.scope.organizationId !== input.scope.organizationId ||
              !registered.profile.scope.ventureIds.includes(input.scope.ventureId)) {
            throw new RegistryError("AGENT_NOT_FOUND", "The agent does not exist in this venture.");
          }
          return evaluateAgentProfile(db, {
            agentId: input.agentId,
            profileVersion: registered.profile.profileVersion
          });
        })();
        return { ...base, ok: true, result: { evaluation } };
      }

      case "agents.activate": {
        const input = z.object({
          scope: z.object({ organizationId: z.string().min(1), ventureId: z.string().min(1) }).strict(),
          agentId: z.string().trim().min(1).max(128),
          profileVersion: z.number().int().min(1).optional(),
          reason: z.string().trim().min(3).max(500)
        }).strict().parse(request.payload);
        const actor = requireFounderActor(principal);
        const agent = db.transaction(() => {
          assertWorkspaceScopePermission(db, actor.id, input.scope, "agent.manage");
          const registered = getAgentProfile(db, input.agentId, input.profileVersion);
          if (!registered ||
              registered.profile.scope.organizationId !== input.scope.organizationId ||
              !registered.profile.scope.ventureIds.includes(input.scope.ventureId)) {
            throw new RegistryError("AGENT_NOT_FOUND", "The agent does not exist in this venture.");
          }
          const currentLifecycle = activateAgentProfile(db, {
            agentId: input.agentId,
            profileVersion: registered.profile.profileVersion,
            actorId: actor.id,
            reason: input.reason
          });
          return { ...registered, currentLifecycle };
        })();
        return { ...base, ok: true, result: { agent } };
      }

      case "agents.repository-grants.list": {
        const input = z.object({
          scope: z.object({ organizationId: z.string().min(1), ventureId: z.string().min(1) }).strict(),
          agentId: z.string().trim().min(1).max(128)
        }).strict().parse(request.payload);
        const grants = db.transaction(() => {
          assertWorkspaceScopePermission(db, principal.actor.id, input.scope, "agent.read");
          const registered = getAgentProfile(db, input.agentId);
          if (!registered ||
              registered.profile.scope.organizationId !== input.scope.organizationId ||
              !registered.profile.scope.ventureIds.includes(input.scope.ventureId)) {
            throw new PolicyStoreError("GRANT_NOT_FOUND", "The agent does not exist in this venture.");
          }
          return registered.profile.permissionGrantRefs.flatMap(grantId => {
            const rows = db.prepare(
              "SELECT version, grant_json FROM permission_grants WHERE id = ? AND organization_id = ? AND venture_id = ? ORDER BY version DESC"
            ).all(grantId, input.scope.organizationId, input.scope.ventureId) as Array<{version:number;grant_json:string}>;
            return rows.flatMap(row => {
              const grant = JSON.parse(row.grant_json) as {
                subjectType:string;subjectId:string;scope:{projectId?:string};
                toolRefs:string[];expiresAt:string;
              };
              if (grant.subjectType !== "agent" || grant.subjectId !== input.agentId ||
                  !grant.scope.projectId || !grant.toolRefs.includes("repository.read") ||
                  !grant.toolRefs.includes("repository.inventory")) return [];
              const latest = db.prepare(
                "SELECT event_type FROM permission_grant_events WHERE grant_id = ? AND grant_version = ? ORDER BY sequence DESC LIMIT 1"
              ).get(grantId, row.version) as {event_type:string} | undefined;
              const active = latest?.event_type === "issued" && Date.parse(grant.expiresAt) > Date.now();
              return [{
                grantId, version:row.version, projectId:grant.scope.projectId,
                expiresAt:grant.expiresAt, status:active ? "active" : latest?.event_type === "revoked" ? "revoked" : "expired"
              }];
            });
          });
        }).deferred();
        return { ...base, ok: true, result: { grants } };
      }

      case "agents.repository-grants.revoke": {
        const input = z.object({
          scope: z.object({
            organizationId: z.string().min(1),
            ventureId: z.string().min(1)
          }).strict(),
          agentId: z.string().trim().min(1).max(128),
          projectId: z.string().trim().min(1).max(128),
          grantId: z.string().trim().min(1).max(128),
          version: z.number().int().min(1),
          reason: z.string().trim().min(3).max(500)
        }).strict().parse(request.payload);
        const actor = requireFounderActor(principal);
        db.transaction(() => {
          assertWorkspaceScopePermission(db, actor.id, input.scope, "agent.manage");
          const registered = getAgentProfile(db, input.agentId);
          if (!registered ||
              registered.profile.scope.organizationId !== input.scope.organizationId ||
              !registered.profile.scope.ventureIds.includes(input.scope.ventureId) ||
              !registered.profile.scope.projectIds.includes(input.projectId) ||
              !registered.profile.permissionGrantRefs.includes(input.grantId)) {
            throw new PolicyStoreError("GRANT_NOT_FOUND", "The repository permission grant does not belong to this agent and project.");
          }
          const row = db.prepare(
            "SELECT grant_json FROM permission_grants WHERE id = ? AND version = ? AND organization_id = ? AND venture_id = ?"
          ).get(input.grantId, input.version, input.scope.organizationId, input.scope.ventureId) as { grant_json: string } | undefined;
          if (!row) throw new PolicyStoreError("GRANT_NOT_FOUND", "The repository permission grant does not exist.");
          const grant = JSON.parse(row.grant_json) as {
            subjectType: string; subjectId: string; scope: { projectId?: string };
            toolRefs: string[];
          };
          if (grant.subjectType !== "agent" || grant.subjectId !== input.agentId ||
              grant.scope.projectId !== input.projectId ||
              !grant.toolRefs.includes("repository.read") ||
              !grant.toolRefs.includes("repository.inventory")) {
            throw new PolicyStoreError("GRANT_SCOPE_MISMATCH", "The permission grant is not the expected repository grant for this agent and project.");
          }
          revokePermissionGrant(db, {
            grantId: input.grantId,
            version: input.version,
            reason: input.reason,
            occurredAt: new Date().toISOString()
          }, actor);
        })();
        return { ...base, ok: true, result: { revoked: true, grantId: input.grantId, version: input.version } };
      }

      case "agents.assignments.create": {
        const input = agentAssignmentCreateCommandSchema.parse(request.payload);
        const created = db.transaction(() => {
          assertWorkspaceScopePermission(db, principal.actor.id, input.scope, "agent.manage");
          if (input.scope.projectId) {
            assertWorkspaceScopePermission(db, principal.actor.id, input.scope, "project.read");
          }
          return createAgentAssignment(db, input, principal.actor.id);
        })();
        return { ...base, ok: true, result: created };
      }

      case "agents.assignments.list": {
        const input = agentAssignmentListCommandSchema.parse(request.payload);
        const assignments = db.transaction(() => {
          assertWorkspaceScopePermission(db, principal.actor.id, input.scope, "agent.read");
          return listAgentAssignments(db, input);
        }).deferred();
        return { ...base, ok: true, result: { assignments } };
      }

      case "agents.assignments.history": {
        const input = agentAssignmentIdCommandSchema.parse(request.payload);
        const history = db.transaction(() => {
          assertWorkspaceScopePermission(db, principal.actor.id, input.scope, "agent.read");
          const assignment = getAgentAssignment(db, input.assignmentId);
          if (!assignment || assignment.scope.organizationId !== input.scope.organizationId ||
              assignment.scope.ventureId !== input.scope.ventureId ||
              (assignment.scope.projectId ?? null) !== (input.scope.projectId ?? null)) {
            throw new AgentExecutionError("ASSIGNMENT_NOT_FOUND", "The agent assignment does not exist in this venture.");
          }
          return listAgentAssignmentEvents(db, input.assignmentId);
        }).deferred();
        return { ...base, ok: true, result: { events: history } };
      }

      case "agents.assignments.decide": {
        const input = agentAssignmentDecisionCommandSchema.parse(request.payload);
        const assignment = db.transaction(() => {
          assertWorkspaceScopePermission(db, principal.actor.id, input.scope, "agent.manage");
          return decideAgentAssignment(db, input, principal.actor.id);
        })();
        return { ...base, ok: true, result: { assignment } };
      }

      case "agents.runs.create": {
        const input = agentRunCreateCommandSchema.parse(request.payload);
        const created = db.transaction(() => {
          assertWorkspaceScopePermission(db, principal.actor.id, input.scope, "agent.manage");
          return createAgentRun(db, input, principal.actor);
        })();
        return { ...base, ok: true, result: created };
      }

      case "agents.runs.list": {
        const input = agentRunListCommandSchema.parse(request.payload);
        const runs = db.transaction(() => {
          assertWorkspaceScopePermission(db, principal.actor.id, input.scope, "agent.read");
          return listAgentRuns(db, input);
        }).deferred();
        return { ...base, ok: true, result: { runs } };
      }

      case "agents.runs.cancel": {
        const input = agentRunIdCommandSchema.parse(request.payload);
        const cancelled = db.transaction(() => {
          const founder = requireFounderActor(principal);
          assertWorkspaceScopePermission(db, founder.id, input.scope, "agent.manage");
          return requestAgentRunCancellation(db, {
            runId: input.runId,
            scope: input.scope,
            requestedBy: founder.id,
            reason: "Founder requested cancellation."
          });
        })();
        return { ...base, ok: true, result: cancelled };
      }

      case "agents.runs.resume": {
        const input = agentRunIdCommandSchema.parse(request.payload);
        const resumed = db.transaction(() => {
          const founder = requireFounderActor(principal);
          assertWorkspaceScopePermission(db, founder.id, input.scope, "agent.manage");
          return resumeInterruptedAgentRun(db, {
            runId: input.runId,
            scope: input.scope,
            founderId: founder.id
          });
        })();
        return { ...base, ok: true, result: resumed };
      }

      case "agents.runs.verify": {
        const input = z.object({
          scope: z.object({
            organizationId: z.string().trim().min(1).max(128),
            ventureId: z.string().trim().min(1).max(128),
            projectId: z.string().trim().min(1).max(128).optional()
          }).strict(),
          runId: z.string().uuid(),
          decision: z.enum(["approve", "reject"]),
          summary: z.string().trim().min(1).max(2000),
          reportRef: z.string().trim().min(1).max(512),
          criteriaResults: z.array(z.object({
            criterionId: z.string().trim().min(1).max(128),
            passed: z.boolean(),
            evidenceRefs: z.array(z.string().trim().min(1).max(512)).max(100)
          }).strict()).min(1).max(100)
        }).strict().parse(request.payload);
        const verified = db.transaction(() => {
          const founder = requireFounderActor(principal);
          assertWorkspaceScopePermission(db, founder.id, input.scope, "agent.manage");
          const run = getAgentRun(db, input.runId);
          if (!run || run.scope.organizationId !== input.scope.organizationId ||
              run.scope.ventureId !== input.scope.ventureId ||
              (run.scope.projectId ?? null) !== (input.scope.projectId ?? null)) {
            throw new AgentExecutionError("RUN_NOT_FOUND", "The agent run does not exist in this scope.");
          }
          return recordAgentRunVerification(db, {
            runId: input.runId,
            verifierType: "founder",
            verifierId: founder.id,
            decision: input.decision,
            summary: input.summary,
            reportRef: input.reportRef,
            criteriaResults: input.criteriaResults
          });
        })();
        return { ...base, ok: true, result: verified };
      }

      case "agents.runs.history": {
        const input = agentRunIdCommandSchema.parse(request.payload);
        const history = db.transaction(() => {
          assertWorkspaceScopePermission(db, principal.actor.id, input.scope, "agent.read");
          const run = getAgentRun(db, input.runId);
          if (!run || run.scope.organizationId !== input.scope.organizationId ||
              run.scope.ventureId !== input.scope.ventureId ||
              (run.scope.projectId ?? null) !== (input.scope.projectId ?? null)) {
            throw new AgentExecutionError("RUN_NOT_FOUND", "The agent run does not exist in this venture.");
          }
          let canReadEvidence = true;
          try {
            assertWorkspaceScopePermission(db, principal.actor.id, input.scope, "agent.manage");
          } catch {
            canReadEvidence = false;
          }
          const events = listAgentRunEvents(db, input.runId);
          return canReadEvidence ? events : events.map(event => {
            if (event.eventType !== "agent.run.verifying") return event;
            const redactedPayload = { ...(event.payload as Record<string, unknown>) };
            delete redactedPayload.evidenceRefs;
            delete redactedPayload.evidenceDetails;
            return { ...event, payload: redactedPayload };
          });
        }).deferred();
        return { ...base, ok: true, result: { events: history } };
      }

      case "procedures.create": {
        const input = procedureCreateCommandSchema.parse(request.payload);
        const created = db.transaction(() => {
          assertWorkspaceScopePermission(db, principal.actor.id, input.scope, "procedure.create");
          const content = { organizationId: input.scope.organizationId, ...input.definition };
          const contentDigest = createHash("sha256").update(JSON.stringify(content)).digest("hex");
          return registerProcedureVersion(db, {
            ...content,
            lifecycle: "draft",
            createdBy: principal.actor.id,
            createdAt: new Date().toISOString(),
            contentDigest
          });
        })();
        return { ...base, ok: true, result: created };
      }

      case "procedures.list": {
        const input = procedureListCommandSchema.parse(request.payload);
        const procedures = db.transaction(() => {
          assertWorkspaceScopePermission(db, principal.actor.id, input.scope, "procedure.read");
          return listProcedureVersions(db, input.scope.organizationId, input.limit);
        }).deferred();
        return { ...base, ok: true, result: { procedures } };
      }

      case "procedures.get": {
        const input = procedureIdCommandSchema.parse(request.payload);
        const procedure = db.transaction(() => {
          assertWorkspaceScopePermission(db, principal.actor.id, input.scope, "procedure.read");
          return getProcedureVersion(db, input.scope.organizationId, input.procedureId, input.version);
        }).deferred();
        if (!procedure) return { ...base, ok: false, error: { code: "PROCEDURE_VERSION_NOT_FOUND", message: "The procedure version does not exist in this organization." } };
        return { ...base, ok: true, result: { procedure } };
      }

      case "procedures.history": {
        const input = procedureIdCommandSchema.parse(request.payload);
        const history = db.transaction(() => {
          assertWorkspaceScopePermission(db, principal.actor.id, input.scope, "procedure.read");
          const procedure = getProcedureVersion(db, input.scope.organizationId, input.procedureId, input.version);
          if (!procedure) return null;
          return {
            reviews: listProcedureReviews(db, input.scope.organizationId, input.procedureId, input.version),
            lifecycleEvents: listProcedureLifecycleEvents(db, input.scope.organizationId, input.procedureId, input.version),
            publicationEvents: listProcedurePublicationEvents(db, input.scope.organizationId, input.scope.ventureId, input.procedureId, input.version)
          };
        }).deferred();
        if (!history) return { ...base, ok: false, error: { code: "PROCEDURE_VERSION_NOT_FOUND", message: "The procedure version does not exist in this organization." } };
        return { ...base, ok: true, result: history };
      }

      case "procedures.review": {
        const input = procedureReviewCommandSchema.parse(request.payload);
        db.transaction(() => {
          assertWorkspaceScopePermission(db, principal.actor.id, input.scope, "procedure.review");
          recordProcedureReview(db, {
            organizationId: input.scope.organizationId,
            procedureId: input.procedureId,
            version: input.version,
            reviewerId: principal.actor.id,
            decision: input.decision,
            checklistPassed: input.checklistPassed,
            securityReviewPassed: input.securityReviewPassed,
            reportRef: input.reportRef,
            findings: input.findings,
            reviewedAt: new Date().toISOString()
          });
        })();
        return { ...base, ok: true, result: { recorded: true } };
      }

      case "procedures.publication-requests": {
        const input = procedurePublicationRequestsListCommandSchema.parse(request.payload);
        const requests = db.transaction(() => {
          assertWorkspaceScopePermission(db, principal.actor.id, input.scope, "procedure.read");
          return listPendingProcedurePublicationRequests(db, input.scope.organizationId, input.scope.ventureId, new Date().toISOString());
        }).deferred();
        return { ...base, ok: true, result: { requests } };
      }

      case "procedures.publication-request": {
        const input = procedurePublicationRequestCommandSchema.parse(request.payload);
        const publicationRequest = db.transaction(() => {
          assertWorkspaceScopePermission(db, principal.actor.id, input.scope, "procedure.create");
          return createProcedurePublicationRequest(db, {
            organizationId: input.scope.organizationId,
            ventureId: input.scope.ventureId,
            procedureId: input.procedureId,
            version: input.version,
            reason: input.reason,
            requestedBy: principal.actor.id,
            requestedAt: new Date().toISOString()
          });
        })();
        return { ...base, ok: true, result: { publicationRequest } };
      }

      case "procedures.publication-decide": {
        const input = procedurePublicationDecisionCommandSchema.parse(request.payload);
        if (principal.actor.type !== "founder" && principal.actor.type !== "human") {
          throw new ProcedureRegistryError("HUMAN_APPROVER_REQUIRED", "Only an authenticated human may decide procedure publication.");
        }
        const outcome = db.transaction(() => {
          assertWorkspaceScopePermission(db, principal.actor.id, input.scope, "procedure.publish.approve");
          return decideProcedurePublication(db, {
            organizationId: input.scope.organizationId,
            ventureId: input.scope.ventureId,
            requestId: input.requestId,
            decision: input.decision,
            reason: input.reason,
            actorId: principal.actor.id,
            actorType: principal.actor.type,
            occurredAt: new Date().toISOString()
          });
        })();
        return { ...base, ok: true, result: outcome };
      }

      case "procedures.transition": {
        const input = procedureLifecycleCommandSchema.parse(request.payload);
        if (input.target === "published") {
          throw new ProcedureRegistryError("PUBLICATION_APPROVAL_REQUIRED", "Procedure publication must use the trusted exact-payload approval workflow.");
        }
        const procedure = db.transaction(() => {
          assertWorkspaceScopePermission(db, principal.actor.id, input.scope, "procedure.create");
          return transitionProcedureLifecycle(db, {
            organizationId: input.scope.organizationId,
            procedureId: input.procedureId,
            version: input.version,
            target: input.target,
            actorId: principal.actor.id,
            reason: input.reason,
            occurredAt: new Date().toISOString()
          });
        })();
        return { ...base, ok: true, result: { procedure } };
      }


      case "conversations.create": {
        const input = conversationCreateCommandSchema.parse(request.payload);
        const outcome = db.transaction(() => {
          assertWorkspaceScopePermission(db, principal.actor.id, input.scope, "conversation.create");
          return createConversation(db, input, principal.actor.id);
        })();
        return { ...base, ok: true, result: outcome };
      }

      case "conversations.list": {
        const input = conversationListCommandSchema.parse(request.payload);
        const conversations = db.transaction(() => {
          assertWorkspaceScopePermission(db, principal.actor.id, input.scope, "conversation.read");
          return listConversations(db, input.scope, input.limit);
        }).deferred();
        return { ...base, ok: true, result: { conversations } };
      }

      case "conversations.get": {
        const input = conversationIdCommandSchema.parse(request.payload);
        const conversation = db.transaction(() => {
          const found = getConversation(db, input.conversationId);
          if (!found) return null;
          assertConversationVisible(db, principal.actor.id, found.scope);
          assertWorkspacePermission(db, principal.actor.id, found.scope.organizationId, "conversation.read");
          return found;
        }).deferred();
        if (!conversation) return { ...base, ok: false, error: { code: "CONVERSATION_NOT_FOUND", message: "The conversation does not exist." } };
        return { ...base, ok: true, result: { conversation } };
      }

      case "conversations.messages.list": {
        const input = conversationMessagesListCommandSchema.parse(request.payload);
        const result = db.transaction(() => {
          const conversation = getConversation(db, input.conversationId);
          if (!conversation) return null;
          assertConversationVisible(db, principal.actor.id, conversation.scope);
          assertWorkspacePermission(db, principal.actor.id, conversation.scope.organizationId, "conversation.read");
          return { conversation, messages: listConversationMessages(db, input.conversationId, input.limit) };
        }).deferred();
        if (!result) return { ...base, ok: false, error: { code: "CONVERSATION_NOT_FOUND", message: "The conversation does not exist." } };
        return { ...base, ok: true, result };
      }

      case "conversations.messages.create": {
        const input = conversationMessageCreateCommandSchema.parse(request.payload);
        const outcome = db.transaction(() => {
          const conversation = getConversation(db, input.conversationId);
          if (!conversation) return null;
          assertConversationVisible(db, principal.actor.id, conversation.scope);
          assertWorkspacePermission(db, principal.actor.id, conversation.scope.organizationId, "conversation.create");
          return appendUserConversationMessage(db, input, principal.actor.id);
        })();
        if (!outcome) return { ...base, ok: false, error: { code: "CONVERSATION_NOT_FOUND", message: "The conversation does not exist." } };
        return { ...base, ok: true, result: outcome };
      }


      case "knowledge.documents.create": {
        if (principal.actor.type !== "founder" && principal.actor.type !== "human") {
          throw new KnowledgeStoreError("KNOWLEDGE_HUMAN_INGESTION_REQUIRED", "Only an authenticated human may add canonical knowledge through this initial ingestion path.");
        }
        const input = knowledgeDocumentCreateCommandSchema.parse(request.payload);
        const outcome = db.transaction(() => {
          assertWorkspaceScopePermission(db, principal.actor.id, input.scope, "knowledge.create");
          return createKnowledgeDocument(db, input, principal.actor.id);
        })();
        return { ...base, ok: true, result: outcome };
      }

      case "knowledge.sources.list": {
        const input = knowledgeSourcesListCommandSchema.parse(request.payload);
        const sources = db.transaction(() => {
          assertWorkspaceScopePermission(db, principal.actor.id, input.scope, "knowledge.read");
          return listKnowledgeSources(db, input.scope, input.limit);
        }).deferred();
        return { ...base, ok: true, result: { sources } };
      }

      case "knowledge.search": {
        const input = knowledgeSearchCommandSchema.parse(request.payload);
        const results = db.transaction(() => {
          assertWorkspaceScopePermission(db, principal.actor.id, input.scope, "knowledge.read");
          return searchKnowledgeChunks(db, input);
        }).deferred();
        return { ...base, ok: true, result: { results } };
      }

      case "knowledge.entities.create": {
        if (principal.actor.type !== "founder" && principal.actor.type !== "human") {
          throw new KnowledgeGraphError("KNOWLEDGE_HUMAN_WRITE_REQUIRED", "Only an authenticated human may create canonical knowledge entities.");
        }
        const input = knowledgeEntityCreateCommandSchema.parse(request.payload);
        const entity = db.transaction(() => {
          assertWorkspaceScopePermission(db, principal.actor.id, input.scope, "knowledge.create");
          return createKnowledgeEntity(db, input, principal.actor.id);
        })();
        return { ...base, ok: true, result: { entity } };
      }

      case "knowledge.entities.list": {
        const input = knowledgeEntitiesListCommandSchema.parse(request.payload);
        const entities = db.transaction(() => {
          assertWorkspaceScopePermission(db, principal.actor.id, input.scope, "knowledge.read");
          return listKnowledgeEntities(db, input);
        }).deferred();
        return { ...base, ok: true, result: { entities } };
      }

      case "knowledge.claims.create": {
        if (principal.actor.type !== "founder" && principal.actor.type !== "human") {
          throw new KnowledgeGraphError("KNOWLEDGE_HUMAN_WRITE_REQUIRED", "Only an authenticated human may add canonical claims.");
        }
        const input = knowledgeClaimCreateCommandSchema.parse(request.payload);
        const outcome = db.transaction(() => {
          assertWorkspaceScopePermission(db, principal.actor.id, input.scope, "knowledge.create");
          return createKnowledgeClaim(db, input, principal.actor.id);
        })();
        return { ...base, ok: true, result: outcome };
      }

      case "knowledge.claims.list": {
        const input = knowledgeClaimsListCommandSchema.parse(request.payload);
        const claims = db.transaction(() => {
          assertWorkspaceScopePermission(db, principal.actor.id, input.scope, "knowledge.read");
          return listKnowledgeClaims(db, input);
        }).deferred();
        return { ...base, ok: true, result: { claims } };
      }

      case "knowledge.claims.review": {
        if (principal.actor.type !== "founder" && principal.actor.type !== "human") {
          throw new KnowledgeGraphError("KNOWLEDGE_HUMAN_REVIEW_REQUIRED", "Only an authenticated human may review a knowledge claim.");
        }
        const input = knowledgeClaimReviewCommandSchema.parse(request.payload);
        const claim = db.transaction(() => {
          assertWorkspaceScopePermission(db, principal.actor.id, input.scope, "knowledge.review");
          return reviewKnowledgeClaim(db, input, principal.actor.id);
        })();
        return { ...base, ok: true, result: { claim } };
      }

      case "knowledge.graph.get": {
        const input = knowledgeGraphQueryCommandSchema.parse(request.payload);
        const graph = db.transaction(() => {
          assertWorkspaceScopePermission(db, principal.actor.id, input.scope, "knowledge.read");
          return getKnowledgeGraph(db, input);
        }).deferred();
        return { ...base, ok: true, result: graph };
      }

      case "knowledge.documents.list": {
        const input = knowledgeDocumentsListCommandSchema.parse(request.payload);
        const documents = db.transaction(() => {
          assertWorkspaceScopePermission(db, principal.actor.id, input.scope, "knowledge.read");
          return listKnowledgeDocuments(db, input);
        }).deferred();
        return { ...base, ok: true, result: { documents } };
      }

      case "knowledge.documents.get": {
        const input = knowledgeDocumentIdCommandSchema.parse(request.payload);
        const detail = db.transaction(() => {
          const found = getKnowledgeDocument(db, input.documentId);
          if (!found) return null;
          try {
            assertScopeAccess(db, principal.actor.id, found.document.scope);
            assertWorkspacePermission(db, principal.actor.id, found.document.scope.organizationId, "knowledge.read");
          } catch (error) {
            if (error instanceof OrganizationStoreError) {
              throw new KnowledgeStoreError("KNOWLEDGE_DOCUMENT_NOT_FOUND", "The knowledge document does not exist.");
            }
            throw error;
          }
          return found;
        }).deferred();
        if (!detail) return { ...base, ok: false, error: { code: "KNOWLEDGE_DOCUMENT_NOT_FOUND", message: "The knowledge document does not exist." } };
        return { ...base, ok: true, result: detail };
      }

      case "conversations.reply": {
        const input = conversationReplyCommandSchema.parse(request.payload);
        const context = db.transaction(() => {
          const conversation = getConversation(db, input.conversationId);
          if (!conversation) return null;
          assertConversationVisible(db, principal.actor.id, conversation.scope);
          assertWorkspacePermission(db, principal.actor.id, conversation.scope.organizationId, "conversation.create");
          const userMessage = getConversationMessage(db, input.userMessageId);
          if (!userMessage || userMessage.conversationId !== input.conversationId ||
              userMessage.role !== "user" || userMessage.authorId !== principal.actor.id) {
            throw new ConversationStoreError("CONVERSATION_MESSAGE_NOT_FOUND", "The founder message does not exist in this conversation.");
          }
          const existing = getConversationReply(db, input.conversationId, input.userMessageId);
          if (existing) return { existing, messages: [] as Array<{ role: "user" | "assistant"; content: string }> };
          const history = listConversationMessages(db, input.conversationId, 49);
          if (history[history.length - 1]?.id !== input.userMessageId) {
            throw new ConversationStoreError("CONVERSATION_MESSAGE_NOT_LATEST", "Only the latest founder message can request a model reply.");
          }
          const messages = history
            .filter(message => message.role === "user" || message.role === "assistant")
            .map(message => ({ role: message.role as "user" | "assistant", content: message.content }));
          const ventureContext = db.prepare(
            "SELECT o.name AS organization_name, v.name AS venture_name FROM ventures v JOIN organizations o ON o.id = v.organization_id WHERE v.id = ? AND v.organization_id = ?"
          ).get(conversation.scope.ventureId, conversation.scope.organizationId) as
            { organization_name: string; venture_name: string } | undefined;
          if (!ventureContext) throw new ConversationStoreError("CONVERSATION_NOT_FOUND", "The conversation scope is unavailable.");
          return { existing: null, messages, scope: conversation.scope, target: conversation.target,
            organizationName: ventureContext.organization_name, ventureName: ventureContext.venture_name };
        }).deferred();
        if (!context) return { ...base, ok: false, error: { code: "CONVERSATION_NOT_FOUND", message: "The conversation does not exist." } };
        if (context.existing) return { ...base, ok: true, result: { message: context.existing, replayed: true } };

        const generated = await generateModelResponse({
          providerType: input.providerType,
          modelId: input.modelId,
          messages: [
            { role: "system" as const, content: buildSidonSystemPrompt({
              organizationName: context.organizationName, ventureName: context.ventureName,
              scope: context.scope, target: context.target
            }) },
            ...context.messages
          ],
          ...(input.apiKey ? { apiKey: input.apiKey } : {})
        });
        const persisted = db.transaction(() => {
          const conversation = getConversation(db, input.conversationId);
          if (!conversation) throw new ConversationStoreError("CONVERSATION_NOT_FOUND", "The conversation does not exist.");
          assertConversationVisible(db, principal.actor.id, conversation.scope);
          const userMessage = getConversationMessage(db, input.userMessageId);
          if (!userMessage || userMessage.conversationId !== input.conversationId ||
              userMessage.role !== "user" || userMessage.authorId !== principal.actor.id) {
            throw new ConversationStoreError("CONVERSATION_MESSAGE_NOT_FOUND", "The founder message does not exist in this conversation.");
          }
          const existing = getConversationReply(db, input.conversationId, input.userMessageId);
          if (existing) return { message: existing, replayed: true };
          return appendTrustedConversationReply(db, {
            conversationId: input.conversationId,
            userMessageId: input.userMessageId,
            content: generated.content,
            modelId: generated.modelId,
            providerType: generated.providerType
          });
        })();
        return { ...base, ok: true, result: { ...persisted, providerType: generated.providerType, modelId: generated.modelId } };
      }


      case "models.nvidia.embeddings": {
        const input = nvidiaEmbeddingsCommandSchema.parse(request.payload);
        const result = await generateNvidiaEmbeddings(
          input.modelId,
          input.inputs,
          input.inputType,
          input.apiKey
        );
        return { ...base, ok: true, result };
      }

      case "models.nvidia.rerank": {
        const input = nvidiaRerankCommandSchema.parse(request.payload);
        const result = await rerankNvidiaPassages(
          input.modelId,
          input.query,
          input.passages,
          input.apiKey
        );
        return { ...base, ok: true, result };
      }


      case "models.nvidia.document.parse": {
        const input = nvidiaParseDocumentPageCommandSchema.parse(request.payload);
        const result = await parseNvidiaDocumentPage(input.modelId, input.imageDataUrl, input.apiKey);
        return { ...base, ok: true, result };
      }

      case "models.nvidia.vision.analyze": {
        const input = nvidiaImageAnalysisCommandSchema.parse(request.payload);
        const result = await analyzeNvidiaImage(input.modelId, input.prompt, input.imageDataUrl, input.apiKey);
        return { ...base, ok: true, result };
      }

      case "models.nvidia.safety.classify": {
        const input = nvidiaContentSafetyCommandSchema.parse(request.payload);
        const result = await classifyNvidiaContentSafety(input.modelId, input.input, input.responseText, input.apiKey);
        return { ...base, ok: true, result };
      }


      case "models.nvidia.structured.predict": {
        const input = nvidiaStructuredPredictionCommandSchema.parse(request.payload);
        const result = await runNvidiaStructuredPrediction(input.modelId, input.payload, input.apiKey);
        return { ...base, ok: true, result };
      }

      case "models.nvidia.pii.detect": {
        const input = nvidiaPiiDetectionCommandSchema.parse(request.payload);
        const result = await detectNvidiaPii(
          input.modelId,
          input.text,
          input.labels,
          {
            threshold: input.threshold,
            chunkLength: input.chunkLength,
            overlap: input.overlap,
            flatNer: input.flatNer,
            batchSize: input.batchSize
          },
          input.apiKey
        );
        return { ...base, ok: true, result };
      }

      case "models.nvidia.scientific.analyze": {
        const input = nvidiaIsingCalibrationCommandSchema.parse(request.payload);
        const result = await analyzeNvidiaIsingCalibrationPlot(
          input.modelId,
          input.prompt,
          input.imageDataUrl,
          input.apiKey,
          {
            maxTokens: input.maxTokens,
            temperature: input.temperature,
            topP: input.topP
          }
        );
        return { ...base, ok: true, result };
      }

      case "models.nvidia.bnr.enhance": {
        const input = nvidiaBnrEnhanceCommandSchema.parse(request.payload);
        const result = await enhanceNvidiaBnrAudio(
          input.modelId,
          input.dataRoot,
          input.inputPath,
          input.outputPath,
          input.intensityRatio,
          input.apiKey
        );
        return { ...base, ok: true, result };
      }

      case "models.ollama.status": {
        z.object({}).strict().parse(request.payload ?? {});
        const status = await getOllamaStatus();
        return { ...base, ok: true, result: status };
      }

      case "models.ollama.list": {
        z.object({}).strict().parse(request.payload ?? {});
        const inventory = await listOllamaModels();
        return { ...base, ok: true, result: inventory };
      }

      case "health.get":
        return { ...base, ok: true, result: { status: "ready", protocolVersion: PROTOCOL_VERSION, storage: "sqlite" } };

      case "workspace.conversations.create": {
        const input = workspaceConversationCreateCommandSchema.parse(request.payload);
        const outcome = db.transaction(() => {
          assertPersonalWorkspaceTaskAccess(db, principal.actor.id, input.workspaceId);
          try {
            return { kind: "success" as const, ...createWorkspaceConversation(db, input, principal.actor.id) };
          } catch (error) {
            if (error instanceof Error && error.message === "IDEMPOTENCY_CONFLICT") return { kind: "conflict" as const };
            throw error;
          }
        })();
        if (outcome.kind === "conflict") return { ...base, ok: false, error: { code: "IDEMPOTENCY_CONFLICT", message: "This idempotency key was already used with different conversation data in this workspace." } };
        return { ...base, ok: true, result: { conversation: outcome.conversation, replayed: outcome.replayed } };
      }

      case "workspace.conversations.list": {
        const input = workspaceConversationListCommandSchema.parse(request.payload);
        const conversations = db.transaction(() => {
          assertPersonalWorkspaceTaskAccess(db, principal.actor.id, input.workspaceId);
          return listWorkspaceConversations(db, input.workspaceId, input.limit);
        }).deferred();
        return { ...base, ok: true, result: { conversations } };
      }

      case "workspace.conversations.messages.list": {
        const input = workspaceConversationMessagesListCommandSchema.parse(request.payload);
        const result = db.transaction(() => {
          assertPersonalWorkspaceTaskAccess(db, principal.actor.id, input.workspaceId);
          const conversation = getWorkspaceConversation(db, input.workspaceId, input.conversationId);
          if (!conversation) return null;
          return { conversation, messages: listWorkspaceConversationMessages(db, input.conversationId, input.limit) };
        }).deferred();
        if (!result) return { ...base, ok: false, error: { code: "CONVERSATION_NOT_FOUND", message: "The personal conversation does not exist." } };
        return { ...base, ok: true, result };
      }

      case "workspace.conversations.messages.create": {
        const input = workspaceConversationMessageCreateCommandSchema.parse(request.payload);
        const outcome = db.transaction(() => {
          assertPersonalWorkspaceTaskAccess(db, principal.actor.id, input.workspaceId);
          const conversation = getWorkspaceConversation(db, input.workspaceId, input.conversationId);
          if (!conversation) return null;
          try {
            return { kind: "success" as const, ...appendWorkspaceConversationMessage(db, input, principal.actor.id) };
          } catch (error) {
            if (error instanceof Error && error.message === "IDEMPOTENCY_CONFLICT") return { kind: "conflict" as const };
            throw error;
          }
        })();
        if (!outcome) return { ...base, ok: false, error: { code: "CONVERSATION_NOT_FOUND", message: "The personal conversation does not exist." } };
        if (outcome.kind === "conflict") return { ...base, ok: false, error: { code: "IDEMPOTENCY_CONFLICT", message: "This message request key was already used with different content." } };
        return { ...base, ok: true, result: { message: outcome.message, replayed: outcome.replayed } };
      }

      case "workspace.conversations.reply": {
        const input = workspaceConversationReplyCommandSchema.parse(request.payload);
        const workspaceId = input.workspaceId;
        const context = db.transaction(() => {
          assertPersonalWorkspaceTaskAccess(db, principal.actor.id, workspaceId);
          const conversation = getWorkspaceConversation(db, workspaceId, input.conversationId);
          if (!conversation) return null;
          const userMessage = getConversationMessage(db, input.userMessageId);
          if (!userMessage || userMessage.conversationId !== input.conversationId ||
              userMessage.role !== "user" || userMessage.authorId !== principal.actor.id) {
            throw new ConversationStoreError("CONVERSATION_MESSAGE_NOT_FOUND", "The user message does not exist in this personal conversation.");
          }
          const existing = getConversationReply(db, input.conversationId, input.userMessageId);
          if (existing) return { existing, messages: [] as Array<{ role: "user" | "assistant"; content: string }>, workspaceName: "", knowledgeContext: "" };
          const history = listWorkspaceConversationMessages(db, input.conversationId, 49);
          if (history[history.length - 1]?.id !== input.userMessageId) {
            throw new ConversationStoreError("CONVERSATION_MESSAGE_NOT_LATEST", "Only the latest user message can request a model reply.");
          }
          const messages = history.filter(message => message.role === "user" || message.role === "assistant")
            .map(message => ({ role: message.role as "user" | "assistant", content: message.content }));
          const workspace = getWorkspaceById(db, workspaceId);
          if (!workspace || workspace.kind !== "personal" || workspace.status !== "active") return null;
          return { existing: null, messages, workspaceName: workspace.name, knowledgeContext: buildPersonalWorkspaceKnowledgeContext(db, workspaceId, userMessage.content) };
        }).deferred();
        if (!context) return { ...base, ok: false, error: { code: "CONVERSATION_NOT_FOUND", message: "The personal conversation does not exist." } };
        if (context.existing) return { ...base, ok: true, result: { message: context.existing, replayed: true } };

        const generated = await generateModelResponse({
          providerType: input.providerType,
          modelId: input.modelId,
          messages: [
            { role: "system" as const, content: buildPersonalSidonSystemPrompt({ actorType: principal.actor.type, workspaceName: context.workspaceName }) },
            ...(context.knowledgeContext ? [{ role: "system" as const, content: context.knowledgeContext }] : []),
            ...context.messages
          ],
          ...(input.apiKey ? { apiKey: input.apiKey } : {})
        });
        const persisted = db.transaction(() => {
          assertPersonalWorkspaceTaskAccess(db, principal.actor.id, workspaceId);
          const conversation = getWorkspaceConversation(db, workspaceId, input.conversationId);
          if (!conversation) throw new ConversationStoreError("CONVERSATION_NOT_FOUND", "The personal conversation does not exist.");
          const userMessage = getConversationMessage(db, input.userMessageId);
          if (!userMessage || userMessage.conversationId !== input.conversationId ||
              userMessage.role !== "user" || userMessage.authorId !== principal.actor.id) {
            throw new ConversationStoreError("CONVERSATION_MESSAGE_NOT_FOUND", "The user message does not exist in this personal conversation.");
          }
          const existing = getConversationReply(db, input.conversationId, input.userMessageId);
          if (existing) return { message: existing, replayed: true };
          return appendTrustedConversationReply(db, {
            conversationId: input.conversationId,
            userMessageId: input.userMessageId,
            content: generated.content,
            modelId: generated.modelId,
            providerType: generated.providerType
          });
        })();
        return { ...base, ok: true, result: { ...persisted, providerType: generated.providerType, modelId: generated.modelId } };
      }

      case "workspace.knowledge.documents.create": {
        if (principal.actor.type !== "founder" && principal.actor.type !== "human") {
          throw new KnowledgeStoreError("KNOWLEDGE_HUMAN_INGESTION_REQUIRED", "Only an authenticated human may add personal knowledge.");
        }
        const input = workspaceKnowledgeDocumentCreateCommandSchema.parse(request.payload);
        const outcome = db.transaction(() => {
          assertPersonalWorkspaceTaskAccess(db, principal.actor.id, input.workspaceId);
          try {
            return { kind: "success" as const, result: createWorkspaceKnowledgeDocument(db, input, principal.actor.id) };
          } catch (error) {
            if (error instanceof Error && error.message === "IDEMPOTENCY_CONFLICT") return { kind: "conflict" as const };
            throw error;
          }
        })();
        if (outcome.kind === "conflict") return { ...base, ok: false, error: { code: "IDEMPOTENCY_CONFLICT", message: "This knowledge ingestion key was already used with different source or document data." } };
        return { ...base, ok: true, result: outcome.result };
      }

      case "workspace.knowledge.sources.list": {
        const input = workspaceKnowledgeSourcesListCommandSchema.parse(request.payload);
        const sources = db.transaction(() => {
          assertPersonalWorkspaceTaskAccess(db, principal.actor.id, input.workspaceId);
          return listWorkspaceKnowledgeSources(db, input);
        }).deferred();
        return { ...base, ok: true, result: { sources } };
      }

      case "workspace.knowledge.documents.list": {
        const input = workspaceKnowledgeDocumentsListCommandSchema.parse(request.payload);
        const documentIds = db.transaction(() => {
          assertPersonalWorkspaceTaskAccess(db, principal.actor.id, input.workspaceId);
          return listWorkspaceKnowledgeDocumentIds(db, input);
        }).deferred();
        return { ...base, ok: true, result: { documentIds } };
      }

      case "workspace.knowledge.documents.get": {
        const input = z.object({
          workspaceId: z.string().trim().min(1).max(128),
          documentId: z.string().uuid()
        }).strict().parse(request.payload);
        const detail = db.transaction(() => {
          assertPersonalWorkspaceTaskAccess(db, principal.actor.id, input.workspaceId);
          return getWorkspaceKnowledgeDocumentContent(db, input.workspaceId, input.documentId);
        }).deferred();
        if (!detail) return { ...base, ok: false, error: { code: "KNOWLEDGE_DOCUMENT_NOT_FOUND", message: "This personal knowledge document does not exist in the selected workspace." } };
        return { ...base, ok: true, result: detail };
      }

      case "workspace.knowledge.entities.create": {
        if (principal.actor.type !== "founder" && principal.actor.type !== "human") {
          throw new WorkspaceKnowledgeGraphError("KNOWLEDGE_HUMAN_WRITE_REQUIRED", "Only an authenticated human may create personal knowledge entities.");
        }
        const input = workspaceKnowledgeEntityCreateCommandSchema.parse(request.payload);
        const entity = db.transaction(() => {
          assertPersonalWorkspaceTaskAccess(db, principal.actor.id, input.workspaceId);
          return createWorkspaceKnowledgeEntity(db, input, principal.actor.id);
        })();
        return { ...base, ok: true, result: { entity } };
      }

      case "workspace.knowledge.entities.list": {
        const input = workspaceKnowledgeEntityListCommandSchema.parse(request.payload);
        const entities = db.transaction(() => {
          assertPersonalWorkspaceTaskAccess(db, principal.actor.id, input.workspaceId);
          return listWorkspaceKnowledgeEntities(db, input);
        }).deferred();
        return { ...base, ok: true, result: { entities } };
      }

      case "workspace.knowledge.claims.create": {
        if (principal.actor.type !== "founder" && principal.actor.type !== "human") {
          throw new WorkspaceKnowledgeGraphError("KNOWLEDGE_HUMAN_WRITE_REQUIRED", "Only an authenticated human may add personal knowledge claims.");
        }
        const input = workspaceKnowledgeClaimCreateCommandSchema.parse(request.payload);
        const outcome = db.transaction(() => {
          assertPersonalWorkspaceTaskAccess(db, principal.actor.id, input.workspaceId);
          return createWorkspaceKnowledgeClaim(db, input, principal.actor.id);
        })();
        return { ...base, ok: true, result: outcome };
      }

      case "workspace.knowledge.claims.list": {
        const input = workspaceKnowledgeClaimListCommandSchema.parse(request.payload);
        const claims = db.transaction(() => {
          assertPersonalWorkspaceTaskAccess(db, principal.actor.id, input.workspaceId);
          return listWorkspaceKnowledgeClaims(db, input);
        }).deferred();
        return { ...base, ok: true, result: { claims } };
      }

      case "workspace.knowledge.claims.review": {
        if (principal.actor.type !== "founder" && principal.actor.type !== "human") {
          throw new WorkspaceKnowledgeGraphError("KNOWLEDGE_HUMAN_REVIEW_REQUIRED", "Only an authenticated human may review personal knowledge claims.");
        }
        const input = workspaceKnowledgeClaimReviewCommandSchema.parse(request.payload);
        const claim = db.transaction(() => {
          assertPersonalWorkspaceTaskAccess(db, principal.actor.id, input.workspaceId);
          return reviewWorkspaceKnowledgeClaim(db, input, principal.actor.id);
        })();
        return { ...base, ok: true, result: { claim } };
      }

      case "workspace.knowledge.graph.get": {
        const input = workspaceKnowledgeGraphQueryCommandSchema.parse(request.payload);
        const graph = db.transaction(() => {
          assertPersonalWorkspaceTaskAccess(db, principal.actor.id, input.workspaceId);
          return getWorkspaceKnowledgeGraph(db, input);
        }).deferred();
        return { ...base, ok: true, result: graph };
      }

      case "workspace.knowledge.search": {
        const input = workspaceKnowledgeSearchCommandSchema.parse(request.payload);
        const results = db.transaction(() => {
          assertPersonalWorkspaceTaskAccess(db, principal.actor.id, input.workspaceId);
          return searchWorkspaceKnowledge(db, input);
        }).deferred();
        return { ...base, ok: true, result: { results } };
      }

      case "workspace.tasks.create": {
        const input = workspaceTaskCreateSchema.parse(request.payload);
        const outcome = db.transaction(() => {
          assertPersonalWorkspaceTaskAccess(db, principal.actor.id, input.workspaceId);
          try {
            return { kind: "success" as const, ...createWorkspaceTask(db, { ...input, actorId: principal.actor.id }) };
          } catch (error) {
            if (error instanceof Error && error.message === "IDEMPOTENCY_CONFLICT") {
              return { kind: "conflict" as const };
            }
            throw error;
          }
        })();
        if (outcome.kind === "conflict") {
          return { ...base, ok: false, error: { code: "IDEMPOTENCY_CONFLICT", message: "This idempotency key was already used with different task data in this workspace." } };
        }
        return { ...base, ok: true, result: { task: outcome.task, replayed: outcome.replayed } };
      }

      case "workspace.tasks.list": {
        const input = workspaceTaskListSchema.parse(request.payload);
        const tasks = db.transaction(() => {
          assertPersonalWorkspaceTaskAccess(db, principal.actor.id, input.workspaceId);
          return listWorkspaceTasks(db, input.workspaceId, input.limit);
        }).deferred();
        return { ...base, ok: true, result: { tasks: tasks as WorkspaceTask[] } };
      }

      case "workspace.tasks.update": {
        const input = workspaceTaskUpdateSchema.parse(request.payload);
        try {
          const result = db.transaction(() => {
            assertPersonalWorkspaceTaskAccess(db, principal.actor.id, input.workspaceId);
            return updateWorkspaceTask(db, {
              workspaceId: input.workspaceId,
              taskId: input.taskId,
              title: input.title,
              description: input.description,
              actorId: principal.actor.id
            });
          })();
          return { ...base, ok: true, result };
        } catch (error) {
          if (error instanceof Error && error.message === "TASK_NOT_FOUND") {
            return { ...base, ok: false, error: { code: "TASK_NOT_FOUND", message: "The personal task does not exist." } };
          }
          throw error;
        }
      }

      case "workspace.tasks.status.set": {
        const input = workspaceTaskStatusSchema.parse(request.payload);
        try {
          const result = db.transaction(() => {
            assertPersonalWorkspaceTaskAccess(db, principal.actor.id, input.workspaceId);
            return setWorkspaceTaskStatus(db, {
              workspaceId: input.workspaceId,
              taskId: input.taskId,
              status: input.status,
              actorId: principal.actor.id
            });
          })();
          return { ...base, ok: true, result };
        } catch (error) {
          if (error instanceof Error && error.message === "TASK_NOT_FOUND") {
            return { ...base, ok: false, error: { code: "TASK_NOT_FOUND", message: "The personal task does not exist." } };
          }
          throw error;
        }
      }

      case "tasks.create": {
        const input = taskCreateSchema.parse(request.payload);
        const outcome = db.transaction(() => {
          const scope = input.scope;
          assertWorkspaceScopePermission(db, principal.actor.id, scope, "task.create");
          const existing = db.prepare("SELECT * FROM tasks WHERE organization_id=? AND venture_id=? AND idempotency_key=?")
            .get(scope.organizationId, scope.ventureId, input.idempotencyKey) as Record<string, unknown> | undefined;
          if (existing) {
            if (existing.title !== input.title || existing.description !== input.description) {
              return { kind: "conflict" as const };
            }
            return { kind: "success" as const, task: mapTask(existing), replayed: true };
          }
          const now = new Date().toISOString();
          const id = randomUUID();
          db.prepare("INSERT INTO tasks(id,workspace_id,organization_id,venture_id,title,description,status,idempotency_key,created_at,updated_at) VALUES(?,?,?,?,?,?,'queued',?,?,?)")
            .run(id, scope.organizationId, scope.organizationId, scope.ventureId, input.title, input.description, input.idempotencyKey, now, now);
          recordTaskStatusEvent(db, {
            taskId: id,
            workspaceId: scope.organizationId,
            actorId: principal.actor.id,
            fromStatus: null,
            toStatus: "queued",
            reason: "Venture task created",
            occurredAt: now
          });
          const row = db.prepare("SELECT * FROM tasks WHERE id=?").get(id) as Record<string, unknown>;
          return { kind: "success" as const, task: mapTask(row), replayed: false };
        })();
        if (outcome.kind === "conflict") {
          return { ...base, ok: false, error: { code: "IDEMPOTENCY_CONFLICT", message: "This idempotency key was already used with different task data in this workspace." } };
        }
        return { ...base, ok: true, result: { task: outcome.task, replayed: outcome.replayed } };
      }

      case "tasks.list": {
        const input = taskListSchema.parse(request.payload ?? {});
        const list = db.transaction(() => {
          const scope = input.scope;
          assertWorkspaceScopePermission(db, principal.actor.id, scope, "task.read");
          return db.prepare("SELECT * FROM tasks WHERE organization_id=? AND venture_id=? ORDER BY created_at DESC LIMIT ?")
            .all(scope.organizationId, scope.ventureId, input.limit) as Record<string, unknown>[];
        });
        const rows = list.deferred();
        return { ...base, ok: true, result: { tasks: rows.map(mapTask) } };
      }

      case "projects.create": {
        const input = projectCreateSchema.parse(request.payload);
        assertWorkspaceScopePermission(db, principal.actor.id, input.scope, "project.manage");
        const project = createProject(db, input, principal.actor.id);
        return { ...base, ok: true, result: { project } };
      }

      case "projects.list": {
        const input = projectListSchema.parse(request.payload);
        assertWorkspaceScopePermission(db, principal.actor.id, input.scope, "project.read");
        const projects = listProjects(db, input.scope, principal.actor.id, input.includeArchived);
        return { ...base, ok: true, result: { projects } };
      }

      case "workspaces.create": {
        const input = workspaceCreateSchema.parse(request.payload);
        const workspace = createWorkspaceWithVenture(db, input, principal.actor);
        return { ...base, ok: true, result: workspace };
      }

      case "workspaces.personal.create": {
        const input = personalWorkspaceCreateSchema.parse(request.payload);
        const workspace = createPersonalWorkspace(db, principal.actor, input.name);
        return { ...base, ok: true, result: { workspace } };
      }

      case "organizations.create": {
        const input = organizationCreateSchema.parse(request.payload);
        const organization = createOrganization(db, input, requireFounderActor(principal));
        return { ...base, ok: true, result: { organization } };
      }

      case "ventures.create": {
        const input = ventureCreateSchema.parse(request.payload);
        const venture = db.transaction(() => {
          assertOrganizationAccess(db, principal.actor.id, input.organizationId);
          assertWorkspacePermission(db, principal.actor.id, input.organizationId, "venture.manage");
          return createVenture(db, input, principal.actor);
        })();
        return { ...base, ok: true, result: { venture } };
      }

      case "workspaces.list": {
        const workspaces = db.transaction(() =>
          listAccessibleWorkspaces(db, principal.actor.id)
        ).deferred();
        return { ...base, ok: true, result: { workspaces } };
      }

      case "scopes.list": {
        const result = db.transaction(() => {
          const scopes = listAccessibleScopeDetails(db, principal.actor.id);
          const defaultScope = resolveOptionalDefaultScope(db, principal.actor.id);
          return { scopes, defaultScope };
        }).deferred();
        return { ...base, ok: true, result };
      }

      case "workspace.role.set": {
        const input = workspaceRoleChangeSchema.parse(request.payload);
        const role = db.transaction(() => {
          assertWorkspaceScopePermission(db, principal.actor.id, input.scope, "workspace.roles.assign");
          if (input.actorId === principal.actor.id) {
            throw new WorkspaceAuthorizationError("SELF_ROLE_CHANGE_FORBIDDEN", "You cannot change your own workspace role.");
          }
          assertScopeAccess(db, input.actorId, input.scope);
          const currentWorkspaceMembership = db.prepare(
            "SELECT event_type FROM scope_membership_events WHERE actor_id=? AND organization_id=? AND venture_id IS NULL ORDER BY sequence DESC LIMIT 1"
          ).get(input.actorId, input.scope.organizationId) as Record<string, unknown> | undefined;
          if (currentWorkspaceMembership?.event_type !== "granted") {
            db.prepare("INSERT INTO scope_membership_events(id,actor_id,organization_id,venture_id,event_type,changed_by,reason,occurred_at) VALUES(?,?,?,NULL,'granted',?,?,?)")
              .run(randomUUID(), input.actorId, input.scope.organizationId, principal.actor.id, "Workspace role assigned", new Date().toISOString());
          }
          recordWorkspaceRole(db, {
            actorId: input.actorId,
            organizationId: input.scope.organizationId,
            role: input.role,
            state: "granted",
            changedBy: principal.actor.id,
            reason: input.reason
          });
          return getWorkspaceRole(db, input.actorId, input.scope.organizationId);
        })();
        return { ...base, ok: true, result: { actorId: input.actorId, role } };
      }

      case "workspace.access.get": {
        const input = workspaceAccessGetSchema.parse(request.payload);
        const access = db.transaction(() => {
          assertScopeAccess(db, principal.actor.id, input.scope);
          return {
            role: getWorkspaceRole(db, principal.actor.id, input.scope.organizationId),
            permissions: listWorkspacePermissions(db, principal.actor.id, input.scope.organizationId)
          };
        })();
        return { ...base, ok: true, result: access };
      }

      case "workspace.members.list": {
        const input = workspaceMemberListSchema.parse(request.payload);
        const members = db.transaction(() => {
          assertWorkspaceScopePermission(db, principal.actor.id, input.scope, "workspace.members.manage");
          return listWorkspaceMembers(db, input.scope.organizationId);
        })();
        return { ...base, ok: true, result: { members } };
      }

      case "workspace.members.remove": {
        const input = workspaceMemberRemoveSchema.parse(request.payload);
        db.transaction(() => {
          const actorRole = assertWorkspaceScopePermission(db, principal.actor.id, input.scope, "workspace.members.manage");
          if (input.actorId === principal.actor.id) {
            throw new WorkspaceAuthorizationError("SELF_REMOVAL_FORBIDDEN", "You cannot remove your own workspace membership.");
          }
          const targetRole = getWorkspaceRole(db, input.actorId, input.scope.organizationId);
          if (!targetRole) throw new WorkspaceMembershipError("WORKSPACE_MEMBER_NOT_FOUND", "The account is not an active member of this workspace.");
          if (actorRole !== "owner" && (targetRole === "owner" || targetRole === "administrator")) {
            throw new WorkspaceAuthorizationError("WORKSPACE_PERMISSION_DENIED", "Only a workspace owner may remove an owner or administrator.");
          }
          removeWorkspaceMember(db, input.actorId, input.scope.organizationId, principal.actor.id, input.reason);
        })();
        return { ...base, ok: true, result: { removed: true } };
      }

      case "workspace.owner-transfers.create": {
        const input = workspaceOwnerTransferCreateSchema.parse(request.payload);
        assertScopeAccess(db, principal.actor.id, input.scope);
        const transfer = createWorkspaceOwnerTransfer(db, input, principal.actor.id);
        return { ...base, ok: true, result: { transfer } };
      }

      case "workspace.owner-transfers.list": {
        const input = workspaceOwnerTransferListSchema.parse(request.payload);
        const transfers = db.transaction(() => {
          assertScopeAccess(db, principal.actor.id, input.scope);
          return listWorkspaceOwnerTransfers(db, input.scope.organizationId, principal.actor.id);
        })();
        return { ...base, ok: true, result: { transfers } };
      }

      case "workspace.owner-transfers.accept": {
        const input = workspaceOwnerTransferAcceptSchema.parse(request.payload);
        const transfer = acceptWorkspaceOwnerTransfer(db, input.transferId, principal.actor.id);
        return { ...base, ok: true, result: { transfer } };
      }

      case "workspace.owner-transfers.cancel": {
        const input = workspaceOwnerTransferCancelSchema.parse(request.payload);
        assertScopeAccess(db, principal.actor.id, input.scope);
        cancelWorkspaceOwnerTransfer(db, input.transferId, input.scope.organizationId, principal.actor.id, input.reason);
        return { ...base, ok: true, result: { cancelled: true } };
      }

      case "workspace.invitations.create": {
        const input = workspaceInvitationCreateSchema.parse(request.payload);
        const created = db.transaction(() => {
          assertWorkspaceScopePermission(db, principal.actor.id, input.scope, "workspace.members.manage");
          if (input.role !== "member" && input.role !== "guest") {
            assertWorkspaceScopePermission(db, principal.actor.id, input.scope, "workspace.roles.assign");
          }
          return createWorkspaceInvitation(db, input, principal.actor.id);
        })();
        return { ...base, ok: true, result: created };
      }

      case "workspace.invitations.list": {
        const input = workspaceInvitationListSchema.parse(request.payload);
        const invitations = db.transaction(() => {
          assertWorkspaceScopePermission(db, principal.actor.id, input.scope, "workspace.members.manage");
          return listWorkspaceInvitations(db, input.scope.organizationId);
        })();
        return { ...base, ok: true, result: { invitations } };
      }

      case "workspace.invitations.revoke": {
        const input = workspaceInvitationRevokeSchema.parse(request.payload);
        db.transaction(() => {
          assertWorkspaceScopePermission(db, principal.actor.id, input.scope, "workspace.members.manage");
          revokeWorkspaceInvitation(db, input.invitationId, input.scope.organizationId, principal.actor.id, input.reason);
        })();
        return { ...base, ok: true, result: { revoked: true } };
      }

      case "workspace.invitations.accept": {
        const input = workspaceInvitationAcceptSchema.parse(request.payload);
        const invitation = db.transaction(() =>
          acceptWorkspaceInvitation(db, input.token, principal.actor.id)
        )();
        return { ...base, ok: true, result: { invitation } };
      }

      case "scope.membership.set": {
        const input = scopeMembershipChangeSchema.parse(request.payload);
        setScopeMembership(db, {
          actorId: input.actorId,
          organizationId: input.organizationId,
          ...(input.ventureId === undefined ? {} : { ventureId: input.ventureId }),
          state: input.state,
          reason: input.reason
        }, requireFounderActor(principal));
        return { ...base, ok: true, result: { updated: true } };
      }

      default:
        return { ...base, ok: false, error: { code: "OPERATION_NOT_ALLOWED", message: "This operation is not available in the current runtime." } };
    }
  } catch (error) {
    if (error instanceof ProjectStoreError) {
      return { ...base, ok: false, error: { code: error.code, message: error.message } };
    }
    if (error instanceof PolicyStoreError) {
      return { ...base, ok: false, error: { code: error.code, message: error.message } };
    }
    if (error instanceof WorkspaceMembershipRegistryError) {
      return { ...base, ok: false, error: { code: error.code, message: error.message } };
    }
    if (error instanceof WorkspaceMembershipError) {
      return { ...base, ok: false, error: { code: error.code, message: error.message } };
    }
    if (error instanceof WorkspaceInvitationError) {
      return { ...base, ok: false, error: { code: error.code, message: error.message } };
    }
    if (error instanceof WorkspaceOwnerTransferError) {
      return { ...base, ok: false, error: { code: error.code, message: error.message } };
    }
    if (error instanceof WorkspaceAuthorizationError) {
      return { ...base, ok: false, error: { code: error.code, message: error.message } };
    }
    if (error instanceof Error && error.name === "ZodError") {
      return { ...base, ok: false, error: { code: "VALIDATION_FAILED", message: "The request payload did not pass validation." } };
    }
    if (error instanceof NvidiaSpecialistProviderError) {
      return { ...base, ok: false, error: { code: error.code, message: error.message } };
    }
    if (error instanceof NvidiaProviderError) {
      return { ...base, ok: false, error: { code: error.code, message: error.message } };
    }
    if (error instanceof ModelGatewayError) {
      return { ...base, ok: false, error: { code: error.code, message: error.message } };
    }
    if (error instanceof WorkspaceKnowledgeGraphError) {
      return { ...base, ok: false, error: { code: error.code, message: error.message } };
    }
    if (error instanceof KnowledgeGraphError) {
      return { ...base, ok: false, error: { code: error.code, message: error.message } };
    }
    if (error instanceof KnowledgeStoreError) {
      return { ...base, ok: false, error: { code: error.code, message: error.message } };
    }
    if (error instanceof ConversationStoreError) {
      return { ...base, ok: false, error: { code: error.code, message: error.message } };
    }
    if (error instanceof OllamaProviderError) {
      return { ...base, ok: false, error: { code: error.code, message: error.message } };
    }
    if (error instanceof IdentityStoreError) {
      return { ...base, ok: false, error: { code: error.code, message: error.message } };
    }
    if (error instanceof ModelHubStoreError) {
      return { ...base, ok: false, error: { code: error.code, message: error.message } };
    }
    if (error instanceof AgentRunWorkerError) {
      return { ...base, ok: false, error: { code: error.code, message: error.message } };
    }
    if (error instanceof OperationTransitionError || error instanceof ProcedureRegistryError || error instanceof RegistryError || error instanceof AgentExecutionError) {
      return { ...base, ok: false, error: { code: error.code, message: error.message } };
    }
    if (error instanceof OrganizationStoreError) {
      return { ...base, ok: false, error: { code: error.code, message: error.message } };
    }
    return { ...base, ok: false, error: { code: "INTERNAL_ERROR", message: "The runtime could not complete the request." } };
  }
}

function handleUnauthenticated(db: Database.Database, request: RuntimeRequest): RuntimeResponse {
  const base = { version: PROTOCOL_VERSION, requestId: request.requestId };
  try {
    if (request.version !== PROTOCOL_VERSION) {
      return { ...base, ok: false, error: { code: "PROTOCOL_VERSION_UNSUPPORTED", message: "Unsupported protocol version." } };
    }
    switch (request.operation) {
      case "health.get":
        return { ...base, ok: true, result: { status: "ready", protocolVersion: PROTOCOL_VERSION, storage: "sqlite" } };
      case "auth.status":
        return { ...base, ok: true, result: { bootstrapRequired: identityBootstrapRequired(db) } };
      case "auth.bootstrap": {
        const input = identityBootstrapSchema.parse(request.payload);
        const session = bootstrapFounderIdentity(db, input);
        return { ...base, ok: true, result: { sessionToken: session.sessionToken, expiresAt: session.expiresAt, identity: session.identity } };
      }
      case "auth.login": {
        const input = identityLoginSchema.parse(request.payload);
        const session = authenticateIdentity(db, input);
        return { ...base, ok: true, result: { sessionToken: session.sessionToken, expiresAt: session.expiresAt, identity: session.identity } };
      }
      case "repository.inventory.authorize": {
        const input = z.object({
          invocationId: z.string().trim().min(1).max(128),
          organizationId: z.string().trim().min(1).max(128),
          ventureId: z.string().trim().min(1).max(128),
          projectId: z.string().trim().min(1).max(128),
          rootId: z.string().trim().min(1).max(128),
          rootVersion: z.number().int().min(1),
          maxDepth: z.number().int().min(1).max(8),
          maxEntries: z.number().int().min(1).max(5000)
        }).strict().parse(request.payload);
        const authorization = authorizeRepositoryInventory(db, {
          ...input,
          now: new Date().toISOString()
        });
        return { ...base, ok: true, result: { authorized: true, ...authorization } };
      }
      case "repository.read.authorize": {
        const input = z.object({
          invocationId: z.string().trim().min(1).max(128),
          organizationId: z.string().trim().min(1).max(128),
          ventureId: z.string().trim().min(1).max(128),
          projectId: z.string().trim().min(1).max(128),
          rootId: z.string().trim().min(1).max(128),
          rootVersion: z.number().int().min(1),
          relativePath: z.string().min(1).max(4096),
          maxBytes: z.number().int().min(1).max(256 * 1024)
        }).strict().parse(request.payload);
        const authorization = authorizeRepositoryRead(db, {
          ...input,
          now: new Date().toISOString()
        });
        return { ...base, ok: true, result: { authorized: true, ...authorization } };
      }
      default:
        return { ...base, ok: false, error: { code: "AUTHENTICATION_REQUIRED", message: "Sign in before using SIDON." } };
    }
  } catch (error) {
    if (error instanceof Error && error.name === "ZodError") {
      return { ...base, ok: false, error: { code: "VALIDATION_FAILED", message: "The request payload did not pass validation." } };
    }
    if (error instanceof IdentityStoreError || error instanceof ToolAuthorizationError) {
      return { ...base, ok: false, error: { code: error.code, message: error.message } };
    }
    return { ...base, ok: false, error: { code: "INTERNAL_ERROR", message: "The runtime could not complete the request." } };
  }
}

function attach(socket: Socket, capability: Buffer, db: Database.Database): void {
  socket.setEncoding("utf8");
  socket.setTimeout(15000);
  let buffer = "";
  let authenticated = false;
  let principal: RuntimePrincipal | undefined;
  // Keep the bearer token only in native-host memory so each request can
  // revalidate revocation and account status after the initial handshake.
  let sessionToken: string | undefined;
  let requestQueue: Promise<void> = Promise.resolve();

  socket.on("timeout", () => socket.destroy());
  socket.on("error", () => undefined);
  socket.on("data", (chunk: string) => {
    buffer += chunk;
    while (true) {
      const at = buffer.indexOf("\n");
      if (at < 0) {
        if (Buffer.byteLength(buffer, "utf8") > MAX_FRAME_BYTES) socket.destroy();
        return;
      }
      const line = buffer.slice(0, at);
      buffer = buffer.slice(at + 1);
      if (Buffer.byteLength(line, "utf8") > MAX_FRAME_BYTES) {
        socket.destroy();
        return;
      }
      if (!line) continue;

      let message: unknown;
      try {
        message = JSON.parse(line);
      } catch {
        socket.destroy();
        return;
      }
      if (typeof message !== "object" || message === null || Array.isArray(message)) {
        socket.destroy();
        return;
      }

      if (!authenticated) {
        const hello = message as { type?: string; version?: number; capability?: string; sessionToken?: string | null };
        if (hello.type !== "hello" || hello.version !== PROTOCOL_VERSION
          || typeof hello.capability !== "string" || !equalSecret(hello.capability, capability)) {
          send(socket, { version: PROTOCOL_VERSION, requestId: "handshake", ok: false, error: { code: "UNAUTHENTICATED", message: "Native-host authentication failed." } });
          socket.end();
          return;
        }
        try {
          if (typeof hello.sessionToken === "string" && hello.sessionToken.length > 0) {
            const session = resolveAuthenticatedSession(db, hello.sessionToken);
            if (!session) {
              send(socket, { version: PROTOCOL_VERSION, requestId: "handshake", ok: false, error: { code: "SESSION_INVALID", message: "The desktop session has expired or was revoked. Sign in again." } });
              socket.end();
              return;
            }
            sessionToken = hello.sessionToken;
            principal = createRuntimePrincipal(session.identity, session.sessionId);
          }
        } catch {
          send(socket, { version: PROTOCOL_VERSION, requestId: "handshake", ok: false, error: { code: "PRINCIPAL_UNAVAILABLE", message: "The authenticated identity could not be initialised." } });
          socket.end();
          return;
        }
        authenticated = true;
        send(socket, { version: PROTOCOL_VERSION, requestId: "handshake", ok: true, result: { authenticated: true, sessionAuthenticated: Boolean(principal) } });
        continue;
      }

      const request = message as RuntimeRequest;
      if (typeof request.requestId !== "string" || typeof request.operation !== "string") {
        socket.destroy();
        return;
      }
      const requestPrincipal = principal;
      const requestTimeout = request.operation === "conversations.reply" || request.operation === "workspace.conversations.reply" ? 150_000 : 15_000;
      socket.setTimeout(requestTimeout);
      requestQueue = requestQueue.then(async () => {
        if (requestPrincipal && sessionToken) {
          const currentSession = resolveAuthenticatedSession(db, sessionToken);
          if (!currentSession
            || currentSession.sessionId !== requestPrincipal.sessionId
            || currentSession.identity.id !== requestPrincipal.actor.id) {
            if (!socket.destroyed) {
              send(socket, {
                version: PROTOCOL_VERSION,
                requestId: request.requestId,
                ok: false,
                error: { code: "SESSION_INVALID", message: "This session has expired or was revoked. Sign in again." }
              });
              socket.end();
            }
            return;
          }
        }
        const response = requestPrincipal
          ? await handle(db, request, requestPrincipal)
          : handleUnauthenticated(db, request);
        if (!socket.destroyed) {
          send(socket, response);
          socket.setTimeout(15_000);
        }
      }).catch(() => {
        if (!socket.destroyed) {
          send(socket, { version: PROTOCOL_VERSION, requestId: request.requestId, ok: false, error: { code: "INTERNAL_ERROR", message: "The runtime could not complete the request." } });
          socket.setTimeout(15_000);
        }
      });
    }
  });
}

export async function startRuntimeServer(options: Options): Promise<Server> {
  const db = openRuntimeDatabase(options.databasePath);
  // The runtime server owns the local socket. Reconcile unfinished adapter calls
  // before accepting requests; never replay an invocation whose outcome is unknown.
  recoverInterruptedToolInvocations(db, new Date().toISOString());
  const capability = Buffer.from(options.capability);
  const repositoryBrokerClient = createRepositoryBrokerClient({
    socketPath: options.repositoryBrokerSocketPath,
    capability: options.repositoryBrokerCapability
  });
  const toolAdapters = new ToolAdapterRegistry();
  registerRepositoryReadAdapter(toolAdapters, repositoryBrokerClient);
  registerRepositoryInventoryAdapter(toolAdapters, repositoryBrokerClient);
  if (existsSync(options.socketPath)) unlinkSync(options.socketPath);
  const server = createServer(socket => attach(socket, capability, db));
  repositoryBrokerClients.set(server, repositoryBrokerClient);
  runtimeToolAdapterRegistries.set(server, toolAdapters);
  runtimeDatabases.set(server, db);
  server.once("close", () => {
    agentWorkerLoops.get(server)?.stop();
    repositoryBrokerClients.delete(server);
    runtimeToolAdapterRegistries.delete(server);
    runtimeDatabases.delete(server);
    db.close();
    if (existsSync(options.socketPath)) unlinkSync(options.socketPath);
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(options.socketPath, () => {
      server.off("error", reject);
      try {
        chmodSync(options.socketPath, 0o600);
        resolve();
      } catch (error) {
        server.close();
        reject(error);
      }
    });
  });
  return server;
}
