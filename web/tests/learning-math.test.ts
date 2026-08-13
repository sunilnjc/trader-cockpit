import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { calculatePracticeTrade, learningScenarios } from "../app/lib/learning-data";

describe("practice trade coach", () => {
  it("explains a profitable long after fees and funding", () => {
    const result = calculatePracticeTrade(learningScenarios[0]);
    assert.equal(result.grossPnl, 50);
    assert.equal(result.netPnl, 45);
    assert.equal(result.costDrag, 5);
    assert.equal(result.planStatus, "aligned");
  });

  it("uses the opposite price direction for a short", () => {
    const result = calculatePracticeTrade(learningScenarios[2]);
    assert.equal(result.grossPnl, -45);
    assert.equal(result.netPnl, -47);
    assert.equal(result.planStatus, "aligned");
  });

  it("asks the learner to wait when the stop and target are invalid", () => {
    const result = calculatePracticeTrade({
      ...learningScenarios[0],
      stopLoss: 61000,
      takeProfit: 59000,
    });
    assert.equal(result.planStatus, "wait");
    assert.match(result.planLabel, /Wait/);
    assert.equal(result.plannedLoss, null);
    assert.equal(result.plannedProfit, null);
  });

  it("flags a paper plan that risks more than two percent of the practice balance", () => {
    const result = calculatePracticeTrade({
      ...learningScenarios[0],
      accountBalance: 1600,
    });
    assert.equal(result.planStatus, "review");
    assert.ok((result.accountRiskPercent ?? 0) > 2);
  });
});
