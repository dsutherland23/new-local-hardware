import { NextResponse } from "next/server";
import { query } from "@/lib/db";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q")?.trim() ?? "";
    if (q.length < 2) {
      return NextResponse.json({ suggestions: [], categories: [] });
    }

    const like = `%${q}%`;
    const [productsRes, catsRes] = await Promise.all([
      query(
        `SELECT p.id, p.name, p.slug, p.sku, p.regular_price_cents, p.sale_price_cents,
                b.name AS brand_name, su.label AS selling_unit,
                (SELECT url FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.is_primary DESC, pi.display_order ASC LIMIT 1) AS image_url
         FROM products p
         LEFT JOIN brands b ON b.id = p.brand_id
         JOIN selling_units su ON su.id = p.selling_unit_id
         JOIN categories c ON c.id = p.category_id
         WHERE p.status = 'published'
           AND (p.name ILIKE $1 OR p.sku ILIKE $1 OR p.keywords ILIKE $1 OR COALESCE(b.name,'') ILIKE $1 OR c.name ILIKE $1)
         ORDER BY p.popularity_score DESC
         LIMIT 6`,
        [like]
      ),
      query(
        `SELECT id, name, slug FROM categories WHERE is_visible = TRUE AND name ILIKE $1 LIMIT 4`,
        [like]
      ),
    ]);

    return NextResponse.json({
      suggestions: productsRes.rows.map((r) => ({
        id: r.id,
        name: r.name,
        slug: r.slug,
        sku: r.sku,
        brandName: r.brand_name,
        sellingUnit: r.selling_unit,
        regularPriceCents: Number(r.regular_price_cents),
        salePriceCents: r.sale_price_cents != null ? Number(r.sale_price_cents) : null,
        imageUrl: r.image_url || "/images/products/placeholder.svg",
      })),
      categories: catsRes.rows,
    });
  } catch (err) {
    console.error("GET /api/search error:", err);
    return NextResponse.json({ error: "Search failed." }, { status: 500 });
  }
}
