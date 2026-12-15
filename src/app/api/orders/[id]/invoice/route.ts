import { NextResponse } from "next/server";
import { query, queryOne } from "@/lib/db";
import { getSessionUser, isStaff } from "@/lib/auth";
import { getSetting } from "@/lib/settings";
import { generateOrderPdf } from "@/lib/pdf";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const { searchParams } = new URL(request.url);
    const token = searchParams.get("token");

    const order = await queryOne("SELECT * FROM orders WHERE id = $1", [id]);
    if (!order) return NextResponse.json({ error: "Order not found." }, { status: 404 });

    const user = await getSessionUser();
    const allowed =
      isStaff(user) ||
      (user && order.user_id === user.id) ||
      (token && token === order.guest_access_token);

    if (!allowed) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 403 });
    }

    const [itemsRes, address, invoice, business] = await Promise.all([
      query("SELECT * FROM order_items WHERE order_id = $1", [order.id]),
      queryOne("SELECT * FROM order_addresses WHERE order_id = $1", [order.id]),
      queryOne<{ invoice_number: string; issued_at: string }>(
        "SELECT invoice_number, issued_at FROM invoices WHERE order_id = $1",
        [order.id]
      ),
      getSetting("business_profile"),
    ]);

    const pdfBytes = await generateOrderPdf({
      documentType: "INVOICE",
      documentNumber: invoice?.invoice_number ?? `INV-${order.order_number}`,
      issuedAt: invoice?.issued_at ?? order.created_at,
      orderNumber: order.order_number,
      customerName: `${order.customer_first_name} ${order.customer_last_name}`,
      customerEmail: order.customer_email,
      customerPhone: order.customer_phone,
      fulfilmentMethod: order.fulfilment_method,
      addressText: address
        ? `${address.street_address}, ${address.town}, ${address.parish}`
        : undefined,
      paymentMethod: order.payment_method,
      paymentStatus: order.payment_status,
      subtotalCents: Number(order.subtotal_cents),
      discountCents: Number(order.discount_cents),
      taxCents: Number(order.tax_cents),
      deliveryFeeCents: Number(order.delivery_fee_cents),
      totalCents: Number(order.total_cents),
      taxInclusive: order.tax_inclusive,
      items: itemsRes.rows.map((i) => ({
        sku: i.sku_snapshot,
        name: i.name_snapshot,
        variantTitle: i.variant_title_snapshot,
        sellingUnit: i.selling_unit_snapshot,
        quantity: Number(i.quantity),
        unitPriceCents: Number(i.unit_price_cents),
        lineTotalCents: Number(i.line_total_cents),
      })),
      business,
    });

    return new NextResponse(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${invoice?.invoice_number ?? order.order_number}.pdf"`,
      },
    });
  } catch (err) {
    console.error("Invoice PDF error:", err);
    return NextResponse.json({ error: "Failed to generate invoice." }, { status: 500 });
  }
}
