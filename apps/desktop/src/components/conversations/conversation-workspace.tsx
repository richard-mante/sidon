import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { scopeKey, type Conversation, type ConversationMessage, type OllamaModelSummary, type Scope, type Workspace } from "@/app/contracts";
import { resolveNavigationCommand } from "@/app/routes";
import type { NvidiaFreeEndpoint } from "@sidon/contracts";
import { AppIcon } from "@/components/ui/app-icon";
import { AssistantPresence } from "@/components/conversations/assistant-presence";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type Props = {
  scope: Scope | null; scopes: Scope[]; workspaces: Workspace[]; selectedWorkspace: Workspace; onWorkspaceChange: (workspace: Workspace) => void; onScopeChange: (scope: Scope) => void; conversations: Conversation[]; messages: ConversationMessage[];
  activeConversationId: string; models: OllamaModelSummary[]; selectedModelId: string;
  nvidiaModels: NvidiaFreeEndpoint[]; nvidiaConfigured: boolean; nvidiaError: string;
  providerMode: "ollama" | "nvidia-nim"; selectedNvidiaModelId: string;
  loading: boolean; sending: boolean; canSendMessages: boolean; error: string; draft: string;
  onDraftChange: (value: string) => void; onCreateConversation: () => void;
  onSelectConversation: (id: string) => void; onModelChange: (id: string) => void;
  onProviderModeChange: (provider: "ollama" | "nvidia-nim") => void;
  onNvidiaModelChange: (id: string) => void;
  onSend: (event: FormEvent<HTMLFormElement>, provider: "ollama" | "nvidia-nim", modelId: string) => void;
  onOpenModelHub: () => void;
};

function time(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(date);
}

