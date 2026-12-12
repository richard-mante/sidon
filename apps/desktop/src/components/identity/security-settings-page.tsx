import { useCallback, useEffect, useState, type FormEvent } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type AuthSession = {
  id: string;
  issuedAt: string;
  expiresAt: string;
  status: "active" | "revoked" | "expired";
  current: boolean;
};

type SessionListResponse = { sessions: AuthSession[] };

export function SecuritySettingsPage({ onSignOut }: { onSignOut: () => void }) {
  const [sessions, setSessions] = useState<AuthSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const result = await invoke<SessionListResponse>("list_auth_sessions");
      setSessions(result.sessions);
      setError("");
    } catch (reason) {
      setError(String(reason));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  async function revokeSession(session: AuthSession) {
    if (busy || session.current || session.status !== "active") return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await invoke("revoke_auth_session", { sessionId: session.id });
      setMessage("Session revoked. It can no longer establish a runtime connection.");
      await refresh();
    } catch (reason) {
      setError(String(reason));
    } finally {
      setBusy(false);
    }
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (newPassword.length < 12 || newPassword.length > 128) {
      setError("Your new password must contain between 12 and 128 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("The new passwords do not match.");
      return;
    }
    if (newPassword === currentPassword) {
      setError("Choose a password different from your current password.");
      return;
    }
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await invoke("change_own_password", {
        currentPassword,
        newPassword
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setMessage("Password changed. Other active sessions have been revoked; this session remains signed in.");
      await refresh();
    } catch (reason) {
      setError(String(reason));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <section className="panel">
        <div className="panel-heading">
          <div><span className="section-kicker">ACCOUNT SECURITY</span><h2>Active sessions</h2></div>
          <Button className="quiet-button" onClick={() => void refresh()} disabled={loading || busy}>Refresh</Button>
        </div>
        <p className="procedure-intro">Review sessions signed in to this SIDON account. Session identifiers are internal references; SIDON does not yet have trusted device identity or device names.</p>
        {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
        {message && <p className="text-sm text-emerald-600" role="status">{message}</p>}
        {loading ? <p className="text-sm text-muted-foreground">Loading sessions…</p> : sessions.length === 0 ? (
          <p className="text-sm text-muted-foreground">No session history is available.</p>
        ) : (
          <div className="space-y-3">
            {sessions.map(session => (
              <article key={session.id} className="flex flex-col gap-3 rounded-xl border border-border/70 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <strong className="text-sm">{session.current ? "Current session" : "SIDON session"}</strong>
                    <span className={session.status === "active" ? "rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs text-emerald-700" : "rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground"}>{session.status}</span>
                  </div>
                  <p className="text-xs text-muted-foreground">Signed in {new Date(session.issuedAt).toLocaleString()}</p>
                  <p className="text-xs text-muted-foreground">Expires {new Date(session.expiresAt).toLocaleString()}</p>
                  <p className="break-all font-mono text-[10px] text-muted-foreground/70">{session.id}</p>
                </div>
                {session.current ? (
                  <span className="text-xs text-muted-foreground">Use Sign out to end this session.</span>
                ) : session.status === "active" ? (
                  <Button variant="outline" size="sm" disabled={busy} onClick={() => void revokeSession(session)}>Revoke session</Button>
                ) : null}
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="panel">
        <div className="panel-heading">
          <div><span className="section-kicker">CREDENTIALS</span><h2>Change password</h2></div>
        </div>
        <p className="procedure-intro">Confirm your current password before choosing a new one. For security, all other active sessions will be signed out. This session will remain active.</p>
        <form className="max-w-xl space-y-4" onSubmit={changePassword}>
          <Label>Current password<Input type="password" autoComplete="current-password" value={currentPassword} onChange={event => setCurrentPassword(event.target.value)} minLength={12} maxLength={128} required /></Label>
          <Label>New password<Input type="password" autoComplete="new-password" value={newPassword} onChange={event => setNewPassword(event.target.value)} minLength={12} maxLength={128} required /></Label>
          <Label>Confirm new password<Input type="password" autoComplete="new-password" value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} minLength={12} maxLength={128} required /></Label>
          <Button type="submit" disabled={busy || !currentPassword || newPassword.length < 12 || confirmPassword !== newPassword}>{busy ? "Updating…" : "Change password"}</Button>
        </form>
      </section>
    </div>
  );
}
