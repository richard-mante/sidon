import { useEffect, useRef, useState, type FormEvent } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { KnowledgeSearchResult, WorkspaceKnowledgeSourceRecord } from "@sidon/contracts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { KnowledgeGraphPanel } from "./knowledge-graph-panel.js";

type Props = { workspaceId: string; workspaceName: string };

function renderSnippet(snippet: string) {
  return snippet.split(/(‹[^›]+›)/g).map((part, index) => part.startsWith("‹") && part.endsWith("›")
    ? <mark key={index} className="rounded bg-emerald-200/15 px-0.5 text-emerald-100">{part.slice(1, -1)}</mark>
    : <span key={index}>{part}</span>);
}

export function PersonalKnowledgePage({ workspaceId, workspaceName }: Props) {
  const [sources, setSources] = useState<WorkspaceKnowledgeSourceRecord[]>([]);
  const [results, setResults] = useState<KnowledgeSearchResult[]>([]);
  const [query, setQuery] = useState("");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [mediaType, setMediaType] = useState<"text/markdown" | "text/plain">("text/markdown");
  const [addOpen, setAddOpen] = useState(false);
  const [searched, setSearched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [vaultSyncing, setVaultSyncing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const activeWorkspaceId = useRef(workspaceId);
  const idempotencyKey = useRef<{ key: string; fingerprint: string; acquiredAt: string } | null>(null);
  activeWorkspaceId.current = workspaceId;

  async function refreshSources() {
    setLoading(true);
    setError("");
    try {
      const response = await invoke<{ sources: WorkspaceKnowledgeSourceRecord[] }>("list_workspace_knowledge_sources", { workspaceId, limit: 50 });
      if (activeWorkspaceId.current === workspaceId) setSources(response.sources);
    } catch (reason) {
      if (activeWorkspaceId.current === workspaceId) setError(String(reason));
    } finally {
      if (activeWorkspaceId.current === workspaceId) setLoading(false);
    }
  }

  useEffect(() => {
    setSources([]);
    setResults([]);
    setQuery("");
    setSearched(false);
    setError("");
    setLoading(false);
    setSaving(false);
    setVaultSyncing(false);
    idempotencyKey.current = null;
    setAddOpen(false);
    setTitle("");
    setContent("");
    setNotice("");
    void refreshSources();
  }, [workspaceId]);

  async function loadFile(file?: File) {
    if (!file) return;
    const requestedWorkspaceId = workspaceId;
    setError("");
    if (file.size > 32_000) {
      setError("Choose a Markdown or text file no larger than 32 KB.");
      setAddOpen(true);
      return;
    }
    try {
      const value = await file.text();
      if (activeWorkspaceId.current !== requestedWorkspaceId) return;
      if (value.length > 8_000) {
        setError("This initial ingestion path supports up to 8,000 characters per document.");
        setAddOpen(true);
        return;
      }
      setTitle(file.name.replace(/\.(md|markdown|txt)$/i, "").slice(0, 200));
      setContent(value);
      setMediaType(/\.txt$/i.test(file.name) ? "text/plain" : "text/markdown");
      setAddOpen(true);
    } catch {
      setError("The selected file could not be read.");
      setAddOpen(true);
    }
  }

  async function addDocument(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!title.trim() || !content.trim() || saving) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const fingerprint = JSON.stringify([title.trim(), mediaType, content]);
      let pendingIngestion = idempotencyKey.current;
      if (!pendingIngestion || pendingIngestion.fingerprint !== fingerprint) {
        pendingIngestion = { key: crypto.randomUUID(), fingerprint, acquiredAt: new Date().toISOString() };
        idempotencyKey.current = pendingIngestion;
      }
      await invoke("create_workspace_knowledge_document", {
        workspaceId,
        sourceTitle: title.trim(),
        sourceType: "internal_artifact",
        sourceOrigin: "internal",
        sourceLicense: "original",
        sourceUsageConstraints: "Private to this personal workspace; do not share externally.",
        sourceOwner: null,
        sourceOriginalUri: null,
        sourceAcquiredAt: pendingIngestion.acquiredAt,
        documentTitle: title.trim(),
        documentMediaType: mediaType,
        content,
        idempotencyKey: pendingIngestion.key
      });
      if (activeWorkspaceId.current !== workspaceId) return;
      idempotencyKey.current = null;
      setTitle("");
      setContent("");
      setMediaType("text/markdown");
      setAddOpen(false);
      setSearched(false);
      setResults([]);
      setNotice("Source saved, indexed and written to your private local Knowledge Vault.");
      await refreshSources();
    } catch (reason) {
      if (activeWorkspaceId.current === workspaceId) setError(String(reason));
    } finally {
      if (activeWorkspaceId.current === workspaceId) setSaving(false);
    }
  }

  async function syncLocalVault() {
    if (vaultSyncing) return;
    setVaultSyncing(true);
    setError("");
    setNotice("");
    try {
      const response = await invoke<{ exportedCount: number }>("export_personal_knowledge_vault", { workspaceId });
      if (activeWorkspaceId.current !== workspaceId) return;
      setNotice(`Local Knowledge Vault synchronized: ${response.exportedCount} documents exported.`);
    } catch (reason) {
      if (activeWorkspaceId.current === workspaceId) setError(String(reason));
    } finally {
      if (activeWorkspaceId.current === workspaceId) setVaultSyncing(false);
    }
  }

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = query.trim();
    if (!value || loading) return;
    setLoading(true);
    setError("");
    setSearched(true);
    try {
      const response = await invoke<{ results: KnowledgeSearchResult[] }>("search_workspace_knowledge", {
        workspaceId, query: value, limit: 20
      });
      if (activeWorkspaceId.current === workspaceId) setResults(response.results);
    } catch (reason) {
      if (activeWorkspaceId.current === workspaceId) {
        setResults([]);
        setError(String(reason));
      }
    } finally {
      if (activeWorkspaceId.current === workspaceId) setLoading(false);
    }
  }

  return (
    <section className="mx-auto w-full max-w-[1100px] space-y-6">
      <div className="rounded-3xl border border-white/[0.08] bg-[#0e1519] p-5 sm:p-7">
        <div className="mb-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div>
            <span className="text-[10px] uppercase tracking-[0.2em] text-emerald-100/55">Knowledge Universe / Personal</span>
            <h1 className="mt-2 text-xl font-medium text-white">{workspaceName}</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-white/50">Build a private, searchable knowledge base. Notes are indexed in SIDON and kept as portable files in your local Knowledge Vault.</p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <input ref={fileRef} type="file" accept=".md,.markdown,.txt,text/markdown,text/plain" className="hidden" onChange={event => { void loadFile(event.target.files?.[0]); event.target.value = ""; }} />
            <Button type="button" variant="outline" onClick={() => fileRef.current?.click()} disabled={saving} className="h-9 border-white/10 bg-white/[0.03] text-xs text-white/75">Import Markdown / text</Button>
            <Button type="button" variant="outline" onClick={() => void syncLocalVault()} disabled={saving || vaultSyncing} className="h-9 border-white/10 bg-white/[0.03] text-xs text-white/75">{vaultSyncing ? "Syncing vault…" : "Sync local vault"}</Button>
            <Button type="button" onClick={() => { setError(""); setNotice(""); setAddOpen(value => !value); }} disabled={saving} className="h-9 text-xs">{addOpen ? "Close" : "Add note"}</Button>
          </div>
        </div>
        {notice && <p role="status" className="mb-4 rounded-xl border border-emerald-200/15 bg-emerald-200/[0.04] px-3 py-2 text-xs text-emerald-100/80">{notice}</p>}
        {addOpen && <form onSubmit={addDocument} className="mb-5 space-y-3 rounded-2xl border border-white/10 bg-[#101b20] p-4">
          <div className="flex items-center justify-between gap-3"><div><h2 className="text-sm font-medium text-white/85">Add private source</h2><p className="mt-1 text-[11px] text-white/40">Stored only in this personal workspace.</p></div><span className="text-[10px] text-white/30">8,000 characters max</span></div>
          <Input value={title} onChange={event => setTitle(event.target.value)} maxLength={200} placeholder="Source and document title" disabled={saving} className="h-10 border-white/10 bg-[#0b1418] text-sm text-white placeholder:text-white/30" />
          <Textarea value={content} onChange={event => setContent(event.target.value)} maxLength={8000} rows={7} placeholder="Paste or write your Markdown / plain text…" disabled={saving} className="min-h-36 border-white/10 bg-[#0b1418] text-xs leading-6 text-white placeholder:text-white/30" />
          <div className="flex flex-wrap items-center justify-between gap-3"><span className="text-[10px] text-white/30">{content.length.toLocaleString()} / 8,000 characters · {mediaType}</span><Button type="submit" disabled={saving || !title.trim() || !content.trim()} className="h-9 text-xs">{saving ? "Saving…" : "Save to Knowledge"}</Button></div>
        </form>}
        <form onSubmit={search} className="flex flex-col gap-2 sm:flex-row">
          <Input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search concepts, notes, documentation…" maxLength={200} disabled={loading} className="h-11 flex-1 border-white/10 bg-[#101b20] text-sm text-white placeholder:text-white/30" aria-label="Search personal knowledge" />
          <Button type="submit" disabled={loading || !query.trim()} className="h-11 min-w-28">{loading ? "Searching…" : "Search"}</Button>
        </form>
        {error && <p role="alert" className="mt-4 rounded-xl border border-rose-200/15 bg-rose-200/[0.04] px-3 py-2 text-xs text-rose-100/80">{error}</p>}
      </div>
      <div className="space-y-3">
        <div className="flex items-center justify-between"><h2 className="text-sm font-medium text-white/80">{searched ? "Search results" : "Your knowledge"}</h2><span className="text-[10px] text-white/35">{searched ? `${results.length} matches` : `${sources.length} sources`}</span></div>
        {!searched && !loading && sources.length === 0 && <div className="rounded-2xl border border-dashed border-white/10 px-6 py-12 text-center"><p className="text-sm text-white/55">No personal sources yet.</p><p className="mt-2 text-xs text-white/30">Add a note or import a Markdown / text file to begin.</p></div>}
        {!searched && sources.map(source => <article key={source.id} className="rounded-2xl border border-white/[0.08] bg-[#0e1519] p-4 sm:p-5"><div className="flex flex-wrap items-center justify-between gap-3"><div className="min-w-0"><h3 className="truncate text-sm font-medium text-white/85">{source.title}</h3><p className="mt-1 text-[10px] text-white/35">{source.type.replaceAll("_", " ")} · {source.origin} · {source.license}</p></div><span className="rounded-full border border-white/10 px-2.5 py-1 text-[10px] text-white/45">{source.documentCount} documents</span></div><p className="mt-3 text-[10px] text-white/25">Added {new Date(source.createdAt).toLocaleDateString()} · {source.usageConstraints}</p></article>)}
        {searched && !loading && results.length === 0 && !error && <div className="rounded-2xl border border-dashed border-white/10 px-6 py-12 text-center"><p className="text-sm text-white/55">No matching passages found.</p><p className="mt-2 text-xs text-white/30">Try different words or add more source material.</p></div>}
        {searched && results.map(result => <article key={result.chunkId} className="rounded-2xl border border-white/[0.08] bg-[#0e1519] p-4 sm:p-5"><div className="flex flex-wrap items-center gap-2 text-[10px] text-white/35"><span className="rounded-full border border-emerald-200/15 bg-emerald-100/[0.05] px-2 py-1 text-emerald-100/70">{result.sourceType.replaceAll("_", " ")}</span><span>{result.sourceTitle}</span></div><h3 className="mt-3 text-sm font-medium text-white/90">{result.documentTitle}</h3><p className="mt-2 whitespace-pre-wrap break-words text-xs leading-6 text-white/55">{renderSnippet(result.snippet)}</p><div className="mt-3 text-[10px] text-white/25">Passage {result.chunkOrdinal + 1} · {result.mediaType}</div></article>)}
      </div>
      <KnowledgeGraphPanel scope={null} workspaceId={workspaceId} />
    </section>
  );
}
