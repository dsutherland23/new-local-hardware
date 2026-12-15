import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const res = await query(
    `SELECT o.id, o.order_number, o.fulfilment_method, o.order_status, o.payment_status,
            o.payment_method, o.total_cents, o.created_at,
            (SELECT COUNT(*)::int FROM order_items oi WHERE oi.order_id = o.id) AS item_count,
            (SELECT receipt_number FROM receipts r WHERE r.order_id = o.id LIMIT 1) AS receipt_number
     FROM orders o
     WHERE o.user_id = $1
     ORDER BY o.created_at DESC`,
    [user.id]
  );

  return NextResponse.json({
    orders: res.rows.map((r) => ({
      ...r,
      totalCents: Number(r.total_cents),
    })),
  });
}
