import { Suspense } from "react";
import { query } from "@/lib/db";
import { ShopCatalogClient } from "@/components/ShopCatalogClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Specials & Clearance",
  description: "Current markdowns on hardware, tools and building supplies in Jamaica while stocks last.",
  alternates: { canonical: "/specials" },
};

export default async function SpecialsPage() {
  const [catsRes, brandsRes] = await Promise.all([
    query("SELECT id, parent_id, name, slug FROM categories WHERE is_visible = TRUE ORDER BY display_order ASC, name ASC"),
    query<{ id: string; name: string; slug: string; product_count: number }>(
      `SELECT b.id, b.name, b.slug, COUNT(p.id)::int AS product_count
       FROM brands b LEFT JOIN products p ON p.brand_id = b.id AND p.status = 'published'
       WHERE b.is_active = TRUE GROUP BY b.id ORDER BY b.name ASC`
    ),
  ]);
  const parents = catsRes.rows.filter((c) => !c.parent_id);
  const categories = parents.map((p) => ({
    id: p.id,
    name: p.name,
    slug: p.slug,
    subcategories: catsRes.rows
      .filter((c) => c.parent_id === p.id)
      .map((s) => ({ id: s.id, name: s.name, slug: s.slug })),
  }));

  return (
    <Suspense fallback={<div className="mx-auto max-w-7xl px-4 py-12 text-sm text-slate-500">Loading specials...</div>}>
      <ShopCatalogClient
        initialOnSale={true}
        pageTitle="Specials & Clearance"
        pageDescription="Current markdowns and promotional offers across our hardware departments."
        categories={categories}
        brands={brandsRes.rows}
      />
    </Suspense>
  );
}
