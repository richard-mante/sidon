import { scopeKey, type Health, type Scope } from "@/app/contracts";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type WorkspaceHeaderProps = {
  title: string;
  health: Health | null;
  scopes: Scope[];
  selectedScope: Scope | null;
  identityName: string;
  busy: boolean;
  onScopeChange: (scope: Scope) => void;
  onSignOut: () => void;
  showScopeSelector?: boolean;
};

export function WorkspaceHeader({
  title,
  health,
  scopes,
  selectedScope,
  identityName,
  busy,
  onScopeChange,
  onSignOut,
  showScopeSelector = true
}: WorkspaceHeaderProps) {
  return (
    <header className="topbar">
      <div className="sidon-breadcrumb"><span>Workspace</span><span>/</span><strong>{title}</strong></div>
      <div className="topbar-right">
        <div className="connection"><i className={health ? "online" : "offline"} />{health ? "Runtime connected" : "Runtime unavailable"}</div>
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
            <SelectContent>{scopes.map(scope => <SelectItem key={scopeKey(scope)} value={scopeKey(scope)}>{scope.ventureName} · {scope.organizationName}</SelectItem>)}</SelectContent>
          </Select>
        </Label>}
        <div className="owner-chip"><span className="owner-dot" /> {identityName}</div>
        <Button className="quiet-button sign-out-button" onClick={onSignOut} disabled={busy}>Sign out</Button>
      </div>
    </header>
  );
}
