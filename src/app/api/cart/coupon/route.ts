import { NextResponse } from "next/server";
import { z } from "zod";
import { query } from "@/lib/db";
import { getOrCreateActiveCart } from "@/lib/cart-server";
import { priceCart } from "@/lib/pricing";

const couponSchema = z.object({
  code: z.string().trim().max(64).nullable(),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = couponSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid coupon code." }, { status: 400 });
    }

    const { cartId } = await getOrCreateActiveCart();
    const code = parsed.data.code ? parsed.data.code.toUpperCase() : null;

    await query("UPDATE carts SET coupon_code = $1, updated_at = NOW() WHERE id = $2", [
      code,
      cartId,
    ]);

    const priced = await priceCart({ cartId });

    // If invalid coupon was attempted, clear it from the cart so it doesn't stick
    if (code && priced.couponError) {
      await query("UPDATE carts SET coupon_code = NULL, updated_at = NOW() WHERE id = $1", [cartId]);
      return NextResponse.json({ error: priced.couponError, ...priced }, { status: 400 });
    }

    return NextResponse.json({ cartId, ...priced });
  } catch (err) {
    console.error("POST /api/cart/coupon error:", err);
    return NextResponse.json({ error: "Failed to apply coupon." }, { status: 500 });
  }
}
