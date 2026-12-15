import Link from "next/link";
import {
  Clock,
  CreditCard,
  MapPin,
  PackageCheck,
  Phone,
  ShieldCheck,
  Truck,
} from "lucide-react";
import { query } from "@/lib/db";
import { getAllSettings } from "@/lib/settings";
import { ProductCard, ProductCardItem } from "@/components/ProductCard";
import { HeroCarousel, HeroSlide } from "@/components/HeroCarousel";
import { DepartmentStrip } from "@/components/DepartmentStrip";

export const dynamic = "force-dynamic";

async function fetchProductSection(whereClause: string, orderBy: string, limit = 4): Promise<ProductCardItem[]> {
  const res = await query(
    `SELECT
       p.id, p.name, p.slug, p.sku, p.product_type, p.regular_price_cents, p.sale_price_cents,
       p.is_heavy_oversized, b.name AS brand_name, su.label AS selling_unit,
       (SELECT url FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.is_primary DESC, pi.display_order ASC LIMIT 1) AS image_url,
       COALESCE((SELECT SUM(GREATEST(0, inv.quantity_on_hand - inv.quantity_reserved)) FROM inventory inv WHERE inv.product_id = p.id), 0) AS available_stock,
       COALESCE((SELECT MIN(inv.low_stock_threshold) FROM inventory inv WHERE inv.product_id = p.id), 5) AS low_stock_threshold
     FROM products p
     LEFT JOIN brands b ON b.id = p.brand_id
     JOIN selling_units su ON su.id = p.selling_unit_id
     WHERE p.status = 'published' AND ${whereClause}
     ORDER BY ${orderBy}
     LIMIT $1`,
    [limit]
  );

  return res.rows.map((r) => {
    const avail = Number(r.available_stock);
    const low = Number(r.low_stock_threshold);
    return {
      id: r.id,
      name: r.name,
      slug: r.slug,
      sku: r.sku,
      productType: r.product_type,
      regularPriceCents: Number(r.regular_price_cents),
      salePriceCents: r.sale_price_cents != null ? Number(r.sale_price_cents) : null,
      sellingUnit: r.selling_unit,
      brandName: r.brand_name,
      imageUrl: r.image_url || "/images/products/placeholder.svg",
      availableStock: avail,
      stockStatus: avail <= 0 ? "out_of_stock" : avail <= low ? "low_stock" : "in_stock",
      isHeavyOversized: r.is_heavy_oversized,
    };
  });
}

