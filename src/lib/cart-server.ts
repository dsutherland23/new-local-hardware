import { query, queryOne } from "./db";
import { getGuestToken, getOrCreateGuestToken, getSessionUser } from "./auth";

export async function getOrCreateActiveCart(): Promise<{ cartId: string; userId: string | null }> {
  const user = await getSessionUser();
  if (user) {
    const existing = await queryOne<{ id: string }>(
      "SELECT id FROM carts WHERE user_id = $1",
      [user.id]
    );
    if (existing) {
      await mergeGuestCartIfPresent(existing.id);
      return { cartId: existing.id, userId: user.id };
    }
    const created = await queryOne<{ id: string }>(
      "INSERT INTO carts (user_id) VALUES ($1) RETURNING id",
      [user.id]
    );
    await mergeGuestCartIfPresent(created!.id);
    return { cartId: created!.id, userId: user.id };
  }

  const guestToken = await getOrCreateGuestToken();
  const existingGuest = await queryOne<{ id: string }>(
    "SELECT id FROM carts WHERE guest_token = $1",
    [guestToken]
  );
  if (existingGuest) {
    return { cartId: existingGuest.id, userId: null };
  }
  const createdGuest = await queryOne<{ id: string }>(
    "INSERT INTO carts (guest_token) VALUES ($1) RETURNING id",
    [guestToken]
  );
  return { cartId: createdGuest!.id, userId: null };
}

async function mergeGuestCartIfPresent(userCartId: string): Promise<void> {
  const guestToken = await getGuestToken();
  if (!guestToken) return;
  const guestCart = await queryOne<{ id: string }>(
    "SELECT id FROM carts WHERE guest_token = $1 AND user_id IS NULL",
    [guestToken]
  );
  if (!guestCart || guestCart.id === userCartId) return;

  const guestItems = await query<{
    product_id: string;
    variant_id: string | null;
    quantity: string;
    unit_price_snapshot_cents: string;
  }>("SELECT product_id, variant_id, quantity, unit_price_snapshot_cents FROM cart_items WHERE cart_id = $1", [
    guestCart.id,
  ]);

  for (const gi of guestItems.rows) {
    const existing = await queryOne<{ id: string; quantity: string }>(
      gi.variant_id
        ? "SELECT id, quantity FROM cart_items WHERE cart_id = $1 AND product_id = $2 AND variant_id = $3"
        : "SELECT id, quantity FROM cart_items WHERE cart_id = $1 AND product_id = $2 AND variant_id IS NULL",
      gi.variant_id ? [userCartId, gi.product_id, gi.variant_id] : [userCartId, gi.product_id]
    );
    if (existing) {
      await query("UPDATE cart_items SET quantity = quantity + $1, updated_at = NOW() WHERE id = $2", [
        Number(gi.quantity),
        existing.id,
      ]);
    } else {
      await query(
        `INSERT INTO cart_items (cart_id, product_id, variant_id, quantity, unit_price_snapshot_cents)
         VALUES ($1, $2, $3, $4, $5)`,
        [userCartId, gi.product_id, gi.variant_id, Number(gi.quantity), Number(gi.unit_price_snapshot_cents)]
      );
    }
  }

  await query("DELETE FROM carts WHERE id = $1", [guestCart.id]);
}

export async function getActiveCartItemCount(): Promise<number> {
  const user = await getSessionUser();
  let cartId: string | null = null;
  if (user) {
    const row = await queryOne<{ id: string }>("SELECT id FROM carts WHERE user_id = $1", [user.id]);
    cartId = row?.id ?? null;
  } else {
    const guestToken = await getGuestToken();
    if (guestToken) {
      const row = await queryOne<{ id: string }>("SELECT id FROM carts WHERE guest_token = $1", [guestToken]);
      cartId = row?.id ?? null;
    }
  }
  if (!cartId) return 0;
  const countRow = await queryOne<{ total: string }>(
    "SELECT COALESCE(COUNT(*), 0)::text AS total FROM cart_items WHERE cart_id = $1",
    [cartId]
  );
  return Number(countRow?.total ?? 0);
}
