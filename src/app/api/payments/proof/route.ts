import { NextResponse } from "next/server";
import { query, queryOne } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { savePrivatePaymentProof } from "@/lib/storage";

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const orderNumber = String(formData.get("orderNumber") ?? "").trim();
    const guestToken = String(formData.get("token") ?? "").trim();
    const file = formData.get("file");

    if (!orderNumber || !(file instanceof File)) {
      return NextResponse.json(
        { error: "Order number and payment proof file are required." },
        { status: 400 }
      );
    }

    const user = await getSessionUser();
    const order = await queryOne<{
      id: string;
      user_id: string | null;
      guest_access_token: string;
      payment_method: string;
    }>("SELECT id, user_id, guest_access_token, payment_method FROM orders WHERE order_number = $1", [
      orderNumber,
    ]);

    if (!order) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }

    const authorized =
      (user && order.user_id === user.id) ||
      (guestToken && guestToken === order.guest_access_token);

    if (!authorized) {
      return NextResponse.json({ error: "Unauthorized to upload proof for this order." }, { status: 403 });
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const saved = await savePrivatePaymentProof(buffer);

    const payment = await queryOne<{ id: string }>(
      "SELECT id FROM payments WHERE order_id = $1 ORDER BY created_at DESC LIMIT 1",
      [order.id]
    );

    const proofRes = await queryOne<{ id: string }>(
      `INSERT INTO payment_proofs (order_id, payment_id, file_path, original_filename, mime_type, size_bytes, uploaded_by, verification_status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending') RETURNING id`,
      [order.id, payment?.id ?? null, saved.filePath, file.name, saved.mimeType, saved.sizeBytes, user?.id ?? null]
    );

    await query(
      `UPDATE orders SET payment_status = 'awaiting_verification', updated_at = NOW()
       WHERE id = $1 AND payment_status IN ('unpaid', 'pending', 'awaiting_verification')`,
      [order.id]
    );

    return NextResponse.json(
      {
        proofId: proofRes!.id,
        message: "Proof of payment uploaded securely. Our team will verify your bank transfer shortly.",
      },
      { status: 201 }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to upload payment proof.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
