import { useEffect, useState, type FormEvent } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { Health, Operation, OperationHistory, Scope } from "@/app/contracts";
import { AppIcon } from "@/components/ui/app-icon";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";

type OperationsPageProps = {
  operations: Operation[];
  busy: boolean;
  health: Health | null;
  hasScope: boolean;
  scope: Scope | null;
  canReadProjects: boolean;
  canCreateOperation: boolean;
  formOpen: boolean;
  objective: string;
  category: string;
  priority: Operation["priority"];
  cancelTarget: Operation | null;
  detailTarget: Operation | null;
  history: OperationHistory | null;
  historyLoading: boolean;
  historyError: string;
  onFormOpenChange: (open: boolean) => void;
  onObjectiveChange: (value: string) => void;
  onCategoryChange: (value: string) => void;
  onPriorityChange: (value: Operation["priority"]) => void;
  onCreateOperation: (event: FormEvent<HTMLFormElement>, projectId?: string) => void;
  onCancelTargetChange: (operation: Operation | null) => void;
  onInspectOperation: (operation: Operation) => void;
  onCloseOperationDetail: () => void;
  onCancelOperation: (operation: Operation) => void;
};

type Project = { id: string; name: string; status: "active" | "archived" };
type ProjectListResponse = { projects: Project[] };

