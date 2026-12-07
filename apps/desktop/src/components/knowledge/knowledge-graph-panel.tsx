import { useEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { KnowledgeClaimRecord, KnowledgeEntityRecord, KnowledgeGraphResult } from "@sidon/contracts";
import type { Scope } from "@/app/contracts";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

type Props = { scope: Scope | null };
type Position = { x: number; y: number };

function getLayout(entities: KnowledgeEntityRecord[]) {
  const columns = Math.max(1, Math.ceil(Math.sqrt(entities.length)));
  const rows = Math.max(1, Math.ceil(entities.length / columns));
  const positions = new Map<string, Position>();
  entities.forEach((entity, index) => {
    const column = index % columns;
    const row = Math.floor(index / columns);
    positions.set(entity.id, { x: 150 + column * 260, y: 100 + row * 170 });
  });
  return { columns, rows, positions, width: Math.max(900, columns * 260 + 80), height: Math.max(420, rows * 170 + 80) };
}

export function KnowledgeGraphPanel({ scope }: Props) {
  const [graph, setGraph] = useState<KnowledgeGraphResult | null>(null);
  const [entities, setEntities] = useState<KnowledgeEntityRecord[]>([]);
  const [claims, setClaims] = useState<KnowledgeClaimRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [reviewingId, setReviewingId] = useState("");
  const [error, setError] = useState("");
  const [selectedEntityId, setSelectedEntityId] = useState("");
  const [selectedClaimId, setSelectedClaimId] = useState("");
  const [rationale, setRationale] = useState("");
  const scopeKey = (scope?.organizationId ?? "") + ":" + (scope?.ventureId ?? "");
  const activeScopeKey = useRef(scopeKey);
  activeScopeKey.current = scopeKey;

  useEffect(() => {
    setGraph(null);
    setEntities([]);
    setClaims([]);
    setSelectedEntityId("");
    setSelectedClaimId("");
    setRationale("");
    setReviewingId("");
    setError("");
    if (scope) void refresh(scope, scopeKey);
  }, [scopeKey]);

  async function refresh(targetScope: Scope, requestedScopeKey: string) {
    setLoading(true);
    setError("");
    try {
      const [graphResult, entityResult, claimResult] = await Promise.all([
        invoke<KnowledgeGraphResult>("get_knowledge_graph", {
          organizationId: targetScope.organizationId,
          ventureId: targetScope.ventureId,
          limit: 100
        }),
        invoke<{ entities: KnowledgeEntityRecord[] }>("list_knowledge_entities", {
          organizationId: targetScope.organizationId,
          ventureId: targetScope.ventureId,
          limit: 100
        }),
        invoke<{ claims: KnowledgeClaimRecord[] }>("list_knowledge_claims", {
          organizationId: targetScope.organizationId,
          ventureId: targetScope.ventureId,
          limit: 100
        })
      ]);
      if (activeScopeKey.current === requestedScopeKey) {
        setGraph(graphResult);
        setEntities(entityResult.entities);
        setClaims(claimResult.claims);
      }
    } catch (reason) {
      if (activeScopeKey.current === requestedScopeKey) setError(String(reason));
    } finally {
      if (activeScopeKey.current === requestedScopeKey) setLoading(false);
    }
  }

  async function reviewClaim(claim: KnowledgeClaimRecord, decision: "accepted" | "rejected") {
    if (!scope || !rationale.trim() || reviewingId) return;
    const requestedScopeKey = scopeKey;
    const targetScope = scope;
    setReviewingId(claim.id);
    setError("");
    try {
      await invoke("review_knowledge_claim", {
        organizationId: targetScope.organizationId,
        ventureId: targetScope.ventureId,
        claimId: claim.id,
        decision,
        rationale: rationale.trim()
      });
      if (activeScopeKey.current === requestedScopeKey) {
        setSelectedClaimId(claim.id);
        setRationale("");
        await refresh(targetScope, requestedScopeKey);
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

  if (!scope) {
    return <div className="rounded-2xl border border-white/10 p-8 text-center text-sm text-white/45">Choose a venture to explore its knowledge graph.</div>;
  }

  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[10px] uppercase tracking-[0.2em] text-emerald-100/55">Knowledge Universe / Graph</p>
          <h2 className="mt-2 text-base font-medium text-white/90">Evidence-backed relationships</h2>
          <p className="mt-1 text-xs text-white/40">Only the latest human-accepted claims appear as edges.</p>
        </div>
        <div className="flex gap-3 text-[10px] text-white/40">
          <span>{entities.length} entities</span>
          <span>{acceptedCount} accepted links</span>
          <span>{pendingClaims.length} to review</span>
        </div>
      </header>

      {error && <p role="alert" className="rounded-xl border border-rose-200/15 bg-rose-200/[0.04] px-3 py-2 text-xs text-rose-100/80">{error}</p>}
      {loading && <p className="rounded-xl border border-white/10 px-4 py-3 text-xs text-white/40">Loading the venture graph…</p>}

      {!loading && !error && entities.length === 0 && <div className="rounded-2xl border border-dashed border-white/10 px-6 py-12 text-center">
        <p className="text-sm text-white/55">No entities have been added yet.</p>
        <p className="mt-2 text-xs text-white/30">The graph will grow from source-backed claims after entities are created and relationships are reviewed.</p>
      </div>}

      {!loading && !error && entities.length > 0 && <div className="overflow-auto rounded-2xl border border-white/[0.08] bg-[#0b1317] p-3">
        <svg
          width={layout.width}
          height={layout.height}
          viewBox={"0 0 " + layout.width + " " + layout.height}
          role="group"
          aria-label="Venture knowledge graph. Use the entity and relationship lists below for keyboard navigation."
        >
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
            return (
              <g
                key={edge.id}
                role="button"
                tabIndex={0}
                aria-label={sourceName + " " + edge.predicate + " " + targetName}
                onClick={() => setSelectedClaimId(edge.id)}
                onKeyDown={event => { if (event.key === "Enter" || event.key === " ") setSelectedClaimId(edge.id); }}
                className="cursor-pointer"
              >
                <line x1={source.x} y1={source.y} x2={target.x} y2={target.y} stroke="#456b6c" strokeWidth="2" markerEnd="url(#knowledge-graph-arrow)" />
                <text x={(source.x + target.x) / 2} y={(source.y + target.y) / 2 - 8} fill="#a8c4bd" fontSize="11" textAnchor="middle">{edge.predicate.slice(0, 28)}</text>
              </g>
            );
          })}
          {entities.map(entity => {
            const position = layout.positions.get(entity.id)!;
            const selected = selectedEntityId === entity.id;
            return (
              <g
                key={entity.id}
                role="button"
                tabIndex={0}
                aria-label={entity.canonicalName + ", " + entity.entityType}
                onClick={() => setSelectedEntityId(entity.id)}
                onKeyDown={event => { if (event.key === "Enter" || event.key === " ") setSelectedEntityId(entity.id); }}
                className="cursor-pointer"
              >
                <rect x={position.x - 92} y={position.y - 36} width="184" height="72" rx="15" fill={selected ? "#18312f" : "#111f23"} stroke={selected ? "#79b5a4" : "#345055"} strokeWidth={selected ? "2" : "1"} />
                <text x={position.x} y={position.y - 2} fill="#eef7f3" fontSize="13" textAnchor="middle">{entity.canonicalName.slice(0, 24)}</text>
                <text x={position.x} y={position.y + 18} fill="#82a39b" fontSize="10" textAnchor="middle">{entity.entityType}</text>
              </g>
            );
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
          {claims.length === 0 && <p className="py-5 text-xs text-white/35">No source-backed claims have been recorded for this venture yet.</p>}
          {claims.map(claim => {
            const subject = entityById.get(claim.subjectEntityId)?.canonicalName ?? "Unknown entity";
            const object = claim.objectEntityId
              ? entityById.get(claim.objectEntityId)?.canonicalName ?? "Unknown entity"
              : claim.objectText ?? "";
            return (
              <button
                type="button"
                key={claim.id}
                onClick={() => setSelectedClaimId(claim.id)}
                className={"w-full rounded-xl border p-3 text-left " + (selectedClaimId === claim.id ? "border-emerald-200/25 bg-emerald-100/[0.05]" : "border-white/[0.07] bg-white/[0.02]")}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] text-white/40">{claim.status}</span>
                  <span className="text-[10px] text-white/30">{claim.evidenceCount} evidence items</span>
                </div>
                <p className="mt-2 text-xs text-white/80">{subject} <span className="text-emerald-100/60">{claim.predicate}</span> {object}</p>
              </button>
            );
          })}
        </section>

        <section className="space-y-3 rounded-2xl border border-white/[0.08] bg-[#0e1519] p-4">
          <h3 className="text-sm font-medium text-white/85">Claim evidence</h3>
          {!selectedClaim && <p className="py-5 text-xs text-white/35">Select a relationship or claim to inspect its source evidence and review history.</p>}
          {selectedClaim && <>
            <p className="text-xs text-white/75">{entityById.get(selectedClaim.subjectEntityId)?.canonicalName ?? "Unknown entity"} {selectedClaim.predicate} {selectedClaim.objectEntityId ? entityById.get(selectedClaim.objectEntityId)?.canonicalName ?? "Unknown entity" : selectedClaim.objectText}</p>
            {selectedClaim.evidence.map(item => (
              <blockquote key={item.id} className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
                <p className="text-xs leading-6 text-white/75">“{item.excerpt}”</p>
                <p className="mt-2 text-[10px] text-white/35">{item.sourceTitle} / {item.documentTitle} · {item.sourceLicense}</p>
                <p className="mt-1 text-[10px] text-white/25">{item.sourceUsageConstraints} · offsets {item.startOffset}–{item.endOffset}</p>
              </blockquote>
            ))}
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

      <div className="sr-only" aria-live="polite">{loading ? "Loading graph" : entities.length + " entities and " + acceptedCount + " accepted relationships"}</div>
    </section>
  );
}
