import { NextResponse } from "next/server";
import { z } from "zod";
import { query } from "@/lib/db";
import { getSessionUser, isManagerOrAdmin } from "@/lib/auth";
import { adjustInventory } from "@/lib/inventory";
import { logAudit } from "@/lib/audit";

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!isManagerOrAdmin(user)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const filter = searchParams.get("filter") || "all";

  let extraWhere = "";
  if (filter === "low") {
    extraWhere = "AND (inv.quantity_on_hand - inv.quantity_reserved) > 0 AND (inv.quantity_on_hand - inv.quantity_reserved) <= inv.low_stock_threshold";
  } else if (filter === "out") {
    extraWhere = "AND (inv.quantity_on_hand - inv.quantity_reserved) <= 0";
  }

  const [itemsRes, movementsRes] = await Promise.all([
    query(
      `SELECT inv.id AS inventory_id, inv.product_id, inv.variant_id,
              inv.quantity_on_hand, inv.quantity_reserved, inv.low_stock_threshold, inv.updated_at,
              p.name AS product_name, COALESCE(pv.sku, p.sku) AS sku, pv.title AS variant_title,
              COALESCE(pv.cost_price_cents, p.cost_price_cents) AS cost_price_cents,
              su.label AS selling_unit
       FROM inventory inv
       JOIN products p ON p.id = inv.product_id
       JOIN selling_units su ON su.id = p.selling_unit_id
       LEFT JOIN product_variants pv ON pv.id = inv.variant_id
       WHERE p.status <> 'archived' ${extraWhere}
       ORDER BY (inv.quantity_on_hand - inv.quantity_reserved) ASC, p.name ASC`
    ),
    query(
      `SELECT im.*, p.name AS product_name, pr.email AS actor_email
       FROM inventory_movements im
       JOIN products p ON p.id = im.product_id
       LEFT JOIN profiles pr ON pr.id = im.performed_by
       ORDER BY im.created_at DESC LIMIT 40`
    ),
  ]);

  return NextResponse.json({
    inventory: itemsRes.rows.map((r) => {
      const onHand = Number(r.quantity_on_hand);
      const reserved = Number(r.quantity_reserved);
      const available = Math.max(0, onHand - reserved);
      const low = Number(r.low_stock_threshold);
      return {
        ...r,
        onHand,
        reserved,
        available,
        lowStockThreshold: low,
        costPriceCents: r.cost_price_cents != null ? Number(r.cost_price_cents) : null,
        status: available <= 0 ? "out_of_stock" : available <= low ? "low_stock" : "in_stock",
      };
    }),
    movements: movementsRes.rows,
  });
}

const adjustSchema = z.object({
  inventoryId: z.string().uuid(),
  mode: z.enum(["add", "remove", "set"]),
  quantity: z.number().nonnegative(),
  lowStockThreshold: z.number().nonnegative().optional(),
  reason: z.string().trim().min(2, "Adjustment reason is required").max(300),
});

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!isManagerOrAdmin(user)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await request.json();
    const parsed = adjustSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid stock adjustment." },
        { status: 400 }
      );
    }

    const res = await adjustInventory({
      inventoryId: parsed.data.inventoryId,
      mode: parsed.data.mode,
      quantity: parsed.data.quantity,
      lowStockThreshold: parsed.data.lowStockThreshold,
      reason: parsed.data.reason,
      performedBy: user!.id,
    });

    await logAudit({
      actorId: user!.id,
      actorEmail: user!.email,
      action: "inventory_adjusted",
      entityType: "inventory",
      entityId: parsed.data.inventoryId,
      details: { ...parsed.data, ...res },
    });

    return NextResponse.json({ ok: true, ...res, message: "Inventory updated." });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to adjust stock." },
      { status: 400 }
    );
  }
}
