import { scopeKey, type Health, type Scope, type Workspace } from "@/app/contracts";
import { Button } from "@/components/ui/button";
import { AppIcon } from "@/components/ui/app-icon";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type WorkspaceHeaderProps = {
  title: string;
  health: Health | null;
  scopes: Scope[];
  workspaces: Workspace[];
  selectedWorkspace: Workspace | null;
  personalWorkspace: Workspace | null;
  selectedScope: Scope | null;
  identityName: string;
  busy: boolean;
  onWorkspaceChange: (workspace: Workspace) => void;
  onScopeChange: (scope: Scope) => void;
  onCreatePersonalWorkspace: () => void;
  onSignOut: () => void;
  assistantPanelOpen: boolean;
  onToggleAssistant: () => void;
  showScopeSelector?: boolean;
};

export function WorkspaceHeader({
  title,
  health,
  scopes,
  workspaces,
  selectedWorkspace,
  personalWorkspace,
  selectedScope,
  identityName,
  busy,
  onWorkspaceChange,
  onScopeChange,
  onCreatePersonalWorkspace,
  onSignOut,
  assistantPanelOpen,
  onToggleAssistant,
  showScopeSelector = true
}: WorkspaceHeaderProps) {
  return (
    <header className="topbar jarvis-workspace-header">
      <div className="jarvis-workspace-heading">
        <span className="jarvis-workspace-mark">S</span>
        <div><span>SIDON / OPERATING ENVIRONMENT</span><strong>{title}</strong></div>
      </div>
      <div className="topbar-right jarvis-workspace-controls">
        <div className="jarvis-runtime-indicator"><i className={health ? "online" : "offline"} />{health ? "CORE CONNECTED" : "CORE UNAVAILABLE"}</div>
        <Label className="scope-control" htmlFor="active-workspace">
          <span>ACTIVE WORKSPACE</span>
          <Select
            value={selectedWorkspace?.id ?? ""}
            disabled={!workspaces.length || busy}
            onValueChange={value => {
              const next = workspaces.find(workspace => workspace.id === value);
              if (next) onWorkspaceChange(next);
            }}
          >
            <SelectTrigger id="active-workspace"><SelectValue placeholder="Choose a workspace" /></SelectTrigger>
            <SelectContent>{workspaces.map(workspace => <SelectItem key={workspace.id} value={workspace.id}>{workspace.name} · {workspace.kind === "personal" ? "Personal" : "Organisation"}</SelectItem>)}</SelectContent>
          </Select>
        </Label>
        {selectedWorkspace?.kind === "organization" && showScopeSelector && <Label className="scope-control" htmlFor="active-venture">
          <span>ACTIVE VENTURE</span>
          <Select
            value={scopeKey(selectedScope)}
            disabled={!scopes.some(scope => scope.organizationId === selectedWorkspace.organizationId) || busy}
            onValueChange={value => {
              const next = scopes.find(scope => scope.organizationId === selectedWorkspace.organizationId && scopeKey(scope) === value);
              if (next) onScopeChange(next);
            }}
          >
            <SelectTrigger id="active-venture"><SelectValue placeholder="Select a venture" /></SelectTrigger>
            <SelectContent>{scopes.filter(scope => scope.organizationId === selectedWorkspace.organizationId).map(scope => <SelectItem key={scopeKey(scope)} value={scopeKey(scope)}>{scope.ventureName}</SelectItem>)}</SelectContent>
          </Select>
        </Label>}
        {!personalWorkspace && <Button type="button" className="quiet-button" onClick={onCreatePersonalWorkspace} disabled={busy}>Create personal space</Button>}
        <Button type="button" className="jarvis-return-assistant" onClick={onToggleAssistant}><AppIcon name="spark" /> {assistantPanelOpen ? "Hide SIDON panel" : "Open SIDON panel"}</Button>
        <div className="owner-chip jarvis-owner-chip"><span className="owner-dot" /> {identityName}</div>
        <Button className="quiet-button sign-out-button" onClick={onSignOut} disabled={busy}>Sign out</Button>
      </div>
    </header>
  );
}
