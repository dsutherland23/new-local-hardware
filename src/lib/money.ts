/**
 * Authoritative JMD Monetary Utilities
 * All monetary amounts are represented in integer minor units (JMD cents: 100 = J$1.00).
 * No floating-point arithmetic is used for totals, taxes, or discounts.
 */

export function toCents(amount: number | string): number {
  if (typeof amount === "number") {
    return Math.round(amount * 100);
  }
  const cleaned = amount.replace(/[^0-9.-]/g, "");
  const [wholePart = "0", fracPart = ""] = cleaned.split(".");
  const sign = cleaned.startsWith("-") ? -1 : 1;
  const whole = Math.abs(parseInt(wholePart || "0", 10)) || 0;
  const frac = parseInt(fracPart.padEnd(2, "0").slice(0, 2), 10) || 0;
  return sign * (whole * 100 + frac);
}

export function formatJMD(cents: number | string | bigint | null | undefined): string {
  const num = Number(cents ?? 0);
  const negative = num < 0;
  const abs = Math.abs(Math.round(num));
  const dollars = Math.floor(abs / 100);
  const remainder = abs % 100;
  const formattedDollars = dollars.toLocaleString("en-JM");
  const formattedCents = remainder.toString().padStart(2, "0");
  return `${negative ? "-" : ""}J$${formattedDollars}.${formattedCents}`;
}

/**
 * Multiply unitPriceCents by a quantity (which may be fractional up to 3 decimals, e.g., 2.5 ft).
 * Converts quantity to integer milli-units (qty * 1000) and rounds half-up.
 */
export function multiplyPriceByQty(unitPriceCents: number, quantity: number): number {
  const qtyMilli = Math.round(quantity * 1000);
  const product = BigInt(Math.round(unitPriceCents)) * BigInt(qtyMilli);
  // Half-up division by 1000
  const result = (product + 500n) / 1000n;
  return Number(result);
}

/**
 * Calculate GCT in integer cents using basis points (1500 bps = 15.00%).
 */
export function calculateTaxCents(
  taxableAmountCents: number,
  rateBps: number,
  taxInclusive: boolean
): number {
  if (taxableAmountCents <= 0 || rateBps <= 0) return 0;
  const amt = BigInt(Math.round(taxableAmountCents));
  const bps = BigInt(rateBps);
  if (taxInclusive) {
    // tax = amount * bps / (10000 + bps)
    const denom = 10000n + bps;
    return Number((amt * bps + denom / 2n) / denom);
  }
  // tax = amount * bps / 10000
  return Number((amt * bps + 5000n) / 10000n);
}

/**
 * Calculate percentage discount in cents where rateBps = 1000 means 10.00%.
 */
export function calculatePercentDiscountCents(
  eligibleAmountCents: number,
  rateBps: number,
  maxDiscountCents?: number | null
): number {
  if (eligibleAmountCents <= 0 || rateBps <= 0) return 0;
  const raw = Number((BigInt(Math.round(eligibleAmountCents)) * BigInt(rateBps) + 5000n) / 10000n);
  const capped = maxDiscountCents != null ? Math.min(raw, maxDiscountCents) : raw;
  return Math.min(capped, eligibleAmountCents);
}

export function clampNonNegative(cents: number): number {
  return cents < 0 ? 0 : Math.round(cents);
}
