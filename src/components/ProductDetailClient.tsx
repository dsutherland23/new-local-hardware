"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Heart,
  PackageCheck,
  ShieldCheck,
  ShoppingCart,
  Truck,
  ZoomIn,
  X,
} from "lucide-react";
import { formatJMD } from "@/lib/money";
import { useStore } from "./StoreProvider";
import { trackEvent } from "./ConsentAnalytics";

export interface ProductDetailData {
  id: string;
  name: string;
  slug: string;
  sku: string;
  productType: "simple" | "variable";
  shortDescription: string;
  fullDescription: string;
  regularPriceCents: number;
  salePriceCents: number | null;
  quantityIncrement: number;
  minPurchaseQty: number;
  maxPurchaseQty: number | null;
  weightKg: number;
  deliveryEligible: boolean;
  pickupEligible: boolean;
  isHeavyOversized: boolean;
  warrantyInfo: string;
  categoryName: string;
  categorySlug: string;
  subcategoryName: string | null;
  brandName: string | null;
  brandSlug: string | null;
  sellingUnit: string;
  taxName: string;
  availableStock: number;
  stockStatus: "in_stock" | "low_stock" | "out_of_stock";
  images: { id: string; url: string; alt_text: string }[];
  specifications: { attr_key: string; attr_value: string }[];
  variants: {
    id: string;
    sku: string;
    title: string;
    regularPriceCents: number;
    salePriceCents: number | null;
    availableStock: number;
    stockStatus: "in_stock" | "low_stock" | "out_of_stock";
  }[];
  relatedProducts: {
    id: string;
    name: string;
    slug: string;
    sku: string;
    regularPriceCents: number;
    salePriceCents: number | null;
    sellingUnit: string;
    imageUrl: string;
  }[];
  pickupInstructions: string;
}

