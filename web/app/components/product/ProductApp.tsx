"use client";

import { useEffect, useState } from "react";
import { productApi } from "../../lib/api-client";
import { allSymbols, createMockDashboard, mockConnection, mockTrades } from "../../lib/mock-data";
import { cn, formatCurrency, periodLabel, relativeTime, shortenAddress } from "../../lib/format";
import type { AnalysisPeriod, AppView, BreakdownRow, Connection, ConnectionPreview, DashboardData, DataQualityState, SyncRun, Trade, TradeFilterPreset, TradeFilters } from "../../types/product";
import { AlertIcon, ArrowUpRight, BookIcon, CheckIcon, ChevronDown, CloseIcon, EyeIcon, FilterIcon, GridIcon, LinkIcon, LogoMark, MoreIcon, RefreshIcon, SearchIcon, SparkIcon, TradesIcon, WalletIcon } from "./Icons";
import { LearningLab } from "./LearningLab";
import { PerformanceChart } from "./PerformanceChart";
import { TradeDrawer, TradeTable } from "./TradeTable";
import styles from "./product.module.css";

const periods: AnalysisPeriod[] = ["7d", "30d", "90d", "all"];
const periodShort: Record<AnalysisPeriod, string> = { "7d": "7D", "30d": "30D", "90d": "90D", all: "All" };

