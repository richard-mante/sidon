import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { scopeKey, type Conversation, type ConversationMessage, type OllamaModelSummary, type Scope } from "@/app/contracts";
import { resolveNavigationCommand } from "@/app/routes";
import type { NvidiaFreeEndpoint } from "@sidon/contracts";
import { AppIcon } from "@/components/ui/app-icon";
import { AssistantPresence } from "@/components/conversations/assistant-presence";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type Props = {
  scope: Scope | null; scopes: Scope[]; onScopeChange: (scope: Scope) => void; conversations: Conversation[]; messages: ConversationMessage[];
  activeConversationId: string; models: OllamaModelSummary[]; selectedModelId: string;
  nvidiaModels: NvidiaFreeEndpoint[]; nvidiaConfigured: boolean; nvidiaError: string;
  providerMode: "ollama" | "nvidia-nim"; selectedNvidiaModelId: string;
  loading: boolean; sending: boolean; error: string; draft: string;
  onDraftChange: (value: string) => void; onCreateConversation: () => void;
  onSelectConversation: (id: string) => void; onModelChange: (id: string) => void;
  onProviderModeChange: (provider: "ollama" | "nvidia-nim") => void;
  onNvidiaModelChange: (id: string) => void;
  onSend: (event: FormEvent<HTMLFormElement>, provider: "ollama" | "nvidia-nim", modelId: string, cloudConsent: boolean) => void;
  onOpenModelHub: () => void;
};

function time(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(date);
}

