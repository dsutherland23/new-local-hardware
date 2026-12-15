import crypto from "crypto";
import { withTransaction } from "./db";
import { cancelExpiredUnpaidOrders, commitOrderStockDeduction, releaseOrderReservations, reserveStockForOrder } from "./inventory";
import { priceCart } from "./pricing";
import { getSetting } from "./settings";
import { generateSecureToken } from "./password";
import { sendTransactionalEmail } from "./email";
import { formatJMD } from "./money";
import { logAudit } from "./audit";
import { getActiveGatewayProvider } from "./payment-gateway";

export interface CreateOrderInput {
  cartId: string;
  userId: string | null;
  customerFirstName: string;
  customerLastName: string;
  customerEmail: string;
  customerPhone: string;
  fulfilmentMethod: "delivery" | "pickup";
  paymentMethod: "card" | "bank_transfer" | "pay_on_pickup" | "cash_on_delivery";
  address?: {
    recipientName: string;
    recipientPhone: string;
    streetAddress: string;
    community: string;
    town: string;
    parish: string;
    landmark: string;
    deliveryInstructions: string;
  };
  idempotencyKey?: string;
}

function generateOrderNumber(): string {
  const now = new Date();
  const y = now.getFullYear().toString().slice(-2);
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  const rand = crypto.randomInt(10000, 99999);
  return `IBH-${y}${m}${d}-${rand}`;
}

