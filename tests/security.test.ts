import { describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret, generateTotpSecret, verifyTotp } from "@/lib/totp";
import { parseCsv, rowsToObjects, toCsv } from "@/lib/csv";

describe("TOTP (RFC 6238)", () => {
  // RFC 6238 SHA1 test secret "12345678901234567890" => base32 GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ
  const secret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";

  it("accepts the RFC test vector and rejects wrong codes", () => {
    expect(verifyTotp(secret, "287082", 59_000)).toBe(true); // T=59s
    expect(verifyTotp(secret, "000000", 59_000)).toBe(false);
    expect(verifyTotp(secret, "abc123", 59_000)).toBe(false);
  });

  it("encrypts secrets at rest and round-trips", () => {
    const s = generateTotpSecret();
    const enc = encryptSecret(s);
    expect(enc).not.toContain(s);
    expect(decryptSecret(enc)).toBe(s);
  });
});

describe("CSV import/export safety", () => {
  it("neutralises spreadsheet formula injection and escapes quotes", () => {
    const csv = toCsv([{ name: '=HYPERLINK("http://evil")', note: 'a,"b"' }]);
    expect(csv).toContain("\"'=HYPERLINK");
    expect(csv).toContain('"a,""b"""');
  });

  it("parses quoted CSV with embedded commas/newlines", () => {
    const rows = parseCsv('sku,name\r\nA1,"Pipe, 1/2"\r\nA2,"Two\nLines"\r\n');
    const objs = rowsToObjects(rows);
    expect(objs).toHaveLength(2);
    expect(objs[0].name).toBe("Pipe, 1/2");
    expect(objs[1].name).toBe("Two\nLines");
  });
});
