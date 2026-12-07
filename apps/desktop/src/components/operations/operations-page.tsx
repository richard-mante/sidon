import type { FormEvent } from "react";
import type { Health, Operation } from "@/app/contracts";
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
  formOpen: boolean;
  objective: string;
  category: string;
  priority: Operation["priority"];
  cancelTarget: Operation | null;
  onFormOpenChange: (open: boolean) => void;
  onObjectiveChange: (value: string) => void;
  onCategoryChange: (value: string) => void;
  onPriorityChange: (value: Operation["priority"]) => void;
  onCreateOperation: (event: FormEvent<HTMLFormElement>) => void;
  onCancelTargetChange: (operation: Operation | null) => void;
  onCancelOperation: (operation: Operation) => void;
};

export function OperationsPage({
  operations,
  busy,
  health,
  hasScope,
  formOpen,
  objective,
  category,
  priority,
  cancelTarget,
  onFormOpenChange,
  onObjectiveChange,
  onCategoryChange,
  onPriorityChange,
  onCreateOperation,
  onCancelTargetChange,
  onCancelOperation
}: OperationsPageProps) {
  return (
    <section className="panel operations-panel">
      <div className="panel-heading">
        <div><span className="section-kicker">OPERATING FRAMEWORK</span><h2>Operations</h2></div>
        <div className="section-actions"><span className="count-pill">{operations.length}</span><Button className="primary-button" type="button" onClick={() => onFormOpenChange(true)} disabled={busy || !health || !hasScope}>New operation</Button></div>
      </div>
      <p className="operations-intro">Every request enters the governed operation lifecycle. Classification requires a published SOP. This local founder session cannot self-review or self-approve its drafts, so independent review and trusted publication must be established before operations can advance.</p>
      <Sheet open={formOpen} onOpenChange={onFormOpenChange}>
        <SheetContent>
          <SheetHeader><span className="section-kicker">OPERATING FRAMEWORK</span><SheetTitle>Register an operation</SheetTitle><SheetDescription>Describe the outcome to be achieved. The runtime applies the governed operation lifecycle and scope checks.</SheetDescription></SheetHeader>
          <SheetBody>
            <form className="sidon-drawer-form" onSubmit={onCreateOperation}>
              <Label htmlFor="operation-objective">Register an operation</Label>
              <Textarea id="operation-objective" value={objective} onChange={event => onObjectiveChange(event.target.value)} placeholder="Describe the outcome that needs to be achieved..." rows={3} maxLength={4000} required />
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
            <div className="operation-actions"><span className={`operation-status status-${operation.status}`}>{operation.status.replaceAll("_", " ")}</span>{operation.status === "received" && <Button variant="destructive" className="operation-cancel" onClick={() => onCancelTargetChange(operation)} disabled={busy}>Cancel</Button>}</div>
          </article>
        ))}
      </div>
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
