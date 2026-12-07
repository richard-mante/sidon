import { NavLink } from "react-router";
import { HugeiconsIcon } from "@hugeicons/react";
import { Activity01Icon, BookOpen01Icon, Home01Icon, Layers01Icon, Shield01Icon, SparklesIcon, Task01Icon, User02Icon, ArrowLeft01Icon } from "@hugeicons/core-free-icons";
import { appRoutes } from "@/app/routes";

type AppSidebarProps = {
  identityName: string;
  ventureName: string;
};

const groupOrder = ["Workspace", "Management", "System"] as const;

const navigationIcons = {
  "/dashboard": Home01Icon,
  "/conversations": SparklesIcon,
  "/work": Task01Icon,
  "/operations": Activity01Icon,
  "/agents": SparklesIcon,
  "/procedures": BookOpen01Icon,
  "/approvals": Shield01Icon,
  "/identity": User02Icon,
  "/models": Activity01Icon
} as const;

export function AppSidebar({ identityName, ventureName }: AppSidebarProps) {
  return (
    <aside className="sidon-sidebar">
      <div className="sidon-sidebar-top">
        <div className="sidon-brand">
          <div className="sidon-brand-mark" aria-hidden="true">S</div>
          <div className="sidon-brand-copy">
            <strong>SIDON</strong>
            <span>OPERATING ENVIRONMENT</span>
          </div>
        </div>
        <NavLink to="/ventures" end className="sidon-back-link">
          <HugeiconsIcon icon={ArrowLeft01Icon} size={16} strokeWidth={1.7} aria-hidden="true" />
          <span>All ventures</span>
        </NavLink>
        <div className="sidon-current-venture">
          <span>WORKING IN</span>
          <strong title={ventureName}>{ventureName}</strong>
        </div>
      </div>

      <nav className="sidon-navigation" aria-label="Venture navigation">
        {groupOrder.map((group) => (
          <div className="sidon-nav-group" key={group}>
            <span className="sidon-nav-label">{group}</span>
            {appRoutes.filter((route) => route.group === group).map((route) => (
              <NavLink
                key={route.path}
                to={route.path}
                end
                className={({ isActive }) => isActive ? "sidon-nav-link is-active" : "sidon-nav-link"}
              >
                <HugeiconsIcon icon={navigationIcons[route.path]} size={17} strokeWidth={1.6} aria-hidden="true" />
                <span>{route.label}</span>
              </NavLink>
            ))}
          </div>
        ))}
      </nav>

      <div className="sidon-sidebar-footer">
        <div className="sidon-identity-avatar" aria-hidden="true">
          {identityName.trim().slice(0, 1).toUpperCase() || "S"}
        </div>
        <div className="sidon-identity-copy">
          <strong>{identityName}</strong>
          <span>Authenticated identity</span>
        </div>
      </div>
    </aside>
  );
}
