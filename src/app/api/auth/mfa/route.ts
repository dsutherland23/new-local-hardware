import { NextResponse } from "next/server";
import { z } from "zod";
import { query, queryOne } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { verifyPassword } from "@/lib/password";
import {
  decryptSecret,
  encryptSecret,
  generateTotpSecret,
  totpUri,
  verifyTotp,
} from "@/lib/totp";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { logAudit } from "@/lib/audit";
import { getSetting } from "@/lib/settings";

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("setup") }),
  z.object({ action: z.literal("enable"), code: z.string().min(6).max(8) }),
  z.object({ action: z.literal("disable"), code: z.string().min(6).max(8), password: z.string().min(1) }),
]);

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json({
    mfaEnabled: user.mfaEnabled,
    isStaff: user.roles.some((r) => r !== "customer"),
  });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const rl = checkRateLimit(`mfa:${user.id}:${getClientIp(request)}`, 10, 15 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many attempts. Try again later." }, { status: 429 });
  }

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  const d = parsed.data;

  const row = await queryOne<{ mfa_secret: string | null; mfa_enabled: boolean; password_hash: string }>(
    "SELECT mfa_secret, mfa_enabled, password_hash FROM profiles WHERE id = $1",
    [user.id]
  );
  if (!row) return NextResponse.json({ error: "Account not found." }, { status: 404 });

  if (d.action === "setup") {
    if (row.mfa_enabled) {
      return NextResponse.json({ error: "Two-factor authentication is already enabled." }, { status: 400 });
    }
    const secret = generateTotpSecret();
    await query("UPDATE profiles SET mfa_secret = $1, updated_at = NOW() WHERE id = $2", [
      encryptSecret(secret),
      user.id,
    ]);
    return NextResponse.json({ secret, uri: totpUri(secret, user.email, (await getSetting("business_profile")).storeName) });
  }

  if (d.action === "enable") {
    if (!row.mfa_secret) return NextResponse.json({ error: "Start setup first." }, { status: 400 });
    if (!verifyTotp(decryptSecret(row.mfa_secret), d.code)) {
      return NextResponse.json({ error: "Invalid authentication code." }, { status: 400 });
    }
    await query("UPDATE profiles SET mfa_enabled = TRUE, updated_at = NOW() WHERE id = $1", [user.id]);
    await logAudit({ actorId: user.id, actorEmail: user.email, action: "mfa_enabled", entityType: "profile", entityId: user.id });
    return NextResponse.json({ ok: true, message: "Two-factor authentication enabled." });
  }

  // disable
  if (!row.mfa_enabled || !row.mfa_secret) {
    return NextResponse.json({ error: "Two-factor authentication is not enabled." }, { status: 400 });
  }
  if (!verifyPassword(d.password, row.password_hash) || !verifyTotp(decryptSecret(row.mfa_secret), d.code)) {
    return NextResponse.json({ error: "Password or authentication code is incorrect." }, { status: 400 });
  }
  await query("UPDATE profiles SET mfa_enabled = FALSE, mfa_secret = NULL, updated_at = NOW() WHERE id = $1", [user.id]);
  await logAudit({ actorId: user.id, actorEmail: user.email, action: "mfa_disabled", entityType: "profile", entityId: user.id });
  return NextResponse.json({ ok: true, message: "Two-factor authentication disabled." });
}
