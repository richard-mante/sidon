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
  const [transcriptOpen, setTranscriptOpen] = useState(true);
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
    onSend(event, providerMode, providerMode === "ollama" ? selectedModelId : selectedNvidiaModelId, cloudConsent);
    if (providerMode === "nvidia-nim") setCloudConsent(false);
  }

  return (
    <section className="jarvis-interface" aria-label="SIDON JARVIS interface">
      <aside className={historyOpen ? "jarvis-history is-open" : "jarvis-history"} aria-label="Conversation history">
        <div className="jarvis-history-top">
          <div className="jarvis-history-brand"><span className="jarvis-brand-glyph">S</span><div><strong>SIDON</strong><small>MEMORY STREAM</small></div></div>
          <Button type="button" variant="ghost" size="sm" onClick={() => setHistoryOpen(false)} aria-label="Close history">×</Button>
        </div>
        <Button type="button" className="jarvis-new-session" onClick={onCreateConversation} disabled={loading || sending}><AppIcon name="plus" /> New session</Button>
        <label className="jarvis-history-search"><span>⌕</span><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search memory" aria-label="Search conversations" /></label>
        <div className="jarvis-history-list">
          {loading && conversations.length === 0 && <p className="jarvis-history-empty">Loading memory…</p>}
          {!loading && filtered.length === 0 && <p className="jarvis-history-empty">{query ? "No matching sessions." : "Your conversations will appear here."}</p>}
          {filtered.map(item => <button key={item.id} type="button" onClick={() => { onSelectConversation(item.id); setHistoryOpen(false); }} aria-current={activeConversationId === item.id ? "page" : undefined} className={activeConversationId === item.id ? "jarvis-history-item is-active" : "jarvis-history-item"}><strong>{item.title || "New session"}</strong><span>{item.lastMessagePreview || "No messages yet"}</span><time>{time(item.updatedAt)}</time></button>)}
        </div>
        <div className="jarvis-history-footer"><i /> Encrypted local workspace <span>{scope.ventureName}</span></div>
      </aside>

      {historyOpen && <button type="button" className="jarvis-history-backdrop" aria-label="Close history" onClick={() => setHistoryOpen(false)} />}

      <div className="jarvis-main">
        <header className="jarvis-topbar">
          <div className="jarvis-topbar-left">
            <Button type="button" variant="ghost" size="sm" className="jarvis-history-trigger" onClick={() => setHistoryOpen(true)} aria-label="Open conversation history">☰</Button>
            <div className="jarvis-wordmark"><span className="jarvis-wordmark-icon">S</span><strong>SIDON</strong><small>INTELLIGENCE SYSTEM</small></div>
            <span className="jarvis-topbar-divider" />
            <Select value={scopeKey(scope)} onValueChange={value => { const next = scopes.find(item => scopeKey(item) === value); if (next) onScopeChange(next); }}>
              <SelectTrigger aria-label="Active venture" className="jarvis-venture-select"><SelectValue /></SelectTrigger>
              <SelectContent>{scopes.map(item => <SelectItem key={scopeKey(item)} value={scopeKey(item)}>{item.ventureName}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="jarvis-topbar-right">
            <span className="jarvis-system-status"><i /> SYSTEM {modelReady ? "READY" : "STANDBY"}</span>
            <Button type="button" variant="ghost" size="sm" className="jarvis-new-session-top" onClick={onCreateConversation} disabled={loading || sending}><AppIcon name="plus" /><span>New session</span></Button>
          </div>
        </header>

        <main className="jarvis-cockpit">
          <div className="jarvis-cockpit-grid" aria-hidden="true"><span /><span /><span /><span /></div>
          <div className="jarvis-orbit-label jarvis-orbit-label-left"><i /> PERSONAL INTELLIGENCE <span>01 / CORE</span></div>
          <div className="jarvis-orbit-label jarvis-orbit-label-right">LOCAL CONTEXT <span>{scope.ventureName.toUpperCase()}</span></div>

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
              <h1>{sending ? "I'm working on it." : activeConversation && messages.length ? "Continue the conversation." : "What shall we work on?"}</h1>
              <p>{sending ? "Your selected model is processing this request." : "Speak naturally or send a message. Your work, knowledge and agents share one intelligence."}</p>
            </div>
          </section>

          <section className={transcriptOpen ? "jarvis-transcript is-open" : "jarvis-transcript"} aria-label="Conversation transcript">
            <div className="jarvis-transcript-heading">
              <span><i /> LIVE SESSION TRANSCRIPT</span>
              <button type="button" onClick={() => setTranscriptOpen(value => !value)}>{transcriptOpen ? "COLLAPSE" : "EXPAND"}</button>
            </div>
            {transcriptOpen && <div ref={threadRef} className="jarvis-transcript-scroll" aria-live="polite">
              {messages.length === 0 && !loading && <p className="jarvis-transcript-empty">Your conversation will appear here. SIDON is ready when you are.</p>}
              {messages.slice(-5).map(message => <article key={message.id} className={message.role === "user" ? "jarvis-message is-user" : "jarvis-message is-assistant"}><span>{message.role === "user" ? "YOU" : message.role === "assistant" ? "SIDON" : message.role.toUpperCase()}</span><p>{message.content}</p><time>{time(message.createdAt)}</time></article>)}
              {sending && <div className="jarvis-processing-line"><i /><i /><i /> SIDON IS REASONING</div>}
              {loading && <p className="jarvis-transcript-empty">Retrieving session…</p>}
            </div>}
          </section>

          <section className="jarvis-command-deck" aria-label="Voice and text controls">
            <div className="jarvis-voice-console">
              <div className="jarvis-voice-console-label"><span>VOICE INTERFACE</span><span className="jarvis-coming-soon">ENGINE NOT CONNECTED</span></div>
              <button type="button" className="jarvis-microphone" disabled aria-label="Voice input is not connected yet"><span className="jarvis-mic-halo" /><span className="jarvis-mic-symbol">◖</span><span className="jarvis-mic-bars"><i /><i /><i /><i /><i /><i /><i /></span></button>
              <div className="jarvis-voice-caption"><strong>Voice input</strong><span>Push-to-talk · coming online</span></div>
              <div className="jarvis-voice-actions"><button type="button" disabled>INTERRUPT</button><button type="button" disabled>STOP AUDIO</button></div>
            </div>

            <div className="jarvis-text-console">
              {error && <div role="alert" className="jarvis-error">{error}</div>}
              <form onSubmit={submit}>
                <div className="jarvis-input-heading"><span>COMMAND CHANNEL</span><span>TEXT INPUT</span></div>
                <Textarea value={draft} onChange={event => onDraftChange(event.target.value)} placeholder="Tell SIDON what you need…" rows={2} maxLength={16000} disabled={!activeConversation || sending} className="jarvis-command-input" />
                {providerMode === "nvidia-nim" && nvidiaConfigured && <label className="jarvis-consent"><input type="checkbox" checked={cloudConsent} onChange={event => setCloudConsent(event.target.checked)} />Allow this request's recent conversation and message to be sent to NVIDIA.</label>}
                {providerMode === "nvidia-nim" && !nvidiaConfigured && <div className="jarvis-provider-note"><span>{nvidiaError || "Connect your NVIDIA key in Model Hub to use hosted inference."}</span><Button type="button" size="sm" variant="outline" onClick={onOpenModelHub}>Configure model</Button></div>}
                <div className="jarvis-command-footer">
                  <div className="jarvis-model-controls">
                    <div className="jarvis-provider-switch"><button type="button" aria-pressed={providerMode === "ollama"} onClick={() => { onProviderModeChange("ollama"); setCloudConsent(false); }}>LOCAL</button><button type="button" aria-pressed={providerMode === "nvidia-nim"} onClick={() => { onProviderModeChange("nvidia-nim"); setCloudConsent(false); }}>NVIDIA</button></div>
                    {providerMode === "ollama" ? <Select value={selectedModelId || null} onValueChange={value => onModelChange(value ?? "")} disabled={!models.length || sending}><SelectTrigger aria-label="Choose local model" className="jarvis-model-select"><SelectValue placeholder={models.length ? "Choose local model" : "No local models"} /></SelectTrigger><SelectContent>{models.map(model => <SelectItem key={model.id} value={model.id}>{model.name}</SelectItem>)}</SelectContent></Select> : <Select value={selectedNvidiaModelId || null} onValueChange={value => onNvidiaModelChange(value ?? "")} disabled={!nvidiaModels.length || sending}><SelectTrigger aria-label="Choose NVIDIA model" className="jarvis-model-select"><SelectValue placeholder={nvidiaModels.length ? "Choose NVIDIA model" : "No NVIDIA models"} /></SelectTrigger><SelectContent>{nvidiaModels.map(model => <SelectItem key={model.id} value={model.apiModelId}>{model.name}</SelectItem>)}</SelectContent></Select>}
                    {providerMode === "ollama" && !models.length && <Button type="button" size="sm" variant="ghost" onClick={onOpenModelHub}>Get models</Button>}
                  </div>
                  <Button type="submit" disabled={(!navigationIntent && disabled) || (!navigationIntent && providerMode === "nvidia-nim" && !cloudConsent) || !draft.trim()} className="jarvis-send-command">{sending ? "PROCESSING" : navigationIntent ? "NAVIGATE" : "TRANSMIT"} <AppIcon name="arrow" /></Button>
                </div>
              </form>
              <div className="jarvis-command-footnote"><span><i /> SESSION PRIVATE TO {scope.ventureName.toUpperCase()}</span><span>ENTER ↵ TO SEND</span></div>
            </div>
          </section>

          <footer className="jarvis-bottom-status">
            <span><i /> SIDON CORE</span><span>MODEL · {modelLabel}</span><span>CONTEXT · {scope.ventureName}</span><span>VOICE · NOT CONNECTED</span>
          </footer>
        </main>
      </div>
    </section>
  );
}
