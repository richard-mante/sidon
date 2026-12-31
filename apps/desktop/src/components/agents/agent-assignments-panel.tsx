import { useEffect, useMemo, useState, type FormEvent } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { AgentAssignment, AgentAssignmentEvent, AgentRun, AgentRunEvent, Operation, Agent, Scope } from "@/app/contracts";
import type { AgentAssignmentCreateCommand } from "@sidon/contracts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";

type AssignmentDraft = Omit<AgentAssignmentCreateCommand, "scope"> & { projectId?: string };

type Project = { id: string; name: string; status: "active" | "archived" };
type ProjectListResponse = { projects: Project[] };
type RepositoryRoot = {
  id: string;
  project_id: string;
  display_name: string;
  version: number;
  revoked: boolean;
};

type Props = {
  agents: Agent[];
  operations: Operation[];
  assignments: AgentAssignment[];
  runs: AgentRun[];
  busy: boolean;
  health: boolean;
  canManage: boolean;
  canQueueRuns: boolean;
  canVerifyRuns: boolean;
  hasScope: boolean;
  scope: Scope | null;
  canReadProjects: boolean;
  onCreate: (input: AssignmentDraft) => Promise<void>;
  onDecide: (id: string, expectedVersion: number, decision: "approve" | "reject", reason: string) => Promise<void>;
  onLoadHistory: (id: string) => Promise<AgentAssignmentEvent[]>;
  onCreateRun: (assignment: AgentAssignment) => Promise<void>;
  onLoadRunHistory: (run: AgentRun) => Promise<AgentRunEvent[]>;
  onVerifyRun: (run: AgentRun, decision: "approve" | "reject", summary: string, criteriaResults: Array<{ criterionId: string; passed: boolean; evidenceRefs: string[] }>) => Promise<void>;
};

function lines(value: string): string[] {
  return [...new Set(value.split("\n").map(item => item.trim()).filter(Boolean))];
}

function formatDate(value?: string): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
}

