import { NextResponse } from "next/server";
import { z } from "zod";
import { query } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

const addressSchema = z.object({
  label: z.string().trim().min(1).max(40).default("Home"),
  recipientName: z.string().trim().min(1).max(120),
  recipientPhone: z.string().trim().min(7).max(30),
  streetAddress: z.string().trim().min(3).max(200),
  community: z.string().trim().max(100).optional().default(""),
  town: z.string().trim().min(2).max(100),
  parish: z.string().trim().min(2).max(60),
  landmark: z.string().trim().max(160).optional().default(""),
  deliveryInstructions: z.string().trim().max(400).optional().default(""),
  isDefault: z.boolean().optional().default(false),
});

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const res = await query(
    "SELECT * FROM customer_addresses WHERE user_id = $1 ORDER BY is_default DESC, created_at DESC",
    [user.id]
  );
  return NextResponse.json({ addresses: res.rows });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json();
  const parsed = addressSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid address." }, { status: 400 });
  }

  if (parsed.data.isDefault) {
    await query("UPDATE customer_addresses SET is_default = FALSE WHERE user_id = $1", [user.id]);
  }

  const res = await query(
    `INSERT INTO customer_addresses
     (user_id, label, recipient_name, recipient_phone, street_address, community, town, parish, landmark, delivery_instructions, is_default)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
    [
      user.id,
      parsed.data.label,
      parsed.data.recipientName,
      parsed.data.recipientPhone,
      parsed.data.streetAddress,
      parsed.data.community,
      parsed.data.town,
      parsed.data.parish,
      parsed.data.landmark,
      parsed.data.deliveryInstructions,
      parsed.data.isDefault,
    ]
  );

  return NextResponse.json({ address: res.rows[0] }, { status: 201 });
}

export async function DELETE(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Address ID required." }, { status: 400 });
  await query("DELETE FROM customer_addresses WHERE id = $1 AND user_id = $2", [id, user.id]);
  return NextResponse.json({ ok: true });
}
