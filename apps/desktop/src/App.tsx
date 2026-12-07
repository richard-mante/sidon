import { useCallback, useEffect, useState, useRef, type FormEvent } from "react";
import { invoke } from "@tauri-apps/api/core";
import { z } from "zod";
import { toast } from "sonner";
import { HugeiconsIcon } from "@hugeicons/react";
import { Activity01Icon, Add01Icon, ArrowRight01Icon, Layers01Icon, Refresh01Icon, Shield01Icon, SparklesIcon } from "@hugeicons/core-free-icons";
import { useLocation } from "react-router";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { PageTransition } from "@/components/layout/page-transition";
import { getRouteTitle } from "@/app/routes";
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type Task = { id: string; title: string; description: string; status: "queued"; createdAt: string };
const loginInputSchema = z.object({ email: z.string().trim().email("Enter a valid email address.").max(254), password: z.string().min(12, "Password must contain at least 12 characters.").max(128) });
const bootstrapInputSchema = z.object({
  displayName: z.string().trim().min(2, "Display name must contain at least 2 characters.").max(120),
  email: z.string().trim().email("Enter a valid email address.").max(254),
  password: z.string().min(12, "Password must contain at least 12 characters.").max(128),
  confirmPassword: z.string().min(12).max(128)
}).refine(value => value.password === value.confirmPassword, { path: ["confirmPassword"], message: "The passwords do not match." });
const taskInputSchema = z.object({ title: z.string().trim().min(1, "Enter a task title.").max(120, "Task titles must be 120 characters or fewer."), description: z.string().max(2000, "Task context must be 2,000 characters or fewer.") });
const workspaceInputSchema = z.object({
  workspaceName: z.string().trim().min(2, "Workspace name must contain at least 2 characters.").max(120),
  workspaceSlug: z.string().trim().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use a lowercase, hyphen-separated workspace slug.").max(64),
  ventureName: z.string().trim().min(2, "Venture name must contain at least 2 characters.").max(120),
  ventureSlug: z.string().trim().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use a lowercase, hyphen-separated venture slug.").max(64)
});
const operationInputSchema = z.object({
  objective: z.string().trim().min(1, "Describe the intended outcome.").max(4000),
  category: z.string().trim().min(1, "Enter an operation category.").max(120),
  priority: z.enum(["low", "normal", "high", "urgent"])
});
const identityInputSchema = z.object({
  displayName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(254),
  password: z.string().min(12).max(128),
  confirmPassword: z.string().min(12).max(128)
}).refine(value => value.password === value.confirmPassword, { path: ["confirmPassword"], message: "The identity passwords do not match." });
const publicationDecisionSchema = z.object({ reason: z.string().trim().min(3, "Provide a decision reason.").max(500) });
const publicationRequestSchema = z.object({ reason: z.string().trim().min(3, "Explain why this procedure is ready for publication.").max(500) });
const credentialResetInputSchema = z.object({
  password: z.string().min(12).max(128),
  confirmPassword: z.string().min(12).max(128),
  reason: z.string().trim().min(3).max(500)
}).refine(value => value.password === value.confirmPassword, { path: ["confirmPassword"], message: "The new passwords do not match." });
const procedureDraftInputSchema = z.object({
  id: z.string().trim().min(1).max(128),
  version: z.string().trim().min(1).max(64),
  title: z.string().trim().min(1).max(200),
  domain: z.string().trim().min(1).max(120),
  ownerRole: z.string().trim().min(1).max(128),
  trigger: z.string().trim().min(1).max(1000),
  purpose: z.string().trim().min(1).max(2000),
  scope: z.string().trim().min(1).max(2000),
  applicableRiskClasses: z.array(z.enum(["low", "moderate", "high", "critical"])).min(1),
  recoveryPlan: z.string().trim().min(1).max(4000),
  evaluationSuiteRef: z.string().trim().min(1).max(256)
});
const procedureStepsSchema = z.array(z.object({
  id: z.string().min(1),
  order: z.number().int().positive(),
  title: z.string().min(1),
  instructions: z.string().min(1),
  responsibleRole: z.string().min(1),
  requiredSkillRefs: z.array(z.object({ id: z.string().min(1), version: z.string().min(1) })),
  toolRefs: z.array(z.string()),
  permissionRefs: z.array(z.string()),
  outputContracts: z.array(z.string()),
  evidenceRequired: z.array(z.string())
})).min(1);
const procedureCriteriaSchema = z.array(z.object({
  id: z.string().min(1),
  description: z.string().min(1),
  mandatory: z.boolean(),
  verificationMethod: z.string().min(1),
  evidenceType: z.string().min(1)
})).min(1);
type Operation = { id: string; objective: string; category: string; priority: "low" | "normal" | "high" | "urgent"; risk: string | null; status: string; createdAt: string; updatedAt: string; version: number };
type Procedure = { definition: { id: string; version: string; title: string; domain: string; ownerRole: string; createdBy: string; createdAt: string; contentDigest: string; trigger: string; purpose: string; scope: string; exclusions: string[]; preconditions: string[]; applicableRiskClasses: string[]; requiredInputContracts: string[]; steps: Array<{ id: string; order: number; title: string; instructions: string; responsibleRole: string; requiredSkillRefs: Array<{ id: string; version: string }>; toolRefs: string[]; permissionRefs: string[]; outputContracts: string[]; evidenceRequired: string[] }>; acceptanceCriteria: Array<{ id: string; description: string; mandatory: boolean; verificationMethod: string; evidenceType: string }>; exceptionRules: string[]; recoveryPlan: string; evaluationSuiteRef: string }; currentLifecycle: string };
type PublicationRequest = { id: string; organizationId: string; ventureId: string; procedureId: string; version: string; contentDigest: string; requestDigest: string; requestedBy: string; authorId: string; reviewerId: string; reason: string; requestedAt: string; expiresAt: string; definition: Procedure["definition"] };
type ProcedureHistory = {
  reviews: Array<{ reviewerId: string; decision: string; checklistPassed: boolean; securityReviewPassed: boolean; reportRef: string; findings: string[]; reviewedAt: string }>;
  lifecycleEvents: Array<{ fromStatus: string | null; toStatus: string; actorId: string; reason: string; occurredAt: string }>;
  publicationEvents: Array<{ requestId: string; status: string; actorId: string; reason: string; payloadDigest: string; occurredAt: string }>;
};
const defaultProcedureSteps = [{ id: "assess-and-execute", order: 1, title: "Assess and complete the work", instructions: "Describe the exact work, verify prerequisites, execute only authorized actions, and capture evidence.", responsibleRole: "engineering-specialist", requiredSkillRefs: [], toolRefs: [], permissionRefs: [], outputContracts: [], evidenceRequired: ["completion-evidence"] }];
const defaultProcedureCriteria = [{ id: "outcome-verified", description: "The requested outcome meets the approved scope and is independently verified.", mandatory: true, verificationMethod: "human", evidenceType: "verification-report" }];
type Health = { status: string; protocolVersion: number; storage: string };
type ScopeRef = { organizationId: string; ventureId: string };
type Scope = ScopeRef & { organizationName: string; organizationSlug: string; ventureName: string; ventureSlug: string };
type ScopeResponse = { scopes: Scope[]; defaultScope: ScopeRef };
type WorkspaceResponse = { organization: { id: string }; venture: { id: string } };
type Identity = { id: string; displayName: string; email: string; actorType: "founder" | "human"; status: "active" | "suspended"; createdAt: string };
type AuthStatus = { authenticated: boolean; bootstrapRequired: boolean; identity?: Identity };
const scopeKey = (scope: ScopeRef | null | undefined) => scope ? `${scope.organizationId}:${scope.ventureId}` : "";

function Icon({ name }: { name: "spark" | "plus" | "refresh" | "arrow" | "layers" | "activity" | "shield" }) {
  const icons = {
    spark: SparklesIcon,
    plus: Add01Icon,
    refresh: Refresh01Icon,
    arrow: ArrowRight01Icon,
    layers: Layers01Icon,
    activity: Activity01Icon,
    shield: Shield01Icon
  };
  return <HugeiconsIcon icon={icons[name]} size={18} color="currentColor" strokeWidth={1.7} aria-hidden="true" />;
}

