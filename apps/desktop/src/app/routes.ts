export const appRoutes = [
  { path: "/dashboard", label: "Overview", group: "Workspace" },
  { path: "/conversations", label: "AI workspace", group: "Workspace" },
  { path: "/work", label: "Projects", group: "Workspace" },
  { path: "/operations", label: "Operations", group: "Workspace" },
  { path: "/agents", label: "Agents", group: "Management" },
  { path: "/procedures", label: "Procedures", group: "Management" },
  { path: "/approvals", label: "Approvals", group: "Management" },
  { path: "/models", label: "Model Hub", group: "System" },
  { path: "/identity", label: "Access & identity", group: "System" }
] as const;

export type AppRoutePath = (typeof appRoutes)[number]["path"];

export function getRouteTitle(pathname: string) {
  return appRoutes.find((route) => route.path === pathname)?.label ?? "Overview";
}
