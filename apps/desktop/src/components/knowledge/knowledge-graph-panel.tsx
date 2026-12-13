import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { invoke } from "@tauri-apps/api/core";
import type {
  KnowledgeClaimRecord,
  KnowledgeChunkRecord,
  KnowledgeDocumentRecord,
  KnowledgeDocumentSummaryRecord,
  KnowledgeEntityRecord,
  KnowledgeGraphResult,
  KnowledgeSourceRecord,
  WorkspaceKnowledgeClaimRecord,
  WorkspaceKnowledgeEntityRecord,
  WorkspaceKnowledgeDocumentRecord,
  WorkspaceKnowledgeSourceRecord
} from "@sidon/contracts";
import type { Scope } from "@/app/contracts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

type Props = { scope: Scope | null; workspaceId?: string };
type Position = { x: number; y: number };
type GraphEntity = KnowledgeEntityRecord | WorkspaceKnowledgeEntityRecord;
type GraphClaim = KnowledgeClaimRecord | WorkspaceKnowledgeClaimRecord;
type GraphDocumentSummary = Pick<KnowledgeDocumentSummaryRecord, "id" | "title" | "mediaType">;
type DocumentDetail = {
  source: KnowledgeSourceRecord | WorkspaceKnowledgeSourceRecord;
  document: KnowledgeDocumentRecord | WorkspaceKnowledgeDocumentRecord;
  chunks: KnowledgeChunkRecord[];
};

function getLayout(entities: GraphEntity[]) {
  const columns = Math.max(1, Math.ceil(Math.sqrt(entities.length)));
  const rows = Math.max(1, Math.ceil(entities.length / columns));
  const positions = new Map<string, Position>();
  entities.forEach((entity, index) => {
    const column = index % columns;
    const row = Math.floor(index / columns);
    positions.set(entity.id, { x: 150 + column * 260, y: 100 + row * 170 });
  });
  return { positions, width: Math.max(900, columns * 260 + 80), height: Math.max(420, rows * 170 + 80) };
}

const selectClassName = "h-10 w-full rounded-lg border border-white/10 bg-[#101b20] px-3 text-xs text-white";

