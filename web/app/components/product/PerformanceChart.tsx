"use client";

import { useMemo, useState } from "react";
import type { ChartPoint } from "../../types/product";
import { formatCurrency } from "../../lib/format";
import styles from "./product.module.css";

export function PerformanceChart({ points }: { points: ChartPoint[] }) {
  const [activeIndex, setActiveIndex] = useState(points.length - 1);
  const width = 760;
  const height = 260;
  const pad = { top: 20, right: 18, bottom: 35, left: 18 };
  const computed = useMemo(() => {
    const values = points.map((point) => point.cumulativePnl);
    const min = Math.min(0, ...values) - 160;
    const max = Math.max(...values) + 180;
    const x = (index: number) => pad.left + (index / Math.max(points.length - 1, 1)) * (width - pad.left - pad.right);
    const y = (value: number) => pad.top + (1 - (value - min) / Math.max(max - min, 1)) * (height - pad.top - pad.bottom);
    const line = points.map((point, index) => `${index ? "L" : "M"}${x(index)},${y(point.cumulativePnl)}`).join(" ");
    const area = `${line} L${x(points.length - 1)},${height - pad.bottom} L${x(0)},${height - pad.bottom} Z`;
    return { min, max, x, y, line, area };
  }, [points]);

  const active = points[Math.min(activeIndex, points.length - 1)];
  if (!points.length) return <div className={styles.chartEmpty}>No chart data for this period.</div>;

  return (
    <div className={styles.chartWrap}>
      <div className={styles.chartTooltip} style={{ left: `${Math.min(78, Math.max(4, (activeIndex / Math.max(points.length - 1, 1)) * 91))}%` }}>
        <span>{active.label}</span>
        <strong>{formatCurrency(active.cumulativePnl, 0)}</strong>
        <small>{formatCurrency(active.dailyPnl, 0)} today · {active.events} events</small>
      </div>
      <svg className={styles.chart} role="img" aria-labelledby="pnl-chart-title pnl-chart-desc" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none">
        <title id="pnl-chart-title">Cumulative net realized profit and loss</title>
        <desc id="pnl-chart-desc">The period ends at {formatCurrency(points.at(-1)?.cumulativePnl ?? 0)} cumulative net realized profit.</desc>
        <defs>
          <linearGradient id="pnl-area" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#39d0c8" stopOpacity=".28"/><stop offset="100%" stopColor="#39d0c8" stopOpacity="0"/></linearGradient>
        </defs>
        {[0, .25, .5, .75, 1].map((ratio) => {
          const y = pad.top + ratio * (height - pad.top - pad.bottom);
          return <line key={ratio} x1={pad.left} x2={width - pad.right} y1={y} y2={y} className={styles.gridLine}/>;
        })}
        <line x1={pad.left} x2={width - pad.right} y1={computed.y(0)} y2={computed.y(0)} className={styles.zeroLine}/>
        <path d={computed.area} fill="url(#pnl-area)"/>
        <path d={computed.line} className={styles.chartLine}/>
        <line x1={computed.x(activeIndex)} x2={computed.x(activeIndex)} y1={pad.top} y2={height - pad.bottom} className={styles.hoverLine}/>
        <circle cx={computed.x(activeIndex)} cy={computed.y(active.cumulativePnl)} r="5" className={styles.activeDot}/>
        {points.map((point, index) => (
          <rect
            key={point.date}
            x={computed.x(index) - Math.max(5, (width - pad.left - pad.right) / points.length / 2)}
            y={pad.top}
            width={Math.max(10, (width - pad.left - pad.right) / points.length)}
            height={height - pad.top - pad.bottom}
            fill="transparent"
            onPointerEnter={() => setActiveIndex(index)}
            onFocus={() => setActiveIndex(index)}
            tabIndex={0}
            aria-label={`${point.label}: ${formatCurrency(point.cumulativePnl)} cumulative P&L`}
          />
        ))}
        {[0, Math.floor((points.length - 1) / 2), points.length - 1].map((index) => <text key={index} x={computed.x(index)} y={height - 9} textAnchor={index === 0 ? "start" : index === points.length - 1 ? "end" : "middle"} className={styles.axisLabel}>{points[index]?.label}</text>)}
      </svg>
    </div>
  );
}
