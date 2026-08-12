import type { HTMLAttributes, ReactNode } from "react";

export type StatusTone = "neutral" | "positive" | "negative" | "warning" | "info";

export interface StatusBadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: StatusTone;
  showDot?: boolean;
  children: ReactNode;
}

export function StatusBadge({
  tone = "neutral",
  showDot = true,
  className,
  children,
  ...props
}: StatusBadgeProps) {
  return (
    <span
      className={["status-badge", `status-badge--${tone}`, className]
        .filter(Boolean)
        .join(" ")}
      {...props}
    >
      {showDot ? <span aria-hidden="true" className="status-badge__dot" /> : null}
      {children}
    </span>
  );
}