export default async function HomePage() {
  const [settings, bannersRes, categoriesRes, brandsRes, featured, specials, popular, newArrivals] =
    await Promise.all([
      getAllSettings(),
      query("SELECT * FROM banners WHERE is_active = TRUE ORDER BY display_order ASC"),
      query(
        `SELECT id, name, slug, description,
                (SELECT COUNT(*)::int FROM products p WHERE p.category_id = categories.id AND p.status = 'published') AS product_count
         FROM categories WHERE parent_id IS NULL AND is_visible = TRUE
         ORDER BY display_order ASC LIMIT 10`
      ),
      query("SELECT id, name, slug FROM brands WHERE is_active = TRUE AND is_featured = TRUE ORDER BY name ASC LIMIT 8"),
      fetchProductSection("p.is_featured = TRUE", "p.popularity_score DESC", 4),
      fetchProductSection("p.sale_price_cents IS NOT NULL AND p.sale_price_cents < p.regular_price_cents", "p.popularity_score DESC", 4),
      fetchProductSection("TRUE", "p.popularity_score DESC", 4),
      fetchProductSection("p.is_new_arrival = TRUE", "p.created_at DESC", 4),
    ]);

  const heroBanners: HeroSlide[] = bannersRes.rows
    .filter((b) => b.placement === "hero")
    .map((b) => ({
      id: b.id,
      title: b.title,
      subtitle: b.subtitle,
      badgeText: b.badge_text,
      imageUrl: b.image_url,
      ctaLabel: b.cta_label,
      ctaHref: b.cta_href,
    }));
  const promoBanner = bannersRes.rows.find((b) => b.placement === "promo");
  const business = settings.business_profile;
  const sections = [...settings.homepage_sections]
    .filter((s) => s.enabled)
    .sort((a, b) => a.order - b.order);

  const renderSection = (key: string) => {
    switch (key) {
      case "hero":
        return (
          <div key="hero">
            <HeroCarousel
              slides={
                heroBanners.length > 0
                  ? heroBanners
                  : [
                      {
                        id: "default-hero",
                        title: "Quality Building Materials & Hardware — Delivered Across Jamaica",
                        subtitle:
                          "Shop cement, lumber, roofing, plumbing, electrical, paint, and professional tools with transparent JMD pricing and real-time stock.",
                        badgeText: "ISLANDWIDE HARDWARE",
                        imageUrl: "/images/banners/hero-building-materials.png",
                        ctaLabel: "Shop All Departments",
                        ctaHref: "/shop",
                      },
                    ]
              }
            />
            {/* Compact 4-column Service Value Strip */}
            <div className="border-b border-slate-200 bg-white">
              <div className="mx-auto grid max-w-7xl grid-cols-2 gap-4 px-4 py-4 sm:px-6 lg:grid-cols-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-800">
                    <Truck className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-blue-950">Parish Delivery</p>
                    <p className="text-[11px] text-slate-600">Transparent JMD rates islandwide</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-900">
                    <PackageCheck className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-blue-950">Fast Store Pickup</p>
                    <p className="text-[11px] text-slate-600">Free pickup at {business.storeName}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-yellow-50 text-yellow-700">
                    <ShieldCheck className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-blue-950">Secure Payments</p>
                    <p className="text-[11px] text-slate-600">Card, Bank Transfer &amp; Pay on Pickup</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-800">
                    <CreditCard className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-blue-950">Official GCT Invoices</p>
                    <p className="text-[11px] text-slate-600">Instant PDF invoices &amp; receipts</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );

      case "categories":
        return <DepartmentStrip key="categories" categories={categoriesRes.rows as any} />;

      case "featured":
        return featured.length > 0 ? (
          <section key="featured" className="mx-auto max-w-7xl px-4 pt-12 sm:px-6">
            <div className="flex items-end justify-between">
              <div>
                <h2 className="text-2xl font-bold text-slate-900">Featured Products</h2>
                <p className="mt-1 text-sm text-slate-600">Top-quality materials and jobsite essentials.</p>
              </div>
              <Link href="/shop?featured=true" className="text-sm font-semibold text-amber-700 hover:text-amber-800">
                Shop Featured →
              </Link>
            </div>
            <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {featured.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          </section>
        ) : null;

      case "specials":
        return (
          <section key="specials" className="mx-auto max-w-7xl px-4 pt-12 sm:px-6">
            {promoBanner && (
              <div className="mb-8 flex flex-col items-start justify-between gap-4 rounded-xl border-2 border-yellow-400 bg-yellow-50 p-6 sm:flex-row sm:items-center">
                <div>
                  <span className="rounded bg-blue-950 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-yellow-300">
                    {promoBanner.badge_text || "CURRENT PROMOTION"}
                  </span>
                  <h2 className="mt-2 text-xl font-extrabold text-blue-950">{promoBanner.title}</h2>
                  <p className="mt-1 text-sm text-slate-700">{promoBanner.subtitle}</p>
                </div>
                <Link
                  href={promoBanner.cta_href || "/specials"}
                  className="shrink-0 rounded-lg bg-emerald-800 px-5 py-2.5 text-sm font-bold text-white hover:bg-blue-900 transition"
                >
                  {promoBanner.cta_label || "View Specials"}
                </Link>
              </div>
            )}
            {specials.length > 0 && (
              <>
                <div className="flex items-end justify-between">
                  <div>
                    <h2 className="text-2xl font-bold text-slate-900">Current Specials</h2>
                    <p className="mt-1 text-sm text-slate-600">Marked-down hardware and building supplies while stocks last.</p>
                  </div>
                  <Link href="/specials" className="text-sm font-semibold text-amber-700 hover:text-amber-800">
                    All Specials →
                  </Link>
                </div>
                <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                  {specials.map((p) => (
                    <ProductCard key={p.id} product={p} />
                  ))}
                </div>
              </>
            )}
          </section>
        );

      case "popular":
        return popular.length > 0 ? (
          <section key="popular" className="mx-auto max-w-7xl px-4 pt-12 sm:px-6">
            <div className="flex items-end justify-between">
              <div>
                <h2 className="text-2xl font-bold text-slate-900">Popular Products</h2>
                <p className="mt-1 text-sm text-slate-600">Frequently ordered by contractors and homeowners.</p>
              </div>
              <Link href="/shop?sort=popularity" className="text-sm font-semibold text-amber-700 hover:text-amber-800">
                View Popular →
              </Link>
            </div>
            <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {popular.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          </section>
        ) : null;

      case "new_arrivals":
        return newArrivals.length > 0 ? (
          <section key="new_arrivals" className="mx-auto max-w-7xl px-4 pt-12 sm:px-6">
            <div className="flex items-end justify-between">
              <div>
                <h2 className="text-2xl font-bold text-slate-900">New Arrivals</h2>
                <p className="mt-1 text-sm text-slate-600">Recently added tools and hardware inventory.</p>
              </div>
              <Link href="/shop?sort=newest" className="text-sm font-semibold text-amber-700 hover:text-amber-800">
                Shop New →
              </Link>
            </div>
            <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {newArrivals.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          </section>
        ) : null;

      case "brands":
        return brandsRes.rows.length > 0 ? (
          <section key="brands" className="mx-auto max-w-7xl px-4 pt-12 sm:px-6">
            <div className="flex items-end justify-between">
              <h2 className="text-2xl font-bold text-slate-900">Featured Brands</h2>
              <Link href="/brands" className="text-sm font-semibold text-amber-700 hover:text-amber-800">
                All Brands →
              </Link>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
              {brandsRes.rows.map((b) => (
                <Link
                  key={b.id}
                  href={`/shop?brand=${b.slug}`}
                  className="flex items-center justify-center rounded-lg border border-slate-200 bg-white px-3 py-4 text-center text-sm font-bold text-slate-800 transition hover:border-amber-500 hover:text-amber-700"
                >
                  {b.name}
                </Link>
              ))}
            </div>
          </section>
        ) : null;

      case "trust":
        return (
          <section key="trust" className="mx-auto max-w-7xl px-4 pt-12 sm:px-6">
            <div className="grid gap-4 rounded-xl border border-slate-200 bg-white p-6 md:grid-cols-3">
              <div className="flex items-start gap-3">
                <Truck className="mt-0.5 h-6 w-6 shrink-0 text-amber-600" />
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Islandwide Delivery Options</h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    Clear parish-based delivery fees calculated at checkout, with free standard delivery thresholds in Kingston &amp; St. Andrew.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <PackageCheck className="mt-0.5 h-6 w-6 shrink-0 text-amber-600" />
                <div>
                  <h3 className="text-sm font-bold text-slate-900">In-Store Collection</h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    Skip the line—reserve your stock online and collect at our pickup counter.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <ShieldCheck className="mt-0.5 h-6 w-6 shrink-0 text-amber-600" />
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Verified Payments &amp; Receipts</h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    Tokenized card checkout, local bank transfer verification, and downloadable PDF invoices &amp; receipts.
                  </p>
                </div>
              </div>
            </div>
          </section>
        );

      case "location":
        return (
          <section key="location" className="mx-auto max-w-7xl px-4 pt-12 sm:px-6">
            <div className="grid gap-6 rounded-xl border border-slate-200 bg-white p-6 md:grid-cols-2 md:items-center">
              <div>
                <h2 className="text-xl font-bold text-slate-900">Visit {business.storeName}</h2>
                <p className="mt-2 text-sm text-slate-600">
                  Need help with a bulk building material order or pickup arrangement? Visit our depot or contact our sales counter directly.
                </p>
                <ul className="mt-4 space-y-2 text-sm text-slate-700">
                  <li className="flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-amber-600" />
                    <span>{business.address}</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Clock className="h-4 w-4 text-amber-600" />
                    <span>{business.openingHours}</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Phone className="h-4 w-4 text-amber-600" />
                    <span>{business.phone}</span>
                  </li>
                </ul>
              </div>
              <div className="flex flex-col gap-3 rounded-lg bg-slate-50 p-5 border border-slate-200">
                <p className="text-sm font-semibold text-slate-900">In-Store Pickup Instructions</p>
                <p className="text-xs leading-relaxed text-slate-600">{business.pickupInstructions}</p>
                <div className="mt-2 flex flex-wrap gap-3">
                  <Link
                    href="/contact"
                    className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    Contact Us
                  </Link>
                  <Link
                    href="/pages/delivery-and-collection-policy"
                    className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                  >
                    Delivery &amp; Pickup Policy
                  </Link>
                </div>
              </div>
            </div>
          </section>
        );

      default:
        return null;
    }
  };

  return <div>{sections.map((s) => renderSection(s.key))}</div>;
}
