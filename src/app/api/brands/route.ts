import { NextResponse } from "next/server";
import { query } from "@/lib/db";

export async function GET() {
  try {
    const res = await query(
      `SELECT b.id, b.name, b.slug, b.description, b.logo_url, b.is_featured,
              COUNT(p.id)::int AS product_count
       FROM brands b
       LEFT JOIN products p ON p.brand_id = b.id AND p.status = 'published'
       WHERE b.is_active = TRUE
       GROUP BY b.id
       ORDER BY b.is_featured DESC, b.name ASC`
    );
    return NextResponse.json({ brands: res.rows });
  } catch (err) {
    console.error("GET /api/brands error:", err);
    return NextResponse.json({ error: "Failed to load brands." }, { status: 500 });
  }
}