export function AgentAssignmentsPanel({ agents, operations, assignments, runs, busy, health, canManage, canQueueRuns, canVerifyRuns, hasScope, scope, canReadProjects, onCreate, onDecide, onLoadHistory, onCreateRun, onLoadRunHistory, onVerifyRun }: Props) {
  const [formOpen, setFormOpen] = useState(false);
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectsLoading, setProjectsLoading] = useState(false);
  const [projectLoadError, setProjectLoadError] = useState("");
  const [repositoryRoots, setRepositoryRoots] = useState<RepositoryRoot[]>([]);
  const [rootsLoading, setRootsLoading] = useState(false);
  const [selectedRootIds, setSelectedRootIds] = useState<string[]>([]);
  const [agentId, setAgentId] = useState("");
  const [operationId, setOperationId] = useState("");
  const [objective, setObjective] = useState("");
  const [inputRefsText, setInputRefsText] = useState("");
  const [toolRefsText, setToolRefsText] = useState("");
  const [permissionRefsText, setPermissionRefsText] = useState("");
  const [maxAttempts, setMaxAttempts] = useState("1");
  const [maxDurationSeconds, setMaxDurationSeconds] = useState("1800");
  const [maxCostAmount, setMaxCostAmount] = useState("");
  const [maxCostCurrency, setMaxCostCurrency] = useState("GHS");
  const [formError, setFormError] = useState("");
  const [decisionTarget, setDecisionTarget] = useState<AgentAssignment | null>(null);
  const [decisionReason, setDecisionReason] = useState("");
  const [decisionError, setDecisionError] = useState("");
  const [selectedAssignmentId, setSelectedAssignmentId] = useState<string | null>(null);
  const [history, setHistory] = useState<AgentAssignmentEvent[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [runHistory, setRunHistory] = useState<AgentRunEvent[]>([]);
  const [runHistoryLoading, setRunHistoryLoading] = useState(false);
  const [runHistoryError, setRunHistoryError] = useState("");
  const [verificationSummary, setVerificationSummary] = useState("");
  const [criterionResults, setCriterionResults] = useState<Record<string, boolean>>({});
  const [criterionEvidence, setCriterionEvidence] = useState<Record<string, string>>({});
  const [verificationBusy, setVerificationBusy] = useState(false);

  const eligibleOperations = useMemo(() => operations.filter(operation =>
    ["classified", "planning", "awaiting_approval", "ready"].includes(operation.status) &&
    Boolean(operation.procedure) && operation.acceptanceCriteria.length > 0
  ), [operations]);
  const selectedRun = runs.find(run => run.id === selectedRunId) ?? null;
  const selectedRunAssignment = selectedRun ? assignments.find(item => item.id === selectedRun.assignmentId) ?? null : null;
  const selectedRunHandoff = [...runHistory].reverse().find(event => event.eventType === "agent.run.verifying");
  const selectedRunHandoffPayload = selectedRunHandoff?.payload as { summary?: string; evidenceRefs?: string[]; evidenceDetails?: Array<{ reference: string; toolRef: string; adapterVersion: string; payloadDigest: string; outputDigest: string; createdAt: string; receipt: unknown }> } | undefined;
  const submittedEvidenceRefs = Array.isArray(selectedRunHandoffPayload?.evidenceRefs) ? selectedRunHandoffPayload.evidenceRefs.filter((value): value is string => typeof value === "string") : [];
  const submittedEvidenceDetails = Array.isArray(selectedRunHandoffPayload?.evidenceDetails) ? selectedRunHandoffPayload.evidenceDetails : [];
  const selectedAgent = agents.find(agent => agent.profile.agentId === agentId) ?? null;
  const selectedOperation = eligibleOperations.find(operation => operation.id === operationId) ?? null;
  const selectedProjectId = selectedOperation?.scope.projectId ?? "";
  const selectedProject = projects.find(project => project.id === selectedProjectId) ?? null;
  const selectedAgentHasProjectScope = Boolean(selectedProjectId && selectedAgent?.profile.scope.projectIds.includes(selectedProjectId));
  const selectedAgentHasRepositoryGrant = Boolean(selectedAgent &&
    lines(toolRefsText).some(tool => selectedAgent.profile.toolRefs.includes(tool) &&
      (tool === "repository.inventory" || tool === "repository.read")) &&
    lines(permissionRefsText).some(reference => selectedAgent.profile.permissionGrantRefs.includes(reference)));
  const selectedRoots = repositoryRoots.filter(root =>
    root.project_id === selectedProjectId && selectedRootIds.includes(root.id) && !root.revoked
  );
  const selectedAssignment = assignments.find(assignment => assignment.id === selectedAssignmentId) ?? null;
  const pendingCount = assignments.filter(assignment => assignment.status === "proposed").length;
  const approvedCount = assignments.filter(assignment => assignment.status === "approved").length;

  useEffect(() => {
    let cancelled = false;
    if (!formOpen || !scope || !canReadProjects) {
      setProjects([]);
      setProjectsLoading(false);
      setRootsLoading(false);
      setRepositoryRoots([]);
      setSelectedRootIds([]);
      return;
    }
    setProjectsLoading(true);
    setProjectLoadError("");
    void invoke<ProjectListResponse>("list_projects", {
      organizationId: scope.organizationId,
      ventureId: scope.ventureId,
      includeArchived: false
    }).then(response => {
      if (!cancelled) setProjects(response.projects);
    }).catch(error => {
      if (!cancelled) {
        setProjects([]);
        setProjectLoadError(error instanceof Error ? error.message : String(error));
      }
    }).finally(() => {
      if (!cancelled) setProjectsLoading(false);
    });
    return () => { cancelled = true; };
  }, [formOpen, scope?.organizationId, scope?.ventureId, canReadProjects]);

  useEffect(() => {
    let cancelled = false;
    if (!formOpen || !scope || !selectedProjectId || !canReadProjects || !selectedAgentHasProjectScope || !selectedAgentHasRepositoryGrant) {
      setRootsLoading(false);
      setRepositoryRoots([]);
      setSelectedRootIds([]);
      return;
    }
    setRootsLoading(true);
    setProjectLoadError("");
    void invoke<RepositoryRoot[]>("list_project_repository_roots", {
      organizationId: scope.organizationId,
      ventureId: scope.ventureId,
      projectId: selectedProjectId
    }).then(response => {
      if (!cancelled) {
        setRepositoryRoots(response.filter(root => !root.revoked));
        setSelectedRootIds([]);
      }
    }).catch(error => {
      if (!cancelled) {
        setRepositoryRoots([]);
        setSelectedRootIds([]);
        setProjectLoadError(error instanceof Error ? error.message : String(error));
      }
    }).finally(() => {
      if (!cancelled) setRootsLoading(false);
    });
    return () => { cancelled = true; };
  }, [formOpen, scope?.organizationId, scope?.ventureId, selectedProjectId, canReadProjects, selectedAgentHasProjectScope, selectedAgentHasRepositoryGrant]);

  function openProposal(agent?: Agent) {
    const nextAgent = agent ?? agents[0];
    const nextOperation = eligibleOperations[0];
    setAgentId(nextAgent?.profile.agentId ?? "");
    setRepositoryRoots([]);
    setSelectedRootIds([]);
    setProjectLoadError("");
    setOperationId(nextOperation?.id ?? "");
    setObjective(nextAgent?.profile.mission ?? nextOperation?.objective ?? "");
    setInputRefsText(nextOperation?.inputRefs.join("\n") ?? "");
    setToolRefsText(nextAgent?.profile.toolRefs.join("\n") ?? "");
    setPermissionRefsText(nextAgent?.profile.permissionGrantRefs.join("\n") ?? "");
    setMaxAttempts("1");
    setMaxDurationSeconds("1800");
    setMaxCostAmount("");
    setMaxCostCurrency("GHS");
    setFormError("");
    setFormOpen(true);
  }

  async function submitProposal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedAgent || !selectedOperation) {
      setFormError("Choose an agent and a classified operation with acceptance criteria.");
      return;
    }
    if (selectedOperation.scope.projectId &&
        (!canReadProjects || !selectedAgentHasProjectScope || !selectedProject)) {
      setFormError("The selected agent must have explicit access to the operation's project before it can receive this assignment.");
      return;
    }
    const amount = Number(maxCostAmount);
    const attempts = Number(maxAttempts);
    const duration = Number(maxDurationSeconds);
    const currency = maxCostCurrency.trim().toUpperCase();
    if (!Number.isFinite(amount) || amount < 0 || !Number.isInteger(attempts) || attempts < 1 || attempts > 20 ||
        !Number.isInteger(duration) || duration < 1 || duration > 86400 || !/^[A-Z]{3}$/.test(currency)) {
      setFormError("Enter a valid cost limit, currency code, attempt count and duration.");
      return;
    }
    const allowedToolRefs = lines(toolRefsText);
    const permissionGrantRefs = lines(permissionRefsText);
    const invalidTools = allowedToolRefs.filter(ref => !selectedAgent.profile.toolRefs.includes(ref));
    const invalidPermissions = permissionGrantRefs.filter(ref => !selectedAgent.profile.permissionGrantRefs.includes(ref));
    if (invalidTools.length || invalidPermissions.length) {
      setFormError("Requested tools and permissions must already exist on this agent profile.");
      return;
    }
    setFormError("");
    try {
      await onCreate({
        operationId: selectedOperation.id,
        agentId: selectedAgent.profile.agentId,
        profileVersion: selectedAgent.profile.profileVersion,
        objective: objective.trim(),
        inputRefs: [
          ...lines(inputRefsText).filter(reference => !reference.startsWith("repository-root:")),
          ...selectedRoots.map(root => `repository-root:${root.id}@${root.version}`)
        ],
        ...(selectedProject && selectedAgentHasProjectScope ? { projectId: selectedProject.id } : {}),
        dependsOnAssignmentIds: [],
        acceptanceCriteria: selectedOperation.acceptanceCriteria,
        allowedToolRefs,
        permissionGrantRefs,
        ...(selectedAgent.profile.budgetPolicyRef ? { budgetPolicyRef: selectedAgent.profile.budgetPolicyRef } : {}),
        limits: {
          maxAttempts: attempts,
          maxDurationSeconds: duration,
          maxCost: { amount, currency }
        },
        idempotencyKey: window.crypto.randomUUID()
      });
      setFormOpen(false);
    } catch (error) {
      setFormError(String(error));
    }
  }

  async function inspectAssignment(assignment: AgentAssignment) {
    setSelectedAssignmentId(assignment.id);
    setHistory([]);
    setHistoryError("");
    setHistoryLoading(true);
    try {
      setHistory(await onLoadHistory(assignment.id));
    } catch (error) {
      setHistoryError(String(error));
    } finally {
      setHistoryLoading(false);
    }
  }

  async function inspectRun(run: AgentRun) {
    setSelectedRunId(run.id); setRunHistory([]); setRunHistoryError("");
    setVerificationSummary(""); setCriterionResults({}); setCriterionEvidence({}); setRunHistoryLoading(true);
    try {
      const events = await onLoadRunHistory(run); setRunHistory(events);
      // The founder must write an independent verification summary; never prefill the agent's own claim.
    } catch (error) { setRunHistoryError(String(error)); }
    finally { setRunHistoryLoading(false); }
  }

  async function submitRunVerification(decision: "approve" | "reject") {
    if (!selectedRun || !selectedRunAssignment || !verificationSummary.trim()) return;
    const criteria = selectedRunAssignment.acceptanceCriteria.map(criterion => ({
      criterionId: criterion.id, passed: criterionResults[criterion.id] === true,
      evidenceRefs: lines(criterionEvidence[criterion.id] ?? "")
    }));
    setVerificationBusy(true);
    try { await onVerifyRun(selectedRun, decision, verificationSummary.trim(), criteria); setSelectedRunId(null); }
    catch (error) { setRunHistoryError(String(error)); }
    finally { setVerificationBusy(false); }
  }

  async function submitDecision(decision: "approve" | "reject") {
    if (!decisionTarget || decisionReason.trim().length < 3) {
      setDecisionError("Provide a short reason for this decision.");
      return;
    }
    setDecisionError("");
    try {
      await onDecide(decisionTarget.id, decisionTarget.version, decision, decisionReason.trim());
      setDecisionTarget(null);
      setDecisionReason("");
    } catch (error) {
      setDecisionError(String(error));
    }
  }

  return (
    <>
      <section className="panel mt-5">
        <div className="panel-heading">
          <div><span className="section-kicker">GOVERNED DELEGATION</span><h2>Agent assignments</h2></div>
          <div className="flex items-center gap-2">
            <span className="count-pill">{assignments.length} proposals</span>
            {canManage && <Button size="sm" onClick={() => openProposal()} disabled={busy || !health || !hasScope || !agents.some(agent => agent.currentLifecycle === "active") || !eligibleOperations.length}>Propose work</Button>}
          </div>
        </div>
        <p className="mt-2 max-w-3xl text-xs leading-6 text-muted-foreground">Proposals connect a specialist profile to a classified operation, recorded acceptance criteria and explicit limits. Founder approval authorizes the proposal only. Queueing is separate and requires an active agent with a pinned local planning model.</p>
        <div className="mt-4 grid grid-cols-3 gap-2">
          <div className="rounded-lg border border-white/10 bg-white/[0.025] p-3"><small className="text-[9px] uppercase tracking-wider text-slate-500">Total proposals</small><strong className="mt-1 block text-xl text-slate-100">{assignments.length}</strong></div>
          <div className="rounded-lg border border-white/10 bg-white/[0.025] p-3"><small className="text-[9px] uppercase tracking-wider text-slate-500">Awaiting decision</small><strong className="mt-1 block text-xl text-amber-200">{pendingCount}</strong></div>
          <div className="rounded-lg border border-white/10 bg-white/[0.025] p-3"><small className="text-[9px] uppercase tracking-wider text-slate-500">Approved proposals</small><strong className="mt-1 block text-xl text-cyan-100">{approvedCount}</strong></div>
        </div>
        {!eligibleOperations.length && <div className="mt-4 rounded-lg border border-amber-300/15 bg-amber-300/[0.04] p-3 text-xs leading-5 text-amber-100/75">To propose work, first classify an operation and attach its published procedure and acceptance criteria in Operations.</div>}
        {assignments.length === 0 ? (
          <div className="empty-state compact-empty"><strong>No assignment proposals yet</strong><p>Once an operation is classified, you can propose bounded work for a registered agent.</p></div>
        ) : (
          <div className="mt-4 grid gap-2">
            {assignments.map(assignment => {
              const agent = agents.find(item => item.profile.agentId === assignment.agentId);
              const operation = operations.find(item => item.id === assignment.operationId);
              return <article key={assignment.id} className="grid gap-3 rounded-xl border border-white/10 bg-white/[0.02] p-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2"><strong className="text-sm text-slate-100">{agent?.profile.name ?? assignment.agentId}</strong><span className="rounded-md border border-white/10 px-2 py-1 text-[9px] uppercase tracking-wider text-slate-400">{assignment.status.replaceAll("_", " ")}</span><span className="text-[9px] text-slate-500">v{assignment.version}</span></div>
                  <p className="mt-1 text-xs text-slate-300">{assignment.objective}</p>
                  <p className="mt-1 text-[10px] text-slate-500">{operation?.objective ?? assignment.operationId} · {assignment.limits.maxCost.amount} {assignment.limits.maxCost.currency} limit · {assignment.limits.maxDurationSeconds}s</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="outline" size="sm" onClick={() => void inspectAssignment(assignment)}>Inspect</Button>
                  {canManage && assignment.status === "proposed" && <Button size="sm" onClick={() => { setDecisionTarget(assignment); setDecisionReason(""); setDecisionError(""); }} disabled={busy}>Review</Button>}
                  {canQueueRuns && assignment.status === "approved" && !agent?.hasPlanningModelRoute && <small className="text-[10px] text-amber-200/70">Assign a planning model in Model Hub</small>}
                  {canQueueRuns && assignment.status === "approved" && agent?.hasPlanningModelRoute && !runs.some(run => run.assignmentId === assignment.id && ["queued", "starting", "running", "awaiting_approval", "verifying"].includes(run.status)) &&
                    <Button size="sm" disabled={busy || !health} onClick={() => void onCreateRun(assignment)}>Queue run</Button>}
                </div>
              </article>;
            })}
          </div>
        )}
      </section>

      <section className="panel mt-5">
        <div className="panel-heading"><div><span className="section-kicker">EXECUTION / VERIFICATION</span><h2>Agent runs</h2></div><span className="count-pill">{runs.length} runs</span></div>
        {runs.length === 0 ? <div className="empty-state compact-empty"><strong>No agent runs yet</strong><p>Approve a bounded assignment, then queue its first run.</p></div> :
          <div className="mt-4 grid gap-2">{runs.map(run => {
            const assignment = assignments.find(item => item.id === run.assignmentId);
            const agent = assignment ? agents.find(item => item.profile.agentId === assignment.agentId) : null;
            return <article key={run.id} className="grid gap-3 rounded-xl border border-white/10 bg-white/[0.02] p-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
              <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><strong className="text-sm text-slate-100">{agent?.profile.name ?? assignment?.agentId ?? run.assignmentId}</strong><span className="rounded-md border border-white/10 px-2 py-1 text-[9px] uppercase tracking-wider text-slate-400">{run.status.replaceAll("_", " ")}</span><span className="text-[9px] text-slate-500">Attempt {run.attempt}</span></div>
                <p className="mt-1 text-xs text-slate-300">{assignment?.objective ?? run.assignmentId}</p>
                <p className="mt-1 text-[10px] text-slate-500">{run.modelProfileId ? `Model ${run.modelProfileId} · v${run.modelProfileVersion}` : "Waiting for a pinned local planning model"} · Updated {formatDate(run.updatedAt)}</p></div>
              <Button variant="outline" size="sm" onClick={() => void inspectRun(run)}>Inspect run</Button>
            </article>;
          })}</div>}
      </section>

      <Sheet open={Boolean(selectedRun)} onOpenChange={open => { if (!open) setSelectedRunId(null); }}>
        <SheetContent><SheetHeader><span className="section-kicker">RUN / AUDIT INSPECTOR</span><SheetTitle>{selectedRunAssignment?.objective ?? "Agent run"}</SheetTitle><SheetDescription>Execution status, worker evidence and independent founder acceptance.</SheetDescription></SheetHeader>
          <SheetBody>{selectedRun && <div className="grid gap-4 p-1 text-xs text-slate-300">
            <div className="flex items-center justify-between rounded-lg border border-white/10 bg-white/[0.025] p-3"><strong>{selectedRun.status.replaceAll("_", " ")}</strong><span>Attempt {selectedRun.attempt} · v{selectedRun.version}</span></div>
            {runHistoryLoading ? <p>Loading run history…</p> : runHistoryError ? <p role="alert" className="text-rose-200">{runHistoryError}</p> :
              <section className="grid gap-3 rounded-lg border border-white/10 p-3"><span className="text-[9px] uppercase tracking-wider text-slate-500">Recorded events</span>
                {runHistory.length === 0 ? <p>No events recorded.</p> : runHistory.map(event => {
                  const payload = event.payload as { reason?: string; summary?: string; evidenceCount?: number; code?: string };
                  return <div key={event.id} className="border-l border-cyan-200/20 pl-3"><strong>{event.eventType.replaceAll(".", " ")}</strong><p>{payload.summary ?? payload.reason ?? payload.code ?? "Event recorded by the trusted runtime."}</p>{typeof payload.evidenceCount === "number" && <small>{payload.evidenceCount} evidence receipts submitted</small>}<small className="block text-slate-500">{event.actorId} · {formatDate(event.occurredAt)}</small></div>;
                })}</section>}
            {selectedRunHandoffPayload?.summary && <section className="grid gap-2 rounded-lg border border-white/10 bg-white/[0.02] p-3"><small className="text-slate-500">Agent summary</small><p>{selectedRunHandoffPayload.summary}</p></section>}
            {submittedEvidenceRefs.length > 0 && <section className="grid gap-1 rounded-lg border border-white/10 bg-white/[0.02] p-3"><small className="text-slate-500">Submitted evidence references</small>{submittedEvidenceRefs.map(reference => <code key={reference} className="break-all text-[10px]">{reference}</code>)}</section>}
            {submittedEvidenceDetails.length > 0 && <section className="grid gap-2 rounded-lg border border-white/10 bg-white/[0.02] p-3">
              <small className="text-slate-500">Runtime-verified receipt details</small>
              {submittedEvidenceDetails.map(detail => <details key={detail.reference} className="rounded-md border border-white/10 bg-white/[0.02] p-3">
                <summary className="cursor-pointer text-xs text-slate-200">{detail.toolRef} · {detail.adapterVersion}</summary>
                <div className="mt-2 grid gap-2 text-[10px] text-slate-400">
                  <p>Created {formatDate(detail.createdAt)}</p>
                  <p className="break-all">Payload SHA-256: {detail.payloadDigest}</p>
                  <p className="break-all">Output SHA-256: {detail.outputDigest}</p>
                  <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words rounded bg-black/20 p-2">{JSON.stringify(detail.receipt, null, 2)}</pre>
                </div>
              </details>)}
            </section>}
            {selectedRun.status === "verifying" && selectedRunAssignment && canVerifyRuns && <section className="grid gap-3 rounded-lg border border-white/10 bg-white/[0.02] p-3">
              <div><strong>Independent acceptance review</strong><p className="mt-1 text-[10px] leading-5 text-slate-500">Review the submitted evidence and mark each criterion based on what you can verify. The agent cannot approve its own work.</p></div>

              {selectedRunAssignment.acceptanceCriteria.map(criterion => <div key={criterion.id} className="grid gap-2 rounded-md bg-white/[0.025] p-3">
                <label className="flex items-start gap-2"><input type="checkbox" checked={criterionResults[criterion.id] === true} onChange={event => setCriterionResults(current => ({ ...current, [criterion.id]: event.target.checked }))}/><span><strong>{criterion.description}</strong><small className="ml-1 text-slate-500">{criterion.mandatory ? "Required" : "Optional"}</small></span></label>
                <Label>Evidence references (one per line)<Textarea value={criterionEvidence[criterion.id] ?? ""} onChange={event => setCriterionEvidence(current => ({ ...current, [criterion.id]: event.target.value }))} rows={2} placeholder={submittedEvidenceRefs.join("\n") || "No tool receipts submitted"}/></Label>
              </div>)}
              <Label>Founder verification summary<Textarea value={verificationSummary} onChange={event => setVerificationSummary(event.target.value)} rows={3} maxLength={2000} placeholder="Record what you checked and why the outcome passes or fails." required/></Label>
              <div className="flex flex-wrap justify-end gap-2">
                <Button variant="destructive" disabled={busy || verificationBusy || !verificationSummary.trim() || !selectedRunAssignment.acceptanceCriteria.some(item => item.mandatory && criterionResults[item.id] !== true)} onClick={() => void submitRunVerification("reject")}>Reject run</Button>
                <Button disabled={busy || verificationBusy || !verificationSummary.trim() || !selectedRunAssignment.acceptanceCriteria.filter(item => item.mandatory).every(item => criterionResults[item.id] === true)} onClick={() => void submitRunVerification("approve")}>Approve completion</Button>
              </div>
            </section>}
            {selectedRun.status !== "verifying" && <p className="text-[10px] leading-5 text-slate-500">Founder verification becomes available when the worker submits its evidence package. A queued run without a model profile remains queued until Model Hub has a local planning route.</p>}
          </div>}</SheetBody>
        </SheetContent>
      </Sheet>

      <Sheet open={formOpen} onOpenChange={setFormOpen}>
        <SheetContent>
          <SheetHeader><span className="section-kicker">BOUNDED DELEGATION</span><SheetTitle>Propose an agent assignment</SheetTitle><SheetDescription>Define the objective and limits. The proposal must reference an operation's recorded acceptance criteria.</SheetDescription></SheetHeader>
          <SheetBody>
            <form className="grid gap-4 p-1" onSubmit={event => void submitProposal(event)}>
              <Label>Agent profile
                <select value={agentId} disabled={!agents.some(agent => agent.currentLifecycle === "active")} onChange={event => { const next = agents.find(agent => agent.profile.agentId === event.target.value); setAgentId(event.target.value); setSelectedRootIds([]); setToolRefsText(next?.profile.toolRefs.join("\n") ?? ""); setPermissionRefsText(next?.profile.permissionGrantRefs.join("\n") ?? ""); setObjective(next?.profile.mission ?? objective); }} className="mt-2 h-10 w-full rounded-md border border-white/10 bg-[#0b121b] px-3 text-xs text-slate-200" required>
                  <option value="">Choose an agent</option>
                  {agents.filter(agent => agent.currentLifecycle === "active").map(agent => <option key={agent.profile.agentId} value={agent.profile.agentId}>{agent.profile.name}</option>)}
                </select>
              </Label>
              <div className="rounded-lg border border-white/10 bg-white/[0.02] p-3">
                <div className="text-[9px] uppercase tracking-wider text-slate-500">Operation project scope</div>
                {selectedProjectId ? <p className="mt-1 text-xs text-slate-300">{projectsLoading ? "Loading project…" : selectedProject?.name ?? selectedProjectId}</p> :
                  <p className="mt-1 text-xs text-slate-400">Venture-wide operation — repository access is unavailable.</p>}
                {selectedProjectId && selectedAgent && !selectedAgentHasProjectScope &&
                  <p className="mt-2 text-[10px] leading-5 text-amber-100/70">This agent profile is not scoped to the operation's project. Create a profile with explicit project access before assigning repository work.</p>}
                {selectedProjectId && selectedAgentHasProjectScope && !selectedAgentHasRepositoryGrant &&
                  <p className="mt-2 text-[10px] leading-5 text-amber-100/70">This assignment has no matching read-only repository tool and permission grant. Restore the agent profile's repository refs before attaching folders.</p>}
              </div>
              {selectedProject && selectedAgentHasProjectScope && selectedAgentHasRepositoryGrant && <div className="rounded-lg border border-white/10 bg-white/[0.02] p-3">
                <div className="text-[9px] uppercase tracking-wider text-slate-500">Repository folders available to this assignment</div>
                {rootsLoading ? <p className="mt-2 text-xs text-slate-400">Loading registered folders…</p> :
                  repositoryRoots.length === 0 ? <p className="mt-2 text-xs text-slate-400">No active repository folders are registered for this project.</p> :
                  <div className="mt-2 grid gap-2">{repositoryRoots.map(root => <label key={root.id} className="flex items-center gap-2 text-xs text-slate-300">
                    <input type="checkbox" checked={selectedRootIds.includes(root.id)} disabled={!selectedRootIds.includes(root.id) && selectedRootIds.length >= 10} onChange={event => setSelectedRootIds(current => event.target.checked ? [...current, root.id] : current.filter(id => id !== root.id))} />
                    <span>{root.display_name} <small className="text-slate-500">· registration v{root.version}</small></span>
                  </label>)}</div>}
                <p className="mt-2 text-[10px] leading-5 text-slate-500">Select up to 10 folders. Only selected folders are attached to this assignment; the native broker still verifies each registration and version at access time.</p>
              </div>}
              {projectLoadError && <p role="alert" className="text-[10px] text-rose-200">{projectLoadError}</p>}
              <Label>Classified operation
                <select value={operationId} onChange={event => { const next = eligibleOperations.find(operation => operation.id === event.target.value); setOperationId(event.target.value); setSelectedRootIds([]); setProjectLoadError(""); setInputRefsText(next?.inputRefs.join("\n") ?? ""); }} className="mt-2 h-10 w-full rounded-md border border-white/10 bg-[#0b121b] px-3 text-xs text-slate-200" required>
                  <option value="">Choose an operation</option>
                  {eligibleOperations.map(operation => <option key={operation.id} value={operation.id}>{operation.objective.slice(0, 90)} · {operation.status}</option>)}
                </select>
              </Label>
              {selectedOperation && <div className="rounded-lg border border-cyan-200/10 bg-cyan-200/[0.03] p-3"><span className="text-[9px] uppercase tracking-wider text-cyan-100/60">Recorded acceptance criteria</span><ul className="mt-2 grid gap-2">{selectedOperation.acceptanceCriteria.map(item => <li key={item.id} className="text-[10px] leading-5 text-slate-300"><strong>{item.mandatory ? "Required · " : "Optional · "}</strong>{item.description}</li>)}</ul></div>}
              <Label>Assignment objective<Textarea value={objective} onChange={event => setObjective(event.target.value)} rows={3} maxLength={4000} placeholder="Describe the exact deliverable this agent should produce." required /></Label>
              <Label>Input references (one per line)<Textarea value={inputRefsText} onChange={event => setInputRefsText(event.target.value)} rows={2} placeholder="knowledge://source/brief" /></Label>
              <div className="grid gap-3 sm:grid-cols-2">
                <Label>Allowed tool references (one per line)<Textarea value={toolRefsText} onChange={event => setToolRefsText(event.target.value)} rows={3} placeholder={selectedAgent?.profile.toolRefs.join("\n") || "No tools currently referenced"} /></Label>
                <Label>Permission references (one per line)<Textarea value={permissionRefsText} onChange={event => setPermissionRefsText(event.target.value)} rows={3} placeholder={selectedAgent?.profile.permissionGrantRefs.join("\n") || "No permissions currently referenced"} /></Label>
              </div>
              <p className="-mt-2 text-[10px] leading-5 text-muted-foreground">Only references already present on the selected agent profile can be requested. Leaving these blank gives this assignment no tool or permission references.</p>
              <div className="grid grid-cols-2 gap-3">
                <Label>Maximum attempts<Input type="number" min={1} max={20} step={1} value={maxAttempts} onChange={event => setMaxAttempts(event.target.value)} required /></Label>
                <Label>Maximum duration (seconds)<Input type="number" min={1} max={86400} step={1} value={maxDurationSeconds} onChange={event => setMaxDurationSeconds(event.target.value)} required /></Label>
                <Label>Maximum cost<Input type="number" min={0} step="0.01" value={maxCostAmount} onChange={event => setMaxCostAmount(event.target.value)} placeholder="Enter a limit" required /></Label>
                <Label>Currency code<Input value={maxCostCurrency} onChange={event => setMaxCostCurrency(event.target.value)} maxLength={3} required /></Label>
              </div>
              {selectedAgent?.profile.budgetPolicyRef && <p className="text-[10px] text-slate-500">Budget policy reference: {selectedAgent.profile.budgetPolicyRef}</p>}
              {formError && <p role="alert" className="rounded-md border border-rose-300/20 bg-rose-300/[0.05] p-3 text-xs text-rose-200">{formError}</p>}
              <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setFormOpen(false)}>Cancel</Button><Button type="submit" disabled={busy || !health || !hasScope || !selectedAgent || selectedAgent.currentLifecycle !== "active" || !selectedOperation || !objective.trim()}>Save proposal</Button></div>
            </form>
          </SheetBody>
        </SheetContent>
      </Sheet>

      <Sheet open={Boolean(decisionTarget)} onOpenChange={open => { if (!open) setDecisionTarget(null); }}>
        <SheetContent>
          <SheetHeader><span className="section-kicker">FOUNDER DECISION</span><SheetTitle>Review assignment proposal</SheetTitle><SheetDescription>Approval records your decision only. It does not start the agent or authorize unconfigured runtime capabilities.</SheetDescription></SheetHeader>
          <SheetBody>
            <div className="grid gap-4 p-1">
              <div className="rounded-lg border border-white/10 bg-white/[0.025] p-3"><strong className="text-xs text-slate-100">{decisionTarget?.objective}</strong><p className="mt-2 text-[10px] text-slate-500">Profile {decisionTarget?.agentId} · {decisionTarget?.limits.maxCost.amount} {decisionTarget?.limits.maxCost.currency} maximum</p></div>
              <Label>Decision reason<Textarea value={decisionReason} onChange={event => setDecisionReason(event.target.value)} rows={4} maxLength={2000} placeholder="Explain why you approve or reject this exact proposal." required /></Label>
              {decisionError && <p role="alert" className="text-xs text-rose-200">{decisionError}</p>}
              <div className="flex flex-wrap justify-end gap-2"><Button type="button" variant="outline" onClick={() => setDecisionTarget(null)}>Cancel</Button><Button type="button" variant="destructive" disabled={busy || decisionReason.trim().length < 3} onClick={() => void submitDecision("reject")}>Reject proposal</Button><Button type="button" disabled={busy || decisionReason.trim().length < 3} onClick={() => void submitDecision("approve")}>Approve proposal</Button></div>
            </div>
          </SheetBody>
        </SheetContent>
      </Sheet>

      <Sheet open={Boolean(selectedAssignment)} onOpenChange={open => { if (!open) setSelectedAssignmentId(null); }}>
        <SheetContent>
          <SheetHeader><span className="section-kicker">ASSIGNMENT / AUDIT INSPECTOR</span><SheetTitle>{selectedAssignment?.objective ?? "Assignment details"}</SheetTitle><SheetDescription>Persisted proposal data and append-only decision history.</SheetDescription></SheetHeader>
          <SheetBody>
            {selectedAssignment && <div className="grid gap-4 p-1 text-xs text-slate-300">
              <div className="flex items-center justify-between rounded-lg border border-white/10 bg-white/[0.025] p-3"><strong>{selectedAssignment.status.replaceAll("_", " ")}</strong><span>Version {selectedAssignment.version}</span></div>
              <section className="grid gap-2 rounded-lg border border-white/10 p-3"><span className="text-[9px] uppercase tracking-wider text-slate-500">Execution limits</span><p>{selectedAssignment.limits.maxAttempts} attempts · {selectedAssignment.limits.maxDurationSeconds} seconds</p><p>{selectedAssignment.limits.maxCost.amount} {selectedAssignment.limits.maxCost.currency} maximum</p></section>
              <section className="grid gap-2 rounded-lg border border-white/10 p-3"><span className="text-[9px] uppercase tracking-wider text-slate-500">Capability references</span><p>Tools: {selectedAssignment.allowedToolRefs.join(", ") || "None"}</p><p>Permissions: {selectedAssignment.permissionGrantRefs.join(", ") || "None"}</p></section>
              <section className="grid gap-2 rounded-lg border border-white/10 p-3"><span className="text-[9px] uppercase tracking-wider text-slate-500">Recorded history</span>{historyLoading ? <p>Loading events…</p> : historyError ? <p className="text-rose-200">{historyError}</p> : history.length ? history.map(event => {
                const payload = event.payload as { reason?: string };
                return <div key={event.id} className="border-l border-cyan-200/20 pl-3"><strong>{event.eventType.replaceAll(".", " ")}</strong><p>{payload.reason ?? "Event recorded by the trusted runtime."}</p><small className="text-slate-500">{event.actorId} · {formatDate(event.occurredAt)}</small></div>;
              }) : <p>No history events found.</p>}</section>
              {selectedAssignment.status === "approved" && <p className="rounded-lg border border-amber-200/15 bg-amber-200/[0.04] p-3 text-amber-100/75">Approved proposal. Queue a run when its local planning model route is configured.</p>}
            </div>}
          </SheetBody>
        </SheetContent>
      </Sheet>
    </>
  );
}
