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
        {selectedWorkspace && <div className="jarvis-workspace-identity" aria-label="Active workspace"><span>WORKSPACE</span><strong>{selectedWorkspace.name}</strong><small>{selectedWorkspace.role}</small></div>}
        {personalWorkspace ? <div className="jarvis-workspace-identity" aria-label="Personal workspace"><span>PERSONAL SPACE</span><strong>{personalWorkspace.name}</strong><small>owner</small></div> : <Button type="button" className="quiet-button" onClick={onCreatePersonalWorkspace} disabled={busy}>Create personal space</Button>}
        {showScopeSelector && <Label className="scope-control" htmlFor="active-venture">
          <span>ACTIVE VENTURE</span>
          <Select
            value={scopeKey(selectedScope)}
            disabled={!scopes.length || busy}
            onValueChange={value => {
              const next = scopes.find(scope => scopeKey(scope) === value);
              if (next) onScopeChange(next);
            }}
          >
            <SelectTrigger id="active-venture"><SelectValue placeholder="Select a venture" /></SelectTrigger>
            <SelectContent>{scopes.filter(scope => workspaces.some(workspace => workspace.organizationId === scope.organizationId)).map(scope => <SelectItem key={scopeKey(scope)} value={scopeKey(scope)}>{scope.ventureName} · {scope.organizationName}</SelectItem>)}</SelectContent>
          </Select>
        </Label>}
        <Button type="button" className="jarvis-return-assistant" onClick={onToggleAssistant}><AppIcon name="spark" /> {assistantPanelOpen ? "Hide SIDON panel" : "Open SIDON panel"}</Button>
        <div className="owner-chip jarvis-owner-chip"><span className="owner-dot" /> {identityName}</div>
        <Button className="quiet-button sign-out-button" onClick={onSignOut} disabled={busy}>Sign out</Button>
      </div>
    </header>
  );
}
