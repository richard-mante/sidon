import { useMemo, useState } from "react";
import type { NvidiaConnectionTest, OllamaModelSummary, OllamaStatus } from "@/app/contracts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AppIcon } from "@/components/ui/app-icon";
import { NVIDIA_CATALOGUE_SOURCE_URL, nvidiaFreeEndpoints, type NvidiaModelCategory, type NvidiaIntegrationStatus } from "@sidon/contracts";

type ModelHubPageProps = {
  scope: { organizationId: string; ventureId: string } | null;
  ollamaStatus: OllamaStatus | null;
  ollamaModels: OllamaModelSummary[];
  loading: boolean;
  error: string;
  nvidiaConfigured: boolean;
  nvidiaBusy: boolean;
  nvidiaError: string;
  nvidiaTestResult: NvidiaConnectionTest | null;
  onSaveNvidiaApiKey: (apiKey: string) => Promise<boolean>;
  onTestNvidiaConnection: () => Promise<void>;
  onRemoveNvidiaApiKey: () => Promise<void>;
  onRunNvidiaEmbeddings: (scope: { organizationId: string; ventureId: string }, modelId: string, inputs: string[], inputType: "passage" | "query") => Promise<{ modelId: string; embeddings: Array<{ index: number; vector: number[] }>; completedAt: string }>;
  onRunNvidiaReranking: (scope: { organizationId: string; ventureId: string }, modelId: string, query: string, passages: string[]) => Promise<{ modelId: string; rankings: Array<{ index: number; logit: number }>; completedAt: string }>;
  onRefresh: () => void;
};

const categoryLabels: Record<NvidiaModelCategory, string> = {
  language: "Language & agents",
  retrieval: "Knowledge & data",
  "safety-science": "Safety & science",
  "vision-audio": "Vision, audio & media",
  autonomy: "Autonomous systems"
};

const integrationStatusLabels: Record<NvidiaIntegrationStatus, string> = {
  chat_api_verified: "Chat API verified",
  specialist_api_integrated: "Specialist API integrated",
  specialist_api_verified: "Specialist API verified",
  specialist_api_pending: "Specialist API pending",
  catalogue_only: "Catalogue only"
};

