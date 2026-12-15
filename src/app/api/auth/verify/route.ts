import { NextResponse } from "next/server";
import { z } from "zod";
import { queryOne, query } from "@/lib/db";
import { hashToken } from "@/lib/password";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

const schema = z.object({ token: z.string().min(10).max(200) });

export async function POST(request: Request) {
  const rl = checkRateLimit(`verify:${getClientIp(request)}`, 20, 15 * 60 * 1000);
  if (!rl.allowed) return NextResponse.json({ error: "Too many attempts." }, { status: 429 });

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid verification link." }, { status: 400 });

  const row = await queryOne<{ id: string; user_id: string }>(
    `SELECT id, user_id FROM auth_tokens
     WHERE token_hash = $1 AND token_type = 'email_verification' AND used_at IS NULL AND expires_at > NOW()`,
    [hashToken(parsed.data.token)]
  );
  if (!row) {
    return NextResponse.json({ error: "This verification link is invalid or has expired." }, { status: 400 });
  }
  await query("UPDATE profiles SET email_verified = TRUE, updated_at = NOW() WHERE id = $1", [row.user_id]);
  await query("UPDATE auth_tokens SET used_at = NOW() WHERE id = $1", [row.id]);
  return NextResponse.json({ ok: true, message: "Email address verified. Thank you!" });
}
