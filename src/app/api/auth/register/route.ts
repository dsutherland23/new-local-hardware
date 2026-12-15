import { NextResponse } from "next/server";
import { z } from "zod";
import { queryOne, withTransaction } from "@/lib/db";
import { generateSecureToken, hashPassword, hashToken } from "@/lib/password";
import { createSession } from "@/lib/auth";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { sendTransactionalEmail } from "@/lib/email";
import { getSetting } from "@/lib/settings";

const registerSchema = z.object({
  firstName: z.string().trim().min(1, "First name is required").max(80),
  lastName: z.string().trim().min(1, "Last name is required").max(80),
  email: z.string().trim().email("Valid email address is required").max(160),
  phone: z.string().trim().min(7, "Telephone number is required").max(30),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128),
});

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const rl = checkRateLimit(`register:${ip}`, 10, 15 * 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many registration attempts. Please try again later." },
        { status: 429 }
      );
    }

    const body = await request.json();
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid input" },
        { status: 400 }
      );
    }

    const { firstName, lastName, phone, password } = parsed.data;
    const email = parsed.data.email.toLowerCase();

    const existing = await queryOne<{ id: string }>(
      "SELECT id FROM profiles WHERE LOWER(email) = LOWER($1)",
      [email]
    );
    if (existing) {
      return NextResponse.json(
        { error: "An account with this email address already exists." },
        { status: 409 }
      );
    }

    const verifyToken = generateSecureToken(24);
    const userId = await withTransaction(async (client) => {
      const userRes = await client.query<{ id: string }>(
        `INSERT INTO profiles (email, password_hash, first_name, last_name, phone, email_verified)
         VALUES ($1, $2, $3, $4, $5, FALSE) RETURNING id`,
        [email, hashPassword(password), firstName, lastName, phone]
      );
      const id = userRes.rows[0].id;

      const roleRes = await client.query<{ id: string }>(
        "SELECT id FROM roles WHERE code = 'customer'"
      );
      if (roleRes.rows[0]) {
        await client.query(
          "INSERT INTO user_roles (user_id, role_id) VALUES ($1, $2)",
          [id, roleRes.rows[0].id]
        );
      }

      await client.query(
        `INSERT INTO auth_tokens (user_id, token_hash, token_type, expires_at)
         VALUES ($1, $2, 'email_verification', NOW() + INTERVAL '24 hours')`,
        [id, hashToken(verifyToken)]
      );

      return id;
    });

    await createSession(userId, ip, request.headers.get("user-agent"));

    const storeName = (await getSetting("business_profile")).storeName;
    const verifyUrl = `${process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"}/login?verify=${verifyToken}`;
    await sendTransactionalEmail({
      to: email,
      subject: `Verify your ${storeName} account`,
      template: "email_verification",
      text: `Welcome ${firstName}! Verify your email address: ${verifyUrl}`,
      html: `<p>Welcome ${firstName},</p><p>Please verify your email address by visiting <a href="${verifyUrl}">this verification link</a>.</p>`,
    });

    return NextResponse.json(
      {
        user: { id: userId, email, firstName, lastName, phone, roles: ["customer"] },
        message: "Account created successfully. A verification email has been sent.",
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Register error:", err);
    return NextResponse.json(
      { error: "Unable to complete registration." },
      { status: 500 }
    );
  }
}
