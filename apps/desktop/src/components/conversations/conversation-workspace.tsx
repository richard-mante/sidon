import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Conversation, ConversationMessage, OllamaModelSummary, Scope } from "@/app/contracts";
import type { NvidiaFreeEndpoint } from "@sidon/contracts";
import { AppIcon } from "@/components/ui/app-icon";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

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
  scope,
  conversations,
  messages,
  activeConversationId,
  models,
  selectedModelId,
  nvidiaModels,
  nvidiaConfigured,
  nvidiaError,
  providerMode,
  selectedNvidiaModelId,
  loading,
  sending,
  error,
  draft,
  onDraftChange,
  onCreateConversation,
  onSelectConversation,
  onModelChange,
  onProviderModeChange,
  onNvidiaModelChange,
  onSend,
  onOpenModelHub
}: ConversationWorkspaceProps) {
  const endRef = useRef<HTMLDivElement>(null);
  const activeConversation = conversations.find(item => item.id === activeConversationId);
  const selectedNvidiaModel = nvidiaModels.find(model => model.apiModelId === selectedNvidiaModelId);
  const [cloudConsent, setCloudConsent] = useState(false);

  function handleSend(event: FormEvent<HTMLFormElement>) {
    onSend(event, providerMode, providerMode === "ollama" ? selectedModelId : selectedNvidiaModelId, cloudConsent);
    if (providerMode === "nvidia-nim") setCloudConsent(false);
  }

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, sending]);

  if (!scope) {
    return <section className="rounded-3xl border border-white/10 bg-white/[0.03] px-6 py-16 text-center">
      <h2 className="text-lg font-medium text-white">Choose a venture first</h2>
      <p className="mt-2 text-sm text-white/45">Conversations are currently scoped to a venture so private context stays isolated.</p>
    </section>;
  }

  return (
    <section className="mx-auto flex min-h-[min(760px,calc(100vh-210px))] w-full max-w-[1480px] overflow-hidden rounded-[1.75rem] border border-white/[0.09] bg-[#0c1216] shadow-[0_24px_80px_rgba(0,0,0,0.22)]">
      <aside className="hidden w-[280px] shrink-0 flex-col border-r border-white/[0.07] bg-[#0a1014] md:flex">
        <div className="flex items-center justify-between border-b border-white/[0.07] px-4 py-4">
          <div>
            <div className="text-[10px] uppercase tracking-[0.18em] text-white/35">Workspace</div>
            <div className="mt-1 text-sm font-medium text-white">{scope.ventureName}</div>
          </div>
          <Button type="button" size="icon" variant="ghost" aria-label="Start a conversation" onClick={onCreateConversation} className="h-9 w-9 rounded-xl text-white/65 hover:bg-white/[0.07] hover:text-white">
            <AppIcon name="plus" />
          </Button>
        </div>
        <div className="px-4 pb-2 pt-4 text-[10px] font-semibold uppercase tracking-[0.16em] text-white/30">Recent conversations</div>
        <div className="min-h-0 flex-1 space-y-1 overflow-y-auto px-2 pb-3">
          {conversations.map(conversation => (
            <button
              key={conversation.id}
              type="button"
              onClick={() => onSelectConversation(conversation.id)}
              className={activeConversationId === conversation.id
                ? "w-full rounded-xl border border-emerald-200/15 bg-emerald-200/[0.07] px-3 py-3 text-left"
                : "w-full rounded-xl border border-transparent px-3 py-3 text-left transition hover:bg-white/[0.04]"}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-xs font-medium text-white/85">{conversation.title}</span>
                <span className="shrink-0 text-[9px] text-white/30">{formatTime(conversation.updatedAt)}</span>
              </div>
              <p className="mt-1 line-clamp-2 text-[10px] leading-5 text-white/35">{conversation.lastMessagePreview ?? "No messages yet"}</p>
              <div className="mt-2 text-[9px] uppercase tracking-[0.12em] text-emerald-100/45">{conversation.target.type}</div>
            </button>
          ))}
          {!conversations.length && !loading && <p className="px-3 py-5 text-xs leading-5 text-white/35">Your conversations will appear here.</p>}
        </div>
        <div className="border-t border-white/[0.07] p-4">
          <div className="flex items-center gap-2 text-[10px] text-white/40">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-300 shadow-[0_0_10px_rgba(110,231,183,0.5)]" />
            Local-first conversation
          </div>
          <p className="mt-1 text-[9px] leading-4 text-white/25">Messages are stored in this SIDON instance.</p>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] px-5 py-4 sm:px-7">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-emerald-100/15 bg-emerald-100/[0.07] text-emerald-100">
              <AppIcon name="spark" />
            </div>
            <div className="min-w-0">
              <div className="text-[9px] uppercase tracking-[0.2em] text-emerald-100/50">SIDON CENTRAL</div>
              <h2 className="truncate text-sm font-medium text-white">{activeConversation?.title ?? "Your conversations"}</h2>
              <p className="mt-0.5 truncate text-[10px] text-white/35">{scope.ventureName} · private venture context</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex rounded-xl border border-white/10 bg-black/20 p-0.5">
              <button type="button" onClick={() => { onProviderModeChange("ollama"); setCloudConsent(false); }} className={providerMode === "ollama" ? "rounded-lg bg-emerald-100/[0.12] px-2.5 py-1.5 text-[10px] text-emerald-50" : "rounded-lg px-2.5 py-1.5 text-[10px] text-white/45"}>Local</button>
              <button type="button" onClick={() => { onProviderModeChange("nvidia-nim"); setCloudConsent(false); }} className={providerMode === "nvidia-nim" ? "rounded-lg bg-sky-100/[0.12] px-2.5 py-1.5 text-[10px] text-sky-50" : "rounded-lg px-2.5 py-1.5 text-[10px] text-white/45"}>NVIDIA</button>
            </div>
            {providerMode === "ollama" ? (
              <>
                <label htmlFor="conversation-model" className="sr-only">Local model</label>
                <select id="conversation-model" value={selectedModelId} onChange={event => onModelChange(event.target.value)} disabled={!models.length || sending} className="h-9 max-w-[180px] rounded-xl border border-white/10 bg-[#111b20] px-3 text-[11px] text-white/75 outline-none focus:border-emerald-100/30 disabled:opacity-40">
                  {models.length ? models.map(model => <option key={model.id} value={model.id}>{model.name}</option>) : <option value="">No local models</option>}
                </select>
              </>
            ) : (
              <>
                <label htmlFor="conversation-nvidia-model" className="sr-only">NVIDIA model</label>
                <select id="conversation-nvidia-model" value={selectedNvidiaModelId} onChange={event => onNvidiaModelChange(event.target.value)} disabled={!nvidiaModels.length || sending} className="h-9 max-w-[190px] rounded-xl border border-white/10 bg-[#111b20] px-3 text-[11px] text-white/75 outline-none focus:border-sky-100/30 disabled:opacity-40">
                  {nvidiaModels.map(model => <option key={model.id} value={model.apiModelId}>{model.name}</option>)}
                </select>
              </>
            )}
            <Button type="button" size="sm" variant="outline" onClick={onCreateConversation} className="h-9 rounded-xl border-white/10 bg-white/[0.03] text-xs text-white/70 hover:bg-white/[0.07]">
              <AppIcon name="plus" /> <span className="hidden sm:inline">New</span>
            </Button>
          </div>
        </header>


        {conversations.length > 0 && (
          <div className="flex gap-2 overflow-x-auto border-b border-white/[0.06] px-4 py-2 md:hidden">
            {conversations.map(conversation => (
              <button
                key={conversation.id}
                type="button"
                onClick={() => onSelectConversation(conversation.id)}
                className={activeConversationId === conversation.id
                  ? "shrink-0 rounded-full border border-emerald-100/20 bg-emerald-100/[0.08] px-3 py-1.5 text-[10px] text-emerald-50"
                  : "shrink-0 rounded-full border border-white/10 px-3 py-1.5 text-[10px] text-white/50"}
              >
                {conversation.title}
              </button>
            ))}
          </div>
        )}

        {providerMode === "ollama" && !models.length && (
          <div className="mx-5 mt-5 flex flex-col gap-3 rounded-2xl border border-amber-200/15 bg-amber-100/[0.04] p-4 sm:mx-7 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="text-xs font-medium text-amber-100/85">No installed Ollama models found</div>
              <p className="mt-1 text-[10px] leading-5 text-white/40">Connect Ollama and install a local model before starting AI conversations.</p>
            </div>
            <Button type="button" size="sm" variant="outline" onClick={onOpenModelHub} className="rounded-xl border-white/10 text-xs text-white/75">Open Model Hub</Button>
          </div>
        )}

        {providerMode === "nvidia-nim" && (
          <div className="mx-5 mt-5 rounded-2xl border border-sky-200/15 bg-sky-100/[0.045] p-4 sm:mx-7">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 text-sky-100/70"><AppIcon name="shield" /></div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-medium text-sky-50/90">Hosted inference · NVIDIA NIM</div>
                <p className="mt-1 text-[10px] leading-5 text-white/45">The recent conversation history and your new message will be sent to NVIDIA for this response. SIDON will not silently switch providers.</p>
                {selectedNvidiaModel && <p className="mt-2 text-[10px] text-white/55">Selected for: {selectedNvidiaModel.bestFor}</p>}
                {selectedNvidiaModel?.apiOperation === "multimodal_chat" && <p className="mt-1 text-[10px] text-white/35">Text chat is connected; image inputs are not yet supported in this conversation interface.</p>}
                {!nvidiaConfigured ? (
                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    <span className="text-[10px] text-amber-100/75">{nvidiaError || "Connect your NVIDIA key in Model Hub first."}</span>
                    <Button type="button" size="sm" variant="outline" onClick={onOpenModelHub} className="h-8 rounded-lg border-white/10 text-[10px] text-white/75">Open Model Hub</Button>
                  </div>
                ) : (
                  <label className="mt-3 flex cursor-pointer items-start gap-2 text-[10px] leading-5 text-sky-50/75">
                    <input type="checkbox" checked={cloudConsent} onChange={event => setCloudConsent(event.target.checked)} className="mt-1 accent-sky-200" />
                    I explicitly allow this conversation's recent history and my next message to be sent to NVIDIA for this request.
                  </label>
                )}
              </div>
            </div>
          </div>
        )}

        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-5 py-6 sm:px-8">
          {!activeConversation && (
            <div className="m-auto max-w-lg py-12 text-center">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-[1.5rem] border border-emerald-100/15 bg-emerald-100/[0.06] text-emerald-100/80">
                <AppIcon name="spark" />
              </div>
              <h3 className="mt-6 text-2xl font-medium tracking-tight text-white">Think out loud. Build with intent.</h3>
              <p className="mx-auto mt-3 max-w-md text-sm leading-7 text-white/45">Start a private conversation with SIDON Central. Your messages are persisted locally and answered by the local model you select.</p>
              <Button type="button" onClick={onCreateConversation} disabled={loading} className="mt-6 rounded-xl bg-emerald-200 px-5 font-semibold text-[#10201b] hover:bg-emerald-100">Start a conversation <AppIcon name="arrow" /></Button>
            </div>
          )}

          {activeConversation && !messages.length && !loading && (
            <div className="m-auto max-w-md py-10 text-center">
              <div className="text-xs uppercase tracking-[0.18em] text-emerald-100/45">A new thread</div>
              <h3 className="mt-3 text-xl font-medium text-white">What are you thinking about?</h3>
              <p className="mt-2 text-sm leading-6 text-white/40">Share an idea, question or challenge. SIDON will respond using your selected local model.</p>
            </div>
          )}

          <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
            {messages.map(message => (
              <article key={message.id} className={message.role === "user" ? "ml-auto max-w-[88%]" : "mr-auto max-w-[92%]"}>
                <div className={message.role === "user"
                  ? "rounded-2xl rounded-br-md border border-emerald-100/15 bg-emerald-100/[0.08] px-4 py-3"
                  : "rounded-2xl rounded-bl-md border border-white/[0.08] bg-white/[0.035] px-4 py-3"}>
                  <div className="mb-2 flex items-center gap-2 text-[9px] uppercase tracking-[0.16em] text-white/35">
                    <span>{message.role === "user" ? "You" : message.role === "assistant" ? "SIDON · LOCAL MODEL" : message.role}</span>
                    <span>·</span><time>{formatTime(message.createdAt)}</time>
                  </div>
                  <p className="whitespace-pre-wrap text-sm leading-7 text-white/85">{message.content}</p>
                </div>
              </article>
            ))}
            {sending && <div className="mr-auto flex items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.035] px-4 py-3 text-xs text-white/45"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-200" /> Local model is thinking…</div>}
            <div ref={endRef} />
          </div>
          {loading && <div className="m-auto text-xs text-white/35">Loading conversation…</div>}
        </div>

        <div className="border-t border-white/[0.07] bg-[#0a1014]/80 px-4 py-4 sm:px-7">
          {error && <div role="alert" className="mx-auto mb-3 max-w-3xl rounded-xl border border-rose-200/15 bg-rose-200/[0.05] px-3 py-2 text-xs leading-5 text-rose-100/80">{error}</div>}
          <form onSubmit={handleSend} className="mx-auto max-w-3xl">
            <div className="rounded-2xl border border-white/10 bg-[#121c21] p-2 transition focus-within:border-emerald-100/25">
              <Textarea
                value={draft}
                onChange={event => onDraftChange(event.target.value)}
                placeholder={providerMode === "ollama" ? (models.length ? "Message SIDON Central…" : "Install a local model to begin…") : "Message SIDON Central through NVIDIA…"}
                rows={2}
                maxLength={16000}
                disabled={!activeConversation || (providerMode === "ollama" && !models.length) || (providerMode === "nvidia-nim" && (!nvidiaConfigured || !nvidiaModels.length)) || sending}
                className="max-h-40 min-h-14 resize-y border-0 bg-transparent px-3 py-2 text-sm leading-6 text-white placeholder:text-white/30 focus-visible:ring-0"
              />
              <div className="flex items-center justify-between gap-3 px-2 pb-1">
                <span className="text-[9px] text-white/25">{providerMode === "ollama" ? "Local Ollama · No cloud fallback" : "NVIDIA hosted API · Explicit consent required"}</span>
                <Button type="submit" size="sm" disabled={!activeConversation || (providerMode === "ollama" ? !models.length : !nvidiaConfigured || !nvidiaModels.length || !cloudConsent) || sending || !draft.trim()} className="h-9 rounded-xl bg-emerald-200 px-4 text-xs font-semibold text-[#10201b] hover:bg-emerald-100">
                  {sending ? "Sending…" : "Send"} <AppIcon name="arrow" />
                </Button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </section>
  );
}
