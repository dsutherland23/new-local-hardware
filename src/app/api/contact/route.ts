import { NextResponse } from "next/server";
import { z } from "zod";
import { query } from "@/lib/db";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

const contactSchema = z.object({
  name: z.string().trim().min(2, "Name is required").max(120),
  email: z.string().trim().email("Valid email is required").max(160),
  phone: z.string().trim().max(30).optional().default(""),
  subject: z.string().trim().min(3, "Subject is required").max(180),
  message: z.string().trim().min(10, "Message must be at least 10 characters").max(4000),
});

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const rl = checkRateLimit(`contact:${ip}`, 5, 15 * 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many enquiries sent. Please try again in a few minutes." },
        { status: 429 }
      );
    }

    const body = await request.json();
    const parsed = contactSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid form input." },
        { status: 400 }
      );
    }

    await query(
      `INSERT INTO contact_messages (name, email, phone, subject, message, ip_address)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [parsed.data.name, parsed.data.email, parsed.data.phone, parsed.data.subject, parsed.data.message, ip]
    );

    return NextResponse.json({
      message: "Thank you for contacting us. Our Kingston team will respond shortly.",
    });
  } catch (err) {
    console.error("POST /api/contact error:", err);
    return NextResponse.json({ error: "Failed to submit enquiry." }, { status: 500 });
  }
}
