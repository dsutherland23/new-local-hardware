"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Filter, SlidersHorizontal, X } from "lucide-react";
import { ProductCard, ProductCardItem } from "./ProductCard";

interface CategoryItem {
  id: string;
  name: string;
  slug: string;
  subcategories: { id: string; name: string; slug: string }[];
}

interface BrandItem {
  id: string;
  name: string;
  slug: string;
  product_count: number;
}

interface ShopCatalogClientProps {
  initialCategory?: string;
  initialOnSale?: boolean;
  pageTitle: string;
  pageDescription?: string;
  categories: CategoryItem[];
  brands: BrandItem[];
}

export function ShopCatalogClient({
  initialCategory,
  initialOnSale = false,
  pageTitle,
  pageDescription,
  categories,
  brands,
}: ShopCatalogClientProps) {
  const searchParams = useSearchParams();
  const router = useRouter();

  const [category, setCategory] = useState(initialCategory || searchParams.get("category") || "");
  const [subcategory, setSubcategory] = useState(searchParams.get("subcategory") || "");
  const [brand, setBrand] = useState(searchParams.get("brand") || "");
  const [q, setQ] = useState(searchParams.get("q") || "");
  const [minPrice, setMinPrice] = useState(searchParams.get("minPrice") || "");
  const [maxPrice, setMaxPrice] = useState(searchParams.get("maxPrice") || "");
  const [inStock, setInStock] = useState(searchParams.get("inStock") === "true");
  const [onSale, setOnSale] = useState(initialOnSale || searchParams.get("onSale") === "true");
  const [sort, setSort] = useState(searchParams.get("sort") || "popularity");
  const [page, setPage] = useState(parseInt(searchParams.get("page") || "1", 10) || 1);

  const [products, setProducts] = useState<ProductCardItem[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  useEffect(() => {
    if (!initialCategory) {
      setCategory(searchParams.get("category") || "");
    }
    setQ(searchParams.get("q") || "");
    setBrand(searchParams.get("brand") || "");
    setSort(searchParams.get("sort") || "popularity");
  }, [searchParams, initialCategory]);

  const fetchProducts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (category) params.set("category", category);
      if (subcategory) params.set("subcategory", subcategory);
      if (brand) params.set("brand", brand);
      if (q.trim()) params.set("q", q.trim());
      if (minPrice) params.set("minPrice", minPrice);
      if (maxPrice) params.set("maxPrice", maxPrice);
      if (inStock) params.set("inStock", "true");
      if (onSale) params.set("onSale", "true");
      if (sort) params.set("sort", sort);
      params.set("page", String(page));
      params.set("limit", "12");

      const res = await fetch(`/api/products?${params.toString()}`);
      if (!res.ok) throw new Error("Failed to load products.");
      const data = await res.json();
      setProducts(data.products ?? []);
      setTotal(data.pagination?.total ?? 0);
      setTotalPages(data.pagination?.totalPages ?? 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load products.");
    } finally {
      setLoading(false);
    }
  }, [category, subcategory, brand, q, minPrice, maxPrice, inStock, onSale, sort, page]);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  const selectedCatObj = categories.find((c) => c.slug === category);

  const resetFilters = () => {
    if (!initialCategory) setCategory("");
    setSubcategory("");
    setBrand("");
    setQ("");
    setMinPrice("");
    setMaxPrice("");
    setInStock(false);
    if (!initialOnSale) setOnSale(false);
    setSort("popularity");
    setPage(1);
    if (!initialCategory && !initialOnSale) {
      router.push("/shop");
    }
  };

  const filterPanel = (
    <div className="space-y-6 rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
          <Filter className="h-4 w-4 text-amber-600" />
          <span>Filter Products</span>
        </h2>
        <button
          type="button"
          onClick={resetFilters}
          className="text-xs font-semibold text-amber-700 hover:underline"
        >
          Reset
        </button>
      </div>

      {/* Department */}
      {!initialCategory && (
        <div>
          <label htmlFor="filter-cat" className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
            Department
          </label>
          <select
            id="filter-cat"
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setSubcategory("");
              setPage(1);
            }}
            className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="">All Departments</option>
            {categories.map((c) => (
              <option key={c.id} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Subcategory (relevant to selected category) */}
      {selectedCatObj && selectedCatObj.subcategories.length > 0 && (
        <div>
          <label htmlFor="filter-subcat" className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
            Subcategory
          </label>
          <select
            id="filter-subcat"
            value={subcategory}
            onChange={(e) => {
              setSubcategory(e.target.value);
              setPage(1);
            }}
            className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="">All in {selectedCatObj.name}</option>
            {selectedCatObj.subcategories.map((sc) => (
              <option key={sc.id} value={sc.slug}>
                {sc.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Brand */}
      <div>
        <label htmlFor="filter-brand" className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
          Brand
        </label>
        <select
          id="filter-brand"
          value={brand}
          onChange={(e) => {
            setBrand(e.target.value);
            setPage(1);
          }}
          className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">All Brands</option>
          {brands.map((b) => (
            <option key={b.id} value={b.slug}>
              {b.name}
            </option>
          ))}
        </select>
      </div>

      {/* Price Range (JMD) */}
      <div>
        <span className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
          Price Range (JMD)
        </span>
        <div className="mt-1.5 grid grid-cols-2 gap-2">
          <input
            type="number"
            min={0}
            placeholder="Min J$"
            value={minPrice}
            onChange={(e) => {
              setMinPrice(e.target.value);
              setPage(1);
            }}
            className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
          />
          <input
            type="number"
            min={0}
            placeholder="Max J$"
            value={maxPrice}
            onChange={(e) => {
              setMaxPrice(e.target.value);
              setPage(1);
            }}
            className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
          />
        </div>
      </div>

      {/* Checkboxes */}
      <div className="space-y-2.5 border-t border-slate-100 pt-4 text-sm">
        <label className="flex items-center gap-2.5 cursor-pointer">
          <input
            type="checkbox"
            checked={inStock}
            onChange={(e) => {
              setInStock(e.target.checked);
              setPage(1);
            }}
            className="h-4 w-4 rounded border-slate-300 text-amber-600"
          />
          <span>In Stock Only</span>
        </label>
        {!initialOnSale && (
          <label className="flex items-center gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={onSale}
              onChange={(e) => {
                setOnSale(e.target.checked);
                setPage(1);
              }}
              className="h-4 w-4 rounded border-slate-300 text-amber-600"
            />
            <span>Specials &amp; On Sale</span>
          </label>
        )}
      </div>
    </div>
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">{pageTitle}</h1>
          {pageDescription && <p className="mt-1 text-sm text-slate-600">{pageDescription}</p>}
          {q && (
            <p className="mt-2 text-sm text-slate-700">
              Showing results for <strong className="text-slate-900">&ldquo;{q}&rdquo;</strong>
            </p>
          )}
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileFiltersOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 lg:hidden"
          >
            <SlidersHorizontal className="h-4 w-4" />
            <span>Filters</span>
          </button>

          <div className="flex items-center gap-2">
            <label htmlFor="sort-select" className="text-xs font-semibold text-slate-600">
              Sort:
            </label>
            <select
              id="sort-select"
              value={sort}
              onChange={(e) => {
                setSort(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800"
            >
              <option value="popularity">Popularity</option>
              <option value="relevance">Relevance</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="newest">Newest Products</option>
              <option value="name">Product Name (A–Z)</option>
            </select>
          </div>
        </div>
      </div>

      <div className="mt-6 grid gap-8 lg:grid-cols-12">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:col-span-3 lg:block">{filterPanel}</aside>

        {/* Mobile Filter Drawer */}
        {mobileFiltersOpen && (
          <div className="fixed inset-0 z-50 flex bg-slate-950/50 lg:hidden">
            <div className="ml-auto h-full w-80 max-w-full overflow-y-auto bg-slate-50 p-4">
              <div className="mb-3 flex justify-end">
                <button
                  type="button"
                  onClick={() => setMobileFiltersOpen(false)}
                  className="inline-flex items-center gap-1 rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-slate-700"
                >
                  <X className="h-4 w-4" /> Close
                </button>
              </div>
              {filterPanel}
            </div>
          </div>
        )}

        {/* Product Grid */}
        <div className="lg:col-span-9">
          <div className="mb-4 text-xs font-medium text-slate-500">
            {loading ? "Loading catalogue..." : `${total} ${total === 1 ? "product" : "products"} found`}
          </div>

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
              {error}
            </div>
          )}

          {!loading && !error && products.length === 0 && (
            <div className="rounded-xl border border-slate-200 bg-white p-12 text-center">
              <p className="text-base font-semibold text-slate-900">No matching products found</p>
              <p className="mt-1 text-sm text-slate-500">
                Try adjusting your search keywords, price range, or department filters.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="mt-4 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
              >
                Clear All Filters
              </button>
            </div>
          )}

          {loading ? (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="h-80 animate-pulse rounded-xl border border-slate-200 bg-white" />
              ))}
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {products.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="mt-8 flex items-center justify-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 disabled:opacity-40"
              >
                Previous
              </button>
              <span className="px-3 text-sm font-medium text-slate-600">
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
