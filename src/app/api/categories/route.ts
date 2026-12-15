import { NextResponse } from "next/server";
import { query } from "@/lib/db";

export async function GET() {
  try {
    const res = await query(
      `SELECT id, parent_id, name, slug, description, image_url, display_order, is_featured,
              (SELECT COUNT(*)::int FROM products p WHERE (p.category_id = categories.id OR p.subcategory_id = categories.id) AND p.status = 'published') AS product_count
       FROM categories
       WHERE is_visible = TRUE
       ORDER BY display_order ASC, name ASC`
    );

    const parents = res.rows.filter((c) => !c.parent_id);
    const childrenByParent = new Map<string, typeof res.rows>();
    for (const c of res.rows) {
      if (c.parent_id) {
        const list = childrenByParent.get(c.parent_id) ?? [];
        list.push(c);
        childrenByParent.set(c.parent_id, list);
      }
    }

    const categories = parents.map((p) => ({
      ...p,
      subcategories: childrenByParent.get(p.id) ?? [],
    }));

    return NextResponse.json({ categories });
  } catch (err) {
    console.error("GET /api/categories error:", err);
    return NextResponse.json({ error: "Failed to load categories." }, { status: 500 });
  }
}
