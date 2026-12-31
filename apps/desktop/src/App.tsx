import { useCallback, useEffect, useState, useRef, type FormEvent } from "react";
import { invoke } from "@tauri-apps/api/core";
import { toast } from "sonner";
import { useLocation, useNavigate } from "react-router";
import { AuthScreen } from "@/components/auth/auth-screen";
import {
  bootstrapInputSchema,
  credentialResetInputSchema,
  defaultProcedureCriteria,
  defaultProcedureSteps,
  identityInputSchema,
  loginInputSchema,
  operationInputSchema,
  procedureCriteriaSchema,
  procedureDraftInputSchema,
  procedureStepsSchema,
  publicationDecisionSchema,
  publicationRequestSchema,
  scopeKey,
  taskInputSchema,
  ventureInputSchema,
  workspaceInputSchema,
  personalWorkspaceInputSchema,
  agentInputSchema
} from "@/app/contracts";
import type {
  Agent,
  AgentAssignment,
  AgentAssignmentEvent,
  AgentRun,
  AgentRunEvent,
  AuthStatus,
  Health,
  Identity,
  Operation,
  OperationHistory,
  Procedure,
  ProcedureHistory,
  PublicationRequest,
  Scope,
  ScopeRef,
  ScopeResponse,
  Workspace,
  WorkspaceDiscoveryResponse,
  WorkspaceTask,
  Task,
  OllamaStatus,
  OllamaModelSummary,
  NvidiaCredentialStatus,
  NvidiaConnectionTest,
  Conversation,
  ConversationMessage,
  WorkspaceConversation
} from "@/app/contracts";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { WorkspaceHeader } from "@/components/layout/workspace-header";
import { AppIcon } from "@/components/ui/app-icon";
import { TaskWorkspace } from "@/components/workspace/task-workspace";
import { OperationsPage } from "@/components/operations/operations-page";
import { VenturesPage } from "@/components/ventures/ventures-page";
import { VentureOverviewPage } from "@/components/ventures/venture-overview-page";
import { AgentsPage } from "@/components/agents/agents-page";
import { ModelHubPage } from "@/components/models/model-hub-page";
import { ConversationWorkspace } from "@/components/conversations/conversation-workspace";
import { PersonalConversationWorkspace } from "@/components/conversations/personal-conversation-workspace";
import { JarvisConversationDock } from "@/components/conversations/jarvis-conversation-dock";
import { KnowledgePage } from "@/components/knowledge/knowledge-page";
import { PersonalKnowledgePage } from "@/components/knowledge/personal-knowledge-page";
import { WorkspaceMembersPage } from "@/components/identity/workspace-members-page";
import { SecuritySettingsPage } from "@/components/identity/security-settings-page";
import { ProjectRepositoriesPanel } from "@/components/projects/project-repositories-panel";
import type { AgentTemplate } from "@/components/agents/agent-library";
import { nvidiaFreeEndpoints, type AgentAssignmentCreateCommand, type AgentEvaluationResult } from "@sidon/contracts";
import { PageTransition } from "@/components/layout/page-transition";
import { getRouteTitle, resolveNavigationCommand } from "@/app/routes";
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";



