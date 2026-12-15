import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getSessionUser, isManagerOrAdmin } from "@/lib/auth";
import { savePublicProductImage } from "@/lib/storage";
import { logAudit } from "@/lib/audit";

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!isManagerOrAdmin(user)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    const productId = String(formData.get("productId") ?? "").trim();
    const altText = String(formData.get("altText") ?? "").trim();

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Image file is required." }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const saved = await savePublicProductImage(buffer);

    if (productId) {
      await query("UPDATE product_images SET is_primary = FALSE WHERE product_id = $1", [productId]);
      await query(
        `INSERT INTO product_images (product_id, url, alt_text, is_primary, display_order)
         VALUES ($1, $2, $3, TRUE, 0)`,
        [productId, saved.publicUrl, altText || "Product image"]
      );
      await logAudit({
        actorId: user!.id,
        actorEmail: user!.email,
        action: "product_image_uploaded",
        entityType: "product",
        entityId: productId,
        details: { url: saved.publicUrl },
      });
    }

    return NextResponse.json({ url: saved.publicUrl, message: "Image uploaded." }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Image upload failed." },
      { status: 400 }
    );
  }
}
