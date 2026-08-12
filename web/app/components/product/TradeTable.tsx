"use client";

import type { Trade } from "../../types/product";
import { cn, formatCompactCurrency, formatCurrency } from "../../lib/format";
import { ArrowUpRight, CloseIcon } from "./Icons";
import styles from "./product.module.css";

interface TradeTableProps {
  trades: Trade[];
  onSelect: (trade: Trade) => void;
  compact?: boolean;
}

export function TradeTable({ trades, onSelect, compact = false }: TradeTableProps) {
  if (!trades.length) {
    return (
      <div className={styles.tableEmpty}>
        <div className={styles.emptyGlyph}>⌁</div>
        <strong>No matching closed trades</strong>
        <span>Try removing one or more filters.</span>
      </div>
    );
  }
  return (
    <div className={styles.tableScroll}>
      <table className={styles.dataTable}>
        <thead><tr><th>Closed</th><th>Market</th><th>Side</th><th>Notional</th><th>Entry → Exit</th><th>Realized P&L</th><th>Costs</th><th>Net result</th><th><span className={styles.srOnly}>Open</span></th></tr></thead>
        <tbody>
          {trades.map((trade) => (
            <tr key={trade.id} className={styles.clickableRow} onClick={() => onSelect(trade)}>
              <td><span className={styles.primaryCell}>{new Date(trade.closedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}</span><small>{new Date(trade.closedAt).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" })} UTC</small></td>
              <td><span className={styles.symbolBadge}>{trade.symbol}</span></td>
              <td><span className={cn(styles.sideBadge, trade.side === "Long" ? styles.long : styles.short)}>{trade.side === "Long" ? "↗" : "↘"} {trade.side}</span></td>
              <td><span className={styles.primaryCell}>{formatCompactCurrency(trade.notional)}</span><small>{trade.size}</small></td>
              <td><span className={styles.monoCell}>{trade.entry.toLocaleString()} → {trade.exit.toLocaleString()}</span></td>
              <td className={trade.realizedPnl >= 0 ? styles.positiveText : styles.negativeText}>{formatCurrency(trade.realizedPnl)}</td>
              <td className={styles.mutedText}>{formatCurrency(-Math.abs(trade.fees + Math.max(0, -trade.funding)))}</td>
              <td><span className={cn(styles.resultValue, trade.netResult >= 0 ? styles.positiveText : styles.negativeText)}>{formatCurrency(trade.netResult)}</span><small>{trade.result}</small></td>
              <td><button className={styles.iconButton} aria-label={`Open ${trade.symbol} trade details`} onClick={(event) => { event.stopPropagation(); onSelect(trade); }}><ArrowUpRight /></button></td>
            </tr>
          ))}
        </tbody>
      </table>
      {!compact && <div className={styles.mobileTradeList} aria-hidden="true" />}
    </div>
  );
}

export function TradeDrawer({ trade, onClose }: { trade: Trade | null; onClose: () => void }) {
  if (!trade) return null;
  const costs = trade.fees - trade.funding;
  return (
    <div className={styles.drawerBackdrop} role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <aside className={styles.drawer} role="dialog" aria-modal="true" aria-labelledby="trade-drawer-title">
        <div className={styles.drawerHeader}>
          <div><span className={styles.eyebrow}>Closed trade</span><h2 id="trade-drawer-title">{trade.symbol} · {trade.side}</h2></div>
          <button className={styles.iconButtonLarge} onClick={onClose} aria-label="Close trade details"><CloseIcon /></button>
        </div>
        <div className={styles.drawerResult}>
          <span>Net result</span>
          <strong className={trade.netResult >= 0 ? styles.positiveText : styles.negativeText}>{formatCurrency(trade.netResult)}</strong>
          <small>{trade.result} · closed {new Date(trade.closedAt).toLocaleString("en-US", { timeZone: "UTC" })} UTC</small>
        </div>
        <section className={styles.detailSection}><h3>Position</h3><dl className={styles.detailGrid}>
          <div><dt>Direction</dt><dd>{trade.side === "Long" ? "↗ Long" : "↘ Short"}</dd></div>
          <div><dt>Duration</dt><dd>{trade.duration}</dd></div>
          <div><dt>Size</dt><dd>{trade.size}</dd></div>
          <div><dt>Notional</dt><dd>{formatCompactCurrency(trade.notional)}</dd></div>
          <div><dt>Average entry</dt><dd>${trade.entry.toLocaleString()}</dd></div>
          <div><dt>Average exit</dt><dd>${trade.exit.toLocaleString()}</dd></div>
        </dl></section>
        <section className={styles.detailSection}><h3>Result calculation</h3><div className={styles.ledgerRows}>
          <div><span>Closed P&L</span><strong className={trade.realizedPnl >= 0 ? styles.positiveText : styles.negativeText}>{formatCurrency(trade.realizedPnl)}</strong></div>
          <div><span>Trading fees</span><strong>{formatCurrency(-trade.fees)}</strong></div>
          <div><span>Net funding</span><strong className={trade.funding >= 0 ? styles.positiveText : ""}>{formatCurrency(trade.funding)}</strong></div>
          <div className={styles.ledgerTotal}><span>Net result</span><strong className={trade.netResult >= 0 ? styles.positiveText : styles.negativeText}>{formatCurrency(trade.netResult)}</strong></div>
        </div><p className={styles.formula}>Closed P&L − fees + signed funding = net result</p></section>
        <section className={styles.detailSection}><h3>Source evidence</h3><p className={styles.bodyMuted}>Matched from {trade.sourceFillIds.length} immutable Hyperliquid fill events.</p><div className={styles.sourcePills}>{trade.sourceFillIds.map((id) => <code key={id}>{id}</code>)}</div></section>
        <div className={styles.drawerFooter}><button className={styles.secondaryButton} onClick={onClose}>Close</button><span>{formatCurrency(costs * -1)} total cost</span></div>
      </aside>
    </div>
  );
}