export default function ProductApp() {
  const [view, setView] = useState<AppView>("overview");
  const [period, setPeriod] = useState<AnalysisPeriod>("30d");
  const [connection, setConnection] = useState<Connection | null>(productApi.isUsingMocks ? mockConnection : null);
  const [booting, setBooting] = useState(!productApi.isUsingMocks);
  const [dashboard, setDashboard] = useState<DashboardData>(() => createMockDashboard("30d"));
  const [sync, setSync] = useState<SyncRun | null>(null);
  const [selectedTrade, setSelectedTrade] = useState<Trade | null>(null);
  const [tradePreset, setTradePreset] = useState<TradeFilterPreset>({});
  const [qualityOverride, setQualityOverride] = useState<DataQualityState>("complete");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [announcement, setAnnouncement] = useState("");

  useEffect(() => {
    if (productApi.isUsingMocks) return;
    let mounted = true;
    productApi.getConnections()
      .then((connections) => { if (mounted) setConnection(connections[0] ?? null); })
      .catch(() => { if (mounted) setQualityOverride("error"); })
      .finally(() => { if (mounted) setBooting(false); });
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    if (!connection) return;
    let mounted = true;
    productApi.getDashboard(connection.id, period)
      .then((result) => { if (mounted) setDashboard({ ...result, quality: qualityOverride }); })
      .catch(() => { if (mounted) setQualityOverride("error"); });
    return () => { mounted = false; };
  }, [connection, period]);

  useEffect(() => {
    if (!sync || !["queued", "syncing"].includes(sync.status)) return;
    if (!productApi.isUsingMocks) {
      const timer = window.setTimeout(() => {
        void productApi.getSync(sync.id).then((next) => {
          setSync(next);
          if (["succeeded", "partial"].includes(next.status)) {
            setQualityOverride(next.status === "partial" ? "partial" : "complete");
            setAnnouncement(next.status === "partial" ? "Sync completed with incomplete data." : "Sync complete. Dashboard is up to date.");
            setConnection((item) => item ? { ...item, lastSyncedAt: new Date().toISOString() } : item);
          }
          if (next.status === "failed") {
            setQualityOverride("error");
            setAnnouncement("Sync failed. You can retry from the dashboard.");
          }
        });
      }, 1200);
      return () => window.clearTimeout(timer);
    }
    const timer = window.setTimeout(() => {
      setSync((current) => {
        if (!current) return null;
        if (current.status === "queued") return { ...current, status: "syncing", completedSteps: 1, message: "Loading fills" };
        if (current.completedSteps < 2) return { ...current, completedSteps: 2, message: "Calculating analytics" };
        setQualityOverride("complete");
        setAnnouncement("Sync complete. Dashboard is up to date.");
        setConnection((item) => item ? { ...item, lastSyncedAt: new Date().toISOString() } : item);
        return { ...current, status: "succeeded", completedSteps: 3, message: "Sync complete" };
      });
    }, sync.status === "queued" ? 650 : 1000);
    return () => window.clearTimeout(timer);
  }, [sync]);

  async function startSync() {
    if (!connection || sync?.status === "queued" || sync?.status === "syncing") return;
    setQualityOverride("syncing");
    setAnnouncement("Sync queued.");
    setSync(await productApi.startSync(connection.id));
  }

  function navigate(next: AppView, preset?: TradeFilterPreset) {
    setView(next);
    if (preset) setTradePreset(preset);
    setMobileNavOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  if (booting) {
    return <div className={styles.authPage}><div className={styles.connectingState} role="status"><div className={styles.syncOrb}><RefreshIcon size={32}/></div><h1>Opening Trader Cockpit</h1><p>Loading your workspace and connections.</p></div></div>;
  }

  if (!connection) {
    return <Onboarding onConnected={(next) => {
      setConnection(next);
      setAddOpen(false);
      setView("overview");
      setQualityOverride("syncing");
      void productApi.startSync(next.id).then(setSync);
    }} />;
  }

  return (
    <div className={styles.app}>
      <a className={styles.skipLink} href="#main-content">Skip to content</a>
      <div className={styles.srOnly} aria-live="polite">{announcement}</div>
      <aside className={cn(styles.sidebar, mobileNavOpen && styles.sidebarOpen)}>
        <div className={styles.brand}><LogoMark className={styles.logoMark}/><span>Trader Cockpit</span></div>
        <nav className={styles.nav} aria-label="Primary navigation">
          <button className={cn(styles.navItem, view === "overview" && styles.navActive)} onClick={() => navigate("overview")}><GridIcon/><span>Overview</span></button>
          <button className={cn(styles.navItem, view === "learn" && styles.navActive)} onClick={() => navigate("learn")}><BookIcon/><span>Learning Lab</span><em>New</em></button>
          <button className={cn(styles.navItem, view === "trades" && styles.navActive)} onClick={() => navigate("trades")}><TradesIcon/><span>Trades</span><em>{mockTrades.length}</em></button>
          <button className={cn(styles.navItem, view === "connections" && styles.navActive)} onClick={() => navigate("connections")}><LinkIcon/><span>Connections</span></button>
        </nav>
        <div className={styles.sidebarNote}><SparkIcon/><div><strong>Review, don’t react</strong><span>Make decisions from patterns, not single trades.</span></div></div>
        <div className={styles.sidebarUser}><div className={styles.avatar}>SN</div><div><strong>Sunil</strong><span>Personal workspace</span></div><MoreIcon/></div>
      </aside>

      {mobileNavOpen && <button className={styles.mobileOverlay} aria-label="Close navigation" onClick={() => setMobileNavOpen(false)}/>} 

      <div className={styles.mainColumn}>
        <header className={styles.topbar}>
          <button className={styles.mobileMenu} onClick={() => setMobileNavOpen(true)} aria-label="Open navigation"><span/><span/><span/></button>
          <button className={styles.connectionPicker} onClick={() => navigate("connections")}><span className={styles.exchangeDot}>H</span><span><small>Reviewing</small><strong>{connection.label}</strong></span><ChevronDown/></button>
          <div className={styles.topbarRight}>
            {productApi.isUsingMocks && <label className={styles.demoState}><span>Demo state</span><select value={qualityOverride} onChange={(event) => setQualityOverride(event.target.value as DataQualityState)}><option value="complete">Complete</option><option value="syncing">Syncing</option><option value="partial">Partial history</option><option value="stale">Stale data</option><option value="error">Backend offline</option><option value="empty">Empty wallet</option></select></label>}
            <span className={styles.lastSync} suppressHydrationWarning><i/>Updated {relativeTime(connection.lastSyncedAt)}</span>
            <button className={styles.syncButton} onClick={startSync} disabled={sync?.status === "queued" || sync?.status === "syncing"}><RefreshIcon className={cn((sync?.status === "queued" || sync?.status === "syncing") && styles.spinning)}/>{sync?.status === "queued" ? "Queued" : sync?.status === "syncing" ? `Syncing ${sync.completedSteps}/${sync.totalSteps}` : sync?.status === "failed" ? "Retry sync" : "Sync"}</button>
            <button className={styles.avatarButton} aria-label="Open profile menu">SN</button>
          </div>
        </header>

        <main id="main-content" className={styles.main}>
          {view === "overview" && <Dashboard dashboard={dashboard} period={period} setPeriod={setPeriod} quality={qualityOverride} onSync={startSync} onSelectTrade={setSelectedTrade} onReviewTrades={(preset) => navigate("trades", preset)} />}
          {view === "learn" && <LearningLab />}
          {view === "trades" && <TradesPage connectionId={connection.id} preset={tradePreset} onSelectTrade={setSelectedTrade}/>} 
          {view === "connections" && <ConnectionsPage connection={connection} onSync={startSync} onAdd={() => setAddOpen(true)} onRemove={async () => { await productApi.removeConnection(connection.id); setConnection(null); }}/>} 
        </main>
      </div>
      <TradeDrawer trade={selectedTrade} onClose={() => setSelectedTrade(null)}/>
      {addOpen && <ConnectionModal onClose={() => setAddOpen(false)} onConnected={(next) => {
        setConnection(next);
        setAddOpen(false);
        navigate("overview");
        setQualityOverride("syncing");
        void productApi.startSync(next.id).then(setSync);
      }}/>} 
    </div>
  );
}

function Dashboard({ dashboard, period, setPeriod, quality, onSync, onSelectTrade, onReviewTrades }: { dashboard: DashboardData; period: AnalysisPeriod; setPeriod: (p: AnalysisPeriod) => void; quality: DataQualityState; onSync: () => void; onSelectTrade: (trade: Trade) => void; onReviewTrades: (preset: TradeFilterPreset) => void }) {
  const [breakdown, setBreakdown] = useState<"symbol" | "time" | "day">("symbol");
  const [chartMode, setChartMode] = useState<"pnl" | "equity">("pnl");
  if (quality === "empty") return <EmptyDashboard onSync={onSync}/>;
  return (
    <>
      <div className={styles.pageHeader}>
        <div><span className={styles.eyebrow}>Performance intelligence</span><h1>Trading review</h1><p>See what is helping—or quietly hurting—your results.</p></div>
        <PeriodPicker period={period} setPeriod={setPeriod}/>
      </div>
      <QualityBanner quality={quality} onRetry={onSync}/>
      <section className={styles.kpiGrid} aria-label={`${periodLabel(period)} key metrics`}>
        {dashboard.metrics.map((metric) => <article className={styles.kpiCard} key={metric.id}><div className={styles.kpiLabel}><span>{metric.label}</span>{metric.help && <span className={styles.help} title={metric.help}>?</span>}</div><strong className={metric.direction === "negative" ? styles.negativeText : metric.direction === "positive" ? styles.positiveText : ""}>{metric.value}</strong><span className={styles.kpiDetail}>{metric.detail}</span>{metric.comparison && <span className={cn(styles.comparison, metric.direction === "positive" ? styles.comparisonGood : styles.comparisonBad)}>{metric.direction === "positive" ? "↗" : "↘"} {metric.comparison}</span>}</article>)}
      </section>

      <section className={styles.twoColumnWide}>
        <article className={cn(styles.card, styles.performanceCard)}>
          <div className={styles.cardHeader}><div><span className={styles.cardKicker}>Your trajectory</span><h2>Performance over time</h2></div><div className={styles.miniTabs}><button className={chartMode === "pnl" ? styles.miniTabActive : ""} onClick={() => setChartMode("pnl")}>Net P&L</button><button className={chartMode === "equity" ? styles.miniTabActive : ""} onClick={() => setChartMode("equity")}>Equity</button></div></div>
          {chartMode === "pnl" ? <PerformanceChart points={dashboard.chart}/> : <EquityPlaceholder points={dashboard.chart}/>} 
          <div className={styles.chartSummary}><div><i className={styles.legendTeal}/><span>Cumulative net realized P&L</span></div><span>After fees and funding · USD</span></div>
        </article>
        <CostBreakdown costs={dashboard.costs}/>
      </section>

      <section className={styles.sectionBlock}>
        <div className={styles.sectionHeader}><div><span className={styles.sectionKicker}><SparkIcon size={16}/> Pattern review</span><h2>What deserves your attention</h2></div><span className={styles.sectionNote}>Based on {periodLabel(period).toLowerCase()} of closed trades</span></div>
        <div className={styles.insightGrid}>{dashboard.insights.map((insight) => <article key={insight.id} className={cn(styles.insightCard, insight.severity === "Important" ? styles.insightImportant : insight.severity === "Positive pattern" ? styles.insightPositive : styles.insightWatch)}><span className={styles.severity}>{insight.severity === "Important" ? "!" : insight.severity === "Positive pattern" ? "✓" : "◉"} {insight.severity}</span><h3>{insight.title}</h3><p>{insight.finding}</p><div className={styles.evidence}>{insight.evidence}</div><button onClick={() => onReviewTrades(insight.filter ?? {})}>Review trades <ArrowUpRight/></button></article>)}</div>
      </section>

      <section className={styles.twoColumnBalanced}>
        <article className={styles.card}>
          <div className={styles.cardHeaderStack}><div><span className={styles.cardKicker}>Where results come from</span><h2>Performance breakdown</h2></div><div className={styles.miniTabs}>{(["symbol", "time", "day"] as const).map((tab) => <button key={tab} className={breakdown === tab ? styles.miniTabActive : ""} onClick={() => setBreakdown(tab)}>{tab === "symbol" ? "Symbol" : tab === "time" ? "Time of day" : "Day"}</button>)}</div></div>
          <BreakdownTable rows={dashboard.breakdown[breakdown]}/>
        </article>
        <article className={styles.card}>
          <div className={styles.cardHeader}><div><span className={styles.cardKicker}>Most recent</span><h2>Closed trades</h2></div><button className={styles.textButton} onClick={() => onReviewTrades({})}>View all <ArrowUpRight/></button></div>
          <div className={styles.compactTrades}>{dashboard.recentTrades.slice(0, 5).map((trade) => <button key={trade.id} onClick={() => onSelectTrade(trade)}><span className={styles.symbolBadge}>{trade.symbol}</span><span><strong>{trade.side}</strong><small>{new Date(trade.closedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}</small></span><span className={trade.netResult >= 0 ? styles.positiveText : styles.negativeText}><strong>{formatCurrency(trade.netResult)}</strong><small>{trade.result}</small></span><ArrowUpRight/></button>)}</div>
        </article>
      </section>
    </>
  );
}

function PeriodPicker({ period, setPeriod }: { period: AnalysisPeriod; setPeriod: (period: AnalysisPeriod) => void }) {
  return <div className={styles.periodPicker} aria-label="Analysis period">{periods.map((item) => <button key={item} className={period === item ? styles.periodActive : ""} onClick={() => setPeriod(item)} aria-pressed={period === item}>{periodShort[item]}</button>)}</div>;
}

function QualityBanner({ quality, onRetry }: { quality: DataQualityState; onRetry: () => void }) {
  if (quality === "complete") return null;
  const content = {
    partial: ["Partial history", "Funding data could not be fully loaded. Net P&L may be overstated.", "Retry sync"],
    stale: ["Data may be stale", "The last successful sync was more than 24 hours ago.", "Sync now"],
    syncing: ["Refreshing your review", "Loading fills, funding and account snapshots. Existing metrics remain visible.", "Syncing"],
    error: ["Showing the last saved review", "The analytics service is temporarily unavailable. Your cached results are safe.", "Try again"],
  }[quality as Exclude<DataQualityState, "complete" | "empty">];
  if (!content) return null;
  return <div className={cn(styles.qualityBanner, quality === "error" && styles.errorBanner)} role="status"><AlertIcon/><div><strong>{content[0]}</strong><span>{content[1]}</span></div><button onClick={onRetry} disabled={quality === "syncing"}>{quality === "syncing" && <span className={styles.dotLoader}/>} {content[2]}</button></div>;
}

function CostBreakdown({ costs }: { costs: DashboardData["costs"] }) {
  const total = costs.reduce((sum, item) => sum + item.value, 0);
  const absolute = costs.reduce((sum, item) => sum + Math.abs(item.value), 0);
  return <article className={cn(styles.card, styles.costCard)}><div className={styles.cardHeader}><div><span className={styles.cardKicker}>Cost of execution</span><h2>Trading costs</h2></div><span className={styles.costTotal}>{formatCurrency(total)}<small>net drag</small></span></div><div className={styles.costBar} aria-hidden="true">{costs.map((cost) => <span key={cost.label} className={cost.tone === "positive" ? styles.costPositive : cost.label.includes("Funding") ? styles.costFunding : styles.costFees} style={{ width: `${Math.max(8, Math.abs(cost.value) / absolute * 100)}%` }}/>)}</div><div className={styles.costRows}>{costs.map((cost) => <div key={cost.label}><span><i className={cost.tone === "positive" ? styles.costPositive : cost.label.includes("Funding") ? styles.costFunding : styles.costFees}/>{cost.label}</span><strong className={cost.value > 0 ? styles.positiveText : ""}>{formatCurrency(cost.value)}</strong></div>)}</div><div className={styles.costCallout}><EyeIcon/><span>Costs consumed <strong>16.7%</strong> of positive gross P&L this period.</span></div></article>;
}

function BreakdownTable({ rows }: { rows: BreakdownRow[] }) {
  const max = Math.max(...rows.map((row) => Math.abs(row.netPnl)));
  return <div className={styles.breakdownList}><div className={styles.breakdownHead}><span>Group</span><span>Net P&L</span><span>Win rate</span></div>{rows.map((row) => <div className={styles.breakdownRow} key={row.group}><span><strong>{row.group}</strong><small>{row.closedTrades} trades · {formatCurrency(-row.fees, 0)} fees</small></span><span><strong className={row.netPnl >= 0 ? styles.positiveText : styles.negativeText}>{formatCurrency(row.netPnl, 0)}</strong><i className={row.netPnl >= 0 ? styles.barPositive : styles.barNegative} style={{ width: `${Math.max(8, Math.abs(row.netPnl) / max * 100)}%` }}/></span><span>{row.winRate.toFixed(0)}%</span></div>)}</div>;
}

function EquityPlaceholder({ points }: { points: DashboardData["chart"] }) {
  return <div className={styles.equityView}><div className={styles.equityValue}><span>Current account equity</span><strong>{formatCurrency(points.at(-1)?.equity ?? 0)}</strong><small>Includes open-position movement</small></div><div className={styles.equityBars}>{points.slice(-14).map((point) => <span key={point.date} style={{ height: `${42 + ((point.equity - 45000) / 3000) * 42}%` }} title={`${point.label}: ${formatCurrency(point.equity)}`}/>)}</div></div>;
}

function EmptyDashboard({ onSync }: { onSync: () => void }) {
  return <div className={styles.emptyDashboard}><div className={styles.emptyWalletVisual}><WalletIcon size={38}/><span/><span/></div><span className={styles.eyebrow}>No trading activity yet</span><h1>This wallet is quiet</h1><p>We connected successfully, but did not find closed trades in the available Hyperliquid history.</p><div><button className={styles.primaryButton} onClick={onSync}><RefreshIcon/> Check again</button><button className={styles.secondaryButton}>Change wallet</button></div><small>Open positions are kept separate and will not appear as closed performance.</small></div>;
}

function TradesPage({ connectionId, preset, onSelectTrade }: { connectionId: string; preset: TradeFilterPreset; onSelectTrade: (trade: Trade) => void }) {
  const [filters, setFilters] = useState<TradeFilters>({ query: "", dateRange: "30d", side: preset.side ?? "All", result: preset.result ?? "All", symbol: preset.symbol ?? [], context: preset.context });
  const [trades, setTrades] = useState(mockTrades);
  const [loading, setLoading] = useState(true);
  useEffect(() => { let mounted = true; productApi.getTrades(connectionId, filters).then((result) => { if (mounted) setTrades(result); }).finally(() => { if (mounted) setLoading(false); }); return () => { mounted = false; }; }, [connectionId, filters]);
  const clear = () => setFilters({ query: "", dateRange: "30d", side: "All", result: "All", symbol: [], context: undefined });
  return <>
    <div className={styles.pageHeader}><div><span className={styles.eyebrow}>Trade explorer</span><h1>Closed trades</h1><p>Trace every result back to its fills, fees and funding.</p></div><button className={styles.exportButton}>Export CSV <ArrowUpRight/></button></div>
    {filters.context && <div className={styles.contextBanner}><SparkIcon/><span>Showing evidence for <strong>{filters.context}</strong></span><button onClick={() => setFilters((current) => ({ ...current, context: undefined }))}><CloseIcon/></button></div>}
    <section className={styles.card}>
      <div className={styles.filterBar}>
        <label className={styles.searchInput}><SearchIcon/><input value={filters.query} onChange={(event) => setFilters((current) => ({ ...current, query: event.target.value }))} placeholder="Search symbol"/><span className={styles.keyHint}>⌘K</span></label>
        <label className={styles.filterSelect}><span>Period</span><select value={filters.dateRange} onChange={(event) => setFilters((current) => ({ ...current, dateRange: event.target.value as TradeFilters["dateRange"] }))}><option value="7d">Last 7 days</option><option value="30d">Last 30 days</option><option value="90d">Last 90 days</option><option value="all">All time</option></select><ChevronDown/></label>
        <label className={styles.filterSelect}><span>Side</span><select value={filters.side} onChange={(event) => setFilters((current) => ({ ...current, side: event.target.value as TradeFilters["side"] }))}><option>All</option><option>Long</option><option>Short</option></select><ChevronDown/></label>
        <label className={styles.filterSelect}><span>Result</span><select value={filters.result} onChange={(event) => setFilters((current) => ({ ...current, result: event.target.value as TradeFilters["result"] }))}><option>All</option><option>Win</option><option>Loss</option><option>Breakeven</option></select><ChevronDown/></label>
        <div className={styles.symbolFilter}><FilterIcon/><select aria-label="Filter symbol" value="" onChange={(event) => { if (event.target.value && !filters.symbol?.includes(event.target.value)) setFilters((current) => ({ ...current, symbol: [...(current.symbol ?? []), event.target.value] })); }}><option value="">Add symbol</option>{allSymbols.map((symbol) => <option value={symbol} key={symbol}>{symbol}</option>)}</select></div>
      </div>
      {(filters.symbol?.length || filters.query || filters.side !== "All" || filters.result !== "All") && <div className={styles.activeFilters}>{filters.symbol?.map((symbol) => <button key={symbol} onClick={() => setFilters((current) => ({ ...current, symbol: current.symbol?.filter((item) => item !== symbol) }))}>{symbol} <CloseIcon size={13}/></button>)}<button className={styles.clearFilters} onClick={clear}>Clear all</button></div>}
      <div className={styles.tableMeta}><span><strong>{trades.length}</strong> closed trades</span><span>{loading ? "Updating…" : "Sorted by most recent"}</span></div>
      <div className={cn(loading && styles.softLoading)}><TradeTable trades={trades} onSelect={onSelectTrade}/></div>
      <div className={styles.tableFooter}><span>Showing {trades.length} of {trades.length} trades</span><button disabled>All trades loaded</button></div>
    </section>
  </>;
}

function ConnectionsPage({ connection, onSync, onAdd, onRemove }: { connection: Connection; onSync: () => void; onAdd: () => void; onRemove: () => void }) {
  const [confirmRemove, setConfirmRemove] = useState(false);
  return <>
    <div className={styles.pageHeader}><div><span className={styles.eyebrow}>Data sources</span><h1>Connections</h1><p>Manage the read-only accounts that power your review.</p></div><button className={styles.primaryButton} onClick={onAdd}>+ Add wallet</button></div>
    <div className={styles.trustBanner}><EyeIcon/><div><strong>Analytics only, by design</strong><span>Trader Cockpit never asks for trading or withdrawal permissions. Hyperliquid activity is read from public wallet data.</span></div></div>
    <section className={styles.connectionGrid}>
      <article className={styles.connectionCard}>
        <div className={styles.connectionTop}><span className={styles.exchangeLogo}>H</span><div><span className={styles.statusPill}><i/> {connection.status}</span><h2>{connection.label}</h2><code>{shortenAddress(connection.walletAddress)}</code></div><button className={styles.iconButtonLarge}><MoreIcon/></button></div>
        <div className={styles.connectionStats}><div><span>Account value</span><strong>${connection.accountValue}</strong></div><div><span>Imported events</span><strong>{connection.importedEvents.toLocaleString()}</strong></div><div><span>Open positions</span><strong>{connection.openPositions}</strong></div></div>
        <div className={styles.connectionSync}><span><CheckIcon/><span><strong>Last sync completed</strong><small suppressHydrationWarning>{relativeTime(connection.lastSyncedAt)} · Latest activity {relativeTime(connection.lastActivityAt)}</small></span></span><button className={styles.secondaryButton} onClick={onSync}><RefreshIcon/> Sync now</button></div>
        <div className={styles.connectionActions}><button>Rename</button><button onClick={() => setConfirmRemove(true)} className={styles.dangerButton}>Remove</button></div>
      </article>
      <button className={styles.addConnectionCard} onClick={onAdd}><span>+</span><strong>Add another wallet</strong><small>Connect a public Hyperliquid address</small></button>
    </section>
    {confirmRemove && <div className={styles.modalBackdrop}><div className={styles.confirmDialog} role="alertdialog" aria-modal="true"><span className={styles.dangerIcon}><AlertIcon/></span><h2>Remove {connection.label}?</h2><p>This removes imported analytics from your account. It does not affect the wallet or exchange.</p><div><button className={styles.secondaryButton} onClick={() => setConfirmRemove(false)}>Cancel</button><button className={styles.removeButton} onClick={onRemove}>Remove connection</button></div></div></div>}
  </>;
}

function Onboarding({ onConnected }: { onConnected: (connection: Connection) => void }) {
  const [signedIn, setSignedIn] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  if (!signedIn) return <div className={styles.authPage}><div className={styles.authBrand}><LogoMark/><span>Trader Cockpit</span></div><main className={styles.authCard}><span className={styles.authGlow}/><div className={styles.authIcon}><SparkIcon size={28}/></div><span className={styles.eyebrow}>Your trading, made clear</span><h1>Understand what is helping—or hurting—your trading.</h1><p>Turn exchange history into an honest review of performance, costs and patterns.</p><button className={styles.googleButton} disabled={signingIn} onClick={() => { setSigningIn(true); window.setTimeout(() => setSignedIn(true), 700); }}><span>G</span>{signingIn ? "Signing in…" : "Continue with Google"}</button><div className={styles.authTrust}><EyeIcon/><span><strong>Read-only analytics.</strong> We never ask for trading or withdrawal permission.</span></div><small>By continuing, you agree to our Terms and Privacy Policy.</small></main><div className={styles.authAside}><blockquote>“For the first time I can see the habits behind the P&L, not just another chart.”</blockquote><span><strong>Built for reflective traders</strong><small>Not faster reactions. Better decisions.</small></span></div></div>;
  return <div className={styles.onboardingPage}><div className={styles.authBrand}><LogoMark/><span>Trader Cockpit</span></div><div className={styles.onboardingLayout}><aside><span>01</span><strong>Connect wallet</strong><span>02</span><small>First sync</small><span>03</span><small>Your review</small></aside><ConnectionForm onConnected={onConnected}/></div></div>;
}

function ConnectionModal({ onClose, onConnected }: { onClose: () => void; onConnected: (connection: Connection) => void }) {
  return <div className={styles.modalBackdrop} role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><div className={styles.connectionModal} role="dialog" aria-modal="true" aria-labelledby="connect-title"><button className={styles.modalClose} onClick={onClose} aria-label="Close"><CloseIcon/></button><ConnectionForm onConnected={onConnected} titleId="connect-title"/></div></div>;
}

function ConnectionForm({ onConnected, titleId }: { onConnected: (connection: Connection) => void; titleId?: string }) {
  const [wallet, setWallet] = useState("");
  const [label, setLabel] = useState("Main perps");
  const [preview, setPreview] = useState<ConnectionPreview | null>(null);
  const [step, setStep] = useState<"input" | "preview" | "syncing">("input");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const isValid = /^0x[a-fA-F0-9]{40}$/.test(wallet.trim());
  async function loadPreview() { if (!isValid) { setError("Enter a valid 0x wallet address with 40 hexadecimal characters."); return; } setError(""); setBusy(true); try { setPreview(await productApi.previewHyperliquid(wallet.trim())); setStep("preview"); } catch { setError("We could not reach Hyperliquid. Check the address and try again."); } finally { setBusy(false); } }
  async function connect() { if (!preview) return; setBusy(true); setStep("syncing"); const next = await productApi.createHyperliquid(preview.walletAddress, label.trim() || "Hyperliquid"); window.setTimeout(() => onConnected(next), 900); }
  return <main className={styles.connectionForm}>
    {step === "input" && <><span className={styles.eyebrow}>Step 1 of 3</span><h1 id={titleId}>Connect Hyperliquid</h1><p>Paste a public wallet address to turn its trading history into a private performance review.</p><div className={styles.publicNotice}><EyeIcon/><span><strong>No keys required.</strong> Anyone with this address can view its public Hyperliquid activity. Adding it does not prove ownership.</span></div><label className={styles.field}><span>Wallet address <em>Required</em></span><div><WalletIcon/><input value={wallet} onChange={(event) => { setWallet(event.target.value); setError(""); }} placeholder="0x…" spellCheck={false}/></div>{error && <small className={styles.fieldError}><AlertIcon size={14}/>{error}</small>}</label><label className={styles.field}><span>Label <em>Optional</em></span><div><input value={label} onChange={(event) => setLabel(event.target.value.slice(0, 40))} placeholder="Hyperliquid"/><small>{label.length}/40</small></div></label><button className={styles.primaryButtonLarge} onClick={loadPreview} disabled={busy}>{busy ? <><span className={styles.dotLoader}/> Checking wallet…</> : <>Preview wallet <ArrowUpRight/></>}</button><div className={styles.securityFoot}><CheckIcon/><span>Read-only public data</span><CheckIcon/><span>No trading access</span></div></>}
    {step === "preview" && preview && <><span className={styles.eyebrow}>Wallet found</span><h1>Is this the right account?</h1><p>Review the public account snapshot before adding it to your workspace.</p><div className={styles.previewCard}><div className={styles.previewHead}><span className={styles.exchangeLogo}>H</span><div><strong>{label || "Hyperliquid"}</strong><code>{shortenAddress(preview.walletAddress)}</code></div><span className={styles.verified}><CheckIcon/> Activity found</span></div><div className={styles.previewStats}><div><span>Account value</span><strong>{preview.accountValue}</strong></div><div><span>Open positions</span><strong>{preview.openPositions}</strong></div><div><span>Recent activity</span><strong suppressHydrationWarning>{relativeTime(preview.lastActivityAt)}</strong></div></div></div><div className={styles.formActions}><button className={styles.secondaryButton} onClick={() => setStep("input")}>Back</button><button className={styles.primaryButton} onClick={connect} disabled={busy}>Connect & sync <ArrowUpRight/></button></div></>}
    {step === "syncing" && <div className={styles.connectingState}><div className={styles.syncOrb}><RefreshIcon size={32}/><span/></div><span className={styles.eyebrow}>Connection secured</span><h1>Building your first review</h1><p>Loading fills, funding and account snapshots. This usually takes less than a minute.</p><div className={styles.syncSteps}><span className={styles.stepDone}><CheckIcon/> Wallet connected</span><span className={styles.stepActive}><i/> Importing trade history</span><span><i/> Calculating analytics</span></div></div>}
  </main>;
}