export function ConversationWorkspace(props: Props) {
  const {
    scope, scopes, onScopeChange, conversations, messages, activeConversationId, models, selectedModelId, nvidiaModels,
    nvidiaConfigured, nvidiaError, providerMode, selectedNvidiaModelId, loading, sending, error,
    draft, onDraftChange, onCreateConversation, onSelectConversation, onModelChange,
    onProviderModeChange, onNvidiaModelChange, onSend, onOpenModelHub
  } = props;
  const threadRef = useRef<HTMLDivElement>(null);
  const [cloudConsent, setCloudConsent] = useState(false);
  const [query, setQuery] = useState("");
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyCollapsed, setHistoryCollapsed] = useState(false);
  const activeConversation = conversations.find(item => item.id === activeConversationId);
  const filtered = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    return term ? conversations.filter(item => item.title.toLocaleLowerCase().includes(term) || (item.lastMessagePreview ?? "").toLocaleLowerCase().includes(term)) : conversations;
  }, [conversations, query]);
  const modelLabel = providerMode === "nvidia-nim"
    ? nvidiaModels.find(item => item.apiModelId === selectedNvidiaModelId)?.name ?? "NVIDIA · choose model"
    : models.find(item => item.id === selectedModelId || item.model === selectedModelId)?.name ?? "Ollama · choose model";
  const modelReady = providerMode === "ollama" ? models.length > 0 : nvidiaConfigured && nvidiaModels.length > 0;
  const disabled = !activeConversation || (providerMode === "ollama" ? !models.length : !nvidiaConfigured || !nvidiaModels.length) || sending;
  const inputDisabled = !activeConversation || sending;
  const navigationIntent = resolveNavigationCommand(draft);

  useEffect(() => {
    const thread = threadRef.current;
    if (thread) thread.scrollTo({ top: thread.scrollHeight, behavior: loading ? "auto" : "smooth" });
  }, [activeConversationId, loading, messages.length, sending]);

  if (!scope) return <section className="sidon-assistant-no-scope"><AssistantPresence state="unavailable" provider="Venture context required" /><h2>Choose a venture to begin.</h2><p>SIDON keeps conversations and private knowledge within their authorized venture boundaries.</p><Link to="/ventures" className="sidon-assistant-link">Choose or create a venture <AppIcon name="arrow" /></Link></section>;

  function submit(event: FormEvent<HTMLFormElement>) {
    onSend(event, providerMode, providerMode === "ollama" ? selectedModelId : selectedNvidiaModelId, cloudConsent);
    if (providerMode === "nvidia-nim") setCloudConsent(false);
  }

  return (
    <section className="sidon-assistant-shell">
      <div className="sidon-assistant-layout">
        <aside className={["sidon-chat-history", historyOpen ? "is-open" : "", historyCollapsed ? "is-collapsed" : ""].filter(Boolean).join(" ")} aria-label="Conversation history">
          <div className="sidon-chat-history-heading"><div><span className="sidon-chat-eyebrow">YOUR WORKSPACE</span><h2>Conversations</h2></div><Button type="button" size="sm" variant="ghost" className="sidon-chat-new" onClick={onCreateConversation} disabled={loading || sending} aria-label="New conversation"><AppIcon name="plus" /></Button></div>
          <label className="sidon-chat-search"><span aria-hidden="true">⌕</span><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search conversations" aria-label="Search conversations" />{query && <button type="button" onClick={() => setQuery("")} aria-label="Clear search">×</button>}</label>
          <div className="sidon-chat-history-list">
            {loading && conversations.length === 0 && <p className="sidon-chat-history-empty">Loading your conversations…</p>}
            {!loading && filtered.length === 0 && <p className="sidon-chat-history-empty">{query ? "No conversations match your search." : "Your conversations will appear here. Start a new one whenever you're ready."}</p>}
            {filtered.map(item => <button key={item.id} type="button" onClick={() => { onSelectConversation(item.id); setHistoryOpen(false); }} aria-current={activeConversationId === item.id ? "page" : undefined} className={activeConversationId === item.id ? "sidon-chat-history-item is-active" : "sidon-chat-history-item"}><span className="sidon-chat-history-item-title">{item.title || "New conversation"}</span><span className="sidon-chat-history-item-preview">{item.lastMessagePreview || "No messages yet"}</span><time>{time(item.updatedAt)}</time></button>)}
          </div>
          <div className="sidon-chat-history-footer"><span className="sidon-chat-privacy-dot" />Private to {scope.ventureName}</div>
        </aside>

        <div className="sidon-assistant-main">
          <header className="sidon-assistant-toolbar">
            <div className="sidon-assistant-context"><Button type="button" size="sm" variant="ghost" className="sidon-chat-history-toggle" onClick={() => { if (window.matchMedia("(max-width: 760px)").matches) setHistoryOpen(value => !value); else setHistoryCollapsed(value => !value); }} aria-expanded={window.matchMedia("(max-width: 760px)").matches ? historyOpen : !historyCollapsed} aria-label="Toggle conversation history">☰</Button><span className="sidon-assistant-wordmark">SIDON</span><span className="sidon-assistant-context-divider" /><Select value={scopeKey(scope)} onValueChange={value => { const nextScope = scopes.find(item => scopeKey(item) === value); if (nextScope) onScopeChange(nextScope); }}><SelectTrigger aria-label="Active venture" className="sidon-chat-scope-trigger"><SelectValue /></SelectTrigger><SelectContent>{scopes.map(item => <SelectItem key={scopeKey(item)} value={scopeKey(item)}>{item.ventureName}</SelectItem>)}</SelectContent></Select><span className="sidon-assistant-private">PRIVATE CONTEXT</span></div>
            <div className="sidon-assistant-toolbar-right"><span className="sidon-assistant-model-indicator"><i />{modelLabel}</span><Button type="button" size="sm" variant="ghost" onClick={onCreateConversation} disabled={loading || sending} className="sidon-new-thread"><AppIcon name="plus" /><span>New chat</span></Button></div>
          </header>
          {historyOpen && <button type="button" className="sidon-chat-history-backdrop" aria-label="Close conversation history" onClick={() => setHistoryOpen(false)} />}
          <section className="sidon-assistant-stage" aria-label="SIDON Jarvis interface">
            <AssistantPresence state={sending ? "thinking" : modelReady ? "ready" : "unavailable"} provider={modelLabel} />
            <div className="sidon-assistant-stage-copy"><span>SIDON CORE · {providerMode === "nvidia-nim" ? "NVIDIA INFERENCE" : "LOCAL INFERENCE"}</span><h1>{sending ? "Working through it." : activeConversation ? "I'm here." : "What are we working on?"}</h1><p>{sending ? "Your selected model is processing this conversation." : "Bring an idea, a question or a problem. Let's work through it together."}</p></div>
          </section>
          <div ref={threadRef} className="sidon-assistant-thread" aria-live="polite"><div className="sidon-assistant-messages">
            {messages.map(message => <article key={message.id} className={message.role === "user" ? "sidon-message sidon-message-user" : "sidon-message sidon-message-assistant"}><div className="sidon-message-meta"><span>{message.role === "user" ? "You" : message.role === "assistant" ? "SIDON" : message.role}</span><time>{time(message.createdAt)}</time></div><p>{message.content}</p></article>)}
            {sending && <AssistantPresence state="thinking" provider={modelLabel} />}{loading && <div className="sidon-assistant-loading">Loading conversation…</div>}
          </div></div>
          <footer className="sidon-assistant-composer">
            {error && <div role="alert" className="sidon-assistant-error">{error}</div>}
            <form onSubmit={submit}>
              <Textarea value={draft} onChange={event => onDraftChange(event.target.value)} placeholder={providerMode === "ollama" ? (models.length ? "Message SIDON…" : "Install a local model to begin…") : "Message SIDON through NVIDIA…"} rows={2} maxLength={16000} disabled={inputDisabled} className="sidon-assistant-input border-0 bg-transparent shadow-none focus-visible:ring-0" />
              {providerMode === "nvidia-nim" && nvidiaConfigured && <label className="sidon-composer-consent"><input type="checkbox" checked={cloudConsent} onChange={event => setCloudConsent(event.target.checked)} />Allow this conversation's recent history and next message to be sent to NVIDIA for this request.</label>}
              {providerMode === "nvidia-nim" && !nvidiaConfigured && <div className="sidon-composer-provider-note"><span>{nvidiaError || "Connect your NVIDIA key in Model Hub to use hosted inference."}</span><Button type="button" size="sm" variant="outline" onClick={onOpenModelHub}>Open Model Hub</Button></div>}
              <div className="sidon-assistant-composer-footer">
                <div className="sidon-composer-model-controls"><div className="sidon-provider-switch" aria-label="Inference provider"><button type="button" aria-pressed={providerMode === "ollama"} onClick={() => { onProviderModeChange("ollama"); setCloudConsent(false); }}>Local</button><button type="button" aria-pressed={providerMode === "nvidia-nim"} onClick={() => { onProviderModeChange("nvidia-nim"); setCloudConsent(false); }}>NVIDIA</button></div>
                  <div className="sidon-model-select">{providerMode === "ollama" ? <Select value={selectedModelId || null} onValueChange={value => onModelChange(value ?? "")} disabled={!models.length || sending}><SelectTrigger aria-label="Choose local model" className="sidon-model-select-trigger"><SelectValue placeholder={models.length ? "Choose local model" : "No local models"} /></SelectTrigger><SelectContent>{models.map(model => <SelectItem key={model.id} value={model.id}>{model.name}</SelectItem>)}</SelectContent></Select> : <Select value={selectedNvidiaModelId || null} onValueChange={value => onNvidiaModelChange(value ?? "")} disabled={!nvidiaModels.length || sending}><SelectTrigger aria-label="Choose NVIDIA model" className="sidon-model-select-trigger"><SelectValue placeholder={nvidiaModels.length ? "Choose NVIDIA model" : "No NVIDIA models"} /></SelectTrigger><SelectContent>{nvidiaModels.map(model => <SelectItem key={model.id} value={model.apiModelId}>{model.name}</SelectItem>)}</SelectContent></Select>}</div>
                  {providerMode === "ollama" && !models.length && <Button type="button" size="sm" variant="ghost" onClick={onOpenModelHub} className="sidon-composer-hub-link">Get models</Button>}
                </div>
                <Button type="submit" size="sm" disabled={(!navigationIntent && disabled) || (!navigationIntent && providerMode === "nvidia-nim" && !cloudConsent) || !draft.trim()} className="sidon-assistant-send">{sending ? "Thinking…" : navigationIntent ? "Open" : "Send"} <AppIcon name="arrow" /></Button>
              </div>
            </form>
          </footer>
        </div>
      </div>
    </section>
  );
}
