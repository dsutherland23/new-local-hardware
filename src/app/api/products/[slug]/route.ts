import { NextResponse } from "next/server";
import { query, queryOne } from "@/lib/db";

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const p = await queryOne(
      `SELECT
         p.id, p.name, p.slug, p.sku, p.barcode, p.product_type,
         p.short_description, p.full_description,
         p.regular_price_cents, p.sale_price_cents,
         p.quantity_increment, p.min_purchase_qty, p.max_purchase_qty,
         p.weight_kg, p.dimensions_json, p.delivery_eligible, p.pickup_eligible,
         p.is_heavy_oversized, p.warranty_info, p.seo_title, p.seo_description,
         p.category_id, c.name AS category_name, c.slug AS category_slug,
         sc.name AS subcategory_name, sc.slug AS subcategory_slug,
         b.name AS brand_name, b.slug AS brand_slug,
         su.label AS selling_unit, su.allow_fractional,
         tr.name AS tax_name, tr.rate_bps AS tax_rate_bps, tr.is_exempt AS tax_is_exempt
       FROM products p
       JOIN categories c ON c.id = p.category_id
       LEFT JOIN categories sc ON sc.id = p.subcategory_id
       LEFT JOIN brands b ON b.id = p.brand_id
       JOIN selling_units su ON su.id = p.selling_unit_id
       LEFT JOIN tax_rates tr ON tr.id = p.tax_rate_id
       WHERE p.slug = $1 AND p.status = 'published'`,
      [slug]
    );

    if (!p) {
      return NextResponse.json({ error: "Product not found." }, { status: 404 });
    }

    const [imagesRes, attrsRes, variantsRes, simpleInv, relatedRes] = await Promise.all([
      query(
        `SELECT id, url, alt_text, is_primary, display_order
         FROM product_images WHERE product_id = $1 ORDER BY is_primary DESC, display_order ASC`,
        [p.id]
      ),
      query(
        `SELECT attr_key, attr_value FROM product_attributes WHERE product_id = $1 ORDER BY display_order ASC`,
        [p.id]
      ),
      query(
        `SELECT pv.id, pv.sku, pv.title, pv.options_json, pv.regular_price_cents, pv.sale_price_cents, pv.weight_kg,
                COALESCE(inv.quantity_on_hand - inv.quantity_reserved, 0) AS available_stock,
                COALESCE(inv.low_stock_threshold, 5) AS low_stock_threshold
         FROM product_variants pv
         LEFT JOIN inventory inv ON inv.variant_id = pv.id
         WHERE pv.product_id = $1 AND pv.is_active = TRUE
         ORDER BY pv.regular_price_cents ASC`,
        [p.id]
      ),
      queryOne<{ available_stock: string; low_stock_threshold: string }>(
        `SELECT GREATEST(0, quantity_on_hand - quantity_reserved)::text AS available_stock, low_stock_threshold::text
         FROM inventory WHERE product_id = $1 AND variant_id IS NULL`,
        [p.id]
      ),
      query(
        `SELECT p2.id, p2.name, p2.slug, p2.sku, p2.regular_price_cents, p2.sale_price_cents, su.label AS selling_unit,
                (SELECT url FROM product_images pi WHERE pi.product_id = p2.id ORDER BY pi.is_primary DESC, pi.display_order ASC LIMIT 1) AS image_url
         FROM products p2
         JOIN selling_units su ON su.id = p2.selling_unit_id
         WHERE p2.category_id = $1 AND p2.id <> $2 AND p2.status = 'published'
         ORDER BY p2.popularity_score DESC LIMIT 4`,
        [p.category_id, p.id]
      ),
    ]);

    const simpleAvail = Number(simpleInv?.available_stock ?? 0);
    const simpleLow = Number(simpleInv?.low_stock_threshold ?? 5);

    return NextResponse.json({
      product: {
        id: p.id,
        name: p.name,
        slug: p.slug,
        sku: p.sku,
        barcode: p.barcode,
        productType: p.product_type,
        shortDescription: p.short_description,
        fullDescription: p.full_description,
        regularPriceCents: Number(p.regular_price_cents),
        salePriceCents: p.sale_price_cents != null ? Number(p.sale_price_cents) : null,
        quantityIncrement: Number(p.quantity_increment),
        minPurchaseQty: Number(p.min_purchase_qty),
        maxPurchaseQty: p.max_purchase_qty != null ? Number(p.max_purchase_qty) : null,
        weightKg: Number(p.weight_kg),
        dimensions: p.dimensions_json,
        deliveryEligible: p.delivery_eligible,
        pickupEligible: p.pickup_eligible,
        isHeavyOversized: p.is_heavy_oversized,
        warrantyInfo: p.warranty_info,
        categoryName: p.category_name,
        categorySlug: p.category_slug,
        subcategoryName: p.subcategory_name,
        subcategorySlug: p.subcategory_slug,
        brandName: p.brand_name,
        brandSlug: p.brand_slug,
        sellingUnit: p.selling_unit,
        allowFractional: p.allow_fractional,
        taxName: p.tax_name ?? "Standard GCT (15%)",
        taxRateBps: p.tax_is_exempt ? 0 : (p.tax_rate_bps ?? 1500),
        availableStock: simpleAvail,
        stockStatus:
          simpleAvail <= 0 ? "out_of_stock" : simpleAvail <= simpleLow ? "low_stock" : "in_stock",
        images: imagesRes.rows,
        specifications: attrsRes.rows,
        variants: variantsRes.rows.map((v) => {
          const av = Math.max(0, Number(v.available_stock));
          const low = Number(v.low_stock_threshold);
          return {
            id: v.id,
            sku: v.sku,
            title: v.title,
            options: v.options_json,
            regularPriceCents: Number(v.regular_price_cents),
            salePriceCents: v.sale_price_cents != null ? Number(v.sale_price_cents) : null,
            weightKg: Number(v.weight_kg),
            availableStock: av,
            stockStatus: av <= 0 ? "out_of_stock" : av <= low ? "low_stock" : "in_stock",
          };
        }),
        relatedProducts: relatedRes.rows.map((r) => ({
          id: r.id,
          name: r.name,
          slug: r.slug,
          sku: r.sku,
          regularPriceCents: Number(r.regular_price_cents),
          salePriceCents: r.sale_price_cents != null ? Number(r.sale_price_cents) : null,
          sellingUnit: r.selling_unit,
          imageUrl: r.image_url || "/images/products/placeholder.svg",
        })),
      },
    });
  } catch (err) {
    console.error("GET /api/products/[slug] error:", err);
    return NextResponse.json({ error: "Failed to load product." }, { status: 500 });
  }
}
