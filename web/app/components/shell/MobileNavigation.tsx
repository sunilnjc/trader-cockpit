import { Icon } from "../ui";
import { primaryNavigation, type NavigationId } from "./navigation";

export interface MobileNavigationProps {
  activeItem?: NavigationId;
}

export function MobileNavigation({ activeItem = "overview" }: MobileNavigationProps) {
  return (
    <nav aria-label="Mobile navigation" className="mobile-navigation">
      {primaryNavigation.map((item) => (
        <a
          aria-current={activeItem === item.id ? "page" : undefined}
          className="mobile-navigation__link"
          href={item.href}
          key={item.id}
        >
          <Icon name={item.icon} size={17} />
          <span>{item.label}</span>
        </a>
      ))}
    </nav>
  );
}
