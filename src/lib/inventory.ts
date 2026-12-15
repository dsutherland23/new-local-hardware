import { PoolClient } from "pg";
import { query, withTransaction } from "./db";

export interface StockAvailability {
  inventoryId: string;
  onHand: number;
  reserved: number;
  available: number;
  lowStockThreshold: number;
  status: "in_stock" | "low_stock" | "out_of_stock";
}

export function computeStockStatus(
  available: number,
  lowStockThreshold: number
): "in_stock" | "low_stock" | "out_of_stock" {
  if (available <= 0) return "out_of_stock";
  if (available <= lowStockThreshold) return "low_stock";
  return "in_stock";
}

/**
 * Releases any expired active inventory reservations so unpaid abandoned orders do not hold stock indefinitely.
 */
export async function releaseExpiredReservations(client?: PoolClient): Promise<number> {
  const exec = async (c: PoolClient) => {
    const expired = await c.query<{
      id: string;
      inventory_id: string;
      quantity: string;
      order_id: string;
    }>(
      `SELECT id, inventory_id, quantity, order_id
       FROM inventory_reservations
       WHERE status = 'active' AND expires_at <= NOW()
       FOR UPDATE SKIP LOCKED`
    );

    for (const r of expired.rows) {
      const qty = Number(r.quantity);
      await c.query(
        `UPDATE inventory
         SET quantity_reserved = GREATEST(0, quantity_reserved - $1), updated_at = NOW()
         WHERE id = $2`,
        [qty, r.inventory_id]
      );
      await c.query(
        `UPDATE inventory_reservations
         SET status = 'expired', updated_at = NOW()
         WHERE id = $1`,
        [r.id]
      );
    }
    return expired.rowCount ?? 0;
  };

  if (client) return exec(client);
  return withTransaction(exec);
}

/**
 * Cancels unpaid card orders whose stock reservations have all expired,
 * so abandoned checkouts do not linger as "pending" forever.
 */
export async function cancelExpiredUnpaidOrders(): Promise<number> {
  await releaseExpiredReservations();
  return withTransaction(async (client) => {
    const res = await client.query<{ id: string }>(
      `UPDATE orders o
       SET order_status = 'cancelled', payment_status = 'cancelled', updated_at = NOW()
       WHERE o.order_status = 'pending_payment' AND o.payment_status = 'pending'
         AND o.payment_method = 'card' AND o.stock_deducted = FALSE
         AND EXISTS (SELECT 1 FROM inventory_reservations r WHERE r.order_id = o.id AND r.status = 'expired')
         AND NOT EXISTS (SELECT 1 FROM inventory_reservations r WHERE r.order_id = o.id AND r.status = 'active')
       RETURNING o.id`
    );
    for (const row of res.rows) {
      await client.query(
        `UPDATE payments SET status = 'cancelled', updated_at = NOW() WHERE order_id = $1 AND status = 'pending'`,
        [row.id]
      );
      await client.query(
        `INSERT INTO order_status_history (order_id, from_status, to_status, note)
         VALUES ($1, 'pending_payment', 'cancelled', 'Payment window expired; stock released')`,
        [row.id]
      );
    }
    return res.rows.length;
  });
}

/**
 * Transactionally reserves stock for an order using SELECT ... FOR UPDATE row locks
 * to prevent concurrent overselling.
 */
