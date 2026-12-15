import { NextResponse } from "next/server";
import { query } from "@/lib/db";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const category = searchParams.get("category");
    const subcategory = searchParams.get("subcategory");
    const brand = searchParams.get("brand");
    const q = searchParams.get("q")?.trim();
    const minPrice = searchParams.get("minPrice");
    const maxPrice = searchParams.get("maxPrice");
    const inStockOnly = searchParams.get("inStock") === "true";
    const onSaleOnly = searchParams.get("onSale") === "true";
    const featuredOnly = searchParams.get("featured") === "true";
    const newArrivalsOnly = searchParams.get("newArrivals") === "true";
    const sort = searchParams.get("sort") || "popularity";
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
    const limit = Math.min(48, Math.max(1, parseInt(searchParams.get("limit") || "12", 10) || 12));
    const offset = (page - 1) * limit;

    const conditions: string[] = ["p.status = 'published'"];
    const params: unknown[] = [];

    if (category) {
      params.push(category);
      conditions.push(`c.slug = $${params.length}`);
    }
    if (subcategory) {
      params.push(subcategory);
      conditions.push(`sc.slug = $${params.length}`);
    }
    if (brand) {
      params.push(brand);
      conditions.push(`b.slug = $${params.length}`);
    }
    if (q) {
      params.push(`%${q}%`);
      const idx = params.length;
      conditions.push(
        `(p.name ILIKE $${idx} OR p.sku ILIKE $${idx} OR p.short_description ILIKE $${idx} OR p.keywords ILIKE $${idx} OR COALESCE(b.name,'') ILIKE $${idx} OR c.name ILIKE $${idx})`
      );
    }
    if (minPrice) {
      const minCents = Math.round(Number(minPrice) * 100);
      if (!Number.isNaN(minCents)) {
        params.push(minCents);
        conditions.push(`COALESCE(p.sale_price_cents, p.regular_price_cents) >= $${params.length}`);
      }
    }
    if (maxPrice) {
      const maxCents = Math.round(Number(maxPrice) * 100);
      if (!Number.isNaN(maxCents)) {
        params.push(maxCents);
        conditions.push(`COALESCE(p.sale_price_cents, p.regular_price_cents) <= $${params.length}`);
      }
    }
    if (onSaleOnly) {
      conditions.push(`(p.sale_price_cents IS NOT NULL AND p.sale_price_cents < p.regular_price_cents)`);
    }
    if (featuredOnly) {
      conditions.push(`p.is_featured = TRUE`);
    }
    if (newArrivalsOnly) {
      conditions.push(`p.is_new_arrival = TRUE`);
    }
    if (inStockOnly) {
      conditions.push(
        `EXISTS (SELECT 1 FROM inventory inv WHERE inv.product_id = p.id AND (inv.quantity_on_hand - inv.quantity_reserved) > 0)`
      );
    }

    let orderBy = "p.popularity_score DESC, p.created_at DESC";
    switch (sort) {
      case "price_asc":
        orderBy = "COALESCE(p.sale_price_cents, p.regular_price_cents) ASC";
        break;
      case "price_desc":
        orderBy = "COALESCE(p.sale_price_cents, p.regular_price_cents) DESC";
        break;
      case "newest":
        orderBy = "p.created_at DESC";
        break;
      case "name":
        orderBy = "p.name ASC";
        break;
      case "relevance":
      case "popularity":
      default:
        orderBy = "p.popularity_score DESC, p.created_at DESC";
        break;
    }

    const whereClause = `WHERE ${conditions.join(" AND ")}`;

    const countRes = await query<{ total: string }>(
      `SELECT COUNT(*)::text AS total
       FROM products p
       JOIN categories c ON c.id = p.category_id
       LEFT JOIN categories sc ON sc.id = p.subcategory_id
       LEFT JOIN brands b ON b.id = p.brand_id
       ${whereClause}`,
      params
    );
    const total = Number(countRes.rows[0]?.total ?? 0);

    params.push(limit, offset);
    const rowsRes = await query(
      `SELECT
         p.id, p.name, p.slug, p.sku, p.product_type, p.short_description,
         p.regular_price_cents, p.sale_price_cents, p.is_featured, p.is_new_arrival,
         p.is_heavy_oversized, p.delivery_eligible, p.pickup_eligible,
         p.quantity_increment, p.min_purchase_qty, p.max_purchase_qty,
         c.name AS category_name, c.slug AS category_slug,
         sc.name AS subcategory_name, sc.slug AS subcategory_slug,
         b.name AS brand_name, b.slug AS brand_slug,
         su.label AS selling_unit,
         (SELECT url FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.is_primary DESC, pi.display_order ASC LIMIT 1) AS image_url,
         COALESCE((SELECT SUM(GREATEST(0, inv.quantity_on_hand - inv.quantity_reserved)) FROM inventory inv WHERE inv.product_id = p.id), 0) AS available_stock,
         COALESCE((SELECT MIN(inv.low_stock_threshold) FROM inventory inv WHERE inv.product_id = p.id), 5) AS low_stock_threshold
       FROM products p
       JOIN categories c ON c.id = p.category_id
       LEFT JOIN categories sc ON sc.id = p.subcategory_id
       LEFT JOIN brands b ON b.id = p.brand_id
       JOIN selling_units su ON su.id = p.selling_unit_id
       ${whereClause}
       ORDER BY ${orderBy}
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );

    const products = rowsRes.rows.map((r) => {
      const avail = Number(r.available_stock);
      const low = Number(r.low_stock_threshold);
      return {
        id: r.id,
        name: r.name,
        slug: r.slug,
        sku: r.sku,
        productType: r.product_type,
        shortDescription: r.short_description,
        regularPriceCents: Number(r.regular_price_cents),
        salePriceCents: r.sale_price_cents != null ? Number(r.sale_price_cents) : null,
        isFeatured: r.is_featured,
        isNewArrival: r.is_new_arrival,
        isHeavyOversized: r.is_heavy_oversized,
        sellingUnit: r.selling_unit,
        categoryName: r.category_name,
        categorySlug: r.category_slug,
        subcategoryName: r.subcategory_name,
        subcategorySlug: r.subcategory_slug,
        brandName: r.brand_name,
        brandSlug: r.brand_slug,
        imageUrl: r.image_url || "/images/products/placeholder.svg",
        availableStock: avail,
        stockStatus: avail <= 0 ? "out_of_stock" : avail <= low ? "low_stock" : "in_stock",
      };
    });

    return NextResponse.json({
      products,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    console.error("GET /api/products error:", err);
    return NextResponse.json({ error: "Failed to load products." }, { status: 500 });
  }
}
