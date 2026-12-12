import type { FormEvent } from "react";
import type { Health, Scope, Task } from "@/app/contracts";
import { AppIcon } from "@/components/ui/app-icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";

type TaskWorkspaceProps = {
  activePath: string;
  tasks: Task[];
  busy: boolean;
  health: Health | null;
  selectedScope: Scope | null;
  canCreateTask: boolean;
  taskFormOpen: boolean;
  title: string;
  description: string;
  selectedTask: Task | null;
  diagnostics: boolean;
  onTaskFormOpenChange: (open: boolean) => void;
  onTitleChange: (value: string) => void;
  onDescriptionChange: (value: string) => void;
  onCreateTask: (event: FormEvent<HTMLFormElement>) => void;
  onSelectedTaskChange: (task: Task | null) => void;
  onRestartRuntime: () => void;
  onDiagnosticsToggle: () => void;
  onCrashRuntime: () => void;
};

export function TaskWorkspace({
  activePath,
  tasks,
  busy,
  health,
  selectedScope,
  canCreateTask,
  taskFormOpen,
  title,
  description,
  selectedTask,
  diagnostics,
  onTaskFormOpenChange,
  onTitleChange,
  onDescriptionChange,
  onCreateTask,
  onSelectedTaskChange,
  onRestartRuntime,
  onDiagnosticsToggle,
  onCrashRuntime
}: TaskWorkspaceProps) {
  return (
    <div className={activePath === "/work" ? "main-grid sidon-work-grid" : "main-grid"}>
      <section className="panel task-panel">
        <div className="panel-heading"><div><span className="section-kicker">WORK QUEUE</span><h2>Tasks</h2></div><div className="section-actions"><span className="count-pill">{tasks.length}</span><Button type="button" onClick={() => onTaskFormOpenChange(true)} disabled={busy || !health || !selectedScope || !canCreateTask}><AppIcon name="plus" /> New task</Button></div></div>
        <div className="active-scope-note">
          <span>ACTIVE SCOPE</span><strong>{selectedScope ? selectedScope.ventureName : "No accessible venture"}</strong>
          <small>{selectedScope ? selectedScope.organizationName : "Create or restore an accessible workspace."}</small>
        </div>
        <Sheet open={canCreateTask && taskFormOpen} onOpenChange={onTaskFormOpenChange}>
          <SheetContent side="right">
            <SheetHeader>
              <span className="section-kicker">NEW WORK ITEM</span>
              <SheetTitle>Create a task</SheetTitle>
              <SheetDescription>Define the outcome and context. SIDON will persist this task in the selected venture.</SheetDescription>
            </SheetHeader>
            <SheetBody>
              <form id="task-create-form" className="sidon-drawer-form" onSubmit={onCreateTask}>
                <Label htmlFor="task-title">Task title</Label>
                <Input id="task-title" value={title} onChange={event => onTitleChange(event.target.value)} placeholder="What needs to be accomplished?" maxLength={120} required autoFocus />
                <Label htmlFor="task-description">Context and expected outcome</Label>
                <Textarea id="task-description" value={description} onChange={event => onDescriptionChange(event.target.value)} placeholder="Add relevant context, constraints or acceptance criteria…" rows={7} maxLength={2000} />
                <div className="sidon-form-context"><span>ACTIVE VENTURE</span><strong>{selectedScope?.ventureName ?? "No venture selected"}</strong><small>{selectedScope?.organizationName ?? "Select an accessible venture before creating work."}</small></div>
              </form>
            </SheetBody>
            <SheetFooter>
              <Button variant="outline" type="button" onClick={() => onTaskFormOpenChange(false)}>Cancel</Button>
              <Button type="submit" form="task-create-form" disabled={!title.trim() || busy || !health || !selectedScope || !canCreateTask}>{busy ? "Creating…" : "Create task"}</Button>
            </SheetFooter>
          </SheetContent>
        </Sheet>
        <div className="task-list">
          {tasks.length === 0 ? (
            <div className="empty-state"><div className="empty-icon"><AppIcon name="spark" /></div><strong>Your queue starts here</strong><p>Create a task to verify local persistence and runtime communication.</p></div>
          ) : tasks.map(task => (
            <Button variant="ghost" className="task-row task-row-button h-auto w-full rounded-none px-0 py-3 text-left font-normal text-foreground hover:bg-transparent" type="button" key={task.id} onClick={() => onSelectedTaskChange(task)}>
              <div className="task-status" /><div className="task-copy"><strong>{task.title}</strong>{task.description && <p>{task.description}</p>}<span>{new Date(task.createdAt).toLocaleString()}</span></div><span className="task-badge">QUEUED</span>
            </Button>
          ))}
        </div>
        <Sheet open={Boolean(selectedTask)} onOpenChange={open => { if (!open) onSelectedTaskChange(null); }}>
          <SheetContent>
            <SheetHeader>
              <span className="section-kicker">TASK RECORD</span>
              <SheetTitle>{selectedTask?.title ?? "Task details"}</SheetTitle>
              <SheetDescription>Persisted work item in the selected venture.</SheetDescription>
            </SheetHeader>
            <SheetBody>
              <div className="sidon-task-detail">
                <div><span>STATUS</span><strong>{selectedTask?.status.toUpperCase() ?? "—"}</strong></div>
                <div><span>CREATED</span><strong>{selectedTask ? new Date(selectedTask.createdAt).toLocaleString() : "—"}</strong></div>
                <div><span>TASK ID</span><code>{selectedTask?.id ?? "—"}</code></div>
                <section><span>CONTEXT / DESCRIPTION</span><p>{selectedTask?.description || "No additional context was supplied."}</p></section>
                <p className="sidon-task-note">This task is currently stored in the local task queue. Execution, assignments and workflow dependencies will appear here when those runtime capabilities are connected.</p>
              </div>
            </SheetBody>
          </SheetContent>
        </Sheet>
      </section>

      <aside className={activePath === "/work" ? "side-column sidon-work-hidden" : "side-column"}>
        <section className="panel principles-panel"><span className="section-kicker">BUILT ON PRINCIPLE</span><h3>Capability with boundaries.</h3><p>SIDON coordinates agents and software systems, never manages people. Autonomy stays inside explicit permissions.</p><div className="principle-rule" /><div className="principle-foot"><AppIcon name="shield" /> Human authority remains central.</div></section>
        <section className="panel runtime-panel">
          <div className="panel-heading"><div><span className="section-kicker">LOCAL ENGINE</span><h3>Runtime controls</h3></div><span className={health ? "status-dot good" : "status-dot bad"} /></div>
          <p>Restart the isolated runtime to confirm your tasks survive a process restart.</p>
          <Button variant="outline" className="secondary-button" onClick={onRestartRuntime} disabled={busy}><AppIcon name="refresh" /> Restart runtime <AppIcon name="arrow" /></Button>
          <Button variant="link" className="text-button" onClick={onDiagnosticsToggle}>{diagnostics ? "Hide" : "Show"} diagnostics</Button>
          {diagnostics && <Button variant="destructive" className="danger-button" onClick={onCrashRuntime} disabled={busy}>Simulate runtime crash</Button>}
        </section>
      </aside>
    </div>
  );
}
