import type { FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { AuthStatus } from "@/app/contracts";

type AuthScreenProps = {
  status: AuthStatus;
  activePath: string;
  displayName: string;
  email: string;
  password: string;
  passwordConfirm: string;
  busy: boolean;
  message: string;
  onDisplayNameChange: (value: string) => void;
  onEmailChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  onPasswordConfirmChange: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onRetry: () => void;
};

export function AuthScreen({
  status,
  activePath,
  displayName,
  email,
  password,
  passwordConfirm,
  busy,
  message,
  onDisplayNameChange,
  onEmailChange,
  onPasswordChange,
  onPasswordConfirmChange,
  onSubmit,
  onRetry
}: AuthScreenProps) {
  return (
    <main className="auth-shell">
      <section className="auth-card">
        <div className="auth-brand">SIDON <span>PRIVATE INSTANCE</span></div>
        <span className="section-kicker">{status.bootstrapRequired ? "FIRST-RUN SETUP" : "SECURE LOCAL SIGN-IN"}</span>
        <h1>{status.bootstrapRequired ? "Create your founder account" : "Welcome back"}</h1>
        <p>{status.bootstrapRequired ? "Set up the owner identity for this private SIDON installation. This account controls workspaces and provisions additional governance identities." : "Sign in with an authenticated SIDON identity to access its assigned ventures and operating records."}</p>
        <form className="auth-form" onSubmit={onSubmit}>
          {status.bootstrapRequired && <Label>Display name<Input value={displayName} onChange={event => onDisplayNameChange(event.target.value)} minLength={2} maxLength={120} autoComplete="name" required /></Label>}
          <Label>Email<Input type="email" value={email} onChange={event => onEmailChange(event.target.value)} maxLength={254} autoComplete="username" required /></Label>
          <Label>Password<Input type="password" value={password} onChange={event => onPasswordChange(event.target.value)} minLength={12} maxLength={128} autoComplete={status.bootstrapRequired ? "new-password" : "current-password"} required /></Label>
          {status.bootstrapRequired && <Label>Confirm password<Input type="password" value={passwordConfirm} onChange={event => onPasswordConfirmChange(event.target.value)} minLength={12} maxLength={128} autoComplete="new-password" required /></Label>}
          <Button className="primary-button auth-submit" type="submit" disabled={busy || !email.trim() || password.length < 12 || (status.bootstrapRequired && (!displayName.trim() || !passwordConfirm))}>{busy ? "Please wait…" : status.bootstrapRequired ? "Create founder account" : "Sign in"}</Button>
        </form>
        <div className="auth-security-note"><span className="owner-dot" /> Passwords are hashed locally. Session tokens remain in native-host memory and expire after 12 hours.</div>
        {activePath === "/identity" && status.identity?.id !== "founder:local" && (
          <section className="panel"><span className="section-kicker">GOVERNANCE ACCESS</span><h2>Founder access required</h2><p className="procedure-intro">Identity provisioning is restricted to the local founder identity. Your current session does not have access to this control.</p></section>
        )}
        {message && <div className="notice" role="status">{message}</div>}
      </section>
    </main>
  );
}
