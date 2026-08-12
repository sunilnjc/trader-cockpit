import { Icon } from "./Icon";

export interface LogoProps {
  compact?: boolean;
  className?: string;
}

export function Logo({ compact = false, className }: LogoProps) {
  return (
    <span className={["brand", className].filter(Boolean).join(" ")}>
      <span aria-hidden="true" className="brand__mark">
        <Icon name="trades" size={20} />
      </span>
      {compact ? null : (
        <span>
          <span className="brand__name">Trader Cockpit</span>
          <span className="brand__label">Risk intelligence</span>
        </span>
      )}
    </span>
  );
}