export default function App() {
  const location = useLocation();
  const activePath = location.pathname === "/" ? "/dashboard" : location.pathname;
  const [health, setHealth] = useState<Health | null>(null);
  const [authStatus, setAuthStatus] = useState<AuthStatus | null>(null);
  const [authDisplayName, setAuthDisplayName] = useState("");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authPasswordConfirm, setAuthPasswordConfirm] = useState("");
  const [identityFormOpen, setIdentityFormOpen] = useState(false);
  const [identityName, setIdentityName] = useState("");
  const [identityEmail, setIdentityEmail] = useState("");
  const [identityPassword, setIdentityPassword] = useState("");
  const [identityPasswordConfirm, setIdentityPasswordConfirm] = useState("");
  const [identities, setIdentities] = useState<Identity[]>([]);
  const [credentialResetIdentityId, setCredentialResetIdentityId] = useState("");
  const [identityStatusTarget, setIdentityStatusTarget] = useState<Identity | null>(null);
  const [publicationDecisionTarget, setPublicationDecisionTarget] = useState<{ request: PublicationRequest; decision: "approved" | "rejected" } | null>(null);
  const [publicationDecisionReason, setPublicationDecisionReason] = useState("");
  const [publicationRequestTarget, setPublicationRequestTarget] = useState<Procedure | null>(null);
  const [publicationRequestReason, setPublicationRequestReason] = useState("");
  const [operationCancelTarget, setOperationCancelTarget] = useState<Operation | null>(null);
  const [procedureApprovalTarget, setProcedureApprovalTarget] = useState<Procedure | null>(null);
  const [procedureRejectTarget, setProcedureRejectTarget] = useState<Procedure | null>(null);
  const [credentialResetPassword, setCredentialResetPassword] = useState("");
  const [credentialResetPasswordConfirm, setCredentialResetPasswordConfirm] = useState("");
  const [credentialResetReason, setCredentialResetReason] = useState("");
  const [tasks, setTasks] = useState<Task[]>([]);
  const [taskFormOpen, setTaskFormOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [operations, setOperations] = useState<Operation[]>([]);
  const [operationFormOpen, setOperationFormOpen] = useState(false);
  const [procedures, setProcedures] = useState<Procedure[]>([]);
  const [publicationRequests, setPublicationRequests] = useState<PublicationRequest[]>([]);
  const [procedureHistory, setProcedureHistory] = useState<ProcedureHistory | null>(null);
  const [procedureHistoryKey, setProcedureHistoryKey] = useState("");
  const [reviewFormKey, setReviewFormKey] = useState("");
  const [reviewDecision, setReviewDecision] = useState<"approved" | "changes_requested" | "rejected">("approved");
  const [reviewChecklistPassed, setReviewChecklistPassed] = useState(false);
  const [reviewSecurityReviewPassed, setReviewSecurityReviewPassed] = useState(false);
  const [reviewReportRef, setReviewReportRef] = useState("");
  const [reviewFindings, setReviewFindings] = useState("");
  const [scopes, setScopes] = useState<Scope[]>([]);
  const [selectedScope, setSelectedScope] = useState<Scope | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [objective, setObjective] = useState("");
  const [category, setCategory] = useState("engineering");
  const [priority, setPriority] = useState<"low" | "normal" | "high" | "urgent">("normal");
  const [procedureFormOpen, setProcedureFormOpen] = useState(false);
  const [procedureId, setProcedureId] = useState("engineering.general-work");
  const [procedureVersion, setProcedureVersion] = useState("1.0.0");
  const [procedureTitle, setProcedureTitle] = useState("General engineering work");
  const [procedureDomain, setProcedureDomain] = useState("engineering");
  const [procedureOwnerRole, setProcedureOwnerRole] = useState("operations-manager");
  const [procedureTrigger, setProcedureTrigger] = useState("An engineering operation has been accepted for assessment.");
  const [procedurePurpose, setProcedurePurpose] = useState("Provide a repeatable, auditable method for completing engineering work safely.");
  const [procedureScope, setProcedureScope] = useState("Engineering work within this workspace's ventures.");
  const [procedureExclusions, setProcedureExclusions] = useState("");
  const [procedureRiskClasses, setProcedureRiskClasses] = useState<string[]>(["low", "moderate"]);
  const [procedureInputs, setProcedureInputs] = useState("operation.request.v1");
  const [procedurePreconditions, setProcedurePreconditions] = useState("Operation is classified and has an approved objective.");
  const [procedureStepsJson, setProcedureStepsJson] = useState(JSON.stringify(defaultProcedureSteps, null, 2));
  const [procedureCriteriaJson, setProcedureCriteriaJson] = useState(JSON.stringify(defaultProcedureCriteria, null, 2));
  const [procedureExceptions, setProcedureExceptions] = useState("Stop and escalate when scope, authorization, or acceptance criteria cannot be met.");
  const [procedureRecoveryPlan, setProcedureRecoveryPlan] = useState("Stop further actions, preserve logs and artifacts, record the failure, and return the operation for reassessment.");
  const [procedureEvaluationSuite, setProcedureEvaluationSuite] = useState("evals.engineering.general-work.v1");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => { if (message) toast(message); }, [message]);
  const [diagnostics, setDiagnostics] = useState(false);
  const [workspaceFormOpen, setWorkspaceFormOpen] = useState(false);
  const [workspaceName, setWorkspaceName] = useState("");
  const [workspaceSlug, setWorkspaceSlug] = useState("");
  const [ventureName, setVentureName] = useState("");
  const [ventureSlug, setVentureSlug] = useState("");
  const refreshGeneration = useRef(0);

  const refresh = useCallback(async (preferredScope?: ScopeRef) => {
    const generation = ++refreshGeneration.current;
    setProcedureHistory(null);
    setProcedureHistoryKey("");
    setReviewFormKey("");
    try {
      const [runtimeHealth, scopeResponse] = await Promise.all([
        invoke<Health>("runtime_health"),
        invoke<ScopeResponse>("list_scopes")
      ]);
      if (generation !== refreshGeneration.current) return;
      const requestedKey = scopeKey(preferredScope ?? selectedScope ?? scopeResponse.defaultScope);
      const nextScope = scopeResponse.scopes.find(scope => scopeKey(scope) === requestedKey)
        ?? scopeResponse.scopes.find(scope => scopeKey(scope) === scopeKey(scopeResponse.defaultScope))
        ?? scopeResponse.scopes[0]
        ?? null;

      setHealth(runtimeHealth);
      setScopes(scopeResponse.scopes);
      setSelectedScope(previous => nextScope && scopeKey(previous) === scopeKey(nextScope) ? previous : nextScope);

      if (nextScope) {
        const [taskResponse, operationResponse, procedureResponse, publicationResponse] = await Promise.all([
          invoke<{ tasks: Task[] }>("list_tasks", {
            organizationId: nextScope.organizationId,
            ventureId: nextScope.ventureId
          }),
          invoke<{ operations: Operation[] }>("list_operations", {
            organizationId: nextScope.organizationId,
            ventureId: nextScope.ventureId,
            limit: 50
          }),
          invoke<{ procedures: Procedure[] }>("list_procedures", {
            organizationId: nextScope.organizationId,
            ventureId: nextScope.ventureId,
            limit: 50
          }),
          invoke<{ requests: PublicationRequest[] }>("list_procedure_publication_requests", {
            organizationId: nextScope.organizationId,
            ventureId: nextScope.ventureId
          })
        ]);
        if (generation !== refreshGeneration.current) return;
        setTasks(taskResponse.tasks);
        setOperations(operationResponse.operations);
        setProcedures(procedureResponse.procedures);
        setPublicationRequests(publicationResponse.requests);
      } else {
        setTasks([]);
        setOperations([]);
        setProcedures([]);
        setPublicationRequests([]);
      }
      setMessage("");
    } catch (error) {
      if (generation !== refreshGeneration.current) return;
      setHealth(null);
      setMessage(String(error));
      try {
        const status = await invoke<AuthStatus>("auth_status");
        if (!status.authenticated) setAuthStatus(status);
      } catch {
        // Keep the original runtime error visible; the next explicit refresh can retry.
      }
    }
  }, [selectedScope]);

  async function submitAuthentication(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !authStatus) return;
    setBusy(true);
    try {
      let identity: Identity;
      if (authStatus.bootstrapRequired) {
        const parsed = bootstrapInputSchema.safeParse({ displayName: authDisplayName, email: authEmail, password: authPassword, confirmPassword: authPasswordConfirm });
        if (!parsed.success) {
          setMessage(parsed.error.issues[0]?.message ?? "Check your founder account details.");
          return;
        }
        identity = await invoke<Identity>("auth_bootstrap", { displayName: parsed.data.displayName, email: parsed.data.email, password: parsed.data.password });
      } else {
        const parsed = loginInputSchema.safeParse({ email: authEmail, password: authPassword });
        if (!parsed.success) {
          setMessage(parsed.error.issues[0]?.message ?? "Check your sign-in details.");
          return;
        }
        identity = await invoke<Identity>("auth_login", { email: parsed.data.email, password: parsed.data.password });
      }
      setAuthStatus({ authenticated: true, bootstrapRequired: false, identity });
      setAuthDisplayName("");
      setAuthEmail("");
      setAuthPassword("");
      setAuthPasswordConfirm("");
      setMessage("");
      await refresh();
    } catch (error) {
      setMessage(String(error));
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    if (busy) return;
    setBusy(true);
    try {
      await invoke("auth_logout");
      setAuthStatus({ authenticated: false, bootstrapRequired: false });
      setTasks([]);
      setSelectedTask(null);
      setTaskFormOpen(false);
      setOperationFormOpen(false);
      setWorkspaceFormOpen(false);
      setProcedureFormOpen(false);
      setIdentityFormOpen(false);
      setIdentityStatusTarget(null);
      setOperationCancelTarget(null);
      setProcedureApprovalTarget(null);
      setProcedureRejectTarget(null);
      setPublicationRequestTarget(null);
      setPublicationDecisionTarget(null);
      setPublicationRequestReason("");
      setPublicationDecisionReason("");
      setOperations([]);
      setProcedures([]);
      setPublicationRequests([]);
      setProcedureHistory(null);
      setProcedureHistoryKey("");
      setReviewFormKey("");
      setScopes([]);
      setSelectedScope(null);
      setIdentities([]);
      setIdentityPassword("");
      setCredentialResetIdentityId("");
      setCredentialResetPassword("");
      setCredentialResetPasswordConfirm("");
      setCredentialResetReason("");
      setAuthPassword("");
      setAuthPasswordConfirm("");
      setIdentityFormOpen(false);
      setHealth(null);
      setMessage("");
    } catch (error) {
      setMessage(String(error));
    } finally {
      setBusy(false);
    }
  }

  async function createIdentity(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !selectedScope) return;
    const parsed = identityInputSchema.safeParse({ displayName: identityName, email: identityEmail, password: identityPassword, confirmPassword: identityPasswordConfirm });
    if (!parsed.success) { setMessage(parsed.error.issues[0]?.message ?? "Check the identity details."); return; }
    setBusy(true);
    try {
      await invoke("create_identity", {
        displayName: parsed.data.displayName,
        email: parsed.data.email,
        password: parsed.data.password,
        organizationId: selectedScope.organizationId,
        ventureId: selectedScope.ventureId
      });
      setIdentityName("");
      setIdentityEmail("");
      setIdentityPassword("");
      setIdentityPasswordConfirm("");
      setIdentityFormOpen(false);
      const result = await invoke<{ identities: Identity[] }>("list_identities");
      setIdentities(result.identities);
      setMessage("Identity created and granted access to the selected venture. Share the initial credentials securely.");
    } catch (error) {
      setMessage(String(error));
    } finally {
      setBusy(false);
    }
  }

  async function changeIdentityStatus(identity: Identity) {
    if (busy || identity.actorType !== "human") return;
    const nextStatus = identity.status === "active" ? "suspended" : "active";
    const reason = nextStatus === "suspended"
      ? "Access suspended by the local founder"
      : "Access reactivated by the local founder";
    setBusy(true);
    try {
      await invoke("set_identity_status", { identityId: identity.id, status: nextStatus, reason });
      const result = await invoke<{ identities: Identity[] }>("list_identities");
      setIdentities(result.identities);
      setIdentityStatusTarget(null);
      setMessage(nextStatus === "suspended"
        ? "Identity suspended. All active sessions have been revoked."
        : "Identity reactivated. Previous sessions remain revoked; a fresh sign-in is required.");
    } catch (error) {
      setMessage(String(error));
    } finally {
      setBusy(false);
    }
  }

  async function resetIdentityCredential(event: FormEvent<HTMLFormElement>, identity: Identity) {
    event.preventDefault();
    if (busy || identity.actorType !== "human") return;
    const parsed = credentialResetInputSchema.safeParse({ password: credentialResetPassword, confirmPassword: credentialResetPasswordConfirm, reason: credentialResetReason });
    if (!parsed.success) { setMessage(parsed.error.issues[0]?.message ?? "Check the credential reset details."); return; }
    setBusy(true);
    try {
      await invoke("reset_identity_credential", {
        identityId: identity.id,
        newPassword: parsed.data.password,
        reason: parsed.data.reason
      });
      const result = await invoke<{ identities: Identity[] }>("list_identities");
      setIdentities(result.identities);
      setCredentialResetIdentityId("");
      setCredentialResetPassword("");
      setCredentialResetPasswordConfirm("");
      setCredentialResetReason("");
      setMessage("Credential reset. All active sessions were revoked; the user must sign in with the new password.");
    } catch (error) {
      setMessage(String(error));
    } finally {
      setBusy(false);
    }
  }

  async function retryAuthenticationStatus() {
    if (busy) return;
    setBusy(true);
    try {
      const status = await invoke<AuthStatus>("auth_status");
      setAuthStatus(status);
      if (status.authenticated) await refresh();
    } catch (error) {
      setMessage(String(error));
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    let active = true;
    void invoke<AuthStatus>("auth_status").then(status => {
      if (!active) return;
      setAuthStatus(status);
      if (status.authenticated) void refresh();
    }).catch(error => {
      if (active) setMessage(String(error));
    });
    return () => { active = false; };
  }, [refresh]);

  useEffect(() => {
    if (!authStatus?.authenticated || authStatus.identity?.id !== "founder:local") {
      setIdentities([]);
      return;
    }
    let active = true;
    void invoke<{ identities: Identity[] }>("list_identities")
      .then(result => { if (active) setIdentities(result.identities); })
      .catch(error => { if (active) setMessage(String(error)); });
    return () => { active = false; };
  }, [authStatus]);
  useEffect(() => { setProcedureHistory(null); setProcedureHistoryKey(""); }, [selectedScope?.organizationId, selectedScope?.ventureId]);

  async function createTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!title.trim() || busy || !selectedScope) return;
    const parsed = taskInputSchema.safeParse({ title, description });
    if (!parsed.success) {
      setMessage(parsed.error.issues[0]?.message ?? "Check the task details and try again.");
      return;
    }
    setBusy(true);
    try {
      await invoke("create_task", {
        title: parsed.data.title,
        description: parsed.data.description.trim(),
        idempotencyKey: crypto.randomUUID(),
        organizationId: selectedScope.organizationId,
        ventureId: selectedScope.ventureId
      });
      setTitle("");
      setDescription("");
      setTaskFormOpen(false);
      await refresh(selectedScope);
    } catch (error) {
      setMessage(String(error));
    } finally {
      setBusy(false);
    }
  }

  async function createOperation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !selectedScope) return;
    const parsed = operationInputSchema.safeParse({ objective, category, priority });
    if (!parsed.success) { setMessage(parsed.error.issues[0]?.message ?? "Check the operation details."); return; }
    setBusy(true);
    try {
      await invoke("create_operation", {
        objective: parsed.data.objective,
        category: parsed.data.category,
        priority: parsed.data.priority,
        organizationId: selectedScope.organizationId,
        ventureId: selectedScope.ventureId,
        idempotencyKey: crypto.randomUUID()
      });
      setObjective("");
      setOperationFormOpen(false);
      await refresh(selectedScope);
    } catch (error) {
      setMessage(String(error));
    } finally {
      setBusy(false);
    }
  }

  async function cancelOperation(operation: Operation) {
    if (busy) return;
    setBusy(true);
    try {
      await invoke("transition_operation", {
        operationId: operation.id,
        expectedVersion: operation.version,
        from: operation.status,
        to: "cancelled",
        reason: "Cancelled by the founder"
      });
      await refresh(selectedScope ?? undefined);
      setOperationCancelTarget(null);
    } catch (error) {
      setMessage(String(error));
    } finally {
      setBusy(false);
    }
  }

  async function createProcedure(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !selectedScope) return;
    const parsed = procedureDraftInputSchema.safeParse({
      id: procedureId, version: procedureVersion, title: procedureTitle, domain: procedureDomain,
      ownerRole: procedureOwnerRole, trigger: procedureTrigger, purpose: procedurePurpose, scope: procedureScope,
      applicableRiskClasses: procedureRiskClasses, recoveryPlan: procedureRecoveryPlan, evaluationSuiteRef: procedureEvaluationSuite
    });
    if (!parsed.success) { setMessage(parsed.error.issues[0]?.message ?? "Check the procedure details."); return; }
    let parsedSteps: ReturnType<typeof procedureStepsSchema.safeParse>;
    let parsedCriteria: ReturnType<typeof procedureCriteriaSchema.safeParse>;
    try {
      parsedSteps = procedureStepsSchema.safeParse(JSON.parse(procedureStepsJson));
      parsedCriteria = procedureCriteriaSchema.safeParse(JSON.parse(procedureCriteriaJson));
    } catch {
      setMessage("Procedure steps and acceptance criteria must contain valid JSON.");
      return;
    }
    if (!parsedSteps.success) {
      setMessage(parsedSteps.error.issues[0]?.message ?? "Check the procedure steps.");
      return;
    }
    if (!parsedCriteria.success) {
      setMessage(parsedCriteria.error.issues[0]?.message ?? "Check the acceptance criteria.");
      return;
    }
    setBusy(true);
    try {
      const splitLines = (value: string) => value.split("\n").map(line => line.trim()).filter(Boolean);
      const definition = {
        ...parsed.data,
        exclusions: splitLines(procedureExclusions),
        requiredInputContracts: splitLines(procedureInputs),
        preconditions: splitLines(procedurePreconditions),
        steps: parsedSteps.data,
        acceptanceCriteria: parsedCriteria.data,
        exceptionRules: splitLines(procedureExceptions)
      };
      await invoke("create_procedure", {
        organizationId: selectedScope.organizationId,
        ventureId: selectedScope.ventureId,
        definition
      });
      setProcedureFormOpen(false);
      await refresh(selectedScope);
    } catch (error) {
      setMessage(String(error));
    } finally {
      setBusy(false);
    }
  }


  async function viewProcedureHistory(procedure: Procedure) {
    if (busy || !selectedScope) return;
    setBusy(true);
    try {
      const history = await invoke<ProcedureHistory>("list_procedure_history", {
        organizationId: selectedScope.organizationId,
        ventureId: selectedScope.ventureId,
        procedureId: procedure.definition.id,
        version: procedure.definition.version
      });
      setProcedureHistory(history);
      setProcedureHistoryKey(`${procedure.definition.id}:${procedure.definition.version}`);
    } catch (error) {
      setMessage(String(error));
    } finally {
      setBusy(false);
    }
  }

  async function submitProcedureReview(event: FormEvent<HTMLFormElement>, procedure: Procedure) {
    event.preventDefault();
    if (busy || !selectedScope || procedure.definition.createdBy === authStatus?.identity?.id || !reviewReportRef.trim()) return;
    const requiresSecurityReview = procedure.definition.applicableRiskClasses.some(risk => risk === "high" || risk === "critical");
    setBusy(true);
    try {
      await invoke("review_procedure", {
        organizationId: selectedScope.organizationId,
        ventureId: selectedScope.ventureId,
        procedureId: procedure.definition.id,
        version: procedure.definition.version,
        decision: reviewDecision,
        checklistPassed: reviewChecklistPassed,
        securityReviewPassed: reviewSecurityReviewPassed,
        reportRef: reviewReportRef.trim(),
        findings: reviewFindings.split("\n").map(line => line.trim()).filter(Boolean)
      });
      if (reviewDecision === "approved" && reviewChecklistPassed && (!requiresSecurityReview || reviewSecurityReviewPassed)) {
        await invoke("transition_procedure", {
          organizationId: selectedScope.organizationId,
          ventureId: selectedScope.ventureId,
          procedureId: procedure.definition.id,
          version: procedure.definition.version,
          target: "reviewed",
          reason: "Independent review completed with all required checks passed"
        });
      } else if (reviewDecision === "rejected") {
        await invoke("transition_procedure", {
          organizationId: selectedScope.organizationId,
          ventureId: selectedScope.ventureId,
          procedureId: procedure.definition.id,
          version: procedure.definition.version,
          target: "rejected",
          reason: "Rejected during independent SOP review"
        });
      }
      setReviewFormKey("");
      setReviewDecision("approved");
      setReviewReportRef("");
      setReviewFindings("");
      setReviewChecklistPassed(false);
      setReviewSecurityReviewPassed(false);
      await refresh(selectedScope);
    } catch (error) {
      setMessage(String(error));
    } finally {
      setBusy(false);
    }
  }

  async function approveProcedure(procedure: Procedure) {
    if (busy || !selectedScope || procedure.definition.createdBy === authStatus?.identity?.id) return;
    setBusy(true);
    try {
      await invoke("transition_procedure", {
        organizationId: selectedScope.organizationId,
        ventureId: selectedScope.ventureId,
        procedureId: procedure.definition.id,
        version: procedure.definition.version,
        target: "approved",
        reason: "Independent approver accepted the reviewed procedure"
      });
      await refresh(selectedScope);
      setProcedureApprovalTarget(null);
    } catch (error) {
      setMessage(String(error));
    } finally {
      setBusy(false);
    }
  }

  async function requestProcedurePublication(procedure: Procedure, reason: string) {
    if (busy || !selectedScope || procedure.definition.createdBy !== authStatus?.identity?.id) return;
    const parsed = publicationRequestSchema.safeParse({ reason });
    if (!parsed.success) { setMessage(parsed.error.issues[0]?.message ?? "Provide a publication reason."); return; }
    setBusy(true);
    try {
      await invoke("request_procedure_publication", {
        organizationId: selectedScope.organizationId,
        ventureId: selectedScope.ventureId,
        procedureId: procedure.definition.id,
        version: procedure.definition.version,
        reason: parsed.data.reason
      });
      await refresh(selectedScope);
      setPublicationRequestTarget(null);
      setPublicationRequestReason("");
      setMessage("Publication request submitted. A different human must inspect and approve the exact procedure payload.");
    } catch (error) {
      setMessage(String(error));
    } finally {
      setBusy(false);
    }
  }

  async function decideProcedurePublication(request: PublicationRequest, decision: "approved" | "rejected", reason: string) {
    if (busy || !selectedScope) return;
    const parsed = publicationDecisionSchema.safeParse({ reason });
    if (!parsed.success) { setMessage(parsed.error.issues[0]?.message ?? "Provide a decision reason."); return; }
    setBusy(true);
    try {
      await invoke("decide_procedure_publication", {
        organizationId: selectedScope.organizationId,
        ventureId: selectedScope.ventureId,
        requestId: request.id,
        decision,
        reason: parsed.data.reason
      });
      await refresh(selectedScope);
      setPublicationDecisionTarget(null);
      setPublicationDecisionReason("");
      setMessage(decision === "approved" ? "The exact requested procedure version has been approved and published." : "Publication request rejected. The author may submit a new request after addressing the findings.");
    } catch (error) {
      setMessage(String(error));
    } finally {
      setBusy(false);
    }
  }

  async function rejectProcedure(procedure: Procedure) {
    if (busy || !selectedScope) return;
    setBusy(true);
    try {
      await invoke("transition_procedure", {
        organizationId: selectedScope.organizationId,
        ventureId: selectedScope.ventureId,
        procedureId: procedure.definition.id,
        version: procedure.definition.version,
        target: "rejected",
        reason: "Rejected by the founder"
      });
      await refresh(selectedScope);
      setProcedureRejectTarget(null);
    } catch (error) {
      setMessage(String(error));
    } finally {
      setBusy(false);
    }
  }

  async function createWorkspace(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const parsed = workspaceInputSchema.safeParse({ workspaceName, workspaceSlug, ventureName, ventureSlug });
    if (!parsed.success) { setMessage(parsed.error.issues[0]?.message ?? "Check the workspace details."); return; }
    setBusy(true);
    try {
      const result = await invoke<WorkspaceResponse>("create_workspace", parsed.data);
      setWorkspaceName("");
      setWorkspaceSlug("");
      setVentureName("");
      setVentureSlug("");
      setWorkspaceFormOpen(false);
      await refresh({ organizationId: result.organization.id, ventureId: result.venture.id });
    } catch (error) {
      setMessage(String(error));
    } finally {
      setBusy(false);
    }
  }

  async function restart() {
    setBusy(true);
    try {
      await invoke("restart_runtime");
      await refresh();
    } catch (error) {
      setMessage(String(error));
    } finally {
      setBusy(false);
    }
  }

  async function crash() {
    setBusy(true);
    try {
      await invoke("simulate_runtime_crash");
      setHealth(null);
      setMessage("Runtime process stopped intentionally. Restart it to verify recovery.");
    } catch (error) {
      setMessage(String(error));
    } finally {
      setBusy(false);
    }
  }

  if (!authStatus) {
    return <main className="auth-shell"><section className="auth-card"><div className="auth-brand">SIDON <span>PRIVATE INSTANCE</span></div><span className="section-kicker">LOCAL RUNTIME</span><h1>Starting your workspace</h1><p>Checking the local identity and session state.</p>{message && <div className="notice" role="status">{message}</div>}<Button variant="ghost" className="quiet-button" onClick={() => void retryAuthenticationStatus()} disabled={busy}>Retry connection</Button></section></main>;
  }

  if (!authStatus.authenticated) {
    return (
      <main className="auth-shell">
        <section className="auth-card">
          <div className="auth-brand">SIDON <span>PRIVATE INSTANCE</span></div>
          <span className="section-kicker">{authStatus.bootstrapRequired ? "FIRST-RUN SETUP" : "SECURE LOCAL SIGN-IN"}</span>
          <h1>{authStatus.bootstrapRequired ? "Create your founder account" : "Welcome back"}</h1>
          <p>{authStatus.bootstrapRequired ? "Set up the owner identity for this private SIDON installation. This account controls workspaces and provisions additional governance identities." : "Sign in with an authenticated SIDON identity to access its assigned ventures and operating records."}</p>
          <form className="auth-form" onSubmit={submitAuthentication}>
            {authStatus.bootstrapRequired && <Label>Display name<Input value={authDisplayName} onChange={event => setAuthDisplayName(event.target.value)} minLength={2} maxLength={120} autoComplete="name" required /></Label>}
            <Label>Email<Input type="email" value={authEmail} onChange={event => setAuthEmail(event.target.value)} maxLength={254} autoComplete="username" required /></Label>
            <Label>Password<Input type="password" value={authPassword} onChange={event => setAuthPassword(event.target.value)} minLength={12} maxLength={128} autoComplete={authStatus.bootstrapRequired ? "new-password" : "current-password"} required /></Label>
            {authStatus.bootstrapRequired && <Label>Confirm password<Input type="password" value={authPasswordConfirm} onChange={event => setAuthPasswordConfirm(event.target.value)} minLength={12} maxLength={128} autoComplete="new-password" required /></Label>}
            <Button className="primary-button auth-submit" type="submit" disabled={busy || !authEmail.trim() || authPassword.length < 12 || (authStatus.bootstrapRequired && (!authDisplayName.trim() || !authPasswordConfirm))}>{busy ? "Please wait…" : authStatus.bootstrapRequired ? "Create founder account" : "Sign in"}</Button>
          </form>
          <div className="auth-security-note"><span className="owner-dot" /> Passwords are hashed locally. Session tokens remain in native-host memory and expire after 12 hours.</div>
          {activePath === "/identity" && authStatus.identity?.id !== "founder:local" && (
            <section className="panel"><span className="section-kicker">GOVERNANCE ACCESS</span><h2>Founder access required</h2><p className="procedure-intro">Identity provisioning is restricted to the local founder identity. Your current session does not have access to this control.</p></section>
          )}

          {message && <div className="notice" role="status">{message}</div>}
        </section>
      </main>
    );
  }

  return (
    <main className="sidon-shell">
      <AppSidebar identityName={authStatus.identity?.displayName ?? "Authenticated identity"} />

      <section className="workspace">
        <header className="topbar">
          <div className="sidon-breadcrumb"><span>Workspace</span><span>/</span><strong>{getRouteTitle(activePath)}</strong></div>
          <div className="topbar-right">
            <div className="connection"><i className={health ? "online" : "offline"} />{health ? "Runtime connected" : "Runtime unavailable"}</div>
            <Label className="scope-control" htmlFor="active-venture">
              <span>ACTIVE VENTURE</span>
              <Select
                value={scopeKey(selectedScope)}
                disabled={!scopes.length || busy}
                onValueChange={value => {
                  const next = scopes.find(scope => scopeKey(scope) === value);
                  if (next) setSelectedScope(next);
                }}
              >
                <SelectTrigger id="active-venture"><SelectValue placeholder="Select a venture" /></SelectTrigger>
                <SelectContent>{scopes.map(scope => <SelectItem key={scopeKey(scope)} value={scopeKey(scope)}>{scope.ventureName} · {scope.organizationName}</SelectItem>)}</SelectContent>
              </Select>
            </Label>
            <div className="owner-chip"><span className="owner-dot" /> {authStatus.identity?.displayName ?? "Authenticated identity"}</div><Button className="quiet-button sign-out-button" onClick={() => void logout()} disabled={busy}>Sign out</Button>
          </div>
        </header>

        <div className="content sidon-content">
          <PageTransition routeKey={activePath}>
          <div className="sidon-page-heading">
            <div><span className="sidon-page-eyebrow">PRIVATE INSTANCE / WORKSPACE</span><h1>{getRouteTitle(activePath)}</h1></div>
            <span className="sidon-page-context">LOCAL-FIRST · FOUNDER CONTROLLED</span>
          </div>
          {activePath === "/dashboard" && <div className="eyebrow"><span className="eyebrow-line" /> YOUR OPERATING SYSTEM</div>}
          {activePath === "/dashboard" && (
            <section className="hero">
              <div><h1>Build deliberately.<br /><em>Operate intelligently.</em></h1><p>Your private command workspace for building, operating and improving independent software ventures.</p></div>

            </section>
          )}

          {activePath === "/ventures" && (
          <>
          <div className="section-heading">
            <div><span className="section-kicker">PHASE 0 / FOUNDATION</span><h2>Workspace overview</h2></div>
            <div className="section-actions">
              <Button className="quiet-button" onClick={() => setWorkspaceFormOpen(value => !value)} disabled={busy}><Icon name="plus" /> {workspaceFormOpen ? "Close form" : "New workspace"}</Button>
              <Button className="quiet-button" onClick={() => void refresh()} disabled={busy}><Icon name="refresh" /> Refresh</Button>
            </div>
          </div>

<Sheet open={workspaceFormOpen} onOpenChange={setWorkspaceFormOpen}>
              <SheetContent>
                <SheetHeader>
                  <span className="section-kicker">PORTFOLIO</span>
                  <SheetTitle>Create a workspace</SheetTitle>
                  <SheetDescription>Set up the workspace and its first venture. Each venture remains isolated by scope and membership checks.</SheetDescription>
                </SheetHeader>
                <SheetBody>
                  <form className="sidon-drawer-form" onSubmit={createWorkspace}>
              <div className="workspace-form-heading">
                <div><span className="section-kicker">PORTFOLIO</span><h3>Create a workspace and its first venture</h3></div>
                <p>Each venture gets its own task scope and membership checks.</p>
              </div>
              <div className="workspace-form-grid">
                <Label>Workspace name<Input value={workspaceName} onChange={event => setWorkspaceName(event.target.value)} placeholder="e.g. Studio North" maxLength={120} required /></Label>
                <Label>Workspace slug<Input value={workspaceSlug} onChange={event => setWorkspaceSlug(event.target.value)} placeholder="studio-north" pattern="[a-z0-9]+(?:-[a-z0-9]+)*" maxLength={64} required /></Label>
                <Label>First venture name<Input value={ventureName} onChange={event => setVentureName(event.target.value)} placeholder="e.g. Product One" maxLength={120} required /></Label>
                <Label>First venture slug<Input value={ventureSlug} onChange={event => setVentureSlug(event.target.value)} placeholder="product-one" pattern="[a-z0-9]+(?:-[a-z0-9]+)*" maxLength={64} required /></Label>
              </div>
              <div className="form-footer">
                <span>Workspace and first venture are created together.</span>
                <Button className="primary-button" type="submit" disabled={busy || !health}><Icon name="plus" /> Create workspace</Button>
              </div>
            </form>
                </SheetBody>
              </SheetContent>
            </Sheet>
          </>
          )}

          {["/dashboard", "/ventures"].includes(activePath) && <div className="stat-grid">
            <article className="stat-card"><div className="stat-icon violet"><Icon name="layers" /></div><div className="stat-label">Persisted tasks</div><strong>{tasks.length.toString().padStart(2, "0")}</strong><span>Stored locally in SQLite</span></article>
            <article className="stat-card"><div className="stat-icon blue"><Icon name="activity" /></div><div className="stat-label">Runtime</div><strong className="stat-word">{health ? "Ready" : "Offline"}</strong><span>{health ? "Protocol v" + health.protocolVersion : "Waiting for connection"}</span></article>
            <article className="stat-card"><div className="stat-icon amber"><Icon name="shield" /></div><div className="stat-label">Accessible ventures</div><strong>{scopes.length.toString().padStart(2, "0")}</strong><span>Membership-checked scopes</span></article>
          </div>}

          {["/dashboard", "/work"].includes(activePath) && <div className={activePath === "/work" ? "main-grid sidon-work-grid" : "main-grid"}>
            <section className="panel task-panel">
              <div className="panel-heading"><div><span className="section-kicker">WORK QUEUE</span><h2>Tasks</h2></div><div className="section-actions"><span className="count-pill">{tasks.length}</span><Button type="button" onClick={() => setTaskFormOpen(true)} disabled={busy || !health || !selectedScope}><Icon name="plus" /> New task</Button></div></div>
              <div className="active-scope-note">
                <span>ACTIVE SCOPE</span><strong>{selectedScope ? selectedScope.ventureName : "No accessible venture"}</strong>
                <small>{selectedScope ? selectedScope.organizationName : "Create or restore an accessible workspace."}</small>
              </div>
              <Sheet open={taskFormOpen} onOpenChange={setTaskFormOpen}>
                <SheetContent side="right">
                  <SheetHeader>
                    <span className="section-kicker">NEW WORK ITEM</span>
                    <SheetTitle>Create a task</SheetTitle>
                    <SheetDescription>Define the outcome and context. SIDON will persist this task in the selected venture.</SheetDescription>
                  </SheetHeader>
                  <SheetBody>
                    <form id="task-create-form" className="sidon-drawer-form" onSubmit={createTask}>
                      <Label htmlFor="task-title">Task title</Label>
                      <Input id="task-title" value={title} onChange={event => setTitle(event.target.value)} placeholder="What needs to be accomplished?" maxLength={120} required autoFocus />
                      <Label htmlFor="task-description">Context and expected outcome</Label>
                      <Textarea id="task-description" value={description} onChange={event => setDescription(event.target.value)} placeholder="Add relevant context, constraints or acceptance criteria…" rows={7} maxLength={2000} />
                      <div className="sidon-form-context"><span>ACTIVE VENTURE</span><strong>{selectedScope?.ventureName ?? "No venture selected"}</strong><small>{selectedScope?.organizationName ?? "Select an accessible venture before creating work."}</small></div>
                    </form>
                  </SheetBody>
                  <SheetFooter>
                    <Button variant="outline" type="button" onClick={() => setTaskFormOpen(false)}>Cancel</Button>
                    <Button type="submit" form="task-create-form" disabled={!title.trim() || busy || !health || !selectedScope}>{busy ? "Creating…" : "Create task"}</Button>
                  </SheetFooter>
                </SheetContent>
              </Sheet>
              <div className="task-list">
                {tasks.length === 0 ? (
                  <div className="empty-state"><div className="empty-icon"><Icon name="spark" /></div><strong>Your queue starts here</strong><p>Create a task to verify local persistence and runtime communication.</p></div>
                ) : tasks.map(task => (
                  <Button variant="ghost" className="task-row task-row-button h-auto w-full rounded-none px-0 py-3 text-left font-normal text-foreground hover:bg-transparent" type="button" key={task.id} onClick={() => setSelectedTask(task)}>
                    <div className="task-status" /><div className="task-copy"><strong>{task.title}</strong>{task.description && <p>{task.description}</p>}<span>{new Date(task.createdAt).toLocaleString()}</span></div><span className="task-badge">QUEUED</span>
                  </Button>
                ))}
              </div>
              <Sheet open={Boolean(selectedTask)} onOpenChange={(open) => { if (!open) setSelectedTask(null); }}>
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
              <section className="panel principles-panel"><span className="section-kicker">BUILT ON PRINCIPLE</span><h3>Capability with boundaries.</h3><p>SIDON coordinates agents and software systems, never manages people. Autonomy stays inside explicit permissions.</p><div className="principle-rule" /><div className="principle-foot"><Icon name="shield" /> Human authority remains central.</div></section>
              <section className="panel runtime-panel">
                <div className="panel-heading"><div><span className="section-kicker">LOCAL ENGINE</span><h3>Runtime controls</h3></div><span className={health ? "status-dot good" : "status-dot bad"} /></div>
                <p>Restart the isolated runtime to confirm your tasks survive a process restart.</p>
                <Button variant="outline" className="secondary-button" onClick={() => void restart()} disabled={busy}><Icon name="refresh" /> Restart runtime <Icon name="arrow" /></Button>
                <Button variant="link" className="text-button" onClick={() => setDiagnostics(value => !value)}>{diagnostics ? "Hide" : "Show"} diagnostics</Button>
                {diagnostics && <Button variant="destructive" className="danger-button" onClick={() => void crash()} disabled={busy}>Simulate runtime crash</Button>}
              </section>
            </aside>
          </div>}

          {activePath === "/operations" && <section className="panel operations-panel">
            <div className="panel-heading">
              <div><span className="section-kicker">OPERATING FRAMEWORK</span><h2>Operations</h2></div>
              <div className="section-actions"><span className="count-pill">{operations.length}</span><Button className="primary-button" type="button" onClick={() => setOperationFormOpen(true)} disabled={busy || !health || !selectedScope}>New operation</Button></div>
            </div>
            <p className="operations-intro">Every request enters the governed operation lifecycle. Classification requires a published SOP. This local founder session cannot self-review or self-approve its drafts, so independent review and trusted publication must be established before operations can advance.</p>
            <Sheet open={operationFormOpen} onOpenChange={setOperationFormOpen}>
              <SheetContent>
                <SheetHeader><span className="section-kicker">OPERATING FRAMEWORK</span><SheetTitle>Register an operation</SheetTitle><SheetDescription>Describe the outcome to be achieved. The runtime applies the governed operation lifecycle and scope checks.</SheetDescription></SheetHeader>
                <SheetBody>            <form className="sidon-drawer-form" onSubmit={createOperation}>
              <Label htmlFor="operation-objective">Register an operation</Label>
              <Textarea id="operation-objective" value={objective} onChange={event => setObjective(event.target.value)} placeholder="Describe the outcome that needs to be achieved..." rows={3} maxLength={4000} required />
              <div className="operation-form-row">
                <Label>Category<Input value={category} onChange={event => setCategory(event.target.value)} placeholder="engineering" maxLength={120} required /></Label>
                <Label>Priority<Select value={priority} onValueChange={value => setPriority(value as typeof priority)}><SelectTrigger><SelectValue placeholder="Choose priority" /></SelectTrigger><SelectContent><SelectItem value="low">Low</SelectItem><SelectItem value="normal">Normal</SelectItem><SelectItem value="high">High</SelectItem><SelectItem value="urgent">Urgent</SelectItem></SelectContent></Select></Label>
                <Button className="primary-button" type="submit" disabled={busy || !health || !selectedScope || !objective.trim()}><Icon name="plus" /> Register operation</Button>
              </div>
            </form></SheetBody>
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
                  <div className="operation-actions"><span className={`operation-status status-${operation.status}`}>{operation.status.replaceAll("_", " ")}</span>{operation.status === "received" && <Button variant="destructive" className="operation-cancel" onClick={() => setOperationCancelTarget(operation)} disabled={busy}>Cancel</Button>}</div>
                </article>
              ))}
            </div>
            <AlertDialog open={Boolean(operationCancelTarget)} onOpenChange={open => { if (!open) setOperationCancelTarget(null); }}>
              <AlertDialogContent>
                <AlertDialogHeader><AlertDialogTitle>Cancel this operation?</AlertDialogTitle><AlertDialogDescription>{operationCancelTarget?.objective} will be transitioned to cancelled. This is recorded in the operation history.</AlertDialogDescription></AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel className="quiet-button">Keep operation</AlertDialogCancel>
                  <Button variant="destructive" onClick={() => { if (operationCancelTarget) void cancelOperation(operationCancelTarget); }} disabled={busy}>Cancel operation</Button>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </section>}

          {["/procedures", "/approvals"].includes(activePath) && <section className="panel procedures-panel">
            <div className="panel-heading">
              <div><span className="section-kicker">PROCEDURE REGISTRY</span><h2>{activePath === "/approvals" ? "Approval queue" : "Standard operating procedures"}</h2></div>
              <div className="section-actions"><span className="count-pill">{procedures.length}</span><Button className="quiet-button" onClick={() => setProcedureFormOpen(value => !value)} disabled={busy}><Icon name="plus" /> {procedureFormOpen ? "Close draft form" : "New SOP draft"}</Button></div>
            </div>
            <p className="procedure-intro">Procedures are versioned and immutable. Each review and approval is bound to a distinct authenticated identity; the runtime rejects self-review and self-approval. Publication remains blocked until a trusted exact-payload human approval path is connected.</p>
<Sheet open={procedureFormOpen} onOpenChange={setProcedureFormOpen}>
              <SheetContent>
                <SheetHeader>
                  <span className="section-kicker">PROCEDURE REGISTRY</span>
                  <SheetTitle>Create an SOP draft</SheetTitle>
                  <SheetDescription>Define a versioned procedure. Drafts require independent review and publication approval before operations can use them.</SheetDescription>
                </SheetHeader>
                <SheetBody>
                  <form className="procedure-form" onSubmit={createProcedure}>
                <div className="procedure-form-grid">
                  <Label>Procedure ID<Input value={procedureId} onChange={event => setProcedureId(event.target.value)} maxLength={128} required /></Label>
                  <Label>Version<Input value={procedureVersion} onChange={event => setProcedureVersion(event.target.value)} maxLength={64} required /></Label>
                  <Label>Title<Input value={procedureTitle} onChange={event => setProcedureTitle(event.target.value)} maxLength={200} required /></Label>
                  <Label>Domain<Input value={procedureDomain} onChange={event => setProcedureDomain(event.target.value)} maxLength={120} required /></Label>
                  <Label>Owner role<Input value={procedureOwnerRole} onChange={event => setProcedureOwnerRole(event.target.value)} maxLength={128} required /></Label>
                  <Label>Trigger<Input value={procedureTrigger} onChange={event => setProcedureTrigger(event.target.value)} maxLength={1000} required /></Label>
                </div>
                <Label>Purpose<Textarea value={procedurePurpose} onChange={event => setProcedurePurpose(event.target.value)} rows={2} maxLength={2000} required /></Label>
                <Label>Scope<Textarea value={procedureScope} onChange={event => setProcedureScope(event.target.value)} rows={2} maxLength={2000} required /></Label>
                <div className="procedure-form-grid">
                  <Label>Exclusions (one per line)<Textarea value={procedureExclusions} onChange={event => setProcedureExclusions(event.target.value)} rows={3} /></Label>
                  <Label>Required input contracts (one per line)<Textarea value={procedureInputs} onChange={event => setProcedureInputs(event.target.value)} rows={3} /></Label>
                  <Label>Preconditions (one per line)<Textarea value={procedurePreconditions} onChange={event => setProcedurePreconditions(event.target.value)} rows={3} /></Label>
                  <Label>Exception rules (one per line)<Textarea value={procedureExceptions} onChange={event => setProcedureExceptions(event.target.value)} rows={3} /></Label>
                </div>
                <div className="procedure-risk-row"><span>Applicable risk classes</span>{(["low", "moderate", "high", "critical"] as const).map(risk => <Label key={risk}><Checkbox checked={procedureRiskClasses.includes(risk)} onCheckedChange={checked => setProcedureRiskClasses(current => checked === true ? [...current, risk] : current.filter(item => item !== risk))} /> {risk}</Label>)}</div>
                <div className="procedure-json-grid">
                  <Label>Procedure steps (JSON)<Textarea className="json-editor" value={procedureStepsJson} onChange={event => setProcedureStepsJson(event.target.value)} rows={13} spellCheck={false} required /></Label>
                  <Label>Acceptance criteria (JSON)<Textarea className="json-editor" value={procedureCriteriaJson} onChange={event => setProcedureCriteriaJson(event.target.value)} rows={13} spellCheck={false} required /></Label>
                </div>
                <div className="procedure-form-grid">
                  <Label>Recovery plan<Textarea value={procedureRecoveryPlan} onChange={event => setProcedureRecoveryPlan(event.target.value)} rows={3} maxLength={4000} required /></Label>
                  <Label>Evaluation suite reference<Input value={procedureEvaluationSuite} onChange={event => setProcedureEvaluationSuite(event.target.value)} maxLength={256} required /></Label>
                </div>
                <div className="form-footer"><span>Starter template only: replace and verify every step and criterion. Saved as an immutable draft; the server calculates its SHA-256 digest.</span><Button className="primary-button" type="submit" disabled={busy || !health || !selectedScope || procedureRiskClasses.length === 0}><Icon name="plus" /> Save SOP draft</Button></div>
              </form>
                </SheetBody>
              </SheetContent>
            </Sheet>
            <div className="procedure-list">
              {procedures.length === 0 ? <div className="empty-state compact-empty"><strong>No procedures registered</strong><p>Create a draft SOP. It cannot be used by operations until independent review and publication are complete.</p></div> : procedures.map(procedure => (
                <article className="procedure-row" key={procedure.definition.id + ":" + procedure.definition.version}>
                  <div className="procedure-copy"><strong>{procedure.definition.title}</strong><span>{procedure.definition.id} · v{procedure.definition.version} · {procedure.definition.domain}</span><small>Author: {procedure.definition.createdBy} · SHA-256 {procedure.definition.contentDigest.slice(0, 12)}…</small></div>
                  <div className="procedure-actions">
                    <span className={`procedure-status procedure-${procedure.currentLifecycle}`}>{procedure.currentLifecycle}</span>
                    {procedure.currentLifecycle === "draft" && (procedure.definition.createdBy === authStatus.identity?.id
                      ? <small>Independent reviewer required</small>
                      : <Button variant="outline" className="operation-review" onClick={() => setReviewFormKey(`${procedure.definition.id}:${procedure.definition.version}`)} disabled={busy}>Review</Button>)}
                    {procedure.currentLifecycle === "reviewed" && <small>Separate approver required</small>}
                    {procedure.currentLifecycle === "reviewed" && procedure.definition.createdBy !== authStatus.identity?.id && <Button className="operation-review" onClick={() => setProcedureApprovalTarget(procedure)} disabled={busy}>Approve</Button>}
                    {procedure.currentLifecycle === "approved" && procedure.definition.createdBy === authStatus.identity?.id && (
                      publicationRequests.some(request => request.procedureId === procedure.definition.id && request.version === procedure.definition.version)
                        ? <small>Publication approval pending</small>
                        : <Button className="operation-review" onClick={() => { setPublicationRequestReason(""); setPublicationRequestTarget(procedure); }} disabled={busy}>Request publication</Button>
                    )}
                    {procedure.currentLifecycle === "approved" && procedure.definition.createdBy !== authStatus.identity?.id && <small>Awaiting author publication request</small>}
                    <Button variant="ghost" className="operation-history" onClick={() => void viewProcedureHistory(procedure)} disabled={busy}>History</Button>
                    {["proposed", "draft", "reviewed"].includes(procedure.currentLifecycle) && <Button className="operation-cancel" onClick={() => setProcedureRejectTarget(procedure)} disabled={busy}>Reject</Button>}
                  </div>
<Sheet open={reviewFormKey === `${procedure.definition.id}:${procedure.definition.version}`} onOpenChange={(open) => { if (!open) setReviewFormKey(""); }}>
                    <SheetContent>
                      <SheetHeader><span className="section-kicker">INDEPENDENT REVIEW</span><SheetTitle>Review procedure</SheetTitle><SheetDescription>Record evidence and an independent review decision for this immutable SOP version.</SheetDescription></SheetHeader>
                      <SheetBody><form className="sidon-drawer-form" onSubmit={event => void submitProcedureReview(event, procedure)}>
                      <div className="procedure-form-grid">
                        <Label>Review decision<Select value={reviewDecision} onValueChange={value => setReviewDecision(value as "approved" | "changes_requested" | "rejected")}><SelectTrigger><SelectValue placeholder="Choose a decision" /></SelectTrigger><SelectContent><SelectItem value="approved">Approve review</SelectItem><SelectItem value="changes_requested">Request changes</SelectItem><SelectItem value="rejected">Reject procedure</SelectItem></SelectContent></Select></Label>
                        <Label>Evidence report reference<Input value={reviewReportRef} onChange={event => setReviewReportRef(event.target.value)} placeholder="Reference to actual review evidence" maxLength={512} required /></Label>
                      </div>
                      <div className="procedure-review-checks">
                        <Label><Checkbox checked={reviewChecklistPassed} onCheckedChange={checked => setReviewChecklistPassed(checked === true)} /> Required checklist passed</Label>
                        <Label><Checkbox checked={reviewSecurityReviewPassed} onCheckedChange={checked => setReviewSecurityReviewPassed(checked === true)} /> Security review passed (when required)</Label>
                      </div>
                      <Label>Findings (one per line)<Textarea value={reviewFindings} onChange={event => setReviewFindings(event.target.value)} rows={3} maxLength={10000} /></Label>
                      <div className="form-footer"><span>Reviewer identity and timestamp are supplied by the authenticated runtime session.</span><div><Button type="button" className="operation-history" onClick={() => setReviewFormKey("")}>Cancel</Button> <Button className="primary-button" type="submit" disabled={busy || !reviewReportRef.trim() || (reviewDecision === "approved" && (!reviewChecklistPassed || (procedure.definition.applicableRiskClasses.some(risk => risk === "high" || risk === "critical") && !reviewSecurityReviewPassed)))}>Record review</Button></div></div>
                    </form></SheetBody>
                    </SheetContent>
                  </Sheet>
                </article>
              ))}
            </div>
            <AlertDialog open={Boolean(procedureApprovalTarget)} onOpenChange={open => { if (!open) setProcedureApprovalTarget(null); }}>
              <AlertDialogContent>
                <AlertDialogHeader><AlertDialogTitle>Approve this reviewed SOP?</AlertDialogTitle><AlertDialogDescription>Confirm that the independent review is complete for {procedureApprovalTarget?.definition.title} v{procedureApprovalTarget?.definition.version}. The runtime will record this approval under your authenticated identity.</AlertDialogDescription></AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel className="quiet-button">Cancel</AlertDialogCancel>
                  <Button onClick={() => { if (procedureApprovalTarget) void approveProcedure(procedureApprovalTarget); }} disabled={busy}>Approve SOP</Button>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
            <AlertDialog open={Boolean(procedureRejectTarget)} onOpenChange={open => { if (!open) setProcedureRejectTarget(null); }}>
              <AlertDialogContent>
                <AlertDialogHeader><AlertDialogTitle>Reject this SOP version?</AlertDialogTitle><AlertDialogDescription>{procedureRejectTarget?.definition.title} v{procedureRejectTarget?.definition.version} will be marked rejected in its immutable lifecycle history.</AlertDialogDescription></AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel className="quiet-button">Keep draft</AlertDialogCancel>
                  <Button variant="destructive" onClick={() => { if (procedureRejectTarget) void rejectProcedure(procedureRejectTarget); }} disabled={busy}>Reject SOP</Button>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
            <section className="publication-queue">
              <div className="procedure-history-heading"><strong>Publication approval queue</strong><span>{publicationRequests.length} pending</span></div>
              {publicationRequests.length === 0 ? <p className="publication-empty">No pending publication requests in this venture.</p> : publicationRequests.map(request => {
                const currentActorId = authStatus.identity?.id;
                const canDecide = Boolean(currentActorId)
                  && currentActorId !== request.authorId
                  && currentActorId !== request.requestedBy
                  && currentActorId !== request.reviewerId;
                return (
                  <article className="publication-request" key={request.id}>
                    <div className="publication-request-heading">
                      <div><strong>{request.definition.title}</strong><span>{request.procedureId} · v{request.version} · {request.definition.domain}</span></div>
                      <span className="procedure-status procedure-approved">approved · awaiting publication</span>
                    </div>
                    <p>{request.reason}</p>
                    <div className="publication-digests"><small>Content SHA-256: {request.contentDigest}</small><small>Request SHA-256: {request.requestDigest}</small></div>
                    <small>Organization {request.organizationId} · Venture {request.ventureId} · Requested by {request.requestedBy} · Independent reviewer {request.reviewerId} · Requested {new Date(request.requestedAt).toLocaleString()} · Expires {new Date(request.expiresAt).toLocaleString()}</small>
                    <details className="publication-payload">
                      <summary>Inspect complete SOP payload before deciding</summary>
                      <p><strong>Author:</strong> {request.definition.createdBy} · Owner role: {request.definition.ownerRole} · Created {new Date(request.definition.createdAt).toLocaleString()}</p>
                      <p><strong>Trigger:</strong> {request.definition.trigger}</p>
                      <p><strong>Purpose:</strong> {request.definition.purpose}</p>
                      <p><strong>Scope:</strong> {request.definition.scope}</p>
                      <strong>Exclusions</strong><ul>{request.definition.exclusions.map((item, index) => <li key={index}>{item}</li>)}</ul>
                      <p><strong>Risk classes:</strong> {request.definition.applicableRiskClasses.join(", ")}</p>
                      <strong>Required input contracts</strong><ul>{request.definition.requiredInputContracts.map((item, index) => <li key={index}>{item}</li>)}</ul>
                      <strong>Preconditions</strong><ul>{request.definition.preconditions.map((item, index) => <li key={index}>{item}</li>)}</ul>
                      <strong>Procedure steps</strong>
                      {request.definition.steps.map(step => <div className="publication-step" key={step.id}>
                        <strong>{step.order}. {step.title}</strong><small>{step.id} · {step.responsibleRole}</small><p>{step.instructions}</p>
                        <small>Required skills: {step.requiredSkillRefs.map(ref => `${ref.id}@${ref.version}`).join(", ") || "None"}</small>
                        <small>Tools: {step.toolRefs.join(", ") || "None"} · Permissions: {step.permissionRefs.join(", ") || "None"}</small>
                        <small>Outputs: {step.outputContracts.join(", ") || "None"} · Evidence: {step.evidenceRequired.join(", ") || "None"}</small>
                      </div>)}
                      <strong>Acceptance criteria</strong>
                      <ul>{request.definition.acceptanceCriteria.map(item => <li key={item.id}>{item.id}: {item.description} · {item.mandatory ? "Mandatory" : "Optional"} · {item.verificationMethod} · {item.evidenceType}</li>)}</ul>
                      <strong>Exception rules</strong><ul>{request.definition.exceptionRules.map((item, index) => <li key={index}>{item}</li>)}</ul>
                      <p><strong>Recovery plan:</strong> {request.definition.recoveryPlan}</p>
                      <p><strong>Evaluation suite:</strong> {request.definition.evaluationSuiteRef}</p>
                    </details>
                    {canDecide
                      ? <div className="publication-actions"><Button className="primary-button" disabled={busy} onClick={() => { setPublicationDecisionReason(""); setPublicationDecisionTarget({ request, decision: "approved" }); }}>Approve and publish</Button><Button className="operation-cancel" disabled={busy} onClick={() => { setPublicationDecisionReason(""); setPublicationDecisionTarget({ request, decision: "rejected" }); }}>Reject request</Button></div>
                      : <small className="publication-separation-note">The author, requester and reviewer cannot approve this request. Sign in with a separate human identity.</small>}
                  </article>
                );
              })}
            </section>
            <Dialog open={Boolean(publicationDecisionTarget)} onOpenChange={open => { if (!open) { setPublicationDecisionTarget(null); setPublicationDecisionReason(""); } }}>
              <DialogContent>
                <DialogHeader>
                  <span className="section-kicker">EXACT-PAYLOAD DECISION</span>
                  <DialogTitle>{publicationDecisionTarget?.decision === "approved" ? "Approve and publish SOP" : "Reject publication request"}</DialogTitle>
                  <DialogDescription>
                    {publicationDecisionTarget?.decision === "approved"
                      ? "You are authorizing publication of this exact reviewed procedure version. Verify its full contents and request digest before proceeding."
                      : "Record why this publication request is being rejected. The author can submit a corrected request later."}
                  </DialogDescription>
                </DialogHeader>
                <div className="sidon-decision-payload"><span>REQUEST DIGEST · SHA-256</span><code>{publicationDecisionTarget?.request.requestDigest ?? "—"}</code><strong>{publicationDecisionTarget?.request.definition.title} · v{publicationDecisionTarget?.request.version}</strong></div>
                <form id="publication-decision-form" className="sidon-drawer-form" onSubmit={event => { event.preventDefault(); if (publicationDecisionTarget) void decideProcedurePublication(publicationDecisionTarget.request, publicationDecisionTarget.decision, publicationDecisionReason); }}>
                  <Label htmlFor="publication-decision-reason">Decision reason</Label>
                  <Textarea id="publication-decision-reason" value={publicationDecisionReason} onChange={event => setPublicationDecisionReason(event.target.value)} minLength={3} maxLength={500} rows={4} placeholder="Explain the basis for this decision…" required />
                </form>
                <DialogFooter>
                  <Button variant="outline" onClick={() => { setPublicationDecisionTarget(null); setPublicationDecisionReason(""); }}>Cancel</Button>
                  <Button type="submit" form="publication-decision-form" disabled={busy || publicationDecisionReason.trim().length < 3}>{busy ? "Recording…" : publicationDecisionTarget?.decision === "approved" ? "Confirm publication" : "Confirm rejection"}</Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>

            <Dialog open={Boolean(publicationRequestTarget)} onOpenChange={open => { if (!open) { setPublicationRequestTarget(null); setPublicationRequestReason(""); } }}>
              <DialogContent>
                <DialogHeader>
                  <span className="section-kicker">PUBLICATION REQUEST</span>
                  <DialogTitle>Request SOP publication</DialogTitle>
                  <DialogDescription>Submit this approved immutable SOP version for an independent human to inspect and publish.</DialogDescription>
                </DialogHeader>
                <div className="sidon-decision-payload"><span>APPROVED VERSION</span><strong>{publicationRequestTarget?.definition.title} · v{publicationRequestTarget?.definition.version}</strong><code>SHA-256 · {publicationRequestTarget?.definition.contentDigest}</code></div>
                <form id="publication-request-form" className="sidon-drawer-form" onSubmit={event => { event.preventDefault(); if (publicationRequestTarget) void requestProcedurePublication(publicationRequestTarget, publicationRequestReason); }}>
                  <Label htmlFor="publication-request-reason">Why is this version ready?</Label>
                  <Textarea id="publication-request-reason" value={publicationRequestReason} onChange={event => setPublicationRequestReason(event.target.value)} minLength={3} maxLength={500} rows={4} placeholder="Summarize the final verification and readiness evidence…" required />
                </form>
                <DialogFooter>
                  <Button variant="outline" onClick={() => { setPublicationRequestTarget(null); setPublicationRequestReason(""); }}>Cancel</Button>
                  <Button type="submit" form="publication-request-form" disabled={busy || publicationRequestReason.trim().length < 3}>{busy ? "Submitting…" : "Submit request"}</Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>

            {procedureHistory && (
              <div className="procedure-history">
                <div className="procedure-history-heading"><strong>Version history · {procedureHistoryKey}</strong><Button className="operation-history" onClick={() => { setProcedureHistory(null); setProcedureHistoryKey(""); }}>Close</Button></div>
                <div className="procedure-history-events">
                  {procedureHistory.lifecycleEvents.map((event, index) => (
                    <article className="procedure-history-event" key={`${event.occurredAt}:${index}`}>
                      <span className={`procedure-status procedure-${event.toStatus}`}>{event.toStatus}</span>
                      <div><strong>{event.fromStatus ? `${event.fromStatus} → ${event.toStatus}` : `Registered as ${event.toStatus}`}</strong><p>{event.reason}</p><small>{event.actorId} · {new Date(event.occurredAt).toLocaleString()}</small></div>
                    </article>
                  ))}
                </div>
                {procedureHistory.publicationEvents.length > 0 && (
                  <div className="procedure-review-history">
                    <strong>Publication approval history</strong>
                    {procedureHistory.publicationEvents.map((event, index) => (
                      <article key={`${event.requestId}:${index}`}>
                        <span>{event.status} · {event.actorId}</span>
                        <small>{event.reason}</small>
                        <small>Payload SHA-256: {event.payloadDigest}</small>
                        <small>{new Date(event.occurredAt).toLocaleString()}</small>
                      </article>
                    ))}
                  </div>
                )}
                {procedureHistory.reviews.length > 0 && (
                  <div className="procedure-review-history">
                    <strong>Independent reviews</strong>
                    {procedureHistory.reviews.map((review, index) => (
                      <article key={`${review.reviewedAt}:${index}`}>
                        <span>{review.decision} · {review.reviewerId}</span>
                        <small>Checklist {review.checklistPassed ? "passed" : "not passed"} · Security {review.securityReviewPassed ? "passed" : "not passed"}</small>
                        <small>Evidence: {review.reportRef}</small>
                        {review.findings.length > 0 && <ul>{review.findings.map((finding, findingIndex) => <li key={findingIndex}>{finding}</li>)}</ul>}
                      </article>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>}

          {activePath === "/identity" && authStatus.identity?.id === "founder:local" && (
            <section className="panel identities-panel">
              <div className="panel-heading">
                <div><span className="section-kicker">GOVERNANCE ACCESS</span><h2>Authenticated identities</h2></div>
                <div className="section-actions"><span className="count-pill">{identities.length}</span><Button className="quiet-button" onClick={() => setIdentityFormOpen(value => !value)} disabled={busy}><Icon name="plus" /> {identityFormOpen ? "Close form" : "Provision identity"}</Button></div>
              </div>
              <p className="procedure-intro">These are secure audit identities, not personnel records. New identities receive access only to the currently selected venture by default. Sign out and sign in as another identity to perform independent review or approval. Credentials are not emailed.</p>
<Sheet open={identityFormOpen} onOpenChange={setIdentityFormOpen}>
              <SheetContent>
                <SheetHeader>
                  <span className="section-kicker">GOVERNANCE ACCESS</span>
                  <SheetTitle>Provision an identity</SheetTitle>
                  <SheetDescription>Create a separate authenticated governance identity. Credentials are local and are never emailed.</SheetDescription>
                </SheetHeader>
                <SheetBody>
                  <form className="identity-form sidon-drawer-form" onSubmit={createIdentity}>
                    <div className="procedure-form-grid">
                      <Label>Display name<Input value={identityName} onChange={event => setIdentityName(event.target.value)} minLength={2} maxLength={120} required /></Label>
                      <Label>Login email<Input type="email" value={identityEmail} onChange={event => setIdentityEmail(event.target.value)} maxLength={254} required /></Label>
                      <Label>Initial password<Input type="password" value={identityPassword} onChange={event => setIdentityPassword(event.target.value)} minLength={12} maxLength={128} autoComplete="new-password" required /></Label>
                      <Label>Confirm initial password<Input type="password" value={identityPasswordConfirm} onChange={event => setIdentityPasswordConfirm(event.target.value)} minLength={12} maxLength={128} autoComplete="new-password" required /></Label>
                    </div>
                    <div className="form-footer"><span>Access granted to {selectedScope?.ventureName ?? "the selected venture"}. Use a unique password of at least 12 characters.</span><Button className="primary-button" type="submit" disabled={busy || !selectedScope || identityPassword.length < 12 || identityPassword !== identityPasswordConfirm || !identityName.trim() || !identityEmail.trim()}>Create identity</Button></div>
                  </form>
                </SheetBody>
              </SheetContent>
            </Sheet>
            <div className="identity-list">
              {identities.map(identity => (
                <article className="identity-row" key={identity.id}>
                  <div><strong>{identity.displayName}</strong><span>{identity.email}</span><small>{identity.id}</small></div>
                  <div className="identity-meta">
                    <span className={`identity-type identity-${identity.actorType}`}>{identity.actorType}</span>
                    <span>{identity.status}</span>
                    {identity.actorType === "human" && <>
                      <Button className="secondary-button" type="button" disabled={busy} onClick={() => setIdentityStatusTarget(identity)}>{identity.status === "active" ? "Suspend" : "Reactivate"}</Button>
                      <Button className="secondary-button" type="button" disabled={busy} onClick={() => { setCredentialResetPassword(""); setCredentialResetPasswordConfirm(""); setCredentialResetReason(""); setCredentialResetIdentityId(identity.id); }}>Reset password</Button>
                    </>}
                  </div>
                  <Dialog open={credentialResetIdentityId === identity.id} onOpenChange={(open) => { if (!open) setCredentialResetIdentityId(""); }}>
                    <DialogContent>
                      <DialogHeader>
                        <DialogTitle>Reset credentials</DialogTitle>
                        <DialogDescription>Set a new password and record why this credential reset is required.</DialogDescription>
                      </DialogHeader>
                      <form className="sidon-drawer-form" onSubmit={event => void resetIdentityCredential(event, identity)}>
                        <Label>New password<Input type="password" value={credentialResetPassword} onChange={event => setCredentialResetPassword(event.target.value)} minLength={12} maxLength={128} autoComplete="new-password" required /></Label>
                        <Label>Confirm new password<Input type="password" value={credentialResetPasswordConfirm} onChange={event => setCredentialResetPasswordConfirm(event.target.value)} minLength={12} maxLength={128} autoComplete="new-password" required /></Label>
                        <Label>Reason<Input type="text" value={credentialResetReason} onChange={event => setCredentialResetReason(event.target.value)} minLength={3} maxLength={500} required /></Label>
                        <div className="form-footer"><Button className="primary-button" type="submit" disabled={busy || credentialResetPassword.length < 12 || credentialResetPassword !== credentialResetPasswordConfirm || credentialResetReason.trim().length < 3}>Reset credential</Button></div>
                      </form>
                    </DialogContent>
                  </Dialog>
                  <AlertDialog open={identityStatusTarget?.id === identity.id} onOpenChange={open => { if (!open) setIdentityStatusTarget(null); }}>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>{identity.status === "active" ? "Suspend this identity?" : "Reactivate this identity?"}</AlertDialogTitle>
                        <AlertDialogDescription>{identity.status === "active" ? "All active sessions will be revoked immediately. The identity will no longer be able to sign in." : "The identity will be allowed to sign in again. Previous sessions remain revoked."}</AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel className="quiet-button">Cancel</AlertDialogCancel>
                        <Button onClick={() => void changeIdentityStatus(identity)} disabled={busy}>{identity.status === "active" ? "Suspend identity" : "Reactivate identity"}</Button>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </article>
              ))}
            </div>
            <p className="identity-note">To switch reviewers, sign out and sign in with the other account. Membership grants are venture-scoped; fine-grained reviewer/approver permission grants are a follow-up control-plane step.</p>
          </section>
          )}

          {message && <div className="notice" role="status">{message}</div>}
          {activePath === "/dashboard" && <footer className="footer"><span>SIDON / FOUNDATION BUILD</span><span>LOCAL DATA · PRIVATE RUNTIME · OWNER CONTROL</span></footer>}
          </PageTransition>
        </div>
      </section>
    </main>
  );
}
