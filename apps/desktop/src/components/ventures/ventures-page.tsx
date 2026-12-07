import type { FormEvent } from "react";
import type { Health } from "@/app/contracts";
import { AppIcon } from "@/components/ui/app-icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";

type VenturesPageProps = {
  busy: boolean;
  health: Health | null;
  formOpen: boolean;
  workspaceName: string;
  workspaceSlug: string;
  ventureName: string;
  ventureSlug: string;
  onFormOpenChange: (open: boolean) => void;
  onWorkspaceNameChange: (value: string) => void;
  onWorkspaceSlugChange: (value: string) => void;
  onVentureNameChange: (value: string) => void;
  onVentureSlugChange: (value: string) => void;
  onCreateWorkspace: (event: FormEvent<HTMLFormElement>) => void;
  onRefresh: () => void;
};

export function VenturesPage({
  busy,
  health,
  formOpen,
  workspaceName,
  workspaceSlug,
  ventureName,
  ventureSlug,
  onFormOpenChange,
  onWorkspaceNameChange,
  onWorkspaceSlugChange,
  onVentureNameChange,
  onVentureSlugChange,
  onCreateWorkspace,
  onRefresh
}: VenturesPageProps) {
  return (
    <>
      <div className="section-heading">
        <div><span className="section-kicker">PHASE 0 / FOUNDATION</span><h2>Workspace overview</h2></div>
        <div className="section-actions">
          <Button className="quiet-button" onClick={() => onFormOpenChange(!formOpen)} disabled={busy}><AppIcon name="plus" /> {formOpen ? "Close form" : "New workspace"}</Button>
          <Button className="quiet-button" onClick={onRefresh} disabled={busy}><AppIcon name="refresh" /> Refresh</Button>
        </div>
      </div>
      <Sheet open={formOpen} onOpenChange={onFormOpenChange}>
        <SheetContent>
          <SheetHeader>
            <span className="section-kicker">PORTFOLIO</span>
            <SheetTitle>Create a workspace</SheetTitle>
            <SheetDescription>Set up the workspace and its first venture. Each venture remains isolated by scope and membership checks.</SheetDescription>
          </SheetHeader>
          <SheetBody>
            <form className="sidon-drawer-form" onSubmit={onCreateWorkspace}>
              <div className="workspace-form-heading">
                <div><span className="section-kicker">PORTFOLIO</span><h3>Create a workspace and its first venture</h3></div>
                <p>Each venture gets its own task scope and membership checks.</p>
              </div>
              <div className="workspace-form-grid">
                <Label>Workspace name<Input value={workspaceName} onChange={event => onWorkspaceNameChange(event.target.value)} placeholder="e.g. Studio North" maxLength={120} required /></Label>
                <Label>Workspace slug<Input value={workspaceSlug} onChange={event => onWorkspaceSlugChange(event.target.value)} placeholder="studio-north" pattern="[a-z0-9]+(?:-[a-z0-9]+)*" maxLength={64} required /></Label>
                <Label>First venture name<Input value={ventureName} onChange={event => onVentureNameChange(event.target.value)} placeholder="e.g. Product One" maxLength={120} required /></Label>
                <Label>First venture slug<Input value={ventureSlug} onChange={event => onVentureSlugChange(event.target.value)} placeholder="product-one" pattern="[a-z0-9]+(?:-[a-z0-9]+)*" maxLength={64} required /></Label>
              </div>
              <div className="form-footer">
                <span>Workspace and first venture are created together.</span>
                <Button className="primary-button" type="submit" disabled={busy || !health}><AppIcon name="plus" /> Create workspace</Button>
              </div>
            </form>
          </SheetBody>
        </SheetContent>
      </Sheet>
    </>
  );
}