export function ProductDetailClient({ product }: { product: ProductDetailData }) {
  const { addToCart, toggleWishlist } = useStore();
  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [selectedVariantId, setSelectedVariantId] = useState<string>(
    product.productType === "variable" && product.variants.length > 0 ? product.variants[0].id : ""
  );
  const [quantity, setQuantity] = useState<number>(product.minPurchaseQty || 1);
  const [adding, setAdding] = useState(false);

  React.useEffect(() => {
    trackEvent("view_item", {
      currency: "JMD",
      value: (product.salePriceCents ?? product.regularPriceCents) / 100,
      items: [{ item_id: product.sku, item_name: product.name }],
    });
  }, [product.sku, product.name, product.salePriceCents, product.regularPriceCents]);

  const selectedVariant =
    product.productType === "variable"
      ? product.variants.find((v) => v.id === selectedVariantId) ?? null
      : null;

  const activeRegular = selectedVariant ? selectedVariant.regularPriceCents : product.regularPriceCents;
  const activeSale = selectedVariant ? selectedVariant.salePriceCents : product.salePriceCents;
  const hasSale = activeSale != null && activeSale < activeRegular;
  const activePrice = hasSale ? activeSale! : activeRegular;
  const activeSku = selectedVariant ? selectedVariant.sku : product.sku;
  const activeStock = selectedVariant ? selectedVariant.availableStock : product.availableStock;
  const activeStatus = selectedVariant ? selectedVariant.stockStatus : product.stockStatus;
  const isOos = activeStatus === "out_of_stock" || activeStock <= 0;

  const imageCount = product.images.length;
  const goPrevImg = () => setSelectedImageIdx((i) => (i - 1 + imageCount) % Math.max(1, imageCount));
  const goNextImg = () => setSelectedImageIdx((i) => (i + 1) % Math.max(1, imageCount));

  React.useEffect(() => {
    if (!zoomOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setZoomOpen(false);
      if (e.key === "ArrowLeft" && imageCount > 1) setSelectedImageIdx((i) => (i - 1 + imageCount) % imageCount);
      if (e.key === "ArrowRight" && imageCount > 1) setSelectedImageIdx((i) => (i + 1) % imageCount);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [zoomOpen, imageCount]);

  const primaryImg =
    product.images[selectedImageIdx]?.url ||
    product.images[0]?.url ||
    "/images/products/placeholder.svg";

  const handleAddToCart = async () => {
    setAdding(true);
    await addToCart(product.id, selectedVariant ? selectedVariant.id : null, quantity);
    setAdding(false);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="mb-6 flex flex-wrap items-center gap-2 text-xs text-slate-500">
        <Link href="/" className="hover:text-slate-900">Home</Link>
        <span>/</span>
        <Link href={`/category/${product.categorySlug}`} className="hover:text-slate-900">
          {product.categoryName}
        </Link>
        {product.subcategoryName && (
          <>
            <span>/</span>
            <span>{product.subcategoryName}</span>
          </>
        )}
        <span>/</span>
        <span className="font-medium text-slate-900">{product.name}</span>
      </nav>

      <div className="grid gap-10 lg:grid-cols-12">
        {/* Image Gallery */}
        <div className="lg:col-span-6">
          <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-white">
            <img
              src={primaryImg}
              alt={product.images[selectedImageIdx]?.alt_text || product.name}
              width={800}
              height={600}
              decoding="async"
              className="aspect-[4/3] w-full object-cover"
            />
            {imageCount > 1 && (
              <>
                <button
                  type="button"
                  onClick={goPrevImg}
                  aria-label="Previous product image"
                  className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full border border-slate-200 bg-white/90 p-2 text-blue-950 shadow-sm hover:bg-emerald-800 hover:text-white"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={goNextImg}
                  aria-label="Next product image"
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full border border-slate-200 bg-white/90 p-2 text-blue-950 shadow-sm hover:bg-emerald-800 hover:text-white"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
                <span className="absolute bottom-3 left-3 rounded-full bg-blue-950/80 px-2.5 py-1 text-xs font-bold text-white">
                  {selectedImageIdx + 1} / {imageCount}
                </span>
              </>
            )}
            <button
              type="button"
              onClick={() => setZoomOpen(true)}
              aria-label="Zoom product image"
              className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white/95 px-3 py-1.5 text-xs font-semibold text-slate-800 shadow-sm hover:bg-slate-50"
            >
              <ZoomIn className="h-4 w-4" />
              <span>Zoom</span>
            </button>
          </div>
          {imageCount > 1 && (
            <div className="mt-3 flex gap-2.5 overflow-x-auto pb-1 touch-pan-x">
              {product.images.map((img, i) => (
                <button
                  key={img.id}
                  type="button"
                  aria-label={`View image ${i + 1}`}
                  aria-current={i === selectedImageIdx ? "true" : undefined}
                  onClick={() => setSelectedImageIdx(i)}
                  className={`h-16 w-20 shrink-0 overflow-hidden rounded-lg border-2 transition ${
                    i === selectedImageIdx
                      ? "border-emerald-700 ring-2 ring-emerald-700/30"
                      : "border-slate-200 opacity-75 hover:opacity-100"
                  }`}
                >
                  <img src={img.url} alt={img.alt_text || product.name} className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Purchase Panel */}
        <div className="lg:col-span-6">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
            {product.brandName && (
              <Link href={`/shop?brand=${product.brandSlug}`} className="text-amber-700 hover:underline">
                {product.brandName}
              </Link>
            )}
            <span>•</span>
            <span>SKU: {activeSku}</span>
          </div>

          <h1 className="mt-2 text-2xl font-bold text-slate-900 sm:text-3xl">{product.name}</h1>

          <div className="mt-4 flex items-baseline gap-3">
            <span className="text-3xl font-bold text-slate-950">{formatJMD(activePrice)}</span>
            {hasSale && (
              <span className="text-base text-slate-400 line-through">{formatJMD(activeRegular)}</span>
            )}
            <span className="text-sm text-slate-600">/ {product.sellingUnit}</span>
          </div>
          <p className="mt-1 text-xs text-slate-500">Tax classification: {product.taxName}</p>

          {/* Stock badge */}
          <div className="mt-4">
            {activeStatus === "in_stock" && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
                <CheckCircle2 className="h-4 w-4" /> In Stock ({activeStock} available)
              </span>
            )}
            {activeStatus === "low_stock" && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
                <AlertTriangle className="h-4 w-4" /> Low Stock — Only {activeStock} remaining
              </span>
            )}
            {isOos && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-200 px-3 py-1 text-xs font-semibold text-slate-700">
                Out of Stock
              </span>
            )}
          </div>

          <p className="mt-4 text-sm leading-relaxed text-slate-700">{product.shortDescription}</p>

          {/* Variant selector */}
          {product.productType === "variable" && product.variants.length > 0 && (
            <div className="mt-6">
              <label className="block text-xs font-bold uppercase tracking-wide text-slate-700">
                Select Option
              </label>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {product.variants.map((v) => {
                  const selected = v.id === selectedVariantId;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setSelectedVariantId(v.id)}
                      className={`flex flex-col rounded-lg border p-3 text-left transition ${
                        selected
                          ? "border-amber-600 bg-amber-50/60 ring-1 ring-amber-600"
                          : "border-slate-200 bg-white hover:border-slate-400"
                      }`}
                    >
                      <span className="text-sm font-semibold text-slate-900">{v.title}</span>
                      <span className="mt-0.5 text-xs font-bold text-slate-700">
                        {formatJMD(v.salePriceCents ?? v.regularPriceCents)}
                      </span>
                      <span className="mt-0.5 text-[11px] text-slate-500">
                        {v.availableStock > 0 ? `${v.availableStock} in stock` : "Out of stock"}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Quantity & Add to Cart */}
          <div className="mt-6 flex flex-wrap items-end gap-3">
            <div>
              <label htmlFor="qty-input" className="block text-xs font-semibold text-slate-600">
                Quantity ({product.sellingUnit})
              </label>
              <div className="mt-1 flex items-center rounded-lg border border-slate-300 bg-white">
                <button
                  type="button"
                  onClick={() =>
                    setQuantity((q) =>
                      Math.max(product.minPurchaseQty, Number((q - product.quantityIncrement).toFixed(3)))
                    )
                  }
                  className="px-3 py-2 text-base font-bold text-slate-700 hover:bg-slate-100"
                >
                  −
                </button>
                <input
                  id="qty-input"
                  type="number"
                  step={product.quantityIncrement}
                  min={product.minPurchaseQty}
                  max={product.maxPurchaseQty ?? activeStock}
                  value={quantity}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    if (!Number.isNaN(val) && val > 0) setQuantity(val);
                  }}
                  className="w-16 border-x border-slate-200 py-2 text-center text-sm font-semibold"
                />
                <button
                  type="button"
                  onClick={() =>
                    setQuantity((q) =>
                      Math.min(
                        product.maxPurchaseQty ?? Math.max(activeStock, q + product.quantityIncrement),
                        Number((q + product.quantityIncrement).toFixed(3))
                      )
                    )
                  }
                  className="px-3 py-2 text-base font-bold text-slate-700 hover:bg-slate-100"
                >
                  +
                </button>
              </div>
            </div>

            <button
              type="button"
              disabled={isOos || adding}
              onClick={handleAddToCart}
              className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-emerald-800 px-6 py-3 text-sm font-bold text-white transition hover:bg-blue-900 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
            >
              <ShoppingCart className="h-4 w-4" />
              <span>{isOos ? "Out of Stock" : adding ? "Adding..." : "Add to Cart"}</span>
            </button>

            <button
              type="button"
              onClick={() => toggleWishlist(product.id)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Heart className="h-4 w-4" />
              <span className="hidden sm:inline">Wishlist</span>
            </button>
          </div>

          {product.isHeavyOversized && (
            <div className="mt-5 flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <p>
                <strong>Heavy / Oversized Item:</strong> Specialized flatbed delivery applies in supported parishes, or choose free in-store pickup.
              </p>
            </div>
          )}

          {/* Fulfilment & Warranty cards */}
          <div className="mt-6 grid gap-3 border-t border-slate-200 pt-6 sm:grid-cols-2">
            <div className="rounded-lg border border-slate-200 bg-white p-3.5 text-xs">
              <div className="flex items-center gap-1.5 font-bold text-slate-900">
                <Truck className="h-4 w-4 text-amber-600" /> Delivery
              </div>
              <p className="mt-1 text-slate-600">
                {product.deliveryEligible
                  ? "Available to supported Jamaican parishes. Exact fee calculated at checkout."
                  : "In-store pickup only."}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-3.5 text-xs">
              <div className="flex items-center gap-1.5 font-bold text-slate-900">
                <PackageCheck className="h-4 w-4 text-amber-600" /> In-Store Pickup
              </div>
              <p className="mt-1 text-slate-600">{product.pickupInstructions}</p>
            </div>
          </div>

          {product.warrantyInfo && (
            <div className="mt-3 flex items-center gap-2 rounded-lg bg-slate-100 px-3.5 py-2.5 text-xs text-slate-700">
              <ShieldCheck className="h-4 w-4 text-emerald-700" />
              <span><strong>Warranty:</strong> {product.warrantyInfo}</span>
            </div>
          )}
        </div>
      </div>

      {/* Description & Technical Specifications */}
      <div className="mt-12 grid gap-8 border-t border-slate-200 pt-10 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <h2 className="text-xl font-bold text-slate-900">Product Description</h2>
          <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-700">
            {product.fullDescription || product.shortDescription}
          </p>
        </div>

        <div className="lg:col-span-5">
          <h2 className="text-xl font-bold text-slate-900">Technical Specifications</h2>
          <div className="mt-3 overflow-hidden rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <th className="bg-slate-50 px-4 py-2.5 font-semibold text-slate-600">SKU</th>
                  <td className="px-4 py-2.5 text-slate-900">{activeSku}</td>
                </tr>
                <tr>
                  <th className="bg-slate-50 px-4 py-2.5 font-semibold text-slate-600">Selling Unit</th>
                  <td className="px-4 py-2.5 text-slate-900">{product.sellingUnit}</td>
                </tr>
                {product.weightKg > 0 && (
                  <tr>
                    <th className="bg-slate-50 px-4 py-2.5 font-semibold text-slate-600">Approx. Weight</th>
                    <td className="px-4 py-2.5 text-slate-900">{product.weightKg} kg</td>
                  </tr>
                )}
                {product.specifications.map((s) => (
                  <tr key={s.attr_key}>
                    <th className="bg-slate-50 px-4 py-2.5 font-semibold text-slate-600">{s.attr_key}</th>
                    <td className="px-4 py-2.5 text-slate-900">{s.attr_value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Related Products */}
      {product.relatedProducts.length > 0 && (
        <section className="mt-14 border-t border-slate-200 pt-10">
          <h2 className="text-xl font-bold text-slate-900">Related Products</h2>
          <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {product.relatedProducts.map((rp) => (
              <Link
                key={rp.id}
                href={`/product/${rp.slug}`}
                className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition hover:shadow-md"
              >
                <img src={rp.imageUrl} alt={rp.name} className="aspect-[4/3] w-full object-cover" />
                <div className="p-4">
                  <p className="line-clamp-2 text-sm font-semibold text-slate-900">{rp.name}</p>
                  <p className="mt-2 text-base font-bold text-slate-950">
                    {formatJMD(rp.salePriceCents ?? rp.regularPriceCents)}
                    <span className="ml-1 text-xs font-normal text-slate-500">/ {rp.sellingUnit}</span>
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Zoom Modal */}
      {zoomOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4"
          onClick={() => setZoomOpen(false)}
        >
          <div className="relative max-w-4xl rounded-xl bg-white p-2" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setZoomOpen(false)}
              aria-label="Close zoom preview"
              className="absolute right-3 top-3 rounded-full bg-slate-900 p-1.5 text-white"
            >
              <X className="h-5 w-5" />
            </button>
            <img src={primaryImg} alt={product.name} className="max-h-[82vh] w-auto rounded-lg" />
          </div>
        </div>
      )}
    </div>
  );
}
