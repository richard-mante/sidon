import { useCallback, useEffect, useState, useRef, type FormEvent, type ReactNode } from "react";
import { invoke } from "@tauri-apps/api/core";

type Task = { id: string; title: string; description: string; status: "queued"; createdAt: string };
type Operation = { id: string; objective: string; category: string; priority: "low" | "normal" | "high" | "urgent"; risk: string | null; status: string; createdAt: string; updatedAt: string; version: number };
type Procedure = { definition: { id: string; version: string; title: string; domain: string; ownerRole: string; createdBy: string; contentDigest: string }; currentLifecycle: string };
const defaultProcedureSteps = [{ id: "assess-and-execute", order: 1, title: "Assess and complete the work", instructions: "Describe the exact work, verify prerequisites, execute only authorized actions, and capture evidence.", responsibleRole: "engineering-specialist", requiredSkillRefs: [], toolRefs: [], permissionRefs: [], outputContracts: [], evidenceRequired: ["completion-evidence"] }];
const defaultProcedureCriteria = [{ id: "outcome-verified", description: "The requested outcome meets the approved scope and is independently verified.", mandatory: true, verificationMethod: "human", evidenceType: "verification-report" }];
type Health = { status: string; protocolVersion: number; storage: string };
type ScopeRef = { organizationId: string; ventureId: string };
type Scope = ScopeRef & { organizationName: string; organizationSlug: string; ventureName: string; ventureSlug: string };
type ScopeResponse = { scopes: Scope[]; defaultScope: ScopeRef };
type WorkspaceResponse = { organization: { id: string }; venture: { id: string } };
const scopeKey = (scope: ScopeRef | null | undefined) => scope ? `${scope.organizationId}:${scope.ventureId}` : "";

function Icon({ name }: { name: "spark" | "plus" | "refresh" | "arrow" | "layers" | "activity" | "shield" }) {
  const paths: Record<string, ReactNode> = {
    spark: <><path d="m12 2 1.8 6.2L20 10l-6.2 1.8L12 18l-1.8-6.2L4 10l6.2-1.8L12 2Z" /><path d="m19 14 .9 2.1L22 17l-2.1.9L19 20l-.9-2.1L16 17l2.1-.9L19 14Z" /></>,
    plus: <><path d="M12 5v14M5 12h14" /></>,
    refresh: <><path d="M20 7v5h-5" /><path d="M4 17v-5h5" /><path d="M5.6 9a7 7 0 0 1 11.6-2L20 12M4 12l2.8 5a7 7 0 0 0 11.6-2" /></>,
    arrow: <><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></>,
    layers: <><path d="m12 3 9 5-9 5-9-5 9-5Z" /><path d="m3 12 9 5 9-5M3 16l9 5 9-5" /></>,
    activity: <><path d="M3 12h4l3-8 4 16 3-8h4" /></>,
    shield: <><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" /><path d="m9 12 2 2 4-4" /></>
  };
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>;
}

