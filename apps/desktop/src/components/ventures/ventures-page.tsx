import { useEffect, useMemo, useState, type FormEvent } from "react";
import type { Health, Scope } from "@/app/contracts";
import { scopeKey } from "@/app/contracts";
import { AppIcon } from "@/components/ui/app-icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type VenturesPageProps = {
  scopes: Scope[];
  selectedScope: Scope | null;
  busy: boolean;
  health: Health | null;
  canCreateVenture: boolean;
  formOpen: boolean;
  ventureName: string;
  onFormOpenChange: (open: boolean) => void;
  onVentureNameChange: (value: string) => void;
  onCreateVenture: (event: FormEvent<HTMLFormElement>, organizationId: string, slug: string) => void;
  onScopeSelect: (scope: Scope) => void;
};

const atmosphere = [
  "from-emerald-300/20 via-cyan-300/5 to-transparent",
  "from-violet-300/20 via-fuchsia-300/5 to-transparent",
  "from-sky-300/20 via-indigo-300/5 to-transparent",
  "from-amber-300/20 via-orange-300/5 to-transparent"
];

export function VenturesPage({
  scopes,
  selectedScope,
  busy,
  health,
  canCreateVenture,
  formOpen,
  ventureName,
  onFormOpenChange,
  onVentureNameChange,
  onCreateVenture,
  onScopeSelect
}: VenturesPageProps) {
  const suggestedSlug = ventureName.trim().toLowerCase().normalize("NFKD").replace(/[\\u0300-\\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64).replace(/-+$/g, "");
  const organizations = useMemo(() => {
    const byId = new Map<string, { id: string; name: string; slug: string }>();
    for (const scope of scopes) {
      if (!byId.has(scope.organizationId)) {
        byId.set(scope.organizationId, {
          id: scope.organizationId,
          name: scope.organizationName,
          slug: scope.organizationSlug
        });
      }
    }
    return [...byId.values()];
  }, [scopes]);
  const [organizationId, setOrganizationId] = useState(selectedScope?.organizationId ?? organizations[0]?.id ?? "");

  useEffect(() => {
    setOrganizationId(selectedScope?.organizationId ?? organizations[0]?.id ?? "");
  }, [selectedScope?.organizationId, organizations]);

  return (
    <div className="mx-auto w-full max-w-[1440px] space-y-9">
      <section className="relative isolate overflow-hidden rounded-[2rem] border border-white/[0.09] bg-[#10151a] px-7 py-8 sm:px-10 sm:py-10">
        <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-36 -z-10 h-[30rem] w-[30rem] rounded-full bg-emerald-400/[0.09] blur-[100px]" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-40 left-[35%] -z-10 h-72 w-72 rounded-full bg-cyan-400/[0.07] blur-[90px]" />
        <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl space-y-5">
            <div className="flex items-center gap-2 text-[10px] font-medium uppercase tracking-[0.24em] text-emerald-200/75">
              <span className="h-px w-7 bg-emerald-200/60" />
              SIDON / Portfolio
            </div>
            <div className="space-y-3">
              <h1 className="max-w-xl text-4xl font-medium tracking-[-0.065em] text-white sm:text-5xl lg:text-6xl">
                Your ventures.<br />
                <span className="bg-gradient-to-r from-emerald-200 via-teal-100 to-cyan-200 bg-clip-text text-transparent">One connected universe.</span>
              </h1>
              <p className="max-w-xl text-sm leading-7 text-white/55 sm:text-base">
                Enter any venture to explore its intelligence, knowledge and operations. Each one has its own context and its own world.
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-col gap-3 sm:flex-row lg:flex-col lg:items-end">
            <div className="flex items-center gap-3 rounded-2xl border border-white/[0.09] bg-white/[0.035] px-4 py-3">
              <span className={health ? "h-2 w-2 rounded-full bg-emerald-300 shadow-[0_0_14px_rgba(110,231,183,0.65)]" : "h-2 w-2 rounded-full bg-amber-300"} />
              <div>
                <div className="text-xs font-medium text-white/85">{health ? "Local runtime connected" : "Runtime unavailable"}</div>
                <div className="mt-0.5 text-[10px] text-white/40">{health ? "Private instance ready" : "Reconnect to access venture data"}</div>
              </div>
            </div>
            <Button className="h-11 rounded-xl bg-emerald-200 px-5 text-sm font-semibold text-[#10201b] shadow-[0_8px_32px_rgba(110,231,183,0.12)] hover:bg-emerald-100" onClick={() => onFormOpenChange(true)} disabled={busy || !canCreateVenture || organizations.length === 0}>
              <AppIcon name="plus" /> Create venture
            </Button>
          </div>
        </div>
        <div className="mt-10 grid grid-cols-2 gap-3 border-t border-white/[0.08] pt-6 sm:grid-cols-3">
          <div>
            <div className="text-[10px] uppercase tracking-[0.16em] text-white/35">Your portfolio</div>
            <div className="mt-1 text-2xl font-medium tracking-tight text-white">{scopes.length.toString().padStart(2, "0")} <span className="text-xs font-normal text-white/40">ventures</span></div>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-[0.16em] text-white/35">Organizations</div>
            <div className="mt-1 text-2xl font-medium tracking-tight text-white">{organizations.length.toString().padStart(2, "0")}</div>
          </div>
          <div className="col-span-2 sm:col-span-1">
            <div className="text-[10px] uppercase tracking-[0.16em] text-white/35">Selected environment</div>
            <div className="mt-1 truncate text-sm font-medium text-white/80">{selectedScope?.ventureName ?? "Choose a venture to enter"}</div>
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="text-[10px] uppercase tracking-[0.2em] text-white/35">Explore your portfolio</div>
            <h2 className="mt-1 text-xl font-medium tracking-tight text-white">Venture environments <span className="ml-1 text-sm font-normal text-white/35">{scopes.length}</span></h2>
          </div>
          <div className="text-xs text-white/35">Select a venture to enter its environment</div>
        </div>

        {scopes.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-white/15 bg-white/[0.025] px-6 py-16 text-center">
            <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl border border-white/10 bg-white/[0.04] text-emerald-200"><AppIcon name="layers" /></div>
            <h3 className="mt-5 text-lg font-medium text-white">Your portfolio is ready for its first venture</h3>
            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-white/45">Create a venture to establish its own identity and operating environment.</p>
            <Button className="mt-6 rounded-xl bg-emerald-200 px-5 text-[#10201b] hover:bg-emerald-100" onClick={() => onFormOpenChange(true)} disabled={busy || !canCreateVenture || organizations.length === 0}>Create your first venture</Button>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {scopes.map((scope, index) => {
              const selected = scopeKey(scope) === scopeKey(selectedScope);
              return (
                <button
                  key={scopeKey(scope)}
                  type="button"
                  onClick={() => onScopeSelect(scope)}
                  className="group relative isolate min-h-[230px] overflow-hidden rounded-3xl border border-white/[0.09] bg-[#11171c] p-6 text-left transition duration-300 hover:-translate-y-1 hover:border-emerald-200/30 hover:bg-[#151e22] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-200/70"
                  aria-label={`Enter ${scope.ventureName} venture environment`}
                >
                  <div aria-hidden="true" className={`pointer-events-none absolute inset-0 -z-10 bg-gradient-to-br ${atmosphere[index % atmosphere.length]} opacity-70 transition duration-500 group-hover:opacity-100`} />
                  <div aria-hidden="true" className="pointer-events-none absolute -right-12 -top-16 -z-10 h-48 w-48 rounded-full border border-white/[0.07] transition duration-500 group-hover:scale-110" />
                  <div aria-hidden="true" className="pointer-events-none absolute -right-4 -top-8 -z-10 h-32 w-32 rounded-full border border-white/[0.05]" />
                  <div className="flex items-start justify-between gap-4">
                    <div className="grid h-12 w-12 place-items-center rounded-2xl border border-white/10 bg-black/20 text-lg font-semibold text-white/85 shadow-inner">
                      {scope.ventureName.trim().slice(0, 1).toUpperCase()}
                    </div>
                    {selected ? (
                      <span className="rounded-full border border-emerald-200/25 bg-emerald-200/10 px-3 py-1 text-[10px] font-medium uppercase tracking-[0.12em] text-emerald-100">Selected</span>
                    ) : (
                      <span className="rounded-full border border-white/10 bg-black/15 px-3 py-1 text-[10px] uppercase tracking-[0.12em] text-white/40">Available</span>
                    )}
                  </div>
                  <div className="mt-8 space-y-1">
                    <div className="text-[10px] uppercase tracking-[0.16em] text-white/35">{scope.organizationName}</div>
                    <h3 className="text-xl font-medium tracking-tight text-white transition group-hover:text-emerald-100">{scope.ventureName}</h3>
                    <p className="text-xs text-white/40">{scope.ventureSlug} · {scope.organizationSlug}</p>
                  </div>
                  <div className="mt-6 flex items-center justify-between border-t border-white/[0.08] pt-4">
                    <span className="text-xs text-white/45">Enter venture</span>
                    <span className="grid h-8 w-8 place-items-center rounded-full border border-white/10 text-white/55 transition group-hover:border-emerald-200/30 group-hover:bg-emerald-200 group-hover:text-[#10201b]"><AppIcon name="arrow" /></span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      <Sheet open={formOpen} onOpenChange={onFormOpenChange}>
        <SheetContent>
          <SheetHeader>
            <span className="text-[10px] uppercase tracking-[0.2em] text-emerald-200/70">Portfolio / New venture</span>
            <SheetTitle>Let's make room for a new venture.</SheetTitle>
            <SheetDescription>Tell SIDON what to call it. The rest of its workspace can be shaped as you start working.</SheetDescription>
          </SheetHeader>
          <SheetBody>
            <form className="space-y-6 p-1" onSubmit={event => onCreateVenture(event, organizationId, suggestedSlug)}>
              <div className="flex items-start gap-3">
                <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-emerald-200/15 bg-emerald-200/[0.08] text-emerald-100"><AppIcon name="spark" /></div>
                <div className="max-w-[85%] rounded-2xl rounded-tl-sm border border-white/[0.08] bg-white/[0.04] px-4 py-3 text-sm leading-6 text-white/75">
                  What should we call this venture?
                </div>
              </div>

              <div className="ml-12 space-y-2">
                <Label htmlFor="venture-name" className="text-xs text-white/55">Venture name</Label>
                <Input id="venture-name" autoFocus value={ventureName} onChange={event => onVentureNameChange(event.target.value)} placeholder="e.g. Catpad" maxLength={120} minLength={2} required className="h-12 rounded-xl border-white/10 bg-white/[0.04] text-base text-white placeholder:text-white/25" />
                {ventureName.trim().length > 0 && (
                  <div className="rounded-xl border border-white/[0.07] bg-black/20 px-3 py-2">
                    <div className="text-[9px] uppercase tracking-[0.16em] text-white/35">Venture identifier · generated automatically</div>
                    <div className="mt-1 text-xs text-emerald-100/80">{suggestedSlug || "Use a name containing letters or numbers"}</div>
                  </div>
                )}
              </div>

              {organizations.length > 1 && (
                <div className="ml-12 space-y-2">
                  <div className="text-xs text-white/55">Where should it live?</div>
                  <Select value={organizationId} onValueChange={setOrganizationId}>
                    <SelectTrigger className="rounded-xl border-white/10 bg-white/[0.04] text-white"><SelectValue placeholder="Choose an organization" /></SelectTrigger>
                    <SelectContent>{organizations.map(organization => <SelectItem key={organization.id} value={organization.id}>{organization.name}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              )}

              <div className="ml-12 rounded-xl border border-white/[0.08] bg-white/[0.025] p-3 text-xs leading-5 text-white/45">
                SIDON will create a separate venture scope. Its agents, operations, knowledge, budgets and records stay isolated unless you explicitly share them.
              </div>
              <div className="flex items-center justify-between gap-3 border-t border-white/[0.08] pt-4">
                <Button type="button" variant="ghost" onClick={() => onFormOpenChange(false)} className="text-white/50 hover:text-white">Not now</Button>
                <Button type="submit" className="rounded-xl bg-emerald-200 px-5 font-semibold text-[#10201b] hover:bg-emerald-100" disabled={busy || !canCreateVenture || !organizationId || ventureName.trim().length < 2 || suggestedSlug.length < 2}>
                  Create venture <AppIcon name="arrow" />
                </Button>
              </div>
            </form>
          </SheetBody>
        </SheetContent>
      </Sheet>
    </div>
  );
}