export default function App() {
  const location = useLocation();
  const navigate = useNavigate();
  const activePath = location.pathname === "/" ? "/conversations" : location.pathname;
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
  const [operationDetailTarget, setOperationDetailTarget] = useState<Operation | null>(null);
  const [operationHistory, setOperationHistory] = useState<OperationHistory | null>(null);
  const [operationHistoryLoading, setOperationHistoryLoading] = useState(false);
  const [operationHistoryError, setOperationHistoryError] = useState("");
  const [procedureApprovalTarget, setProcedureApprovalTarget] = useState<Procedure | null>(null);
  const [procedureRejectTarget, setProcedureRejectTarget] = useState<Procedure | null>(null);
  const [credentialResetPassword, setCredentialResetPassword] = useState("");
  const [credentialResetPasswordConfirm, setCredentialResetPasswordConfirm] = useState("");
  const [credentialResetReason, setCredentialResetReason] = useState("");
  const [tasks, setTasks] = useState<Task[]>([]);
  const [personalTasks, setPersonalTasks] = useState<WorkspaceTask[]>([]);
  const [taskFormOpen, setTaskFormOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [operations, setOperations] = useState<Operation[]>([]);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [agentAssignments, setAgentAssignments] = useState<AgentAssignment[]>([]);
  const [agentRuns, setAgentRuns] = useState<AgentRun[]>([]);
  const [ollamaStatus, setOllamaStatus] = useState<OllamaStatus | null>(null);
  const [ollamaModels, setOllamaModels] = useState<OllamaModelSummary[]>([]);
  const [ollamaLoading, setOllamaLoading] = useState(false);
  const [ollamaError, setOllamaError] = useState("");
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState("");
  const [conversationMessages, setConversationMessages] = useState<ConversationMessage[]>([]);
  const [personalConversations, setPersonalConversations] = useState<WorkspaceConversation[]>([]);
  const [activePersonalConversationId, setActivePersonalConversationId] = useState("");
  const [conversationLoading, setConversationLoading] = useState(false);
  const [conversationSending, setConversationSending] = useState(false);
  const [conversationError, setConversationError] = useState("");
  const [conversationDraft, setConversationDraft] = useState("");
  const [assistantPanelOpen, setAssistantPanelOpen] = useState(true);
  const [selectedModelId, setSelectedModelId] = useState("");
  const [providerMode, setProviderMode] = useState<"ollama" | "nvidia-nim">("nvidia-nim");
  const [selectedNvidiaModelId, setSelectedNvidiaModelId] = useState("nvidia/nemotron-3.5-bolt-e4b");
  const [nvidiaConversationSharingEnabled, setNvidiaConversationSharingEnabled] = useState(() => {
    try {
      const stored = window.localStorage.getItem("sidon.nvidiaConversationSharingEnabled");
      return stored === null ? true : stored === "true";
    } catch {
      return true;
    }
  });
  const [nvidiaConfigured, setNvidiaConfigured] = useState(false);
  const [nvidiaBusy, setNvidiaBusy] = useState(false);
  const [nvidiaError, setNvidiaError] = useState("");
  const [nvidiaTestResult, setNvidiaTestResult] = useState<NvidiaConnectionTest | null>(null);
  const [agentFormOpen, setAgentFormOpen] = useState(false);
  const [agentId, setAgentId] = useState("");
  const [agentName, setAgentName] = useState("");
  const [agentRole, setAgentRole] = useState("");
  const [agentBudgetPolicyRef, setAgentBudgetPolicyRef] = useState("");
  const [agentLearningObjectives, setAgentLearningObjectives] = useState("");
  const [agentTemplateRef, setAgentTemplateRef] = useState<{ id: string; version: string } | null>(null);
  const [agentMission, setAgentMission] = useState("");
  const [agentResponsibilities, setAgentResponsibilities] = useState<string[]>([]);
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
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState(() => {
    try { return window.localStorage.getItem("sidon.selectedWorkspaceId") ?? ""; }
    catch { return ""; }
  });
  const [selectedScope, setSelectedScope] = useState<Scope | null>(null);
  const [workspacePermissions, setWorkspacePermissions] = useState<string[]>([]);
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
  useEffect(() => {
    try {
      if (selectedWorkspaceId) window.localStorage.setItem("sidon.selectedWorkspaceId", selectedWorkspaceId);
      else window.localStorage.removeItem("sidon.selectedWorkspaceId");
    } catch {
      // Workspace selection remains available for the current session.
    }
  }, [selectedWorkspaceId]);
  const [diagnostics, setDiagnostics] = useState(false);
  const [ventureFormOpen, setVentureFormOpen] = useState(false);
  const [ventureName, setVentureName] = useState("");
  const [workspaceName, setWorkspaceName] = useState("");
  const [personalWorkspaceName, setPersonalWorkspaceName] = useState("Personal workspace");
  const [personalTaskTitle, setPersonalTaskTitle] = useState("");
  const [personalTaskDescription, setPersonalTaskDescription] = useState("");
  const [editingPersonalTaskId, setEditingPersonalTaskId] = useState<string | null>(null);
  const [editingPersonalTaskTitle, setEditingPersonalTaskTitle] = useState("");
  const [editingPersonalTaskDescription, setEditingPersonalTaskDescription] = useState("");
  const [organizationSetupOpen, setOrganizationSetupOpen] = useState(false);
  const [firstVentureName, setFirstVentureName] = useState("");
  const [ventureRequestText, setVentureRequestText] = useState("");
  const refreshGeneration = useRef(0);

  const refresh = useCallback(async (preferredScope?: ScopeRef | null, preferredWorkspaceId?: string) => {
    const generation = ++refreshGeneration.current;
    setWorkspacePermissions([]);
    setProcedureHistory(null);
    setProcedureHistoryKey("");
    setReviewFormKey("");
    try {
      const [runtimeHealth, scopeResponse, workspaceResponse] = await Promise.all([
        invoke<Health>("runtime_health"),
        invoke<ScopeResponse>("list_scopes"),
        invoke<WorkspaceDiscoveryResponse>("list_workspaces")
      ]);
      if (generation !== refreshGeneration.current) return;
      const requestedWorkspaceId = preferredWorkspaceId ?? selectedWorkspaceId;
      const defaultWorkspace = scopeResponse.defaultScope
        ? workspaceResponse.workspaces.find(workspace => workspace.organizationId === scopeResponse.defaultScope?.organizationId) ?? null
        : null;
      const nextWorkspace = requestedWorkspaceId
        ? workspaceResponse.workspaces.find(workspace => workspace.id === requestedWorkspaceId) ?? null
        : defaultWorkspace ?? (workspaceResponse.workspaces.length === 1 ? workspaceResponse.workspaces[0] : null);
      const scopeCandidate = preferredScope !== undefined ? preferredScope : selectedScope;
      const nextScope = nextWorkspace?.kind === "organization"
        ? scopeResponse.scopes.find(scope =>
            scope.organizationId === nextWorkspace.organizationId &&
            scopeKey(scope) === scopeKey(scopeCandidate)
          )
          ?? scopeResponse.scopes.find(scope =>
            scope.organizationId === nextWorkspace.organizationId &&
            scopeKey(scope) === scopeKey(scopeResponse.defaultScope)
          )
          ?? scopeResponse.scopes.find(scope => scope.organizationId === nextWorkspace.organizationId)
          ?? null
        : null;

      setHealth(runtimeHealth);
      setScopes(scopeResponse.scopes);
      setWorkspaces(workspaceResponse.workspaces);
      setSelectedWorkspaceId(nextWorkspace?.id ?? requestedWorkspaceId);
      setSelectedScope(previous => nextScope && scopeKey(previous) === scopeKey(nextScope) ? previous : nextScope);

      if (nextScope) {
        const access = await invoke<{ role: string | null; permissions: string[] }>("get_workspace_access", {
          organizationId: nextScope.organizationId,
          ventureId: nextScope.ventureId
        });
        if (generation !== refreshGeneration.current) return;
        setWorkspacePermissions(access.permissions);
        const permissions = new Set(access.permissions);
        const [taskResponse, operationResponse, procedureResponse, publicationResponse, agentResponse, assignmentResponse, runResponse] = await Promise.all([
          permissions.has("task.read")
            ? invoke<{ tasks: Task[] }>("list_tasks", { organizationId: nextScope.organizationId, ventureId: nextScope.ventureId })
            : Promise.resolve({ tasks: [] as Task[] }),
          permissions.has("operation.read")
            ? invoke<{ operations: Operation[] }>("list_operations", { organizationId: nextScope.organizationId, ventureId: nextScope.ventureId, limit: 50 })
            : Promise.resolve({ operations: [] as Operation[] }),
          permissions.has("procedure.read")
            ? invoke<{ procedures: Procedure[] }>("list_procedures", { organizationId: nextScope.organizationId, ventureId: nextScope.ventureId, limit: 50 })
            : Promise.resolve({ procedures: [] as Procedure[] }),
          permissions.has("procedure.read")
            ? invoke<{ requests: PublicationRequest[] }>("list_procedure_publication_requests", { organizationId: nextScope.organizationId, ventureId: nextScope.ventureId })
            : Promise.resolve({ requests: [] as PublicationRequest[] }),
          permissions.has("agent.read")
            ? invoke<{ agents: Agent[] }>("list_agents", { organizationId: nextScope.organizationId, ventureId: nextScope.ventureId, limit: 100 })
            : Promise.resolve({ agents: [] as Agent[] }),
          permissions.has("agent.read")
            ? invoke<{ assignments: AgentAssignment[] }>("list_agent_assignments", { organizationId: nextScope.organizationId, ventureId: nextScope.ventureId, limit: 100 })
            : Promise.resolve({ assignments: [] as AgentAssignment[] }),
          permissions.has("agent.read")
            ? invoke<{ runs: AgentRun[] }>("list_agent_runs", { organizationId: nextScope.organizationId, ventureId: nextScope.ventureId, limit: 100 })
            : Promise.resolve({ runs: [] as AgentRun[] })
        ]);
        if (generation !== refreshGeneration.current) return;
        setTasks(taskResponse.tasks);
        setOperations(operationResponse.operations);
        setProcedures(procedureResponse.procedures);
        setPublicationRequests(publicationResponse.requests);
        setAgents(agentResponse.agents);
        setAgentAssignments(assignmentResponse.assignments);
        setAgentRuns(runResponse.runs);
      } else {
        setWorkspacePermissions([]);
        setTasks([]);
        setOperations([]);
        setProcedures([]);
        setPublicationRequests([]);
        setAgents([]);
        setAgentAssignments([]);
        setAgentRuns([]);
        setConversations([]);
        setActiveConversationId("");
        setConversationMessages([]);
        setConversationError("");
        setPersonalTasks([]);
        if (nextWorkspace?.kind === "personal") {
          const personalTaskResponse = await invoke<{ tasks: WorkspaceTask[] }>("list_workspace_tasks", {
            workspaceId: nextWorkspace.id
          });
          if (generation !== refreshGeneration.current) return;
          setPersonalTasks(personalTaskResponse.tasks);
        }
      }
      setMessage("");
    } catch (error) {
      if (generation !== refreshGeneration.current) return;
      setHealth(null);
      setWorkspacePermissions([]);
      setMessage(String(error));
      try {
        const status = await invoke<AuthStatus>("auth_status");
        if (!status.authenticated) setAuthStatus(status);
      } catch {
        // Keep the original runtime error visible; the next explicit refresh can retry.
      }
    }
  }, [selectedScope, selectedWorkspaceId]);

  const refreshOllama = useCallback(async () => {
    setOllamaLoading(true);
    setOllamaError("");
    const [statusResult, modelsResult] = await Promise.allSettled([
      invoke<OllamaStatus>("get_ollama_status"),
      invoke<{ models: OllamaModelSummary[] }>("list_ollama_models")
    ]);
    if (statusResult.status === "fulfilled") setOllamaStatus(statusResult.value);
    else setOllamaStatus(null);
    if (modelsResult.status === "fulfilled") setOllamaModels(modelsResult.value.models);
    else setOllamaModels([]);
    const failures = [statusResult, modelsResult].filter(result => result.status === "rejected");
    if (failures.length) setOllamaError("Ollama could not be reached. Start the local service and retry.");
    setOllamaLoading(false);
  }, []);


  const refreshConversations = useCallback(async (scope: ScopeRef, preferredId?: string) => {
    setConversationLoading(true);
    setConversationError("");
    try {
      const result = await invoke<{ conversations: Conversation[] }>("list_conversations", {
        organizationId: scope.organizationId,
        ventureId: scope.ventureId,
        limit: 50
      });
      setConversations(result.conversations);
      const nextId = preferredId
        ?? (result.conversations.some(item => item.id === activeConversationId) ? activeConversationId : result.conversations[0]?.id)
        ?? "";
      setActiveConversationId(nextId);
      if (nextId) {
        const history = await invoke<{ messages: ConversationMessage[] }>("list_conversation_messages", {
          conversationId: nextId,
          limit: 50
        });
        setConversationMessages(history.messages);
      } else {
        setConversationMessages([]);
      }
    } catch (error) {
      setConversationError(String(error));
    } finally {
      setConversationLoading(false);
    }
  }, [activeConversationId]);

  const openConversation = useCallback(async (conversationId: string) => {
    setActiveConversationId(conversationId);
    setConversationLoading(true);
    setConversationError("");
    try {
      const result = await invoke<{ messages: ConversationMessage[] }>("list_conversation_messages", {
        conversationId,
        limit: 50
      });
      setConversationMessages(result.messages);
    } catch (error) {
      setConversationError(String(error));
      setConversationMessages([]);
    } finally {
      setConversationLoading(false);
    }
  }, []);

  const createConversationThread = useCallback(async () => {
    if (!selectedScope || conversationLoading || conversationSending || !workspacePermissions.includes("conversation.create")) return;
    setConversationError("");
    try {
      const result = await invoke<{ conversation: Conversation }>("create_conversation", {
        organizationId: selectedScope.organizationId,
        ventureId: selectedScope.ventureId,
        targetType: "central",
        title: "New conversation",
        idempotencyKey: crypto.randomUUID()
      });
      await refreshConversations(selectedScope, result.conversation.id);
    } catch (error) {
      setConversationError(String(error));
    }
  }, [selectedScope, conversationLoading, conversationSending, refreshConversations, workspacePermissions]);

  const personalWorkspaceForConversations = workspaces.find(item => item.id === selectedWorkspaceId && item.kind === "personal");

  const refreshPersonalConversations = useCallback(async (workspaceId: string, preferredId?: string) => {
    setConversationLoading(true);
    setConversationError("");
    try {
      const result = await invoke<{ conversations: WorkspaceConversation[] }>("list_workspace_conversations", { workspaceId, limit: 50 });
      setPersonalConversations(result.conversations);
      const nextId = preferredId
        ?? (result.conversations.some(item => item.id === activePersonalConversationId) ? activePersonalConversationId : result.conversations[0]?.id)
        ?? "";
      setActivePersonalConversationId(nextId);
      if (nextId) {
        const history = await invoke<{ messages: ConversationMessage[] }>("list_workspace_conversation_messages", {
          workspaceId, conversationId: nextId, limit: 50
        });
        setConversationMessages(history.messages);
      } else {
        setConversationMessages([]);
      }
    } catch (error) {
      setConversationError(String(error));
    } finally {
      setConversationLoading(false);
    }
  }, [activePersonalConversationId]);

  const openPersonalConversation = useCallback(async (conversationId: string) => {
    if (!personalWorkspaceForConversations || personalWorkspaceForConversations.kind !== "personal") return;
    setActivePersonalConversationId(conversationId);
    setConversationLoading(true);
    setConversationError("");
    try {
      const result = await invoke<{ messages: ConversationMessage[] }>("list_workspace_conversation_messages", {
        workspaceId: personalWorkspaceForConversations.id, conversationId, limit: 50
      });
      setConversationMessages(result.messages);
    } catch (error) {
      setConversationError(String(error));
      setConversationMessages([]);
    } finally {
      setConversationLoading(false);
    }
  }, [personalWorkspaceForConversations?.id]);

  const createPersonalConversationThread = useCallback(async () => {
    if (!personalWorkspaceForConversations || personalWorkspaceForConversations.kind !== "personal" || conversationLoading || conversationSending) return;
    setConversationError("");
    try {
      const result = await invoke<{ conversation: WorkspaceConversation }>("create_workspace_conversation", {
        workspaceId: personalWorkspaceForConversations.id, title: "New conversation", idempotencyKey: crypto.randomUUID()
      });
      await refreshPersonalConversations(personalWorkspaceForConversations.id, result.conversation.id);
    } catch (error) {
      setConversationError(String(error));
    }
  }, [personalWorkspaceForConversations, conversationLoading, conversationSending, refreshPersonalConversations]);

  async function sendPersonalConversationMessage(event: FormEvent<HTMLFormElement>, provider: "ollama" | "nvidia-nim", modelId: string) {
    event.preventDefault();
    const content = conversationDraft.trim();
    if (!content || conversationSending || !personalWorkspaceForConversations || personalWorkspaceForConversations.kind !== "personal" || !activePersonalConversationId || !modelId) return;
    const navigationIntent = resolveNavigationCommand(content);
    if (navigationIntent) {
      setConversationDraft("");
      setConversationError("");
      navigate(navigationIntent.path);
      toast.success("Opening " + navigationIntent.label);
      return;
    }
    if (provider === "nvidia-nim" && !nvidiaConversationSharingEnabled) {
      setConversationError("NVIDIA conversation sharing is disabled. Enable it in Model Settings to use hosted inference.");
      return;
    }
    setConversationSending(true);
    setConversationError("");
    try {
      const created = await invoke<{ message: ConversationMessage }>("create_workspace_conversation_message", {
        workspaceId: personalWorkspaceForConversations.id,
        conversationId: activePersonalConversationId,
        content,
        idempotencyKey: crypto.randomUUID()
      });
      setConversationMessages(previous => [...previous, created.message]);
      setConversationDraft("");
      let replyError = "";
      try {
        const reply = await invoke<{ message: ConversationMessage }>("reply_to_workspace_conversation", {
          workspaceId: personalWorkspaceForConversations.id,
          conversationId: activePersonalConversationId,
          userMessageId: created.message.id,
          modelId,
          providerType: provider,
          cloudConsent: provider === "nvidia-nim" && nvidiaConversationSharingEnabled
        });
        setConversationMessages(previous => [...previous, reply.message]);
      } catch (error) {
        replyError = String(error);
      }
      await refreshPersonalConversations(personalWorkspaceForConversations.id, activePersonalConversationId);
      if (replyError) setConversationError(replyError);
    } catch (error) {
      setConversationError(String(error));
    } finally {
      setConversationSending(false);
    }
  }

  useEffect(() => {
    if (personalWorkspaceForConversations?.kind !== "personal" || activePath !== "/conversations") {
      if (personalWorkspaceForConversations?.kind !== "personal") {
        setPersonalConversations([]);
        setActivePersonalConversationId("");
      }
      return;
    }
    void refreshPersonalConversations(personalWorkspaceForConversations.id);
  }, [personalWorkspaceForConversations?.id, personalWorkspaceForConversations?.kind, activePath, refreshPersonalConversations]);

  async function sendConversationMessage(event: FormEvent<HTMLFormElement>, provider: "ollama" | "nvidia-nim", modelId: string) {
    event.preventDefault();
    const content = conversationDraft.trim();
    if (!content || conversationSending) return;

    const navigationIntent = resolveNavigationCommand(content);
    if (navigationIntent) {
      setConversationDraft("");
      setConversationError("");
      navigate(navigationIntent.path);
      toast.success(`Opening ${navigationIntent.label}`);
      return;
    }

    if (!workspacePermissions.includes("conversation.create")) {
      setConversationError("Your workspace role allows reading conversations but not sending messages.");
      return;
    }
    if (!selectedScope || !activeConversationId || !modelId) return;
    if (provider === "nvidia-nim" && !nvidiaConversationSharingEnabled) {
      setConversationError("NVIDIA conversation sharing is disabled. Enable it in Model Settings to use hosted inference.");
      return;
    }
    setConversationSending(true);
    setConversationError("");
    try {
      const created = await invoke<{ message: ConversationMessage }>("create_conversation_message", {
        conversationId: activeConversationId,
        content,
        idempotencyKey: crypto.randomUUID()
      });
      setConversationMessages(previous => [...previous, created.message]);
      setConversationDraft("");
      let replyError = "";
      try {
        const reply = await invoke<{ message: ConversationMessage; providerType: string; modelId: string }>("reply_to_conversation", {
          conversationId: activeConversationId,
          userMessageId: created.message.id,
          modelId,
          providerType: provider,
          cloudConsent: nvidiaConversationSharingEnabled
        });
        setConversationMessages(previous => [...previous, reply.message]);
      } catch (error) {
        replyError = String(error);
      }
      await refreshConversations(selectedScope, activeConversationId);
      if (replyError) setConversationError(replyError);
    } catch (error) {
      setConversationError(String(error));
    } finally {
      setConversationSending(false);
    }
  }

  useEffect(() => {
    if (!ollamaModels.length) {
      setSelectedModelId("");
      return;
    }
    if (!ollamaModels.some(model => model.id === selectedModelId)) {
      setSelectedModelId(ollamaModels[0]!.id);
    }
  }, [ollamaModels, selectedModelId]);

  const refreshNvidiaCredentialStatus = useCallback(async () => {
    try {
      const status = await invoke<NvidiaCredentialStatus>("nvidia_api_key_status");
      setNvidiaConfigured(status.configured);
      setNvidiaError("");
    } catch {
      setNvidiaConfigured(false);
      setNvidiaError("SIDON could not access the Linux desktop keyring. Install libsecret-tools and make sure your keyring is unlocked.");
    }
  }, []);

  const saveNvidiaApiKey = useCallback(async (apiKey: string): Promise<boolean> => {
    if (nvidiaBusy) return false;
    setNvidiaBusy(true);
    setNvidiaError("");
    setNvidiaTestResult(null);
    try {
      await invoke("save_nvidia_api_key", { apiKey });
      setNvidiaConfigured(true);
      setMessage("NVIDIA API key saved securely in the desktop keyring.");
      return true;
    } catch (error) {
      setNvidiaError(String(error));
      return false;
    } finally {
      setNvidiaBusy(false);
    }
  }, [nvidiaBusy]);

  const testNvidiaConnection = useCallback(async () => {
    if (nvidiaBusy || !nvidiaConfigured) return;
    setNvidiaBusy(true);
    setNvidiaError("");
    setNvidiaTestResult(null);
    try {
      const result = await invoke<NvidiaConnectionTest>("test_nvidia_api_connection");
      setNvidiaTestResult(result);
    } catch (error) {
      setNvidiaError(String(error));
    } finally {
      setNvidiaBusy(false);
    }
  }, [nvidiaBusy, nvidiaConfigured]);

  const removeNvidiaApiKey = useCallback(async () => {
    if (nvidiaBusy || !nvidiaConfigured) return;
    setNvidiaBusy(true);
    setNvidiaError("");
    try {
      await invoke("remove_nvidia_api_key");
      setNvidiaConfigured(false);
      setNvidiaTestResult(null);
      setMessage("NVIDIA API key removed from the desktop keyring.");
    } catch (error) {
      setNvidiaError(String(error));
    } finally {
      setNvidiaBusy(false);
    }
  }, [nvidiaBusy, nvidiaConfigured]);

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
      setAgentFormOpen(false);
      setVentureFormOpen(false);
      setVentureRequestText("");
      setProcedureFormOpen(false);
      setIdentityFormOpen(false);
      setIdentityStatusTarget(null);
      setOperationCancelTarget(null);
      setOperationDetailTarget(null);
      setOperationHistory(null);
      setOperationHistoryError("");
      setProcedureApprovalTarget(null);
      setProcedureRejectTarget(null);
      setPublicationRequestTarget(null);
      setPublicationDecisionTarget(null);
      setPublicationRequestReason("");
      setPublicationDecisionReason("");
      setOperations([]);
      setAgents([]);
      setAgentAssignments([]);
      setProcedures([]);
      setPublicationRequests([]);
      setProcedureHistory(null);
      setProcedureHistoryKey("");
      setReviewFormKey("");
      setScopes([]);
      setWorkspaces([]);
      setPersonalTasks([]);
      setEditingPersonalTaskId(null);
      setEditingPersonalTaskTitle("");
      setEditingPersonalTaskDescription("");
      setSelectedWorkspaceId("");
      setSelectedScope(null);
      setConversations([]);
      setActiveConversationId("");
      setConversationMessages([]);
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

  useEffect(() => {
    if (activePath === "/models" && authStatus?.authenticated) {
      void refreshOllama();
      void refreshNvidiaCredentialStatus();
    }
    if (activePath === "/conversations" && authStatus?.authenticated) {
      void refreshNvidiaCredentialStatus();
    }
  }, [activePath, authStatus?.authenticated, refreshOllama, refreshNvidiaCredentialStatus]);


  useEffect(() => {
    if (activePath !== "/conversations" || !authStatus?.authenticated || !selectedScope) return;
    let active = true;
    setConversationMessages([]);
    setActiveConversationId("");
    setConversationError("");
    setConversationLoading(true);
    void (async () => {
      await refreshOllama();
      const result = await invoke<{ conversations: Conversation[] }>("list_conversations", {
        organizationId: selectedScope.organizationId,
        ventureId: selectedScope.ventureId,
        limit: 50
      });
      if (!active) return;
      setConversations(result.conversations);
      const first = result.conversations[0];
      if (first) {
        setActiveConversationId(first.id);
        const history = await invoke<{ messages: ConversationMessage[] }>("list_conversation_messages", {
          conversationId: first.id,
          limit: 50
        });
        if (active) setConversationMessages(history.messages);
      } else {
        const created = await invoke<{ conversation: Conversation }>("create_conversation", {
          organizationId: selectedScope.organizationId,
          ventureId: selectedScope.ventureId,
          targetType: "central",
          title: "New conversation",
          idempotencyKey: crypto.randomUUID()
        });
        if (active) {
          setConversations([created.conversation]);
          setActiveConversationId(created.conversation.id);
          setConversationMessages([]);
        }
      }
    })().catch(error => {
      if (active) setConversationError(String(error));
    }).finally(() => {
      if (active) setConversationLoading(false);
    });
    return () => { active = false; };
  }, [activePath, authStatus?.authenticated, selectedScope?.organizationId, selectedScope?.ventureId, refreshOllama]);

  async function createTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!title.trim() || busy || !selectedScope || !workspacePermissions.includes("task.create")) return;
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

  async function createOperation(event: FormEvent<HTMLFormElement>, projectId?: string) {
    event.preventDefault();
    if (busy || !selectedScope || !workspacePermissions.includes("operation.create")) return;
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
        projectId,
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

  async function submitVentureRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !selectedScope || !workspacePermissions.includes("operation.create")) return;
    const parsed = operationInputSchema.safeParse({
      objective: ventureRequestText,
      category: "founder-request",
      priority: "normal"
    });
    if (!parsed.success) {
      setMessage(parsed.error.issues[0]?.message ?? "Describe the outcome you want.");
      return;
    }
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
      setVentureRequestText("");
      await refresh(selectedScope);
      setMessage("Your request has been recorded in this venture's operation registry. It is awaiting governed classification; agent execution is not enabled yet.");
    } catch (error) {
      setMessage(String(error));
    } finally {
      setBusy(false);
    }
  }

  async function inspectOperation(operation: Operation) {
    setOperationDetailTarget(operation);
    setOperationHistory(null);
    setOperationHistoryError("");
    setOperationHistoryLoading(true);
    try {
      const history = await invoke<OperationHistory>("list_operation_history", { operationId: operation.id });
      setOperationHistory(history);
    } catch (error) {
      setOperationHistoryError(String(error));
    } finally {
      setOperationHistoryLoading(false);
    }
  }

  async function cancelOperation(operation: Operation) {
    if (busy || !workspacePermissions.includes("operation.create")) return;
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
    if (busy || !selectedScope || !workspacePermissions.includes("procedure.create")) return;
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
    if (busy || !selectedScope || !workspacePermissions.includes("procedure.review") || procedure.definition.createdBy === authStatus?.identity?.id || !reviewReportRef.trim()) return;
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
    if (busy || !selectedScope || !workspacePermissions.includes("procedure.create") || procedure.definition.createdBy !== authStatus?.identity?.id) return;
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
    if (busy || !selectedScope || !workspacePermissions.includes("procedure.publish.approve")) return;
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
    if (busy || !selectedScope || !workspacePermissions.includes("procedure.create")) return;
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

  function clearWorkspaceContextData() {
    setWorkspacePermissions([]);
    setTasks([]);
    setPersonalTasks([]);
    setEditingPersonalTaskId(null);
    setEditingPersonalTaskTitle("");
    setEditingPersonalTaskDescription("");
    setOperations([]);
    setProcedures([]);
    setPublicationRequests([]);
    setAgents([]);
    setAgentAssignments([]);
    setConversations([]);
    setActiveConversationId("");
    setConversationMessages([]);
    setConversationError("");
    setSelectedTask(null);
    setOperationDetailTarget(null);
    setOperationHistory(null);
    setOperationHistoryError("");
  }

  function selectScope(scope: Scope) {
    const workspace = workspaces.find(item => item.organizationId === scope.organizationId);
    if (!workspace || workspace.kind !== "organization") return;
    setVentureRequestText("");
    clearWorkspaceContextData();
    setSelectedWorkspaceId(workspace.id);
    setSelectedScope(scope);
    void refresh(scope, workspace.id);
  }

  function selectWorkspace(workspace: Workspace) {
    setVentureRequestText("");
    clearWorkspaceContextData();
    const nextScope = workspace.kind === "organization"
      ? scopes.find(scope => scope.organizationId === workspace.organizationId && scopeKey(scope) === scopeKey(selectedScope))
        ?? scopes.find(scope => scope.organizationId === workspace.organizationId)
        ?? null
      : null;
    setSelectedWorkspaceId(workspace.id);
    setSelectedScope(nextScope);
    void refresh(nextScope, workspace.id);
    if (workspace.kind === "personal") navigate("/dashboard");
  }

  async function createPersonalWorkspace() {
    if (busy || workspaces.some(workspace => workspace.kind === "personal")) return;
    const parsed = personalWorkspaceInputSchema.safeParse({ name: personalWorkspaceName });
    if (!parsed.success) {
      setMessage(parsed.error.issues[0]?.message ?? "Check the personal workspace name.");
      return;
    }
    setBusy(true);
    try {
      await invoke("create_personal_workspace", { name: parsed.data.name });
      await refresh();
      setMessage("Your personal workspace has been created. Venture-scoped tools remain available through organisation workspaces.");
    } catch (error) {
      setMessage(String(error));
    } finally {
      setBusy(false);
    }
  }

  async function createInitialWorkspace(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const toSlug = (value: string) => value.trim().toLowerCase().normalize("NFKD")
      .replace(/\p{Diacritic}/gu, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 64)
      .replace(/-+$/g, "");
    const parsed = workspaceInputSchema.safeParse({
      workspaceName,
      workspaceSlug: toSlug(workspaceName),
      ventureName: firstVentureName,
      ventureSlug: toSlug(firstVentureName)
    });
    if (!parsed.success) {
      setMessage(parsed.error.issues[0]?.message ?? "Check the workspace details.");
      return;
    }
    setBusy(true);
    try {
      const created = await invoke<WorkspaceResponse>("create_workspace", {
        workspaceName: parsed.data.workspaceName,
        workspaceSlug: parsed.data.workspaceSlug,
        ventureName: parsed.data.ventureName,
        ventureSlug: parsed.data.ventureSlug
      });
      setWorkspaceName("");
      setFirstVentureName("");
      await refresh(
        { organizationId: created.organization.id, ventureId: created.venture.id },
        created.organization.id
      );
      navigate("/dashboard");
    } catch (error) {
      setMessage(String(error));
    } finally {
      setBusy(false);
    }
  }

  async function createVenture(event: FormEvent<HTMLFormElement>, organizationId: string, slug: string) {
    event.preventDefault();
    if (busy || !organizationId || !workspacePermissions.includes("venture.manage")) return;
    const parsed = ventureInputSchema.safeParse({ name: ventureName, slug });
    if (!parsed.success) { setMessage(parsed.error.issues[0]?.message ?? "Check the venture details."); return; }
    setBusy(true);
    try {
      const result = await invoke<{ venture: { id: string } }>("create_venture", {
        organizationId,
        name: parsed.data.name,
        slug: parsed.data.slug
      });
      setVentureName("");
      setVentureFormOpen(false);
      await refresh({ organizationId, ventureId: result.venture.id });
      navigate("/dashboard");
    } catch (error) {
      setMessage(String(error));
    } finally {
      setBusy(false);
    }
  }

  function openVenture(scope: Scope) {
    setVentureRequestText("");
    selectScope(scope);
    navigate("/dashboard");
  }

  function handleAgentFormOpenChange(open: boolean) {
    if (open) {
      setAgentTemplateRef(null);
      setAgentMission("");
      setAgentResponsibilities([]);
    }
    setAgentFormOpen(open);
  }

  function useAgentTemplate(template: AgentTemplate) {
    setAgentTemplateRef({ id: template.id, version: template.version });
    setAgentId(`sidon:${template.id}`);
    setAgentName(template.name);
    setAgentRole(template.role);
    setAgentMission(template.summary);
    setAgentResponsibilities(template.responsibilities);
    setAgentBudgetPolicyRef("");
    setAgentLearningObjectives(template.learningObjectives.join("\n"));
    setAgentFormOpen(true);
  }

  async function createAgent(event: FormEvent<HTMLFormElement>, projectIds: string[], enableRepositoryRead: boolean) {
    event.preventDefault();
    if (busy || !selectedScope || !workspacePermissions.includes("agent.manage")) return;
    const learningObjectives = agentLearningObjectives.split("\n").map(value => value.trim()).filter(Boolean);
    const parsed = agentInputSchema.safeParse({
      agentId,
      name: agentName,
      role: agentRole,
      budgetPolicyRef: agentBudgetPolicyRef,
      mission: agentMission,
      responsibilities: agentResponsibilities,
      learningObjectives
    });
    if (!parsed.success) {
      setMessage(parsed.error.issues[0]?.message ?? "Check the agent profile details.");
      return;
    }
    setBusy(true);
    try {
      await invoke("create_agent", {
        organizationId: selectedScope.organizationId,
        ventureId: selectedScope.ventureId,
        projectIds,
        enableRepositoryRead,
        toolRefs: enableRepositoryRead ? ["repository.inventory", "repository.read"] : [],
        permissionGrantRefs: [],
        agentId: parsed.data.agentId,
        name: parsed.data.name,
        role: parsed.data.role,
        learningObjectives: parsed.data.learningObjectives,
        budgetPolicyRef: parsed.data.budgetPolicyRef || undefined,
        templateRef: agentTemplateRef ?? undefined,
        mission: parsed.data.mission,
        responsibilities: parsed.data.responsibilities
      });
      setAgentId("");
      setAgentName("");
      setAgentRole("");
      setAgentBudgetPolicyRef("");
      setAgentLearningObjectives("");
      setAgentTemplateRef(null);
      setAgentMission("");
      setAgentResponsibilities([]);
      setAgentFormOpen(false);
      await refresh(selectedScope);
      setMessage("Agent profile created in proposed state. Run its readiness evaluation before founder activation.");
    } catch (error) {
      setMessage(String(error));
    } finally {
      setBusy(false);
    }
  }

  async function evaluateAgentReadiness(agentId: string, profileVersion: number) {
    if (busy || !selectedScope || !workspacePermissions.includes("agent.manage") || authStatus?.identity?.actorType !== "founder") return;
    setBusy(true);
    try {
      const result = await invoke<{ evaluation: AgentEvaluationResult }>("evaluate_agent_profile", {
        organizationId: selectedScope.organizationId,
        ventureId: selectedScope.ventureId,
        agentId,
        profileVersion
      });
      await refresh(selectedScope);
      setMessage(result.evaluation.passed
        ? "Readiness evaluation passed. Review its checks, then explicitly activate the agent."
        : "Readiness evaluation found blockers. Review the failed checks before creating a new profile version.");
    } catch (error) {
      setMessage(String(error));
    } finally {
      setBusy(false);
    }
  }

  async function activateAgent(agentId: string, profileVersion: number, reason: string) {
    if (busy || !selectedScope || !workspacePermissions.includes("agent.manage") || authStatus?.identity?.actorType !== "founder") return;
    setBusy(true);
    try {
      await invoke("activate_agent_profile", {
        organizationId: selectedScope.organizationId,
        ventureId: selectedScope.ventureId,
        agentId,
        profileVersion,
        reason
      });
      await refresh(selectedScope);
      setMessage("Agent activated. Assign a local planning model profile in Model Hub before queueing runs.");
    } catch (error) {
      setMessage(String(error));
    } finally {
      setBusy(false);
    }
  }

  async function revokeAgentRepositoryGrant(agentId: string, projectId: string, grantId: string, version: number): Promise<boolean> {
    if (busy || !selectedScope || authStatus?.identity?.actorType !== "founder") return false;
    setBusy(true);
    try {
      await invoke("revoke_agent_repository_grant", {
        organizationId: selectedScope.organizationId,
        ventureId: selectedScope.ventureId,
        agentId,
        projectId,
        grantId,
        version,
        reason: "Founder revoked repository access from the agent profile inspector."
      });
      await refresh(selectedScope);
      setMessage("Repository access revoked. The grant remains in the audit history.");
      return true;
    } catch (error) {
      setMessage(String(error));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function createAgentAssignment(input: Omit<AgentAssignmentCreateCommand, "scope"> & { projectId?: string }) {
    if (busy || !selectedScope || !workspacePermissions.includes("agent.manage")) return;
    setBusy(true);
    try {
      const { projectId, ...assignment } = input;
      const result = await invoke<{ assignment: AgentAssignment; replayed: boolean }>("create_agent_assignment", {
        organizationId: selectedScope.organizationId,
        ventureId: selectedScope.ventureId,
        projectId,
        assignment
      });
      setAgentAssignments(previous => [result.assignment, ...previous.filter(item => item.id !== result.assignment.id)]);
      setMessage(result.replayed ? "This assignment proposal was already recorded." : "Assignment proposal saved. It is awaiting your review; no agent run has started.");
    } catch (error) {
      setMessage(String(error));
      throw error;
    } finally {
      setBusy(false);
    }
  }

  async function decideAgentAssignment(assignmentId: string, expectedVersion: number, decision: "approve" | "reject", reason: string) {
    if (busy || !selectedScope || !workspacePermissions.includes("agent.manage")) return;
    setBusy(true);
    try {
      const result = await invoke<{ assignment: AgentAssignment }>("decide_agent_assignment", {
        organizationId: selectedScope.organizationId,
        ventureId: selectedScope.ventureId,
        assignmentId,
        expectedVersion,
        decision,
        reason
      });
      setAgentAssignments(previous => previous.map(item => item.id === result.assignment.id ? result.assignment : item));
      setMessage(decision === "approve"
        ? "Assignment proposal approved. Configure a local planning model route before queueing a run."
        : "Assignment proposal rejected and recorded.");
    } catch (error) {
      setMessage(String(error));
      throw error;
    } finally {
      setBusy(false);
    }
  }

  async function loadAgentAssignmentHistory(assignmentId: string): Promise<AgentAssignmentEvent[]> {
    if (!selectedScope) return [];
    const result = await invoke<{ events: AgentAssignmentEvent[] }>("list_agent_assignment_history", {
      organizationId: selectedScope.organizationId,
      ventureId: selectedScope.ventureId,
      assignmentId
    });
    return result.events;
  }

  async function createAgentRun(assignment: AgentAssignment) {
    if (busy || !selectedScope || !workspacePermissions.includes("agent.manage") || authStatus?.identity?.actorType !== "founder") return;
    const assignedAgent = agents.find(agent => agent.profile.agentId === assignment.agentId);
    if (!assignedAgent?.hasPlanningModelRoute) {
      setMessage("Assign a local planning model to this agent in Model Hub before queueing a run.");
      return;
    }
    setBusy(true);
    try {
      const result = await invoke<{ run: AgentRun; replayed: boolean }>("create_agent_run", {
        organizationId: selectedScope.organizationId, ventureId: selectedScope.ventureId,
        projectId: assignment.scope.projectId, assignmentId: assignment.id,
        idempotencyKey: crypto.randomUUID(), taskType: "planning"
      });
      setAgentRuns(previous => [result.run, ...previous.filter(item => item.id !== result.run.id)]);
      await refresh(selectedScope);
      setMessage(result.replayed ? "This agent run was already queued." : result.run.modelProfileId
        ? "Agent run queued. The local worker will execute it and submit its evidence for review."
        : "Agent run queued, but no pinned local planning model is configured. Assign one in Model Hub before it can execute.");
    } catch (error) { setMessage(String(error)); throw error; }
    finally { setBusy(false); }
  }

  async function loadAgentRunHistory(run: AgentRun): Promise<AgentRunEvent[]> {
    if (!selectedScope) return [];
    const result = await invoke<{ events: AgentRunEvent[] }>("list_agent_run_history", {
      organizationId: selectedScope.organizationId, ventureId: selectedScope.ventureId,
      projectId: run.scope.projectId, runId: run.id
    });
    return result.events;
  }

  async function verifyAgentRun(run: AgentRun, decision: "approve" | "reject", summary: string,
    criteriaResults: Array<{ criterionId: string; passed: boolean; evidenceRefs: string[] }>) {
    if (busy || !selectedScope || !workspacePermissions.includes("agent.manage") || authStatus?.identity?.actorType !== "founder") return;
    setBusy(true);
    try {
      await invoke("verify_agent_run", {
        organizationId: selectedScope.organizationId, ventureId: selectedScope.ventureId,
        projectId: run.scope.projectId, runId: run.id, decision, summary,
        reportRef: `sidon:founder-verification:${run.id}`, criteriaResults
      });
      await refresh(selectedScope);
      setMessage(decision === "approve" ? "Run independently verified and marked complete." : "Run rejected. Its failed acceptance criteria and verification decision are recorded.");
    } catch (error) { setMessage(String(error)); throw error; }
    finally { setBusy(false); }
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
    return <AuthScreen
      status={authStatus}
      activePath={activePath}
      displayName={authDisplayName}
      email={authEmail}
      password={authPassword}
      passwordConfirm={authPasswordConfirm}
      busy={busy}
      message={message}
      onDisplayNameChange={setAuthDisplayName}
      onEmailChange={setAuthEmail}
      onPasswordChange={setAuthPassword}
      onPasswordConfirmChange={setAuthPasswordConfirm}
      onSubmit={submitAuthentication}
    />;
  }

  const selectedWorkspace = workspaces.find(workspace => workspace.id === selectedWorkspaceId) ?? null;
  const personalWorkspace = workspaces.find(workspace => workspace.kind === "personal") ?? null;

  function beginPersonalTaskEdit(task: WorkspaceTask) {
    setEditingPersonalTaskId(task.id);
    setEditingPersonalTaskTitle(task.title);
    setEditingPersonalTaskDescription(task.description);
  }

  async function savePersonalTaskEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || selectedWorkspace?.kind !== "personal" || !editingPersonalTaskId) return;
    const parsed = taskInputSchema.safeParse({
      title: editingPersonalTaskTitle,
      description: editingPersonalTaskDescription
    });
    if (!parsed.success) {
      setMessage(parsed.error.issues[0]?.message ?? "Check the task details.");
      return;
    }
    setBusy(true);
    try {
      const result = await invoke<{ task: WorkspaceTask; changed: boolean }>("update_workspace_task", {
        workspaceId: selectedWorkspace.id,
        taskId: editingPersonalTaskId,
        title: parsed.data.title,
        description: parsed.data.description
      });
      setPersonalTasks(previous => previous.map(task => task.id === result.task.id ? result.task : task));
      setEditingPersonalTaskId(null);
      setMessage(result.changed ? "Personal task updated." : "No task changes to save.");
    } catch (error) {
      setMessage(String(error));
    } finally {
      setBusy(false);
    }
  }

  async function updatePersonalTaskStatus(task: WorkspaceTask, status: WorkspaceTask["status"]) {
    if (busy || selectedWorkspace?.kind !== "personal") return;
    setBusy(true);
    try {
      const result = await invoke<{ task: WorkspaceTask; changed: boolean }>("set_workspace_task_status", {
        workspaceId: selectedWorkspace.id,
        taskId: task.id,
        status
      });
      setPersonalTasks(previous => previous.map(item => item.id === result.task.id ? result.task : item));
      setMessage(status === "completed" ? "Personal task completed." : "Personal task reopened.");
    } catch (error) {
      setMessage(String(error));
    } finally {
      setBusy(false);
    }
  }

  async function createPersonalTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || selectedWorkspace?.kind !== "personal") return;
    const parsed = taskInputSchema.safeParse({
      title: personalTaskTitle,
      description: personalTaskDescription
    });
    if (!parsed.success) {
      setMessage(parsed.error.issues[0]?.message ?? "Check the task details.");
      return;
    }
    setBusy(true);
    try {
      const result = await invoke<{ task: WorkspaceTask; replayed: boolean }>("create_workspace_task", {
        workspaceId: selectedWorkspace.id,
        title: parsed.data.title,
        description: parsed.data.description,
        idempotencyKey: crypto.randomUUID()
      });
      setPersonalTasks(previous => [result.task, ...previous.filter(task => task.id !== result.task.id)]);
      setPersonalTaskTitle("");
      setPersonalTaskDescription("");
      setMessage("Personal task created.");
    } catch (error) {
      setMessage(String(error));
    } finally {
      setBusy(false);
    }
  }

  async function createFirstVenture(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      busy ||
      selectedWorkspace?.kind !== "organization" ||
      !selectedWorkspace.organizationId ||
      !["owner", "administrator"].includes(selectedWorkspace.role)
    ) return;
    const slug = ventureName.trim().toLowerCase().normalize("NFKD")
      .replace(/\p{Diacritic}/gu, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 64)
      .replace(/-+$/g, "");
    const parsed = ventureInputSchema.safeParse({ name: ventureName, slug });
    if (!parsed.success) {
      setMessage(parsed.error.issues[0]?.message ?? "Check the venture details.");
      return;
    }
    setBusy(true);
    try {
      const result = await invoke<{ venture: { id: string } }>("create_venture", {
        organizationId: selectedWorkspace.organizationId,
        name: parsed.data.name,
        slug: parsed.data.slug
      });
      setVentureName("");
      await refresh(
        { organizationId: selectedWorkspace.organizationId, ventureId: result.venture.id },
        selectedWorkspace.id
      );
      navigate("/dashboard");
    } catch (error) {
      setMessage(String(error));
    } finally {
      setBusy(false);
    }
  }

  if (workspaces.length === 0 && scopes.length === 0 && !selectedScope) {
    const workspaceSlugPreview = workspaceName.trim().toLowerCase().normalize("NFKD").replace(/\p{Diacritic}/gu, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64).replace(/-+$/g, "");
    const ventureSlugPreview = firstVentureName.trim().toLowerCase().normalize("NFKD").replace(/\p{Diacritic}/gu, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64).replace(/-+$/g, "");
    return (
      <main className="min-h-screen bg-[#080d10] px-5 py-12 text-white">
        <section className="mx-auto flex min-h-[75vh] w-full max-w-2xl flex-col justify-center">
          <div className="mb-10">
            <div className="mb-5 flex items-center gap-3 text-xs font-semibold tracking-[0.24em] text-emerald-200"><span className="grid h-10 w-10 place-items-center rounded-2xl border border-emerald-200/20 bg-emerald-200/10 text-lg">S</span> SIDON</div>
            <span className="text-[10px] uppercase tracking-[0.22em] text-white/40">Your operating environment</span>
            <h1 className="mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">{personalWorkspace ? "Your personal workspace is ready." : "Let’s set up your workspace."}</h1>
            <p className="mt-4 max-w-xl text-sm leading-7 text-white/55">{personalWorkspace ? "Your private workspace is registered. Create an organisation workspace and its first venture to start using venture-scoped operations." : "Create a personal workspace for your own space, or set up an organisation workspace with its first venture."}</p>
          </div>
          <form className="space-y-6 rounded-3xl border border-white/10 bg-white/[0.035] p-6 sm:p-8" onSubmit={createInitialWorkspace}>
            <div className="space-y-2">
              <Label htmlFor="initial-workspace-name" className="text-xs text-white/65">Organisation workspace name</Label>
              <Input id="initial-workspace-name" value={workspaceName} onChange={event => setWorkspaceName(event.target.value)} placeholder="e.g. Richard’s workspace" minLength={2} maxLength={120} required className="h-12 rounded-xl border-white/10 bg-black/20 text-white placeholder:text-white/25" />
              {workspaceSlugPreview && <p className="text-xs text-white/35">Identifier: {workspaceSlugPreview}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="initial-venture-name" className="text-xs text-white/65">First venture</Label>
              <Input id="initial-venture-name" value={firstVentureName} onChange={event => setFirstVentureName(event.target.value)} placeholder="e.g. My first project" minLength={2} maxLength={120} required className="h-12 rounded-xl border-white/10 bg-black/20 text-white placeholder:text-white/25" />
              {ventureSlugPreview && <p className="text-xs text-white/35">Identifier: {ventureSlugPreview}</p>}
            </div>
            {message && <div className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm text-white/70" role="status">{message}</div>}
            <Button type="submit" disabled={busy || workspaceName.trim().length < 2 || firstVentureName.trim().length < 2 || workspaceSlugPreview.length < 2 || ventureSlugPreview.length < 2} className="h-12 w-full rounded-xl bg-emerald-200 font-semibold text-[#10201b] hover:bg-emerald-100">
              {busy ? "Creating workspace…" : "Create workspace and continue"} <AppIcon name="arrow" />
            </Button>
            <p className="text-center text-[11px] leading-5 text-white/35">Your organisation workspace starts with access limited to you.</p>
          </form>
          {!personalWorkspace && <section className="mt-5 rounded-3xl border border-emerald-200/15 bg-emerald-200/[0.04] p-6 sm:p-8">
            <span className="text-[10px] uppercase tracking-[0.22em] text-emerald-200/65">PERSONAL SPACE</span>
            <h2 className="mt-2 text-lg font-semibold text-white">Start with a personal workspace</h2>
            <p className="mt-2 text-sm leading-6 text-white/50">Create a private workspace that belongs to your identity. You can set up an organisation workspace separately whenever you need venture operations.</p>
            <div className="mt-4 flex flex-col gap-3 sm:flex-row">
              <Input value={personalWorkspaceName} onChange={event => setPersonalWorkspaceName(event.target.value)} minLength={2} maxLength={120} aria-label="Personal workspace name" className="h-11 rounded-xl border-white/10 bg-black/20 text-white placeholder:text-white/25" />
              <Button type="button" onClick={() => void createPersonalWorkspace()} disabled={busy || personalWorkspaceName.trim().length < 2} className="h-11 shrink-0 rounded-xl border border-emerald-200/20 bg-emerald-200/10 text-emerald-100 hover:bg-emerald-200/15">Create personal workspace</Button>
            </div>
          </section>}
          {personalWorkspace && <section className="mt-5 rounded-3xl border border-emerald-200/15 bg-emerald-200/[0.04] p-6">
            <span className="text-[10px] uppercase tracking-[0.22em] text-emerald-200/65">PERSONAL SPACE CREATED</span>
            <h2 className="mt-2 text-lg font-semibold text-white">{personalWorkspace.name}</h2>
            <p className="mt-2 text-sm leading-6 text-white/50">Owned by your identity. Organisation workspaces remain separate and can be created above.</p>
          </section>}
        </section>
      </main>
    );
  }

  if (!selectedWorkspace || selectedWorkspace.kind === "personal" || !selectedScope) {
    const emptyTitle = !selectedWorkspace
      ? "Choose a workspace"
      : selectedWorkspace.kind === "personal"
        ? selectedWorkspace.name
        : "No venture access yet";
    return (
      <main className="sidon-shell is-venture">
        <AppSidebar
          identityName={authStatus.identity?.displayName ?? "Authenticated identity"}
          ventureName={selectedWorkspace?.name ?? "Workspace"}
        />
        <section className="workspace">
          <WorkspaceHeader
            title={emptyTitle}
            health={health}
            scopes={scopes}
            workspaces={workspaces}
            selectedWorkspace={selectedWorkspace}
            personalWorkspace={personalWorkspace}
            selectedScope={selectedScope}
            identityName={authStatus.identity?.displayName ?? "Authenticated identity"}
            busy={busy}
            onWorkspaceChange={selectWorkspace}
            onScopeChange={selectScope}
            onCreatePersonalWorkspace={() => void createPersonalWorkspace()}
            onSignOut={() => void logout()}
            assistantPanelOpen={assistantPanelOpen}
            onToggleAssistant={() => setAssistantPanelOpen(value => !value)}
            showScopeSelector={selectedWorkspace?.kind === "organization"}
          />
          <div className="content sidon-content">
            <PageTransition routeKey={activePath}>
              {!selectedWorkspace && <section className="panel mx-auto mt-10 max-w-2xl space-y-4 p-8">
                <span className="section-kicker">WORKSPACE ACCESS</span>
                <h1 className="text-2xl font-semibold text-white">Choose where you want to work.</h1>
                <p className="text-sm leading-7 text-white/55">Select one of your accessible workspaces from the header. If none are available, create a personal workspace or ask an organisation owner to invite you.</p>
                {workspaces.map(workspace => <Button key={workspace.id} type="button" className="secondary-button w-full justify-between" onClick={() => selectWorkspace(workspace)}>
                  <span>{workspace.name}</span><span className="text-xs text-muted-foreground">{workspace.kind} · {workspace.role}</span>
                </Button>)}
              </section>}
              {selectedWorkspace?.kind === "personal" && activePath === "/conversations" && <PersonalConversationWorkspace
                workspaceName={selectedWorkspace.name}
                conversations={personalConversations}
                activeConversationId={activePersonalConversationId}
                messages={conversationMessages}
                models={ollamaModels}
                selectedModelId={selectedModelId}
                nvidiaModels={nvidiaFreeEndpoints.filter(model => (model.integrationStatus === "chat_api_integrated" && model.apiOperation === "chat_completions") || (model.integrationStatus === "specialist_api_integrated" && model.apiOperation === "multimodal_chat"))}
                nvidiaConfigured={nvidiaConfigured}
                providerMode={providerMode}
                selectedNvidiaModelId={selectedNvidiaModelId}
                loading={conversationLoading}
                sending={conversationSending}
                error={conversationError}
                draft={conversationDraft}
                onDraftChange={setConversationDraft}
                onCreate={() => void createPersonalConversationThread()}
                onSelect={conversationId => void openPersonalConversation(conversationId)}
                onModelChange={setSelectedModelId}
                onProviderChange={setProviderMode}
                onNvidiaModelChange={setSelectedNvidiaModelId}
                onSend={sendPersonalConversationMessage}
              />}
              {selectedWorkspace?.kind === "personal" && activePath === "/knowledge" && <PersonalKnowledgePage
                workspaceId={selectedWorkspace.id}
                workspaceName={selectedWorkspace.name}
              />}
              {selectedWorkspace?.kind === "personal" && activePath !== "/conversations" && activePath !== "/knowledge" && <section className="panel mx-auto mt-10 max-w-3xl space-y-5 p-8">
                <span className="section-kicker">PERSONAL WORKSPACE</span>
                <div><h1 className="text-3xl font-semibold text-white">{selectedWorkspace.name}</h1><p className="mt-2 text-sm text-white/50">Private to your authenticated identity · Owner</p></div>
                <p className="max-w-2xl text-sm leading-7 text-white/60">Your personal workspace is independent of any organisation or venture. Personal tasks, SIDON conversations and Knowledge Universe are available here. The local Knowledge Vault keeps personal knowledge documents as private, portable files.</p>
                <div className="grid gap-5 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
                  <form className="grid content-start gap-3 rounded-2xl border border-white/10 bg-black/20 p-5" onSubmit={createPersonalTask}>
                    <div><span className="section-kicker">PERSONAL TASKS</span><h2 className="mt-2 text-lg font-semibold text-white">Capture a task</h2></div>
                    <Label htmlFor="personal-task-title">Task title</Label>
                    <Input id="personal-task-title" value={personalTaskTitle} onChange={event => setPersonalTaskTitle(event.target.value)} minLength={1} maxLength={120} placeholder="What needs to get done?" required />
                    <Label htmlFor="personal-task-description">Details (optional)</Label>
                    <Textarea id="personal-task-description" value={personalTaskDescription} onChange={event => setPersonalTaskDescription(event.target.value)} maxLength={2000} rows={3} placeholder="Add context or the intended outcome..." />
                    <Button type="submit" disabled={busy || personalTaskTitle.trim().length < 1}>Add personal task</Button>
                  </form>
                  <section className="rounded-2xl border border-white/10 bg-black/20 p-5">
                    <div className="flex items-center justify-between gap-3"><div><span className="section-kicker">YOUR WORK</span><h2 className="mt-2 text-lg font-semibold text-white">Personal tasks</h2></div><span className="text-xs text-white/40">{personalTasks.length} total</span></div>
                    {personalTasks.length === 0 ? <p className="mt-6 rounded-xl border border-dashed border-white/10 p-5 text-sm leading-6 text-white/40">No personal tasks yet. Add your first task to start organising work outside an organisation workspace.</p> : <div className="mt-4 grid gap-2">
                      {personalTasks.map(task => <article key={task.id} className="rounded-xl border border-white/10 bg-white/[0.025] p-4">
                        {editingPersonalTaskId === task.id ? <form className="grid gap-3" onSubmit={savePersonalTaskEdit}>
                          <Label htmlFor={`edit-personal-task-title-${task.id}`}>Task title</Label>
                          <Input id={`edit-personal-task-title-${task.id}`} value={editingPersonalTaskTitle} onChange={event => setEditingPersonalTaskTitle(event.target.value)} maxLength={120} required />
                          <Label htmlFor={`edit-personal-task-description-${task.id}`}>Details</Label>
                          <Textarea id={`edit-personal-task-description-${task.id}`} value={editingPersonalTaskDescription} onChange={event => setEditingPersonalTaskDescription(event.target.value)} maxLength={2000} rows={3} />
                          <div className="flex justify-end gap-2">
                            <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => setEditingPersonalTaskId(null)}>Cancel</Button>
                            <Button type="submit" size="sm" disabled={busy || editingPersonalTaskTitle.trim().length < 1}>Save changes</Button>
                          </div>
                        </form> : <>
                          <div className="flex items-start justify-between gap-3"><h3 className="text-sm font-medium text-white">{task.title}</h3><span className="shrink-0 rounded-full border border-white/10 px-2 py-1 text-[9px] uppercase tracking-wider text-white/45">{task.status}</span></div>
                          {task.description && <p className="mt-2 whitespace-pre-wrap text-xs leading-6 text-white/45">{task.description}</p>}
                          <div className="mt-3 flex items-center justify-between gap-3">
                            <p className="text-[10px] text-white/30">{new Date(task.createdAt).toLocaleString()}</p>
                            <div className="flex items-center gap-1">
                              <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => beginPersonalTaskEdit(task)}>Edit</Button>
                              {task.status === "archived" ? <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => void updatePersonalTaskStatus(task, "queued")}>Restore</Button> : <>
                                <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => void updatePersonalTaskStatus(task, task.status === "completed" ? "queued" : "completed")}>
                                  {task.status === "completed" ? "Reopen" : "Mark complete"}
                                </Button>
                                <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => void updatePersonalTaskStatus(task, "archived")}>Archive</Button>
                              </>}
                            </div>
                          </div>
                        </>}
                      </article>)}
                    </div>}
                  </section>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/[0.025] p-4 text-xs leading-6 text-white/45">Your organisation workspaces remain separate. Use the workspace selector above to switch back to an organisation and its ventures.</div>
                <Button type="button" className="secondary-button" onClick={() => setOrganizationSetupOpen(value => !value)}>
                  {organizationSetupOpen ? "Close organisation setup" : "Create an organisation workspace"}
                </Button>
                {organizationSetupOpen && <form className="grid gap-3 rounded-xl border border-white/10 bg-black/20 p-4" onSubmit={createInitialWorkspace}>
                  <Label htmlFor="personal-org-name">Organisation workspace name</Label>
                  <Input id="personal-org-name" value={workspaceName} onChange={event => setWorkspaceName(event.target.value)} minLength={2} maxLength={120} required />
                  <Label htmlFor="personal-org-venture">First venture name</Label>
                  <Input id="personal-org-venture" value={firstVentureName} onChange={event => setFirstVentureName(event.target.value)} minLength={2} maxLength={120} required />
                  <Button type="submit" disabled={busy || workspaceName.trim().length < 2 || firstVentureName.trim().length < 2}>Create workspace and venture</Button>
                </form>}
              </section>}
              {selectedWorkspace?.kind === "organization" && !selectedScope && <section className="panel mx-auto mt-10 max-w-3xl space-y-4 p-8">
                <span className="section-kicker">ORGANISATION WORKSPACE</span>
                <h1 className="text-2xl font-semibold text-white">{selectedWorkspace.name}</h1>
                <p className="text-sm leading-7 text-white/55">You have workspace membership, but no active venture scope is available to this identity. Venture-scoped tools stay unavailable until a venture exists and access is granted.</p>
                {["owner", "administrator"].includes(selectedWorkspace.role) ? <form className="grid gap-3 rounded-xl border border-white/10 bg-black/20 p-4" onSubmit={createFirstVenture}>
                  <Label htmlFor="first-workspace-venture">Create the first venture</Label>
                  <Input id="first-workspace-venture" value={ventureName} onChange={event => setVentureName(event.target.value)} minLength={2} maxLength={120} placeholder="e.g. Product Studio" required />
                  <Button type="submit" disabled={busy || ventureName.trim().length < 2}>Create venture</Button>
                </form> : <p className="text-xs text-white/40">Ask a workspace owner or administrator to create a venture or grant you access to an existing one.</p>}
              </section>}
            </PageTransition>
          </div>
        </section>
      </main>
    );
  }

  const isPortfolio = activePath === "/ventures";

  return (
    <main className={isPortfolio ? "sidon-shell is-portfolio" : activePath === "/conversations" ? "sidon-shell is-venture is-chat" : "sidon-shell is-venture"}>
      <AppSidebar
        identityName={authStatus.identity?.displayName ?? "Authenticated identity"}
        ventureName={selectedScope?.ventureName ?? "Venture"}
      />

      <section className="workspace">
        {activePath !== "/conversations" && <WorkspaceHeader
          title={getRouteTitle(activePath)}
          health={health}
          scopes={scopes}
          workspaces={workspaces}
          selectedWorkspace={selectedWorkspace}
          personalWorkspace={personalWorkspace}
          selectedScope={selectedScope}
          identityName={authStatus.identity?.displayName ?? "Authenticated identity"}
          busy={busy}
          onWorkspaceChange={selectWorkspace}
          onScopeChange={selectScope}
          onCreatePersonalWorkspace={() => void createPersonalWorkspace()}
          onSignOut={() => void logout()}
          assistantPanelOpen={assistantPanelOpen}
          onToggleAssistant={() => setAssistantPanelOpen(value => !value)}
          showScopeSelector={selectedWorkspace.kind === "organization"}
        />}

        <div className={activePath === "/conversations" ? "content sidon-content sidon-assistant-content" : assistantPanelOpen ? "content sidon-content sidon-content-with-assistant" : "content sidon-content"}>
          <PageTransition routeKey={activePath}>
          {!isPortfolio && activePath !== "/conversations" && <div className="sidon-page-heading">
            <div><span className="sidon-page-eyebrow">{activePath === "/models" ? "SIDON / INTELLIGENCE" : activePath === "/conversations" ? "SIDON / AI WORKSPACE" : "VENTURE ENVIRONMENT"}</span><h1>{activePath === "/dashboard" ? selectedScope?.ventureName ?? "Venture overview" : getRouteTitle(activePath)}</h1></div>
            <span className="sidon-page-context">LOCAL-FIRST · FOUNDER CONTROLLED</span>
          </div>}
          {activePath === "/dashboard" && <VentureOverviewPage
            scope={selectedScope}
            health={health}
            operations={operations}
            busy={busy}
            requestText={ventureRequestText}
            onRequestTextChange={setVentureRequestText}
            onSubmitRequest={submitVentureRequest}
            onOpenOperations={() => navigate("/operations")}
            onOpenConversations={() => navigate("/conversations")}
          />}

          {activePath === "/dashboard" && <ProjectRepositoriesPanel
            scope={selectedScope}
            health={health}
            canRead={workspacePermissions.includes("project.read")}
            canManage={workspacePermissions.includes("project.manage")}
          />}

          {activePath === "/ventures" && <VenturesPage
            scopes={scopes}
            selectedScope={selectedScope}
            busy={busy}
            health={health}
            canCreateVenture={workspacePermissions.includes("venture.manage")}
            formOpen={ventureFormOpen}
            ventureName={ventureName}
            onFormOpenChange={setVentureFormOpen}
            onVentureNameChange={setVentureName}
            onCreateVenture={createVenture}
            onScopeSelect={openVenture}
            onOpenAssistant={() => navigate("/conversations")}
          />}


          {activePath === "/work" && <TaskWorkspace
            activePath={activePath}
            tasks={tasks}
            busy={busy}
            health={health}
            selectedScope={selectedScope}
            canCreateTask={workspacePermissions.includes("task.create")}
            taskFormOpen={taskFormOpen}
            title={title}
            description={description}
            selectedTask={selectedTask}
            diagnostics={diagnostics}
            onTaskFormOpenChange={setTaskFormOpen}
            onTitleChange={setTitle}
            onDescriptionChange={setDescription}
            onCreateTask={createTask}
            onSelectedTaskChange={setSelectedTask}
            onRestartRuntime={() => void restart()}
            onDiagnosticsToggle={() => setDiagnostics(value => !value)}
            onCrashRuntime={() => void crash()}
          />}


          {activePath === "/conversations" && <ConversationWorkspace
            scope={selectedScope}
            scopes={scopes}
            workspaces={workspaces}
            selectedWorkspace={selectedWorkspace}
            onWorkspaceChange={selectWorkspace}
            onScopeChange={selectScope}
            conversations={conversations}
            messages={conversationMessages}
            activeConversationId={activeConversationId}
            models={ollamaModels}
            selectedModelId={selectedModelId}
            nvidiaModels={nvidiaFreeEndpoints.filter(model => (model.integrationStatus === "chat_api_integrated" && model.apiOperation === "chat_completions") || (model.integrationStatus === "specialist_api_integrated" && model.apiOperation === "multimodal_chat"))}
            nvidiaConfigured={nvidiaConfigured}
            nvidiaError={nvidiaError}
            providerMode={providerMode}
            selectedNvidiaModelId={selectedNvidiaModelId}
            loading={conversationLoading}
            sending={conversationSending}
            canSendMessages={workspacePermissions.includes("conversation.create")}
            error={conversationError}
            draft={conversationDraft}
            onDraftChange={setConversationDraft}
            onCreateConversation={() => void createConversationThread()}
            onSelectConversation={conversationId => void openConversation(conversationId)}
            onModelChange={setSelectedModelId}
            onProviderModeChange={setProviderMode}
            onNvidiaModelChange={setSelectedNvidiaModelId}
            onSend={sendConversationMessage}
            onOpenModelHub={() => navigate("/models")}
          />}

          {activePath === "/knowledge" && (workspacePermissions.includes("knowledge.read") ? <KnowledgePage scope={selectedScope} canCreate={workspacePermissions.includes("knowledge.create")} /> : <section className="panel"><p className="text-sm text-muted-foreground">Your workspace role does not include Knowledge Universe access.</p></section>)}
          {activePath === "/members" && <WorkspaceMembersPage scope={selectedScope} currentActorId={authStatus.identity?.id ?? ""} onAccepted={() => refresh()} />}

          {activePath === "/models" && <ModelHubPage
            ollamaStatus={ollamaStatus}
            ollamaModels={ollamaModels}
            loading={ollamaLoading}
            error={ollamaError}
            nvidiaConfigured={nvidiaConfigured}
            nvidiaBusy={nvidiaBusy}
            nvidiaError={nvidiaError}
            nvidiaTestResult={nvidiaTestResult}
            nvidiaConversationSharingEnabled={nvidiaConversationSharingEnabled}
            onNvidiaConversationSharingChange={enabled => {
              setNvidiaConversationSharingEnabled(enabled);
              try { window.localStorage.setItem("sidon.nvidiaConversationSharingEnabled", String(enabled)); } catch { /* Keep the in-memory preference for this session. */ }
            }}
            onSaveNvidiaApiKey={saveNvidiaApiKey}
            onTestNvidiaConnection={testNvidiaConnection}
            onRemoveNvidiaApiKey={removeNvidiaApiKey}
            onRefresh={() => void refreshOllama()}
          />}

          {activePath === "/agents" && !workspacePermissions.includes("agent.read") && <section className="panel"><p className="text-sm text-muted-foreground">Your workspace role does not include agent registry access.</p></section>}
          {activePath === "/agents" && workspacePermissions.includes("agent.read") && <AgentsPage
            agents={agents}
            assignments={agentAssignments}
            runs={agentRuns}
            operations={operations}
            busy={busy}
            health={health}
            hasScope={Boolean(selectedScope)}
            scope={selectedScope}
            canReadProjects={workspacePermissions.includes("project.read")}
            canIssueRepositoryGrants={authStatus?.identity?.actorType === "founder"}
            canManage={workspacePermissions.includes("agent.manage")}
            canQueueRuns={workspacePermissions.includes("agent.manage") && authStatus?.identity?.actorType === "founder"}
            canVerifyRuns={workspacePermissions.includes("agent.manage") && authStatus?.identity?.actorType === "founder"}
            canActivateAgents={workspacePermissions.includes("agent.manage") && authStatus?.identity?.actorType === "founder"}
            formOpen={agentFormOpen}
            mission={agentMission}
            responsibilities={agentResponsibilities}
            agentId={agentId}
            name={agentName}
            role={agentRole}
            budgetPolicyRef={agentBudgetPolicyRef}
            learningObjectives={agentLearningObjectives}
            onUseTemplate={useAgentTemplate}
            onFormOpenChange={handleAgentFormOpenChange}
            onAgentIdChange={setAgentId}
            onNameChange={setAgentName}
            onRoleChange={setAgentRole}
            onBudgetPolicyRefChange={setAgentBudgetPolicyRef}
            onLearningObjectivesChange={setAgentLearningObjectives}
            onMissionChange={setAgentMission}
            onResponsibilitiesChange={setAgentResponsibilities}
            onEvaluateAgent={evaluateAgentReadiness}
            onActivateAgent={activateAgent}
            onCreateAgent={createAgent}
            onRevokeRepositoryGrant={revokeAgentRepositoryGrant}
            onCreateAssignment={createAgentAssignment}
            onDecideAssignment={decideAgentAssignment}
            onLoadAssignmentHistory={loadAgentAssignmentHistory}
            onCreateRun={createAgentRun}
            onLoadRunHistory={loadAgentRunHistory}
            onVerifyRun={verifyAgentRun}
            onRefresh={() => void refresh()}
          />}

          {activePath === "/operations" && <OperationsPage
            operations={operations}
            busy={busy}
            health={health}
            hasScope={Boolean(selectedScope)}
            scope={selectedScope}
            canReadProjects={workspacePermissions.includes("project.read")}
            canCreateOperation={workspacePermissions.includes("operation.create")}
            formOpen={operationFormOpen}
            objective={objective}
            category={category}
            priority={priority}
            cancelTarget={operationCancelTarget}
            detailTarget={operationDetailTarget}
            history={operationHistory}
            historyLoading={operationHistoryLoading}
            historyError={operationHistoryError}
            onInspectOperation={operation => void inspectOperation(operation)}
            onCloseOperationDetail={() => { setOperationDetailTarget(null); setOperationHistory(null); setOperationHistoryError(""); }}
            onFormOpenChange={setOperationFormOpen}
            onObjectiveChange={setObjective}
            onCategoryChange={setCategory}
            onPriorityChange={setPriority}
            onCreateOperation={createOperation}
            onCancelTargetChange={setOperationCancelTarget}
            onCancelOperation={operation => void cancelOperation(operation)}
          />}

          {["/procedures", "/approvals"].includes(activePath) && !workspacePermissions.includes("procedure.read") && <section className="panel"><p className="text-sm text-muted-foreground">Your workspace role does not include access to procedures and approvals.</p></section>}
          {["/procedures", "/approvals"].includes(activePath) && workspacePermissions.includes("procedure.read") && <section className="panel procedures-panel">
            <div className="panel-heading">
              <div><span className="section-kicker">PROCEDURE REGISTRY</span><h2>{activePath === "/approvals" ? "Approval queue" : "Standard operating procedures"}</h2></div>
              <div className="section-actions"><span className="count-pill">{procedures.length}</span>{workspacePermissions.includes("procedure.create") && <Button className="quiet-button" onClick={() => setProcedureFormOpen(value => !value)} disabled={busy}><AppIcon name="plus" /> {procedureFormOpen ? "Close draft form" : "New SOP draft"}</Button>}</div>
            </div>
            <p className="procedure-intro">Procedures are versioned and immutable. Each review and approval is bound to a distinct authenticated identity; the runtime rejects self-review and self-approval. Publication remains blocked until a trusted exact-payload human approval path is connected.</p>
<Sheet open={workspacePermissions.includes("procedure.create") && procedureFormOpen} onOpenChange={setProcedureFormOpen}>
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
                <div className="form-footer"><span>Starter template only: replace and verify every step and criterion. Saved as an immutable draft; the server calculates its SHA-256 digest.</span><Button className="primary-button" type="submit" disabled={busy || !health || !selectedScope || procedureRiskClasses.length === 0}><AppIcon name="plus" /> Save SOP draft</Button></div>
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
                      : workspacePermissions.includes("procedure.review") ? <Button variant="outline" className="operation-review" onClick={() => setReviewFormKey(`${procedure.definition.id}:${procedure.definition.version}`)} disabled={busy}>Review</Button> : <small>Reviewer permission required</small>)}
                    {procedure.currentLifecycle === "reviewed" && <small>Separate approver required</small>}
                    {procedure.currentLifecycle === "reviewed" && procedure.definition.createdBy !== authStatus.identity?.id && workspacePermissions.includes("procedure.publish.approve") && <Button className="operation-review" onClick={() => setProcedureApprovalTarget(procedure)} disabled={busy}>Approve</Button>}
                    {procedure.currentLifecycle === "approved" && procedure.definition.createdBy === authStatus.identity?.id && (
                      publicationRequests.some(request => request.procedureId === procedure.definition.id && request.version === procedure.definition.version)
                        ? <small>Publication approval pending</small>
                        : workspacePermissions.includes("procedure.create")
                          ? <Button className="operation-review" onClick={() => { setPublicationRequestReason(""); setPublicationRequestTarget(procedure); }} disabled={busy}>Request publication</Button>
                          : <small>Publication request permission required</small>
                    )}
                    {procedure.currentLifecycle === "approved" && procedure.definition.createdBy !== authStatus.identity?.id && <small>Awaiting author publication request</small>}
                    <Button variant="ghost" className="operation-history" onClick={() => void viewProcedureHistory(procedure)} disabled={busy}>History</Button>
                    {["proposed", "draft", "reviewed"].includes(procedure.currentLifecycle) && workspacePermissions.includes("procedure.create") && <Button className="operation-cancel" onClick={() => setProcedureRejectTarget(procedure)} disabled={busy}>Reject</Button>}
                  </div>
