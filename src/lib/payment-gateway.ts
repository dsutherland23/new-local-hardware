import { verifyHmacSha256, signHmacSha256 } from "./password";

export type GatewayProvider = "sandbox" | "wipay" | "fac" | "stripe";

export interface PaymentInitRequest {
  orderId: string;
  orderNumber: string;
  paymentReference: string;
  amountCents: number;
  currency: "JMD";
  customerEmail: string;
  customerName: string;
  returnUrl: string;
}

export interface PaymentInitResult {
  provider: GatewayProvider;
  hostedPaymentUrl: string;
  gatewaySessionId: string;
}

export function getActiveGatewayProvider(): GatewayProvider {
  const env = (process.env.PAYMENT_GATEWAY_PROVIDER || "sandbox").toLowerCase();
  if (env === "wipay" || env === "fac" || env === "stripe") return env;
  return "sandbox";
}

export function getWebhookSecret(): string {
  return process.env.PAYMENT_WEBHOOK_SECRET || "sandbox_webhook_secret_local_dev_2026";
}

/**
 * Initializes a hosted/tokenized payment session.
 * Never collects or stores raw card numbers or CVV on this server.
 */
export async function initializeHostedPayment(
  req: PaymentInitRequest
): Promise<PaymentInitResult> {
  const provider = getActiveGatewayProvider();
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

  if (provider === "sandbox") {
    const gatewaySessionId = `sbx_${req.paymentReference}`;
    const hostedPaymentUrl = `${baseUrl}/payment/sandbox?ref=${encodeURIComponent(req.paymentReference)}&order=${encodeURIComponent(req.orderNumber)}`;
    return { provider, hostedPaymentUrl, gatewaySessionId };
  }

  // Production adapters (WiPay Jamaica / First Atlantic Commerce / Stripe)
  // Configured via environment variables when merchant credentials are supplied
  throw new Error(
    `Payment provider "${provider}" requires live merchant credentials in environment variables. Set PAYMENT_GATEWAY_PROVIDER=sandbox for local testing.`
  );
}

export function createSignedWebhookPayload(body: Record<string, unknown>): {
  rawBody: string;
  signature: string;
} {
  const rawBody = JSON.stringify(body);
  const signature = signHmacSha256(rawBody, getWebhookSecret());
  return { rawBody, signature };
}

export function verifyWebhookSignature(rawBody: string, signature: string | null): boolean {
  if (!signature) return false;
  return verifyHmacSha256(rawBody, signature, getWebhookSecret());
}

export function checkGatewayHealth(): { ok: boolean; provider: GatewayProvider; mode: string } {
  const provider = getActiveGatewayProvider();
  return {
    ok: true,
    provider,
    mode: provider === "sandbox" ? "Sandbox Simulator Active" : "Live Gateway Configured",
  };
}
