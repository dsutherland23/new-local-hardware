import { NextResponse } from "next/server";
import { z } from "zod";
import { query, queryOne } from "@/lib/db";
import { getOrCreateActiveCart } from "@/lib/cart-server";
import { getAvailableStock } from "@/lib/inventory";
import { priceCart } from "@/lib/pricing";

const addItemSchema = z.object({
  productId: z.string().uuid(),
  variantId: z.string().uuid().nullable().optional(),
  quantity: z.number().positive(),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = addItemSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid product or quantity." }, { status: 400 });
    }

    const { productId, quantity } = parsed.data;
    const variantId = parsed.data.variantId ?? null;

    const product = await queryOne<{
      id: string;
      name: string;
      product_type: string;
      status: string;
      regular_price_cents: string;
      sale_price_cents: string | null;
      min_purchase_qty: string;
      max_purchase_qty: string | null;
    }>("SELECT * FROM products WHERE id = $1 AND status = 'published'", [productId]);

    if (!product) {
      return NextResponse.json({ error: "Product is unavailable." }, { status: 404 });
    }

    if (product.product_type === "variable" && !variantId) {
      return NextResponse.json(
        { error: "Please select a product option before adding to cart." },
        { status: 400 }
      );
    }

    let unitPriceCents =
      product.sale_price_cents != null
        ? Number(product.sale_price_cents)
        : Number(product.regular_price_cents);

    if (variantId) {
      const variant = await queryOne<{
        id: string;
        regular_price_cents: string;
        sale_price_cents: string | null;
        is_active: boolean;
      }>(
        "SELECT id, regular_price_cents, sale_price_cents, is_active FROM product_variants WHERE id = $1 AND product_id = $2",
        [variantId, productId]
      );
      if (!variant || !variant.is_active) {
        return NextResponse.json({ error: "Selected variation is unavailable." }, { status: 404 });
      }
      unitPriceCents =
        variant.sale_price_cents != null
          ? Number(variant.sale_price_cents)
          : Number(variant.regular_price_cents);
    }

    const { cartId } = await getOrCreateActiveCart();

    const existing = await queryOne<{ id: string; quantity: string }>(
      variantId
        ? "SELECT id, quantity FROM cart_items WHERE cart_id = $1 AND product_id = $2 AND variant_id = $3"
        : "SELECT id, quantity FROM cart_items WHERE cart_id = $1 AND product_id = $2 AND variant_id IS NULL",
      variantId ? [cartId, productId, variantId] : [cartId, productId]
    );

    const newQty = (existing ? Number(existing.quantity) : 0) + quantity;
    const minQty = Number(product.min_purchase_qty);
    const maxQty = product.max_purchase_qty != null ? Number(product.max_purchase_qty) : null;

    if (newQty < minQty) {
      return NextResponse.json({ error: `Minimum purchase quantity is ${minQty}.` }, { status: 400 });
    }
    if (maxQty != null && newQty > maxQty) {
      return NextResponse.json({ error: `Maximum purchase quantity is ${maxQty}.` }, { status: 400 });
    }

    const stock = await getAvailableStock(productId, variantId);
    if (!stock || stock.available < newQty) {
      return NextResponse.json(
        {
          error:
            !stock || stock.available <= 0
              ? "This item is currently out of stock."
              : `Only ${stock.available} available in stock.`,
        },
        { status: 409 }
      );
    }

    if (existing) {
      await query(
        "UPDATE cart_items SET quantity = $1, unit_price_snapshot_cents = $2, updated_at = NOW() WHERE id = $3",
        [newQty, unitPriceCents, existing.id]
      );
    } else {
      await query(
        `INSERT INTO cart_items (cart_id, product_id, variant_id, quantity, unit_price_snapshot_cents)
         VALUES ($1, $2, $3, $4, $5)`,
        [cartId, productId, variantId, newQty, unitPriceCents]
      );
    }

    const priced = await priceCart({ cartId });
    return NextResponse.json({ cartId, ...priced });
  } catch (err) {
    console.error("POST /api/cart/items error:", err);
    return NextResponse.json({ error: "Failed to add item to cart." }, { status: 500 });
  }
}
