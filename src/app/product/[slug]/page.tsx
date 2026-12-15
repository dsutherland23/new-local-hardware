import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { query, queryOne } from "@/lib/db";
import { getSetting } from "@/lib/settings";
import { ProductDetailClient } from "@/components/ProductDetailClient";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const p = await queryOne<{ name: string; seo_title: string; seo_description: string; short_description: string; image_url: string | null }>(
    `SELECT name, seo_title, seo_description, short_description,
            (SELECT url FROM product_images pi WHERE pi.product_id = products.id ORDER BY is_primary DESC, display_order ASC LIMIT 1) AS image_url
     FROM products WHERE slug = $1 AND status = 'published'`,
    [slug]
  );
  if (!p) return { title: "Product Not Found", robots: { index: false } };
  return {
    title: p.seo_title || p.name,
    description: p.seo_description || p.short_description,
    alternates: { canonical: `/product/${slug}` },
    openGraph: {
      type: "website",
      title: p.seo_title || p.name,
      description: p.seo_description || p.short_description,
      images: p.image_url ? [{ url: p.image_url }] : undefined,
    },
    twitter: { card: "summary_large_image" },
  };
}

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  const p = await queryOne(
    `SELECT
       p.id, p.name, p.slug, p.sku, p.product_type, p.short_description, p.full_description,
       p.regular_price_cents, p.sale_price_cents, p.quantity_increment, p.min_purchase_qty,
       p.max_purchase_qty, p.weight_kg, p.delivery_eligible, p.pickup_eligible, p.is_heavy_oversized,
       p.warranty_info, p.category_id,
       c.name AS category_name, c.slug AS category_slug,
       sc.name AS subcategory_name,
       b.name AS brand_name, b.slug AS brand_slug,
       su.label AS selling_unit,
       tr.name AS tax_name
     FROM products p
     JOIN categories c ON c.id = p.category_id
     LEFT JOIN categories sc ON sc.id = p.subcategory_id
     LEFT JOIN brands b ON b.id = p.brand_id
     JOIN selling_units su ON su.id = p.selling_unit_id
     LEFT JOIN tax_rates tr ON tr.id = p.tax_rate_id
     WHERE p.slug = $1 AND p.status = 'published'`,
    [slug]
  );

  if (!p) notFound();

  const [imagesRes, attrsRes, variantsRes, simpleInv, relatedRes, business] = await Promise.all([
    query<{ id: string; url: string; alt_text: string }>("SELECT id, url, alt_text FROM product_images WHERE product_id = $1 ORDER BY is_primary DESC, display_order ASC", [p.id]),
    query<{ attr_key: string; attr_value: string }>("SELECT attr_key, attr_value FROM product_attributes WHERE product_id = $1 ORDER BY display_order ASC", [p.id]),
    query(
      `SELECT pv.id, pv.sku, pv.title, pv.regular_price_cents, pv.sale_price_cents,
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
       FROM products p2 JOIN selling_units su ON su.id = p2.selling_unit_id
       WHERE p2.category_id = $1 AND p2.id <> $2 AND p2.status = 'published'
       ORDER BY p2.popularity_score DESC LIMIT 4`,
      [p.category_id, p.id]
    ),
    getSetting("business_profile"),
  ]);

  const simpleAvail = Number(simpleInv?.available_stock ?? 0);
  const simpleLow = Number(simpleInv?.low_stock_threshold ?? 5);

  const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: baseUrl },
      { "@type": "ListItem", position: 2, name: p.category_name, item: `${baseUrl}/category/${p.category_slug}` },
      { "@type": "ListItem", position: 3, name: p.name, item: `${baseUrl}/product/${p.slug}` },
    ],
  };

  const productJsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.name,
    sku: p.sku,
    description: p.short_description,
    image: imagesRes.rows[0] ? `${baseUrl}${imagesRes.rows[0].url}` : undefined,
    url: `${baseUrl}/product/${p.slug}`,
    brand: p.brand_name ? { "@type": "Brand", name: p.brand_name } : undefined,
    offers: {
      "@type": "Offer",
      priceCurrency: "JMD",
      price: ((Number(p.sale_price_cents ?? p.regular_price_cents)) / 100).toFixed(2),
      availability:
        simpleAvail > 0 || variantsRes.rows.some((v) => Number(v.available_stock) > 0)
          ? "https://schema.org/InStock"
          : "https://schema.org/OutOfStock",
      itemCondition: "https://schema.org/NewCondition",
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(productJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <ProductDetailClient
        product={{
          id: p.id,
          name: p.name,
          slug: p.slug,
          sku: p.sku,
          productType: p.product_type,
          shortDescription: p.short_description,
          fullDescription: p.full_description,
          regularPriceCents: Number(p.regular_price_cents),
          salePriceCents: p.sale_price_cents != null ? Number(p.sale_price_cents) : null,
          quantityIncrement: Number(p.quantity_increment),
          minPurchaseQty: Number(p.min_purchase_qty),
          maxPurchaseQty: p.max_purchase_qty != null ? Number(p.max_purchase_qty) : null,
          weightKg: Number(p.weight_kg),
          deliveryEligible: p.delivery_eligible,
          pickupEligible: p.pickup_eligible,
          isHeavyOversized: p.is_heavy_oversized,
          warrantyInfo: p.warranty_info,
          categoryName: p.category_name,
          categorySlug: p.category_slug,
          subcategoryName: p.subcategory_name,
          brandName: p.brand_name,
          brandSlug: p.brand_slug,
          sellingUnit: p.selling_unit,
          taxName: p.tax_name ?? "Standard GCT (15%)",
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
              regularPriceCents: Number(v.regular_price_cents),
              salePriceCents: v.sale_price_cents != null ? Number(v.sale_price_cents) : null,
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
          pickupInstructions: business.pickupInstructions,
        }}
      />
    </>
  );
}
