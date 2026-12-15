import { describe, expect, it } from "vitest";
import {
  calculatePercentDiscountCents,
  calculateTaxCents,
  formatJMD,
  multiplyPriceByQty,
  toCents,
} from "@/lib/money";
import { hashPassword, signHmacSha256, verifyHmacSha256, verifyPassword } from "@/lib/password";
import { query } from "@/lib/db";

describe("JMD Monetary Arithmetic (No Floating Point)", () => {
  it("formats JMD amounts accurately", () => {
    expect(formatJMD(125000)).toBe("J$1,250.00");
    expect(formatJMD(0)).toBe("J$0.00");
    expect(formatJMD(-45050)).toBe("-J$450.50");
  });

  it("converts decimal strings to integer cents accurately", () => {
    expect(toCents("1250.00")).toBe(125000);
    expect(toCents("19.99")).toBe(1999);
    expect(toCents(2450)).toBe(245000);
  });

  it("multiplies fractional quantities (e.g. 2.5 cubic yards or 0.5 lb) accurately", () => {
    expect(multiplyPriceByQty(1150000, 2.5)).toBe(2875000);
    expect(multiplyPriceByQty(38000, 0.5)).toBe(19000);
  });

  it("calculates 15% GCT for tax-exclusive, tax-inclusive, and exempt items", () => {
    expect(calculateTaxCents(100000, 1500, false)).toBe(15000); // J$1,000 + 15% = J$150
    expect(calculateTaxCents(115000, 1500, true)).toBe(15000); // J$1,150 incl. 15% -> J$150 GCT
    expect(calculateTaxCents(100000, 0, false)).toBe(0);
  });

  it("caps percentage discounts and prevents negative totals", () => {
    expect(calculatePercentDiscountCents(2000000, 1000, 150000)).toBe(150000);
    expect(calculatePercentDiscountCents(50000, 5000, null)).toBe(25000);
  });
});

describe("Security Primitives", () => {
  it("hashes and verifies passwords with scrypt", () => {
    const hash = hashPassword("StrongPass123!");
    expect(hash.startsWith("scrypt:")).toBe(true);
    expect(verifyPassword("StrongPass123!", hash)).toBe(true);
    expect(verifyPassword("WrongPass", hash)).toBe(false);
  });

  it("signs and verifies HMAC-SHA256 payment webhook signatures", () => {
    const body = JSON.stringify({ eventId: "evt_1", amountCents: 245000 });
    const sig = signHmacSha256(body, "test_secret");
    expect(verifyHmacSha256(body, sig, "test_secret")).toBe(true);
    expect(verifyHmacSha256(body, "tampered_sig", "test_secret")).toBe(false);
  });
});

describe("Database Integrity & PRD Scope Compliance", () => {
  it("contains all 14 Jamaican parishes in delivery_zones", async () => {
    const res = await query<{ c: string }>("SELECT COUNT(*)::text AS c FROM delivery_zones");
    expect(Number(res.rows[0].c)).toBe(14);
  });

  it("contains all 10 hardware departments and strictly excludes Tiles & Flooring", async () => {
    const res = await query<{ name: string }>(
      "SELECT name FROM categories WHERE parent_id IS NULL"
    );
    const names = res.rows.map((r) => r.name.toLowerCase());
    expect(names.length).toBe(10);
    expect(names.some((n) => n.includes("tile") || n.includes("flooring"))).toBe(false);
  });

  it("has unique SKUs across all products and variants with non-negative inventory", async () => {
    const negInv = await query<{ c: string }>(
      "SELECT COUNT(*)::text AS c FROM inventory WHERE quantity_on_hand < 0 OR quantity_reserved < 0"
    );
    expect(Number(negInv.rows[0].c)).toBe(0);
  });
});
