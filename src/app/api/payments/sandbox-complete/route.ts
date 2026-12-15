import { NextResponse } from "next/server";
import crypto from "crypto";
import { z } from "zod";
import { queryOne } from "@/lib/db";
import { createSignedWebhookPayload, getActiveGatewayProvider } from "@/lib/payment-gateway";

const schema = z.object({
  paymentReference: z.string().min(4),
  outcome: z.enum(["succeeded", "failed", "cancelled"]),
});

/**
 * Sandbox-only helper used by the Hosted Sandbox Payment Page.
 * It generates a properly signed webhook payload and invokes the exact same /api/payments/webhook handler.
 */
export async function POST(request: Request) {
  if (getActiveGatewayProvider() !== "sandbox") {
    return NextResponse.json({ error: "Sandbox simulator is disabled in live mode." }, { status: 403 });
  }

  try {
    const body = await request.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid sandbox payment action." }, { status: 400 });
    }

    const payment = await queryOne<{
      reference: string;
      amount_cents: string;
      order_number: string;
      guest_access_token: string;
    }>(
      `SELECT p.reference, p.amount_cents, o.order_number, o.guest_access_token
       FROM payments p JOIN orders o ON o.id = p.order_id
       WHERE p.reference = $1`,
      [parsed.data.paymentReference]
    );

    if (!payment) {
      return NextResponse.json({ error: "Payment reference not found." }, { status: 404 });
    }

    const eventPayload = {
      eventId: `sbx_evt_${crypto.randomBytes(8).toString("hex")}`,
      eventType: `payment.${parsed.data.outcome}`,
      paymentReference: payment.reference,
      amountCents: Number(payment.amount_cents),
      gatewayTransactionId: `SBX-TXN-${crypto.randomInt(100000, 999999)}`,
    };

    const { rawBody, signature } = createSignedWebhookPayload(eventPayload);

    // Call our own webhook route handler directly so signature verification & idempotency are exercised end-to-end
    const { POST: webhookPost } = await import("../webhook/route");
    const webhookReq = new Request("http://localhost/api/payments/webhook", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-webhook-signature": signature,
      },
      body: rawBody,
    });
    const webhookRes = await webhookPost(webhookReq);
    if (!webhookRes.ok) {
      const errJson = await webhookRes.json();
      return NextResponse.json({ error: errJson.error || "Webhook verification failed" }, { status: 400 });
    }

    return NextResponse.json({
      ok: true,
      redirectUrl: `/order-confirmation/${payment.order_number}?token=${payment.guest_access_token}`,
    });
  } catch (err) {
    console.error("Sandbox complete error:", err);
    return NextResponse.json({ error: "Failed to simulate payment." }, { status: 500 });
  }
}
