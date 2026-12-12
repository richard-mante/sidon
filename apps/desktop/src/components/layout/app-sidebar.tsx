import { NavLink } from "react-router";
import { HugeiconsIcon } from "@hugeicons/react";
import { Activity01Icon, BookOpen01Icon, Home01Icon, Layers01Icon, Shield01Icon, SparklesIcon, Task01Icon, User02Icon } from "@hugeicons/core-free-icons";
import { appRoutes } from "@/app/routes";

type AppSidebarProps = {
  identityName: string;
  ventureName: string;
};

const groupOrder = ["Core", "Work", "Agents", "System"] as const;

const navigationIcons = {
  "/dashboard": Home01Icon,
  "/ventures": Layers01Icon,
  "/conversations": SparklesIcon,
  "/work": Task01Icon,
  "/operations": Activity01Icon,
  "/knowledge": BookOpen01Icon,
  "/agents": SparklesIcon,
  "/procedures": BookOpen01Icon,
  "/approvals": Shield01Icon,
  "/identity": User02Icon,
  "/members": User02Icon,
  "/models": Activity01Icon
} as const;

export function AppSidebar({ identityName, ventureName }: AppSidebarProps) {
  return (
    <aside className="sidon-sidebar sidon-sidebar-minimal" aria-label="SIDON navigation">
      <div className="sidon-sidebar-top">
        <NavLink to="/conversations" end className="sidon-brand sidon-brand-minimal" aria-label="SIDON home" title="SIDON home">
          <span className="sidon-brand-mark" aria-hidden="true">S</span>
        </NavLink>
        <NavLink to="/ventures" end className="sidon-rail-link" aria-label="All ventures" title="All ventures">
          <HugeiconsIcon icon={Layers01Icon} size={18} strokeWidth={1.7} aria-hidden="true" />
        </NavLink>
        <div className="sidon-rail-context" title={ventureName} aria-label={`Working in ${ventureName}`}>
          <span className="sidon-rail-context-mark">{ventureName.trim().slice(0, 1).toUpperCase() || "V"}</span>
        </div>
      </div>

      <nav className="sidon-navigation sidon-navigation-minimal" aria-label="Venture navigation">
        {groupOrder.map((group) => (
          <div className="sidon-nav-group" key={group} aria-label={group}>
            {appRoutes.filter((route) => route.group === group).map((route) => (
              <NavLink
                key={route.path}
                to={route.path}
                end
                title={route.label}
                aria-label={route.label}
                className={({ isActive }) => isActive ? "sidon-nav-link is-active" : "sidon-nav-link"}
              >
                <HugeiconsIcon icon={navigationIcons[route.path]} size={18} strokeWidth={1.6} aria-hidden="true" />
                <span>{route.label}</span>
              </NavLink>
            ))}
          </div>
        ))}
      </nav>

      <div className="sidon-sidebar-footer sidon-sidebar-footer-minimal" title={identityName} aria-label={`Signed in as ${identityName}`}>
        <div className="sidon-identity-avatar" aria-hidden="true">
          {identityName.trim().slice(0, 1).toUpperCase() || "S"}
        </div>
      </div>
    </aside>
  );
}
