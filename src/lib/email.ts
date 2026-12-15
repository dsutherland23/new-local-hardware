import { query } from "./db";

export interface EmailPayload {
  to: string;
  subject: string;
  template:
    | "email_verification"
    | "password_reset"
    | "order_confirmation"
    | "payment_confirmation"
    | "order_status_update"
    | "receipt_delivery";
  text: string;
  html: string;
}

/**
 * Standard transactional email dispatcher only (no marketing automation).
 * Persists every outgoing transactional email to `email_outbox` for auditing & local verification,
 * and dispatches via Resend when EMAIL_PROVIDER=resend & RESEND_API_KEY are set.
 */
export async function sendTransactionalEmail(payload: EmailPayload): Promise<void> {
  let status = "sent";
  if (process.env.EMAIL_PROVIDER === "resend" && process.env.RESEND_API_KEY) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: process.env.EMAIL_FROM ?? "orders@islandbuildersja.com",
          to: [payload.to],
          subject: payload.subject,
          text: payload.text,
          html: payload.html,
        }),
      });
      if (!res.ok) status = "failed";
    } catch {
      status = "failed";
    }
  }

  await query(
    `INSERT INTO email_outbox (to_email, subject, template, text_body, html_body, status)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [payload.to, payload.subject, payload.template, payload.text, payload.html, status]
  );
}
