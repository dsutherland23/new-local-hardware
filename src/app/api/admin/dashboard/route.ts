import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getSessionUser, isStaff } from "@/lib/auth";
import { checkDatabaseHealth } from "@/lib/db";
import { checkStorageHealth } from "@/lib/storage";
import { checkGatewayHealth } from "@/lib/payment-gateway";
import { cancelExpiredUnpaidOrders } from "@/lib/inventory";

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!isStaff(user)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const days = Math.min(365, Math.max(1, parseInt(searchParams.get("days") || "30", 10) || 30));
  await cancelExpiredUnpaidOrders().catch(() => 0);

  const [
    salesRes,
    refundsRes,
    productCountRes,
    customerCountRes,
    stockAlertRes,
    recentOrdersRes,
    topProductsRes,
    dbHealth,
    recentErrorsRes,
    failedPaymentsRes,
  ] = await Promise.all([
    query<{
      total_orders: string;
      paid_orders: string;
      pending_orders: string;
      paid_revenue_cents: string;
      unpaid_value_cents: string;
      tax_collected_cents: string;
      delivery_revenue_cents: string;
      discounts_cents: string;
    }>(
      `SELECT
         COUNT(*)::text AS total_orders,
         COUNT(*) FILTER (WHERE payment_status IN ('paid', 'partially_refunded'))::text AS paid_orders,
         COUNT(*) FILTER (WHERE order_status IN ('pending_payment', 'confirmed', 'processing'))::text AS pending_orders,
         COALESCE(SUM(total_cents) FILTER (WHERE payment_status IN ('paid', 'partially_refunded', 'refunded')), 0)::text AS paid_revenue_cents,
         COALESCE(SUM(total_cents) FILTER (WHERE payment_status IN ('unpaid', 'pending', 'awaiting_verification') AND order_status <> 'cancelled'), 0)::text AS unpaid_value_cents,
         COALESCE(SUM(tax_cents) FILTER (WHERE payment_status IN ('paid', 'partially_refunded')), 0)::text AS tax_collected_cents,
         COALESCE(SUM(delivery_fee_cents) FILTER (WHERE payment_status IN ('paid', 'partially_refunded')), 0)::text AS delivery_revenue_cents,
         COALESCE(SUM(discount_cents) FILTER (WHERE payment_status IN ('paid', 'partially_refunded')), 0)::text AS discounts_cents
       FROM orders
       WHERE created_at >= NOW() - ($1::int || ' days')::interval`,
      [days]
    ),
    query<{ total_refunded_cents: string }>(
      `SELECT COALESCE(SUM(amount_cents), 0)::text AS total_refunded_cents
       FROM refunds WHERE status = 'completed' AND created_at >= NOW() - ($1::int || ' days')::interval`,
      [days]
    ),
    query<{ total: string }>("SELECT COUNT(*)::text AS total FROM products WHERE status <> 'archived'"),
    query<{ total: string }>(
      `SELECT COUNT(DISTINCT p.id)::text AS total
       FROM profiles p
       JOIN user_roles ur ON ur.user_id = p.id
       JOIN roles r ON r.id = ur.role_id
       WHERE r.code = 'customer'`
    ),
    query<{ low_stock: string; out_of_stock: string }>(
      `SELECT
         COUNT(*) FILTER (WHERE (quantity_on_hand - quantity_reserved) > 0 AND (quantity_on_hand - quantity_reserved) <= low_stock_threshold)::text AS low_stock,
         COUNT(*) FILTER (WHERE (quantity_on_hand - quantity_reserved) <= 0)::text AS out_of_stock
       FROM inventory`
    ),
    query(
      `SELECT id, order_number, customer_first_name, customer_last_name, fulfilment_method,
              order_status, payment_status, payment_method, total_cents, created_at
       FROM orders ORDER BY created_at DESC LIMIT 8`
    ),
    query(
      `SELECT oi.name_snapshot AS name, oi.sku_snapshot AS sku,
              SUM(oi.quantity)::numeric AS units_sold,
              SUM(oi.line_total_cents)::bigint AS revenue_cents
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       WHERE o.payment_status IN ('paid', 'partially_refunded')
       GROUP BY oi.name_snapshot, oi.sku_snapshot
       ORDER BY revenue_cents DESC LIMIT 6`
    ),
    checkDatabaseHealth(),
    query("SELECT id, level, source, message, created_at FROM system_errors ORDER BY created_at DESC LIMIT 10"),
    query(
      `SELECT p.reference, p.amount_cents, p.status, p.provider, p.created_at, o.order_number
       FROM payments p JOIN orders o ON o.id = p.order_id
       WHERE p.status IN ('failed', 'cancelled') ORDER BY p.created_at DESC LIMIT 10`
    ),
  ]);

  const s = salesRes.rows[0];
  const paidRevenueCents = Number(s?.paid_revenue_cents ?? 0);
  const refundedCents = Number(refundsRes.rows[0]?.total_refunded_cents ?? 0);

  return NextResponse.json({
    metrics: {
      days,
      totalOrders: Number(s?.total_orders ?? 0),
      paidOrders: Number(s?.paid_orders ?? 0),
      pendingOrders: Number(s?.pending_orders ?? 0),
      paidRevenueCents,
      netRevenueCents: Math.max(0, paidRevenueCents - refundedCents),
      unpaidOrdersValueCents: Number(s?.unpaid_value_cents ?? 0),
      refundedCents,
      taxCollectedCents: Number(s?.tax_collected_cents ?? 0),
      deliveryRevenueCents: Number(s?.delivery_revenue_cents ?? 0),
      discountsCents: Number(s?.discounts_cents ?? 0),
      totalProducts: Number(productCountRes.rows[0]?.total ?? 0),
      activeCustomers: Number(customerCountRes.rows[0]?.total ?? 0),
      lowStockCount: Number(stockAlertRes.rows[0]?.low_stock ?? 0),
      outOfStockCount: Number(stockAlertRes.rows[0]?.out_of_stock ?? 0),
    },
    recentOrders: recentOrdersRes.rows.map((r) => ({ ...r, totalCents: Number(r.total_cents) })),
    topProducts: topProductsRes.rows.map((r) => ({
      name: r.name,
      sku: r.sku,
      unitsSold: Number(r.units_sold),
      revenueCents: Number(r.revenue_cents),
    })),
    systemHealth: {
      database: dbHealth,
      storage: checkStorageHealth(),
      paymentGateway: checkGatewayHealth(),
      recentErrors: recentErrorsRes.rows,
      failedPayments: failedPaymentsRes.rows,
    },
  });
}
