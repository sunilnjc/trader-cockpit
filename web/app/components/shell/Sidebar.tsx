import { Icon, Logo } from "../ui";
import { primaryNavigation, type NavigationId } from "./navigation";

export interface SidebarProps {
  activeItem?: NavigationId;
}

export function Sidebar({ activeItem = "overview" }: SidebarProps) {
  return (
    <aside aria-label="Primary" className="app-shell__sidebar">
      <a aria-label="Trader Cockpit home" className="sidebar__brand" href="#overview">
        <Logo />
      </a>

      <p className="sidebar__section-label">Workspace</p>
      <nav className="sidebar__nav">
        {primaryNavigation.map((item) => (
          <a
            aria-current={activeItem === item.id ? "page" : undefined}
            className="sidebar__nav-link"
            href={item.href}
            key={item.id}
          >
            <Icon name={item.icon} size={18} />
            <span>{item.label}</span>
          </a>
        ))}
      </nav>

      <div className="sidebar__footer">
        <div className="sidebar__security-note">
          <Icon name="shield" size={17} />
          <span>
            <strong style={{ color: "var(--foreground)" }}>Read-only by design.</strong>
            <br />
            Your wallet remains under your control.
          </span>
        </div>
      </div>
    </aside>
  );
}
