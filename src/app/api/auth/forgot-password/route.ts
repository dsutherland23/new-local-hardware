import { NextResponse } from "next/server";
import { z } from "zod";
import { query, queryOne } from "@/lib/db";
import { generateSecureToken, hashPassword, hashToken } from "@/lib/password";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { sendTransactionalEmail } from "@/lib/email";
import { getSetting } from "@/lib/settings";

const forgotSchema = z.object({
  email: z.string().trim().email(),
});

const resetSchema = z.object({
  token: z.string().min(10),
  password: z.string().min(8).max(128),
});

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const rl = checkRateLimit(`forgot:${ip}`, 8, 15 * 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json({ error: "Too many requests. Try again later." }, { status: 429 });
    }

    const body = await request.json();

    // If token & password provided, execute password reset
    if ("token" in body && "password" in body) {
      const parsed = resetSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json({ error: "Invalid reset token or password (min 8 chars)." }, { status: 400 });
      }
      const tokenRow = await queryOne<{ id: string; user_id: string }>(
        `SELECT id, user_id FROM auth_tokens
         WHERE token_hash = $1 AND token_type = 'password_reset' AND used_at IS NULL AND expires_at > NOW()`,
        [hashToken(parsed.data.token)]
      );
      if (!tokenRow) {
        return NextResponse.json({ error: "Reset link is invalid or has expired." }, { status: 400 });
      }
      await query("UPDATE profiles SET password_hash = $1, updated_at = NOW() WHERE id = $2", [
        hashPassword(parsed.data.password),
        tokenRow.user_id,
      ]);
      await query("UPDATE auth_tokens SET used_at = NOW() WHERE id = $1", [tokenRow.id]);
      await query("DELETE FROM sessions WHERE user_id = $1", [tokenRow.user_id]);
      return NextResponse.json({ message: "Password updated successfully. You may now sign in." });
    }

    // Otherwise request a password reset email
    const parsed = forgotSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Valid email address is required." }, { status: 400 });
    }

    const user = await queryOne<{ id: string; email: string; first_name: string }>(
      "SELECT id, email, first_name FROM profiles WHERE LOWER(email) = LOWER($1)",
      [parsed.data.email]
    );

    if (user) {
      const rawToken = generateSecureToken(24);
      await query(
        `INSERT INTO auth_tokens (user_id, token_hash, token_type, expires_at)
         VALUES ($1, $2, 'password_reset', NOW() + INTERVAL '2 hours')`,
        [user.id, hashToken(rawToken)]
      );
      const storeName = (await getSetting("business_profile")).storeName;
      const resetUrl = `${process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"}/forgot-password?token=${rawToken}`;
      await sendTransactionalEmail({
        to: user.email,
        subject: `Reset your ${storeName} password`,
        template: "password_reset",
        text: `Hi ${user.first_name}, reset your password using this link (valid for 2 hours): ${resetUrl}`,
        html: `<p>Hi ${user.first_name},</p><p>Reset your password using <a href="${resetUrl}">this link</a> (valid for 2 hours).</p>`,
      });
    }

    // Always return generic message to prevent email enumeration
    return NextResponse.json({
      message: "If an account exists for that email, a password reset link has been sent.",
    });
  } catch (err) {
    console.error("Password recovery error:", err);
    return NextResponse.json({ error: "Unable to process password reset." }, { status: 500 });
  }
}
