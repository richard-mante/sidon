import { useEffect, useRef, useState, type FormEvent } from "react";
import { KnowledgeGraphPanel } from "@/components/knowledge/knowledge-graph-panel";
import { invoke } from "@tauri-apps/api/core";
import type { KnowledgeSearchResult, KnowledgeSourceRecord } from "@sidon/contracts";
import type { Scope } from "@/app/contracts";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";

type KnowledgePageProps = { scope: Scope | null; canCreate: boolean };

function renderSnippet(snippet: string) {
  return snippet.split(/(‹[^›]+›)/g).map((part, index) => part.startsWith("‹") && part.endsWith("›")
    ? <mark key={index} className="rounded bg-emerald-200/15 px-0.5 text-emerald-100">{part.slice(1, -1)}</mark>
    : <span key={index}>{part}</span>);
}

export function KnowledgePage({ scope, canCreate }: KnowledgePageProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<KnowledgeSearchResult[]>([]);
  const [sources, setSources] = useState<KnowledgeSourceRecord[]>([]);
  const [sourcesLoading, setSourcesLoading] = useState(false);
  const [sourcesError, setSourcesError] = useState("");
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [draftTitle, setDraftTitle] = useState("");
  const [draftContent, setDraftContent] = useState("");
  const [draftMediaType, setDraftMediaType] = useState<"text/markdown" | "text/plain">("text/markdown");
  const [saving, setSaving] = useState(false);
  const [draftError, setDraftError] = useState("");
  const [notice, setNotice] = useState("");
  const [activeView, setActiveView] = useState<"sources" | "graph">("sources");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const scopeKey = `${scope?.organizationId ?? ""}:${scope?.ventureId ?? ""}`;
  const activeScopeKey = useRef(scopeKey);
  activeScopeKey.current = scopeKey;

  useEffect(() => {
    setQuery("");
    setResults([]);
    setSearched(false);
    setError("");
    setLoading(false);
    setSources([]);
    setSourcesError("");
    setSourcesLoading(false);
    setAddOpen(false);
    setDraftTitle("");
    setDraftContent("");
    setDraftMediaType("text/markdown");
    setSaving(false);
    setDraftError("");
    setNotice("");
    if (scope) void refreshSources(scope, scopeKey);
  }, [scopeKey]);

  async function refreshSources(targetScope: Scope, requestedScopeKey: string) {
    setSourcesLoading(true);
    setSourcesError("");
    try {
      const response = await invoke<{ sources: KnowledgeSourceRecord[] }>("list_knowledge_sources", {
        organizationId: targetScope.organizationId,
        ventureId: targetScope.ventureId,
        limit: 50
      });
      if (activeScopeKey.current === requestedScopeKey) setSources(response.sources);
    } catch (reason) {
      if (activeScopeKey.current === requestedScopeKey) setSourcesError(String(reason));
    } finally {
      if (activeScopeKey.current === requestedScopeKey) setSourcesLoading(false);
    }
  }

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = query.trim();
    if (!scope || !value || loading) return;
    const requestedScopeKey = scopeKey;
    setLoading(true);
    setError("");
    setSearched(true);
    try {
      const response = await invoke<{ results: KnowledgeSearchResult[] }>("search_knowledge", {
        organizationId: scope.organizationId,
        ventureId: scope.ventureId,
        query: value,
        limit: 20
      });
      if (activeScopeKey.current === requestedScopeKey) setResults(response.results);
    } catch (reason) {
      if (activeScopeKey.current === requestedScopeKey) {
        setResults([]);
        setError(String(reason));
      }
    } finally {
      if (activeScopeKey.current === requestedScopeKey) setLoading(false);
    }
  }

  async function loadFile(file?: File) {
    if (!file) return;
    const requestedScopeKey = scopeKey;
    setDraftError("");
    setNotice("");
    if (file.size > 32_000) {
      setAddOpen(true);
      setDraftError("Choose a Markdown or text file no larger than 32 KB.");
      return;
    }
    try {
      const content = await file.text();
      if (activeScopeKey.current !== requestedScopeKey) return;
      if (content.length > 8_000) {
        setAddOpen(true);
        setDraftError("This initial ingestion path supports up to 8,000 characters per document.");
        return;
      }
      setDraftTitle(file.name.replace(/\.(md|markdown|txt)$/i, "").slice(0, 200));
      setDraftContent(content);
      setDraftMediaType(/\.txt$/i.test(file.name) ? "text/plain" : "text/markdown");
      setAddOpen(true);
    } catch {
      if (activeScopeKey.current === requestedScopeKey) {
        setAddOpen(true);
        setDraftError("The selected file could not be read.");
      }
    }
  }

  async function addDocument(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!scope || saving || !canCreate || !draftTitle.trim() || !draftContent.trim()) return;
    const requestedScopeKey = scopeKey;
    const targetScope = scope;
    setSaving(true);
    setDraftError("");
    setNotice("");
    try {
      await invoke("create_knowledge_document", {
        organizationId: targetScope.organizationId,
        ventureId: targetScope.ventureId,
        sourceTitle: draftTitle.trim(),
        sourceType: "internal_artifact",
        sourceOrigin: "internal",
        sourceOwner: "Founder",
        sourceLicense: "original",
        sourceUsageConstraints: "Private to this venture; do not share externally.",
        sourceOriginalUri: null,
        sourceAcquiredAt: new Date().toISOString(),
        documentTitle: draftTitle.trim(),
        documentMediaType: draftMediaType,
        content: draftContent,
        idempotencyKey: crypto.randomUUID()
      });
      if (activeScopeKey.current === requestedScopeKey) {
        setDraftTitle("");
        setDraftContent("");
        setDraftMediaType("text/markdown");
        setAddOpen(false);
        setSearched(false);
        setResults([]);
        setNotice("Source added to this venture's private knowledge.");
        void refreshSources(targetScope, requestedScopeKey);
      }
    } catch (reason) {
      if (activeScopeKey.current === requestedScopeKey) setDraftError(String(reason));
    } finally {
      if (activeScopeKey.current === requestedScopeKey) setSaving(false);
    }
  }

  if (!scope) {
    return <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-8 text-center">
      <h2 className="text-base font-medium text-white">Choose a venture first</h2>
      <p className="mt-2 text-sm text-white/45">Knowledge is isolated by venture. Select a venture to search its sources.</p>
    </section>;
  }

  return (
    <section className="mx-auto w-full max-w-[1100px] space-y-6">
      <div className="flex items-center gap-2">
        <Button type="button" size="sm" variant={activeView === "sources" ? "default" : "ghost"} onClick={() => setActiveView("sources")} className="h-8 px-3 text-xs">Sources</Button>
        <Button type="button" size="sm" variant={activeView === "graph" ? "default" : "ghost"} onClick={() => setActiveView("graph")} className="h-8 px-3 text-xs">Knowledge graph</Button>
      </div>
      {activeView === "sources" && <>
      <div className="rounded-3xl border border-white/[0.08] bg-[#0e1519] p-5 sm:p-7">
        <div className="mb-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div>
            <span className="text-[10px] uppercase tracking-[0.2em] text-emerald-100/55">Knowledge Universe / {scope.ventureName}</span>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-white/50">Search the sources and notes you've added to this venture. Results are grounded in stored documents and their original source records.</p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".md,.markdown,.txt,text/markdown,text/plain"
              className="hidden"
              onChange={event => { void loadFile(event.target.files?.[0]); event.target.value = ""; }}
            />
            {canCreate && <Button type="button" variant="outline" onClick={() => fileInputRef.current?.click()} disabled={saving} className="h-9 border-white/10 bg-white/[0.03] text-xs text-white/75">
              Import Markdown / text
            </Button>}
            {canCreate && <Button type="button" onClick={() => { setDraftError(""); setNotice(""); setAddOpen(value => !value); }} disabled={saving} className="h-9 text-xs">
              {addOpen ? "Close" : "Add note"}
            </Button>}
          </div>
        </div>
        {notice && <p role="status" className="mb-4 rounded-xl border border-emerald-200/15 bg-emerald-200/[0.04] px-3 py-2 text-xs text-emerald-100/80">{notice}</p>}
        {canCreate && addOpen && <form onSubmit={addDocument} className="mb-5 space-y-3 rounded-2xl border border-white/10 bg-[#101b20] p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-medium text-white/85">Add private source</h2>
              <p className="mt-1 text-[11px] text-white/40">Saved as an internal artifact scoped to {scope.ventureName}.</p>
            </div>
            <span className="text-[10px] text-white/30">8,000 characters max</span>
          </div>
          <Input value={draftTitle} onChange={event => setDraftTitle(event.target.value)} maxLength={200} placeholder="Source and document title" disabled={saving} className="h-10 border-white/10 bg-[#0b1418] text-sm text-white placeholder:text-white/30" />
          <Textarea value={draftContent} onChange={event => setDraftContent(event.target.value)} maxLength={8000} rows={7} placeholder="Paste or write your Markdown / plain text…" disabled={saving} className="min-h-36 border-white/10 bg-[#0b1418] text-xs leading-6 text-white placeholder:text-white/30" />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-[10px] text-white/30">{draftContent.length.toLocaleString()} / 8,000 characters · {draftMediaType}</span>
            <Button type="submit" disabled={saving || !draftTitle.trim() || !draftContent.trim()} className="h-9 text-xs">{saving ? "Saving…" : "Save to Knowledge"}</Button>
          </div>
          {draftError && <p role="alert" className="rounded-xl border border-rose-200/15 bg-rose-200/[0.04] px-3 py-2 text-xs text-rose-100/80">{draftError}</p>}
        </form>}
        <form onSubmit={search} className="flex flex-col gap-2 sm:flex-row">
          <Input
            type="search"
            value={query}
            onChange={event => setQuery(event.target.value)}
            placeholder="Search concepts, notes, documentation…"
            maxLength={200}
            disabled={loading}
            className="h-11 flex-1 border-white/10 bg-[#101b20] text-sm text-white placeholder:text-white/30"
            aria-label="Search venture knowledge"
          />
          <Button type="submit" disabled={loading || !query.trim()} className="h-11 min-w-28">
            {loading ? "Searching…" : "Search"}
          </Button>
        </form>
        {error && <p role="alert" className="mt-4 rounded-xl border border-rose-200/15 bg-rose-200/[0.04] px-3 py-2 text-xs text-rose-100/80">{error}</p>}
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-medium text-white/80">{searched ? "Search results" : "Your knowledge"}</h2>
          {searched ? <div className="flex items-center gap-3">
            <span className="text-[10px] text-white/35">{results.length} {results.length === 1 ? "match" : "matches"}</span>
            <Button type="button" variant="ghost" size="sm" onClick={() => { setSearched(false); setResults([]); setError(""); setQuery(""); }} className="h-7 px-2 text-[10px] text-white/50">Show sources</Button>
          </div> : <span className="text-[10px] text-white/35">{sources.length} {sources.length === 1 ? "source" : "sources"}</span>}
        </div>
        {!searched && sourcesError && <p role="alert" className="rounded-xl border border-rose-200/15 bg-rose-200/[0.04] px-3 py-2 text-xs text-rose-100/80">{sourcesError}</p>}
        {!searched && sourcesLoading && <p className="rounded-2xl border border-white/10 px-5 py-8 text-center text-xs text-white/35">Loading this venture's sources…</p>}
        {!searched && !sourcesLoading && !sourcesError && sources.length === 0 && <div className="rounded-2xl border border-dashed border-white/10 px-6 py-12 text-center">
          <p className="text-sm text-white/55">No sources added yet.</p>
          <p className="mt-2 text-xs text-white/30">Add a private note or import a Markdown / text file to begin building this venture's knowledge.</p>
        </div>}
        {!searched && sources.map(source => (
          <article key={source.id} className="rounded-2xl border border-white/[0.08] bg-[#0e1519] p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="truncate text-sm font-medium text-white/85">{source.title}</h3>
                <p className="mt-1 text-[10px] text-white/35">{source.type.replaceAll("_", " ")} · {source.origin} · {source.license}</p>
              </div>
              <span className="rounded-full border border-white/10 px-2.5 py-1 text-[10px] text-white/45">{source.documentCount} {source.documentCount === 1 ? "document" : "documents"}</span>
            </div>
            <p className="mt-3 text-[10px] text-white/25">Added {new Date(source.createdAt).toLocaleDateString()} · {source.usageConstraints}</p>
          </article>
        ))}
        {searched && !loading && !error && results.length === 0 && <div className="rounded-2xl border border-dashed border-white/10 px-6 py-12 text-center">
          <p className="text-sm text-white/55">No matching passages found.</p>
          <p className="mt-2 text-xs text-white/30">Try different words or add more source material to this venture.</p>
        </div>}
        {results.map(result => (
          <article key={result.chunkId} className="rounded-2xl border border-white/[0.08] bg-[#0e1519] p-4 sm:p-5">
            <div className="flex flex-wrap items-center gap-2 text-[10px] text-white/35">
              <span className="rounded-full border border-emerald-200/15 bg-emerald-100/[0.05] px-2 py-1 text-emerald-100/70">{result.sourceType.replaceAll("_", " ")}</span>
              <span>{result.sourceTitle}</span>
            </div>
            <h3 className="mt-3 text-sm font-medium text-white/90">{result.documentTitle}</h3>
            <p className="mt-2 whitespace-pre-wrap break-words text-xs leading-6 text-white/55">{renderSnippet(result.snippet)}</p>
            <div className="mt-3 text-[10px] text-white/25">Passage {result.chunkOrdinal + 1} · {result.mediaType}</div>
          </article>
        ))}
      </div>
      </>}
      {activeView === "graph" && <KnowledgeGraphPanel scope={scope} />}
    </section>
  );
}