export function OperationsPage({
  operations,
  busy,
  health,
  hasScope,
  scope,
  canReadProjects,
  canCreateOperation,
  formOpen,
  objective,
  category,
  priority,
  cancelTarget,
  detailTarget,
  history,
  historyLoading,
  historyError,
  onInspectOperation,
  onCloseOperationDetail,
  onFormOpenChange,
  onObjectiveChange,
  onCategoryChange,
  onPriorityChange,
  onCreateOperation,
  onCancelTargetChange,
  onCancelOperation
}: OperationsPageProps) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectsLoading, setProjectsLoading] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState("");
  const [projectLoadError, setProjectLoadError] = useState("");

  useEffect(() => {
    let cancelled = false;
    if (!formOpen || !scope || !canReadProjects) {
      setProjects([]);
      setProjectsLoading(false);
      setSelectedProjectId("");
      return;
    }
    setProjectsLoading(true);
    setSelectedProjectId("");
    setProjectLoadError("");
    void invoke<ProjectListResponse>("list_projects", {
      organizationId: scope.organizationId,
      ventureId: scope.ventureId,
      includeArchived: false
    }).then(response => {
      if (!cancelled) setProjects(response.projects.filter(project => project.status === "active"));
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

  return (
    <section className="panel operations-panel">
      <div className="panel-heading">
        <div><span className="section-kicker">OPERATING FRAMEWORK</span><h2>Operations</h2></div>
        <div className="section-actions"><span className="count-pill">{operations.length}</span><Button className="primary-button" type="button" onClick={() => onFormOpenChange(true)} disabled={busy || !health || !hasScope || !canCreateOperation}>New operation</Button></div>
      </div>
      <p className="operations-intro">Every request enters the governed operation lifecycle. Classification requires a published SOP. This local founder session cannot self-review or self-approve its drafts, so independent review and trusted publication must be established before operations can advance.</p>
      <Sheet open={canCreateOperation && formOpen} onOpenChange={onFormOpenChange}>
        <SheetContent>
          <SheetHeader><span className="section-kicker">OPERATING FRAMEWORK</span><SheetTitle>Register an operation</SheetTitle><SheetDescription>Describe the outcome to be achieved. The runtime applies the governed operation lifecycle and scope checks.</SheetDescription></SheetHeader>
          <SheetBody>
            <form className="sidon-drawer-form" onSubmit={event => onCreateOperation(event, selectedProjectId || undefined)}>
              <Label htmlFor="operation-objective">Register an operation</Label>
              <Textarea id="operation-objective" value={objective} onChange={event => onObjectiveChange(event.target.value)} placeholder="Describe the outcome that needs to be achieved..." rows={3} maxLength={4000} required />
              <Label>Project scope (optional)
                <Select value={selectedProjectId || "venture-wide"} onValueChange={value => setSelectedProjectId(value === "venture-wide" ? "" : value)} disabled={!canReadProjects || projectsLoading}>
                  <SelectTrigger><SelectValue placeholder="Venture-wide operation" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="venture-wide">Venture-wide operation</SelectItem>
                    {projects.map(project => <SelectItem key={project.id} value={project.id}>{project.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </Label>
              {!canReadProjects && <p className="text-[10px] text-slate-500">Project scope is unavailable for your current role.</p>}
              {projectLoadError && <p role="alert" className="text-[10px] text-rose-200">{projectLoadError}</p>}
              <div className="operation-form-row">
                <Label>Category<Input value={category} onChange={event => onCategoryChange(event.target.value)} placeholder="engineering" maxLength={120} required /></Label>
                <Label>Priority<Select value={priority} onValueChange={value => onPriorityChange(value as Operation["priority"])}><SelectTrigger><SelectValue placeholder="Choose priority" /></SelectTrigger><SelectContent><SelectItem value="low">Low</SelectItem><SelectItem value="normal">Normal</SelectItem><SelectItem value="high">High</SelectItem><SelectItem value="urgent">Urgent</SelectItem></SelectContent></Select></Label>
                <Button className="primary-button" type="submit" disabled={busy || !health || !hasScope || !objective.trim()}><AppIcon name="plus" /> Register operation</Button>
              </div>
            </form>
          </SheetBody>
        </SheetContent>
      </Sheet>
      <div className="operation-list">
        {operations.length === 0 ? (
          <div className="empty-state compact-empty"><strong>No operations registered</strong><p>New requests will appear here with their lifecycle status and version history.</p></div>
        ) : operations.map(operation => (
          <article className="operation-row" key={operation.id}>
            <div className="operation-copy">
              <strong>{operation.objective}</strong>
              <span>{operation.category} · {operation.priority} priority · v{operation.version}</span>
            </div>
            <div className="operation-actions"><span className={`operation-status status-${operation.status}`}>{operation.status.replaceAll("_", " ")}</span><Button variant="ghost" size="sm" onClick={() => onInspectOperation(operation)} disabled={busy}>Inspect</Button>{canCreateOperation && operation.status === "received" && <Button variant="destructive" className="operation-cancel" onClick={() => onCancelTargetChange(operation)} disabled={busy}>Cancel</Button>}</div>
          </article>
        ))}
      </div>
      <Sheet open={Boolean(detailTarget)} onOpenChange={open => { if (!open) onCloseOperationDetail(); }}>
        <SheetContent>
          <SheetHeader>
            <span className="section-kicker">OPERATION / RECORD INSPECTOR</span>
            <SheetTitle>{detailTarget?.objective ?? "Operation details"}</SheetTitle>
            <SheetDescription>Persisted operation state and its append-only runtime history. This view reflects recorded events; it does not imply agent execution.</SheetDescription>
          </SheetHeader>
          <SheetBody>
            {detailTarget && (
              <div className="space-y-6 p-1">
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                    <div className="text-[10px] uppercase tracking-[0.14em] text-white/40">Status</div>
                    <div className="mt-1 text-sm font-medium capitalize text-white">{detailTarget.status.replaceAll("_", " ")}</div>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                    <div className="text-[10px] uppercase tracking-[0.14em] text-white/40">Version</div>
                    <div className="mt-1 text-sm font-medium text-white">v{detailTarget.version}</div>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                    <div className="text-[10px] uppercase tracking-[0.14em] text-white/40">Category</div>
                    <div className="mt-1 text-sm font-medium text-white">{detailTarget.category}</div>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                    <div className="text-[10px] uppercase tracking-[0.14em] text-white/40">Priority</div>
                    <div className="mt-1 text-sm font-medium capitalize text-white">{detailTarget.priority}</div>
                  </div>
                </div>

                <section>
                  <div className="text-[10px] uppercase tracking-[0.16em] text-white/40">Recorded history</div>
                  {historyLoading ? (
                    <p className="mt-4 text-sm text-white/50">Loading runtime history…</p>
                  ) : historyError ? (
                    <p role="alert" className="mt-4 rounded-xl border border-rose-300/20 bg-rose-300/[0.06] p-3 text-sm text-rose-100">{historyError}</p>
                  ) : !history || history.events.length === 0 ? (
                    <p className="mt-4 rounded-xl border border-dashed border-white/10 p-4 text-sm text-white/45">No history events have been recorded for this operation.</p>
                  ) : (
                    <ol className="mt-4 space-y-0">
                      {[...history.events].sort((a, b) => a.occurredAt.localeCompare(b.occurredAt)).map((event, index) => {
                        const transition = history.transitions.find(item => item.occurredAt === event.occurredAt);
                        const title = transition
                          ? `Status changed: ${transition.from.replaceAll("_", " ")} → ${transition.to.replaceAll("_", " ")}`
                          : event.eventType.replaceAll(".", " ");
                        const detail = transition?.reason ?? (event.eventType === "operation.received" ? "The request was received and stored by the runtime." : "Recorded by the runtime.");
                        return (
                          <li key={event.id} className="relative flex gap-3 pb-5 last:pb-0">
                            <div className="flex w-4 shrink-0 flex-col items-center">
                              <span className="mt-1.5 h-2.5 w-2.5 rounded-full border border-emerald-200/50 bg-emerald-200/20" />
                              {index < history.events.length - 1 && <span className="mt-1 w-px flex-1 bg-white/10" />}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="text-sm font-medium capitalize text-white/85">{title}</div>
                              <p className="mt-1 text-xs leading-5 text-white/50">{detail}</p>
                              <div className="mt-2 text-[10px] text-white/35">{new Date(event.occurredAt).toLocaleString()} · {event.actorId}</div>
                            </div>
                          </li>
                        );
                      })}
                    </ol>
                  )}
                </section>
              </div>
            )}
          </SheetBody>
        </SheetContent>
      </Sheet>
      <AlertDialog open={Boolean(cancelTarget)} onOpenChange={open => { if (!open) onCancelTargetChange(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Cancel this operation?</AlertDialogTitle><AlertDialogDescription>{cancelTarget?.objective} will be transitioned to cancelled. This is recorded in the operation history.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="quiet-button">Keep operation</AlertDialogCancel>
            <Button variant="destructive" onClick={() => { if (cancelTarget) onCancelOperation(cancelTarget); }} disabled={busy}>Cancel operation</Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
