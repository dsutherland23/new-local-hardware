import { NextResponse } from "next/server";
import { queryOne } from "@/lib/db";

export async function GET(
  _request: Request,
  context: { params: Promise<{ reference: string }> }
) {
  try {
    const { reference } = await context.params;
    const row = await queryOne(
      `SELECT p.reference, p.method, p.provider, p.amount_cents, p.currency, p.status, p.verified_at,
              o.order_number, o.order_status, o.payment_status, o.guest_access_token
       FROM payments p JOIN orders o ON o.id = p.order_id
       WHERE p.reference = $1`,
      [reference]
    );
    if (!row) {
      return NextResponse.json({ error: "Payment reference not found." }, { status: 404 });
    }
    return NextResponse.json({
      payment: {
        reference: row.reference,
        method: row.method,
        provider: row.provider,
        amountCents: Number(row.amount_cents),
        currency: row.currency,
        status: row.status,
        verifiedAt: row.verified_at,
        orderNumber: row.order_number,
        orderStatus: row.order_status,
        paymentStatus: row.payment_status,
      },
    });
  } catch (err) {
    console.error("GET /api/payments/[reference]/status error:", err);
    return NextResponse.json({ error: "Failed to check payment status." }, { status: 500 });
  }
}
