import { useCallback, useEffect, useState, type FormEvent } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { Scope } from "@/app/contracts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type Invitation = {
  id: string;
  email: string;
  organizationId: string;
  role: "administrator" | "manager" | "member" | "guest";
  invitedBy: string;
  expiresAt: string;
  createdAt: string;
  status: "pending" | "accepted" | "revoked" | "expired";
};

type InvitationListResponse = { invitations: Invitation[] };
type WorkspaceRole = "owner" | Invitation["role"];
type WorkspaceMember = { actorId: string; displayName: string; email: string; role: WorkspaceRole; joinedAt: string };
type MemberListResponse = { members: WorkspaceMember[] };
type WorkspaceAccess = { role: WorkspaceRole | null; permissions: string[] };
type OwnerTransfer = { id: string; organizationId: string; fromActorId: string; fromDisplayName: string; toActorId: string; toDisplayName: string; expiresAt: string; createdAt: string; status: "pending" | "accepted" | "cancelled" | "expired" };
type OwnerTransferListResponse = { transfers: OwnerTransfer[] };
type InvitationCreateResponse = { invitation: Invitation; invitationToken: string };

const roleLabels: Record<WorkspaceRole, string> = {
  owner: "Owner",
  administrator: "Administrator",
  manager: "Manager",
  member: "Member",
  guest: "Guest"
};

