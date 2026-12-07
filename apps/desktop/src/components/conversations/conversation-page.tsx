import { useEffect, useState, type FormEvent } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { Conversation, ConversationMessage, OllamaModelSummary, Scope } from "@/app/contracts";
import { AppIcon } from "@/components/ui/app-icon";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

type ConversationPageProps = {
  scope: Scope | null;
  models: OllamaModelSummary[];
  modelsLoading: boolean;
};

function formatTime(value: string) {
  return new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" }).format(new Date(value));
}

export function ConversationPage({ scope, models, modelsLoading }: ConversationPageProps) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversation, setActiveConversation] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<ConversationMessage[]>([]);
  const [modelId, setModelId] = useState("");
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!modelId && models.length) setModelId(models[0]?.model ?? "");
  }, [modelId, models]);

  useEffect(() => {
    let active = true;
    setActiveConversation(null);
    setMessages([]);
    setConversations([]);
    setError("");
    if (!scope) return () => { active = false; };
    setLoading(true);
    void invoke<{ conversations: Conversation[] }>("list_conversations", {
      organizationId: scope.organizationId,
      ventureId: scope.ventureId,
      limit: 50
    }).then(result => {
      if (!active) return;
      setConversations(result.conversations);
      if (result.conversations[0]) setActiveConversation(result.conversations[0]);
    }).catch(reason => {
      if (active) setError(String(reason));
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [scope?.organizationId, scope?.ventureId]);

  useEffect(() => {
    let active = true;
    if (!activeConversation) {
      setMessages([]);
      return () => { active = false; };
    }
    void invoke<{ messages: ConversationMessage[] }>("list_conversation_messages", {
      conversationId: activeConversation.id,
      limit: 100
    }).then(result => {
      if (active) setMessages(result.messages);
    }).catch(reason => {
      if (active) setError(String(reason));
    });
    return () => { active = false; };
  }, [activeConversation?.id]);

  async function startConversation() {
    if (!scope || loading) return;
    setLoading(true);
    setError("");
    try {
      const result = await invoke<{ conversation: Conversation }>("create_conversation", {
        organizationId: scope.organizationId,
        ventureId: scope.ventureId,
        targetType: "central",
        title: "New conversation",
        idempotencyKey: crypto.randomUUID()
      });
      setConversations(previous => [result.conversation, ...previous.filter(item => item.id !== result.conversation.id)]);
      setActiveConversation(result.conversation);
      setMessages([]);
    } catch (reason) {
      setError(String(reason));
    } finally {
      setLoading(false);
    }
  }

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const content = draft.trim();
    if (!content || !activeConversation || !modelId || sending) return;
    setSending(true);
    setError("");
    setDraft("");
    try {
      const saved = await invoke<{ message: ConversationMessage }>("create_conversation_message", {
        conversationId: activeConversation.id,
        content,
        idempotencyKey: crypto.randomUUID()
      });
      setMessages(previous => [...previous, saved.message]);
      const reply = await invoke<{ message: ConversationMessage }>("reply_to_conversation", {
        conversationId: activeConversation.id,
        userMessageId: saved.message.id,
        modelId
      });
      setMessages(previous => [...previous, reply.message]);
      setConversations(previous => previous.map(item => item.id === activeConversation.id
        ? { ...item, messageCount: item.messageCount + 2, lastMessageAt: reply.message.createdAt, lastMessagePreview: reply.message.content.slice(0, 240) }
        : item
      ).sort((a, b) => (b.lastMessageAt ?? b.updatedAt).localeCompare(a.lastMessageAt ?? a.updatedAt)));
    } catch (reason) {
      setDraft(content);
      setError(String(reason));
      try {
        const history = await invoke<{ messages: ConversationMessage[] }>("list_conversation_messages", {
          conversationId: activeConversation.id,
          limit: 100
        });
        setMessages(history.messages);
      } catch {
        // Keep the original inference or persistence error visible.
      }
    } finally {
      setSending(false);
    }
  }

  if (!scope) {
    return <section className="rounded-3xl border border-white/10 bg-white/[0.03] px-6 py-16 text-center"><h2 className="text-lg font-medium text-white">Choose a venture first</h2><p className="mt-2 text-sm text-white/45">Conversations are currently scoped to a venture for privacy and access control.</p></section>;
  }

  return (
    <div className="mx-auto grid w-full max-w-[1500px] gap-5 xl:grid-cols-[280px_minmax(0,1fr)]">
      <aside className="flex min-h-[220px] flex-col rounded-[1.75rem] border border-white/[0.08] bg-[#0e1419] p-4 xl:min-h-[calc(100vh-190px)]">
        <div className="flex items-center justify-between px-2 py-2">
          <div><span className="text-[10px] uppercase tracking-[0.2em] text-cyan-100/55">Your space</span><h2 className="mt-1 text-sm font-medium text-white">Conversations</h2></div>
          <Button size="icon" variant="ghost" aria-label="Start a conversation" onClick={() => void startConversation()} disabled={loading}><AppIcon name="plus" /></Button>
        </div>
        <div className="mt-4 flex-1 space-y-1 overflow-y-auto">
          {loading && <p className="px-3 py-4 text-xs text-white/40">Loading conversations…</p>}
          {!loading && conversations.length === 0 && <p className="px-3 py-5 text-xs leading-6 text-white/40">Start a conversation with SIDON. Your history stays inside this venture.</p>}
          {conversations.map(conversation => (
            <button key={conversation.id} type="button" onClick={() => setActiveConversation(conversation)} className={activeConversation?.id === conversation.id ? "w-full rounded-xl border border-cyan-200/15 bg-cyan-100/[0.07] px-3 py-3 text-left" : "w-full rounded-xl border border-transparent px-3 py-3 text-left transition hover:bg-white/[0.04]"}>
              <span className="block truncate text-xs font-medium text-white/85">{conversation.title}</span>
              <span className="mt-1 block truncate text-[10px] text-white/35">{conversation.lastMessagePreview ?? "No messages yet"}</span>
            </button>
          ))}
        </div>
        <div className="mt-4 border-t border-white/[0.07] pt-4">
          <label htmlFor="conversation-model" className="mb-2 block text-[10px] uppercase tracking-[0.17em] text-white/40">Local model</label>
          <select id="conversation-model" value={modelId} onChange={event => setModelId(event.target.value)} disabled={modelsLoading || models.length === 0 || sending} className="w-full rounded-xl border border-white/10 bg-[#151e24] px-3 py-2.5 text-xs text-white outline-none focus:border-cyan-100/40">
            {models.length === 0 && <option value="">No installed models</option>}
            {models.map(model => <option key={model.model} value={model.model}>{model.name}</option>)}
          </select>
          <p className="mt-2 text-[10px] leading-5 text-white/35">Responses run through Ollama on this machine. No hosted fallback.</p>
        </div>
      </aside>

      <section className="flex min-h-[calc(100vh-190px)] flex-col overflow-hidden rounded-[1.75rem] border border-white/[0.08] bg-[#0e1419]">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] px-5 py-4 sm:px-7">
          <div><span className="text-[10px] uppercase tracking-[0.2em] text-cyan-100/55">SIDON / {scope.ventureName}</span><h1 className="mt-1 text-lg font-medium tracking-tight text-white">{activeConversation?.title ?? "Talk with SIDON"}</h1></div>
          <span className="rounded-full border border-emerald-200/15 bg-emerald-100/[0.05] px-3 py-1.5 text-[10px] text-emerald-100/70">LOCAL INFERENCE</span>
        </header>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-7 sm:px-8">
          {!activeConversation && <div className="mx-auto flex min-h-[360px] max-w-lg flex-col items-center justify-center text-center"><div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-cyan-100/15 bg-cyan-100/[0.05] text-cyan-100"><AppIcon name="sparkles" /></div><h2 className="text-2xl font-medium tracking-tight text-white">What are we building?</h2><p className="mt-3 text-sm leading-7 text-white/45">Start a conversation to think through an idea, plan work or explore a problem with a local model.</p><Button className="mt-6" onClick={() => void startConversation()} disabled={loading}>Start a conversation</Button></div>}
          {activeConversation && messages.length === 0 && <div className="mx-auto flex min-h-[300px] max-w-lg flex-col items-center justify-center text-center"><h2 className="text-xl font-medium text-white">A fresh space to think</h2><p className="mt-2 text-sm leading-7 text-white/45">Tell SIDON what you want to work through. Your messages and local model replies are saved in this venture.</p></div>}
          {messages.map(message => (
            <article key={message.id} className={message.role === "user" ? "ml-auto max-w-[min(780px,92%)]" : "mr-auto max-w-[min(780px,92%)]"}>
              <div className="mb-2 flex items-center gap-2 text-[10px] uppercase tracking-[0.14em] text-white/35"><span>{message.role === "user" ? "You" : message.role === "assistant" ? "SIDON · LOCAL MODEL" : message.role}</span><span>·</span><time dateTime={message.createdAt}>{formatTime(message.createdAt)}</time></div>
              <div className={message.role === "user" ? "rounded-2xl rounded-tr-md border border-cyan-100/10 bg-cyan-100/[0.07] px-4 py-3.5 text-sm leading-7 text-white/90" : "rounded-2xl rounded-tl-md border border-white/[0.07] bg-white/[0.035] px-4 py-3.5 text-sm leading-7 text-white/80"}>
                <p className="whitespace-pre-wrap break-words">{message.content}</p>
              </div>
            </article>
          ))}
          {sending && <div className="mr-auto flex items-center gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.035] px-4 py-3 text-xs text-white/45"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-cyan-100/70" />The local model is thinking…</div>}
        </div>

        <div className="border-t border-white/[0.07] p-4 sm:p-6">
          {error && <p role="alert" className="mb-3 rounded-xl border border-rose-200/15 bg-rose-100/[0.05] px-3 py-2 text-xs text-rose-100/80">{error}</p>}
          {models.length === 0 && <p className="mb-3 text-xs text-amber-100/65">Install a model in Model Hub before starting local inference.</p>}
          <form onSubmit={event => void sendMessage(event)} className="mx-auto flex max-w-5xl items-end gap-3 rounded-2xl border border-white/[0.1] bg-[#151e24] p-2 focus-within:border-cyan-100/25">
            <Textarea value={draft} onChange={event => setDraft(event.target.value)} placeholder={activeConversation ? "Message SIDON…" : "Start a conversation first…"} rows={2} maxLength={16000} disabled={!activeConversation || sending || models.length === 0} className="max-h-40 min-h-[52px] resize-y border-0 bg-transparent text-sm text-white shadow-none focus-visible:ring-0" />
            <Button type="submit" size="icon" aria-label="Send message" disabled={!activeConversation || !draft.trim() || !modelId || sending}><AppIcon name="arrow-up" /></Button>
          </form>
          <p className="mx-auto mt-2 max-w-5xl text-[10px] text-white/30">Local model responses are generated on your device. SIDON does not yet execute tools or delegate work from this chat.</p>
        </div>
      </section>
    </div>
  );
}
