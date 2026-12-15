import { NextResponse } from "next/server";
import { z } from "zod";
import { query, queryOne } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

async function getOrCreateWishlist(userId: string): Promise<string> {
  const existing = await queryOne<{ id: string }>("SELECT id FROM wishlists WHERE user_id = $1", [userId]);
  if (existing) return existing.id;
  const created = await queryOne<{ id: string }>(
    "INSERT INTO wishlists (user_id) VALUES ($1) RETURNING id",
    [userId]
  );
  return created!.id;
}

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const wishlistId = await getOrCreateWishlist(user.id);
  const res = await query(
    `SELECT wi.id AS wishlist_item_id, p.id, p.name, p.slug, p.sku, p.product_type,
            p.regular_price_cents, p.sale_price_cents, su.label AS selling_unit,
            (SELECT url FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.is_primary DESC, pi.display_order ASC LIMIT 1) AS image_url,
            COALESCE((SELECT SUM(GREATEST(0, inv.quantity_on_hand - inv.quantity_reserved)) FROM inventory inv WHERE inv.product_id = p.id), 0) AS available_stock
     FROM wishlist_items wi
     JOIN products p ON p.id = wi.product_id
     JOIN selling_units su ON su.id = p.selling_unit_id
     WHERE wi.wishlist_id = $1 AND p.status = 'published'
     ORDER BY wi.created_at DESC`,
    [wishlistId]
  );

  return NextResponse.json({
    items: res.rows.map((r) => ({
      ...r,
      regularPriceCents: Number(r.regular_price_cents),
      salePriceCents: r.sale_price_cents != null ? Number(r.sale_price_cents) : null,
      availableStock: Number(r.available_stock),
    })),
  });
}

const schema = z.object({ productId: z.string().uuid() });

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Please sign in to save items to your wishlist." }, { status: 401 });

  const body = await request.json();
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid product ID." }, { status: 400 });

  const wishlistId = await getOrCreateWishlist(user.id);
  await query(
    `INSERT INTO wishlist_items (wishlist_id, product_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
    [wishlistId, parsed.data.productId]
  );
  return NextResponse.json({ ok: true, message: "Saved to wishlist." });
}

export async function DELETE(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const productId = searchParams.get("productId");
  if (!productId) return NextResponse.json({ error: "productId required." }, { status: 400 });

  const wishlistId = await getOrCreateWishlist(user.id);
  await query("DELETE FROM wishlist_items WHERE wishlist_id = $1 AND product_id = $2", [
    wishlistId,
    productId,
  ]);
  return NextResponse.json({ ok: true });
}