export async function reserveStockForOrder(
  client: PoolClient,
  orderId: string,
  items: { productId: string; variantId: string | null; quantity: number; name: string }[],
  expiryMinutes: number
): Promise<void> {
  await releaseExpiredReservations(client);

  // Lock rows in deterministic order to avoid deadlocks
  const sorted = [...items].sort((a, b) =>
    `${a.productId}:${a.variantId ?? ""}`.localeCompare(`${b.productId}:${b.variantId ?? ""}`)
  );

  const expiresAt = new Date(Date.now() + expiryMinutes * 60 * 1000);

  for (const item of sorted) {
    const invRes = await client.query<{
      id: string;
      quantity_on_hand: string;
      quantity_reserved: string;
    }>(
      item.variantId
        ? `SELECT id, quantity_on_hand, quantity_reserved FROM inventory
           WHERE product_id = $1 AND variant_id = $2 FOR UPDATE`
        : `SELECT id, quantity_on_hand, quantity_reserved FROM inventory
           WHERE product_id = $1 AND variant_id IS NULL FOR UPDATE`,
      item.variantId ? [item.productId, item.variantId] : [item.productId]
    );

    const inv = invRes.rows[0];
    if (!inv) {
      throw new Error(`Inventory record not found for "${item.name}".`);
    }

    const available = Number(inv.quantity_on_hand) - Number(inv.quantity_reserved);
    if (available < item.quantity) {
      throw new Error(
        `Insufficient stock for "${item.name}". Available: ${Math.max(0, available)}, requested: ${item.quantity}.`
      );
    }

    await client.query(
      `UPDATE inventory
       SET quantity_reserved = quantity_reserved + $1, updated_at = NOW()
       WHERE id = $2`,
      [item.quantity, inv.id]
    );

    await client.query(
      `INSERT INTO inventory_reservations (inventory_id, order_id, quantity, status, expires_at)
       VALUES ($1, $2, $3, 'active', $4)`,
      [inv.id, orderId, item.quantity, expiresAt]
    );
  }
}

/**
 * Commits active reservations for an order and deducts stock exactly once (idempotent via orders.stock_deducted).
 */
export async function commitOrderStockDeduction(
  client: PoolClient,
  orderId: string,
  performedBy?: string | null
): Promise<boolean> {
  const orderRes = await client.query<{ stock_deducted: boolean; order_number: string }>(
    `SELECT stock_deducted, order_number FROM orders WHERE id = $1 FOR UPDATE`,
    [orderId]
  );
  const order = orderRes.rows[0];
  if (!order || order.stock_deducted) {
    return false;
  }

  const reservations = await client.query<{
    id: string;
    inventory_id: string;
    quantity: string;
    status: string;
  }>(
    `SELECT id, inventory_id, quantity, status FROM inventory_reservations
     WHERE order_id = $1 FOR UPDATE`,
    [orderId]
  );

  if (reservations.rows.length > 0) {
    for (const resv of reservations.rows) {
      const qty = Number(resv.quantity);
      const invRes = await client.query<{
        id: string;
        product_id: string;
        variant_id: string | null;
        quantity_on_hand: string;
        quantity_reserved: string;
      }>(
        `SELECT id, product_id, variant_id, quantity_on_hand, quantity_reserved
         FROM inventory WHERE id = $1 FOR UPDATE`,
        [resv.inventory_id]
      );
      const inv = invRes.rows[0];
      if (!inv) continue;

      const before = Number(inv.quantity_on_hand);
      const after = before - qty;
      if (after < 0) {
        throw new Error("Stock deduction would result in negative inventory.");
      }

      const newReserved =
        resv.status === "active"
          ? Math.max(0, Number(inv.quantity_reserved) - qty)
          : Number(inv.quantity_reserved);

      await client.query(
        `UPDATE inventory
         SET quantity_on_hand = $1, quantity_reserved = $2, updated_at = NOW()
         WHERE id = $3`,
        [after, newReserved, inv.id]
      );

      await client.query(
        `UPDATE inventory_reservations SET status = 'committed', updated_at = NOW() WHERE id = $1`,
        [resv.id]
      );

      await client.query(
        `INSERT INTO inventory_movements
         (inventory_id, product_id, variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, reference_type, reference_id, performed_by)
         VALUES ($1, $2, $3, 'order_deduction', $4, $5, $6, $7, 'order', $8, $9)`,
        [
          inv.id,
          inv.product_id,
          inv.variant_id,
          -qty,
          before,
          after,
          `Order ${order.order_number} confirmed`,
          orderId,
          performedBy ?? null,
        ]
      );
    }
  }

  await client.query(
    `UPDATE orders SET stock_deducted = TRUE, updated_at = NOW() WHERE id = $1`,
    [orderId]
  );
  return true;
}

/**
 * Releases active reservations when an unpaid order is cancelled or fails.
 */
