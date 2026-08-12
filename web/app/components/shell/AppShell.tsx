import type { ReactNode } from "react";
import { MobileNavigation } from "./MobileNavigation";
import type { NavigationId } from "./navigation";
import { Sidebar } from "./Sidebar";
import { TopBar, type TopBarProps } from "./TopBar";

export interface AppShellProps {
  children: ReactNode;
  activeNav?: NavigationId;
  topBar?: ReactNode;
  topBarProps?: TopBarProps;
  mainClassName?: string;
}

export function AppShell({
  children,
  activeNav = "overview",
  topBar,
  topBarProps,
  mainClassName,
}: AppShellProps) {
  return (
    <div className="app-shell">
      <Sidebar activeItem={activeNav} />
      <div className="app-shell__workspace">
        {topBar ?? <TopBar {...topBarProps} />}
        <main
          className={["app-shell__main", mainClassName].filter(Boolean).join(" ")}
          id="main-content"
        >
          {children}
        </main>
      </div>
      <MobileNavigation activeItem={activeNav} />
    </div>
  );
}