export function KnowledgeGraphPanel({ scope, workspaceId }: Props) {
  const [graph, setGraph] = useState<KnowledgeGraphResult | null>(null);
  const [entities, setEntities] = useState<GraphEntity[]>([]);
  const [claims, setClaims] = useState<GraphClaim[]>([]);
  const [documents, setDocuments] = useState<GraphDocumentSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [documentLoading, setDocumentLoading] = useState(false);
  const [reviewingId, setReviewingId] = useState("");
  const [creatingEntity, setCreatingEntity] = useState(false);
  const [creatingClaim, setCreatingClaim] = useState(false);
  const [error, setError] = useState("");
  const [selectedEntityId, setSelectedEntityId] = useState("");
  const [selectedClaimId, setSelectedClaimId] = useState("");
  const [rationale, setRationale] = useState("");

  const [entityFormOpen, setEntityFormOpen] = useState(false);
  const [entityType, setEntityType] = useState<KnowledgeEntityRecord["entityType"]>("concept");
  const [entityName, setEntityName] = useState("");
  const [entityDescription, setEntityDescription] = useState("");

  const [claimFormOpen, setClaimFormOpen] = useState(false);
  const [subjectEntityId, setSubjectEntityId] = useState("");
  const [predicate, setPredicate] = useState("");
  const [objectType, setObjectType] = useState<"entity" | "text">("entity");
  const [objectEntityId, setObjectEntityId] = useState("");
  const [objectText, setObjectText] = useState("");
  const [documentId, setDocumentId] = useState("");
  const [documentDetail, setDocumentDetail] = useState<DocumentDetail | null>(null);
  const [chunkId, setChunkId] = useState("");
  const [evidenceExcerpt, setEvidenceExcerpt] = useState("");
  const [sourcePreview, setSourcePreview] = useState<{ documentId: string; chunkId: string; startOffset: number; endOffset: number; excerpt: string } | null>(null);

  const scopeKey = workspaceId ? "personal:" + workspaceId : (scope?.organizationId ?? "") + ":" + (scope?.ventureId ?? "");
  const activeScopeKey = useRef(scopeKey);
  const activeDocumentId = useRef("");
  const isPersonalWorkspace = Boolean(workspaceId);
  activeScopeKey.current = scopeKey;

  useEffect(() => {
    setGraph(null);
    setEntities([]);
    setClaims([]);
    setDocuments([]);
    setSelectedEntityId("");
    setSelectedClaimId("");
    setRationale("");
    setReviewingId("");
    setCreatingEntity(false);
    setCreatingClaim(false);
    setDocumentLoading(false);
    setError("");
    setEntityFormOpen(false);
    setEntityName("");
    setEntityDescription("");
    setClaimFormOpen(false);
    setSubjectEntityId("");
    setPredicate("");
    setObjectEntityId("");
    setObjectText("");
    setDocumentId("");
    setDocumentDetail(null);
    setChunkId("");
    setEvidenceExcerpt("");
    setSourcePreview(null);
    activeDocumentId.current = "";
    if (scope || workspaceId) void refresh(scope, workspaceId, scopeKey);
  }, [scopeKey]);

  async function refresh(targetScope: Scope | null, targetWorkspaceId: string | undefined, requestedScopeKey: string) {
    setLoading(true);
    setError("");
    try {
      if (targetWorkspaceId) {
        const [graphResult, entityResult, claimResult, documentResult] = await Promise.all([
          invoke<KnowledgeGraphResult>("get_workspace_knowledge_graph", { workspaceId: targetWorkspaceId, limit: 100 }),
          invoke<{ entities: WorkspaceKnowledgeEntityRecord[] }>("list_workspace_knowledge_entities", { workspaceId: targetWorkspaceId, limit: 100 }),
          invoke<{ claims: WorkspaceKnowledgeClaimRecord[] }>("list_workspace_knowledge_claims", { workspaceId: targetWorkspaceId, limit: 100 }),
          invoke<{ documents: GraphDocumentSummary[] }>("list_workspace_knowledge_documents", { workspaceId: targetWorkspaceId, limit: 100 })
        ]);
        if (activeScopeKey.current === requestedScopeKey) {
          setGraph(graphResult);
          setEntities(entityResult.entities);
          setClaims(claimResult.claims);
          setDocuments(documentResult.documents);
        }
      } else if (targetScope) {
        const [graphResult, entityResult, claimResult, documentResult] = await Promise.all([
          invoke<KnowledgeGraphResult>("get_knowledge_graph", {
            organizationId: targetScope.organizationId, ventureId: targetScope.ventureId, limit: 100
          }),
          invoke<{ entities: KnowledgeEntityRecord[] }>("list_knowledge_entities", {
            organizationId: targetScope.organizationId, ventureId: targetScope.ventureId, limit: 100
          }),
          invoke<{ claims: KnowledgeClaimRecord[] }>("list_knowledge_claims", {
            organizationId: targetScope.organizationId, ventureId: targetScope.ventureId, limit: 100
          }),
          invoke<{ documents: KnowledgeDocumentSummaryRecord[] }>("list_knowledge_documents", {
            organizationId: targetScope.organizationId, ventureId: targetScope.ventureId, limit: 100
          })
        ]);
        if (activeScopeKey.current === requestedScopeKey) {
          setGraph(graphResult);
          setEntities(entityResult.entities);
          setClaims(claimResult.claims);
          setDocuments(documentResult.documents);
        }
      }
    } catch (reason) {
      if (activeScopeKey.current === requestedScopeKey) setError(String(reason));
    } finally {
      if (activeScopeKey.current === requestedScopeKey) setLoading(false);
    }
  }

  async function loadDocument(nextDocumentId: string, preferredChunkId?: string, preferredExcerpt?: string, preferredStartOffset?: number, preferredEndOffset?: number) {
    setDocumentId(nextDocumentId);
    activeDocumentId.current = nextDocumentId;
    setDocumentDetail(null);
    setChunkId("");
    setEvidenceExcerpt("");
    setSourcePreview(null);
    setDocumentLoading(false);
    if ((!scope && !workspaceId) || !nextDocumentId) return;
    const requestedScopeKey = scopeKey;
    setDocumentLoading(true);
    setError("");
    try {
      const detail = workspaceId
        ? await invoke<DocumentDetail>("get_workspace_knowledge_document", { workspaceId, documentId: nextDocumentId })
        : await invoke<DocumentDetail>("get_knowledge_document", { documentId: nextDocumentId });
      if (activeScopeKey.current === requestedScopeKey && activeDocumentId.current === nextDocumentId) {
        setDocumentDetail(detail);
        const selectedSourceChunk = detail.chunks.find(item => item.id === preferredChunkId) ?? detail.chunks[0];
        if (selectedSourceChunk) {
          setChunkId(selectedSourceChunk.id);
          setEvidenceExcerpt(preferredExcerpt ?? selectedSourceChunk.content.slice(0, 500));
          if (preferredChunkId && preferredExcerpt && preferredStartOffset !== undefined && preferredEndOffset !== undefined) {
            setSourcePreview({ documentId: nextDocumentId, chunkId: selectedSourceChunk.id, startOffset: preferredStartOffset, endOffset: preferredEndOffset, excerpt: preferredExcerpt });
          }
        }
      }
    } catch (reason) {
      if (activeScopeKey.current === requestedScopeKey && activeDocumentId.current === nextDocumentId) setError(String(reason));
    } finally {
      if (activeScopeKey.current === requestedScopeKey && activeDocumentId.current === nextDocumentId) setDocumentLoading(false);
    }
  }

  async function createEntity(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if ((!scope && !workspaceId) || creatingEntity || !entityName.trim()) return;
    const targetScope = scope;
    const targetWorkspaceId = workspaceId;
    const requestedScopeKey = scopeKey;
    setCreatingEntity(true);
    setError("");
    try {
      if (targetWorkspaceId) {
        await invoke("create_workspace_knowledge_entity", {
          workspaceId: targetWorkspaceId, entityType, canonicalName: entityName.trim(), description: entityDescription.trim()
        });
      } else if (targetScope) {
        await invoke("create_knowledge_entity", {
          organizationId: targetScope.organizationId, ventureId: targetScope.ventureId,
          entityType, canonicalName: entityName.trim(), description: entityDescription.trim()
        });
      }
      if (activeScopeKey.current === requestedScopeKey) {
        setEntityName("");
        setEntityDescription("");
        setEntityFormOpen(false);
        await refresh(targetScope, targetWorkspaceId, requestedScopeKey);
      }
    } catch (reason) {
      if (activeScopeKey.current === requestedScopeKey) setError(String(reason));
    } finally {
      if (activeScopeKey.current === requestedScopeKey) setCreatingEntity(false);
    }
  }

  const selectedChunk = documentDetail?.chunks.find(chunk => chunk.id === chunkId);
  const previewExcerptStart = sourcePreview && selectedChunk ? sourcePreview.startOffset - selectedChunk.startOffset : -1;
  const previewExcerptEnd = sourcePreview && selectedChunk ? sourcePreview.endOffset - selectedChunk.startOffset : -1;
  const previewExcerptMatches = Boolean(sourcePreview && selectedChunk && previewExcerptStart >= 0 && previewExcerptEnd <= selectedChunk.content.length && selectedChunk.content.slice(previewExcerptStart, previewExcerptEnd) === sourcePreview.excerpt);

  async function createClaim(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if ((!scope && !workspaceId) || !selectedChunk || !documentDetail || creatingClaim) return;
    const excerptStart = selectedChunk.content.indexOf(evidenceExcerpt);
    if (!evidenceExcerpt.trim() || excerptStart < 0) {
      setError("The evidence excerpt must exactly match text inside the selected source chunk.");
      return;
    }
    if (!subjectEntityId || !predicate.trim()) return;
    if (objectType === "entity" && !objectEntityId) return;
    if (objectType === "text" && !objectText.trim()) return;
    const targetScope = scope;
    const targetWorkspaceId = workspaceId;
    const requestedScopeKey = scopeKey;
    setCreatingClaim(true);
    setError("");
    try {
      const evidence = [{
        documentId: documentDetail.document.id,
        chunkId: selectedChunk.id,
        startOffset: selectedChunk.startOffset + excerptStart,
        endOffset: selectedChunk.startOffset + excerptStart + evidenceExcerpt.length,
        excerpt: evidenceExcerpt
      }];
      const result = targetWorkspaceId
        ? await invoke<{ claim: GraphClaim; replayed: boolean }>("create_workspace_knowledge_claim", {
            workspaceId: targetWorkspaceId, subjectEntityId, predicate: predicate.trim(), objectType,
            objectEntityId: objectType === "entity" ? objectEntityId : null,
            objectText: objectType === "text" ? objectText.trim() : null,
            evidence, idempotencyKey: crypto.randomUUID()
          })
        : await invoke<{ claim: GraphClaim; replayed: boolean }>("create_knowledge_claim", {
            organizationId: targetScope!.organizationId, ventureId: targetScope!.ventureId,
            subjectEntityId, predicate: predicate.trim(), objectType,
            objectEntityId: objectType === "entity" ? objectEntityId : null,
            objectText: objectType === "text" ? objectText.trim() : null,
            evidence, idempotencyKey: crypto.randomUUID()
          });
      if (activeScopeKey.current === requestedScopeKey) {
        setSelectedClaimId(result.claim.id);
        setSourcePreview(null);
        setDocumentDetail(null);
        setClaimFormOpen(false);
        setPredicate("");
        setObjectText("");
        setDocumentId("");
        setDocumentDetail(null);
        setChunkId("");
        setEvidenceExcerpt("");
        activeDocumentId.current = "";
        await refresh(targetScope, targetWorkspaceId, requestedScopeKey);
      }
    } catch (reason) {
      if (activeScopeKey.current === requestedScopeKey) setError(String(reason));
    } finally {
      if (activeScopeKey.current === requestedScopeKey) setCreatingClaim(false);
    }
  }

  async function reviewClaim(claim: GraphClaim, decision: "accepted" | "rejected") {
    if ((!scope && !workspaceId) || !rationale.trim() || reviewingId) return;
    const requestedScopeKey = scopeKey;
    const targetScope = scope;
    const targetWorkspaceId = workspaceId;
    setReviewingId(claim.id);
    setError("");
    try {
      if (targetWorkspaceId) {
        await invoke("review_workspace_knowledge_claim", {
          workspaceId: targetWorkspaceId, claimId: claim.id, decision, rationale: rationale.trim()
        });
      } else if (targetScope) {
        await invoke("review_knowledge_claim", {
          organizationId: targetScope.organizationId, ventureId: targetScope.ventureId,
          claimId: claim.id, decision, rationale: rationale.trim()
        });
      }
      if (activeScopeKey.current === requestedScopeKey) {
        setSelectedClaimId(claim.id);
        setRationale("");
        await refresh(targetScope, targetWorkspaceId, requestedScopeKey);
      }
    } catch (reason) {
      if (activeScopeKey.current === requestedScopeKey) setError(String(reason));
    } finally {
      if (activeScopeKey.current === requestedScopeKey) setReviewingId("");
    }
  }

  const layout = useMemo(() => getLayout(entities), [entities]);
  const entityById = useMemo(() => new Map(entities.map(entity => [entity.id, entity])), [entities]);
  const selectedEntity = entities.find(entity => entity.id === selectedEntityId);
  const selectedClaim = claims.find(claim => claim.id === selectedClaimId);
  const pendingClaims = claims.filter(claim => claim.status === "proposed");
  const acceptedCount = graph?.edges.length ?? 0;

  if (!scope && !workspaceId) {
    return <div className="rounded-2xl border border-white/10 p-8 text-center text-sm text-white/45">Choose a workspace to explore its knowledge graph.</div>;
  }

  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[10px] uppercase tracking-[0.2em] text-emerald-100/55">Knowledge Universe / {isPersonalWorkspace ? "Personal graph" : "Venture graph"}</p>
          <h2 className="mt-2 text-base font-medium text-white/90">Evidence-backed relationships</h2>
          <p className="mt-1 text-xs text-white/40">Create entities and cite source passages to build a graph. Only human-accepted claims appear as links.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant="outline" onClick={() => { setEntityFormOpen(value => !value); setClaimFormOpen(false); setError(""); }}>Add entity</Button>
          <Button type="button" size="sm" onClick={() => { setClaimFormOpen(value => !value); setEntityFormOpen(false); setError(""); }} disabled={entities.length === 0 || documents.length === 0}>Add claim</Button>
        </div>
      </header>

      <div className="flex flex-wrap gap-3 text-[10px] text-white/40">
        <span>{entities.length} entities</span>
        <span>{documents.length} source documents</span>
        <span>{acceptedCount} accepted links</span>
        <span>{pendingClaims.length} to review</span>
      </div>

      {error && <p role="alert" className="rounded-xl border border-rose-200/15 bg-rose-200/[0.04] px-3 py-2 text-xs text-rose-100/80">{error}</p>}
      {loading && <p className="rounded-xl border border-white/10 px-4 py-3 text-xs text-white/40">Loading the knowledge graph…</p>}

      {entityFormOpen && <form onSubmit={createEntity} className="space-y-3 rounded-2xl border border-white/10 bg-[#0e1519] p-4">
        <div>
          <h3 className="text-sm font-medium text-white/85">Create entity</h3>
          <p className="mt-1 text-[11px] text-white/35">Entities are canonical records within this workspace.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-[180px_1fr]">
          <label className="space-y-1 text-[10px] text-white/45">Type
            <select value={entityType} onChange={event => setEntityType(event.target.value as KnowledgeEntityRecord["entityType"])} className={selectClassName}>
              <option value="person">Person</option>
              <option value="organization">Organization</option>
              <option value="venture">Venture</option>
              <option value="project">Project</option>
              <option value="concept">Concept</option>
              <option value="technology">Technology</option>
              <option value="agent">Agent</option>
              <option value="skill">Skill</option>
              <option value="document">Document</option>
              <option value="other">Other</option>
            </select>
          </label>
          <label className="space-y-1 text-[10px] text-white/45">Canonical name
            <Input value={entityName} onChange={event => setEntityName(event.target.value)} maxLength={200} placeholder="e.g. SIDON" className="h-10 border-white/10 bg-[#101b20] text-xs text-white placeholder:text-white/25" />
          </label>
        </div>
        <label className="block space-y-1 text-[10px] text-white/45">Description
          <Textarea value={entityDescription} onChange={event => setEntityDescription(event.target.value)} maxLength={1000} rows={2} placeholder="A short, factual description…" className="border-white/10 bg-[#101b20] text-xs text-white placeholder:text-white/25" />
        </label>
        <div className="flex justify-end">
          <Button type="submit" size="sm" disabled={creatingEntity || !entityName.trim()}>{creatingEntity ? "Saving…" : "Save entity"}</Button>
        </div>
      </form>}

      {claimFormOpen && <form onSubmit={createClaim} className="space-y-3 rounded-2xl border border-white/10 bg-[#0e1519] p-4">
        <div>
          <h3 className="text-sm font-medium text-white/85">Create evidence-backed claim</h3>
          <p className="mt-1 text-[11px] text-white/35">Every claim must cite an exact passage from a source in this workspace. New claims start as proposed.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-[10px] text-white/45">Subject entity
            <select value={subjectEntityId} onChange={event => setSubjectEntityId(event.target.value)} className={selectClassName}>
              <option value="">Choose an entity</option>
              {entities.map(entity => <option key={entity.id} value={entity.id}>{entity.canonicalName}</option>)}
            </select>
          </label>
          <label className="space-y-1 text-[10px] text-white/45">Relationship / predicate
            <Input value={predicate} onChange={event => setPredicate(event.target.value)} maxLength={120} placeholder="e.g. builds, depends on, founded by" className="h-10 border-white/10 bg-[#101b20] text-xs text-white placeholder:text-white/25" />
          </label>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-[10px] text-white/45">Object type
            <select value={objectType} onChange={event => setObjectType(event.target.value as "entity" | "text")} className={selectClassName}>
              <option value="entity">Another entity</option>
              <option value="text">Text value</option>
            </select>
          </label>
          {objectType === "entity"
            ? <label className="space-y-1 text-[10px] text-white/45">Object entity
                <select value={objectEntityId} onChange={event => setObjectEntityId(event.target.value)} className={selectClassName}>
                  <option value="">Choose an entity</option>
                  {entities.map(entity => <option key={entity.id} value={entity.id}>{entity.canonicalName}</option>)}
                </select>
              </label>
            : <label className="space-y-1 text-[10px] text-white/45">Object text
                <Input value={objectText} onChange={event => setObjectText(event.target.value)} maxLength={500} placeholder="A value supported by the source…" className="h-10 border-white/10 bg-[#101b20] text-xs text-white placeholder:text-white/25" />
              </label>}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-[10px] text-white/45">Source document
            <select value={documentId} onChange={event => void loadDocument(event.target.value)} className={selectClassName}>
              <option value="">Choose a source document</option>
              {documents.map(document => <option key={document.id} value={document.id}>{document.title}</option>)}
            </select>
          </label>
          <label className="space-y-1 text-[10px] text-white/45">Source chunk
            <select value={chunkId} onChange={event => {
              setChunkId(event.target.value);
              const chunk = documentDetail?.chunks.find(item => item.id === event.target.value);
              setEvidenceExcerpt(chunk?.content.slice(0, 500) ?? "");
            }} disabled={!documentDetail || documentLoading} className={selectClassName}>
              <option value="">Choose a passage</option>
              {documentDetail?.chunks.map(chunk => <option key={chunk.id} value={chunk.id}>Passage {chunk.ordinal + 1}</option>)}
            </select>
          </label>
        </div>
        {documentLoading && <p className="text-[10px] text-white/35">Loading source passages…</p>}
        {selectedChunk && <>
          <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
            <p className="mb-2 text-[10px] uppercase tracking-[0.12em] text-white/35">Selected source passage</p>
            <p className="whitespace-pre-wrap break-words text-[11px] leading-5 text-white/55">{selectedChunk.content}</p>
          </div>
          <label className="block space-y-1 text-[10px] text-white/45">Exact evidence excerpt
            <Textarea value={evidenceExcerpt} onChange={event => setEvidenceExcerpt(event.target.value)} maxLength={500} rows={3} placeholder="Keep an exact excerpt from the source passage…" className="border-white/10 bg-[#101b20] text-xs text-white placeholder:text-white/25" />
          </label>
          <p className="text-[10px] text-white/30">{evidenceExcerpt.length} / 500 characters · {selectedChunk.content.includes(evidenceExcerpt) && evidenceExcerpt.trim() ? "Matches the source passage" : "Must match the source passage exactly"}</p>
        </>}
        <div className="flex justify-end">
          <Button type="submit" size="sm" disabled={creatingClaim || documentLoading || !subjectEntityId || !predicate.trim() || (objectType === "entity" ? !objectEntityId : !objectText.trim()) || !selectedChunk || !evidenceExcerpt.trim() || !selectedChunk.content.includes(evidenceExcerpt)}>
            {creatingClaim ? "Saving claim…" : "Create proposed claim"}
          </Button>
        </div>
      </form>}

      {!loading && !error && entities.length === 0 && <div className="rounded-2xl border border-dashed border-white/10 px-6 py-12 text-center">
        <p className="text-sm text-white/55">No entities have been added yet.</p>
        <p className="mt-2 text-xs text-white/30">Create an entity, then connect it to another entity or a text value using evidence from a source document.</p>
      </div>}

      {!loading && !error && entities.length > 0 && <div className="overflow-auto rounded-2xl border border-white/[0.08] bg-[#0b1317] p-3">
        <svg width={layout.width} height={layout.height} viewBox={"0 0 " + layout.width + " " + layout.height} role="group" aria-label="Knowledge graph. Use the entity and relationship lists below for keyboard navigation.">
          <defs>
            <marker id="knowledge-graph-arrow" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
              <path d="M0,0 L0,6 L6,3 z" fill="#5d8b88" />
            </marker>
          </defs>
          {graph?.edges.map(edge => {
            const source = layout.positions.get(edge.sourceEntityId);
            const target = layout.positions.get(edge.targetEntityId);
            if (!source || !target) return null;
            const sourceName = entityById.get(edge.sourceEntityId)?.canonicalName ?? "Entity";
            const targetName = entityById.get(edge.targetEntityId)?.canonicalName ?? "entity";
            return <g key={edge.id} role="button" tabIndex={0} aria-label={sourceName + " " + edge.predicate + " " + targetName} onClick={() => { setSelectedClaimId(edge.id); setRationale(""); setSourcePreview(null); setDocumentDetail(null); }} onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { setSelectedClaimId(edge.id); setRationale(""); setSourcePreview(null); setDocumentDetail(null); } }} className="cursor-pointer">
              <line x1={source.x} y1={source.y} x2={target.x} y2={target.y} stroke="#456b6c" strokeWidth="2" markerEnd="url(#knowledge-graph-arrow)" />
              <text x={(source.x + target.x) / 2} y={(source.y + target.y) / 2 - 8} fill="#a8c4bd" fontSize="11" textAnchor="middle">{edge.predicate.slice(0, 28)}</text>
            </g>;
          })}
          {entities.map(entity => {
            const position = layout.positions.get(entity.id)!;
            const selected = selectedEntityId === entity.id;
            return <g key={entity.id} role="button" tabIndex={0} aria-label={entity.canonicalName + ", " + entity.entityType} onClick={() => setSelectedEntityId(entity.id)} onKeyDown={event => { if (event.key === "Enter" || event.key === " ") setSelectedEntityId(entity.id); }} className="cursor-pointer">
              <rect x={position.x - 92} y={position.y - 36} width="184" height="72" rx="15" fill={selected ? "#18312f" : "#111f23"} stroke={selected ? "#79b5a4" : "#345055"} strokeWidth={selected ? "2" : "1"} />
              <text x={position.x} y={position.y - 2} fill="#eef7f3" fontSize="13" textAnchor="middle">{entity.canonicalName.slice(0, 24)}</text>
              <text x={position.x} y={position.y + 18} fill="#82a39b" fontSize="10" textAnchor="middle">{entity.entityType}</text>
            </g>;
          })}
        </svg>
      </div>}

      {selectedEntity && <section className="rounded-2xl border border-emerald-200/15 bg-emerald-100/[0.03] p-4">
        <p className="text-[10px] uppercase tracking-[0.15em] text-emerald-100/50">Selected entity</p>
        <h3 className="mt-2 text-sm font-medium text-white/90">{selectedEntity.canonicalName}</h3>
        <p className="mt-1 text-xs text-white/45">{selectedEntity.description || selectedEntity.entityType}</p>
        <p className="mt-2 text-[10px] text-white/25">Created {new Date(selectedEntity.createdAt).toLocaleDateString()}</p>
      </section>}

      <div className="grid gap-4 xl:grid-cols-2">
        <section className="space-y-3 rounded-2xl border border-white/[0.08] bg-[#0e1519] p-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-medium text-white/85">Claims and review queue</h3>
            <span className="text-[10px] text-white/35">{claims.length} claims</span>
          </div>
          {claims.length === 0 && <p className="py-5 text-xs text-white/35">No source-backed claims have been recorded for this workspace yet.</p>}
          {claims.map(claim => {
            const subject = entityById.get(claim.subjectEntityId)?.canonicalName ?? "Unknown entity";
            const object = claim.objectEntityId
              ? entityById.get(claim.objectEntityId)?.canonicalName ?? "Unknown entity"
              : claim.objectText ?? "";
            return <button type="button" key={claim.id} onClick={() => { setSelectedClaimId(claim.id); setRationale(""); setSourcePreview(null); setDocumentDetail(null); }} className={"w-full rounded-xl border p-3 text-left " + (selectedClaimId === claim.id ? "border-emerald-200/25 bg-emerald-100/[0.05]" : "border-white/[0.07] bg-white/[0.02]")}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] text-white/40">{claim.status}</span>
                <span className="text-[10px] text-white/30">{claim.evidenceCount} evidence items</span>
              </div>
              <p className="mt-2 text-xs text-white/80">{subject} <span className="text-emerald-100/60">{claim.predicate}</span> {object}</p>
            </button>;
          })}
        </section>

        <section className="space-y-3 rounded-2xl border border-white/[0.08] bg-[#0e1519] p-4">
          <h3 className="text-sm font-medium text-white/85">Claim evidence</h3>
          {!selectedClaim && <p className="py-5 text-xs text-white/35">Select a relationship or claim to inspect its source evidence and review history.</p>}
          {selectedClaim && <>
            <p className="text-xs text-white/75">{entityById.get(selectedClaim.subjectEntityId)?.canonicalName ?? "Unknown entity"} {selectedClaim.predicate} {selectedClaim.objectEntityId ? entityById.get(selectedClaim.objectEntityId)?.canonicalName ?? "Unknown entity" : selectedClaim.objectText}</p>
            {selectedClaim.evidence.map(item => <blockquote key={item.id} className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
              <p className="text-xs leading-6 text-white/75">“{item.excerpt}”</p>
              <p className="mt-2 text-[10px] text-white/35">{item.sourceTitle} / {item.documentTitle} · {item.sourceLicense}</p>
              <p className="mt-1 text-[10px] text-white/25">{item.sourceUsageConstraints} · offsets {item.startOffset}–{item.endOffset}</p>
              <button type="button" onClick={() => void loadDocument(item.documentId, item.chunkId, item.excerpt, item.startOffset, item.endOffset)} className="mt-3 text-[10px] font-medium text-emerald-100/75 underline decoration-emerald-100/25 underline-offset-4 hover:text-emerald-50">
                Open source passage
              </button>
            </blockquote>)}
            {selectedClaim.reviews.length > 0 && <div className="space-y-2 border-t border-white/[0.08] pt-3">
              <p className="text-[10px] uppercase tracking-[0.15em] text-white/40">Review history</p>
              {selectedClaim.reviews.map(review => <div key={review.id} className="text-[10px] text-white/45">
                <span className="text-white/65">{review.decision}</span> · {review.rationale} · {new Date(review.createdAt).toLocaleDateString()}
              </div>)}
            </div>}
            {selectedClaim.status === "proposed" && <div className="space-y-2 border-t border-white/[0.08] pt-3">
              <label className="text-[10px] text-white/45" htmlFor="knowledge-review-rationale">Review rationale</label>
              <Textarea id="knowledge-review-rationale" value={rationale} onChange={event => setRationale(event.target.value)} rows={3} maxLength={1000} placeholder="Explain why the cited evidence supports or does not support this claim…" className="border-white/10 bg-[#101b20] text-xs text-white placeholder:text-white/25" />
              <div className="flex flex-wrap gap-2">
                <Button type="button" size="sm" disabled={!rationale.trim() || Boolean(reviewingId)} onClick={() => void reviewClaim(selectedClaim, "accepted")}>Accept relationship</Button>
                <Button type="button" size="sm" variant="outline" disabled={!rationale.trim() || Boolean(reviewingId)} onClick={() => void reviewClaim(selectedClaim, "rejected")}>Reject claim</Button>
              </div>
            </div>}
          </>}
        </section>
      </div>

      {sourcePreview && selectedChunk && documentDetail && <section className="space-y-3 rounded-2xl border border-emerald-200/15 bg-emerald-100/[0.03] p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[10px] uppercase tracking-[0.15em] text-emerald-100/50">Source inspection</p>
            <h3 className="mt-2 text-sm font-medium text-white/90">{documentDetail.document.title}</h3>
            <p className="mt-1 text-[10px] text-white/40">{documentDetail.source.title} · Passage {selectedChunk.ordinal + 1}</p>
          </div>
          <Button type="button" size="sm" variant="outline" onClick={() => { setSourcePreview(null); setDocumentDetail(null); setDocumentId(""); setChunkId(""); setEvidenceExcerpt(""); }} className="h-8 border-white/10 bg-white/[0.03] text-[10px] text-white/65">Close source</Button>
        </div>
        <p className="whitespace-pre-wrap break-words text-xs leading-6 text-white/65">
          {previewExcerptMatches ? <>
            {selectedChunk.content.slice(0, previewExcerptStart)}
            <mark className="rounded bg-emerald-200/20 px-0.5 text-emerald-50">{sourcePreview.excerpt}</mark>
            {selectedChunk.content.slice(previewExcerptEnd)}
          </> : selectedChunk.content}
        </p>
        {previewExcerptMatches && <p className="text-[10px] text-white/35">Exact source offsets {sourcePreview.startOffset}–{sourcePreview.endOffset}</p>}
      </section>}

      <div className="sr-only" aria-live="polite">{loading ? "Loading graph" : entities.length + " entities and " + acceptedCount + " accepted relationships"}</div>
    </section>
  );
}
