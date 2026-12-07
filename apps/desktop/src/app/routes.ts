export const appRoutes = [
  { path: "/dashboard", label: "Overview", group: "Hidden" },
  { path: "/conversations", label: "SIDON", group: "Core" },
  { path: "/work", label: "Work", group: "Work" },
  { path: "/operations", label: "Operations", group: "Work" },
  { path: "/knowledge", label: "Knowledge", group: "Work" },
  { path: "/agents", label: "Agents", group: "Agents" },
  { path: "/procedures", label: "Procedures", group: "Agents" },
  { path: "/approvals", label: "Approvals", group: "Agents" },
  { path: "/models", label: "Model Hub", group: "System" },
  { path: "/identity", label: "Access & identity", group: "System" }
] as const;

export type AppRoutePath = (typeof appRoutes)[number]["path"];

export function getRouteTitle(pathname: string) {
  return appRoutes.find((route) => route.path === pathname)?.label ?? "SIDON";
}