export default function App() {
  const [health, setHealth] = useState<Health | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [operations, setOperations] = useState<Operation[]>([]);
  const [procedures, setProcedures] = useState<Procedure[]>([]);
  const [scopes, setScopes] = useState<Scope[]>([]);
  const [selectedScope, setSelectedScope] = useState<Scope | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [objective, setObjective] = useState("");
  const [category, setCategory] = useState("engineering");
  const [priority, setPriority] = useState<"low" | "normal" | "high" | "urgent">("normal");
  const [procedureFormOpen, setProcedureFormOpen] = useState(false);
  const [procedureId, setProcedureId] = useState("engineering.general-work");
  const [procedureVersion, setProcedureVersion] = useState("1.0.0");
  const [procedureTitle, setProcedureTitle] = useState("General engineering work");
  const [procedureDomain, setProcedureDomain] = useState("engineering");
  const [procedureOwnerRole, setProcedureOwnerRole] = useState("operations-manager");
  const [procedureTrigger, setProcedureTrigger] = useState("An engineering operation has been accepted for assessment.");
  const [procedurePurpose, setProcedurePurpose] = useState("Provide a repeatable, auditable method for completing engineering work safely.");
  const [procedureScope, setProcedureScope] = useState("Engineering work within this workspace's ventures.");
  const [procedureExclusions, setProcedureExclusions] = useState("");
  const [procedureRiskClasses, setProcedureRiskClasses] = useState<string[]>(["low", "moderate"]);
  const [procedureInputs, setProcedureInputs] = useState("operation.request.v1");
  const [procedurePreconditions, setProcedurePreconditions] = useState("Operation is classified and has an approved objective.");
  const [procedureStepsJson, setProcedureStepsJson] = useState(JSON.stringify(defaultProcedureSteps, null, 2));
  const [procedureCriteriaJson, setProcedureCriteriaJson] = useState(JSON.stringify(defaultProcedureCriteria, null, 2));
  const [procedureExceptions, setProcedureExceptions] = useState("Stop and escalate when scope, authorization, or acceptance criteria cannot be met.");
  const [procedureRecoveryPlan, setProcedureRecoveryPlan] = useState("Stop further actions, preserve logs and artifacts, record the failure, and return the operation for reassessment.");
  const [procedureEvaluationSuite, setProcedureEvaluationSuite] = useState("evals.engineering.general-work.v1");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [diagnostics, setDiagnostics] = useState(false);
  const [workspaceFormOpen, setWorkspaceFormOpen] = useState(false);
  const [workspaceName, setWorkspaceName] = useState("");
  const [workspaceSlug, setWorkspaceSlug] = useState("");
  const [ventureName, setVentureName] = useState("");
  const [ventureSlug, setVentureSlug] = useState("");
  const refreshGeneration = useRef(0);

  const refresh = useCallback(async (preferredScope?: ScopeRef) => {
    const generation = ++refreshGeneration.current;
    try {
      const [runtimeHealth, scopeResponse] = await Promise.all([
        invoke<Health>("runtime_health"),
        invoke<ScopeResponse>("list_scopes")
      ]);
      if (generation !== refreshGeneration.current) return;
      const requestedKey = scopeKey(preferredScope ?? selectedScope ?? scopeResponse.defaultScope);
      const nextScope = scopeResponse.scopes.find(scope => scopeKey(scope) === requestedKey)
        ?? scopeResponse.scopes.find(scope => scopeKey(scope) === scopeKey(scopeResponse.defaultScope))
        ?? scopeResponse.scopes[0]
        ?? null;

      setHealth(runtimeHealth);
      setScopes(scopeResponse.scopes);
      setSelectedScope(previous => nextScope && scopeKey(previous) === scopeKey(nextScope) ? previous : nextScope);

      if (nextScope) {
        const [taskResponse, operationResponse, procedureResponse] = await Promise.all([
          invoke<{ tasks: Task[] }>("list_tasks", {
            organizationId: nextScope.organizationId,
            ventureId: nextScope.ventureId
          }),
          invoke<{ operations: Operation[] }>("list_operations", {
            organizationId: nextScope.organizationId,
            ventureId: nextScope.ventureId,
            limit: 50
          }),
          invoke<{ procedures: Procedure[] }>("list_procedures", {
            organizationId: nextScope.organizationId,
            ventureId: nextScope.ventureId,
            limit: 50
          })
        ]);
        if (generation !== refreshGeneration.current) return;
        setTasks(taskResponse.tasks);
        setOperations(operationResponse.operations);
        setProcedures(procedureResponse.procedures);
      } else {
        setTasks([]);
        setOperations([]);
        setProcedures([]);
      }
      setMessage("");
    } catch (error) {
      if (generation !== refreshGeneration.current) return;
      setHealth(null);
      setMessage(String(error));
    }
  }, [selectedScope]);

  useEffect(() => { void refresh(); }, [refresh]);

  async function createTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!title.trim() || busy || !selectedScope) return;
    setBusy(true);
    try {
      await invoke("create_task", {
        title: title.trim(),
        description: description.trim(),
        idempotencyKey: crypto.randomUUID(),
        organizationId: selectedScope.organizationId,
        ventureId: selectedScope.ventureId
      });
      setTitle("");
      setDescription("");
      await refresh(selectedScope);
    } catch (error) {
      setMessage(String(error));
    } finally {
      setBusy(false);
    }
  }

  async function createOperation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!objective.trim() || !category.trim() || busy || !selectedScope) return;
    setBusy(true);
    try {
      await invoke("create_operation", {
        objective: objective.trim(),
        category: category.trim(),
        priority,
        organizationId: selectedScope.organizationId,
        ventureId: selectedScope.ventureId,
        idempotencyKey: crypto.randomUUID()
      });
      setObjective("");
      await refresh(selectedScope);
    } catch (error) {
      setMessage(String(error));
    } finally {
      setBusy(false);
    }
  }

  async function cancelOperation(operation: Operation) {
    if (busy) return;
    setBusy(true);
    try {
      await invoke("transition_operation", {
        operationId: operation.id,
        expectedVersion: operation.version,
        from: operation.status,
        to: "cancelled",
        reason: "Cancelled by the founder"
      });
      await refresh(selectedScope ?? undefined);
    } catch (error) {
      setMessage(String(error));
    } finally {
      setBusy(false);
    }
  }

  async function createProcedure(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !selectedScope || !procedureId.trim() || !procedureVersion.trim() || procedureRiskClasses.length === 0) return;
    setBusy(true);
    try {
      const splitLines = (value: string) => value.split("\\n").map(line => line.trim()).filter(Boolean);
      const definition = {
        id: procedureId.trim(),
        version: procedureVersion.trim(),
        title: procedureTitle.trim(),
        domain: procedureDomain.trim(),
        ownerRole: procedureOwnerRole.trim(),
        trigger: procedureTrigger.trim(),
        purpose: procedurePurpose.trim(),
        scope: procedureScope.trim(),
        exclusions: splitLines(procedureExclusions),
        applicableRiskClasses: procedureRiskClasses,
        requiredInputContracts: splitLines(procedureInputs),
        preconditions: splitLines(procedurePreconditions),
        steps: JSON.parse(procedureStepsJson),
        acceptanceCriteria: JSON.parse(procedureCriteriaJson),
        exceptionRules: splitLines(procedureExceptions),
        recoveryPlan: procedureRecoveryPlan.trim(),
        evaluationSuiteRef: procedureEvaluationSuite.trim()
      };
      await invoke("create_procedure", {
        organizationId: selectedScope.organizationId,
        ventureId: selectedScope.ventureId,
        definition
      });
      setProcedureFormOpen(false);
      await refresh(selectedScope);
    } catch (error) {
      setMessage(String(error));
    } finally {
      setBusy(false);
    }
  }

  async function rejectProcedure(procedure: Procedure) {
    if (busy || !selectedScope) return;
    setBusy(true);
    try {
      await invoke("transition_procedure", {
        organizationId: selectedScope.organizationId,
        ventureId: selectedScope.ventureId,
        procedureId: procedure.definition.id,
        version: procedure.definition.version,
        target: "rejected",
        reason: "Rejected by the founder"
      });
      await refresh(selectedScope);
    } catch (error) {
      setMessage(String(error));
    } finally {
      setBusy(false);
    }
  }

  async function publishProcedure(procedure: Procedure) {
    if (busy || !selectedScope) return;
    setBusy(true);
    try {
      await invoke("publish_procedure", {
        organizationId: selectedScope.organizationId,
        ventureId: selectedScope.ventureId,
        procedureId: procedure.definition.id,
        version: procedure.definition.version,
        reason: "Explicit founder approval for publication"
      });
      await refresh(selectedScope);
    } catch (error) {
      setMessage(String(error));
    } finally {
      setBusy(false);
    }
  }

  async function createWorkspace(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !workspaceName.trim() || !workspaceSlug.trim() || !ventureName.trim() || !ventureSlug.trim()) return;
    setBusy(true);
    try {
      const result = await invoke<WorkspaceResponse>("create_workspace", {
        workspaceName: workspaceName.trim(),
        workspaceSlug: workspaceSlug.trim(),
        ventureName: ventureName.trim(),
        ventureSlug: ventureSlug.trim()
      });
      setWorkspaceName("");
      setWorkspaceSlug("");
      setVentureName("");
      setVentureSlug("");
      setWorkspaceFormOpen(false);
      await refresh({ organizationId: result.organization.id, ventureId: result.venture.id });
    } catch (error) {
      setMessage(String(error));
    } finally {
      setBusy(false);
    }
  }

  async function restart() {
    setBusy(true);
    try {
      await invoke("restart_runtime");
      await refresh();
    } catch (error) {
      setMessage(String(error));
    } finally {
      setBusy(false);
    }
  }

  async function crash() {
    setBusy(true);
    try {
      await invoke("simulate_runtime_crash");
      setHealth(null);
      setMessage("Runtime process stopped intentionally. Restart it to verify recovery.");
    } catch (error) {
      setMessage(String(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="shell">
      <aside className="rail">
        <div className="brand-mark"><Icon name="spark" /></div>
        <div className="rail-divider" />
        <button className="rail-button active" aria-label="Workspace"><Icon name="layers" /></button>
        <button className="rail-button" aria-label="Diagnostics" onClick={() => setDiagnostics(value => !value)}><Icon name="activity" /></button>
        <div className="rail-spacer" />
        <div className="rail-avatar">S</div>
      </aside>

      <section className="workspace">
        <header className="topbar">
          <div className="wordmark">SIDON <span>PRIVATE INSTANCE</span></div>
          <div className="topbar-right">
            <div className="connection"><i className={health ? "online" : "offline"} />{health ? "Runtime connected" : "Runtime unavailable"}</div>
            <label className="scope-control" htmlFor="active-venture">
              <span>ACTIVE VENTURE</span>
              <select
                id="active-venture"
                value={scopeKey(selectedScope)}
                disabled={!scopes.length || busy}
                onChange={event => {
                  const next = scopes.find(scope => scopeKey(scope) === event.target.value);
                  if (next) setSelectedScope(next);
                }}
              >
                {scopes.map(scope => <option key={scopeKey(scope)} value={scopeKey(scope)}>{scope.ventureName} · {scope.organizationName}</option>)}
              </select>
            </label>
            <div className="owner-chip"><span className="owner-dot" /> Founder / local</div>
          </div>
        </header>

        <div className="content">
          <div className="eyebrow"><span className="eyebrow-line" /> YOUR OPERATING SYSTEM</div>
          <section className="hero">
            <div><h1>Good to have<br /><em>you back.</em></h1><p>One workspace for building, operating and improving your software ventures.</p></div>
            <div className="hero-orbit" aria-hidden="true">
              <div className="orbit orbit-one" /><div className="orbit orbit-two" /><div className="orbit-core"><Icon name="spark" /></div>
              <span className="orbit-label label-top">LOCAL FIRST</span><span className="orbit-label label-bottom">CONTROLLED AUTONOMY</span>
            </div>
          </section>

          <div className="section-heading">
            <div><span className="section-kicker">PHASE 0 / FOUNDATION</span><h2>Workspace overview</h2></div>
            <div className="section-actions">
              <button className="quiet-button" onClick={() => setWorkspaceFormOpen(value => !value)} disabled={busy}><Icon name="plus" /> {workspaceFormOpen ? "Close form" : "New workspace"}</button>
              <button className="quiet-button" onClick={() => void refresh()} disabled={busy}><Icon name="refresh" /> Refresh</button>
            </div>
          </div>

          {workspaceFormOpen && (
            <form className="panel workspace-form" onSubmit={createWorkspace}>
              <div className="workspace-form-heading">
                <div><span className="section-kicker">PORTFOLIO</span><h3>Create a workspace and its first venture</h3></div>
                <p>Each venture gets its own task scope and membership checks.</p>
              </div>
              <div className="workspace-form-grid">
                <label>Workspace name<input value={workspaceName} onChange={event => setWorkspaceName(event.target.value)} placeholder="e.g. Studio North" maxLength={120} required /></label>
                <label>Workspace slug<input value={workspaceSlug} onChange={event => setWorkspaceSlug(event.target.value)} placeholder="studio-north" pattern="[a-z0-9]+(?:-[a-z0-9]+)*" maxLength={64} required /></label>
                <label>First venture name<input value={ventureName} onChange={event => setVentureName(event.target.value)} placeholder="e.g. Product One" maxLength={120} required /></label>
                <label>First venture slug<input value={ventureSlug} onChange={event => setVentureSlug(event.target.value)} placeholder="product-one" pattern="[a-z0-9]+(?:-[a-z0-9]+)*" maxLength={64} required /></label>
              </div>
              <div className="form-footer">
                <span>Workspace and first venture are created together.</span>
                <button className="primary-button" type="submit" disabled={busy || !health}><Icon name="plus" /> Create workspace</button>
              </div>
            </form>
          )}

          <div className="stat-grid">
            <article className="stat-card"><div className="stat-icon violet"><Icon name="layers" /></div><div className="stat-label">Persisted tasks</div><strong>{tasks.length.toString().padStart(2, "0")}</strong><span>Stored locally in SQLite</span></article>
            <article className="stat-card"><div className="stat-icon blue"><Icon name="activity" /></div><div className="stat-label">Runtime</div><strong className="stat-word">{health ? "Ready" : "Offline"}</strong><span>{health ? "Protocol v" + health.protocolVersion : "Waiting for connection"}</span></article>
            <article className="stat-card"><div className="stat-icon amber"><Icon name="shield" /></div><div className="stat-label">Accessible ventures</div><strong>{scopes.length.toString().padStart(2, "0")}</strong><span>Membership-checked scopes</span></article>
          </div>

          <div className="main-grid">
            <section className="panel task-panel">
              <div className="panel-heading"><div><span className="section-kicker">WORK QUEUE</span><h2>Tasks</h2></div><span className="count-pill">{tasks.length}</span></div>
              <div className="active-scope-note">
                <span>ACTIVE SCOPE</span><strong>{selectedScope ? selectedScope.ventureName : "No accessible venture"}</strong>
                <small>{selectedScope ? selectedScope.organizationName : "Create or restore an accessible workspace."}</small>
              </div>
              <form className="task-form" onSubmit={createTask}>
                <label htmlFor="task-title">Create a foundation task</label>
                <input id="task-title" value={title} onChange={event => setTitle(event.target.value)} placeholder="What should SIDON work on?" maxLength={120} />
                <textarea value={description} onChange={event => setDescription(event.target.value)} placeholder="Add context (optional)" rows={2} maxLength={2000} />
                <div className="form-footer"><span>Saved to the selected venture</span><button className="primary-button" type="submit" disabled={!title.trim() || busy || !health || !selectedScope}><Icon name="plus" /> Add task</button></div>
              </form>
              <div className="task-list">
                {tasks.length === 0 ? (
                  <div className="empty-state"><div className="empty-icon"><Icon name="spark" /></div><strong>Your queue starts here</strong><p>Create a task to verify local persistence and runtime communication.</p></div>
                ) : tasks.map(task => (
                  <article className="task-row" key={task.id}>
                    <div className="task-status" /><div className="task-copy"><strong>{task.title}</strong>{task.description && <p>{task.description}</p>}<span>{new Date(task.createdAt).toLocaleString()}</span></div><span className="task-badge">QUEUED</span>
                  </article>
                ))}
              </div>
            </section>

            <aside className="side-column">
              <section className="panel principles-panel"><span className="section-kicker">BUILT ON PRINCIPLE</span><h3>Capability with boundaries.</h3><p>SIDON coordinates agents and software systems, never manages people. Autonomy stays inside explicit permissions.</p><div className="principle-rule" /><div className="principle-foot"><Icon name="shield" /> Human authority remains central.</div></section>
              <section className="panel runtime-panel">
                <div className="panel-heading"><div><span className="section-kicker">LOCAL ENGINE</span><h3>Runtime controls</h3></div><span className={health ? "status-dot good" : "status-dot bad"} /></div>
                <p>Restart the isolated runtime to confirm your tasks survive a process restart.</p>
                <button className="secondary-button" onClick={() => void restart()} disabled={busy}><Icon name="refresh" /> Restart runtime <Icon name="arrow" /></button>
                <button className="text-button" onClick={() => setDiagnostics(value => !value)}>{diagnostics ? "Hide" : "Show"} diagnostics</button>
                {diagnostics && <button className="danger-button" onClick={() => void crash()} disabled={busy}>Simulate runtime crash</button>}
              </section>
            </aside>
          </div>


          <section className="panel operations-panel">
            <div className="panel-heading">
              <div><span className="section-kicker">OPERATING FRAMEWORK</span><h2>Operations</h2></div>
              <span className="count-pill">{operations.length}</span>
            </div>
            <p className="operations-intro">Every request enters the governed operation lifecycle. Classification requires a published procedure; execution and completion remain blocked until their trusted controls exist.</p>
            <form className="operation-form" onSubmit={createOperation}>
              <label htmlFor="operation-objective">Register an operation</label>
              <textarea id="operation-objective" value={objective} onChange={event => setObjective(event.target.value)} placeholder="Describe the outcome that needs to be achieved..." rows={3} maxLength={4000} required />
              <div className="operation-form-row">
                <label>Category<input value={category} onChange={event => setCategory(event.target.value)} placeholder="engineering" maxLength={120} required /></label>
                <label>Priority<select value={priority} onChange={event => setPriority(event.target.value as typeof priority)}><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent</option></select></label>
                <button className="primary-button" type="submit" disabled={busy || !health || !selectedScope || !objective.trim()}><Icon name="plus" /> Register operation</button>
              </div>
            </form>
            <div className="operation-list">
              {operations.length === 0 ? (
                <div className="empty-state compact-empty"><strong>No operations registered</strong><p>New requests will appear here with their lifecycle status and version history.</p></div>
              ) : operations.map(operation => (
                <article className="operation-row" key={operation.id}>
                  <div className="operation-copy">
                    <strong>{operation.objective}</strong>
                    <span>{operation.category} · {operation.priority} priority · v{operation.version}</span>
                  </div>
                  <div className="operation-actions"><span className={`operation-status status-${operation.status}`}>{operation.status.replaceAll("_", " ")}</span>{operation.status === "received" && <button className="operation-cancel" onClick={() => void cancelOperation(operation)} disabled={busy}>Cancel</button>}</div>
                </article>
              ))}
            </div>
          </section>

          {message && <div className="notice" role="status">{message}</div>}
          <footer className="footer"><span>SIDON / FOUNDATION BUILD</span><span>LOCAL DATA · PRIVATE RUNTIME · OWNER CONTROL</span></footer>
        </div>
      </section>
    </main>
  );
}