export function ConversationWorkspace(props: Props) {
  const {
    scope, scopes, workspaces, selectedWorkspace, onWorkspaceChange, onScopeChange, conversations, messages, activeConversationId, models, selectedModelId, nvidiaModels,
    nvidiaConfigured, nvidiaError, providerMode, selectedNvidiaModelId, loading, sending, canSendMessages, error,
    draft, onDraftChange, onCreateConversation, onSelectConversation, onModelChange,
    onProviderModeChange, onNvidiaModelChange, onSend, onOpenModelHub
  } = props;
  const threadRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const [query, setQuery] = useState("");
  const [historyOpen, setHistoryOpen] = useState(false);
  const [conversationPanelOpen, setConversationPanelOpen] = useState(true);
  const activeConversation = conversations.find(item => item.id === activeConversationId);
  const filtered = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    return term ? conversations.filter(item => item.title.toLocaleLowerCase().includes(term) || (item.lastMessagePreview ?? "").toLocaleLowerCase().includes(term)) : conversations;
  }, [conversations, query]);
  const modelLabel = providerMode === "nvidia-nim"
    ? nvidiaModels.find(item => item.apiModelId === selectedNvidiaModelId)?.name ?? "NVIDIA · choose model"
    : models.find(item => item.id === selectedModelId || item.model === selectedModelId)?.name ?? "Ollama · choose model";
  const modelReady = providerMode === "ollama" ? models.length > 0 : nvidiaConfigured && nvidiaModels.length > 0;
  const navigationIntent = resolveNavigationCommand(draft);
  const disabled = !activeConversation || (providerMode === "ollama" ? !models.length : !nvidiaConfigured || !nvidiaModels.length) || sending;

  useEffect(() => {
    const thread = threadRef.current;
    if (thread) thread.scrollTo({ top: thread.scrollHeight, behavior: loading ? "auto" : "smooth" });
  }, [activeConversationId, loading, messages.length, sending]);

  if (!scope) return <section className="jarvis-interface jarvis-no-scope"><div className="jarvis-no-scope-core"><AssistantPresence state="unavailable" provider="Venture context required" /><h1>Choose a venture to begin.</h1><p>SIDON keeps conversations and private knowledge within their authorized venture boundaries.</p><Link to="/ventures">Open ventures <AppIcon name="arrow" /></Link></div></section>;

  function submit(event: FormEvent<HTMLFormElement>) {
    onSend(event, providerMode, providerMode === "ollama" ? selectedModelId : selectedNvidiaModelId);
  }

  return (
    <section className={conversationPanelOpen ? "jarvis-interface has-conversation-panel" : "jarvis-interface has-conversation-panel is-panel-collapsed"} aria-label="SIDON JARVIS interface">
      <aside className={historyOpen ? "jarvis-history is-open" : "jarvis-history"} aria-label="Conversation history">
        <div className="jarvis-history-top">
          <div className="jarvis-history-brand"><span className="jarvis-brand-glyph">S</span><div><strong>SIDON</strong><small>MEMORY STREAM</small></div></div>
          <Button type="button" variant="ghost" size="sm" onClick={() => setHistoryOpen(false)} aria-label="Close history">×</Button>
        </div>
        <Button type="button" className="jarvis-new-session" onClick={onCreateConversation} disabled={loading || sending || !canSendMessages}><AppIcon name="plus" /> New session</Button>
        <label className="jarvis-history-search"><span>⌕</span><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search memory" aria-label="Search conversations" /></label>
        <div className="jarvis-history-list">
          {loading && conversations.length === 0 && <p className="jarvis-history-empty">Loading memory…</p>}
          {!loading && filtered.length === 0 && <p className="jarvis-history-empty">{query ? "No matching sessions." : "Your conversations will appear here."}</p>}
          {filtered.map(item => <button key={item.id} type="button" onClick={() => { onSelectConversation(item.id); setHistoryOpen(false); }} aria-current={activeConversationId === item.id ? "page" : undefined} className={activeConversationId === item.id ? "jarvis-history-item is-active" : "jarvis-history-item"}><strong>{item.title || "New session"}</strong><span>{item.lastMessagePreview || "No messages yet"}</span><time>{time(item.updatedAt)}</time></button>)}
        </div>
        <div className="jarvis-history-footer"><i /> Venture-scoped memory <span>{scope.ventureName}</span></div>
      </aside>
      {historyOpen && <button type="button" className="jarvis-history-backdrop" aria-label="Close history" onClick={() => setHistoryOpen(false)} />}

      <div className="jarvis-main">
        <header className="jarvis-topbar">
          <div className="jarvis-topbar-left">
            <Button type="button" variant="ghost" size="sm" className="jarvis-history-trigger" onClick={() => setHistoryOpen(true)} aria-label="Open conversation history">☰</Button>
            <div className="jarvis-wordmark"><span className="jarvis-wordmark-icon">S</span><strong>SIDON</strong><small>INTELLIGENCE SYSTEM</small></div>
            <span className="jarvis-topbar-divider" />
            <Select value={selectedWorkspace.id} disabled={loading || sending} onValueChange={value => { const next = workspaces.find(item => item.id === value); if (next) onWorkspaceChange(next); }}>
              <SelectTrigger aria-label="Active workspace" className="jarvis-venture-select"><SelectValue /></SelectTrigger>
              <SelectContent>{workspaces.map(item => <SelectItem key={item.id} value={item.id}>{item.name} · {item.kind === "personal" ? "Personal" : "Organisation"}</SelectItem>)}</SelectContent>
            </Select>
            <Select value={scopeKey(scope)} disabled={loading || sending} onValueChange={value => { const next = scopes.find(item => item.organizationId === selectedWorkspace.organizationId && scopeKey(item) === value); if (next) onScopeChange(next); }}>
              <SelectTrigger aria-label="Active venture" className="jarvis-venture-select"><SelectValue /></SelectTrigger>
              <SelectContent>{scopes.filter(item => item.organizationId === selectedWorkspace.organizationId).map(item => <SelectItem key={scopeKey(item)} value={scopeKey(item)}>{item.ventureName}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="jarvis-topbar-right">
            <span className="jarvis-system-status"><i /> {modelReady ? "MODEL READY" : "MODEL STANDBY"}</span>
            <Button type="button" variant="ghost" size="sm" className="jarvis-panel-toggle" onClick={() => setConversationPanelOpen(value => !value)} aria-expanded={conversationPanelOpen}>{conversationPanelOpen ? "Hide conversation" : "Open conversation"}</Button>
            <Button type="button" variant="ghost" size="sm" className="jarvis-new-session-top" onClick={onCreateConversation} disabled={loading || sending || !canSendMessages}><AppIcon name="plus" /><span>New session</span></Button>
          </div>
        </header>

        <div className="jarvis-operating-stage">
          <main className="jarvis-presence-stage">
            <div className="jarvis-cockpit-grid" aria-hidden="true"><span /><span /><span /><span /></div>
            <div className="jarvis-stage-meta"><span><i /> SIDON CENTRAL</span><span>PERSONAL INTELLIGENCE · 01</span></div>
            <section className="jarvis-presence-zone">
              <div className="jarvis-presence-overline"><span className="jarvis-live-pulse" /> {sending ? "PROCESSING REQUEST" : modelReady ? "PRESENCE ONLINE" : "MODEL CONNECTION REQUIRED"}</div>
              <div className="jarvis-presence-wrap">
                <div className="jarvis-presence-backlight" />
                <AssistantPresence state={sending ? "thinking" : modelReady ? "ready" : "unavailable"} provider={modelLabel} />
                <div className="jarvis-presence-coordinate jarvis-coordinate-a">SIDON / 00{sending ? "2" : "1"}</div>
                <div className="jarvis-presence-coordinate jarvis-coordinate-b">NEURAL FIELD · ACTIVE</div>
              </div>
              <div className="jarvis-presence-caption">
                <span>{sending ? "PROCESSING" : "AT YOUR SERVICE"}</span>
                <h1>{sending ? "I'm working on it." : activeConversation && messages.length ? "I'm listening." : "What shall we work on?"}</h1>
                <p>{sending ? "Your selected model is processing this request." : "Your ventures, agents, knowledge and operations converge here."}</p>
              </div>
            </section>
            <div className="jarvis-stage-footer">
              <span>CONTEXT · {scope.ventureName.toUpperCase()}</span>
              <span>VOICE ENGINE · NOT CONNECTED</span>
              <span>MODEL · {modelLabel}</span>
            </div>
          </main>

          <aside className="jarvis-conversation-panel" aria-label="Conversation with SIDON">
            <header className="jarvis-panel-header">
              <div><span>CONVERSATION CHANNEL</span><strong>{activeConversation?.title || "New session"}</strong></div>
              <div className="jarvis-panel-header-actions">
                <Button type="button" variant="ghost" size="sm" onClick={() => setHistoryOpen(true)} aria-label="Browse conversation history">History</Button>
                <Button type="button" variant="ghost" size="sm" onClick={() => setConversationPanelOpen(false)} aria-label="Hide conversation panel" className="jarvis-panel-close">×</Button>
              </div>
            </header>
            <div ref={threadRef} className="jarvis-conversation-thread" aria-live="polite">
              {messages.length === 0 && !loading && <div className="jarvis-empty-conversation"><span className="jarvis-empty-mark">S</span><strong>Ready when you are.</strong><p>Give SIDON an objective, ask a question or tell it what to investigate.</p></div>}
              {messages.map(message => <article key={message.id} className={message.role === "user" ? "jarvis-panel-message is-user" : "jarvis-panel-message is-assistant"}><div className="jarvis-panel-message-meta"><span>{message.role === "user" ? "YOU" : message.role === "assistant" ? "SIDON" : message.role.toUpperCase()}</span><time>{time(message.createdAt)}</time></div><p>{message.content}</p></article>)}
              {sending && <div className="jarvis-panel-thinking"><i /><i /><i /><span>SIDON IS REASONING</span></div>}
              {loading && <p className="jarvis-panel-loading">Retrieving conversation…</p>}
            </div>
            <div className="jarvis-panel-composer">
              <div className="jarvis-voice-status"><span className="jarvis-voice-status-icon">◉</span><div><strong>Voice interface</strong><span>Not connected yet · text is available</span></div><span className="jarvis-engine-badge">OFFLINE</span></div>
              {error && <div role="alert" className="jarvis-error">{error}</div>}
              {providerMode === "nvidia-nim" && !nvidiaConfigured && <div className="jarvis-provider-note"><span>{nvidiaError || "Connect your NVIDIA key in Model Hub to use hosted inference."}</span><Button type="button" size="sm" variant="outline" onClick={onOpenModelHub}>Configure</Button></div>}
              <form onSubmit={submit} className="jarvis-message-composer">
                <Textarea ref={composerRef} value={draft} onChange={event => onDraftChange(event.target.value)} onKeyDown={event => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} placeholder="Message SIDON…" rows={3} maxLength={16000} disabled={!activeConversation || sending} className="jarvis-command-input" />
                <div className="jarvis-command-footer">
                  <div className="jarvis-model-controls">
                    <div className="jarvis-provider-switch"><button type="button" aria-pressed={providerMode === "ollama"} onClick={() => onProviderModeChange("ollama")}>LOCAL</button><button type="button" aria-pressed={providerMode === "nvidia-nim"} onClick={() => onProviderModeChange("nvidia-nim")}>NVIDIA</button></div>
                    {providerMode === "ollama" ? <Select value={selectedModelId || null} onValueChange={value => onModelChange(value ?? "")} disabled={!models.length || sending}><SelectTrigger aria-label="Choose local model" className="jarvis-model-select"><SelectValue placeholder={models.length ? "Choose model" : "No local models"} /></SelectTrigger><SelectContent>{models.map(model => <SelectItem key={model.id} value={model.id}>{model.name}</SelectItem>)}</SelectContent></Select> : <Select value={selectedNvidiaModelId || null} onValueChange={value => onNvidiaModelChange(value ?? "")} disabled={!nvidiaModels.length || sending}><SelectTrigger aria-label="Choose NVIDIA model" className="jarvis-model-select"><SelectValue placeholder={nvidiaModels.length ? "Choose model" : "No NVIDIA models"} /></SelectTrigger><SelectContent>{nvidiaModels.map(model => <SelectItem key={model.id} value={model.apiModelId}>{model.name}</SelectItem>)}</SelectContent></Select>}
                  </div>
                  <Button type="submit" disabled={(!navigationIntent && (!canSendMessages || disabled)) || !draft.trim()} className="jarvis-send-command">{sending ? "WORKING" : navigationIntent ? "OPEN" : "SEND"} <AppIcon name="arrow" /></Button>
                </div>
              </form>
              <div className="jarvis-command-footnote"><span><i /> PRIVATE TO {scope.ventureName.toUpperCase()}</span><span>ENTER TO SEND</span></div>
            </div>
          </aside>
          {!conversationPanelOpen && <button type="button" className="jarvis-reopen-panel" onClick={() => setConversationPanelOpen(true)}>Open conversation <AppIcon name="arrow" /></button>}
        </div>
      </div>
    </section>
  );
}
