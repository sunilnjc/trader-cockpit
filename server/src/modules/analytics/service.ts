import Decimal from "decimal.js";
import type { AnalysisPeriod, Connection, FundingEntry, Trade } from "../../domain/types";
import type { Repository } from "../../repositories/repository";
import { notFound } from "../../shared/errors";
import { money, ratio } from "../../shared/decimal";
import { stableId } from "../../shared/ids";

type Breakdown = { key: string; label: string; closedTradeCount: number; netRealizedPnl: string; winRatePercent: string | null; fees: string };

export class AnalyticsService {
  constructor(private readonly repository: Repository) {}

  async dashboard(userId: string, connectionId: string, period: AnalysisPeriod) {
    const connection = await this.repository.getConnection(userId, connectionId);
    if (!connection) throw notFound("connection");
    const to = new Date();
    const from = periodFrom(period, to, connection.coverage.from);
    const trades = await this.repository.listTrades(userId, connectionId, { from: from.toISOString(), to: to.toISOString() });
    const funding = await this.repository.listFunding(userId, connectionId, from.toISOString(), to.toISOString());
    const position = await this.repository.getLatestPosition(userId, connectionId);
    const gross = sum(trades.map((t) => t.grossRealizedPnl));
    const fees = sum(trades.map((t) => t.fees));
    const fundingNet = sum(funding.map((f) => f.amount));
    const net = gross.plus(fees).plus(fundingNet);
    const wins = trades.filter((t) => new Decimal(t.grossRealizedPnl).isPositive());
    const losses = trades.filter((t) => new Decimal(t.grossRealizedPnl).isNegative());
    const grossWins = sum(wins.map((t) => t.grossRealizedPnl));
    const grossLosses = sum(losses.map((t) => t.grossRealizedPnl)).abs();
    const series = buildSeries(trades, funding, position?.accountValue ?? null);
    const drawdown = calculateDrawdown(series.map((p) => new Decimal(p.cumulativeNetRealizedPnl)));
    const costsPaid = funding.filter((f) => new Decimal(f.amount).isNegative());
    const fundingReceived = funding.filter((f) => new Decimal(f.amount).isPositive());
    const positiveGross = grossWins;
    const metric = (value: string | null) => ({ value, previousValue: null, changePercent: null });
    const bySymbol = breakdown(trades, (t) => t.symbol, (key) => key);
    const byTimeBucket = breakdown(trades, (t) => timeBucket(new Date(t.closedAt).getUTCHours()), (key) => `${key} UTC`);
    const byDay = breakdown(trades, (t) => ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][new Date(t.closedAt).getUTCDay()], (key) => key);
    const warnings = connection.coverage.limitedBySource ? [{ code: "HISTORY_LIMITED", message: "The exchange may limit older history.", affectedMetrics: ["all"] }] : [];
    return {
      connectionId,
      period: { key: period, from: from.toISOString(), to: to.toISOString(), timezone: "UTC" },
      metrics: {
        grossRealizedPnl: metric(money(gross)), netRealizedPnl: metric(money(net)), fees: metric(money(fees)), funding: metric(money(fundingNet)), rebates: metric("0"),
        winRatePercent: metric(trades.length ? money(new Decimal(wins.length).div(trades.length).mul(100)) : null),
        closedTradeCount: trades.length, winningTradeCount: wins.length, losingTradeCount: losses.length,
        averageWin: wins.length ? money(grossWins.div(wins.length)) : null, averageLoss: losses.length ? money(grossLosses.negated().div(losses.length)) : null,
        profitFactor: ratio(grossWins, grossLosses), maxDrawdownAmount: money(drawdown.amount), maxDrawdownPercent: null
      },
      performanceSeries: series,
      costs: { fees: money(fees), fundingPaid: money(sum(costsPaid.map((f) => f.amount))), fundingReceived: money(sum(fundingReceived.map((f) => f.amount))), rebates: "0", netCost: money(fees.plus(fundingNet)), percentOfPositiveGrossPnl: positiveGross.isZero() ? null : money(fees.plus(fundingNet).abs().div(positiveGross).mul(100)) },
      breakdowns: { bySymbol, byTimeBucket, byDayOfWeek: byDay },
      insights: buildInsights(trades, bySymbol, fees, positiveGross),
      dataQuality: { status: connection.status === "error" ? "partial" : connection.lastSuccessfulSyncAt ? (warnings.length ? "partial" : "complete") : "stale", coverageFrom: connection.coverage.from, coverageTo: connection.coverage.to, limitedBySource: connection.coverage.limitedBySource, lastSuccessfulSyncAt: connection.lastSuccessfulSyncAt, warnings },
      calculatedAt: new Date().toISOString(), calculatorVersion: 1
    };
  }
}

