import { NextResponse } from "next/server";
import { toCsv } from "@/lib/csv";
import { query } from "@/lib/db";
import { getSessionUser, isManagerOrAdmin } from "@/lib/auth";

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!isManagerOrAdmin(user)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const days = Math.min(365, Math.max(1, parseInt(searchParams.get("days") || "30", 10) || 30));
  const exportType = searchParams.get("export");

  const [salesSummary, salesByCategory, paymentMethods, inventoryValuation] = await Promise.all([
    query<{
      gross_sales_cents: string;
      discounts_cents: string;
      tax_collected_cents: string;
      delivery_revenue_cents: string;
      paid_orders: string;
      avg_order_cents: string;
      refunds_cents: string;
    }>(
      `SELECT
         COALESCE(SUM(o.subtotal_cents) FILTER (WHERE o.payment_status IN ('paid','partially_refunded','refunded')), 0)::text AS gross_sales_cents,
         COALESCE(SUM(o.discount_cents) FILTER (WHERE o.payment_status IN ('paid','partially_refunded','refunded')), 0)::text AS discounts_cents,
         COALESCE(SUM(o.tax_cents) FILTER (WHERE o.payment_status IN ('paid','partially_refunded')), 0)::text AS tax_collected_cents,
         COALESCE(SUM(o.delivery_fee_cents) FILTER (WHERE o.payment_status IN ('paid','partially_refunded')), 0)::text AS delivery_revenue_cents,
         COUNT(*) FILTER (WHERE o.payment_status IN ('paid','partially_refunded'))::text AS paid_orders,
         COALESCE(AVG(o.total_cents) FILTER (WHERE o.payment_status IN ('paid','partially_refunded')), 0)::bigint::text AS avg_order_cents,
         COALESCE((SELECT SUM(r.amount_cents) FROM refunds r WHERE r.status = 'completed' AND r.created_at >= NOW() - ($1::int || ' days')::interval), 0)::text AS refunds_cents
       FROM orders o
       WHERE o.created_at >= NOW() - ($1::int || ' days')::interval`,
      [days]
    ),
    query(
      `SELECT c.name AS category,
              COUNT(DISTINCT o.id)::int AS orders_count,
              SUM(oi.quantity)::numeric AS units_sold,
              SUM(oi.line_total_cents)::bigint AS revenue_cents
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       JOIN products p ON p.id = oi.product_id
       JOIN categories c ON c.id = p.category_id
       WHERE o.payment_status IN ('paid','partially_refunded')
         AND o.created_at >= NOW() - ($1::int || ' days')::interval
       GROUP BY c.name
       ORDER BY revenue_cents DESC`,
      [days]
    ),
    query(
      `SELECT method, status, COUNT(*)::int AS tx_count, COALESCE(SUM(amount_cents), 0)::bigint AS total_cents
       FROM payments
       WHERE created_at >= NOW() - ($1::int || ' days')::interval
       GROUP BY method, status
       ORDER BY method ASC, status ASC`,
      [days]
    ),
    query<{ total_units: string; retail_value_cents: string; cost_value_cents: string }>(
      `SELECT
         COALESCE(SUM(inv.quantity_on_hand), 0)::text AS total_units,
         COALESCE(SUM(inv.quantity_on_hand * COALESCE(pv.regular_price_cents, p.regular_price_cents)), 0)::bigint::text AS retail_value_cents,
         COALESCE(SUM(inv.quantity_on_hand * COALESCE(pv.cost_price_cents, p.cost_price_cents, 0)), 0)::bigint::text AS cost_value_cents
       FROM inventory inv
       JOIN products p ON p.id = inv.product_id
       LEFT JOIN product_variants pv ON pv.id = inv.variant_id
       WHERE p.status <> 'archived'`
    ),
  ]);

  if (exportType === "sales_csv") {
    const ordersRes = await query(
      `SELECT order_number, created_at, customer_first_name || ' ' || customer_last_name AS customer,
              fulfilment_method, order_status, payment_method, payment_status,
              (subtotal_cents / 100.0) AS subtotal_jmd, (discount_cents / 100.0) AS discount_jmd,
              (tax_cents / 100.0) AS gct_jmd, (delivery_fee_cents / 100.0) AS delivery_jmd,
              (total_cents / 100.0) AS total_jmd
       FROM orders
       WHERE created_at >= NOW() - ($1::int || ' days')::interval
       ORDER BY created_at DESC`,
      [days]
    );
    const csv = toCsv(ordersRes.rows);
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="sales-report-${days}d.csv"`,
      },
    });
  }

  if (exportType === "inventory_csv") {
    const invRes = await query(
      `SELECT COALESCE(pv.sku, p.sku) AS sku, p.name, COALESCE(pv.title, '') AS variant,
              inv.quantity_on_hand, inv.quantity_reserved, (inv.quantity_on_hand - inv.quantity_reserved) AS available,
              inv.low_stock_threshold,
              (COALESCE(pv.regular_price_cents, p.regular_price_cents) / 100.0) AS retail_price_jmd,
              (COALESCE(pv.cost_price_cents, p.cost_price_cents, 0) / 100.0) AS cost_price_jmd
       FROM inventory inv
       JOIN products p ON p.id = inv.product_id
       LEFT JOIN product_variants pv ON pv.id = inv.variant_id
       ORDER BY sku ASC`
    );
    const csv = toCsv(invRes.rows);
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="inventory-report.csv"',
      },
    });
  }

  const s = salesSummary.rows[0];
  const gross = Number(s?.gross_sales_cents ?? 0);
  const discounts = Number(s?.discounts_cents ?? 0);
  const refunds = Number(s?.refunds_cents ?? 0);
  const inv = inventoryValuation.rows[0];

  return NextResponse.json({
    days,
    sales: {
      grossSalesCents: gross,
      discountsCents: discounts,
      netSalesCents: Math.max(0, gross - discounts - refunds),
      refundsCents: refunds,
      taxCollectedCents: Number(s?.tax_collected_cents ?? 0),
      deliveryRevenueCents: Number(s?.delivery_revenue_cents ?? 0),
      paidOrders: Number(s?.paid_orders ?? 0),
      avgOrderCents: Number(s?.avg_order_cents ?? 0),
    },
    salesByCategory: salesByCategory.rows.map((r) => ({
      ...r,
      unitsSold: Number(r.units_sold),
      revenueCents: Number(r.revenue_cents),
    })),
    paymentMethods: paymentMethods.rows.map((r) => ({
      ...r,
      totalCents: Number(r.total_cents),
    })),
    inventoryValuation: {
      totalUnits: Number(inv?.total_units ?? 0),
      retailValueCents: Number(inv?.retail_value_cents ?? 0),
      costValueCents: Number(inv?.cost_value_cents ?? 0),
    },
  });
}
