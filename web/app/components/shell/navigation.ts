import type { IconName } from "../ui";

export type NavigationId = "overview" | "trades" | "connections";

export interface NavigationItem {
  id: NavigationId;
  label: string;
  href: string;
  icon: IconName;
}

export const primaryNavigation: readonly NavigationItem[] = [
  { id: "overview", label: "Overview", href: "#overview", icon: "overview" },
  { id: "trades", label: "Trades", href: "#trades", icon: "trades" },
  {
    id: "connections",
    label: "Connections",
    href: "#connections",
    icon: "connections",
  },
];
