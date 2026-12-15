import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getSessionUser, isManagerOrAdmin } from "@/lib/auth";
import { logAudit } from "@/lib/audit";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!isManagerOrAdmin(user)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const { id } = await context.params;
    const body = await request.json();

    const allowedFields: Record<string, string> = {
      name: "name",
      shortDescription: "short_description",
      fullDescription: "full_description",
      regularPriceCents: "regular_price_cents",
      salePriceCents: "sale_price_cents",
      costPriceCents: "cost_price_cents",
      status: "status",
      isFeatured: "is_featured",
      isNewArrival: "is_new_arrival",
      isHeavyOversized: "is_heavy_oversized",
      deliveryEligible: "delivery_eligible",
      pickupEligible: "pickup_eligible",
      categoryId: "category_id",
      brandId: "brand_id",
    };

    const sets: string[] = [];
    const params: unknown[] = [];

    for (const [jsKey, col] of Object.entries(allowedFields)) {
      if (jsKey in body) {
        params.push(body[jsKey]);
        sets.push(`${col} = $${params.length}`);
      }
    }

    if (sets.length === 0) {
      return NextResponse.json({ error: "No updatable fields provided." }, { status: 400 });
    }

    params.push(id);
    await query(
      `UPDATE products SET ${sets.join(", ")}, updated_at = NOW() WHERE id = $${params.length}`,
      params
    );

    await logAudit({
      actorId: user!.id,
      actorEmail: user!.email,
      action: "product_updated",
      entityType: "product",
      entityId: id,
      details: { updatedFields: Object.keys(body) },
    });

    return NextResponse.json({ ok: true, message: "Product updated." });
  } catch (err) {
    console.error("PATCH /api/admin/products/[id] error:", err);
    return NextResponse.json({ error: "Failed to update product." }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!isManagerOrAdmin(user)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await context.params;
  // Per PRD 9.4: Never permanently delete products in a way that damages historical order records — archive instead
  await query("UPDATE products SET status = 'archived', updated_at = NOW() WHERE id = $1", [id]);

  await logAudit({
    actorId: user!.id,
    actorEmail: user!.email,
    action: "product_archived",
    entityType: "product",
    entityId: id,
  });

  return NextResponse.json({ ok: true, message: "Product archived safely." });
}
