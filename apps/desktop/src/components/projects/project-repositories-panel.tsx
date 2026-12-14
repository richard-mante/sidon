import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { invoke } from "@tauri-apps/api/core";
import { toast } from "sonner";
import type { Health, Scope } from "@/app/contracts";
import { AppIcon } from "@/components/ui/app-icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Project = {
  id: string;
  organizationId: string;
  ventureId: string;
  name: string;
  slug: string;
  description: string;
  status: "active" | "archived";
  createdAt: string;
};

type RepositoryRoot = {
  id: string;
  organization_id: string;
  venture_id: string;
  project_id: string;
  display_name: string;
  version: number;
  revoked: boolean;
};

type ProjectListResponse = { projects: Project[] };
type ProjectCreateResponse = { project: Project };

type ProjectRepositoriesPanelProps = {
  scope: Scope | null;
  health: Health | null;
  canRead: boolean;
  canManage: boolean;
};

function slugify(value: string) {
  return value.trim().toLowerCase().normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64)
    .replace(/-+$/g, "");
}

export function ProjectRepositoriesPanel({ scope, health, canRead, canManage }: ProjectRepositoriesPanelProps) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState("");
  const [roots, setRoots] = useState<RepositoryRoot[]>([]);
  const [projectName, setProjectName] = useState("");
  const [projectDescription, setProjectDescription] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const selectedProject = projects.find(project => project.id === selectedProjectId) ?? null;
  const activeRoots = useMemo(() => roots.filter(root => !root.revoked), [roots]);

  const loadProjects = useCallback(async () => {
    if (!scope || !health || !canRead) {
      setProjects([]);
      setSelectedProjectId("");
      setRoots([]);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const response = await invoke<ProjectListResponse>("list_projects", {
        organizationId: scope.organizationId,
        ventureId: scope.ventureId,
        includeArchived: false
      });
      setProjects(response.projects);
      setSelectedProjectId(current => response.projects.some(project => project.id === current)
        ? current
        : response.projects[0]?.id ?? "");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
      setProjects([]);
      setSelectedProjectId("");
      setRoots([]);
    } finally {
      setLoading(false);
    }
  }, [scope?.organizationId, scope?.ventureId, health, canRead]);

  const loadRoots = useCallback(async () => {
    if (!scope || !selectedProjectId || !health || !canRead) {
      setRoots([]);
      return;
    }
    try {
      const response = await invoke<RepositoryRoot[]>("list_project_repository_roots", {
        organizationId: scope.organizationId,
        ventureId: scope.ventureId,
        projectId: selectedProjectId
      });
      setRoots(response);
    } catch (cause) {
      setRoots([]);
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  }, [scope?.organizationId, scope?.ventureId, selectedProjectId, health, canRead]);

  useEffect(() => { void loadProjects(); }, [loadProjects]);
  useEffect(() => { void loadRoots(); }, [loadRoots]);

  async function createProject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!scope || !projectName.trim() || !canManage) return;
    const slug = slugify(projectName);
    if (slug.length < 2) {
      setError("Use a project name containing at least two letters or numbers.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await invoke<ProjectCreateResponse>("create_project", {
        organizationId: scope.organizationId,
        ventureId: scope.ventureId,
        name: projectName.trim(),
        slug,
        description: projectDescription.trim()
      });
      setProjectName("");
      setProjectDescription("");
      setShowCreate(false);
      await loadProjects();
      setSelectedProjectId(response.project.id);
      toast.success("Project created.");
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : String(cause);
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  }

  async function registerRepository() {
    if (!scope || !selectedProject || !canManage || selectedProject.status !== "active") return;
    setBusy(true);
    setError("");
    try {
      const response = await invoke<RepositoryRoot | { cancelled: true }>("register_project_repository_root", {
        organizationId: scope.organizationId,
        ventureId: scope.ventureId,
        projectId: selectedProject.id
      });
      if ("cancelled" in response && response.cancelled) return;
      await loadRoots();
      toast.success("Repository folder registered.");
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : String(cause);
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  }

  async function revokeRepository(root: RepositoryRoot) {
    if (!scope || !selectedProject || !canManage || root.revoked) return;
    setBusy(true);
    setError("");
    try {
      await invoke<RepositoryRoot>("revoke_project_repository_root", {
        organizationId: scope.organizationId,
        ventureId: scope.ventureId,
        projectId: selectedProject.id,
        rootId: root.id
      });
      await loadRoots();
      toast.success("Repository access revoked.");
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : String(cause);
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  }

  if (!scope) return null;

  return (
    <section className="rounded-3xl border border-white/[0.09] bg-[#11171c] p-6 sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className="text-[10px] uppercase tracking-[0.2em] text-cyan-100/55">Project workspace</span>
          <h2 className="mt-1 text-xl font-medium text-white">Projects & repositories</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-white/45">
            Organise venture work into scoped projects and explicitly register local repository folders.
            Folder paths stay in native private storage; the interface receives safe display metadata only.
          </p>
        </div>
        {canManage && <Button variant="outline" disabled={!health || busy} onClick={() => setShowCreate(value => !value)}>
          <AppIcon name="plus" /> {showCreate ? "Close" : "New project"}
        </Button>}
      </div>

      {showCreate && canManage && (
        <form onSubmit={createProject} className="mt-5 grid gap-3 rounded-2xl border border-white/[0.08] bg-black/15 p-4">
          <Label className="text-xs text-white/65">Project name
            <Input value={projectName} onChange={event => setProjectName(event.target.value)} maxLength={120} minLength={2} required placeholder="e.g. Repository inspector" className="mt-2 border-white/10 bg-white/[0.04] text-white" />
          </Label>
          <Label className="text-xs text-white/65">Description (optional)
            <Input value={projectDescription} onChange={event => setProjectDescription(event.target.value)} maxLength={1000} placeholder="What belongs in this project?" className="mt-2 border-white/10 bg-white/[0.04] text-white" />
          </Label>
          <div className="flex justify-end">
            <Button type="submit" disabled={busy || !health || slugify(projectName).length < 2} className="bg-emerald-200 text-[#10201b] hover:bg-emerald-100">Create project</Button>
          </div>
        </form>
      )}

      {!canRead ? (
        <div className="mt-5 rounded-xl border border-white/[0.08] p-4 text-sm text-white/45">You do not have permission to view projects in this venture.</div>
      ) : (
        <>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Label htmlFor="project-repository-project" className="text-xs text-white/55">Project</Label>
            <select id="project-repository-project" value={selectedProjectId} onChange={event => setSelectedProjectId(event.target.value)} disabled={loading || projects.length === 0} className="h-10 min-w-[220px] flex-1 rounded-xl border border-white/10 bg-[#0b121b] px-3 text-sm text-white">
              {projects.length === 0 ? <option value="">No projects yet</option> : projects.map(project => <option key={project.id} value={project.id}>{project.name}</option>)}
            </select>
            <Button variant="ghost" size="sm" onClick={() => { void loadProjects(); void loadRoots(); }} disabled={loading || busy}><AppIcon name="refresh" /> Refresh</Button>
          </div>

          {selectedProject ? (
            <div className="mt-5 rounded-2xl border border-white/[0.08] bg-black/15 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="font-medium text-white">{selectedProject.name}</h3>
                  <p className="mt-1 text-xs text-white/40">{selectedProject.slug} · {selectedProject.status}</p>
                  {selectedProject.description && <p className="mt-2 text-sm text-white/50">{selectedProject.description}</p>}
                </div>
                {canManage && <Button onClick={() => void registerRepository()} disabled={!health || busy || selectedProject.status !== "active"} className="bg-emerald-200 text-[#10201b] hover:bg-emerald-100">
                  <AppIcon name="layers" /> Add repository folder
                </Button>}
              </div>

              <div className="mt-5 space-y-2">
                <div className="text-[10px] uppercase tracking-[0.16em] text-white/35">Registered repository folders</div>
                {activeRoots.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-white/10 px-4 py-6 text-center text-sm text-white/40">
                    No repository folders registered for this project.
                  </div>
                ) : activeRoots.map(root => (
                  <div key={root.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-white/[0.025] px-3 py-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-cyan-200/10 bg-cyan-200/[0.06] text-cyan-100"><AppIcon name="layers" /></span>
                      <div className="min-w-0">
                        <div className="truncate text-sm text-white/85">{root.display_name}</div>
                        <div className="text-[10px] text-white/35">Registration v{root.version} · Native private storage</div>
                      </div>
                    </div>
                    {canManage && <Button variant="ghost" size="sm" disabled={busy} onClick={() => void revokeRepository(root)} className="text-rose-200/70 hover:text-rose-100">Revoke</Button>}
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="mt-5 rounded-xl border border-dashed border-white/10 px-4 py-8 text-center">
              <div className="text-sm text-white/65">No projects in this venture yet</div>
              <p className="mt-1 text-xs text-white/40">{canManage ? "Create a project, then register its local repository folder." : "A workspace manager can create a project for this venture."}</p>
            </div>
          )}
        </>
      )}
      {error && <p role="alert" className="mt-4 rounded-xl border border-rose-300/15 bg-rose-300/[0.05] px-3 py-2 text-xs leading-5 text-rose-100/80">{error}</p>}
    </section>
  );
}
