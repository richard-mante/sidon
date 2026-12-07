export const appRoutes = [
  { path: "/dashboard", label: "Overview", group: "Workspace" },
  { path: "/work", label: "My work", group: "Workspace" },
  { path: "/operations", label: "Operations", group: "Workspace" },
  { path: "/ventures", label: "Ventures", group: "Portfolio" },
  { path: "/agents", label: "Agents", group: "Organisation" },
  { path: "/procedures", label: "Procedures", group: "Governance" },
  { path: "/approvals", label: "Approvals", group: "Governance" },
  { path: "/identity", label: "Identity", group: "Governance" }
] as const;

export type AppRoutePath = (typeof appRoutes)[number]["path"];

export function getRouteTitle(pathname: string) {
  return appRoutes.find((route) => route.path === pathname)?.label ?? "Overview";
}
