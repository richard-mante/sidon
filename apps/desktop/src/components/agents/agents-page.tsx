import type { FormEvent } from "react";
import type { Agent, Health } from "@/app/contracts";
import { agentLibrary, type AgentTemplate } from "@/components/agents/agent-library";
import { AppIcon } from "@/components/ui/app-icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";

type AgentsPageProps = {
  agents: Agent[];
  busy: boolean;
  health: Health | null;
  hasScope: boolean;
  canManage: boolean;
  formOpen: boolean;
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
  onCreateAgent: (event: FormEvent<HTMLFormElement>) => void;
  onRefresh: () => void;
};

export function AgentsPage(props: AgentsPageProps) {
  const { agents, busy, health, hasScope, canManage, formOpen, agentId, name, role, budgetPolicyRef, learningObjectives } = props;
  return (
    <>
      <div className="section-heading">
        <div><span className="section-kicker">AGENT ORGANISATION</span><h2>Specialist agents</h2></div>
        <div className="section-actions">
          {canManage && <Button className="quiet-button" onClick={() => props.onFormOpenChange(!formOpen)} disabled={busy || !health || !hasScope}><AppIcon name="plus" /> {formOpen ? "Close form" : "Create agent"}</Button>}
          <Button className="quiet-button" onClick={props.onRefresh} disabled={busy}><AppIcon name="refresh" /> Refresh</Button>
        </div>
      </div>
      <p className="procedure-intro">Create and inspect persisted specialist profiles for the selected venture. New agents begin as proposed; model execution, tool access and activation are not enabled by profile creation.</p>
      <div className="stat-grid">
        <article className="stat-card"><div className="stat-icon violet"><AppIcon name="spark" /></div><div className="stat-label">Registered agents</div><strong>{agents.length.toString().padStart(2, "0")}</strong><span>Profiles in this venture</span></article>
        <article className="stat-card"><div className="stat-icon blue"><AppIcon name="layers" /></div><div className="stat-label">Published skill links</div><strong>{agents.reduce((total, agent) => total + agent.profile.skills.length, 0).toString().padStart(2, "0")}</strong><span>Versioned assignments</span></article>
        <article className="stat-card"><div className="stat-icon amber"><AppIcon name="shield" /></div><div className="stat-label">Active agents</div><strong>{agents.filter(agent => agent.currentLifecycle === "active").length.toString().padStart(2, "0")}</strong><span>Lifecycle-qualified profiles</span></article>
      </div>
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
            <form className="sidon-drawer-form" onSubmit={props.onCreateAgent}>
              <div className="workspace-form-grid">
                <Label>Agent ID<Input value={agentId} onChange={event => props.onAgentIdChange(event.target.value)} placeholder="agent:research:market" maxLength={128} required /></Label>
                <Label>Display name<Input value={name} onChange={event => props.onNameChange(event.target.value)} placeholder="Market Research Analyst" maxLength={160} required /></Label>
                <Label>Role<Input value={role} onChange={event => props.onRoleChange(event.target.value)} placeholder="market-research-specialist" maxLength={120} required /></Label>
                <Label>Budget policy reference (optional)<Input value={budgetPolicyRef} onChange={event => props.onBudgetPolicyRefChange(event.target.value)} placeholder="Add after configuring a budget policy" maxLength={128} /></Label>
              </div>
              <Label>Learning objectives (one per line)<Textarea value={learningObjectives} onChange={event => props.onLearningObjectivesChange(event.target.value)} rows={5} maxLength={10000} placeholder={"Produce evidence-backed market research\nIdentify competitor positioning"} /></Label>
              <div className="agent-form-note">The creator and timestamps are supplied by the trusted runtime. New profiles start as proposed. A budget policy can be attached later; no budget is created or spending authorized here. Skills must already be published before assignment; permissions and tools are not granted by creating a profile.</div>
              <div className="form-footer"><span>Saved to the selected venture's local registry.</span><Button className="primary-button" type="submit" disabled={busy || !health || !hasScope}><AppIcon name="plus" /> Create agent profile</Button></div>
            </form>
          </SheetBody>
        </SheetContent>
      </Sheet>}
      <section className="panel agent-list-panel">
        <div className="panel-heading"><div><span className="section-kicker">PERSISTED REGISTRY</span><h2>Agents in this venture</h2></div><span className="count-pill">{agents.length}</span></div>
        {agents.length === 0 ? <div className="empty-state compact-empty"><strong>No agents registered yet</strong><p>Create your first specialist profile. You can start with Research, Engineering, Marketing or another role.</p></div> : (
          <div className="agent-list">
            {agents.map(agent => (
              <article className="agent-card" key={agent.profile.agentId}>
                <div className="agent-card-main">
                  <div className="agent-card-title"><strong>{agent.profile.name}</strong><span className="procedure-status agent-lifecycle">{agent.currentLifecycle}</span></div>
                  <div className="agent-card-meta">{agent.profile.role} · {agent.profile.agentId} · Profile v{agent.profile.profileVersion}{agent.profile.templateRef ? ` · Template ${agent.profile.templateRef.id} v${agent.profile.templateRef.version}` : ""}</div>
                  {agent.profile.mission && <div className="agent-card-objectives">{agent.profile.mission}</div>}
                  {agent.profile.responsibilities && agent.profile.responsibilities.length > 0 && <div className="agent-card-stats">{agent.profile.responsibilities.map(item => <span key={item}>{item}</span>)}</div>}
                  <div className="agent-card-stats">
                    <span>{agent.profile.skills.length} skill assignments</span>
                    <span>{agent.profile.toolRefs.length} tool references</span>
                    <span>{agent.profile.knowledgeCollectionRefs.length} knowledge collections</span>
                    <span>{agent.profile.permissionGrantRefs.length} permission references</span>
                  </div>
                  {agent.profile.learningObjectives.length > 0 && <div className="agent-card-objectives"><strong>Learning objectives</strong><br />{agent.profile.learningObjectives.join(" · ")}</div>}
                </div>
                <div className="procedure-actions"><small>Created {new Date(agent.profile.createdAt).toLocaleDateString()}</small></div>
              </article>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
