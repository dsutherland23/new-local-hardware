import { NextResponse } from "next/server";
import { z } from "zod";
import { query, queryOne } from "@/lib/db";
import { verifyPassword } from "@/lib/password";
import { createSession, RoleCode } from "@/lib/auth";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { logAudit } from "@/lib/audit";
import { decryptSecret, verifyTotp } from "@/lib/totp";

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
  totp: z.string().max(10).optional(),
});

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const rl = checkRateLimit(`login:${ip}`, 15, 15 * 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many sign-in attempts. Please wait before trying again." },
        { status: 429 }
      );
    }

    const body = await request.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please enter a valid email address and password." },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase();
    const user = await queryOne<{
      id: string;
      email: string;
      password_hash: string;
      first_name: string;
      last_name: string;
      phone: string;
      is_restricted: boolean;
      failed_login_attempts: number;
      locked_until: Date | null;
      roles: RoleCode[] | null;
      mfa_enabled: boolean;
      mfa_secret: string | null;
    }>(
      `SELECT p.*, array_agg(r.code) FILTER (WHERE r.code IS NOT NULL) AS roles
       FROM profiles p
       LEFT JOIN user_roles ur ON ur.user_id = p.id
       LEFT JOIN roles r ON r.id = ur.role_id
       WHERE LOWER(p.email) = LOWER($1)
       GROUP BY p.id`,
      [email]
    );

    if (!user) {
      return NextResponse.json(
        { error: "Invalid email address or password." },
        { status: 401 }
      );
    }

    if (user.is_restricted) {
      return NextResponse.json(
        { error: "This account has been restricted. Please contact the store for assistance." },
        { status: 403 }
      );
    }

    if (user.locked_until && user.locked_until > new Date()) {
      return NextResponse.json(
        { error: "Account temporarily locked due to repeated failed sign-in attempts. Please try again in 15 minutes." },
        { status: 423 }
      );
    }

    const valid = verifyPassword(parsed.data.password, user.password_hash);
    if (!valid) {
      const nextAttempts = user.failed_login_attempts + 1;
      const lockUntil = nextAttempts >= 5 ? new Date(Date.now() + 15 * 60 * 1000) : null;
      await query(
        `UPDATE profiles SET failed_login_attempts = $1, locked_until = $2, updated_at = NOW() WHERE id = $3`,
        [nextAttempts, lockUntil, user.id]
      );
      return NextResponse.json(
        { error: "Invalid email address or password." },
        { status: 401 }
      );
    }

    await query(
      `UPDATE profiles SET failed_login_attempts = 0, locked_until = NULL, updated_at = NOW() WHERE id = $1`,
      [user.id]
    );

    if (user.mfa_enabled && user.mfa_secret) {
      const code = parsed.data.totp?.trim();
      if (!code) {
        return NextResponse.json(
          { error: "Enter the 6-digit code from your authenticator app.", mfaRequired: true },
          { status: 401 }
        );
      }
      if (!verifyTotp(decryptSecret(user.mfa_secret), code)) {
        const attempts = user.failed_login_attempts + 1;
        await query(
          `UPDATE profiles SET failed_login_attempts = $1, locked_until = $2 WHERE id = $3`,
          [attempts, attempts >= 5 ? new Date(Date.now() + 15 * 60 * 1000) : null, user.id]
        );
        return NextResponse.json(
          { error: "Invalid authentication code.", mfaRequired: true },
          { status: 401 }
        );
      }
    }

    await createSession(user.id, ip, request.headers.get("user-agent"));

    const roles = user.roles ?? ["customer"];
    if (roles.some((r) => r !== "customer")) {
      await logAudit({
        actorId: user.id,
        actorEmail: user.email,
        action: "staff_login",
        entityType: "session",
        ipAddress: ip,
      });
    }

    return NextResponse.json({
      user: {
        id: user.id,
        email: user.email,
        firstName: user.first_name,
        lastName: user.last_name,
        phone: user.phone,
        roles,
      },
    });
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json({ error: "Unable to sign in right now." }, { status: 500 });
  }
}
