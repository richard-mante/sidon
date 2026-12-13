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
        {selectedWorkspace && <div className="jarvis-workspace-identity hidden min-w-0 flex-col gap-0.5 border-l border-white/10 pl-3 lg:flex" aria-label="Active workspace"><span className="text-[7px] uppercase tracking-[0.14em] text-cyan-200/55">WORKSPACE</span><strong className="max-w-[120px] truncate text-[10px] font-medium text-slate-100">{selectedWorkspace.name}</strong><small className="text-[8px] uppercase tracking-wider text-slate-500">{selectedWorkspace.role}</small></div>}
        {personalWorkspace ? <div className="jarvis-workspace-identity hidden min-w-0 flex-col gap-0.5 border-l border-white/10 pl-3 lg:flex" aria-label="Personal workspace"><span className="text-[7px] uppercase tracking-[0.14em] text-emerald-200/55">PERSONAL SPACE</span><strong className="max-w-[120px] truncate text-[10px] font-medium text-slate-100">{personalWorkspace.name}</strong><small className="text-[8px] uppercase tracking-wider text-slate-500">owner</small></div> : <Button type="button" className="quiet-button" onClick={onCreatePersonalWorkspace} disabled={busy}>Create personal space</Button>}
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
