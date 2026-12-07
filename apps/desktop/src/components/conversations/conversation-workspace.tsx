import { useEffect, useRef, type FormEvent } from "react";
import type { Conversation, ConversationMessage, ConversationModelOption, Scope } from "@/app/contracts";
import { AppIcon } from "@/components/ui/app-icon";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

type ConversationWorkspaceProps = {
  scope: Scope | null;
  conversations: Conversation[];
  messages: ConversationMessage[];
  activeConversationId: string;
  models: ConversationModelOption[];
  selectedModelId: string;
  loading: boolean;
  sending: boolean;
  error: string;
  draft: string;
  onDraftChange: (value: string) => void;
  onCreateConversation: () => void;
  onSelectConversation: (conversationId: string) => void;
  onModelChange: (modelId: string) => void;
  onSend: (event: FormEvent<HTMLFormElement>) => void;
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
  loading,
  sending,
  error,
  draft,
  onDraftChange,
  onCreateConversation,
  onSelectConversation,
  onModelChange,
  onSend,
  onOpenModelHub
}: ConversationWorkspaceProps) {
  const endRef = useRef<HTMLDivElement>(null);
  const activeConversation = conversations.find(item => item.id === activeConversationId);
  const selectedModel = models.find(model => model.id === selectedModelId);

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
            <label htmlFor="conversation-model" className="sr-only">Local model</label>
            <select
              id="conversation-model"
              value={selectedModelId}
              onChange={event => onModelChange(event.target.value)}
              disabled={!models.length || sending}
              className="h-9 max-w-[210px] rounded-xl border border-white/10 bg-[#111b20] px-3 text-[11px] text-white/75 outline-none focus:border-emerald-100/30 disabled:opacity-40"
            >
              {models.length ? models.map(model => <option key={model.id} value={model.id}>{model.name} · {model.accessLabel}</option>) : <option value="">No connected models</option>}
            </select>
            <Button type="button" size="sm" variant="outline" onClick={onCreateConversation} className="h-9 rounded-xl border-white/10 bg-white/[0.03] text-xs text-white/70 hover:bg-white/[0.07]">
              <AppIcon name="plus" /> <span className="hidden sm:inline">New</span>
            </Button>
          </div>
        </header>
        {selectedModel?.bestFor && <div className="border-b border-white/[0.06] px-5 py-2.5 text-[10px] leading-5 text-white/40 sm:px-7"><span className="mr-2 uppercase tracking-[0.14em] text-emerald-100/45">Good for</span>{selectedModel.bestFor}</div>}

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

        {!models.length && (
          <div className="mx-5 mt-5 flex flex-col gap-3 rounded-2xl border border-amber-200/15 bg-amber-100/[0.04] p-4 sm:mx-7 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="text-xs font-medium text-amber-100/85">No connected conversation models found</div>
              <p className="mt-1 text-[10px] leading-5 text-white/40">Connect Ollama and install a model, or add an NVIDIA API key for hosted free endpoints.</p>
            </div>
            <Button type="button" size="sm" variant="outline" onClick={onOpenModelHub} className="rounded-xl border-white/10 text-xs text-white/75">Open Model Hub</Button>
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
                    <span>{message.role === "user" ? "You" : message.role === "assistant" ? (message.authorId.startsWith("model:nvidia-nim:") ? "SIDON · NVIDIA NIM" : "SIDON · LOCAL MODEL") : message.role}</span>
                    <span>·</span><time>{formatTime(message.createdAt)}</time>
                  </div>
                  <p className="whitespace-pre-wrap text-sm leading-7 text-white/85">{message.content}</p>
                </div>
              </article>
            ))}
            {sending && <div className="mr-auto flex items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.035] px-4 py-3 text-xs text-white/45"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-200" /> Selected model is thinking…</div>}
            <div ref={endRef} />
          </div>
          {loading && <div className="m-auto text-xs text-white/35">Loading conversation…</div>}
        </div>

        <div className="border-t border-white/[0.07] bg-[#0a1014]/80 px-4 py-4 sm:px-7">
          {error && <div role="alert" className="mx-auto mb-3 max-w-3xl rounded-xl border border-rose-200/15 bg-rose-200/[0.05] px-3 py-2 text-xs leading-5 text-rose-100/80">{error}</div>}
          <form onSubmit={onSend} className="mx-auto max-w-3xl">
            <div className="rounded-2xl border border-white/10 bg-[#121c21] p-2 transition focus-within:border-emerald-100/25">
              <Textarea
                value={draft}
                onChange={event => onDraftChange(event.target.value)}
                placeholder={models.length ? "Message SIDON Central…" : "Connect Ollama or NVIDIA in Model Hub to begin…"}
                rows={2}
                maxLength={16000}
                disabled={!activeConversation || !models.length || sending}
                className="max-h-40 min-h-14 resize-y border-0 bg-transparent px-3 py-2 text-sm leading-6 text-white placeholder:text-white/30 focus-visible:ring-0"
              />
              <div className="flex items-center justify-between gap-3 px-2 pb-1">
                <span className="text-[9px] text-white/25">Ollama local or NVIDIA hosted · explicit model selection</span>
                <Button type="submit" size="sm" disabled={!activeConversation || !models.length || sending || !draft.trim()} className="h-9 rounded-xl bg-emerald-200 px-4 text-xs font-semibold text-[#10201b] hover:bg-emerald-100">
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
