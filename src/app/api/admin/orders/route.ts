import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getSessionUser, isStaff } from "@/lib/auth";

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!isStaff(user)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q")?.trim();
  const orderStatus = searchParams.get("orderStatus");
  const paymentStatus = searchParams.get("paymentStatus");
  const fulfilment = searchParams.get("fulfilment");

  const conditions: string[] = ["1=1"];
  const params: unknown[] = [];

  if (q) {
    params.push(`%${q}%`);
    conditions.push(
      `(o.order_number ILIKE $${params.length} OR o.customer_first_name ILIKE $${params.length} OR o.customer_last_name ILIKE $${params.length} OR o.customer_email ILIKE $${params.length})`
    );
  }
  if (orderStatus && orderStatus !== "all") {
    params.push(orderStatus);
    conditions.push(`o.order_status = $${params.length}`);
  }
  if (paymentStatus && paymentStatus !== "all") {
    params.push(paymentStatus);
    conditions.push(`o.payment_status = $${params.length}`);
  }
  if (fulfilment && fulfilment !== "all") {
    params.push(fulfilment);
    conditions.push(`o.fulfilment_method = $${params.length}`);
  }

  const res = await query(
    `SELECT o.*, oa.parish, oa.town,
            (SELECT COUNT(*)::int FROM order_items oi WHERE oi.order_id = o.id) AS item_count,
            (SELECT COUNT(*)::int FROM payment_proofs pp WHERE pp.order_id = o.id AND pp.verification_status = 'pending') AS pending_proofs
     FROM orders o
     LEFT JOIN order_addresses oa ON oa.order_id = o.id
     WHERE ${conditions.join(" AND ")}
     ORDER BY o.created_at DESC
     LIMIT 150`,
    params
  );

  return NextResponse.json({
    orders: res.rows.map((r) => ({
      ...r,
      subtotalCents: Number(r.subtotal_cents),
      discountCents: Number(r.discount_cents),
      taxCents: Number(r.tax_cents),
      deliveryFeeCents: Number(r.delivery_fee_cents),
      totalCents: Number(r.total_cents),
    })),
  });
}
