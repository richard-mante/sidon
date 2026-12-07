import { useMemo, useState } from "react";
import type { NvidiaConnectionTest, OllamaModelSummary, OllamaStatus } from "@/app/contracts";
import { nvidiaPiiLabels, type NvidiaPiiDetectionResult } from "@sidon/contracts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AppIcon } from "@/components/ui/app-icon";
import { NVIDIA_CATALOGUE_SOURCE_URL, nvidiaFreeEndpoints, type NvidiaModelCategory, type NvidiaIntegrationStatus } from "@sidon/contracts";

type ModelHubPageProps = {
  ollamaStatus: OllamaStatus | null;
  ollamaModels: OllamaModelSummary[];
  loading: boolean;
  error: string;
  nvidiaConfigured: boolean;
  nvidiaBusy: boolean;
  nvidiaError: string;
  nvidiaTestResult: NvidiaConnectionTest | null;
  onDetectNvidiaPii: (text: string, labels: string[], threshold: number) => Promise<NvidiaPiiDetectionResult>;
  onSaveNvidiaApiKey: (apiKey: string) => Promise<boolean>;
  onTestNvidiaConnection: () => Promise<void>;
  onRemoveNvidiaApiKey: () => Promise<void>;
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

export function ModelHubPage({ ollamaStatus, ollamaModels, loading, error, nvidiaConfigured, nvidiaBusy, nvidiaError, nvidiaTestResult, onDetectNvidiaPii, onSaveNvidiaApiKey, onTestNvidiaConnection, onRemoveNvidiaApiKey, onRefresh }: ModelHubPageProps) {
  const [activeProvider, setActiveProvider] = useState<"ollama" | "nvidia">("ollama");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<NvidiaModelCategory | "all">("all");
  const [nvidiaApiKey, setNvidiaApiKey] = useState("");
  const [piiText, setPiiText] = useState("Contact Jane Doe at jane.doe@example.test or +1 202-555-0100. Her demo account ID is ACCT-TEST-1042.");
  const [piiThreshold, setPiiThreshold] = useState(0.3);
  const [piiConsent, setPiiConsent] = useState(false);
  const [piiBusy, setPiiBusy] = useState(false);
  const [piiError, setPiiError] = useState("");
  const [piiResult, setPiiResult] = useState<NvidiaPiiDetectionResult | null>(null);

  async function runPiiDetection() {
    if (!nvidiaConfigured || !piiConsent || !piiText.trim() || piiBusy) return;
    setPiiBusy(true);
    setPiiError("");
    setPiiResult(null);
    try {
      setPiiResult(await onDetectNvidiaPii(piiText, [...nvidiaPiiLabels], piiThreshold));
    } catch (error) {
      setPiiError(String(error));
    } finally {
      setPiiBusy(false);
    }
  }

  async function saveNvidiaKey() {
    if (!nvidiaApiKey.trim() || nvidiaBusy) return;
    const saved = await onSaveNvidiaApiKey(nvidiaApiKey);
    if (saved) setNvidiaApiKey("");
  }

  const verifiedChatCount = nvidiaFreeEndpoints.filter(model => model.integrationStatus === "chat_api_verified").length;
  const multimodalChatCount = nvidiaFreeEndpoints.filter(model => model.integrationStatus === "specialist_api_verified" && model.apiOperation === "multimodal_chat").length;
  const specialistVerifiedCount = nvidiaFreeEndpoints.filter(model => model.integrationStatus === "specialist_api_verified").length;
  const integratedSpecialistCount = nvidiaFreeEndpoints.filter(model => model.integrationStatus === "specialist_api_verified" && ["multimodal_chat", "embeddings", "reranking", "document_parsing", "vision", "safety_classification", "structured_prediction", "pii_detection"].includes(model.apiOperation ?? "")).length;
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
            <p className="mt-2 text-xs leading-5 text-white/50">Catalogue checked 7 December 2026. Free NVIDIA Developer Program endpoints are intended for prototyping, research and development. Access depends on account eligibility, endpoint quotas, availability and model-specific terms; verify current terms before relying on an endpoint for production. Downloadable NIM deployments have separate licensing requirements.</p>
            <p className="mt-2 text-[11px] text-white/40">{verifiedChatCount + multimodalChatCount} conversation models connected · {integratedSpecialistCount} specialist models connected · {specialistPendingCount} API references pending · {catalogueOnlyCount} catalogue-only entries</p>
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
          <section className="rounded-2xl border border-violet-200/15 bg-gradient-to-br from-violet-100/[0.045] to-white/[0.015] p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-violet-100/60">SPECIALIST INFERENCE</span><h3 className="mt-1 text-lg font-semibold text-white">GLiNER2 privacy scanner</h3><p className="mt-1 max-w-2xl text-xs leading-5 text-white/45">Detects 42 kinds of personal information and returns exact text spans with confidence scores. SIDON builds a redacted preview locally from those spans.</p></div>
              <span className="rounded-full border border-amber-200/20 bg-amber-100/[0.05] px-2.5 py-1 text-[10px] text-amber-100/75">Hosted trial · synthetic data only</span>
            </div>
            <div className="mt-4 rounded-xl border border-amber-200/20 bg-amber-100/[0.045] p-3 text-[10px] leading-5 text-amber-50/75"><strong>Privacy warning:</strong> NVIDIA's hosted trial service may record inputs and outputs to operate and improve its service. Never submit real customer, employee, financial, health, credential or other confidential data here. Use synthetic or public sample text only. This detector can miss information or flag ordinary text; it is not a security guarantee.</div>
            <label className="mt-4 block text-[10px] text-white/45">Synthetic text sample
              <textarea value={piiText} onChange={event => setPiiText(event.target.value)} rows={5} maxLength={16384} placeholder="Enter synthetic sample text…" className="mt-1.5 w-full resize-y rounded-lg border border-white/10 bg-black/20 p-3 text-xs leading-5 text-white placeholder:text-white/25 outline-none focus:border-violet-100/30" />
            </label>
            <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <label className="flex items-center gap-2 text-[10px] text-white/55">Confidence threshold <input type="number" min="0.01" max="1" step="0.01" value={piiThreshold} onChange={event => setPiiThreshold(Math.min(1, Math.max(0.01, Number(event.target.value) || 0.3)))} className="h-8 w-20 rounded-md border border-white/10 bg-black/20 px-2 text-xs text-white" /></label>
              <label className="flex items-start gap-2 text-[10px] leading-5 text-white/55"><input type="checkbox" checked={piiConsent} onChange={event => setPiiConsent(event.target.checked)} className="mt-1 accent-violet-200" />I confirm this is synthetic/public text and approve sending it to NVIDIA's hosted PII endpoint.</label>
              <Button className="quiet-button shrink-0" onClick={() => void runPiiDetection()} disabled={!nvidiaConfigured || !piiConsent || !piiText.trim() || piiBusy}>{piiBusy ? "Scanning…" : "Detect PII"}</Button>
            </div>
            {!nvidiaConfigured && <p className="mt-2 text-[10px] text-amber-100/65">Connect NVIDIA NIM above to use GLiNER2 PII.</p>}
            {piiError && <p role="alert" className="mt-3 rounded-lg border border-amber-300/20 bg-amber-300/[0.06] p-3 text-xs text-amber-100">{piiError}</p>}
            {piiResult && <div className="mt-4 grid gap-3 lg:grid-cols-2">
              <div className="rounded-xl border border-white/10 bg-black/20 p-4">
                <div className="text-xs font-medium text-white">Detected entities <span className="ml-1 text-white/40">({piiResult.entities.length})</span></div>
                {piiResult.entities.length === 0 ? <p className="mt-3 text-xs text-white/40">No entities were detected at this threshold.</p> : <div className="mt-3 space-y-2">{piiResult.entities.map((entity, index) => <div key={index} className="flex items-start justify-between gap-3 rounded-lg border border-white/[0.07] bg-white/[0.025] p-2.5"><div className="min-w-0"><div className="text-[9px] uppercase tracking-wide text-violet-100/70">{entity.label.replaceAll("_", " ")}</div><div className="mt-1 break-all text-xs text-white/80">{entity.text}</div><div className="mt-1 text-[9px] text-white/35">Characters {entity.start}–{entity.end}</div></div><span className="shrink-0 font-mono text-[10px] text-white/45">{entity.confidence.toFixed(3)}</span></div>)}</div>}
              </div>
              <div className="rounded-xl border border-white/10 bg-black/20 p-4"><div className="text-xs font-medium text-white">Locally redacted preview</div><p className="mt-3 whitespace-pre-wrap break-words text-xs leading-6 text-emerald-100/75">{piiResult.redactedText}</p><p className="mt-3 text-[10px] leading-5 text-white/35">SIDON applies these returned spans locally. Review every result before relying on it; detection and redaction are not guaranteed to be complete.</p></div>
            </div>}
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
                <div className="mt-2"><span className={model.integrationStatus === "chat_api_verified" || model.integrationStatus === "specialist_api_verified" ? "rounded-full border border-emerald-300/20 bg-emerald-300/[0.06] px-2 py-1 text-[9px] text-emerald-200" : model.integrationStatus === "specialist_api_pending" ? "rounded-full border border-sky-300/15 bg-sky-300/[0.05] px-2 py-1 text-[9px] text-sky-200/80" : "rounded-full border border-white/10 bg-white/[0.03] px-2 py-1 text-[9px] text-white/45"}>{integrationStatusLabels[model.integrationStatus]}</span></div>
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
