export type PracticeDirection = "Long" | "Short";

export interface PracticeTradeInput {
  direction: PracticeDirection;
  entryPrice: number;
  exitPrice: number;
  notional: number;
  fees: number;
  funding: number;
  accountBalance: number;
  leverage: number;
  stopLoss: number;
  takeProfit: number;
}

export type PracticePlanStatus = "aligned" | "review" | "wait" | "incomplete";

export interface PracticeTradeResult {
  priceMovePercent: number;
  grossPnl: number;
  netPnl: number;
  costDrag: number;
  marginRequired: number;
  plannedLoss: number | null;
  plannedProfit: number | null;
  riskReward: number | null;
  accountRiskPercent: number | null;
  planStatus: PracticePlanStatus;
  planLabel: string;
  planReasons: string[];
}

const finiteNonNegative = (value: number) => Number.isFinite(value) ? Math.max(0, value) : 0;

export function calculatePracticeTrade(input: PracticeTradeInput): PracticeTradeResult {
  const entry = finiteNonNegative(input.entryPrice);
  const exit = finiteNonNegative(input.exitPrice);
  const notional = finiteNonNegative(input.notional);
  const fees = finiteNonNegative(input.fees);
  const funding = Number.isFinite(input.funding) ? input.funding : 0;
  const balance = finiteNonNegative(input.accountBalance);
  const leverage = finiteNonNegative(input.leverage);
  const stop = finiteNonNegative(input.stopLoss);
  const target = finiteNonNegative(input.takeProfit);

  const rawMove = entry > 0 ? (exit - entry) / entry : 0;
  const directionalMove = input.direction === "Long" ? rawMove : -rawMove;
  const grossPnl = notional * directionalMove;
  const marginRequired = leverage > 0 ? notional / leverage : 0;
  const validStop = entry > 0 && stop > 0 && (input.direction === "Long" ? stop < entry : stop > entry);
  const validTarget = entry > 0 && target > 0 && (input.direction === "Long" ? target > entry : target < entry);
  const stopMove = validStop ? Math.abs(stop - entry) / entry : null;
  const targetMove = validTarget ? Math.abs(target - entry) / entry : null;
  const plannedLoss = stopMove === null ? null : notional * stopMove + fees;
  const plannedProfit = targetMove === null ? null : Math.max(0, notional * targetMove - fees);
  const riskReward = plannedLoss && plannedProfit !== null ? plannedProfit / plannedLoss : null;
  const accountRiskPercent = plannedLoss !== null && balance > 0 ? plannedLoss / balance * 100 : null;

  let planStatus: PracticePlanStatus = "aligned";
  let planLabel = "Plan follows the practice rules";
  const planReasons: string[] = [];

  if (!entry || !notional || !balance || !leverage) {
    planStatus = "incomplete";
    planLabel = "Add the missing plan details";
    planReasons.push("Entry, position size, practice balance, and leverage must be greater than zero.");
  } else if (!validStop || !validTarget) {
    planStatus = "wait";
    planLabel = "Wait — define the risk first";
    if (!validStop) planReasons.push(`For a ${input.direction.toLowerCase()}, the stop must be ${input.direction === "Long" ? "below" : "above"} the entry.`);
    if (!validTarget) planReasons.push(`For a ${input.direction.toLowerCase()}, the target must be ${input.direction === "Long" ? "above" : "below"} the entry.`);
  } else if (marginRequired > balance) {
    planStatus = "wait";
    planLabel = "Wait — the position is too large";
    planReasons.push("The estimated margin is larger than the practice account balance.");
  } else {
    if (accountRiskPercent !== null && accountRiskPercent > 2) {
      planStatus = "review";
      planLabel = "Review — account risk is high";
      planReasons.push("The planned loss is above the 2% beginner practice limit. Reduce the position size or tighten a sensible stop.");
    }
    if (riskReward !== null && riskReward < 1.5) {
      planStatus = "review";
      planLabel = "Review — the possible reward is small";
      planReasons.push("The reward-to-risk ratio is below the 1.5 practice threshold.");
    }
    if (planStatus === "aligned") {
      planReasons.push("The stop and target are on the correct sides of entry.");
      planReasons.push("Account risk is at or below 2% and reward-to-risk is at least 1.5.");
    }
  }

  return {
    priceMovePercent: directionalMove * 100,
    grossPnl,
    netPnl: grossPnl - fees + funding,
    costDrag: fees - funding,
    marginRequired,
    plannedLoss,
    plannedProfit,
    riskReward,
    accountRiskPercent,
    planStatus,
    planLabel,
    planReasons,
  };
}