<Sheet open={workspacePermissions.includes("procedure.review") && reviewFormKey === `${procedure.definition.id}:${procedure.definition.version}`} onOpenChange={(open) => { if (!open) setReviewFormKey(""); }}>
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

          {activePath === "/identity" && <SecuritySettingsPage />}

          {activePath === "/identity" && authStatus.identity?.id === "founder:local" && (
            <section className="panel identities-panel">
              <div className="panel-heading">
                <div><span className="section-kicker">GOVERNANCE ACCESS</span><h2>Authenticated identities</h2></div>
                <div className="section-actions"><span className="count-pill">{identities.length}</span><Button className="quiet-button" onClick={() => setIdentityFormOpen(value => !value)} disabled={busy}><AppIcon name="plus" /> {identityFormOpen ? "Close form" : "Provision identity"}</Button></div>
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
          {activePath !== "/conversations" && assistantPanelOpen && <JarvisConversationDock
            scope={selectedScope}
            conversations={conversations}
            messages={conversationMessages}
            activeConversationId={activeConversationId}
            models={ollamaModels}
            selectedModelId={selectedModelId}
            nvidiaModels={nvidiaFreeEndpoints.filter(model => (model.integrationStatus === "chat_api_integrated" && model.apiOperation === "chat_completions") || (model.integrationStatus === "specialist_api_integrated" && model.apiOperation === "multimodal_chat"))}
            nvidiaConfigured={nvidiaConfigured}
            nvidiaError={nvidiaError}
            providerMode={providerMode}
            selectedNvidiaModelId={selectedNvidiaModelId}
            loading={conversationLoading}
            sending={conversationSending}
            error={conversationError}
            draft={conversationDraft}
            onDraftChange={setConversationDraft}
            onCreateConversation={() => void createConversationThread()}
            onSelectConversation={conversationId => void openConversation(conversationId)}
            onModelChange={setSelectedModelId}
            onProviderModeChange={setProviderMode}
            onNvidiaModelChange={setSelectedNvidiaModelId}
            onSend={sendConversationMessage}
            onOpenModelHub={() => navigate("/models")}
            onClose={() => setAssistantPanelOpen(false)}
          />}
        </div>
      </section>
    </main>
  );
}
