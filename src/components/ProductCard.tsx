"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Heart, ShoppingCart } from "lucide-react";
import { formatJMD } from "@/lib/money";
import { useStore } from "./StoreProvider";
import { trackEvent } from "./ConsentAnalytics";

export interface ProductCardItem {
  id: string;
  name: string;
  slug: string;
  sku: string;
  productType: string;
  regularPriceCents: number;
  salePriceCents: number | null;
  sellingUnit: string;
  brandName?: string | null;
  imageUrl: string;
  availableStock: number;
  stockStatus: "in_stock" | "low_stock" | "out_of_stock";
  isHeavyOversized?: boolean;
}

export function ProductCard({ product }: { product: ProductCardItem }) {
  const { addToCart, toggleWishlist } = useStore();
  const [adding, setAdding] = useState(false);

  const hasSale =
    product.salePriceCents != null && product.salePriceCents < product.regularPriceCents;
  const activePrice = hasSale ? product.salePriceCents! : product.regularPriceCents;
  const discountPct = hasSale
    ? Math.round(((product.regularPriceCents - product.salePriceCents!) / product.regularPriceCents) * 100)
    : 0;
  const isOos = product.stockStatus === "out_of_stock";

  const handleAdd = async () => {
    setAdding(true);
    await addToCart(product.id, null, 1);
    trackEvent("add_to_cart", { currency: "JMD", items: [{ item_id: product.sku, item_name: product.name, quantity: 1 }] });
    setAdding(false);
  };

  return (
    <article className="flex h-full flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition hover:border-slate-300 hover:shadow-md">
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-50">
        <Link href={`/product/${product.slug}`} className="block h-full w-full">
          <img
            src={product.imageUrl}
            alt={product.name}
            width={800}
            height={600}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover"
          />
        </Link>

        {/* Badges */}
        <div className="absolute left-2.5 top-2.5 flex flex-col gap-1">
          {hasSale && (
            <span className="rounded bg-yellow-400 px-2 py-0.5 text-xs font-extrabold text-slate-950 shadow-sm">
              SAVE {discountPct}%
            </span>
          )}
          {product.isHeavyOversized && (
            <span className="rounded bg-blue-950/90 px-2 py-0.5 text-[11px] font-semibold text-white">
              Heavy Item
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => toggleWishlist(product.id)}
          aria-label={`Save ${product.name} to wishlist`}
          className="absolute right-2.5 top-2.5 inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white/95 text-slate-600 hover:text-red-600"
        >
          <Heart className="h-4 w-4" />
        </button>
      </div>

      <div className="flex flex-1 flex-col p-4">
        {product.brandName && (
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            {product.brandName}
          </span>
        )}
        <Link
          href={`/product/${product.slug}`}
          className="mt-1 line-clamp-2 text-sm font-semibold text-slate-900 hover:text-amber-700"
        >
          {product.name}
        </Link>

        <div className="mt-2 flex items-center gap-2">
          {product.stockStatus === "in_stock" && (
            <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">
              In Stock
            </span>
          )}
          {product.stockStatus === "low_stock" && (
            <span className="inline-flex items-center rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800">
              Low Stock ({product.availableStock} left)
            </span>
          )}
          {isOos && (
            <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
              Out of Stock
            </span>
          )}
        </div>

        <div className="mt-auto pt-3">
          <div className="flex items-baseline gap-2">
            <span className="text-lg font-bold text-slate-950">{formatJMD(activePrice)}</span>
            {hasSale && (
              <span className="text-xs text-slate-400 line-through">
                {formatJMD(product.regularPriceCents)}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500">per {product.sellingUnit}</p>

          <div className="mt-3">
            {product.productType === "variable" ? (
              <Link
                href={`/product/${product.slug}`}
                className="flex w-full items-center justify-center rounded-lg border-2 border-blue-900 bg-white px-3 py-2 text-sm font-bold text-blue-950 transition hover:bg-blue-900 hover:text-white"
              >
                Select Options
              </Link>
            ) : (
              <button
                type="button"
                disabled={isOos || adding}
                onClick={handleAdd}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-800 px-3 py-2 text-sm font-bold text-white transition hover:bg-blue-900 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
              >
                <ShoppingCart className="h-4 w-4" />
                <span>{isOos ? "Out of Stock" : adding ? "Adding..." : "Add to Cart"}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
