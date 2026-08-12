import type { ReactNode } from "react";
import { Button, Icon, Logo, SegmentedControl, VisuallyHidden } from "../ui";

const periods = [
  { label: "7D", value: "7d" },
  { label: "30D", value: "30d" },
  { label: "90D", value: "90d" },
  { label: "All", value: "all" },
] as const;

export interface TopBarProps {
  connectionLabel?: string;
  connectionAddress?: string;
  period?: "7d" | "30d" | "90d" | "all";
  updatedLabel?: string;
  syncLabel?: string;
  connectionSlot?: ReactNode;
  periodSlot?: ReactNode;
  actionsSlot?: ReactNode;
}

export function TopBar({
  connectionLabel = "Hyperliquid",
  connectionAddress = "0x71f8…9a2c",
  period = "30d",
  updatedLabel = "Updated 3 min ago",
  syncLabel = "Sync",
  connectionSlot,
  periodSlot,
  actionsSlot,
}: TopBarProps) {
  return (
    <header className="topbar">
      <div className="topbar__mobile-brand">
        <Logo compact />
      </div>

      {connectionSlot ?? (
        <button
          aria-label={`Selected connection: ${connectionLabel}, ${connectionAddress}`}
          className="topbar__connection"
          style={{ background: "transparent", cursor: "pointer", padding: 0 }}
          type="button"
        >
          <span aria-hidden="true" className="topbar__connection-icon">
            <Icon name="wallet" size={17} />
          </span>
          <span className="topbar__connection-copy">
            <span className="topbar__eyebrow">Selected connection</span>
            <span className="topbar__connection-name">
              {connectionLabel}
              <span className="topbar__connection-address">{connectionAddress}</span>
            </span>
          </span>
          <Icon name="chevronDown" size={14} />
        </button>
      )}

      <div className="topbar__actions">
        {periodSlot ?? (
          <SegmentedControl
            label="Analysis period"
            name="analysis-period"
            options={periods}
            value={period}
          />
        )}

        <span aria-hidden="true" className="topbar__divider" />
        <span aria-live="polite" className="topbar__meta">
          <Icon name="clock" size={14} />
          <span className="topbar__meta-label">{updatedLabel}</span>
        </span>

        {actionsSlot ?? (
          <Button size="sm" variant="secondary">
            <Icon name="refresh" size={15} />
            {syncLabel}
          </Button>
        )}

        <button
          aria-label="Open profile menu"
          className="ui-button ui-button--ghost ui-button--md ui-button--icon"
          type="button"
        >
          <Icon name="user" size={17} />
          <VisuallyHidden>Profile</VisuallyHidden>
        </button>
      </div>
    </header>
  );
}
