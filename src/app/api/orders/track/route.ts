import { NextResponse } from "next/server";
import { query, queryOne } from "@/lib/db";
import { getSessionUser, isStaff } from "@/lib/auth";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export async function GET(request: Request) {
  try {
    // Throttle order-number/email guessing (enumeration protection)
    const rl = checkRateLimit(`track:${getClientIp(request)}`, 15, 15 * 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many lookups. Please wait a few minutes and try again." },
        { status: 429 }
      );
    }
    const { searchParams } = new URL(request.url);
    const orderNumber = searchParams.get("orderNumber")?.trim();
    const email = searchParams.get("email")?.trim();
    const token = searchParams.get("token")?.trim();

    if (!orderNumber) {
      return NextResponse.json({ error: "Order number is required." }, { status: 400 });
    }

    const order = await queryOne(
      `SELECT * FROM orders WHERE UPPER(order_number) = UPPER($1)`,
      [orderNumber]
    );

    if (!order) {
      return NextResponse.json({ error: "We couldn't match that order number and email." }, { status: 404 });
    }

    const user = await getSessionUser();
    const isAuthorized =
      isStaff(user) ||
      (user && order.user_id === user.id) ||
      (token && token === order.guest_access_token) ||
      (email && email.toLowerCase() === String(order.customer_email).toLowerCase());

    if (!isAuthorized) {
      return NextResponse.json(
        { error: "We couldn't match that order number and email." },
        { status: 404 }
      );
    }

    const [itemsRes, addressRes, historyRes, invoiceRes, receiptRes, proofsRes] = await Promise.all([
      query("SELECT * FROM order_items WHERE order_id = $1", [order.id]),
      queryOne("SELECT * FROM order_addresses WHERE order_id = $1", [order.id]),
      query("SELECT * FROM order_status_history WHERE order_id = $1 ORDER BY created_at ASC", [order.id]),
      queryOne("SELECT invoice_number, issued_at FROM invoices WHERE order_id = $1", [order.id]),
      queryOne("SELECT receipt_number, issued_at FROM receipts WHERE order_id = $1 ORDER BY issued_at DESC LIMIT 1", [order.id]),
      query("SELECT id, original_filename, verification_status, created_at FROM payment_proofs WHERE order_id = $1 ORDER BY created_at DESC", [order.id]),
    ]);

    return NextResponse.json({
      order: {
        id: order.id,
        orderNumber: order.order_number,
        guestAccessToken: order.guest_access_token,
        customerFirstName: order.customer_first_name,
        customerLastName: order.customer_last_name,
        customerEmail: order.customer_email,
        customerPhone: order.customer_phone,
        fulfilmentMethod: order.fulfilment_method,
        orderStatus: order.order_status,
        paymentStatus: order.payment_status,
        paymentMethod: order.payment_method,
        subtotalCents: Number(order.subtotal_cents),
        discountCents: Number(order.discount_cents),
        taxCents: Number(order.tax_cents),
        deliveryFeeCents: Number(order.delivery_fee_cents),
        totalCents: Number(order.total_cents),
        taxInclusive: order.tax_inclusive,
        estimatedDeliveryText: order.estimated_delivery_text,
        createdAt: order.created_at,
        items: itemsRes.rows,
        address: addressRes,
        history: historyRes.rows,
        invoice: invoiceRes,
        receipt: receiptRes,
        paymentProofs: proofsRes.rows,
      },
    });
  } catch (err) {
    console.error("GET /api/orders/track error:", err);
    return NextResponse.json({ error: "Failed to look up order." }, { status: 500 });
  }
}
