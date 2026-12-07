export const appRoutes = [
  { path: "/ventures", label: "Portfolio", group: "Portfolio" },
  { path: "/models", label: "Model Hub", group: "Platform" },
  { path: "/chat", label: "Conversations", group: "Venture" },
  { path: "/dashboard", label: "Overview", group: "Venture" },
  { path: "/conversations", label: "Conversations", group: "Venture" },
  { path: "/work", label: "My work", group: "Venture" },
  { path: "/operations", label: "Operations", group: "Venture" },
  { path: "/agents", label: "Agents", group: "Venture" },
  { path: "/knowledge", label: "Knowledge Universe", group: "Venture" },
  { path: "/procedures", label: "Procedures", group: "Governance" },
  { path: "/approvals", label: "Approvals", group: "Governance" },
  { path: "/identity", label: "Identity", group: "Governance" }
] as const;

export type AppRoutePath = (typeof appRoutes)[number]["path"];

export function getRouteTitle(pathname: string) {
  return appRoutes.find((route) => route.path === pathname)?.label ?? "Overview";
}
