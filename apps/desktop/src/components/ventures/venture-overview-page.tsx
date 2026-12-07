import type { FormEvent } from "react";
import type { Agent, Health, Operation, Scope, Task } from "@/app/contracts";
import { AppIcon } from "@/components/ui/app-icon";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

type VentureOverviewPageProps = {
  scope: Scope | null;
  health: Health | null;
  tasks: Task[];
  operations: Operation[];
  agents: Agent[];
  busy: boolean;
  requestText: string;
  onRequestTextChange: (value: string) => void;
  onSubmitRequest: (event: FormEvent<HTMLFormElement>) => void;
  onOpenOperations: () => void;
  onOpenAgents: () => void;
  onOpenWork: () => void;
};

const statusStyles: Record<string, string> = {
  received: "border-sky-300/20 bg-sky-300/10 text-sky-100",
  needs_clarification: "border-amber-300/20 bg-amber-300/10 text-amber-100",
  blocked: "border-rose-300/20 bg-rose-300/10 text-rose-100",
  escalated: "border-orange-300/20 bg-orange-300/10 text-orange-100",
  completed: "border-emerald-300/20 bg-emerald-300/10 text-emerald-100",
  cancelled: "border-white/10 bg-white/[0.04] text-white/45",
  rejected: "border-rose-300/20 bg-rose-300/10 text-rose-100"
};

function statusClass(status: string) {
  return statusStyles[status] ?? "border-violet-300/20 bg-violet-300/10 text-violet-100";
}