export async function releaseOrderReservations(
  client: PoolClient,
  orderId: string
): Promise<void> {
  const reservations = await client.query<{
    id: string;
    inventory_id: string;
    quantity: string;
  }>(
    `SELECT id, inventory_id, quantity FROM inventory_reservations
     WHERE order_id = $1 AND status = 'active' FOR UPDATE`,
    [orderId]
  );

  for (const resv of reservations.rows) {
    const qty = Number(resv.quantity);
    await client.query(
      `UPDATE inventory
       SET quantity_reserved = GREATEST(0, quantity_reserved - $1), updated_at = NOW()
       WHERE id = $2`,
      [qty, resv.inventory_id]
    );
    await client.query(
      `UPDATE inventory_reservations SET status = 'released', updated_at = NOW() WHERE id = $1`,
      [resv.id]
    );
  }
}

/**
 * Manual admin inventory adjustment with audit history and non-negative enforcement.
 */
export async function adjustInventory(params: {
  inventoryId: string;
  mode: "add" | "remove" | "set";
  quantity: number;
  lowStockThreshold?: number;
  reason: string;
  performedBy: string;
}): Promise<{ before: number; after: number }> {
  return withTransaction(async (client) => {
    const res = await client.query<{
      id: string;
      product_id: string;
      variant_id: string | null;
      quantity_on_hand: string;
      quantity_reserved: string;
      low_stock_threshold: string;
    }>(`SELECT * FROM inventory WHERE id = $1 FOR UPDATE`, [params.inventoryId]);

    const inv = res.rows[0];
    if (!inv) throw new Error("Inventory record not found.");

    const before = Number(inv.quantity_on_hand);
    const reserved = Number(inv.quantity_reserved);
    let after = before;
    let movementType: "adjustment_add" | "adjustment_remove" | "correction" = "correction";

    if (params.mode === "add") {
      after = before + params.quantity;
      movementType = "adjustment_add";
    } else if (params.mode === "remove") {
      after = before - params.quantity;
      movementType = "adjustment_remove";
    } else {
      after = params.quantity;
      movementType = "correction";
    }

    if (after < 0) {
      throw new Error("Inventory cannot become negative.");
    }
    if (after < reserved) {
      throw new Error(`Cannot reduce stock below currently reserved quantity (${reserved}).`);
    }

    const newThreshold = params.lowStockThreshold ?? Number(inv.low_stock_threshold);

    await client.query(
      `UPDATE inventory
       SET quantity_on_hand = $1, low_stock_threshold = $2, updated_at = NOW()
       WHERE id = $3`,
      [after, newThreshold, inv.id]
    );

    await client.query(
      `INSERT INTO inventory_movements
       (inventory_id, product_id, variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, reference_type, performed_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'manual', $9)`,
      [
        inv.id,
        inv.product_id,
        inv.variant_id,
        movementType,
        after - before,
        before,
        after,
        params.reason || "Manual stock adjustment",
        params.performedBy,
      ]
    );

    return { before, after };
  });
}

export async function getAvailableStock(
  productId: string,
  variantId: string | null
): Promise<StockAvailability | null> {
  const res = await query<{
    id: string;
    quantity_on_hand: string;
    quantity_reserved: string;
    low_stock_threshold: string;
  }>(
    variantId
      ? `SELECT id, quantity_on_hand, quantity_reserved, low_stock_threshold FROM inventory WHERE product_id = $1 AND variant_id = $2`
      : `SELECT id, quantity_on_hand, quantity_reserved, low_stock_threshold FROM inventory WHERE product_id = $1 AND variant_id IS NULL`,
    variantId ? [productId, variantId] : [productId]
  );
  const row = res.rows[0];
  if (!row) return null;
  const onHand = Number(row.quantity_on_hand);
  const reserved = Number(row.quantity_reserved);
  const available = Math.max(0, onHand - reserved);
  const lowStockThreshold = Number(row.low_stock_threshold);
  return {
    inventoryId: row.id,
    onHand,
    reserved,
    available,
    lowStockThreshold,
    status: computeStockStatus(available, lowStockThreshold),
  };
}