export interface LearningScenario extends PracticeTradeInput {
  id: string;
  title: string;
  level: string;
  lesson: string;
  observation: string;
}

export const learningScenarios: LearningScenario[] = [
  {
    id: "clean-win",
    title: "A planned BTC long",
    level: "Start here",
    direction: "Long",
    entryPrice: 60000,
    exitPrice: 61000,
    notional: 3000,
    fees: 4,
    funding: -1,
    accountBalance: 10000,
    leverage: 2,
    stopLoss: 59400,
    takeProfit: 61500,
    lesson: "A long benefits when price rises, but the plan is made before the result is known.",
    observation: "This plan defines the loss limit and target before measuring the current result.",
  },
  {
    id: "cost-drag",
    title: "A small win eaten by costs",
    level: "Costs",
    direction: "Long",
    entryPrice: 100,
    exitPrice: 100.5,
    notional: 2000,
    fees: 6,
    funding: -2,
    accountBalance: 5000,
    leverage: 2,
    stopLoss: 98,
    takeProfit: 104,
    lesson: "Being correct about direction does not guarantee a useful net profit.",
    observation: "Most of the gross profit disappears after fees and funding.",
  },
  {
    id: "short-loss",
    title: "A short moves the wrong way",
    level: "Direction",
    direction: "Short",
    entryPrice: 200,
    exitPrice: 206,
    notional: 1500,
    fees: 3,
    funding: 1,
    accountBalance: 5000,
    leverage: 3,
    stopLoss: 204,
    takeProfit: 192,
    lesson: "A short loses money when the market rises after entry.",
    observation: "The current price passed the planned stop. In real execution, slippage can make the final loss different.",
  },
];

export const glossary = [
  ["Long", "A position that benefits when the market price rises."],
  ["Short", "A position that benefits when the market price falls."],
  ["Entry price", "The price at which the practice position starts."],
  ["Current / exit price", "The latest price for an open position, or the closing price for a finished one."],
  ["Notional", "The full value of the position controlled, before considering leverage."],
  ["Gross P&L", "The result from price movement before fees and funding."],
  ["Net P&L", "What remains after fees and signed funding are applied."],
  ["Realized P&L", "Profit or loss from positions that have already been closed."],
  ["Unrealized P&L", "The changing result on positions that are still open."],
  ["Fees", "Charges paid when orders execute. This simulator treats the input as total estimated fees."],
  ["Funding", "A periodic perpetual-market payment. Positive means received; negative means paid."],
  ["Leverage", "Using collateral to control a larger notional position. It magnifies account-level gains and losses."],
  ["Margin", "The approximate collateral allocated to the position: notional divided by leverage."],
  ["Stop loss", "A planned exit intended to limit a loss. Execution is not guaranteed at the exact stop price."],
  ["Take profit", "A planned exit price for capturing a gain."],
  ["Account risk", "The planned loss at the stop as a percentage of the practice account balance."],
  ["Reward-to-risk", "Planned profit divided by planned loss. It describes the plan, not the probability of winning."],
  ["Liquidation", "A forced close when collateral can no longer support the position. This first simulator does not estimate liquidation price."],
] as const;
