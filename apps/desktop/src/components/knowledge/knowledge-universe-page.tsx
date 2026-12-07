import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { KnowledgeSearchResult, KnowledgeSourceRecord, KnowledgeSourceType } from "@sidon/contracts";
import type { OllamaModelSummary, Scope } from "@/app/contracts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

type KnowledgeUniversePageProps = {
  scope: Scope | null;
  ollamaModels: OllamaModelSummary[];
  nvidiaConfigured: boolean;
};

type CloudAction =
  | { kind: "index"; sourceId: string }
  | { kind: "search" }
  | null;

const sourceTypes: KnowledgeSourceType[] = [
  "note", "document", "book", "paper", "documentation", "website",
  "repository", "course", "video", "conversation", "artifact", "other"
];

const nvidiaEmbeddingModels = [
  { id: "nvidia/nemotron-3.5-embed-1b", label: "Nemotron 3.5 Embed 1B", bestFor: "Efficient local-knowledge-scale semantic retrieval" },
  { id: "nvidia/nemotron-3.5-embed-8b", label: "Nemotron 3.5 Embed 8B", bestFor: "Higher-capacity semantic retrieval and nuanced passages" }
];

function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

function sourceStatusClass(status: string) {
  if (status === "approved") return "border-emerald-200/15 bg-emerald-100/[0.05] text-emerald-100/75";
  if (status === "rejected") return "border-rose-200/15 bg-rose-100/[0.05] text-rose-100/70";
  if (status === "archived") return "border-white/10 bg-white/[0.03] text-white/40";
  return "border-amber-200/15 bg-amber-100/[0.05] text-amber-100/75";
}