export function WorkspaceMembersPage({ scope, onAccepted, currentActorId }: { scope: Scope | null; onAccepted: () => Promise<void>; currentActorId: string }) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Invitation["role"]>("member");
  const [expiresInHours, setExpiresInHours] = useState("168");
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [ownerTransfers, setOwnerTransfers] = useState<OwnerTransfer[]>([]);
  const [transferTarget, setTransferTarget] = useState("");
  const [access, setAccess] = useState<WorkspaceAccess | null>(null);
  const canManageMembers = access?.permissions.includes("workspace.members.manage") ?? false;
  const canAssignRoles = access?.permissions.includes("workspace.roles.assign") ?? false;
  const [invitationToken, setInvitationToken] = useState("");
  const [acceptToken, setAcceptToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const refresh = useCallback(async () => {
    if (!scope) {
      setAccess(null);
      setInvitations([]);
      setMembers([]);
      setOwnerTransfers([]);
      return;
    }
    const nextAccess = await invoke<WorkspaceAccess>("get_workspace_access", {
      organizationId: scope.organizationId,
      ventureId: scope.ventureId
    });
    setAccess(nextAccess);
    const transferResult = await invoke<OwnerTransferListResponse>("list_workspace_owner_transfers", {
      organizationId: scope.organizationId,
      ventureId: scope.ventureId
    });
    setOwnerTransfers(transferResult.transfers);
    if (!nextAccess.permissions.includes("workspace.members.manage")) {
      setInvitations([]);
      setMembers([]);
      return;
    }
    const [invitationResult, memberResult] = await Promise.all([
      invoke<InvitationListResponse>("list_workspace_invitations", { organizationId: scope.organizationId, ventureId: scope.ventureId }),
      invoke<MemberListResponse>("list_workspace_members", { organizationId: scope.organizationId, ventureId: scope.ventureId })
    ]);
    setInvitations(invitationResult.invitations);
    setMembers(memberResult.members);
    if (!transferTarget || !memberResult.members.some(member => member.actorId === transferTarget && member.actorId !== currentActorId)) {
      setTransferTarget(memberResult.members.find(member => member.actorId !== currentActorId)?.actorId ?? "");
    }
  }, [scope?.organizationId, scope?.ventureId, transferTarget, currentActorId]);

  useEffect(() => {
    setError("");
    void refresh().catch(reason => setError(String(reason)));
  }, [refresh]);

  async function createInvitation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!scope || busy || !canManageMembers) return;
    setBusy(true);
    setError("");
    setMessage("");
    setInvitationToken("");
    try {
      const result = await invoke<InvitationCreateResponse>("create_workspace_invitation", {
        email: email.trim(),
        organizationId: scope.organizationId,
        ventureId: scope.ventureId,
        role,
        expiresInHours: Number(expiresInHours)
      });
      setInvitationToken(result.invitationToken);
      setEmail("");
      setMessage("Invitation created. Share this token securely with the invited person; it will not be shown again.");
      await refresh();
    } catch (reason) {
      setError(String(reason));
    } finally {
      setBusy(false);
    }
  }

  async function revokeInvitation(invitationId: string) {
    if (!scope || busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await invoke("revoke_workspace_invitation", {
        invitationId,
        organizationId: scope.organizationId,
        ventureId: scope.ventureId,
        reason: "Revoked by a workspace administrator"
      });
      setMessage("Invitation revoked.");
      await refresh();
    } catch (reason) {
      setError(String(reason));
    } finally {
      setBusy(false);
    }
  }

  async function changeMemberRole(member: WorkspaceMember, nextRole: WorkspaceRole) {
    if (!scope || busy || !canAssignRoles || member.actorId === currentActorId || member.role === nextRole) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await invoke("set_workspace_member_role", {
        actorId: member.actorId,
        organizationId: scope.organizationId,
        ventureId: scope.ventureId,
        role: nextRole,
        reason: "Workspace role updated by an authorized owner"
      });
      setMessage(`${member.displayName}'s role was updated to ${roleLabels[nextRole]}.`);
      await refresh();
    } catch (reason) {
      setError(String(reason));
    } finally {
      setBusy(false);
    }
  }

  async function removeMember(member: WorkspaceMember) {
    if (!scope || busy || !canManageMembers || member.actorId === currentActorId) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await invoke("remove_workspace_member", {
        actorId: member.actorId,
        organizationId: scope.organizationId,
        ventureId: scope.ventureId,
        reason: "Workspace access removed by an authorized administrator"
      });
      setMessage(`${member.displayName} was removed from this workspace.`);
      await refresh();
    } catch (reason) {
      setError(String(reason));
    } finally {
      setBusy(false);
    }
  }

  async function createOwnerTransfer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!scope || busy || access?.role !== "owner" || !transferTarget) return;
    const target = members.find(member => member.actorId === transferTarget);
    if (!target) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await invoke("create_workspace_owner_transfer", {
        targetActorId: transferTarget,
        organizationId: scope.organizationId,
        ventureId: scope.ventureId,
        expiresInHours: 72
      });
      setMessage(`Ownership transfer proposed to ${target.displayName}. They must sign in and accept before ownership changes.`);
      await refresh();
    } catch (reason) {
      setError(String(reason));
    } finally {
      setBusy(false);
    }
  }

  async function acceptOwnerTransfer(transferId: string) {
    if (busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await invoke("accept_workspace_owner_transfer", { transferId });
      setMessage("Ownership transfer accepted. Your workspace role has been updated.");
      await onAccepted();
      await refresh();
    } catch (reason) {
      setError(String(reason));
    } finally {
      setBusy(false);
    }
  }

  async function cancelOwnerTransfer(transferId: string) {
    if (!scope || busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await invoke("cancel_workspace_owner_transfer", {
        transferId,
        organizationId: scope.organizationId,
        ventureId: scope.ventureId,
        reason: "Cancelled by the initiating workspace owner"
      });
      setMessage("Ownership transfer cancelled.");
      await refresh();
    } catch (reason) {
      setError(String(reason));
    } finally {
      setBusy(false);
    }
  }

  async function acceptInvitation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !acceptToken.trim()) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await invoke("accept_workspace_invitation", { token: acceptToken.trim() });
      setAcceptToken("");
      setMessage("You joined the workspace. Refreshing your available workspaces…");
      await onAccepted();
    } catch (reason) {
      setError(String(reason));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-5xl space-y-8">
      <header className="space-y-2">
        <p className="text-xs font-medium uppercase tracking-[0.22em] text-muted-foreground">Workspace administration</p>
        <h2 className="text-2xl font-semibold tracking-tight">Members & invitations</h2>
        <p className="max-w-2xl text-sm leading-6 text-muted-foreground">
          Invite existing SIDON accounts into this workspace. Invitations grant the selected workspace role and access to its ventures.
        </p>
      </header>

      {!scope ? (
        <div className="rounded-2xl border border-border p-5 text-sm text-muted-foreground">Choose a workspace before managing its invitations.</div>
      ) : (
        <>
          <section className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(280px,0.8fr)]">
            {canManageMembers ? (
              <form onSubmit={createInvitation} className="space-y-5 rounded-2xl border border-border p-5">
                <div className="space-y-1">
                  <h3 className="font-semibold">Invite someone</h3>
                  <p className="text-sm text-muted-foreground">The invited email must already belong to an active SIDON account.</p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="workspace-invite-email">Account email</Label>
                  <Input id="workspace-invite-email" type="email" autoComplete="off" value={email} onChange={event => setEmail(event.target.value)} placeholder="person@example.com" maxLength={254} required />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label>Workspace role</Label>
                    <Select value={role} onValueChange={value => setRole(value as Invitation["role"])}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="guest">Guest</SelectItem>
                        <SelectItem value="member">Member</SelectItem>
                        {canAssignRoles && <SelectItem value="manager">Manager</SelectItem>}
                        {canAssignRoles && <SelectItem value="administrator">Administrator</SelectItem>}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>Expires after</Label>
                    <Select value={expiresInHours} onValueChange={setExpiresInHours}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="24">24 hours</SelectItem>
                        <SelectItem value="72">3 days</SelectItem>
                        <SelectItem value="168">7 days</SelectItem>
                        <SelectItem value="336">14 days</SelectItem>
                        <SelectItem value="720">30 days</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <Button type="submit" disabled={busy || !email.trim()}>{busy ? "Working…" : "Create invitation"}</Button>
              </form>
            ) : (
              <div className="flex flex-col justify-center rounded-2xl border border-border p-5">
                <h3 className="font-semibold">Workspace access</h3>
                <p className="mt-2 text-sm text-muted-foreground">{access ? `Your current role is ${access.role ?? "not assigned"}. Only workspace owners and administrators can manage members and invitations.` : "Checking your workspace permissions…"}</p>
              </div>
            )}
            <form onSubmit={acceptInvitation} className="space-y-5 rounded-2xl border border-border p-5">
              <div className="space-y-1">
                <h3 className="font-semibold">Accept an invitation</h3>
                <p className="text-sm text-muted-foreground">Sign in with the email address the invitation was issued to, then enter its token.</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="workspace-invite-token">Invitation token</Label>
                <Input id="workspace-invite-token" value={acceptToken} onChange={event => setAcceptToken(event.target.value)} placeholder="Paste your invitation token" autoComplete="off" required />
              </div>
              <Button type="submit" variant="outline" disabled={busy || !acceptToken.trim()}>Accept invitation</Button>
            </form>
          </section>

          {canManageMembers && access?.role === "owner" && (
            <form onSubmit={createOwnerTransfer} className="space-y-4 rounded-2xl border border-border p-5">
              <div className="space-y-1">
                <h3 className="font-semibold">Transfer workspace ownership</h3>
                <p className="text-sm text-muted-foreground">Choose an existing member. They must explicitly accept; until then, you remain the owner. After acceptance, they become owner and you become administrator.</p>
              </div>
              <div className="flex flex-wrap items-end gap-3">
                <div className="min-w-[240px] flex-1 space-y-2">
                  <Label>New owner</Label>
                  <Select value={transferTarget} onValueChange={setTransferTarget}>
                    <SelectTrigger><SelectValue placeholder="Choose a workspace member" /></SelectTrigger>
                    <SelectContent>
                      {members.filter(member => member.actorId !== currentActorId).map(member => (
                        <SelectItem key={member.actorId} value={member.actorId}>{member.displayName} · {roleLabels[member.role]}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <Button type="submit" variant="outline" disabled={busy || !transferTarget}>Propose ownership transfer</Button>
              </div>
            </form>
          )}

          {invitationToken && (
            <section className="space-y-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-5">
              <h3 className="font-semibold">One-time invitation token</h3>
              <p className="text-sm text-muted-foreground">Copy and deliver this securely to the invited person. SIDON stores only its digest and cannot display it again.</p>
              <code className="block select-all break-all rounded-xl bg-background p-3 text-xs leading-6">{invitationToken}</code>
            </section>
          )}

          {ownerTransfers.some(transfer => transfer.status === "pending") && (
            <section className="space-y-3 rounded-2xl border border-border p-5">
              <div>
                <h3 className="font-semibold">Ownership transfer requests</h3>
                <p className="text-sm text-muted-foreground">Ownership changes only after the nominated member accepts. Pending requests expire automatically.</p>
              </div>
              <div className="divide-y divide-border rounded-xl border border-border">
                {ownerTransfers.filter(transfer => transfer.status === "pending").map(transfer => (
                  <div key={transfer.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                    <div className="space-y-1">
                      <p className="text-sm font-medium">{transfer.fromActorId === currentActorId ? `You proposed ownership to ${transfer.toDisplayName}` : `${transfer.fromDisplayName} proposed ownership to you`}</p>
                      <p className="text-xs text-muted-foreground">Expires {new Date(transfer.expiresAt).toLocaleString()}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      {transfer.toActorId === currentActorId && <Button type="button" size="sm" disabled={busy} onClick={() => void acceptOwnerTransfer(transfer.id)}>Accept ownership</Button>}
                      {transfer.fromActorId === currentActorId && <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void cancelOwnerTransfer(transfer.id)}>Cancel</Button>}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {canManageMembers && (
            <section className="space-y-3">
              <div>
                <h3 className="font-semibold">Workspace members</h3>
                <p className="text-sm text-muted-foreground">Access is enforced by the runtime. Owners can remove other members; administrators cannot remove owners or other administrators.</p>
              </div>
              {members.length === 0 ? (
                <div className="rounded-2xl border border-border p-5 text-sm text-muted-foreground">No active members were returned.</div>
              ) : (
                <div className="divide-y divide-border rounded-2xl border border-border">
                  {members.map(member => (
                    <div key={member.actorId} className="flex flex-wrap items-center justify-between gap-4 p-4">
                      <div className="min-w-0 space-y-1">
                        <p className="truncate text-sm font-medium">{member.displayName}</p>
                        <p className="text-xs text-muted-foreground">{member.email} · {roleLabels[member.role]}</p>
                      </div>
                      <div className="flex items-center gap-3">
                        {canAssignRoles && member.actorId !== currentActorId ? (
                          <Select value={member.role} onValueChange={value => void changeMemberRole(member, value as WorkspaceRole)}>
                            <SelectTrigger className="h-8 w-36"><SelectValue /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="owner" disabled>Owner (transfer separately)</SelectItem>
                              <SelectItem value="administrator">Administrator</SelectItem>
                              <SelectItem value="manager">Manager</SelectItem>
                              <SelectItem value="member">Member</SelectItem>
                              <SelectItem value="guest">Guest</SelectItem>
                            </SelectContent>
                          </Select>
                        ) : <span className="text-xs text-muted-foreground">{roleLabels[member.role]}</span>}
                        {member.actorId !== currentActorId && (access?.role === "owner" || (member.role !== "owner" && member.role !== "administrator")) && <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void removeMember(member)}>Remove</Button>}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
  
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="font-semibold">Workspace invitations</h3>
                  <p className="text-sm text-muted-foreground">Pending invitations can be revoked at any time.</p>
                </div>
                <Button type="button" variant="outline" size="sm" onClick={() => void refresh()} disabled={busy}>Refresh</Button>
              </div>
              {invitations.length === 0 ? (
                <div className="rounded-2xl border border-border p-5 text-sm text-muted-foreground">No invitations to display.</div>
              ) : (
                <div className="divide-y divide-border rounded-2xl border border-border">
                  {invitations.map(invitation => (
                    <div key={invitation.id} className="flex flex-wrap items-center justify-between gap-4 p-4">
                      <div className="min-w-0 space-y-1">
                        <p className="truncate text-sm font-medium">{invitation.email}</p>
                        <p className="text-xs text-muted-foreground">{roleLabels[invitation.role]} · Expires {new Date(invitation.expiresAt).toLocaleString()}</p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-xs capitalize text-muted-foreground">{invitation.status}</span>
                        {invitation.status === "pending" && <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void revokeInvitation(invitation.id)}>Revoke</Button>}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

        </>
      )}

      {error && <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive" role="alert">{error}</div>}
      {message && <div className="rounded-xl border border-border bg-muted/30 p-3 text-sm" role="status">{message}</div>}
    </div>
  );
}