export function VentureOverviewPage({
  scope,
  health,
  tasks,
  operations,
  agents,
  busy,
  requestText,
  onRequestTextChange,
  onSubmitRequest,
  onOpenOperations,
  onOpenAgents,
  onOpenWork
}: VentureOverviewPageProps) {
  if (!scope) {
    return (
      <section className="rounded-3xl border border-white/10 bg-white/[0.03] px-6 py-16 text-center">
        <h2 className="text-lg font-medium text-white">No venture selected</h2>
        <p className="mt-2 text-sm text-white/45">Return to your portfolio and choose a venture environment.</p>
      </section>
    );
  }

  const recentOperations = [...operations].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 4);
  const recentTasks = [...tasks].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 4);
  const proposedAgents = agents.filter(agent => agent.currentLifecycle === "proposed").length;

  return (
    <div className="mx-auto w-full max-w-[1440px] space-y-6">
      <section className="relative isolate overflow-hidden rounded-[2rem] border border-white/[0.09] bg-[#10161b] px-7 py-8 sm:px-9">
        <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-40 -z-10 h-[28rem] w-[28rem] rounded-full bg-cyan-300/[0.08] blur-[100px]" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-36 left-[28%] -z-10 h-72 w-72 rounded-full bg-emerald-300/[0.06] blur-[90px]" />
        <div className="flex flex-col gap-7 xl:flex-row xl:items-end xl:justify-between">
          <div className="max-w-2xl space-y-4">
            <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.22em] text-cyan-100/65">
              <span className="h-px w-7 bg-cyan-100/60" />
              Venture environment / {scope.organizationName}
            </div>
            <div>
              <h1 className="text-4xl font-medium tracking-[-0.06em] text-white sm:text-5xl">{scope.ventureName}</h1>
              <p className="mt-2 text-sm text-white/40">{scope.ventureSlug} · {scope.organizationSlug}</p>
            </div>
            <p className="max-w-xl text-sm leading-7 text-white/55">
              Your venture's operating space. Explore its work, inspect its agent capabilities and direct the next outcome.
            </p>
          </div>
          <div className="flex items-center gap-3 self-start rounded-2xl border border-white/[0.09] bg-black/20 px-4 py-3 xl:self-auto">
            <span className={health ? "h-2 w-2 rounded-full bg-emerald-300 shadow-[0_0_14px_rgba(110,231,183,0.65)]" : "h-2 w-2 rounded-full bg-amber-300"} />
            <div>
              <div className="text-xs font-medium text-white/85">{health ? "Runtime connected" : "Runtime unavailable"}</div>
              <div className="mt-0.5 text-[10px] text-white/40">{health ? "Local venture data available" : "Live data cannot be refreshed"}</div>
            </div>
          </div>
        </div>
        <div className="mt-9 grid grid-cols-1 gap-3 border-t border-white/[0.08] pt-6 sm:grid-cols-3">
          <div className="rounded-2xl border border-white/[0.07] bg-black/15 p-4">
            <div className="text-[10px] uppercase tracking-[0.16em] text-white/35">Registered operations</div>
            <div className="mt-2 text-3xl font-medium tracking-tight text-white">{operations.length.toString().padStart(2, "0")}</div>
            <div className="mt-1 text-[10px] text-white/35">Durable venture requests</div>
          </div>
          <div className="rounded-2xl border border-white/[0.07] bg-black/15 p-4">
            <div className="text-[10px] uppercase tracking-[0.16em] text-white/35">Agent profiles</div>
            <div className="mt-2 text-3xl font-medium tracking-tight text-white">{agents.length.toString().padStart(2, "0")}</div>
            <div className="mt-1 text-[10px] text-white/35">{proposedAgents} proposed · execution gated</div>
          </div>
          <div className="rounded-2xl border border-white/[0.07] bg-black/15 p-4">
            <div className="text-[10px] uppercase tracking-[0.16em] text-white/35">Stored tasks</div>
            <div className="mt-2 text-3xl font-medium tracking-tight text-white">{tasks.length.toString().padStart(2, "0")}</div>
            <div className="mt-1 text-[10px] text-white/35">Persisted in local storage</div>
          </div>
        </div>
      </section>

      <section className="grid gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(320px,0.85fr)]">
        <div className="relative overflow-hidden rounded-3xl border border-emerald-200/15 bg-gradient-to-br from-[#14221f] via-[#111a1c] to-[#10151a] p-6 sm:p-7">
          <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full border border-emerald-100/[0.06]" />
          <div aria-hidden="true" className="pointer-events-none absolute -right-2 -top-6 h-36 w-36 rounded-full border border-emerald-100/[0.05]" />
          <div className="relative space-y-5">
            <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.2em] text-emerald-100/65">
              <AppIcon name="spark" /> SIDON CENTRAL / REQUEST INTAKE
            </div>
            <div>
              <h2 className="text-2xl font-medium tracking-tight text-white">What should this venture work on?</h2>
              <p className="mt-2 max-w-xl text-sm leading-6 text-white/50">Describe the outcome you want. SIDON will register it in this venture's governed operation queue.</p>
            </div>
            <form className="space-y-3" onSubmit={onSubmitRequest}>
              <Textarea
                value={requestText}
                onChange={event => onRequestTextChange(event.target.value)}
                placeholder="For example: Research the market for a lightweight inventory tool for small retailers..."
                rows={3}
                maxLength={4000}
                required
                className="min-h-28 resize-y rounded-2xl border-white/10 bg-black/25 p-4 text-sm leading-6 text-white placeholder:text-white/30 focus-visible:ring-emerald-200/50"
              />
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <span className="text-[10px] leading-5 text-white/35">Creates a scoped operation. Department execution and conversational AI will connect in the next stage.</span>
                <Button type="submit" disabled={busy || !health || !requestText.trim()} className="h-10 shrink-0 rounded-xl bg-emerald-200 px-5 font-semibold text-[#10201b] hover:bg-emerald-100">
                  Register request <AppIcon name="arrow" />
                </Button>
              </div>
            </form>
          </div>
        </div>

        <section className="rounded-3xl border border-white/[0.08] bg-[#11171c] p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-[10px] uppercase tracking-[0.18em] text-white/35">Operational activity</div>
              <h2 className="mt-1 text-lg font-medium text-white">Recent operations</h2>
            </div>
            <Button variant="ghost" size="sm" onClick={onOpenOperations} className="rounded-lg text-xs text-white/55 hover:text-white">Explore <AppIcon name="arrow" /></Button>
          </div>
          <div className="mt-4 space-y-1">
            {recentOperations.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/10 px-4 py-8 text-center">
                <div className="text-sm text-white/65">No operations yet</div>
                <p className="mt-1 text-xs leading-5 text-white/35">Your first request will appear here.</p>
              </div>
            ) : recentOperations.map(operation => (
              <article key={operation.id} className="flex items-start justify-between gap-3 border-b border-white/[0.06] py-3 last:border-0">
                <div className="min-w-0">
                  <p className="line-clamp-2 text-xs leading-5 text-white/80">{operation.objective}</p>
                  <p className="mt-1 text-[10px] text-white/35">{operation.category} · {new Date(operation.updatedAt).toLocaleDateString()}</p>
                </div>
                <span className={`shrink-0 rounded-full border px-2 py-1 text-[9px] capitalize ${statusClass(operation.status)}`}>{operation.status.replaceAll("_", " ")}</span>
              </article>
            ))}
          </div>
        </section>
      </section>

      <section className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-3xl border border-white/[0.08] bg-[#11171c] p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-[10px] uppercase tracking-[0.18em] text-white/35">Agent workforce</div>
              <h2 className="mt-1 text-lg font-medium text-white">Agent profiles</h2>
            </div>
            <Button variant="ghost" size="sm" onClick={onOpenAgents} className="rounded-lg text-xs text-white/55 hover:text-white">Explore <AppIcon name="arrow" /></Button>
          </div>
          <div className="mt-4 space-y-1">
            {agents.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/10 px-4 py-8 text-center">
                <div className="text-sm text-white/65">No agent profiles yet</div>
                <p className="mt-1 text-xs leading-5 text-white/35">Add specialist agents as the venture's needs become clear.</p>
              </div>
            ) : agents.slice(0, 4).map(agent => (
              <article key={agent.profile.agentId} className="flex items-center gap-3 border-b border-white/[0.06] py-3 last:border-0">
                <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-violet-200/10 bg-violet-200/[0.07] text-violet-100"><AppIcon name="spark" /></div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-medium text-white/85">{agent.profile.name}</div>
                  <div className="mt-0.5 truncate text-[10px] text-white/35">{agent.profile.role}</div>
                </div>
                <span className={`rounded-full border px-2 py-1 text-[9px] capitalize ${statusClass(agent.currentLifecycle)}`}>{agent.currentLifecycle}</span>
              </article>
            ))}
          </div>
        </div>

        <div className="rounded-3xl border border-white/[0.08] bg-[#11171c] p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-[10px] uppercase tracking-[0.18em] text-white/35">Founder workspace</div>
              <h2 className="mt-1 text-lg font-medium text-white">Recent tasks</h2>
            </div>
            <Button variant="ghost" size="sm" onClick={onOpenWork} className="rounded-lg text-xs text-white/55 hover:text-white">Explore <AppIcon name="arrow" /></Button>
          </div>
          <div className="mt-4 space-y-1">
            {recentTasks.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/10 px-4 py-8 text-center">
                <div className="text-sm text-white/65">No stored tasks</div>
                <p className="mt-1 text-xs leading-5 text-white/35">Tasks created in this venture will appear here.</p>
              </div>
            ) : recentTasks.map(task => (
              <article key={task.id} className="flex items-start gap-3 border-b border-white/[0.06] py-3 last:border-0">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-200/70" />
                <div className="min-w-0 flex-1">
                  <div className="text-xs text-white/80">{task.title}</div>
                  <div className="mt-1 text-[10px] text-white/35">{task.status} · {new Date(task.createdAt).toLocaleDateString()}</div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