export function KnowledgeUniversePage({ scope, ollamaModels, nvidiaConfigured }: KnowledgeUniversePageProps) {
  const [sources, setSources] = useState<KnowledgeSourceRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [busySourceId, setBusySourceId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [captureOpen, setCaptureOpen] = useState(false);
  const [sourceType, setSourceType] = useState<KnowledgeSourceType>("note");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [uri, setUri] = useState("");
  const [license, setLicense] = useState("unknown");
  const [query, setQuery] = useState("");
  const [fullTextResults, setFullTextResults] = useState<KnowledgeSearchResult[]>([]);
  const [semanticResults, setSemanticResults] = useState<KnowledgeSearchResult[]>([]);
  const [rerankedResults, setRerankedResults] = useState<KnowledgeSearchResult[]>([]);
  const [useNvidiaRerank, setUseNvidiaRerank] = useState(false);
  const [searching, setSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [providerMode, setProviderMode] = useState<"ollama" | "nvidia-nim">("ollama");
  const [ollamaModelId, setOllamaModelId] = useState("");
  const [nvidiaModelId, setNvidiaModelId] = useState(nvidiaEmbeddingModels[0]!.id);
  const [cloudAction, setCloudAction] = useState<CloudAction>(null);
  const [cloudConsentBusy, setCloudConsentBusy] = useState(false);
  const [reviewTarget, setReviewTarget] = useState<KnowledgeSourceRecord | null>(null);
  const [reviewContent, setReviewContent] = useState("");
  const [reviewReason, setReviewReason] = useState("");
  const [reviewLoading, setReviewLoading] = useState(false);

  const refreshSources = useCallback(async () => {
    if (!scope) {
      setSources([]);
      return;
    }
    const result = await invoke<{ sources: KnowledgeSourceRecord[] }>("list_knowledge_sources", {
      organizationId: scope.organizationId,
      ventureId: scope.ventureId,
      limit: 100
    });
    setSources(result.sources);
  }, [scope?.organizationId, scope?.ventureId]);

  useEffect(() => {
    let active = true;
    setError("");
    setNotice("");
    setFullTextResults([]);
    setSemanticResults([]);
    setRerankedResults([]);
    setHasSearched(false);
    if (!scope) {
      setSources([]);
      setLoading(false);
      return () => { active = false; };
    }
    setLoading(true);
    void invoke<{ sources: KnowledgeSourceRecord[] }>("list_knowledge_sources", {
      organizationId: scope.organizationId,
      ventureId: scope.ventureId,
      limit: 100
    }).then(result => {
      if (active) setSources(result.sources);
    }).catch(reason => {
      if (active) setError(String(reason));
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [scope?.organizationId, scope?.ventureId]);

  const localEmbeddingModels = useMemo(() => ollamaModels.filter(model => /embed|nomic|bge-m3|mxbai|snowflake-arctic|gte-|minilm/i.test(`${model.name} ${model.family ?? ""}`)), [ollamaModels]);

  useEffect(() => {
    if (ollamaModelId || !localEmbeddingModels.length) return;
    setOllamaModelId(localEmbeddingModels[0]!.id);
  }, [ollamaModelId, localEmbeddingModels]);

  async function createSource(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!scope || !title.trim() || !content.trim() || loading) return;
    setLoading(true);
    setError("");
    setNotice("");
    try {
      const result = await invoke<{ source: KnowledgeSourceRecord; replayed: boolean }>("create_knowledge_source", {
        organizationId: scope.organizationId,
        ventureId: scope.ventureId,
        sourceType,
        title: title.trim(),
        content: content.trim(),
        uri: uri.trim() || null,
        license: license.trim() || "unknown",
        idempotencyKey: crypto.randomUUID()
      });
      setTitle("");
      setContent("");
      setUri("");
      setLicense("unknown");
      setCaptureOpen(false);
      await refreshSources();
      setNotice(result.replayed ? "This source already exists in the venture vault." : "Source captured. Review it before making it available to retrieval.");
    } catch (reason) {
      setError(String(reason));
    } finally {
      setLoading(false);
    }
  }

  async function openSourceReview(source: KnowledgeSourceRecord) {
    if (!scope) return;
    setReviewTarget(source);
    setReviewContent("");
    setReviewReason("");
    setReviewLoading(true);
    setError("");
    try {
      const detail = await invoke<{ source: KnowledgeSourceRecord; content: string }>("get_knowledge_source", {
        organizationId: scope.organizationId,
        ventureId: scope.ventureId,
        sourceId: source.id
      });
      setReviewTarget(detail.source);
      setReviewContent(detail.content);
    } catch (reason) {
      setError(String(reason));
      setReviewTarget(null);
    } finally {
      setReviewLoading(false);
    }
  }

  async function reviewSource(decision: "approved" | "rejected" | "archived") {
    if (!scope || !reviewTarget || reviewReason.trim().length < 3) return;
    setBusySourceId(reviewTarget.id);
    setError("");
    setNotice("");
    try {
      await invoke("review_knowledge_source", {
        organizationId: scope.organizationId,
        ventureId: scope.ventureId,
        sourceId: reviewTarget.id,
        decision,
        reason: reviewReason.trim()
      });
      await refreshSources();
      setReviewTarget(null);
      setReviewContent("");
      setReviewReason("");
      setNotice(`Source ${decision.replace("_", " ")}.`);
    } catch (reason) {
      setError(String(reason));
    } finally {
      setBusySourceId("");
    }
  }

  async function indexSource(sourceId: string, cloudConsent: boolean) {
    if (!scope) return;
    setBusySourceId(sourceId);
    setError("");
    setNotice("");
    try {
      const modelId = providerMode === "ollama" ? ollamaModelId : nvidiaModelId;
      if (!modelId) throw new Error("Choose an embedding model first.");
      const result = await invoke<{ indexedCount: number; dimensions: number; providerType: string; modelId: string }>("index_knowledge_source", {
        organizationId: scope.organizationId,
        ventureId: scope.ventureId,
        sourceId,
        providerType: providerMode,
        modelId,
        cloudConsent
      });
      await refreshSources();
      setNotice(`Indexed ${result.indexedCount} chunks with ${result.modelId} (${result.dimensions} dimensions).`);
    } catch (reason) {
      setError(String(reason));
    } finally {
      setBusySourceId("");
    }
  }

  async function runSearch(cloudConsent: boolean, rerankCloudConsent: boolean) {
    if (!scope || !query.trim()) return;
    setSearching(true);
    setError("");
    setNotice("");
    try {
      const semanticEnabled = providerMode === "ollama" ? Boolean(ollamaModelId) : nvidiaConfigured;
      const result = await invoke<{ fullTextResults: KnowledgeSearchResult[]; semanticResults: KnowledgeSearchResult[]; rerankedResults: KnowledgeSearchResult[] }>("search_knowledge", {
        organizationId: scope.organizationId,
        ventureId: scope.ventureId,
        query: query.trim(),
        limit: 12,
        providerType: semanticEnabled ? providerMode : null,
        modelId: semanticEnabled ? (providerMode === "ollama" ? ollamaModelId : nvidiaModelId) : null,
        cloudConsent,
        rerankModelId: useNvidiaRerank && nvidiaConfigured ? "nvidia/nemotron-3.5-rerank-8b" : null,
        rerankCloudConsent
      });
      setFullTextResults(result.fullTextResults);
      setSemanticResults(result.semanticResults);
      setRerankedResults(result.rerankedResults);
      setHasSearched(true);
    } catch (reason) {
      setError(String(reason));
    } finally {
      setSearching(false);
      setCloudConsentBusy(false);
      setCloudAction(null);
    }
  }

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if ((providerMode === "nvidia-nim" && nvidiaConfigured) || (useNvidiaRerank && nvidiaConfigured)) {
      setCloudAction({ kind: "search" });
      return;
    }
    void runSearch(false, false);
  }

  async function confirmCloudAction() {
    if (!cloudAction) return;
    setCloudConsentBusy(true);
    if (cloudAction.kind === "index") await indexSource(cloudAction.sourceId, true);
    else await runSearch(providerMode === "nvidia-nim" && nvidiaConfigured, useNvidiaRerank && nvidiaConfigured);
    setCloudAction(null);
    setCloudConsentBusy(false);
  }

  const approvedCount = sources.filter(source => source.reviewStatus === "approved").length;
  const pendingCount = sources.filter(source => source.reviewStatus === "pending_review").length;
  const semanticCount = sources.filter(source => source.reviewStatus === "approved" && source.embeddingModels.length > 0).length;

  if (!scope) {
    return <section className="rounded-[1.75rem] border border-white/[0.08] bg-[#0e1419] px-6 py-16 text-center"><h2 className="text-lg font-medium text-white">Choose a venture first</h2><p className="mt-2 text-sm text-white/45">Knowledge sources and retrieval indexes are isolated by venture.</p></section>;
  }

  return (
    <div className="mx-auto w-full max-w-[1500px] space-y-5">
      <section className="overflow-hidden rounded-[1.75rem] border border-white/[0.08] bg-[#0e1419]">
        <div className="flex flex-wrap items-start justify-between gap-5 border-b border-white/[0.07] px-6 py-6 sm:px-8">
          <div className="max-w-2xl">
            <span className="text-[10px] uppercase tracking-[0.22em] text-cyan-100/55">Knowledge Universe · {scope.ventureName}</span>
            <h2 className="mt-2 text-2xl font-medium tracking-tight text-white sm:text-3xl">A memory grounded in sources.</h2>
            <p className="mt-3 text-sm leading-7 text-white/45">Capture knowledge, preserve its origin and license, review it, then make it searchable. Nothing enters retrieval before approval.</p>
          </div>
          <Button onClick={() => setCaptureOpen(value => !value)} disabled={loading}>{captureOpen ? "Close capture" : "Capture a source"}</Button>
        </div>

        <div className="grid gap-3 px-6 py-5 sm:grid-cols-3 sm:px-8">
          <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] px-4 py-3"><span className="text-[10px] uppercase tracking-[0.15em] text-white/35">Sources</span><div className="mt-1 text-2xl font-medium text-white">{sources.length}</div></div>
          <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] px-4 py-3"><span className="text-[10px] uppercase tracking-[0.15em] text-white/35">Awaiting review</span><div className="mt-1 text-2xl font-medium text-amber-100/85">{pendingCount}</div></div>
          <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] px-4 py-3"><span className="text-[10px] uppercase tracking-[0.15em] text-white/35">Indexed sources</span><div className="mt-1 text-2xl font-medium text-emerald-100/85">{semanticCount}</div></div>
        </div>
      </section>

      {captureOpen && (
        <section className="rounded-[1.75rem] border border-cyan-100/10 bg-[#0e1419] p-5 sm:p-7">
          <div className="mb-5"><span className="text-[10px] uppercase tracking-[0.18em] text-cyan-100/55">Source registration</span><h3 className="mt-1 text-lg font-medium text-white">Capture knowledge</h3><p className="mt-1 text-xs leading-6 text-white/40">This version accepts up to 1,000,000 characters of text or Markdown. Original source content is stored immutably with its SHA-256 digest.</p></div>
          <form onSubmit={event => void createSource(event)} className="grid gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="grid gap-2 text-xs text-white/55">Title<Input value={title} onChange={event => setTitle(event.target.value)} maxLength={200} required placeholder="Name this source" /></label>
              <label className="grid gap-2 text-xs text-white/55">Source type<select value={sourceType} onChange={event => setSourceType(event.target.value as KnowledgeSourceType)} className="h-10 rounded-md border border-white/10 bg-[#151e24] px-3 text-sm text-white outline-none focus:border-cyan-100/30">{sourceTypes.map(type => <option key={type} value={type}>{type.replace("_", " ")}</option>)}</select></label>
              <label className="grid gap-2 text-xs text-white/55">Original URI (optional)<Input value={uri} onChange={event => setUri(event.target.value)} type="url" maxLength={2048} placeholder="https://…" /></label>
              <label className="grid gap-2 text-xs text-white/55">License / usage terms<Input value={license} onChange={event => setLicense(event.target.value)} maxLength={160} placeholder="CC-BY-4.0, proprietary, unknown…" /></label>
            </div>
            <label className="grid gap-2 text-xs text-white/55">Source content<Textarea value={content} onChange={event => setContent(event.target.value)} maxLength={1_000_000} rows={9} required placeholder="Paste your notes, research, documentation or extracted text here…" className="min-h-52 resize-y bg-[#151e24] text-sm text-white" /></label>
            <div className="flex flex-wrap items-center justify-between gap-3"><span className="text-[10px] text-white/30">{content.length.toLocaleString()} / 1,000,000 characters · saved as pending review</span><Button type="submit" disabled={loading || !title.trim() || !content.trim()}>{loading ? "Capturing…" : "Save source for review"}</Button></div>
          </form>
        </section>
      )}

      <section className="rounded-[1.75rem] border border-white/[0.08] bg-[#0e1419] p-5 sm:p-7">
        <div className="mb-4"><span className="text-[10px] uppercase tracking-[0.18em] text-cyan-100/55">Retrieval</span><h3 className="mt-1 text-lg font-medium text-white">Search the approved knowledge</h3><p className="mt-1 text-xs text-white/40">Full-text search works without an embedding model. Semantic search uses the exact model used to index a source.</p></div>
        <form onSubmit={submitSearch} className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_220px_220px_auto]">
          <Input value={query} onChange={event => { setQuery(event.target.value); setHasSearched(false); setFullTextResults([]); setSemanticResults([]); setRerankedResults([]); }} maxLength={8000} placeholder="Search concepts, evidence, source passages…" />
          <select value={providerMode} onChange={event => { setProviderMode(event.target.value as "ollama" | "nvidia-nim"); setHasSearched(false); setFullTextResults([]); setSemanticResults([]); setRerankedResults([]); }} className="h-10 rounded-md border border-white/10 bg-[#151e24] px-3 text-xs text-white outline-none focus:border-cyan-100/30"><option value="ollama">Local · Ollama</option><option value="nvidia-nim" disabled={!nvidiaConfigured}>Hosted · NVIDIA NIM</option></select>
          {providerMode === "ollama"
            ? <select value={ollamaModelId} onChange={event => { setOllamaModelId(event.target.value); setHasSearched(false); setSemanticResults([]); setRerankedResults([]); }} className="h-10 rounded-md border border-white/10 bg-[#151e24] px-3 text-xs text-white outline-none focus:border-cyan-100/30"><option value="">Full-text only</option>{localEmbeddingModels.map(model => <option key={model.id} value={model.id}>{model.name}</option>)}</select>
            : <select value={nvidiaModelId} onChange={event => { setNvidiaModelId(event.target.value); setHasSearched(false); setSemanticResults([]); setRerankedResults([]); }} className="h-10 rounded-md border border-white/10 bg-[#151e24] px-3 text-xs text-white outline-none focus:border-cyan-100/30">{nvidiaEmbeddingModels.map(model => <option key={model.id} value={model.id}>{model.label}</option>)}</select>}
          <Button type="submit" disabled={searching || !query.trim()}>{searching ? "Searching…" : "Search"}</Button>
        </form>
        <label className="mt-3 flex items-center gap-2 text-[10px] text-white/45"><input type="checkbox" checked={useNvidiaRerank} onChange={event => { setUseNvidiaRerank(event.target.checked); setHasSearched(false); setRerankedResults([]); }} disabled={!nvidiaConfigured} className="accent-cyan-200" />Use NVIDIA Nemotron 3.5 Rerank 8B to reorder candidate passages by relevance</label>
        {providerMode === "nvidia-nim" && <p className="mt-3 text-[10px] text-amber-100/55">Hosted semantic search sends this query to NVIDIA. You will be asked to confirm before the request.</p>}{providerMode === "nvidia-nim" && <p className="mt-1 text-[10px] text-white/35">{nvidiaEmbeddingModels.find(model => model.id === nvidiaModelId)?.bestFor}</p>}{providerMode === "ollama" && !localEmbeddingModels.length && <p className="mt-3 text-[10px] text-white/35">No local embedding model detected. Install an Ollama embedding model such as nomic-embed-text, mxbai-embed-large or bge-m3 to enable private semantic search.</p>}
        {(fullTextResults.length > 0 || semanticResults.length > 0 || rerankedResults.length > 0) && (
          <div className="mt-6 grid gap-5 lg:grid-cols-2">
            <div className="space-y-3"><div className="flex items-center justify-between"><h4 className="text-xs font-medium text-white/75">Full-text matches</h4><span className="text-[10px] text-white/30">{fullTextResults.length}</span></div>{fullTextResults.map(result => <article key={result.chunkId} className="rounded-xl border border-white/[0.07] bg-white/[0.025] p-4"><div className="flex flex-wrap items-center justify-between gap-2"><strong className="text-xs text-white/85">{result.title}</strong><span className="text-[9px] uppercase tracking-[0.14em] text-white/30">Source evidence</span></div><p className="mt-2 whitespace-pre-wrap text-xs leading-6 text-white/55">{result.content}</p><div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-[9px] text-white/30"><span>{result.sourceType}</span><span>{result.license}</span><span>Offsets {result.startOffset}–{result.endOffset}</span></div></article>)}</div>
            <div className="space-y-3"><div className="flex items-center justify-between"><h4 className="text-xs font-medium text-white/75">Semantic matches</h4><span className="text-[10px] text-white/30">{semanticResults.length}</span></div>{semanticResults.map(result => <article key={result.chunkId} className="rounded-xl border border-cyan-100/10 bg-cyan-100/[0.025] p-4"><div className="flex flex-wrap items-center justify-between gap-2"><strong className="text-xs text-white/85">{result.title}</strong><span className="text-[9px] text-cyan-100/55">Similarity {result.score.toFixed(3)}</span></div><p className="mt-2 whitespace-pre-wrap text-xs leading-6 text-white/55">{result.content}</p><div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-[9px] text-white/30"><span>{result.sourceType}</span><span>{result.license}</span><span>Offsets {result.startOffset}–{result.endOffset}</span></div></article>)}</div>
          </div>
        )}
        {rerankedResults.length > 0 && <div className="mt-6 space-y-3"><div className="flex flex-wrap items-center justify-between gap-2"><h4 className="text-xs font-medium text-white/75">Re-ranked evidence · Nemotron 3.5 Rerank 8B</h4><span className="text-[10px] text-white/30">{rerankedResults.length} passages · raw relevance logits</span></div>{rerankedResults.map(result => <article key={result.chunkId} className="rounded-xl border border-amber-100/10 bg-amber-100/[0.025] p-4"><div className="flex flex-wrap items-center justify-between gap-2"><strong className="text-xs text-white/85">{result.title}</strong><span className="text-[9px] text-amber-100/60">Logit {result.score.toFixed(3)}</span></div><p className="mt-2 whitespace-pre-wrap text-xs leading-6 text-white/55">{result.content}</p><div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-[9px] text-white/30"><span>{result.sourceType}</span><span>{result.license}</span><span>Offsets {result.startOffset}–{result.endOffset}</span></div></article>)}</div>}
        {hasSearched && !searching && query.trim() && fullTextResults.length === 0 && semanticResults.length === 0 && rerankedResults.length === 0 && <p className="mt-6 rounded-xl border border-white/[0.06] bg-white/[0.02] p-4 text-xs text-white/35">No approved source passages matched this query. Review sources and index them with a compatible embedding model.</p>}
      </section>

      <section className="rounded-[1.75rem] border border-white/[0.08] bg-[#0e1419] p-5 sm:p-7">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><div><span className="text-[10px] uppercase tracking-[0.18em] text-cyan-100/55">Source vault</span><h3 className="mt-1 text-lg font-medium text-white">Your venture's sources</h3></div><span className="text-[10px] text-white/35">{approvedCount} approved · {sources.length} total</span></div>
        {loading && <p className="py-6 text-xs text-white/35">Loading source vault…</p>}
        {!loading && sources.length === 0 && <div className="rounded-2xl border border-dashed border-white/10 px-5 py-10 text-center"><h4 className="text-sm font-medium text-white/75">Your knowledge starts with a source.</h4><p className="mt-2 text-xs text-white/35">Capture a note, paper, book excerpt or technical reference. It stays out of retrieval until you approve it.</p><Button className="mt-4" onClick={() => setCaptureOpen(true)}>Capture first source</Button></div>}
        <div className="space-y-3">{sources.map(source => (
          <article key={source.id} className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h4 className="text-sm font-medium text-white/85">{source.title}</h4><span className={`rounded-full border px-2 py-1 text-[9px] uppercase tracking-[0.12em] ${sourceStatusClass(source.reviewStatus)}`}>{source.reviewStatus.replace("_", " ")}</span></div><div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-white/35"><span>{source.sourceType}</span><span>{source.license}</span><span>{source.chunkCount} chunks</span><span>{formatDate(source.createdAt)}</span></div>{source.uri && <a className="mt-2 block truncate text-[10px] text-cyan-100/45 hover:text-cyan-100/75" href={source.uri} target="_blank" rel="noreferrer">{source.uri}</a>}</div><div className="flex flex-wrap items-center gap-2">{source.reviewStatus === "pending_review" && <><Button size="sm" onClick={() => void openSourceReview(source)} disabled={busySourceId === source.id}>Inspect & review</Button></>}{source.reviewStatus === "approved" && <><Button size="sm" variant="outline" onClick={() => { if (providerMode === "nvidia-nim") setCloudAction({ kind: "index", sourceId: source.id }); else void indexSource(source.id, false); }} disabled={busySourceId === source.id || (providerMode === "ollama" && !ollamaModelId) || (providerMode === "nvidia-nim" && !nvidiaConfigured)}>Index with {providerMode === "ollama" ? "Ollama" : "NVIDIA"}</Button><Button size="sm" variant="ghost" onClick={() => void openSourceReview(source)} disabled={busySourceId === source.id}>Inspect</Button></>}</div></div>
            {source.embeddingModels.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{source.embeddingModels.map(model => <span key={model} className="rounded-md border border-cyan-100/10 bg-cyan-100/[0.03] px-2 py-1 text-[9px] text-cyan-100/55">{model}</span>)}</div>}
          </article>
        ))}</div>
      </section>

      <section className="rounded-[1.5rem] border border-white/[0.06] bg-white/[0.015] px-5 py-4">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><span className="text-[10px] uppercase tracking-[0.18em] text-white/30">Knowledge graph</span><p className="mt-1 text-xs text-white/45">The graph is not fabricated. Entity and relationship exploration will appear when evidence-backed extraction and review are implemented.</p></div><span className="text-[9px] uppercase tracking-[0.15em] text-white/25">Provenance first</span></div>
      </section>

      {(error || notice) && <div role={error ? "alert" : "status"} className={error ? "rounded-xl border border-rose-200/15 bg-rose-100/[0.04] px-4 py-3 text-xs text-rose-100/75" : "rounded-xl border border-emerald-200/10 bg-emerald-100/[0.03] px-4 py-3 text-xs text-emerald-100/70"}>{error || notice}</div>}


      {reviewTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" role="presentation">
          <section role="dialog" aria-modal="true" aria-labelledby="knowledge-review-title" className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-white/10 bg-[#10181e] p-5 shadow-2xl sm:p-7">
            <span className="text-[10px] uppercase tracking-[0.18em] text-cyan-100/55">Source provenance review</span>
            <h3 id="knowledge-review-title" className="mt-2 text-lg font-medium text-white">{reviewTarget.title}</h3>
            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-white/40"><span>{reviewTarget.sourceType}</span><span>{reviewTarget.license}</span><span>{reviewTarget.sourceHash}</span></div>
            {reviewLoading ? <p className="py-10 text-xs text-white/40">Loading original source…</p> : <pre className="mt-5 max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-xl border border-white/[0.07] bg-black/20 p-4 text-xs leading-6 text-white/65">{reviewContent}</pre>}
            <label className="mt-5 grid gap-2 text-xs text-white/55">Review reason<Textarea value={reviewReason} onChange={event => setReviewReason(event.target.value)} minLength={3} maxLength={1000} rows={3} placeholder="Record why this source should be approved, rejected or archived." className="bg-[#151e24] text-white" /></label>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <Button variant="outline" onClick={() => { setReviewTarget(null); setReviewReason(""); }} disabled={reviewLoading || busySourceId === reviewTarget.id}>Close</Button>
              {reviewTarget.reviewStatus === "pending_review" && <><Button variant="outline" onClick={() => void reviewSource("rejected")} disabled={reviewLoading || busySourceId === reviewTarget.id || reviewReason.trim().length < 3}>Reject source</Button><Button onClick={() => void reviewSource("approved")} disabled={reviewLoading || busySourceId === reviewTarget.id || reviewReason.trim().length < 3}>Approve source</Button></>}
              {reviewTarget.reviewStatus === "approved" && <Button variant="outline" onClick={() => void reviewSource("archived")} disabled={reviewLoading || busySourceId === reviewTarget.id || reviewReason.trim().length < 3}>Archive source</Button>}
            </div>
          </section>
        </div>
      )}

      {cloudAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4" role="presentation">
          <section role="dialog" aria-modal="true" aria-labelledby="knowledge-cloud-consent-title" className="w-full max-w-md rounded-2xl border border-amber-100/15 bg-[#10181e] p-6 shadow-2xl">
            <span className="text-[10px] uppercase tracking-[0.18em] text-amber-100/55">Hosted model consent</span>
            <h3 id="knowledge-cloud-consent-title" className="mt-2 text-lg font-medium text-white">Send this content to NVIDIA?</h3>
            <p className="mt-3 text-sm leading-6 text-white/55">{cloudAction.kind === "search" ? `Your query ${providerMode === "nvidia-nim" && nvidiaConfigured ? "will be sent to NVIDIA for query embeddings" : ""}${useNvidiaRerank ? " and the candidate passages will be sent to NVIDIA for reranking" : ""}.` : "The approved source's text chunks will be sent to NVIDIA to create hosted embeddings."} NVIDIA's free endpoints are subject to account quotas and provider terms. Do not send confidential content unless its data policy permits it.</p>
            <div className="mt-6 flex justify-end gap-2"><Button variant="outline" onClick={() => setCloudAction(null)} disabled={cloudConsentBusy}>Cancel</Button><Button onClick={() => void confirmCloudAction()} disabled={cloudConsentBusy}>{cloudConsentBusy ? "Sending…" : "I consent · Continue"}</Button></div>
          </section>
        </div>
      )}
    </div>
  );
}
