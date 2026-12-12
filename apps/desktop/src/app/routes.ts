export const appRoutes = [
  { path: "/dashboard", label: "Overview", group: "Hidden" },
  { path: "/ventures", label: "Ventures", group: "Hidden" },
  { path: "/conversations", label: "SIDON", group: "Core" },
  { path: "/work", label: "Work", group: "Work" },
  { path: "/operations", label: "Operations", group: "Work" },
  { path: "/knowledge", label: "Knowledge", group: "Work" },
  { path: "/agents", label: "Agents", group: "Agents" },
  { path: "/procedures", label: "Procedures", group: "Agents" },
  { path: "/approvals", label: "Approvals", group: "Agents" },
  { path: "/models", label: "Model Hub", group: "System" },
  { path: "/identity", label: "Access & identity", group: "System" },
  { path: "/members", label: "Members", group: "System" }
] as const;

export type AppRoutePath = (typeof appRoutes)[number]["path"];

export function getRouteTitle(pathname: string) {
  return appRoutes.find((route) => route.path === pathname)?.label ?? "SIDON";
}

const navigationAliases: Record<string, AppRoutePath> = {
  sidon: "/conversations", assistant: "/conversations", chat: "/conversations", conversations: "/conversations", home: "/conversations",
  overview: "/dashboard", dashboard: "/dashboard", portfolio: "/ventures", ventures: "/ventures",
  work: "/work", tasks: "/work", projects: "/work", "my work": "/work",
  operations: "/operations", "operations universe": "/operations",
  knowledge: "/knowledge", "knowledge universe": "/knowledge",
  agents: "/agents", departments: "/agents", "agent workspace": "/agents",
  procedures: "/procedures", "standard procedures": "/procedures",
  approvals: "/approvals", "pending approvals": "/approvals",
  models: "/models", "model hub": "/models", "ai models": "/models",
  identity: "/identity", security: "/identity", "access and identity": "/identity", "access & identity": "/identity", members: "/members", invitations: "/members", "workspace members": "/members"
};

export type NavigationIntent = { kind: "navigate"; path: AppRoutePath; label: string };

/** Resolve only explicit, single-destination navigation commands. */
export function resolveNavigationCommand(input: string): NavigationIntent | null {
  const normalized = input.trim().toLocaleLowerCase().replace(/[.!?]+$/g, "").replace(/\s+/g, " ");
  const match = normalized.match(/^(?:open|go to|navigate to|take me to|show me|switch to|return to)\s+(?:the\s+)?(.+)$/);
  if (!match) return null;
  const target = match[1]!.replace(/\s+(?:page|screen|workspace|section|area)$/g, "").trim();
  const path = navigationAliases[target];
  if (!path) return null;
  return { kind: "navigate", path, label: appRoutes.find((route) => route.path === path)?.label ?? "SIDON" };
}
