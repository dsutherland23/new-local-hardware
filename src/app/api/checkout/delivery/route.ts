import { NextResponse } from "next/server";
import { z } from "zod";
import { query } from "@/lib/db";
import { getOrCreateActiveCart } from "@/lib/cart-server";
import { priceCart } from "@/lib/pricing";

const deliverySchema = z.object({
  fulfilmentMethod: z.enum(["delivery", "pickup"]),
  parish: z.string().optional(),
  community: z.string().optional(),
});

export async function GET() {
  try {
    const zones = await query(
      `SELECT dz.*,
              COALESCE(
                (SELECT json_agg(json_build_object('id', dr.id, 'communityName', dr.community_name, 'feeCents', dr.fee_cents))
                 FROM delivery_rates dr WHERE dr.zone_id = dz.id AND dr.is_active = TRUE),
                '[]'::json
              ) AS community_rates
       FROM delivery_zones dz
       ORDER BY dz.parish ASC`
    );
    return NextResponse.json({ zones: zones.rows });
  } catch (err) {
    console.error("GET /api/checkout/delivery error:", err);
    return NextResponse.json({ error: "Failed to load delivery zones." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = deliverySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid fulfilment parameters." }, { status: 400 });
    }

    const { cartId } = await getOrCreateActiveCart();
    const priced = await priceCart({
      cartId,
      fulfilmentMethod: parsed.data.fulfilmentMethod,
      parish: parsed.data.parish,
      community: parsed.data.community,
    });

    return NextResponse.json(priced);
  } catch (err) {
    console.error("POST /api/checkout/delivery error:", err);
    return NextResponse.json({ error: "Failed to calculate delivery." }, { status: 500 });
  }
}
