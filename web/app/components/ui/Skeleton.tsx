import type { CSSProperties } from "react";

export interface SkeletonProps {
  width?: CSSProperties["width"];
  height?: CSSProperties["height"];
  radius?: CSSProperties["borderRadius"];
  className?: string;
}

export function Skeleton({
  width = "100%",
  height = 16,
  radius,
  className,
}: SkeletonProps) {
  return (
    <span
      aria-hidden="true"
      className={["ui-skeleton", className].filter(Boolean).join(" ")}
      style={{ width, height, borderRadius: radius, display: "block" }}
    />
  );
}