function periodFrom(period: AnalysisPeriod, to: Date, coverageFrom: string | null): Date {
  if (period === "all") return coverageFrom ? new Date(coverageFrom) : new Date(to.getTime() - 90 * 86400000);
  return new Date(to.getTime() - Number.parseInt(period, 10) * 86400000);
}
function sum(values: string[]): Decimal { return values.reduce((total, value) => total.plus(value), new Decimal(0)); }

function buildSeries(trades: Trade[], funding: FundingEntry[], accountEquity: string | null) {
  const days = new Map<string, { value: Decimal; count: number }>();
  for (const trade of trades) { const key = trade.closedAt.slice(0, 10); const day = days.get(key) ?? { value: new Decimal(0), count: 0 }; day.value = day.value.plus(trade.netResult); day.count += 1; days.set(key, day); }
  for (const item of funding) { const key = item.occurredAt.slice(0, 10); const day = days.get(key) ?? { value: new Decimal(0), count: 0 }; day.value = day.value.plus(item.amount); day.count += 1; days.set(key, day); }
  let cumulative = new Decimal(0);
  return [...days.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, day], index, all) => {
    cumulative = cumulative.plus(day.value);
    return { at: `${date}T00:00:00.000Z`, dailyNetRealizedPnl: money(day.value), cumulativeNetRealizedPnl: money(cumulative), accountEquity: index === all.length - 1 ? accountEquity : null, eventCount: day.count, complete: date < new Date().toISOString().slice(0, 10) };
  });
}

function calculateDrawdown(points: Decimal[]): { amount: Decimal } {
  let peak = new Decimal(0); let max = new Decimal(0);
  for (const point of points) { if (point.gt(peak)) peak = point; const value = peak.minus(point); if (value.gt(max)) max = value; }
  return { amount: max };
}

function breakdown(trades: Trade[], keyOf: (trade: Trade) => string, labelOf: (key: string) => string): Breakdown[] {
  const groups = new Map<string, Trade[]>();
  for (const trade of trades) groups.set(keyOf(trade), [...(groups.get(keyOf(trade)) ?? []), trade]);
  return [...groups.entries()].map(([key, values]) => {
    const winners = values.filter((trade) => new Decimal(trade.netResult).isPositive()).length;
    return { key, label: labelOf(key), closedTradeCount: values.length, netRealizedPnl: money(sum(values.map((trade) => trade.netResult))), winRatePercent: values.length ? money(new Decimal(winners).div(values.length).mul(100)) : null, fees: money(sum(values.map((trade) => trade.fees))) };
  }).sort((a, b) => new Decimal(b.netRealizedPnl).comparedTo(a.netRealizedPnl));
}

function timeBucket(hour: number): string { const start = Math.floor(hour / 4) * 4; return `${start}-${start + 4}`; }

function buildInsights(trades: Trade[], bySymbol: Breakdown[], fees: Decimal, positiveGross: Decimal) {
  const insights: Array<Record<string, unknown>> = [];
  if (trades.length >= 5 && !positiveGross.isZero() && fees.abs().div(positiveGross).gte(0.15)) {
    insights.push({ id: stableId("ins", "fee-drag", trades.length, fees.toString()), ruleId: "fee-drag-v1", severity: "important", title: "Fees are consuming a meaningful share of gains", explanation: "Review position sizing and trading frequency; this is an observation, not a trading recommendation.", evidence: { sampleSize: trades.length, values: { fees: money(fees), percentOfGrossWins: money(fees.abs().div(positiveGross).mul(100)) } }, filterQuery: null });
  }
  const best = bySymbol[0];
  if (best && best.closedTradeCount >= 5 && new Decimal(best.netRealizedPnl).isPositive()) {
    insights.push({ id: stableId("ins", "best-symbol", best.key, best.closedTradeCount), ruleId: "best-symbol-v1", severity: "positive", title: `${best.label} is your strongest observed market`, explanation: "This symbol has the highest net realized P&L in the selected period.", evidence: { sampleSize: best.closedTradeCount, values: { netRealizedPnl: best.netRealizedPnl, winRatePercent: best.winRatePercent ?? "0" } }, filterQuery: `symbol=${encodeURIComponent(best.key)}` });
  }
  return insights;
}
