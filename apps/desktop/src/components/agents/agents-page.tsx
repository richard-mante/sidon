import { useEffect, useMemo, useState, type FormEvent } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { Agent, AgentAssignment, AgentAssignmentEvent, AgentRun, AgentRunEvent, Health, Operation, Scope } from "@/app/contracts";
import type { AgentAssignmentCreateCommand } from "@sidon/contracts";
import { AgentAssignmentsPanel } from "@/components/agents/agent-assignments-panel";
import { agentLibrary, type AgentTemplate } from "@/components/agents/agent-library";
import { AppIcon } from "@/components/ui/app-icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";

type Project = { id: string; name: string; status: "active" | "archived" };
type ProjectListResponse = { projects: Project[] };
type AssignmentDraft = Omit<AgentAssignmentCreateCommand, "scope"> & { projectId?: string };
type RepositoryGrant = { grantId: string; version: number; projectId: string; expiresAt: string; status: "active" | "revoked" | "expired" };

type AgentsPageProps = {
  agents: Agent[];
  assignments: AgentAssignment[];
  runs: AgentRun[];
  operations: Operation[];
  busy: boolean;
  health: Health | null;
  hasScope: boolean;
  scope: Scope | null;
  canReadProjects: boolean;
  canIssueRepositoryGrants: boolean;
  canManage: boolean;
  canQueueRuns: boolean;
  canVerifyRuns: boolean;
  canActivateAgents: boolean;
  formOpen: boolean;
  mission: string;
  responsibilities: string[];
  agentId: string;
  name: string;
  role: string;
  budgetPolicyRef: string;
  learningObjectives: string;
  onUseTemplate: (template: AgentTemplate) => void;
  onFormOpenChange: (open: boolean) => void;
  onAgentIdChange: (value: string) => void;
  onNameChange: (value: string) => void;
  onRoleChange: (value: string) => void;
  onBudgetPolicyRefChange: (value: string) => void;
  onLearningObjectivesChange: (value: string) => void;
  onMissionChange: (value: string) => void;
  onResponsibilitiesChange: (value: string[]) => void;
  onEvaluateAgent: (agentId: string, profileVersion: number) => Promise<void>;
  onActivateAgent: (agentId: string, profileVersion: number, reason: string) => Promise<void>;
  onCreateAgent: (event: FormEvent<HTMLFormElement>, projectIds: string[], enableRepositoryRead: boolean) => void;
  onRevokeRepositoryGrant: (agentId: string, projectId: string, grantId: string, version: number) => Promise<boolean>;
  onCreateAssignment: (input: AssignmentDraft) => Promise<void>;
  onDecideAssignment: (id: string, expectedVersion: number, decision: "approve" | "reject", reason: string) => Promise<void>;
  onLoadAssignmentHistory: (id: string) => Promise<AgentAssignmentEvent[]>;
  onCreateRun: (assignment: AgentAssignment) => Promise<void>;
  onLoadRunHistory: (run: AgentRun) => Promise<AgentRunEvent[]>;
  onVerifyRun: (run: AgentRun, decision: "approve" | "reject", summary: string, criteriaResults: Array<{ criterionId: string; passed: boolean; evidenceRefs: string[] }>) => Promise<void>;
  onRefresh: () => void;
};

