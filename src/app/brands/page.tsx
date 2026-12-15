import Link from "next/link";
import { query } from "@/lib/db";
import { getSetting } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function BrandsPage() {
  const business = await getSetting("business_profile");
  const res = await query(
    `SELECT b.id, b.name, b.slug, b.description, COUNT(p.id)::int AS product_count
     FROM brands b
     LEFT JOIN products p ON p.brand_id = b.id AND p.status = 'published'
     WHERE b.is_active = TRUE
     GROUP BY b.id
     ORDER BY b.name ASC`
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-bold text-slate-900">Shop by Brand</h1>
      <p className="mt-2 text-sm text-slate-600">
        Trusted local and international hardware manufacturers stocked at {business.storeName}.
      </p>

      <div className="mt-8 grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
        {res.rows.map((b) => (
          <Link
            key={b.id}
            href={`/shop?brand=${b.slug}`}
            className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 transition hover:border-amber-500 hover:shadow-sm"
          >
            <div>
              <h2 className="text-lg font-bold text-slate-900">{b.name}</h2>
              {b.description && <p className="mt-1 text-xs text-slate-500">{b.description}</p>}
            </div>
            <span className="mt-4 text-xs font-semibold text-amber-700">
              {b.product_count} {b.product_count === 1 ? "product" : "products"} →
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}
