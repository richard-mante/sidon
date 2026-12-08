import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router";
import type { Conversation, ConversationMessage, OllamaModelSummary, Scope } from "@/app/contracts";
import type { NvidiaFreeEndpoint } from "@sidon/contracts";
import { AppIcon } from "@/components/ui/app-icon";
import { AssistantPresence } from "@/components/conversations/assistant-presence";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type ConversationWorkspaceProps = {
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
  onSelectConversation: (conversationId: string) => void;
  onModelChange: (modelId: string) => void;
  onProviderModeChange: (provider: "ollama" | "nvidia-nim") => void;
  onNvidiaModelChange: (modelId: string) => void;
  onSend: (event: FormEvent<HTMLFormElement>, provider: "ollama" | "nvidia-nim", modelId: string, cloudConsent: boolean) => void;
  onOpenModelHub: () => void;
};

function formatTime(value: string): string {
  return new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(new Date(value));
}

export function ConversationWorkspace({
  scope, conversations, messages, activeConversationId, models, selectedModelId, nvidiaModels,
  nvidiaConfigured, nvidiaError, providerMode, selectedNvidiaModelId, loading, sending, error,
  draft, onDraftChange, onCreateConversation, onSelectConversation, onModelChange,
  onProviderModeChange, onNvidiaModelChange, onSend, onOpenModelHub
}: ConversationWorkspaceProps) {
  const threadRef = useRef<HTMLDivElement>(null);
  const [cloudConsent, setCloudConsent] = useState(false);
  const activeConversation = conversations.find(item => item.id === activeConversationId);
  const activeModelLabel = providerMode === "nvidia-nim"
    ? nvidiaModels.find(model => model.apiModelId === selectedNvidiaModelId)?.name ?? "NVIDIA NIM · choose a model"
    : models.find(model => model.id === selectedModelId || model.model === selectedModelId)?.name ?? "Ollama · choose a model";

  function handleSend(event: FormEvent<HTMLFormElement>) {
    onSend(event, providerMode, providerMode === "ollama" ? selectedModelId : selectedNvidiaModelId, cloudConsent);
    if (providerMode === "nvidia-nim") setCloudConsent(false);
  }

  useEffect(() => {
    const thread = threadRef.current;
    if (!thread) return;
    thread.scrollTo({ top: thread.scrollHeight, behavior: loading ? "auto" : "smooth" });
  }, [activeConversationId, loading, messages.length, sending]);

  if (!scope) {
    return (
      <section className="sidon-assistant-no-scope">
        <AssistantPresence state="unavailable" provider="Venture context required" />
        <h2>Choose a venture to begin.</h2>
        <p>SIDON keeps conversations and private knowledge within their authorized venture boundaries.</p>
        <Link to="/ventures" className="sidon-assistant-link">Choose or create a venture <AppIcon name="arrow" /></Link>
      </section>
    );
  }

  const modelReady = providerMode === "ollama" ? models.length > 0 : nvidiaConfigured && nvidiaModels.length > 0;
  const composerDisabled = !activeConversation || (providerMode === "ollama" ? !models.length : !nvidiaConfigured || !nvidiaModels.length) || sending;

  return (
    <section className="sidon-assistant-shell">
      <div className="sidon-assistant-workspace">
        <header className="sidon-assistant-toolbar">
          <div className="sidon-assistant-context">
            <span className="sidon-assistant-wordmark">SIDON</span>
            <span className="sidon-assistant-context-divider" />
            <span className="sidon-assistant-venture">{scope.ventureName}</span>
            <span className="sidon-assistant-private">Private context</span>
          </div>
          <Button type="button" size="sm" variant="ghost" onClick={onCreateConversation} disabled={loading || sending} className="sidon-new-thread">
            <AppIcon name="plus" /> <span>New conversation</span>
          </Button>
        </header>

        {conversations.length > 0 && (
          <nav className="sidon-conversation-history" aria-label="Recent conversations">
            {conversations.map(conversation => (
              <button key={conversation.id} type="button" onClick={() => onSelectConversation(conversation.id)} aria-current={activeConversationId === conversation.id ? "page" : undefined} className={activeConversationId === conversation.id ? "is-active" : ""}>
                <span>{conversation.title}</span><time>{formatTime(conversation.updatedAt)}</time>
              </button>
            ))}
          </nav>
        )}

        <section className="sidon-assistant-stage" aria-label="SIDON Jarvis interface">
          <AssistantPresence state={sending ? "thinking" : modelReady ? "ready" : "unavailable"} provider={activeModelLabel} />
          <div className="sidon-assistant-stage-copy">
            <span>SIDON CORE · {providerMode === "nvidia-nim" ? "HOSTED NVIDIA INFERENCE" : "LOCAL INFERENCE"}</span>
            <h1>{sending ? "Working through it." : "What are we working on?"}</h1>
            <p>{sending ? "Your selected model is processing this conversation." : "Your assistant is ready. Bring a question or direct SIDON toward a problem."}</p>
          </div>
        </section>

        <div ref={threadRef} className="sidon-assistant-thread">
          <div className="sidon-assistant-messages">
            {messages.map(message => (
              <article key={message.id} className={message.role === "user" ? "sidon-message sidon-message-user" : "sidon-message sidon-message-assistant"}>
                <div className="sidon-message-meta">
                  <span>{message.role === "user" ? "You" : message.role === "assistant" ? "SIDON" : message.role}</span>
                  <time>{formatTime(message.createdAt)}</time>
                </div>
                <p>{message.content}</p>
              </article>
            ))}
            {sending && <AssistantPresence state="thinking" provider={activeModelLabel} />}
            {loading && <div className="sidon-assistant-loading">Loading conversation…</div>}
          </div>
        </div>

        <footer className="sidon-assistant-composer">
          {error && <div role="alert" className="sidon-assistant-error">{error}</div>}
          <form onSubmit={handleSend}>
            <Textarea
              value={draft}
              onChange={event => onDraftChange(event.target.value)}
              placeholder={providerMode === "ollama" ? (models.length ? "Message SIDON…" : "Install a local model to begin…") : "Message SIDON through NVIDIA…"}
              rows={2} maxLength={16000} disabled={composerDisabled}
              className="sidon-assistant-input border-0 bg-transparent shadow-none focus-visible:ring-0"
            />
            {providerMode === "nvidia-nim" && nvidiaConfigured && (
              <label className="sidon-composer-consent">
                <input type="checkbox" checked={cloudConsent} onChange={event => setCloudConsent(event.target.checked)} />
                Allow this conversation's recent history and next message to be sent to NVIDIA for this request.
              </label>
            )}
            {providerMode === "nvidia-nim" && !nvidiaConfigured && (
              <div className="sidon-composer-provider-note">
                <span>{nvidiaError || "Connect your NVIDIA key in Model Hub to use hosted inference."}</span>
                <Button type="button" size="sm" variant="outline" onClick={onOpenModelHub}>Open Model Hub</Button>
              </div>
            )}
            <div className="sidon-assistant-composer-footer">
              <div className="sidon-composer-model-controls">
                <div className="sidon-provider-switch" aria-label="Inference provider">
                  <button type="button" aria-pressed={providerMode === "ollama"} onClick={() => { onProviderModeChange("ollama"); setCloudConsent(false); }}>Local</button>
                  <button type="button" aria-pressed={providerMode === "nvidia-nim"} onClick={() => { onProviderModeChange("nvidia-nim"); setCloudConsent(false); }}>NVIDIA</button>
                </div>
                <div className="sidon-model-select">
                  {providerMode === "ollama" ? (
                    <Select value={selectedModelId || null} onValueChange={value => onModelChange(value ?? "")} disabled={!models.length || sending}>
                      <SelectTrigger aria-label="Choose local model" className="sidon-model-select-trigger">
                        <SelectValue placeholder={models.length ? "Choose local model" : "No local models"} />
                      </SelectTrigger>
                      <SelectContent>{models.map(model => <SelectItem key={model.id} value={model.id}>{model.name}</SelectItem>)}</SelectContent>
                    </Select>
                  ) : (
                    <Select value={selectedNvidiaModelId || null} onValueChange={value => onNvidiaModelChange(value ?? "")} disabled={!nvidiaModels.length || sending}>
                      <SelectTrigger aria-label="Choose NVIDIA model" className="sidon-model-select-trigger">
                        <SelectValue placeholder={nvidiaModels.length ? "Choose NVIDIA model" : "No NVIDIA models"} />
                      </SelectTrigger>
                      <SelectContent>{nvidiaModels.map(model => <SelectItem key={model.id} value={model.apiModelId}>{model.name}</SelectItem>)}</SelectContent>
                    </Select>
                  )}
                </div>
                {providerMode === "ollama" && !models.length && <Button type="button" size="sm" variant="ghost" onClick={onOpenModelHub} className="sidon-composer-hub-link">Get models</Button>}
              </div>
              <Button type="submit" size="sm" disabled={composerDisabled || (providerMode === "nvidia-nim" && !cloudConsent) || !draft.trim()} className="sidon-assistant-send">
                {sending ? "Thinking…" : "Send"} <AppIcon name="arrow" />
              </Button>
            </div>
          </form>
        </footer>
      </div>
    </section>
  );
}
