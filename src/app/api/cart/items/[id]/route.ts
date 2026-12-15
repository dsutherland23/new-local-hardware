import { NextResponse } from "next/server";
import { z } from "zod";
import { query, queryOne } from "@/lib/db";
import { getOrCreateActiveCart } from "@/lib/cart-server";
import { getAvailableStock } from "@/lib/inventory";
import { priceCart } from "@/lib/pricing";

const patchSchema = z.object({
  quantity: z.number().positive(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Quantity must be greater than zero." }, { status: 400 });
    }

    const { cartId } = await getOrCreateActiveCart();
    const item = await queryOne<{
      id: string;
      product_id: string;
      variant_id: string | null;
      min_purchase_qty: string;
      max_purchase_qty: string | null;
    }>(
      `SELECT ci.id, ci.product_id, ci.variant_id, p.min_purchase_qty, p.max_purchase_qty
       FROM cart_items ci JOIN products p ON p.id = ci.product_id
       WHERE ci.id = $1 AND ci.cart_id = $2`,
      [id, cartId]
    );
    if (!item) {
      return NextResponse.json({ error: "Cart item not found." }, { status: 404 });
    }

    const qty = parsed.data.quantity;
    const minQty = Number(item.min_purchase_qty);
    const maxQty = item.max_purchase_qty != null ? Number(item.max_purchase_qty) : null;
    if (qty < minQty) {
      return NextResponse.json({ error: `Minimum quantity is ${minQty}.` }, { status: 400 });
    }
    if (maxQty != null && qty > maxQty) {
      return NextResponse.json({ error: `Maximum quantity is ${maxQty}.` }, { status: 400 });
    }

    const stock = await getAvailableStock(item.product_id, item.variant_id);
    if (!stock || stock.available < qty) {
      return NextResponse.json(
        { error: `Only ${stock?.available ?? 0} available in stock.` },
        { status: 409 }
      );
    }

    await query("UPDATE cart_items SET quantity = $1, updated_at = NOW() WHERE id = $2", [qty, id]);
    const priced = await priceCart({ cartId });
    return NextResponse.json({ cartId, ...priced });
  } catch (err) {
    console.error("PATCH /api/cart/items/[id] error:", err);
    return NextResponse.json({ error: "Failed to update cart item." }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const { cartId } = await getOrCreateActiveCart();
    await query("DELETE FROM cart_items WHERE id = $1 AND cart_id = $2", [id, cartId]);
    const priced = await priceCart({ cartId });
    return NextResponse.json({ cartId, ...priced });
  } catch (err) {
    console.error("DELETE /api/cart/items/[id] error:", err);
    return NextResponse.json({ error: "Failed to remove item." }, { status: 500 });
  }
}
