import type { MetadataRoute } from "next";
import { query } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

  const [products, categories, pages] = await Promise.all([
    query<{ slug: string; updated_at: string }>(
      "SELECT slug, updated_at FROM products WHERE status = 'published'"
    ),
    query<{ slug: string; updated_at: string }>(
      "SELECT slug, updated_at FROM categories WHERE is_visible = TRUE AND parent_id IS NULL"
    ),
    query<{ slug: string; updated_at: string }>(
      "SELECT slug, updated_at FROM content_pages WHERE is_published = TRUE"
    ),
  ]);

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${baseUrl}/`, changeFrequency: "daily", priority: 1.0 },
    { url: `${baseUrl}/shop`, changeFrequency: "daily", priority: 0.9 },
    { url: `${baseUrl}/specials`, changeFrequency: "daily", priority: 0.8 },
    { url: `${baseUrl}/brands`, changeFrequency: "weekly", priority: 0.7 },
    { url: `${baseUrl}/contact`, changeFrequency: "monthly", priority: 0.6 },
  ];

  const categoryRoutes: MetadataRoute.Sitemap = categories.rows.map((c) => ({
    url: `${baseUrl}/category/${c.slug}`,
    lastModified: new Date(c.updated_at),
    changeFrequency: "weekly",
    priority: 0.8,
  }));

  const productRoutes: MetadataRoute.Sitemap = products.rows.map((p) => ({
    url: `${baseUrl}/product/${p.slug}`,
    lastModified: new Date(p.updated_at),
    changeFrequency: "daily",
    priority: 0.85,
  }));

  const contentRoutes: MetadataRoute.Sitemap = pages.rows.map((pg) => ({
    url: `${baseUrl}/pages/${pg.slug}`,
    lastModified: new Date(pg.updated_at),
    changeFrequency: "monthly",
    priority: 0.5,
  }));

  return [...staticRoutes, ...categoryRoutes, ...productRoutes, ...contentRoutes];
}
