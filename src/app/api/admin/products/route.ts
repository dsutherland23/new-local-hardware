import { NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import { getSessionUser, isManagerOrAdmin } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { getSetting } from "@/lib/settings";

const createProductSchema = z.object({
  name: z.string().trim().min(2).max(200),
  sku: z.string().trim().min(2).max(80),
  barcode: z.string().trim().max(80).optional().nullable(),
  categoryId: z.string().uuid(),
  subcategoryId: z.string().uuid().optional().nullable(),
  brandId: z.string().uuid().optional().nullable(),
  productType: z.enum(["simple", "variable"]).default("simple"),
  shortDescription: z.string().trim().max(500).default(""),
  fullDescription: z.string().trim().max(5000).default(""),
  regularPriceCents: z.number().int().nonnegative(),
  salePriceCents: z.number().int().nonnegative().nullable().optional(),
  costPriceCents: z.number().int().nonnegative().nullable().optional(),
  taxRateId: z.string().uuid().nullable().optional(),
  sellingUnitId: z.string().uuid(),
  quantityIncrement: z.number().positive().default(1),
  minPurchaseQty: z.number().positive().default(1),
  maxPurchaseQty: z.number().positive().nullable().optional(),
  weightKg: z.number().nonnegative().default(0),
  deliveryEligible: z.boolean().default(true),
  pickupEligible: z.boolean().default(true),
  isHeavyOversized: z.boolean().default(false),
  warrantyInfo: z.string().trim().max(500).default(""),
  isFeatured: z.boolean().default(false),
  isNewArrival: z.boolean().default(false),
  status: z.enum(["draft", "published", "archived"]).default("draft"),
  initialStock: z.number().nonnegative().default(0),
  lowStockThreshold: z.number().nonnegative().default(5),
  imageUrl: z.string().trim().optional(),
});

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!isManagerOrAdmin(user)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q")?.trim();
  const status = searchParams.get("status");

  const conditions: string[] = ["1=1"];
  const params: unknown[] = [];

  if (q) {
    params.push(`%${q}%`);
    conditions.push(`(p.name ILIKE $${params.length} OR p.sku ILIKE $${params.length})`);
  }
  if (status && status !== "all") {
    params.push(status);
    conditions.push(`p.status = $${params.length}`);
  }

  const res = await query(
    `SELECT p.*, c.name AS category_name, b.name AS brand_name, su.label AS selling_unit,
            COALESCE((SELECT SUM(inv.quantity_on_hand) FROM inventory inv WHERE inv.product_id = p.id), 0) AS total_stock,
            COALESCE((SELECT SUM(inv.quantity_reserved) FROM inventory inv WHERE inv.product_id = p.id), 0) AS total_reserved
     FROM products p
     JOIN categories c ON c.id = p.category_id
     LEFT JOIN brands b ON b.id = p.brand_id
     JOIN selling_units su ON su.id = p.selling_unit_id
     WHERE ${conditions.join(" AND ")}
     ORDER BY p.updated_at DESC
     LIMIT 200`,
    params
  );

  return NextResponse.json({
    products: res.rows.map((r) => ({
      ...r,
      regularPriceCents: Number(r.regular_price_cents),
      salePriceCents: r.sale_price_cents != null ? Number(r.sale_price_cents) : null,
      costPriceCents: r.cost_price_cents != null ? Number(r.cost_price_cents) : null,
      totalStock: Number(r.total_stock),
      totalReserved: Number(r.total_reserved),
    })),
  });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!isManagerOrAdmin(user)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const storeName = (await getSetting("business_profile")).storeName;
    const body = await request.json();
    const parsed = createProductSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid product data." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const slug = `${d.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}-${d.sku.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;

    const productId = await withTransaction(async (client) => {
      const res = await client.query<{ id: string }>(
        `INSERT INTO products (
          name, slug, sku, barcode, category_id, subcategory_id, brand_id, product_type,
          short_description, full_description, regular_price_cents, sale_price_cents, cost_price_cents,
          tax_rate_id, selling_unit_id, quantity_increment, min_purchase_qty, max_purchase_qty,
          weight_kg, delivery_eligible, pickup_eligible, is_heavy_oversized, warranty_info,
          is_featured, is_new_arrival, status, seo_title, seo_description
        ) VALUES (
          $1,$2,$3,$4,$5,$6,$7,$8,
          $9,$10,$11,$12,$13,
          $14,$15,$16,$17,$18,
          $19,$20,$21,$22,$23,
          $24,$25,$26,$27,$28
        ) RETURNING id`,
        [
          d.name, slug, d.sku, d.barcode ?? null, d.categoryId, d.subcategoryId ?? null, d.brandId ?? null, d.productType,
          d.shortDescription, d.fullDescription, d.regularPriceCents, d.salePriceCents ?? null, d.costPriceCents ?? null,
          d.taxRateId ?? null, d.sellingUnitId, d.quantityIncrement, d.minPurchaseQty, d.maxPurchaseQty ?? null,
          d.weightKg, d.deliveryEligible, d.pickupEligible, d.isHeavyOversized, d.warrantyInfo,
          d.isFeatured, d.isNewArrival, d.status, `${d.name} | ${storeName}`, d.shortDescription,
        ]
      );
      const id = res.rows[0].id;

      await client.query(
        `INSERT INTO inventory (product_id, variant_id, quantity_on_hand, quantity_reserved, low_stock_threshold)
         VALUES ($1, NULL, $2, 0, $3)`,
        [id, d.initialStock, d.lowStockThreshold]
      );

      if (d.imageUrl) {
        await client.query(
          `INSERT INTO product_images (product_id, url, alt_text, is_primary, display_order)
           VALUES ($1, $2, $3, TRUE, 0)`,
          [id, d.imageUrl, d.name]
        );
      }

      return id;
    });

    await logAudit({
      actorId: user!.id,
      actorEmail: user!.email,
      action: "product_created",
      entityType: "product",
      entityId: productId,
      details: { sku: d.sku, name: d.name },
    });

    return NextResponse.json({ id: productId, message: "Product created." }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to create product.";
    return NextResponse.json({ error: msg.includes("unique") ? "A product with this SKU already exists." : msg }, { status: 400 });
  }
}
