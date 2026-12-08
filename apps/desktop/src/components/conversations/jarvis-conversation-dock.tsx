import { useMemo, useState, type FormEvent } from "react";
import type { Conversation, ConversationMessage, OllamaModelSummary, Scope } from "@/app/contracts";
import { resolveNavigationCommand } from "@/app/routes";
import type { NvidiaFreeEndpoint } from "@sidon/contracts";
import { AppIcon } from "@/components/ui/app-icon";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type Props = {
  scope: Scope | null;
  conversations: Conversation[];
  messages: ConversationMessage[];
  activeConversationId: string;
  models: OllamaModelSummary[];
  selectedModelId: string;
  nvidiaModels: NvidiaFreeEndpoint[];
  nvidiaConfigured: boolean;
  nvidiaError: string;
  providerMode: "ollama" | "nvidia-nim";
  selectedNvidiaModelId: string;
  loading: boolean;
  sending: boolean;
  error: string;
  draft: string;
  onDraftChange: (value: string) => void;
  onCreateConversation: () => void;
  onSelectConversation: (id: string) => void;
  onModelChange: (id: string) => void;
  onProviderModeChange: (provider: "ollama" | "nvidia-nim") => void;
  onNvidiaModelChange: (id: string) => void;
  onSend: (event: FormEvent<HTMLFormElement>, provider: "ollama" | "nvidia-nim", modelId: string) => void;
  onOpenModelHub: () => void;
  onClose: () => void;
};

function time(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(date);
}

export function JarvisConversationDock(props: Props) {
  const {
    scope, conversations, messages, activeConversationId, models, selectedModelId, nvidiaModels, nvidiaConfigured,
    nvidiaError, providerMode, selectedNvidiaModelId, loading, sending, error, draft, onDraftChange,
    onCreateConversation, onSelectConversation, onModelChange, onProviderModeChange, onNvidiaModelChange,
    onSend, onOpenModelHub, onClose
  } = props;
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyQuery, setHistoryQuery] = useState("");
  const activeConversation = conversations.find(item => item.id === activeConversationId);
  const filteredConversations = useMemo(() => {
    const query = historyQuery.trim().toLocaleLowerCase();
    return query ? conversations.filter(item => item.title.toLocaleLowerCase().includes(query) || (item.lastMessagePreview ?? "").toLocaleLowerCase().includes(query)) : conversations;
  }, [conversations, historyQuery]);
  const navigationIntent = resolveNavigationCommand(draft);
  const unavailable = !activeConversation || (providerMode === "ollama" ? !models.length : !nvidiaConfigured || !nvidiaModels.length) || sending;

  function submit(event: FormEvent<HTMLFormElement>) {
    onSend(event, providerMode, providerMode === "ollama" ? selectedModelId : selectedNvidiaModelId);
  }

  return (
    <aside className="jarvis-global-conversation" aria-label="Persistent SIDON conversation">
      <header className="jarvis-dock-header">
        <div className="jarvis-dock-identity"><span className="jarvis-dock-glyph">S</span><div><span>SIDON CENTRAL</span><strong>{activeConversation?.title || "New session"}</strong></div></div>
        <div className="jarvis-dock-actions">
          <Button type="button" variant="ghost" size="sm" onClick={() => setHistoryOpen(value => !value)} aria-expanded={historyOpen}>History</Button>
          <Button type="button" variant="ghost" size="sm" onClick={onCreateConversation} disabled={loading || sending} aria-label="New conversation"><AppIcon name="plus" /></Button>
          <Button type="button" variant="ghost" size="sm" onClick={onClose} aria-label="Hide SIDON conversation panel">×</Button>
        </div>
      </header>
      {historyOpen && <div className="jarvis-dock-history">
        <input value={historyQuery} onChange={event => setHistoryQuery(event.target.value)} placeholder="Search conversations…" aria-label="Search conversations" />
        <div>{filteredConversations.map(item => <button key={item.id} type="button" className={item.id === activeConversationId ? "is-active" : ""} onClick={() => { onSelectConversation(item.id); setHistoryOpen(false); }}><strong>{item.title || "New session"}</strong><span>{item.lastMessagePreview || "No messages yet"}</span><time>{time(item.updatedAt)}</time></button>)}</div>
        {!filteredConversations.length && <p>No matching conversations.</p>}
      </div>}
      <div className="jarvis-dock-messages" aria-live="polite">
        {messages.length === 0 && !loading && <div className="jarvis-dock-empty"><span>S</span><strong>I'm here.</strong><p>Ask SIDON to explain, investigate or coordinate something in this workspace.</p></div>}
        {messages.map(message => <article key={message.id} className={message.role === "user" ? "is-user" : "is-assistant"}><div><strong>{message.role === "user" ? "YOU" : message.role === "assistant" ? "SIDON" : message.role.toUpperCase()}</strong><time>{time(message.createdAt)}</time></div><p>{message.content}</p></article>)}
        {sending && <div className="jarvis-dock-thinking"><i /><i /><i /> SIDON IS REASONING</div>}
        {loading && <p className="jarvis-dock-loading">Retrieving conversation…</p>}
      </div>
      <footer className="jarvis-dock-composer">
        <div className="jarvis-dock-voice"><span>◉</span><div><strong>Voice interface</strong><small>Not connected · text available</small></div><em>OFFLINE</em></div>
        {error && <div role="alert" className="jarvis-error">{error}</div>}
        {providerMode === "nvidia-nim" && !nvidiaConfigured && <div className="jarvis-provider-note"><span>{nvidiaError || "Connect NVIDIA in Model Hub to use hosted inference."}</span><Button type="button" size="sm" variant="outline" onClick={onOpenModelHub}>Configure</Button></div>}
        <form onSubmit={submit}>
          <Textarea value={draft} onChange={event => onDraftChange(event.target.value)} onKeyDown={event => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} placeholder="Ask SIDON anything…" rows={3} maxLength={16000} disabled={!activeConversation || sending} />
          <div className="jarvis-dock-controls">
            <div className="jarvis-provider-switch"><button type="button" aria-pressed={providerMode === "ollama"} onClick={() => onProviderModeChange("ollama")}>LOCAL</button><button type="button" aria-pressed={providerMode === "nvidia-nim"} onClick={() => onProviderModeChange("nvidia-nim")}>NVIDIA</button></div>
            {providerMode === "ollama" ? <Select value={selectedModelId || null} onValueChange={value => onModelChange(value ?? "")} disabled={!models.length || sending}><SelectTrigger aria-label="Choose local model"><SelectValue placeholder="Choose model" /></SelectTrigger><SelectContent>{models.map(model => <SelectItem key={model.id} value={model.id}>{model.name}</SelectItem>)}</SelectContent></Select> : <Select value={selectedNvidiaModelId || null} onValueChange={value => onNvidiaModelChange(value ?? "")} disabled={!nvidiaModels.length || sending}><SelectTrigger aria-label="Choose NVIDIA model"><SelectValue placeholder="Choose model" /></SelectTrigger><SelectContent>{nvidiaModels.map(model => <SelectItem key={model.id} value={model.apiModelId}>{model.name}</SelectItem>)}</SelectContent></Select>}
            <Button type="submit" disabled={(!navigationIntent && unavailable) || !draft.trim()} className="jarvis-dock-send">{navigationIntent ? "OPEN" : "SEND"} <AppIcon name="arrow" /></Button>
          </div>
        </form>
        <div className="jarvis-dock-scope">{scope ? `VENTURE · ${scope.ventureName.toUpperCase()}` : "NO VENTURE SELECTED"} <span>ENTER TO SEND</span></div>
      </footer>
    </aside>
  );
}
