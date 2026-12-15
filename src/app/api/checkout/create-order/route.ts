import { NextResponse } from "next/server";
import { z } from "zod";
import { getOrCreateActiveCart } from "@/lib/cart-server";
import { createOrderFromCart } from "@/lib/orders";
import { initializeHostedPayment } from "@/lib/payment-gateway";

const createOrderSchema = z.object({
  customerFirstName: z.string().trim().min(1, "First name is required").max(80),
  customerLastName: z.string().trim().min(1, "Last name is required").max(80),
  customerEmail: z.string().trim().email("Valid email address is required"),
  customerPhone: z.string().trim().min(7, "Telephone number is required").max(30),
  fulfilmentMethod: z.enum(["delivery", "pickup"]),
  paymentMethod: z.enum(["card", "bank_transfer", "pay_on_pickup", "cash_on_delivery"]),
  acceptTerms: z.literal(true, { error: "You must accept the terms and conditions." }),
  idempotencyKey: z.string().max(120).optional(),
  address: z
    .object({
      recipientName: z.string().trim().min(1, "Recipient name is required"),
      recipientPhone: z.string().trim().min(7, "Recipient phone is required"),
      streetAddress: z.string().trim().min(3, "Street address is required"),
      community: z.string().trim().optional().default(""),
      town: z.string().trim().min(2, "Town is required"),
      parish: z.string().trim().min(2, "Parish is required"),
      landmark: z.string().trim().optional().default(""),
      deliveryInstructions: z.string().trim().optional().default(""),
    })
    .optional(),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = createOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid checkout form." },
        { status: 400 }
      );
    }

    if (parsed.data.fulfilmentMethod === "delivery" && !parsed.data.address) {
      return NextResponse.json(
        { error: "Delivery address is required when delivery is selected." },
        { status: 400 }
      );
    }

    const { cartId, userId } = await getOrCreateActiveCart();

    const order = await createOrderFromCart({
      cartId,
      userId,
      customerFirstName: parsed.data.customerFirstName,
      customerLastName: parsed.data.customerLastName,
      customerEmail: parsed.data.customerEmail,
      customerPhone: parsed.data.customerPhone,
      fulfilmentMethod: parsed.data.fulfilmentMethod,
      paymentMethod: parsed.data.paymentMethod,
      address: parsed.data.address,
      idempotencyKey: parsed.data.idempotencyKey,
    });

    let hostedPaymentUrl: string | null = null;
    if (parsed.data.paymentMethod === "card") {
      const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
      const init = await initializeHostedPayment({
        orderId: order.orderId,
        orderNumber: order.orderNumber,
        paymentReference: order.paymentReference,
        amountCents: order.totalCents,
        currency: "JMD",
        customerEmail: parsed.data.customerEmail,
        customerName: `${parsed.data.customerFirstName} ${parsed.data.customerLastName}`,
        returnUrl: `${baseUrl}/order-confirmation/${order.orderNumber}?token=${order.guestAccessToken}`,
      });
      hostedPaymentUrl = init.hostedPaymentUrl;
    }

    return NextResponse.json(
      {
        ...order,
        hostedPaymentUrl,
      },
      { status: 201 }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to create order.";
    const status = message.includes("Insufficient stock") || message.includes("unavailable") ? 409 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