export function AgentsPage(props: AgentsPageProps) {
  const { agents, assignments, operations, busy, health, hasScope, canManage, formOpen, agentId, name, role, budgetPolicyRef, learningObjectives, mission, responsibilities } = props;
  const [search, setSearch] = useState("");
  const [lifecycleFilter, setLifecycleFilter] = useState("all");
  const [familyFilter, setFamilyFilter] = useState("all");
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
  const [repositoryGrants, setRepositoryGrants] = useState<RepositoryGrant[]>([]);
  const [repositoryGrantsError, setRepositoryGrantsError] = useState("");
  const [repositoryGrantsLoading, setRepositoryGrantsLoading] = useState(false);
  const [activationReason, setActivationReason] = useState("");
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProjectIds, setSelectedProjectIds] = useState<string[]>([]);
  const [enableRepositoryRead, setEnableRepositoryRead] = useState(false);
  const [projectLoadError, setProjectLoadError] = useState("");
  const selectedAgent = agents.find(agent => agent.profile.agentId === selectedAgentId) ?? null;

  useEffect(() => { setActivationReason(""); }, [selectedAgent?.profile.agentId, selectedAgent?.profile.profileVersion]);

  useEffect(() => {
    if (selectedProjectIds.length === 0) setEnableRepositoryRead(false);
  }, [selectedProjectIds]);

  useEffect(() => {
    let cancelled = false;
    const agentId = selectedAgent?.profile.agentId;
    if (!agentId || !props.scope || !props.canReadProjects) {
      setRepositoryGrants([]);
      setRepositoryGrantsError("");
      setRepositoryGrantsLoading(false);
      return;
    }
    setRepositoryGrants([]);
    setRepositoryGrantsLoading(true);
    setRepositoryGrantsError("");
    void invoke<{ grants: RepositoryGrant[] }>("list_agent_repository_grants", {
      organizationId: props.scope.organizationId,
      ventureId: props.scope.ventureId,
      agentId
    }).then(result => {
      if (!cancelled) setRepositoryGrants(result.grants);
    }).catch(error => {
      if (!cancelled) {
        setRepositoryGrants([]);
        setRepositoryGrantsError(error instanceof Error ? error.message : String(error));
      }
    }).finally(() => {
      if (!cancelled) setRepositoryGrantsLoading(false);
    });
    return () => { cancelled = true; };
  }, [selectedAgent?.profile.agentId, props.scope?.organizationId, props.scope?.ventureId, props.canReadProjects]);



  useEffect(() => {
    let cancelled = false;
    if (!props.formOpen || !props.scope || !props.canReadProjects) {
      setProjects([]);
      setSelectedProjectIds([]);
      setEnableRepositoryRead(false);
      return;
    }
    setSelectedProjectIds([]);
    setEnableRepositoryRead(false);
    setProjectLoadError("");
    void invoke<ProjectListResponse>("list_projects", {
      organizationId: props.scope.organizationId,
      ventureId: props.scope.ventureId,
      includeArchived: false
    }).then(response => {
      if (!cancelled) setProjects(response.projects.filter(project => project.status === "active"));
    }).catch(error => {
      if (!cancelled) {
        setProjects([]);
        setProjectLoadError(error instanceof Error ? error.message : String(error));
      }
    });
    return () => { cancelled = true; };
  }, [props.formOpen, props.scope?.organizationId, props.scope?.ventureId, props.canReadProjects]);
  const families = useMemo(() => [...new Set(agents.map(agent => {
    const template = agent.profile.templateRef && agentLibrary.find(item => item.id === agent.profile.templateRef?.id);
    return template?.category ?? "Custom";
  }))].sort(), [agents]);
  const filteredAgents = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return agents.filter(agent => {
      const template = agent.profile.templateRef && agentLibrary.find(item => item.id === agent.profile.templateRef?.id);
      const family = template?.category ?? "Custom";
      const matchesSearch = !query || [agent.profile.name, agent.profile.role, agent.profile.agentId, agent.profile.mission ?? "", ...(agent.profile.responsibilities ?? [])].some(value => value.toLocaleLowerCase().includes(query));
      return matchesSearch && (lifecycleFilter === "all" || agent.currentLifecycle === lifecycleFilter) && (familyFilter === "all" || family === familyFilter);
    }).sort((a, b) => a.profile.name.localeCompare(b.profile.name));
  }, [agents, search, lifecycleFilter, familyFilter]);
  return (
    <>
      <div className="section-heading">
        <div><span className="section-kicker">AGENT ORGANISATION</span><h2>Specialist agents</h2></div>
        <div className="section-actions">
          {canManage && <Button className="quiet-button" onClick={() => props.onFormOpenChange(!formOpen)} disabled={busy || !health || !hasScope}><AppIcon name="plus" /> {formOpen ? "Close form" : "Create agent"}</Button>}
          <Button className="quiet-button" onClick={props.onRefresh} disabled={busy}><AppIcon name="refresh" /> Refresh</Button>
        </div>
      </div>
      <p className="procedure-intro">Create and inspect specialist profiles. Each profile must pass readiness checks and receive founder activation before it can receive assignments.</p>
      <div className="stat-grid">
        <article className="stat-card"><div className="stat-icon violet"><AppIcon name="spark" /></div><div className="stat-label">Registered agents</div><strong>{agents.length.toString().padStart(2, "0")}</strong><span>Profiles in this venture</span></article>
        <article className="stat-card"><div className="stat-icon blue"><AppIcon name="layers" /></div><div className="stat-label">Published skill links</div><strong>{agents.reduce((total, agent) => total + agent.profile.skills.length, 0).toString().padStart(2, "0")}</strong><span>Versioned assignments</span></article>
        <article className="stat-card"><div className="stat-icon amber"><AppIcon name="shield" /></div><div className="stat-label">Active agents</div><strong>{agents.filter(agent => agent.currentLifecycle === "active").length.toString().padStart(2, "0")}</strong><span>Lifecycle-qualified profiles</span></article>
      </div>
      <AgentAssignmentsPanel
        agents={agents}
        operations={operations}
        assignments={assignments}
        runs={props.runs}
        busy={busy}
        health={Boolean(health)}
        canManage={canManage}
        canQueueRuns={props.canQueueRuns}
        canVerifyRuns={props.canVerifyRuns}
        hasScope={hasScope}
        scope={props.scope}
        canReadProjects={props.canReadProjects}
        onCreate={props.onCreateAssignment}
        onDecide={props.onDecideAssignment}
        onLoadHistory={props.onLoadAssignmentHistory}
        onCreateRun={props.onCreateRun}
        onLoadRunHistory={props.onLoadRunHistory}
        onVerifyRun={props.onVerifyRun}
      />
      <section className="agent-library-section">
        <div className="panel-heading"><div><span className="section-kicker">CURATED STARTING POINTS</span><h2>Agent library</h2></div><span className="count-pill">{agentLibrary.length} templates</span></div>
        <p className="agent-library-intro">Choose a specialist blueprint and add it to the selected venture. Each addition creates a real proposed profile you can configure further.</p>
        <div className="agent-library-grid">
          {agentLibrary.map(template => {
            const alreadyAdded = agents.some(agent => agent.profile.templateRef?.id === template.id || agent.profile.agentId === `sidon:${template.id}`);
            return (
              <article className="agent-template-card" key={template.id}>
                <div className="agent-template-topline"><span className="agent-template-category">{template.category}</span><span className="agent-template-version">v{template.version}</span></div>
                <h3>{template.name}</h3>
                <p>{template.summary}</p>
                <div className="agent-template-responsibilities">{template.responsibilities.slice(0, 3).map(item => <span key={item}>{item}</span>)}</div>
                <Button className="quiet-button agent-template-action" disabled={!canManage || busy || !health || !hasScope || alreadyAdded} onClick={() => props.onUseTemplate(template)}>
                  <AppIcon name={alreadyAdded ? "check" : "plus"} /> {alreadyAdded ? "Added to venture" : "Add to venture"}
                </Button>
              </article>
            );
          })}
        </div>
        <div className="agent-library-note">Templates provide a role, responsibilities and initial learning objectives. Skills, knowledge sources, procedures, tools, permissions and budgets are configured separately; adding a template does not grant access or start an agent.</div>
      </section>
      {canManage && <Sheet open={formOpen} onOpenChange={props.onFormOpenChange}>
        <SheetContent>
          <SheetHeader>
            <span className="section-kicker">AGENT REGISTRY</span>
            <SheetTitle>Create a specialist agent</SheetTitle>
            <SheetDescription>Register an immutable first profile version for the selected venture.</SheetDescription>
          </SheetHeader>
          <SheetBody>
            <form className="sidon-drawer-form" onSubmit={event => props.onCreateAgent(event, selectedProjectIds, enableRepositoryRead)}>
              <div className="workspace-form-grid">
                <Label>Agent ID<Input value={agentId} onChange={event => props.onAgentIdChange(event.target.value)} placeholder="agent:research:market" maxLength={128} required /></Label>
                <Label>Display name<Input value={name} onChange={event => props.onNameChange(event.target.value)} placeholder="Market Research Analyst" maxLength={160} required /></Label>
                <Label>Role<Input value={role} onChange={event => props.onRoleChange(event.target.value)} placeholder="market-research-specialist" maxLength={120} required /></Label>
                <Label>Budget policy reference (optional)<Input value={budgetPolicyRef} onChange={event => props.onBudgetPolicyRefChange(event.target.value)} placeholder="Add after configuring a budget policy" maxLength={128} /></Label>
              </div>
              <Label>Mission<Textarea value={mission} onChange={event => props.onMissionChange(event.target.value)} rows={3} maxLength={1000} placeholder="What outcome is this agent responsible for?" required /></Label>
              <Label>Responsibilities (one per line)<Textarea value={responsibilities.join("\n")} onChange={event => props.onResponsibilitiesChange(event.target.value.split("\n").map(value => value.trim()).filter(Boolean))} rows={4} maxLength={6000} placeholder={"Research approved opportunities\nPrepare evidence-backed recommendations"} required /></Label>
              <Label>Learning objectives (one per line)<Textarea value={learningObjectives} onChange={event => props.onLearningObjectivesChange(event.target.value)} rows={5} maxLength={10000} placeholder={"Produce evidence-backed market research\nIdentify competitor positioning"} /></Label>
              <section className="grid gap-2 rounded-lg border border-white/10 bg-white/[0.02] p-3">
                <div><span className="text-xs font-medium text-slate-200">Project scope</span><p className="mt-1 text-[10px] leading-5 text-slate-500">Select the projects this agent profile is allowed to work in. Repository folders can then be attached to individual assignments.</p></div>
                {!props.canReadProjects ? <p className="text-[10px] text-slate-500">Project access is unavailable for your current role.</p> :
                  projects.length === 0 ? <p className="text-[10px] text-slate-500">No active projects are available in this venture.</p> :
                  projects.map(project => <label key={project.id} className="flex items-center gap-2 text-xs text-slate-300">
                    <input type="checkbox" checked={selectedProjectIds.includes(project.id)} disabled={!selectedProjectIds.includes(project.id) && selectedProjectIds.length >= 200} onChange={event => setSelectedProjectIds(current => event.target.checked ? [...current, project.id] : current.filter(id => id !== project.id))} />
                    {project.name}
                  </label>)}
                {projectLoadError && <p role="alert" className="text-[10px] text-rose-200">{projectLoadError}</p>}
              </section>
              <section className="grid gap-2 rounded-lg border border-white/10 bg-white/[0.02] p-3">
                <label className="flex items-start gap-2 text-xs text-slate-300">
                  <input type="checkbox" checked={enableRepositoryRead} disabled={selectedProjectIds.length === 0 || !props.canReadProjects || !props.canIssueRepositoryGrants} onChange={event => setEnableRepositoryRead(event.target.checked)} />
                  <span><strong className="font-medium text-slate-200">Allow read-only repository research</strong><span className="mt-1 block text-[10px] leading-5 text-slate-500">Issues project-scoped grants for repository inventory and file reading only. Grants expire after 90 days. The agent still needs an approved assignment and explicitly selected repository folders.</span></span>
                </label>
                {!props.canIssueRepositoryGrants && <p className="text-[10px] text-slate-500">Only a founder can issue the time-limited repository permission grant.</p>}
              </section>
              <div className="agent-form-note">The creator and timestamps are supplied by the trusted runtime. New profiles start as proposed. Run the readiness evaluation and activate the profile before creating assignments. A budget policy can be attached later; no budget is created or spending authorized here.</div>
              <div className="form-footer"><span>Saved to the selected venture's local registry.</span><Button className="primary-button" type="submit" disabled={busy || !health || !hasScope}><AppIcon name="plus" /> Create agent profile</Button></div>
            </form>
          </SheetBody>
        </SheetContent>
      </Sheet>}
      <section className="panel agent-list-panel">
        <div className="panel-heading"><div><span className="section-kicker">PERSISTED REGISTRY</span><h2>Agents in this venture</h2></div><span className="count-pill">{filteredAgents.length} / {agents.length}</span></div>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <Input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search agents, roles and responsibilities…" aria-label="Search agent registry" className="min-w-[220px] flex-1" />
          <select value={familyFilter} onChange={event => setFamilyFilter(event.target.value)} aria-label="Filter by agent family" className="h-10 min-w-[150px] rounded-md border border-white/10 bg-[#0b121b] px-3 text-xs text-slate-300">
            <option value="all">All role families</option>
            {families.map(family => <option value={family} key={family}>{family}</option>)}
          </select>
          <select value={lifecycleFilter} onChange={event => setLifecycleFilter(event.target.value)} aria-label="Filter by lifecycle" className="h-10 min-w-[150px] rounded-md border border-white/10 bg-[#0b121b] px-3 text-xs text-slate-300">
            <option value="all">All lifecycle states</option>
            {[...new Set(agents.map(agent => agent.currentLifecycle))].sort().map(status => <option value={status} key={status}>{status.replaceAll("_", " ")}</option>)}
          </select>
          {(search || familyFilter !== "all" || lifecycleFilter !== "all") && <Button variant="ghost" size="sm" onClick={() => { setSearch(""); setFamilyFilter("all"); setLifecycleFilter("all"); }}>Clear</Button>}
        </div>
        {agents.length === 0 ? <div className="empty-state compact-empty"><strong>No agents registered yet</strong><p>Create your first specialist profile. You can start with Research, Engineering, Marketing or another role.</p></div> : filteredAgents.length === 0 ? <div className="empty-state compact-empty"><strong>No matching agents</strong><p>Try a different search or clear the active filters.</p></div> : (
          <div className="agent-list">
            {filteredAgents.map(agent => {
              const template = agent.profile.templateRef && agentLibrary.find(item => item.id === agent.profile.templateRef?.id);
              return <article className="agent-card" key={agent.profile.agentId}>
                <div className="agent-card-main">
                  <div className="agent-card-title"><strong>{agent.profile.name}</strong><span className="rounded-md border border-cyan-300/15 bg-cyan-300/[0.06] px-2 py-1 text-[9px] text-cyan-100/70">{template?.category ?? "Custom role"}</span><span className="procedure-status agent-lifecycle">{agent.currentLifecycle.replaceAll("_", " ")}</span></div>
                  <div className="agent-card-meta">{agent.profile.role} · {agent.profile.agentId} · Profile v{agent.profile.profileVersion}{agent.profile.templateRef ? " · Template " + agent.profile.templateRef.id + " v" + agent.profile.templateRef.version : ""}</div>
                  {agent.profile.mission && <div className="agent-card-objectives">{agent.profile.mission}</div>}
                  {agent.profile.responsibilities && agent.profile.responsibilities.length > 0 && <div className="agent-card-stats">{agent.profile.responsibilities.slice(0, 3).map(item => <span key={item}>{item}</span>)}</div>}
                  <div className="agent-card-stats">
                    <span>{agent.profile.skills.length} skill assignments</span>
                    <span>{agent.profile.toolRefs.length} tool references</span>
                    <span>{agent.profile.knowledgeCollectionRefs.length} knowledge collections</span>
                    <span>{agent.profile.permissionGrantRefs.length} permission references</span>
                  </div>
                </div>
                <div className="flex flex-col items-end justify-between gap-3"><small>Created {new Date(agent.profile.createdAt).toLocaleDateString()}</small><Button variant="outline" size="sm" onClick={() => setSelectedAgentId(agent.profile.agentId)}>Inspect profile</Button></div>
              </article>;
            })}
          </div>
        )}
        <Sheet open={Boolean(selectedAgent)} onOpenChange={open => { if (!open) setSelectedAgentId(null); }}>
          <SheetContent>
            <SheetHeader>
              <span className="section-kicker">AGENT / PROFILE INSPECTOR</span>
              <SheetTitle>{selectedAgent?.profile.name ?? "Agent profile"}</SheetTitle>
              <SheetDescription>Versioned profile information from the selected venture registry. This inspector does not imply an active execution.</SheetDescription>
            </SheetHeader>
            <SheetBody>
              {selectedAgent && <div className="grid gap-4 py-2 text-sm text-slate-300">
                <div className="flex items-center justify-between rounded-lg border border-cyan-200/15 bg-cyan-200/[0.04] px-3 py-3 text-xs uppercase tracking-wider text-cyan-100"><span>{selectedAgent.currentLifecycle.replaceAll("_", " ")}</span><small>PROFILE v{selectedAgent.profile.profileVersion}</small></div>
                <section className="grid gap-2 rounded-lg border border-white/10 bg-white/[0.02] p-3"><span className="text-[9px] tracking-[.16em] text-slate-500">IDENTITY</span><strong>{selectedAgent.profile.agentId}</strong><p>{selectedAgent.profile.role}</p></section>
                {selectedAgent.profile.mission && <section className="grid gap-2 rounded-lg border border-white/10 bg-white/[0.02] p-3"><span className="text-[9px] tracking-[.16em] text-slate-500">MISSION</span><p>{selectedAgent.profile.mission}</p></section>}
                <section className="grid gap-3 rounded-lg border border-white/10 bg-white/[0.02] p-3">
                  <div className="flex items-center justify-between gap-2"><span className="text-[9px] tracking-[.16em] text-slate-500">READINESS EVALUATION</span>{selectedAgent.latestEvaluation && <span className={selectedAgent.latestEvaluation.passed ? "text-[10px] text-emerald-300" : "text-[10px] text-amber-300"}>{selectedAgent.latestEvaluation.passed ? "Passed" : "Blocked"}</span>}</div>
                  {!selectedAgent.latestEvaluation ? <p className="text-xs text-slate-500">No evaluation recorded. Run the readiness checks before activating this profile.</p> :
                    <div className="grid gap-2">
                      <small className="text-[10px] text-slate-500">Evaluated {new Date(selectedAgent.latestEvaluation.evaluatedAt).toLocaleString()} · {selectedAgent.latestEvaluation.suiteRef}</small>
                      {selectedAgent.latestEvaluation.checks.map(check => <div key={check.id} className="grid grid-cols-[auto_1fr] gap-2 rounded-md bg-white/[0.025] p-2">
                        <span className={check.passed ? "text-emerald-300" : check.blocking ? "text-amber-300" : "text-slate-400"}>{check.passed ? "✓" : check.blocking ? "!" : "i"}</span>
                        <div className="grid gap-1"><div className="flex items-center justify-between gap-2"><strong className="text-xs">{check.label}</strong><small className="text-[9px] text-slate-500">{check.blocking ? "Required" : "Advisory"}</small></div><p className="text-[11px] leading-5 text-slate-400">{check.detail}</p></div>
                      </div>)}
                    </div>}
                  {props.canActivateAgents && selectedAgent.currentLifecycle !== "active" && selectedAgent.currentLifecycle !== "retired" &&
                    <Button variant="outline" disabled={busy || !health} onClick={() => void props.onEvaluateAgent(selectedAgent.profile.agentId, selectedAgent.profile.profileVersion)}>
                      <AppIcon name="shield" /> {selectedAgent.latestEvaluation ? "Run evaluation again" : "Evaluate readiness"}
                    </Button>}
                  {props.canActivateAgents && selectedAgent.currentLifecycle === "evaluating" && selectedAgent.latestEvaluation?.passed &&
                    <div className="grid gap-2">
                      <Label>Founder activation reason<Input value={activationReason} onChange={event => setActivationReason(event.target.value)} maxLength={500} placeholder="Why is this agent approved for activation?" /></Label>
                      <Button className="primary-button" disabled={busy || activationReason.trim().length < 3 || !health} onClick={() => void props.onActivateAgent(selectedAgent.profile.agentId, selectedAgent.profile.profileVersion, activationReason.trim())}>
                        <AppIcon name="check" /> Activate agent
                      </Button>
                    </div>}
                </section>
                <section className="grid gap-2 rounded-lg border border-white/10 bg-white/[0.02] p-3"><span className="text-[9px] tracking-[.16em] text-slate-500">RESPONSIBILITIES</span>{selectedAgent.profile.responsibilities?.length ? <ul>{selectedAgent.profile.responsibilities.map(item => <li key={item}>{item}</li>)}</ul> : <p>No responsibilities recorded.</p>}</section>
                <section className="grid gap-2 rounded-lg border border-white/10 bg-white/[0.02] p-3"><span className="text-[9px] tracking-[.16em] text-slate-500">CAPABILITY REFERENCES</span><div className="grid grid-cols-3 gap-2"><div className="grid rounded-md bg-white/[0.04] p-2"><strong>{selectedAgent.profile.skills.length}</strong><small className="text-[9px] text-slate-500">Skills</small></div><div className="grid rounded-md bg-white/[0.04] p-2"><strong>{selectedAgent.profile.toolRefs.length}</strong><small className="text-[9px] text-slate-500">Tools</small></div><div className="grid rounded-md bg-white/[0.04] p-2"><strong>{selectedAgent.profile.knowledgeCollectionRefs.length}</strong><small className="text-[9px] text-slate-500">Knowledge</small></div><div className="grid rounded-md bg-white/[0.04] p-2"><strong>{selectedAgent.profile.permissionGrantRefs.length}</strong><small className="text-[9px] text-slate-500">Permissions</small></div><div className="grid rounded-md bg-white/[0.04] p-2"><strong>{selectedAgent.profile.procedureRefs.length}</strong><small className="text-[9px] text-slate-500">Procedures</small></div></div></section>
                {selectedAgent.profile.permissionGrantRefs.length > 0 && <section className="grid gap-3 rounded-lg border border-white/10 bg-white/[0.02] p-3">
                  <div className="flex items-center justify-between gap-2"><span className="text-[9px] tracking-[.16em] text-slate-500">REPOSITORY ACCESS</span><span className="text-[10px] text-slate-500">{repositoryGrants.length} grants</span></div>
                  {repositoryGrantsLoading ? <p className="text-xs text-slate-500">Loading grant status…</p> : repositoryGrantsError ? <p className="text-xs text-rose-300">{repositoryGrantsError}</p> : repositoryGrants.length === 0 ? <p className="text-xs text-slate-500">No project-scoped repository grants found.</p> : repositoryGrants.map(grant => (
                    <div key={grant.grantId + ":" + grant.version} className="grid gap-2 rounded-md border border-white/10 p-2">
                      <div className="flex items-center justify-between gap-2"><strong className="text-xs">{grant.projectId}</strong><span className={grant.status === "active" ? "text-[10px] text-emerald-300" : "text-[10px] text-slate-500"}>{grant.status}</span></div>
                      <small className="text-[10px] text-slate-500">Expires {new Date(grant.expiresAt).toLocaleDateString()} · v{grant.version}</small>
                      {grant.status === "active" && props.canIssueRepositoryGrants && <Button variant="outline" className="w-full" disabled={busy} onClick={() => {
                        if (window.confirm("Revoke this agent's read-only repository access for the selected project? This takes effect immediately.")) {
                          void props.onRevokeRepositoryGrant(selectedAgent.profile.agentId, grant.projectId, grant.grantId, grant.version).then(revoked => {
                            if (revoked) {
                              setRepositoryGrants(current => current.map(item =>
                                item.grantId === grant.grantId && item.version === grant.version
                                  ? { ...item, status: "revoked" }
                                  : item
                              ));
                            }
                          });
                        }
                      }}>Revoke repository access</Button>}
                    </div>
                  ))}
                  {!props.canIssueRepositoryGrants && <p className="text-[10px] text-slate-500">Only the founder can revoke repository grants.</p>}
                </section>}
                <section className="grid gap-2 rounded-lg border border-white/10 bg-white/[0.02] p-3"><span className="text-[9px] tracking-[.16em] text-slate-500">VENTURE SCOPE</span><p>{selectedAgent.profile.scope.ventureIds.length} venture references · {selectedAgent.profile.scope.projectIds.length} project references</p></section>
                <section className="grid gap-2 rounded-lg border border-white/10 bg-white/[0.02] p-3"><span className="text-[9px] tracking-[.16em] text-slate-500">LEARNING OBJECTIVES</span>{selectedAgent.profile.learningObjectives.length ? <ul>{selectedAgent.profile.learningObjectives.map(item => <li key={item}>{item}</li>)}</ul> : <p>No learning objectives recorded.</p>}</section>
                {selectedAgent.profile.budgetPolicyRef && <section className="grid gap-2 rounded-lg border border-white/10 bg-white/[0.02] p-3"><span className="text-[9px] tracking-[.16em] text-slate-500">BUDGET POLICY REFERENCE</span><strong>{selectedAgent.profile.budgetPolicyRef}</strong></section>}
                <section className="grid gap-2 rounded-lg border border-white/10 bg-white/[0.02] p-3"><span className="text-[9px] tracking-[.16em] text-slate-500">RECORD HISTORY</span><p>Created {new Date(selectedAgent.profile.createdAt).toLocaleString()}</p><p>Updated {new Date(selectedAgent.profile.updatedAt).toLocaleString()}</p><p>Created by {selectedAgent.profile.createdBy}</p></section>
              </div>}
            </SheetBody>
          </SheetContent>
        </Sheet>
      </section>
    </>
  );
}
