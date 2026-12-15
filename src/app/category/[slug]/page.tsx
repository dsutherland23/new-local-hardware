import { Suspense } from "react";
import { notFound } from "next/navigation";
import { query, queryOne } from "@/lib/db";
import { ShopCatalogClient } from "@/components/ShopCatalogClient";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const c = await queryOne<{ name: string; description: string; seo_title: string; seo_description: string }>(
    "SELECT name, description, seo_title, seo_description FROM categories WHERE slug = $1 AND is_visible = TRUE",
    [slug]
  );
  if (!c) return { title: "Department Not Found", robots: { index: false } };
  return {
    title: c.seo_title || `${c.name} in Jamaica`,
    description: c.seo_description || c.description,
    alternates: { canonical: `/category/${slug}` },
  };
}

export default async function CategoryPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const current = await queryOne<{ id: string; parent_id: string | null; name: string; slug: string; description: string }>(
    "SELECT id, parent_id, name, slug, description FROM categories WHERE slug = $1 AND is_visible = TRUE",
    [slug]
  );

  if (!current) notFound();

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
    <Suspense fallback={<div className="mx-auto max-w-7xl px-4 py-12 text-sm text-slate-500">Loading department...</div>}>
      <ShopCatalogClient
        initialCategory={current.slug}
        pageTitle={current.name}
        pageDescription={current.description}
        categories={categories}
        brands={brandsRes.rows}
      />
    </Suspense>
  );
}