function formatBytes(bytes?: number): string {
  if (bytes === undefined) return "Size unavailable";
  if (bytes >= 1_000_000_000) return `${(bytes / 1_000_000_000).toFixed(1)} GB`;
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(0)} MB`;
  return `${bytes.toLocaleString()} bytes`;
}

export function ModelHubPage({ scope, ollamaStatus, ollamaModels, loading, error, nvidiaConfigured, nvidiaBusy, nvidiaError, nvidiaTestResult, onSaveNvidiaApiKey, onTestNvidiaConnection, onRemoveNvidiaApiKey, onRunNvidiaEmbeddings, onRunNvidiaReranking, onRefresh }: ModelHubPageProps) {
  const [activeProvider, setActiveProvider] = useState<"ollama" | "nvidia">("ollama");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<NvidiaModelCategory | "all">("all");
  const [nvidiaApiKey, setNvidiaApiKey] = useState("");
  const [retrievalMode, setRetrievalMode] = useState<"embed" | "rerank">("embed");
  const [embeddingInputType, setEmbeddingInputType] = useState<"passage" | "query">("passage");
  const [retrievalModel, setRetrievalModel] = useState("nvidia/nemotron-3.5-embed-1b");
  const [retrievalInput, setRetrievalInput] = useState("");
  const [retrievalQuery, setRetrievalQuery] = useState("");
  const [retrievalConsent, setRetrievalConsent] = useState(false);
  const [retrievalBusy, setRetrievalBusy] = useState(false);
  const [retrievalError, setRetrievalError] = useState("");
  const [retrievalResult, setRetrievalResult] = useState<
    | { kind: "embeddings"; model: string; vectors: number[][] }
    | { kind: "rerank"; model: string; rankings: Array<{ index: number; relevanceScore?: number; logit?: number }>; passages: string[] }
    | null
  >(null);

  async function runRetrieval() {
    if (!scope || !nvidiaConfigured || !retrievalConsent || retrievalBusy) return;
    setRetrievalBusy(true);
    setRetrievalError("");
    setRetrievalResult(null);
    try {
      if (retrievalMode === "embed") {
        const inputs = embeddingInputType === "query" ? [retrievalInput.trim()] : retrievalInput.split("\n").map(value => value.trim()).filter(Boolean);
        const result = await onRunNvidiaEmbeddings(scope, retrievalModel, inputs, embeddingInputType);
        setRetrievalResult({ kind: "embeddings", model: result.modelId, vectors: result.embeddings.map(item => item.vector) });
      } else {
        const passages = retrievalInput.split("\n").map(value => value.trim()).filter(Boolean);
        const result = await onRunNvidiaReranking(scope, retrievalModel, retrievalQuery, passages);
        setRetrievalResult({ kind: "rerank", model: result.modelId, rankings: result.rankings, passages });
      }
    } catch (error) {
      setRetrievalError(String(error));
    } finally {
      setRetrievalBusy(false);
    }
  }

  async function saveNvidiaKey() {
    if (!nvidiaApiKey.trim() || nvidiaBusy) return;
    const saved = await onSaveNvidiaApiKey(nvidiaApiKey);
    if (saved) setNvidiaApiKey("");
  }

  const verifiedChatCount = nvidiaFreeEndpoints.filter(model => model.integrationStatus === "chat_api_verified").length;
  const specialistIntegratedCount = nvidiaFreeEndpoints.filter(model => model.integrationStatus === "specialist_api_integrated").length;
  const specialistVerifiedCount = nvidiaFreeEndpoints.filter(model => model.integrationStatus === "specialist_api_verified").length;
  const specialistPendingCount = nvidiaFreeEndpoints.filter(model => model.integrationStatus === "specialist_api_pending").length;
  const catalogueOnlyCount = nvidiaFreeEndpoints.filter(model => model.integrationStatus === "catalogue_only").length;

  const visibleNvidiaModels = useMemo(() => {
    const query = search.trim().toLowerCase();
    return nvidiaFreeEndpoints.filter(model => {
      const matchesCategory = category === "all" || model.category === category;
      const matchesSearch = !query || [model.name, model.publisher, model.description, model.bestFor, model.apiModelId ?? ""].some(value => value.toLowerCase().includes(query));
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
            <span className="text-xs text-white/40">Local inference available · install and manage models with Ollama</span>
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
                  <div className="mt-4 flex items-center justify-between border-t border-white/[0.07] pt-3 text-xs text-white/40"><span>{formatBytes(model.sizeBytes)}</span><span>Ready for local chat · specialist capabilities are model-dependent</span></div>
                </article>
              ))}
            </div>
          )}
        </section>
      ) : (
        <section className="space-y-4">
          <div className="rounded-xl border border-sky-300/15 bg-sky-300/[0.04] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2"><div className="text-sm font-medium text-white">NVIDIA API Catalog snapshot</div><span className="rounded-full border border-sky-300/20 bg-sky-300/10 px-2.5 py-1 text-[10px] text-sky-100">37 NVIDIA model entries</span></div>
            <p className="mt-2 text-xs leading-5 text-white/50">Catalogue checked 7 December 2026. Hosted NVIDIA Developer Program preview endpoints are for prototyping, research and development; production use requires an NVIDIA AI Enterprise license. Access is subject to account eligibility, quotas, availability and model terms. Some catalogue entries require self-hosted NIM rather than a hosted endpoint.</p>
            <p className="mt-2 text-[11px] text-white/40">{verifiedChatCount} standard chat APIs verified · {specialistIntegratedCount} specialist models integrated · {specialistVerifiedCount} specialist APIs verified · {specialistPendingCount} specialist pending · {catalogueOnlyCount} catalogue-only</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.025] p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div><div className="text-sm font-medium text-white">NVIDIA NIM connection</div><p className="mt-1 text-xs text-white/45">Save your NVIDIA API key in the Linux desktop keyring. SIDON never reads it back into the interface.</p></div>
              <span className={nvidiaConfigured ? "rounded-full border border-emerald-300/20 bg-emerald-300/10 px-2.5 py-1 text-[10px] text-emerald-200" : "rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[10px] text-white/45"}>{nvidiaTestResult?.connected ? "Connected" : nvidiaConfigured ? "Key saved" : "Not connected"}</span>
            </div>
            <div className="mt-4 flex flex-col gap-2 md:flex-row">
              <Input type="password" value={nvidiaApiKey} onChange={event => setNvidiaApiKey(event.target.value)} autoComplete="off" spellCheck={false} placeholder={nvidiaConfigured ? "Enter a new key to replace the saved key" : "Paste your NVIDIA nvapi- key"} className="md:max-w-md" />
              <Button className="quiet-button" onClick={() => void saveNvidiaKey()} disabled={nvidiaBusy || !nvidiaApiKey.trim()}>{nvidiaBusy ? "Saving…" : nvidiaConfigured ? "Replace key" : "Save key"}</Button>
              <Button className="quiet-button" onClick={() => void onTestNvidiaConnection()} disabled={nvidiaBusy || !nvidiaConfigured}>{nvidiaBusy ? "Working…" : "Test connection"}</Button>
              {nvidiaConfigured && <Button variant="ghost" className="text-white/45" onClick={() => void onRemoveNvidiaApiKey()} disabled={nvidiaBusy}>Remove</Button>}
            </div>
            {nvidiaError && <p role="alert" className="mt-3 rounded-lg border border-amber-300/20 bg-amber-300/[0.06] p-3 text-xs text-amber-100">{nvidiaError}</p>}
            {nvidiaTestResult?.connected && <div className="mt-3 rounded-lg border border-emerald-300/15 bg-emerald-300/[0.05] p-3 text-xs text-emerald-100">Connected to NVIDIA NIM. Test model: {nvidiaTestResult.model}. The test generated at most {nvidiaTestResult.probeTokens} token. Checked {new Date(nvidiaTestResult.testedAtUnixSeconds * 1000).toLocaleString()}.</div>}
            <p className="mt-3 text-[11px] leading-5 text-white/40">Connection test sends a one-token probe to verify the key and one model's access; it consumes a small amount of quota and does not yet enable SIDON chat. On Linux, SIDON uses the desktop Secret Service; if unavailable, install <span className="font-mono text-white/60">libsecret-tools</span> and unlock your keyring.</p>
          </div>
          <section className="rounded-2xl border border-sky-200/15 bg-gradient-to-br from-sky-100/[0.055] to-white/[0.015] p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-sky-200/65">SPECIALIST INFERENCE</span><h3 className="mt-1 text-lg font-semibold text-white">Knowledge retrieval lab</h3><p className="mt-1 max-w-2xl text-xs leading-5 text-white/45">Try NVIDIA embedding and reranking endpoints before assigning them to the Knowledge Universe pipeline.</p></div>
              <div className="flex rounded-lg border border-white/10 bg-black/20 p-1">
                <button type="button" onClick={() => { setRetrievalMode("embed"); setRetrievalModel("nvidia/nemotron-3.5-embed-1b"); setRetrievalResult(null); }} className={retrievalMode === "embed" ? "rounded-md bg-white/10 px-3 py-1.5 text-xs text-white" : "rounded-md px-3 py-1.5 text-xs text-white/45"}>Embeddings</button>
                <button type="button" onClick={() => { setRetrievalMode("rerank"); setRetrievalModel("nvidia/nemotron-3.5-rerank-8b"); setRetrievalResult(null); }} className={retrievalMode === "rerank" ? "rounded-md bg-white/10 px-3 py-1.5 text-xs text-white" : "rounded-md px-3 py-1.5 text-xs text-white/45"}>Reranking</button>
              </div>
            </div>
            <div className="mt-4 grid gap-3 lg:grid-cols-[0.8fr_1.2fr]">
              <div className="space-y-3">
                <label className="block text-[10px] text-white/45">Specialist model
                  <select value={retrievalModel} onChange={event => setRetrievalModel(event.target.value)} className="mt-1.5 h-10 w-full rounded-lg border border-white/10 bg-[#111b20] px-3 text-xs text-white outline-none focus:border-sky-200/30">
                    {retrievalMode === "embed" ? <><option value="nvidia/nemotron-3.5-embed-1b">Nemotron 3.5 Embed 1B · multimodal retrieval</option><option value="nvidia/nemotron-3.5-embed-8b">Nemotron 3.5 Embed 8B · higher-capacity retrieval</option></> : <option value="nvidia/nemotron-3.5-rerank-8b">Nemotron 3.5 Rerank 8B · relevance ranking</option>}
                  </select>
                </label>
                {retrievalMode === "rerank" && <label className="block text-[10px] text-white/45">Search query<Input value={retrievalQuery} onChange={event => setRetrievalQuery(event.target.value)} placeholder="What should these passages answer?" className="mt-1.5" /></label>}
                {retrievalMode === "embed" && <label className="block text-[10px] text-white/45">Embedding purpose
                  <select value={embeddingInputType} onChange={event => setEmbeddingInputType(event.target.value as "passage" | "query")} className="mt-1.5 h-10 w-full rounded-lg border border-white/10 bg-[#111b20] px-3 text-xs text-white outline-none focus:border-sky-200/30">
                    <option value="passage">Passage · index knowledge documents</option>
                    <option value="query">Query · search existing knowledge</option>
                  </select>
                </label>}
                <label className="block text-[10px] text-white/45">{retrievalMode === "embed" ? (embeddingInputType === "query" ? "Search query · one query only" : "Text to embed · one passage per line") : "Candidate passages · one per line"}
                  <textarea value={retrievalInput} onChange={event => setRetrievalInput(event.target.value)} rows={6} placeholder={retrievalMode === "embed" ? (embeddingInputType === "query" ? "Enter one search query…" : "Paste knowledge notes, documentation or research…") : "Paste the passages to compare, one per line…"} className="mt-1.5 w-full resize-y rounded-lg border border-white/10 bg-black/20 p-3 text-xs leading-5 text-white placeholder:text-white/25 outline-none focus:border-sky-200/30" />
                </label>
                <label className="flex items-start gap-2 text-[10px] leading-5 text-white/55"><input type="checkbox" checked={retrievalConsent} onChange={event => setRetrievalConsent(event.target.checked)} className="mt-1 accent-sky-200" />I approve sending this text and query to NVIDIA's hosted endpoint for this test. Do not include confidential or personal data.</label>
                <Button className="quiet-button w-full" onClick={() => void runRetrieval()} disabled={!scope || !nvidiaConfigured || !retrievalConsent || retrievalBusy || !retrievalInput.trim() || (retrievalMode === "rerank" && !retrievalQuery.trim())}>{retrievalBusy ? "Running inference…" : retrievalMode === "embed" ? "Generate embeddings" : "Rank passages"}</Button>
                {!scope && <p className="text-[10px] text-amber-100/65">Select a venture before testing models so the request is authorized in the correct scope.</p>}{!nvidiaConfigured && <p className="text-[10px] text-amber-100/65">Connect NVIDIA NIM above to use this lab.</p>}
                {retrievalError && <p role="alert" className="rounded-lg border border-amber-300/20 bg-amber-300/[0.06] p-3 text-xs text-amber-100">{retrievalError}</p>}
              </div>
              <div className="min-h-48 rounded-xl border border-white/[0.07] bg-black/15 p-4">
                {!retrievalResult && <div className="flex h-full min-h-40 items-center justify-center text-center text-xs text-white/30">Your test output will appear here</div>}
                {retrievalResult?.kind === "embeddings" && <div><div className="text-xs font-medium text-white">Embedding batch complete</div><p className="mt-1 text-[10px] text-white/40">{retrievalResult.model} · {retrievalResult.vectors.length} vector(s) · {retrievalResult.vectors[0]?.length ?? 0} dimensions</p><div className="mt-3 space-y-2">{retrievalResult.vectors.map((vector, index) => <div key={index} className="rounded-lg border border-white/[0.07] bg-white/[0.025] p-3"><div className="text-[10px] text-white/50">Input {index + 1}</div><p className="mt-1 break-all font-mono text-[10px] leading-5 text-sky-100/75">[{vector.slice(0, 8).map(value => value.toFixed(4)).join(", ")}{vector.length > 8 ? ", …" : ""}]</p></div>)}</div></div>}
                {retrievalResult?.kind === "rerank" && <div><div className="text-xs font-medium text-white">Passages ranked by relevance</div><p className="mt-1 text-[10px] text-white/40">{retrievalResult.model} · {retrievalResult.rankings.length} passages</p><div className="mt-3 space-y-2">{retrievalResult.rankings.map((item, index) => <div key={item.index} className="rounded-lg border border-white/[0.07] bg-white/[0.025] p-3"><div className="flex items-center justify-between gap-3"><span className="text-[10px] font-medium text-sky-100">Rank {index + 1} · Passage {item.index + 1}</span><span className="font-mono text-[10px] text-white/50">{(item.relevanceScore ?? item.logit ?? 0).toFixed(4)}</span></div><p className="mt-2 text-xs leading-5 text-white/65">{retrievalResult.passages[item.index]}</p></div>)}</div></div>}
              </div>
            </div>
          </section>
  <div className="flex flex-col gap-3 md:flex-row">
            <Input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search models, publishers or capabilities…" className="md:max-w-sm" />
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setCategory("all")} className={category === "all" ? "rounded-lg bg-white/10 px-3 py-2 text-xs text-white" : "rounded-lg border border-white/10 px-3 py-2 text-xs text-white/50"}>All</button>
              {(Object.keys(categoryLabels) as NvidiaModelCategory[]).map(key => <button type="button" key={key} onClick={() => setCategory(key)} className={category === key ? "rounded-lg bg-white/10 px-3 py-2 text-xs text-white" : "rounded-lg border border-white/10 px-3 py-2 text-xs text-white/50"}>{categoryLabels[key]}</button>)}
            </div>
          </div>
          <div className="flex items-center justify-between text-xs text-white/40"><span>{visibleNvidiaModels.length} models shown</span><a href={NVIDIA_CATALOGUE_SOURCE_URL} target="_blank" rel="noreferrer" className="text-sky-200/80 hover:text-sky-100">Open live NVIDIA catalogue ↗</a></div>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {visibleNvidiaModels.map(model => (
              <article key={model.id} className="flex min-h-52 flex-col rounded-xl border border-white/10 bg-white/[0.025] p-4">
                <div className="flex items-start justify-between gap-2"><span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-white/40">{categoryLabels[model.category]}</span><span className="rounded-full border border-emerald-300/15 bg-emerald-300/[0.06] px-2 py-1 text-[9px] text-emerald-200">{model.access}</span></div>
                <div className="mt-2"><span className={model.integrationStatus === "chat_api_verified" || model.integrationStatus === "specialist_api_integrated" || model.integrationStatus === "specialist_api_verified" ? "rounded-full border border-emerald-300/20 bg-emerald-300/[0.06] px-2 py-1 text-[9px] text-emerald-200" : model.integrationStatus === "specialist_api_pending" ? "rounded-full border border-sky-300/15 bg-sky-300/[0.05] px-2 py-1 text-[9px] text-sky-200/80" : "rounded-full border border-white/10 bg-white/[0.03] px-2 py-1 text-[9px] text-white/45"}>{integrationStatusLabels[model.integrationStatus]}</span></div>
                <h4 className="mt-3 text-sm font-semibold text-white">{model.name}</h4>
                <p className="mt-1 text-[11px] text-white/35">{model.publisher}</p>
                {model.apiModelId && <p className="mt-1 break-all font-mono text-[10px] text-white/35">{model.apiModelId}</p>}
                {model.apiReferenceUrl && <a href={model.apiReferenceUrl} target="_blank" rel="noreferrer" className="mt-1 inline-block text-[10px] text-sky-200/70 hover:text-sky-100">API reference ↗</a> }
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