export async function createOrderFromCart(input: CreateOrderInput) {
  const paymentConfig = await getSetting("payment_config");

  if (!paymentConfig.enabledMethods[input.paymentMethod]) {
    throw new Error("The selected payment method is not currently enabled.");
  }
  if (input.paymentMethod === "pay_on_pickup" && input.fulfilmentMethod !== "pickup") {
    throw new Error("Pay on Pickup is only available when In-Store Pickup is selected.");
  }

  // Revalidate prices, stock, coupon, and delivery fee authoritatively on the server
  await cancelExpiredUnpaidOrders();
  const priced = await priceCart({
    cartId: input.cartId,
    fulfilmentMethod: input.fulfilmentMethod,
    parish: input.address?.parish,
    community: input.address?.community,
  });

  if (priced.items.length === 0) {
    throw new Error("Your shopping cart is empty.");
  }
  if (!priced.canCheckout) {
    const firstIssue =
      priced.items.find((i) => i.stockIssue)?.stockIssue ||
      priced.deliveryQuote?.reason ||
      "Cart contains items that cannot be checked out.";
    throw new Error(firstIssue);
  }

  const result = await withTransaction(async (client) => {
    // Idempotency check
    if (input.idempotencyKey) {
      const existing = await client.query<{
        id: string;
        order_number: string;
        guest_access_token: string;
        total_cents: string;
        payment_status: string;
        order_status: string;
      }>("SELECT id, order_number, guest_access_token, total_cents, payment_status, order_status FROM orders WHERE idempotency_key = $1", [
        input.idempotencyKey,
      ]);
      if (existing.rows[0]) {
        const payRow = await client.query<{ reference: string }>(
          "SELECT reference FROM payments WHERE order_id = $1 ORDER BY created_at DESC LIMIT 1",
          [existing.rows[0].id]
        );
        return {
          orderId: existing.rows[0].id,
          orderNumber: existing.rows[0].order_number,
          guestAccessToken: existing.rows[0].guest_access_token,
          paymentReference: payRow.rows[0]?.reference ?? "",
          totalCents: Number(existing.rows[0].total_cents),
          paymentStatus: existing.rows[0].payment_status,
          orderStatus: existing.rows[0].order_status,
        };
      }
    }

    const orderNumber = generateOrderNumber();
    const guestAccessToken = generateSecureToken(24);

    // Determine initial statuses per PRD Section 17.2
    let orderStatus: string = "pending_payment";
    let paymentStatus: string = "pending";
    if (input.paymentMethod === "bank_transfer") {
      orderStatus = "pending_payment";
      paymentStatus = "awaiting_verification";
    } else if (input.paymentMethod === "pay_on_pickup" || input.paymentMethod === "cash_on_delivery") {
      orderStatus = "confirmed";
      paymentStatus = "unpaid";
    }

    const orderRes = await client.query<{ id: string }>(
      `INSERT INTO orders (
        order_number, user_id, guest_access_token,
        customer_first_name, customer_last_name, customer_email, customer_phone,
        fulfilment_method, order_status, payment_status, payment_method,
        subtotal_cents, discount_cents, tax_cents, delivery_fee_cents, total_cents,
        tax_inclusive, promotion_id, coupon_code, estimated_delivery_text, idempotency_key
      ) VALUES (
        $1, $2, $3,
        $4, $5, $6, $7,
        $8, $9, $10, $11,
        $12, $13, $14, $15, $16,
        $17, $18, $19, $20, $21
      ) RETURNING id`,
      [
        orderNumber,
        input.userId,
        guestAccessToken,
        input.customerFirstName,
        input.customerLastName,
        input.customerEmail,
        input.customerPhone,
        input.fulfilmentMethod,
        orderStatus,
        paymentStatus,
        input.paymentMethod,
        priced.subtotalCents,
        priced.discountCents,
        priced.taxCents,
        priced.deliveryFeeCents,
        priced.totalCents,
        priced.taxInclusive,
        priced.appliedPromotion?.id ?? null,
        priced.appliedPromotion?.code ?? null,
        priced.deliveryQuote?.estimatedDays ?? "",
        input.idempotencyKey ?? null,
      ]
    );
    const orderId = orderRes.rows[0].id;

    // Insert immutable order item snapshots
    for (const item of priced.items) {
      await client.query(
        `INSERT INTO order_items (
          order_id, product_id, variant_id, sku_snapshot, name_snapshot, variant_title_snapshot,
          selling_unit_snapshot, quantity, unit_price_cents, discount_cents, tax_rate_bps_snapshot,
          tax_cents, line_total_cents
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 0, $10, $11, $12)`,
        [
          orderId,
          item.productId,
          item.variantId,
          item.sku,
          item.name,
          item.variantTitle,
          item.sellingUnit,
          item.quantity,
          item.unitPriceCents,
          item.taxRateBps,
          item.lineTaxCents,
          item.lineSubtotalCents,
        ]
      );
    }

    // Insert immutable delivery address snapshot
    if (input.fulfilmentMethod === "delivery" && input.address) {
      await client.query(
        `INSERT INTO order_addresses (
          order_id, recipient_name, recipient_phone, street_address,
          community, town, parish, landmark, delivery_instructions
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          orderId,
          input.address.recipientName,
          input.address.recipientPhone,
          input.address.streetAddress,
          input.address.community,
          input.address.town,
          input.address.parish,
          input.address.landmark,
          input.address.deliveryInstructions,
        ]
      );
    }

    // Reserve stock transactionally (row-locked)
    const expiryMinutes =
      input.paymentMethod === "bank_transfer"
        ? 48 * 60
        : paymentConfig.reservationExpiryMinutes || 30;
    await reserveStockForOrder(
      client,
      orderId,
      priced.items.map((i) => ({
        productId: i.productId,
        variantId: i.variantId,
        quantity: i.quantity,
        name: i.name,
      })),
      expiryMinutes
    );

    // For pay_on_pickup / COD, order is immediately confirmed -> deduct stock once
    if (orderStatus === "confirmed") {
      await commitOrderStockDeduction(client, orderId, input.userId);
    }

    // Record promotion redemption
    if (priced.appliedPromotion) {
      await client.query(
        `INSERT INTO promotion_redemptions (promotion_id, order_id, user_id, discount_cents)
         VALUES ($1, $2, $3, $4)`,
        [priced.appliedPromotion.id, orderId, input.userId, priced.appliedPromotion.discountCents]
      );
      await client.query(
        `UPDATE promotions SET usage_count = usage_count + 1, updated_at = NOW() WHERE id = $1`,
        [priced.appliedPromotion.id]
      );
    }

    // Create payment record
    const paymentReference = `PAY-${orderNumber}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
    const provider =
      input.paymentMethod === "card"
        ? getActiveGatewayProvider()
        : input.paymentMethod;
    await client.query(
      `INSERT INTO payments (order_id, reference, provider, method, amount_cents, currency, status)
       VALUES ($1, $2, $3, $4, $5, 'JMD', $6)`,
      [orderId, paymentReference, provider, input.paymentMethod, priced.totalCents, paymentStatus]
    );

    // Create invoice record
    const invoiceNumber = `INV-${orderNumber.replace("IBH-", "")}`;
    await client.query(
      `INSERT INTO invoices (invoice_number, order_id, snapshot_json)
       VALUES ($1, $2, $3::jsonb)`,
      [invoiceNumber, orderId, JSON.stringify({ orderNumber, totalCents: priced.totalCents })]
    );

    // Initial order status history
    await client.query(
      `INSERT INTO order_status_history (order_id, from_status, to_status, note, changed_by)
       VALUES ($1, NULL, $2, $3, $4)`,
      [orderId, orderStatus, `Order created (${input.paymentMethod.replace(/_/g, " ")})`, input.userId]
    );

    // Clear cart items & coupon
    await client.query("DELETE FROM cart_items WHERE cart_id = $1", [input.cartId]);
    await client.query("UPDATE carts SET coupon_code = NULL, updated_at = NOW() WHERE id = $1", [
      input.cartId,
    ]);

    return {
      orderId,
      orderNumber,
      guestAccessToken,
      paymentReference,
      totalCents: priced.totalCents,
      paymentStatus,
      orderStatus,
    };
  });

  // Send standard transactional order confirmation email
  const storeName = (await getSetting("business_profile")).storeName;
  await sendTransactionalEmail({
    to: input.customerEmail,
    subject: `Order ${result.orderNumber} Received — ${storeName}`,
    template: "order_confirmation",
    text: `Thank you ${input.customerFirstName}. Your order ${result.orderNumber} totaling ${formatJMD(result.totalCents)} has been received. Status: ${result.orderStatus}.`,
    html: `<p>Hi ${input.customerFirstName},</p><p>Thank you for shopping with <strong>${storeName}</strong>.</p><p><strong>Order Number:</strong> ${result.orderNumber}<br/><strong>Total:</strong> ${formatJMD(result.totalCents)}<br/><strong>Payment Status:</strong> ${result.paymentStatus.replace(/_/g, " ")}</p>`,
  });

  return result;
}

/**
 * Authoritative server-side payment confirmation (called by verified webhook, bank transfer approval, or pickup payment collection).
 * Deducts inventory exactly once, confirms the order, and issues a payment receipt.
 */
export async function markPaymentAsPaid(params: {
  paymentReference: string;
  gatewayTransactionId?: string;
  verifiedAmountCents?: number;
  performedBy?: string | null;
  note?: string;
}): Promise<{ orderId: string; orderNumber: string; receiptNumber: string }> {
  const result = await withTransaction(async (client) => {
    const payRes = await client.query<{
      id: string;
      order_id: string;
      amount_cents: string;
      status: string;
    }>("SELECT id, order_id, amount_cents, status FROM payments WHERE reference = $1 FOR UPDATE", [
      params.paymentReference,
    ]);
    const payment = payRes.rows[0];
    if (!payment) throw new Error("Payment reference not found.");

    const expectedAmount = Number(payment.amount_cents);
    if (
      params.verifiedAmountCents != null &&
      params.verifiedAmountCents !== expectedAmount
    ) {
      throw new Error(
        `Payment amount mismatch: expected ${expectedAmount} cents, received ${params.verifiedAmountCents} cents.`
      );
    }

    const orderRes = await client.query<{
      id: string;
      order_number: string;
      order_status: string;
      customer_email: string;
      customer_first_name: string;
    }>("SELECT id, order_number, order_status, customer_email, customer_first_name FROM orders WHERE id = $1 FOR UPDATE", [
      payment.order_id,
    ]);
    const order = orderRes.rows[0];

    if (payment.status === "paid") {
      const existingReceipt = await client.query<{ receipt_number: string }>(
        "SELECT receipt_number FROM receipts WHERE payment_id = $1 LIMIT 1",
        [payment.id]
      );
      return {
        orderId: order.id,
        orderNumber: order.order_number,
        receiptNumber: existingReceipt.rows[0]?.receipt_number ?? "",
        customerEmail: order.customer_email,
        customerFirstName: order.customer_first_name,
        amountCents: expectedAmount,
        alreadyPaid: true,
      };
    }

    await client.query(
      `UPDATE payments
       SET status = 'paid', gateway_transaction_id = COALESCE($2, gateway_transaction_id),
           verified_at = NOW(), updated_at = NOW()
       WHERE id = $1`,
      [payment.id, params.gatewayTransactionId ?? null]
    );

    // A verified payment landing after an unpaid-order expiry still confirms the order
    // (stock deduction throws and is logged for review if inventory is no longer available).
    const newOrderStatus =
      order.order_status === "pending_payment" || order.order_status === "cancelled"
        ? "confirmed"
        : order.order_status;

    await client.query(
      `UPDATE orders
       SET payment_status = 'paid', order_status = $2, updated_at = NOW()
       WHERE id = $1`,
      [order.id, newOrderStatus]
    );

    if (newOrderStatus !== order.order_status) {
      await client.query(
        `INSERT INTO order_status_history (order_id, from_status, to_status, note, changed_by)
         VALUES ($1, $2, $3, $4, $5)`,
        [order.id, order.order_status, newOrderStatus, params.note ?? "Payment verified", params.performedBy ?? null]
      );
    }

    // Deduct stock exactly once
    await commitOrderStockDeduction(client, order.id, params.performedBy ?? null);

    // Issue official receipt (only for payments actually received)
    const receiptNumber = `RCP-${order.order_number.replace("IBH-", "")}`;
    await client.query(
      `INSERT INTO receipts (receipt_number, order_id, payment_id, amount_cents, snapshot_json)
       VALUES ($1, $2, $3, $4, $5::jsonb)
       ON CONFLICT (receipt_number) DO NOTHING`,
      [
        receiptNumber,
        order.id,
        payment.id,
        expectedAmount,
        JSON.stringify({ orderNumber: order.order_number, amountCents: expectedAmount }),
      ]
    );

    // Increment product popularity scores
    await client.query(
      `UPDATE products p
       SET popularity_score = popularity_score + 1
       FROM order_items oi
       WHERE oi.order_id = $1 AND oi.product_id = p.id`,
      [order.id]
    );

    return {
      orderId: order.id,
      orderNumber: order.order_number,
      receiptNumber,
      customerEmail: order.customer_email,
      customerFirstName: order.customer_first_name,
      amountCents: expectedAmount,
      alreadyPaid: false,
    };
  });

  if (!result.alreadyPaid) {
    await sendTransactionalEmail({
      to: result.customerEmail,
      subject: `Payment Confirmed & Receipt ${result.receiptNumber} — Order ${result.orderNumber}`,
      template: "payment_confirmation",
      text: `Hi ${result.customerFirstName}, your payment of ${formatJMD(result.amountCents)} for order ${result.orderNumber} has been verified. Receipt #${result.receiptNumber}.`,
      html: `<p>Hi ${result.customerFirstName},</p><p>We have confirmed your payment of <strong>${formatJMD(result.amountCents)}</strong> for order <strong>${result.orderNumber}</strong>.</p><p>Receipt Number: <strong>${result.receiptNumber}</strong></p>`,
    });
  }

  return {
    orderId: result.orderId,
    orderNumber: result.orderNumber,
    receiptNumber: result.receiptNumber,
  };
}

export async function markPaymentAsFailedOrCancelled(params: {
  paymentReference: string;
  status: "failed" | "cancelled";
  note?: string;
}): Promise<void> {
  await withTransaction(async (client) => {
    const payRes = await client.query<{ id: string; order_id: string; status: string }>(
      "SELECT id, order_id, status FROM payments WHERE reference = $1 FOR UPDATE",
      [params.paymentReference]
    );
    const payment = payRes.rows[0];
    if (!payment || payment.status === "paid") return;

    await client.query(
      `UPDATE payments SET status = $2, updated_at = NOW() WHERE id = $1`,
      [payment.id, params.status]
    );

    await client.query(
      `UPDATE orders SET payment_status = $2, order_status = 'cancelled', updated_at = NOW() WHERE id = $1 AND payment_status <> 'paid'`,
      [payment.order_id, params.status]
    );

    await releaseOrderReservations(client, payment.order_id);

    await client.query(
      `INSERT INTO order_status_history (order_id, from_status, to_status, note)
       VALUES ($1, 'pending_payment', 'cancelled', $2)`,
      [payment.order_id, params.note ?? `Payment ${params.status}`]
    );
  });
}

export async function processOrderRefund(params: {
  orderId: string;
  amountCents: number;
  reason: string;
  restockItems: boolean;
  actorId: string;
  actorEmail: string;
}): Promise<{ refundId: string; newPaymentStatus: string }> {
  const result = await withTransaction(async (client) => {
    const payRes = await client.query<{
      id: string;
      amount_cents: string;
      status: string;
    }>(
      `SELECT id, amount_cents, status FROM payments
       WHERE order_id = $1 AND status IN ('paid', 'partially_refunded')
       ORDER BY created_at DESC LIMIT 1 FOR UPDATE`,
      [params.orderId]
    );
    const payment = payRes.rows[0];
    if (!payment) {
      throw new Error("No paid payment found for this order to refund.");
    }

    const existingRefunds = await client.query<{ total: string }>(
      `SELECT COALESCE(SUM(amount_cents), 0)::text AS total FROM refunds WHERE payment_id = $1 AND status = 'completed'`,
      [payment.id]
    );
    const alreadyRefunded = Number(existingRefunds.rows[0].total);
    const maxRefundable = Number(payment.amount_cents) - alreadyRefunded;

    if (params.amountCents <= 0 || params.amountCents > maxRefundable) {
      throw new Error(`Refund amount must be between J$0.01 and ${formatJMD(maxRefundable)}.`);
    }

    const refRes = await client.query<{ id: string }>(
      `INSERT INTO refunds (order_id, payment_id, amount_cents, reason, status, restock_items, processed_by)
       VALUES ($1, $2, $3, $4, 'completed', $5, $6) RETURNING id`,
      [params.orderId, payment.id, params.amountCents, params.reason, params.restockItems, params.actorId]
    );

    const newTotalRefunded = alreadyRefunded + params.amountCents;
    const newPaymentStatus =
      newTotalRefunded >= Number(payment.amount_cents) ? "refunded" : "partially_refunded";

    await client.query(`UPDATE payments SET status = $2, updated_at = NOW() WHERE id = $1`, [
      payment.id,
      newPaymentStatus,
    ]);
    await client.query(`UPDATE orders SET payment_status = $2, updated_at = NOW() WHERE id = $1`, [
      params.orderId,
      newPaymentStatus,
    ]);

    // Per PRD 16.2: Refunds must NOT automatically return damaged or unreturned items to stock;
    // restocking happens ONLY when explicitly authorized via restockItems = true.
    if (params.restockItems) {
      const items = await client.query<{
        product_id: string | null;
        variant_id: string | null;
        quantity: string;
      }>("SELECT product_id, variant_id, quantity FROM order_items WHERE order_id = $1", [
        params.orderId,
      ]);
      for (const item of items.rows) {
        if (!item.product_id) continue;
        const invRes = await client.query<{ id: string; quantity_on_hand: string }>(
          item.variant_id
            ? "SELECT id, quantity_on_hand FROM inventory WHERE product_id = $1 AND variant_id = $2 FOR UPDATE"
            : "SELECT id, quantity_on_hand FROM inventory WHERE product_id = $1 AND variant_id IS NULL FOR UPDATE",
          item.variant_id ? [item.product_id, item.variant_id] : [item.product_id]
        );
        const inv = invRes.rows[0];
        if (!inv) continue;
        const before = Number(inv.quantity_on_hand);
        const qty = Number(item.quantity);
        const after = before + qty;
        await client.query(
          "UPDATE inventory SET quantity_on_hand = $1, updated_at = NOW() WHERE id = $2",
          [after, inv.id]
        );
        await client.query(
          `INSERT INTO inventory_movements
           (inventory_id, product_id, variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, reference_type, reference_id, performed_by)
           VALUES ($1, $2, $3, 'return_restock', $4, $5, $6, $7, 'refund', $8, $9)`,
          [inv.id, item.product_id, item.variant_id, qty, before, after, `Restocked from refund: ${params.reason}`, refRes.rows[0].id, params.actorId]
        );
      }
    }

    return { refundId: refRes.rows[0].id, newPaymentStatus };
  });

  await logAudit({
    actorId: params.actorId,
    actorEmail: params.actorEmail,
    action: "refund_processed",
    entityType: "order",
    entityId: params.orderId,
    details: {
      refundId: result.refundId,
      amountCents: params.amountCents,
      restockItems: params.restockItems,
      reason: params.reason,
    },
  });

  return result;
}
