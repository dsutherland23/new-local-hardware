import { NextResponse } from "next/server";
import { query, queryOne } from "@/lib/db";
import { getActiveGatewayProvider, verifyWebhookSignature } from "@/lib/payment-gateway";
import { markPaymentAsFailedOrCancelled, markPaymentAsPaid } from "@/lib/orders";
import { logSystemError } from "@/lib/audit";

/**
 * Verified server-side payment gateway webhook handler.
 * Enforces:
 * 1. HMAC-SHA256 signature verification
 * 2. Idempotent event deduplication via payment_events.event_id
 * 3. Server-side amount reconciliation before marking payment paid
 */
export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const signature = request.headers.get("x-webhook-signature");

    const verified = verifyWebhookSignature(rawBody, signature);
    if (!verified) {
      await logSystemError({
        level: "warn",
        source: "payments/webhook",
        message: "Rejected webhook with invalid signature",
      });
      return NextResponse.json({ error: "Invalid webhook signature." }, { status: 401 });
    }

    const payload = JSON.parse(rawBody) as {
      eventId?: string;
      eventType?: string;
      paymentReference?: string;
      amountCents?: number;
      gatewayTransactionId?: string;
    };

    if (!payload.eventId || !payload.paymentReference || !payload.eventType) {
      return NextResponse.json({ error: "Missing required webhook fields." }, { status: 400 });
    }

    // Deduplicate webhook delivery
    const existingEvent = await queryOne<{ id: string }>(
      "SELECT id FROM payment_events WHERE event_id = $1",
      [payload.eventId]
    );
    if (existingEvent) {
      return NextResponse.json({ ok: true, duplicate: true });
    }

    const payment = await queryOne<{ id: string; order_id: string }>(
      "SELECT id, order_id FROM payments WHERE reference = $1",
      [payload.paymentReference]
    );

    await query(
      `INSERT INTO payment_events (payment_id, event_id, provider, event_type, signature_verified, payload_json)
       VALUES ($1, $2, $3, $4, TRUE, $5::jsonb)`,
      [payment?.id ?? null, payload.eventId, getActiveGatewayProvider(), payload.eventType, rawBody]
    );

    if (!payment) {
      return NextResponse.json({ error: "Payment reference not found." }, { status: 404 });
    }

    if (payload.eventType === "payment.succeeded") {
      await markPaymentAsPaid({
        paymentReference: payload.paymentReference,
        gatewayTransactionId: payload.gatewayTransactionId,
        verifiedAmountCents: payload.amountCents,
        note: "Card payment verified via gateway webhook",
      });
    } else if (payload.eventType === "payment.failed") {
      await markPaymentAsFailedOrCancelled({
        paymentReference: payload.paymentReference,
        status: "failed",
        note: "Card payment declined by gateway",
      });
    } else if (payload.eventType === "payment.cancelled") {
      await markPaymentAsFailedOrCancelled({
        paymentReference: payload.paymentReference,
        status: "cancelled",
        note: "Customer cancelled card payment",
      });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Webhook processing error";
    await logSystemError({
      level: "error",
      source: "payments/webhook",
      message,
    });
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
