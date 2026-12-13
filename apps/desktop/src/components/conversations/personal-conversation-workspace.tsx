import type { FormEvent } from "react";
import type { ConversationMessage, OllamaModelSummary, WorkspaceConversation } from "@/app/contracts";
import type { NvidiaFreeEndpoint } from "@sidon/contracts";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type Props = {
  workspaceName: string;
  conversations: WorkspaceConversation[];
  activeConversationId: string;
  messages: ConversationMessage[];
  models: OllamaModelSummary[];
  selectedModelId: string;
  nvidiaModels: NvidiaFreeEndpoint[];
  nvidiaConfigured: boolean;
  providerMode: "ollama" | "nvidia-nim";
  selectedNvidiaModelId: string;
  loading: boolean;
  sending: boolean;
  error: string;
  draft: string;
  onDraftChange: (value: string) => void;
  onCreate: () => void;
  onSelect: (id: string) => void;
  onModelChange: (id: string) => void;
  onProviderChange: (provider: "ollama" | "nvidia-nim") => void;
  onNvidiaModelChange: (id: string) => void;
  onSend: (event: FormEvent<HTMLFormElement>, provider: "ollama" | "nvidia-nim", modelId: string) => void;
};

function time(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(date);
}

export function PersonalConversationWorkspace(props: Props) {
  const active = props.conversations.find(item => item.id === props.activeConversationId);
  const modelId = props.providerMode === "ollama" ? props.selectedModelId : props.selectedNvidiaModelId;
  const modelReady = props.providerMode === "ollama" ? props.models.length > 0 : props.nvidiaConfigured && props.nvidiaModels.length > 0;
  return (
    <section className="mx-auto grid w-full max-w-[1500px] gap-5 xl:grid-cols-[280px_minmax(0,1fr)]">
      <aside className="flex min-h-[260px] flex-col rounded-[1.75rem] border border-white/[0.08] bg-[#0e1419] p-4 xl:min-h-[calc(100vh-190px)]">
        <div className="flex items-center justify-between px-2 py-2">
          <div><span className="text-[10px] uppercase tracking-[0.2em] text-cyan-100/55">Personal memory</span><h2 className="mt-1 text-sm font-medium text-white">Conversations</h2></div>
          <Button size="sm" variant="outline" onClick={props.onCreate} disabled={props.loading || props.sending}>New</Button>
        </div>
        <div className="mt-4 flex-1 space-y-1 overflow-y-auto">
          {props.loading && props.conversations.length === 0 && <p className="px-3 py-4 text-xs text-white/40">Loading conversations…</p>}
          {!props.loading && props.conversations.length === 0 && <p className="px-3 py-5 text-xs leading-6 text-white/40">Start a private conversation with SIDON. Your history stays in this personal workspace.</p>}
          {props.conversations.map(item => <button key={item.id} type="button" onClick={() => props.onSelect(item.id)} aria-current={props.activeConversationId === item.id ? "page" : undefined} className={props.activeConversationId === item.id ? "w-full rounded-xl border border-cyan-200/15 bg-cyan-100/[0.07] px-3 py-3 text-left" : "w-full rounded-xl border border-transparent px-3 py-3 text-left transition hover:bg-white/[0.04]"}>
            <span className="block truncate text-xs font-medium text-white/85">{item.title}</span>
            <span className="mt-1 block truncate text-[10px] text-white/35">{item.lastMessagePreview ?? "No messages yet"}</span>
          </button>)}
        </div>
        <div className="mt-4 border-t border-white/[0.07] pt-4">
          <div className="mb-2 flex items-center justify-between"><span className="text-[10px] uppercase tracking-[0.17em] text-white/40">Inference</span><span className="text-[10px] text-emerald-100/60">Private workspace</span></div>
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-white/[0.04] p-1">
            <button type="button" aria-pressed={props.providerMode === "ollama"} onClick={() => props.onProviderChange("ollama")} className={props.providerMode === "ollama" ? "rounded-lg bg-cyan-100/10 px-2 py-2 text-[10px] text-cyan-50" : "rounded-lg px-2 py-2 text-[10px] text-white/45"}>LOCAL</button>
            <button type="button" aria-pressed={props.providerMode === "nvidia-nim"} onClick={() => props.onProviderChange("nvidia-nim")} className={props.providerMode === "nvidia-nim" ? "rounded-lg bg-cyan-100/10 px-2 py-2 text-[10px] text-cyan-50" : "rounded-lg px-2 py-2 text-[10px] text-white/45"}>NVIDIA</button>
          </div>
          {props.providerMode === "ollama" ? <Select value={props.selectedModelId || null} onValueChange={value => props.onModelChange(value ?? "")} disabled={!props.models.length || props.sending}>
            <SelectTrigger className="mt-2 w-full"><SelectValue placeholder={props.models.length ? "Choose local model" : "No local models"} /></SelectTrigger>
            <SelectContent>{props.models.map(model => <SelectItem key={model.id} value={model.id}>{model.name}</SelectItem>)}</SelectContent>
          </Select> : <Select value={props.selectedNvidiaModelId || null} onValueChange={value => props.onNvidiaModelChange(value ?? "")} disabled={!props.nvidiaConfigured || !props.nvidiaModels.length || props.sending}>
            <SelectTrigger className="mt-2 w-full"><SelectValue placeholder="Choose NVIDIA model" /></SelectTrigger>
            <SelectContent>{props.nvidiaModels.map(model => <SelectItem key={model.id} value={model.apiModelId}>{model.name}</SelectItem>)}</SelectContent>
          </Select>}
          <p className="mt-2 text-[10px] leading-5 text-white/35">{props.providerMode === "ollama" ? "Local inference stays on this device." : "Hosted inference requires explicit sharing consent."}</p>
        </div>
      </aside>

      <section className="flex min-h-[calc(100vh-190px)] flex-col overflow-hidden rounded-[1.75rem] border border-white/[0.08] bg-[#0e1419]">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] px-5 py-4 sm:px-7">
          <div><span className="text-[10px] uppercase tracking-[0.2em] text-cyan-100/55">SIDON / PERSONAL</span><h1 className="mt-1 text-lg font-medium tracking-tight text-white">{active?.title ?? props.workspaceName}</h1></div>
          <span className="rounded-full border border-emerald-200/15 bg-emerald-100/[0.05] px-3 py-1.5 text-[10px] text-emerald-100/70">{props.providerMode === "ollama" ? "LOCAL INFERENCE" : "HOSTED INFERENCE"}</span>
        </header>
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-7 sm:px-8">
          {!active && <div className="mx-auto flex min-h-[360px] max-w-lg flex-col items-center justify-center text-center"><h2 className="text-2xl font-medium tracking-tight text-white">Your personal operating space.</h2><p className="mt-3 text-sm leading-7 text-white/45">Think through an idea, organise your work, learn something new or plan your next move with SIDON.</p><Button className="mt-6" onClick={props.onCreate} disabled={props.loading}>Start a conversation</Button></div>}
          {active && props.messages.length === 0 && !props.loading && <div className="mx-auto flex min-h-[300px] max-w-lg flex-col items-center justify-center text-center"><h2 className="text-xl font-medium text-white">A fresh space to think</h2><p className="mt-2 text-sm leading-7 text-white/45">Tell SIDON what you want to work through. Your messages and model replies are saved in this personal workspace.</p></div>}
          {props.messages.map(message => <article key={message.id} className={message.role === "user" ? "ml-auto max-w-[min(780px,92%)]" : "mr-auto max-w-[min(780px,92%)]"}>
            <div className="mb-2 flex items-center gap-2 text-[10px] uppercase tracking-[0.14em] text-white/35"><span>{message.role === "user" ? "You" : "SIDON"}</span><span>·</span><time>{time(message.createdAt)}</time></div>
            <div className={message.role === "user" ? "rounded-2xl rounded-tr-md border border-cyan-100/10 bg-cyan-100/[0.07] px-4 py-3.5 text-sm leading-7 text-white/90" : "rounded-2xl rounded-tl-md border border-white/[0.07] bg-white/[0.035] px-4 py-3.5 text-sm leading-7 text-white/80"}><p className="whitespace-pre-wrap break-words">{message.content}</p></div>
          </article>)}
          {props.sending && <div className="mr-auto flex items-center gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.035] px-4 py-3 text-xs text-white/45"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-cyan-100/70" />SIDON is thinking…</div>}
          {props.loading && <p className="text-center text-xs text-white/35">Loading conversation…</p>}
        </div>
        <div className="border-t border-white/[0.07] p-4 sm:p-6">
          {props.error && <p role="alert" className="mb-3 rounded-xl border border-rose-200/15 bg-rose-100/[0.05] px-3 py-2 text-xs text-rose-100/80">{props.error}</p>}
          {!modelReady && <p className="mb-3 text-xs text-amber-100/65">{props.providerMode === "ollama" ? "Install a local model in Model Hub before sending." : "Configure NVIDIA credentials and select a model before sending."}</p>}
          <form onSubmit={event => props.onSend(event, props.providerMode, modelId)} className="mx-auto flex max-w-5xl items-end gap-3 rounded-2xl border border-white/[0.1] bg-[#151e24] p-2 focus-within:border-cyan-100/25">
            <Textarea value={props.draft} onChange={event => props.onDraftChange(event.target.value)} placeholder={active ? "Message SIDON…" : "Start a conversation first…"} rows={2} maxLength={16000} disabled={!active || props.sending || !modelReady} className="max-h-40 min-h-[52px] resize-y border-0 bg-transparent text-sm text-white shadow-none focus-visible:ring-0" />
            <Button type="submit" disabled={!active || !props.draft.trim() || !modelId || props.sending || !modelReady}>Send</Button>
          </form>
          <p className="mx-auto mt-2 max-w-5xl text-[10px] text-white/30">Private personal conversation · SIDON will only claim actions confirmed by connected runtime capabilities.</p>
        </div>
      </section>
    </section>
  );
}
