import { useMemo, useState } from "react";
import type { OllamaModelSummary, OllamaStatus } from "@/app/contracts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AppIcon } from "@/components/ui/app-icon";
import { nvidiaFreeEndpoints, type NvidiaModelCategory } from "./nvidia-free-endpoints";

type ModelHubPageProps = {
  ollamaStatus: OllamaStatus | null;
  ollamaModels: OllamaModelSummary[];
  loading: boolean;
  error: string;
  onRefresh: () => void;
};

const categoryLabels: Record<NvidiaModelCategory, string> = {
  language: "Language & agents",
  retrieval: "Knowledge & data",
  "safety-science": "Safety & science",
  "vision-audio": "Vision, audio & media",
  autonomy: "Autonomous systems"
};

function formatBytes(bytes?: number): string {
  if (bytes === undefined) return "Size unavailable";
  if (bytes >= 1_000_000_000) return `${(bytes / 1_000_000_000).toFixed(1)} GB`;
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(0)} MB`;
  return `${bytes.toLocaleString()} bytes`;
}

export function ModelHubPage({ ollamaStatus, ollamaModels, loading, error, onRefresh }: ModelHubPageProps) {
  const [activeProvider, setActiveProvider] = useState<"ollama" | "nvidia">("ollama");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<NvidiaModelCategory | "all">("all");

  const visibleNvidiaModels = useMemo(() => {
    const query = search.trim().toLowerCase();
    return nvidiaFreeEndpoints.filter(model => {
      const matchesCategory = category === "all" || model.category === category;
      const matchesSearch = !query || [model.name, model.publisher, model.description, model.bestFor].some(value => value.toLowerCase().includes(query));
      return matchesCategory && matchesSearch;
    });
  }, [category, search]);

  return (
    <div className="space-y-6">
      <section className="grid gap-4 lg:grid-cols-[1.25fr_0.75fr]">
        <div className="rounded-2xl border border-white/10 bg-gradient-to-br from-white/[0.07] to-white/[0.015] p-6">
          <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-emerald-300/80">SIDON INTELLIGENCE</span>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white">Model Hub</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-white/55">Inspect and connect the models that power SIDON. Keep local inference private, compare hosted providers, and assign models by the work they are actually good at.</p>
          <div className="mt-5 flex flex-wrap gap-2">
            <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs text-white/70">Provider-neutral</span>
            <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs text-white/70">Founder-controlled</span>
            <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs text-white/70">Privacy-aware routing</span>
          </div>
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/[0.025] p-5">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/40">Local inference</span>
            <span className={ollamaStatus ? "rounded-full border border-emerald-300/20 bg-emerald-300/10 px-2.5 py-1 text-[10px] font-medium text-emerald-200" : "rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[10px] font-medium text-white/45"}>{ollamaStatus ? "Connected" : "Not connected"}</span>
          </div>
          <div className="mt-4 text-lg font-semibold text-white">Ollama</div>
          <p className="mt-1 text-xs text-white/45">http://127.0.0.1:11434</p>
          <div className="mt-4 flex items-end justify-between gap-3">
            <div><div className="text-2xl font-semibold tabular-nums text-white">{ollamaStatus ? ollamaModels.length : "—"}</div><div className="text-xs text-white/45">Installed models</div></div>
            <Button className="quiet-button" size="sm" onClick={onRefresh} disabled={loading}><AppIcon name="refresh" /> {loading ? "Checking…" : "Check local"}</Button>
          </div>
          {ollamaStatus && <p className="mt-3 text-xs text-white/45">Ollama {ollamaStatus.version} · Last checked {new Date(ollamaStatus.checkedAt).toLocaleTimeString()}</p>}
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-2 border-b border-white/10 pb-3">
        <button type="button" onClick={() => setActiveProvider("ollama")} aria-pressed={activeProvider === "ollama"} className={activeProvider === "ollama" ? "rounded-lg bg-white/10 px-4 py-2 text-sm font-medium text-white" : "rounded-lg px-4 py-2 text-sm text-white/50 hover:bg-white/[0.04] hover:text-white"}>Local models</button>
        <button type="button" onClick={() => setActiveProvider("nvidia")} aria-pressed={activeProvider === "nvidia"} className={activeProvider === "nvidia" ? "rounded-lg bg-white/10 px-4 py-2 text-sm font-medium text-white" : "rounded-lg px-4 py-2 text-sm text-white/50 hover:bg-white/[0.04] hover:text-white"}>NVIDIA free catalogue <span className="ml-1 text-white/40">37</span></button>
      </div>

      {activeProvider === "ollama" ? (
        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div><span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/40">LOCAL PROVIDER</span><h3 className="mt-1 text-lg font-semibold text-white">Installed Ollama models</h3></div>
            <span className="text-xs text-white/40">Discovery only · generation is the next integration slice</span>
          </div>
          {error ? <div role="alert" className="rounded-xl border border-amber-300/20 bg-amber-300/[0.06] p-4 text-sm text-amber-100">{error}</div> : null}
          {!ollamaStatus ? (
            <div className="rounded-2xl border border-dashed border-white/10 bg-white/[0.02] p-8 text-center">
              <div className="text-sm font-medium text-white">Ollama is not reachable yet</div>
              <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-white/45">Start the Ollama service on this computer, then check again. SIDON currently connects only to the local default endpoint; it will not send your prompts to a remote host.</p>
              <Button className="quiet-button mt-4" onClick={onRefresh} disabled={loading}><AppIcon name="refresh" /> Retry connection</Button>
            </div>
          ) : ollamaModels.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/10 p-8 text-center"><div className="text-sm font-medium text-white">Ollama is running, but no models are installed</div><p className="mt-2 text-sm text-white/45">Install a model with Ollama first. SIDON will list it here after refreshing.</p></div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {ollamaModels.map(model => (
                <article key={model.id} className="rounded-xl border border-white/10 bg-white/[0.025] p-4">
                  <div className="flex items-start justify-between gap-3"><h4 className="break-all text-sm font-semibold text-white">{model.name}</h4><span className="shrink-0 rounded-full border border-emerald-300/15 bg-emerald-300/[0.06] px-2 py-1 text-[10px] text-emerald-200">Local</span></div>
                  <p className="mt-2 text-xs text-white/45">{[model.family, model.parameterSize, model.quantizationLevel].filter(Boolean).join(" · ") || "Model metadata available"}</p>
                  <div className="mt-4 flex items-center justify-between border-t border-white/[0.07] pt-3 text-xs text-white/40"><span>{formatBytes(model.sizeBytes)}</span><span>Capabilities not yet probed</span></div>
                </article>
              ))}
            </div>
          )}
        </section>
      ) : (
        <section className="space-y-4">
          <div className="rounded-xl border border-sky-300/15 bg-sky-300/[0.04] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2"><div className="text-sm font-medium text-white">NVIDIA API Catalog snapshot</div><span className="rounded-full border border-sky-300/20 bg-sky-300/10 px-2.5 py-1 text-[10px] text-sky-100">37 Free Endpoint entries</span></div>
            <p className="mt-2 text-xs leading-5 text-white/50">Catalogue checked 7 December 2026. This is model discovery and guidance only: NVIDIA API credentials and live inference are not connected yet. Free endpoint access is subject to NVIDIA's eligibility, quotas, availability and model terms; it is not unlimited.</p>
          </div>
          <div className="flex flex-col gap-3 md:flex-row">
            <Input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search models, publishers or capabilities…" className="md:max-w-sm" />
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setCategory("all")} className={category === "all" ? "rounded-lg bg-white/10 px-3 py-2 text-xs text-white" : "rounded-lg border border-white/10 px-3 py-2 text-xs text-white/50"}>All</button>
              {(Object.keys(categoryLabels) as NvidiaModelCategory[]).map(key => <button type="button" key={key} onClick={() => setCategory(key)} className={category === key ? "rounded-lg bg-white/10 px-3 py-2 text-xs text-white" : "rounded-lg border border-white/10 px-3 py-2 text-xs text-white/50"}>{categoryLabels[key]}</button>)}
            </div>
          </div>
          <div className="flex items-center justify-between text-xs text-white/40"><span>{visibleNvidiaModels.length} models shown</span><a href="https://build.nvidia.com/models" target="_blank" rel="noreferrer" className="text-sky-200/80 hover:text-sky-100">Open live NVIDIA catalogue ↗</a></div>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {visibleNvidiaModels.map(model => (
              <article key={model.id} className="flex min-h-52 flex-col rounded-xl border border-white/10 bg-white/[0.025] p-4">
                <div className="flex items-start justify-between gap-2"><span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-white/40">{categoryLabels[model.category]}</span><span className="rounded-full border border-emerald-300/15 bg-emerald-300/[0.06] px-2 py-1 text-[9px] text-emerald-200">{model.access}</span></div>
                <h4 className="mt-3 text-sm font-semibold text-white">{model.name}</h4>
                <p className="mt-1 text-[11px] text-white/35">{model.publisher}</p>
                <p className="mt-3 text-xs leading-5 text-white/55">{model.description}</p>
                <div className="mt-auto border-t border-white/[0.07] pt-3"><div className="text-[9px] font-semibold uppercase tracking-[0.14em] text-sky-200/60">Best for</div><p className="mt-1 text-xs leading-5 text-white/65">{model.bestFor}</p></div>
              </article>
            ))}
          </div>
          {visibleNvidiaModels.length === 0 && <div className="rounded-xl border border-dashed border-white/10 p-8 text-center text-sm text-white/45">No catalogue entries match that search.</div>}
        </section>
      )}
    </div>
  );
}
