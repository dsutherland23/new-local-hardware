import fs from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { z } from "zod";
import { query, queryOne, withTransaction } from "@/lib/db";
import { getSessionUser, isManagerOrAdmin } from "@/lib/auth";
import { savePublicProductImage, deleteUploadedFileByUrl } from "@/lib/storage";
import { logAudit } from "@/lib/audit";

const MAX_IMAGES_PER_PRODUCT = 10;

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!isManagerOrAdmin(user)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await context.params;
  const res = await query(
    `SELECT id, url, alt_text, is_primary, display_order, created_at
     FROM product_images
     WHERE product_id = $1
     ORDER BY is_primary DESC, display_order ASC, created_at ASC`,
    [id]
  );
  return NextResponse.json({ images: res.rows });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!isManagerOrAdmin(user)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const { id: productId } = await context.params;
    const product = await queryOne<{ id: string; name: string }>(
      "SELECT id, name FROM products WHERE id = $1",
      [productId]
    );
    if (!product) {
      return NextResponse.json({ error: "Product not found." }, { status: 404 });
    }

    const formData = await request.formData();
    const rawFiles = [...formData.getAll("files"), ...formData.getAll("file")].filter(
      (f): f is File => f instanceof File
    );
    if (rawFiles.length === 0) {
      return NextResponse.json({ error: "Select at least one image file." }, { status: 400 });
    }

    const existing = await query<{ id: string; is_primary: boolean; display_order: number }>(
      "SELECT id, is_primary, display_order FROM product_images WHERE product_id = $1",
      [productId]
    );
    if (existing.rows.length + rawFiles.length > MAX_IMAGES_PER_PRODUCT) {
      return NextResponse.json(
        { error: `Maximum ${MAX_IMAGES_PER_PRODUCT} images allowed per product.` },
        { status: 400 }
      );
    }

    let hasPrimary = existing.rows.some((r) => r.is_primary);
    let nextOrder =
      existing.rows.length > 0
        ? Math.max(...existing.rows.map((r) => Number(r.display_order))) + 1
        : 0;

    const uploaded: { id: string; url: string; alt_text: string; is_primary: boolean; display_order: number }[] = [];

    for (const file of rawFiles) {
      const buffer = Buffer.from(await file.arrayBuffer());
      const saved = await savePublicProductImage(buffer);
      const isPrimary = !hasPrimary;
      hasPrimary = true;

      const ins = await queryOne<{
        id: string;
        url: string;
        alt_text: string;
        is_primary: boolean;
        display_order: number;
      }>(
        `INSERT INTO product_images (product_id, url, alt_text, is_primary, display_order)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, url, alt_text, is_primary, display_order`,
        [productId, saved.publicUrl, product.name, isPrimary, nextOrder++]
      );
      if (ins) uploaded.push(ins);
    }

    await logAudit({
      actorId: user!.id,
      actorEmail: user!.email,
      action: "product_images_uploaded",
      entityType: "product",
      entityId: productId,
      details: { count: uploaded.length },
    });

    const allRes = await query(
      `SELECT id, url, alt_text, is_primary, display_order
       FROM product_images WHERE product_id = $1
       ORDER BY is_primary DESC, display_order ASC, created_at ASC`,
      [productId]
    );

    return NextResponse.json(
      {
        images: allRes.rows,
        message: `Uploaded ${uploaded.length} ${uploaded.length === 1 ? "image" : "images"}.`,
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to upload product images." },
      { status: 400 }
    );
  }
}

const patchSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("set_primary"), imageId: z.string().uuid() }),
  z.object({ action: z.literal("update_alt"), imageId: z.string().uuid(), altText: z.string().max(240) }),
  z.object({ action: z.literal("reorder"), orderedIds: z.array(z.string().uuid()).min(1) }),
]);

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!isManagerOrAdmin(user)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id: productId } = await context.params;
  const parsed = patchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid image update request." }, { status: 400 });
  }

  const d = parsed.data;
  await withTransaction(async (client) => {
    if (d.action === "set_primary") {
      await client.query("UPDATE product_images SET is_primary = FALSE WHERE product_id = $1", [productId]);
      await client.query(
        "UPDATE product_images SET is_primary = TRUE, display_order = 0 WHERE id = $1 AND product_id = $2",
        [d.imageId, productId]
      );
    } else if (d.action === "update_alt") {
      await client.query(
        "UPDATE product_images SET alt_text = $1 WHERE id = $2 AND product_id = $3",
        [d.altText.trim(), d.imageId, productId]
      );
    } else if (d.action === "reorder") {
      for (let i = 0; i < d.orderedIds.length; i++) {
        await client.query(
          "UPDATE product_images SET display_order = $1 WHERE id = $2 AND product_id = $3",
          [i, d.orderedIds[i], productId]
        );
      }
    }
  });

  const allRes = await query(
    `SELECT id, url, alt_text, is_primary, display_order
     FROM product_images WHERE product_id = $1
     ORDER BY is_primary DESC, display_order ASC, created_at ASC`,
    [productId]
  );
  return NextResponse.json({ images: allRes.rows, message: "Gallery updated." });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!isManagerOrAdmin(user)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id: productId } = await context.params;
  const { searchParams } = new URL(request.url);
  const imageId = searchParams.get("imageId");
  if (!imageId) {
    return NextResponse.json({ error: "imageId is required." }, { status: 400 });
  }

  const img = await queryOne<{ id: string; url: string; is_primary: boolean }>(
    "SELECT id, url, is_primary FROM product_images WHERE id = $1 AND product_id = $2",
    [imageId, productId]
  );
  if (!img) {
    return NextResponse.json({ error: "Image not found." }, { status: 404 });
  }

  await query("DELETE FROM product_images WHERE id = $1", [imageId]);

  // Promote next remaining image to primary if we deleted the primary
  if (img.is_primary) {
    await query(
      `UPDATE product_images SET is_primary = TRUE
       WHERE id = (SELECT id FROM product_images WHERE product_id = $1 ORDER BY display_order ASC LIMIT 1)`,
      [productId]
    );
  }

  // Clean up from DB uploaded_files or local disk
  if (img.url.startsWith("/api/uploads/products/")) {
    await deleteUploadedFileByUrl(img.url);
    const fname = path.basename(img.url);
    const full = path.join(process.cwd(), "public", "uploads", "products", fname);
    if (fs.existsSync(full)) {
      fs.unlinkSync(full);
    }
  }

  const allRes = await query(
    `SELECT id, url, alt_text, is_primary, display_order
     FROM product_images WHERE product_id = $1
     ORDER BY is_primary DESC, display_order ASC, created_at ASC`,
    [productId]
  );
  return NextResponse.json({ images: allRes.rows, message: "Image removed." });
}
