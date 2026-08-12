import Decimal from "decimal.js";

Decimal.set({ precision: 40, rounding: Decimal.ROUND_HALF_UP });

export function decimal(value: Decimal.Value): Decimal {
  return new Decimal(value);
}

export function money(value: Decimal.Value): string {
  const amount = decimal(value);
  return amount.isZero() ? "0" : amount.toFixed(Math.max(0, Math.min(8, amount.decimalPlaces())));
}

export function ratio(numerator: Decimal, denominator: Decimal): string | null {
  return denominator.isZero() ? null : money(numerator.div(denominator));
}
