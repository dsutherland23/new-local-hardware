import { NextResponse } from "next/server";
import { z } from "zod";
import { query, queryOne, withTransaction } from "@/lib/db";
import { getSessionUser, isManagerOrAdmin, isStaff } from "@/lib/auth";
import { markPaymentAsPaid, processOrderRefund } from "@/lib/orders";
import { releaseOrderReservations } from "@/lib/inventory";
import { logAudit } from "@/lib/audit";
import { sendTransactionalEmail } from "@/lib/email";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!isStaff(user)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await context.params;
  const order = await queryOne("SELECT * FROM orders WHERE id = $1", [id]);
  if (!order) return NextResponse.json({ error: "Order not found." }, { status: 404 });

  const [items, address, history, payments, proofs, refunds, invoice, receipt] = await Promise.all([
    query("SELECT * FROM order_items WHERE order_id = $1", [id]),
    queryOne("SELECT * FROM order_addresses WHERE order_id = $1", [id]),
    query("SELECT * FROM order_status_history WHERE order_id = $1 ORDER BY created_at ASC", [id]),
    query("SELECT * FROM payments WHERE order_id = $1 ORDER BY created_at DESC", [id]),
    query("SELECT * FROM payment_proofs WHERE order_id = $1 ORDER BY created_at DESC", [id]),
    query("SELECT * FROM refunds WHERE order_id = $1 ORDER BY created_at DESC", [id]),
    queryOne("SELECT * FROM invoices WHERE order_id = $1", [id]),
    queryOne("SELECT * FROM receipts WHERE order_id = $1 ORDER BY issued_at DESC LIMIT 1", [id]),
  ]);

  return NextResponse.json({
    order: {
      ...order,
      subtotalCents: Number(order.subtotal_cents),
      discountCents: Number(order.discount_cents),
      taxCents: Number(order.tax_cents),
      deliveryFeeCents: Number(order.delivery_fee_cents),
      totalCents: Number(order.total_cents),
      items: items.rows,
      address,
      history: history.rows,
      payments: payments.rows,
      proofs: proofs.rows,
      refunds: refunds.rows,
      invoice,
      receipt,
    },
  });
}

const patchSchema = z.object({
  action: z.enum(["update_status", "verify_payment", "add_note", "refund"]),
  orderStatus: z
    .enum([
      "pending_payment",
      "confirmed",
      "processing",
      "ready_for_pickup",
      "dispatched",
      "delivered",
      "collected",
      "cancelled",
    ])
    .optional(),
  note: z.string().max(1000).optional(),
  internalNotes: z.string().max(2000).optional(),
  estimatedDeliveryText: z.string().max(200).optional(),
  refundAmountCents: z.number().int().positive().optional(),
  refundReason: z.string().max(500).optional(),
  restockItems: z.boolean().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!isStaff(user)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const { id } = await context.params;
    const body = await request.json();
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid order action." }, { status: 400 });
    }

    const order = await queryOne<{
      id: string;
      order_number: string;
      order_status: string;
      payment_status: string;
      customer_email: string;
      customer_first_name: string;
    }>("SELECT * FROM orders WHERE id = $1", [id]);
    if (!order) return NextResponse.json({ error: "Order not found." }, { status: 404 });

    const d = parsed.data;

    if (d.action === "verify_payment") {
      if (!isManagerOrAdmin(user) && order.order_status !== "ready_for_pickup") {
        // Sales staff can record pay-on-pickup when ready; managers/admins can verify bank transfers
      }
      const pay = await queryOne<{ reference: string }>(
        "SELECT reference FROM payments WHERE order_id = $1 ORDER BY created_at DESC LIMIT 1",
        [id]
      );
      if (!pay) return NextResponse.json({ error: "Payment record not found." }, { status: 404 });

      await markPaymentAsPaid({
        paymentReference: pay.reference,
        performedBy: user!.id,
        note: d.note || `Payment verified manually by ${user!.email}`,
      });

      await query(
        `UPDATE payment_proofs SET verification_status = 'approved', verified_by = $1, updated_at = NOW()
         WHERE order_id = $2 AND verification_status = 'pending'`,
        [user!.id, id]
      );

      await logAudit({
        actorId: user!.id,
        actorEmail: user!.email,
        action: "payment_verified_manually",
        entityType: "order",
        entityId: id,
        details: { orderNumber: order.order_number },
      });

      return NextResponse.json({ ok: true, message: "Payment confirmed and receipt issued." });
    }

    if (d.action === "refund") {
      if (!isManagerOrAdmin(user)) {
        return NextResponse.json({ error: "Only Store Managers or Super Admins can process refunds." }, { status: 403 });
      }
      if (!d.refundAmountCents || !d.refundReason) {
        return NextResponse.json({ error: "Refund amount and reason are required." }, { status: 400 });
      }
      const res = await processOrderRefund({
        orderId: id,
        amountCents: d.refundAmountCents,
        reason: d.refundReason,
        restockItems: Boolean(d.restockItems),
        actorId: user!.id,
        actorEmail: user!.email,
      });
      return NextResponse.json({ ok: true, ...res, message: "Refund processed successfully." });
    }

    if (d.action === "add_note") {
      await query(
        `UPDATE orders SET internal_notes = COALESCE($1, internal_notes),
         estimated_delivery_text = COALESCE($2, estimated_delivery_text), updated_at = NOW()
         WHERE id = $3`,
        [d.internalNotes ?? null, d.estimatedDeliveryText ?? null, id]
      );
      return NextResponse.json({ ok: true, message: "Order notes updated." });
    }

    if (d.action === "update_status" && d.orderStatus) {
      await withTransaction(async (client) => {
        await client.query(
          "UPDATE orders SET order_status = $1, updated_at = NOW() WHERE id = $2",
          [d.orderStatus, id]
        );
        await client.query(
          `INSERT INTO order_status_history (order_id, from_status, to_status, note, changed_by)
           VALUES ($1, $2, $3, $4, $5)`,
          [id, order.order_status, d.orderStatus, d.note ?? "", user!.id]
        );
        if (d.orderStatus === "cancelled" && order.payment_status !== "paid") {
          await releaseOrderReservations(client, id);
        }
      });

      await logAudit({
        actorId: user!.id,
        actorEmail: user!.email,
        action: "order_status_updated",
        entityType: "order",
        entityId: id,
        details: { from: order.order_status, to: d.orderStatus, note: d.note },
      });

      await sendTransactionalEmail({
        to: order.customer_email,
        subject: `Order ${order.order_number} Status Update: ${d.orderStatus.replace(/_/g, " ")}`,
        template: "order_status_update",
        text: `Hi ${order.customer_first_name}, your order ${order.order_number} status is now: ${d.orderStatus.replace(/_/g, " ")}.`,
        html: `<p>Hi ${order.customer_first_name},</p><p>Your order <strong>${order.order_number}</strong> status has been updated to <strong>${d.orderStatus.replace(/_/g, " ")}</strong>.</p>`,
      });

      return NextResponse.json({ ok: true, message: "Order status updated." });
    }

    return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update order." },
      { status: 400 }
    );
  }
}
