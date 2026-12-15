"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Heart,
  Menu,
  Phone,
  Search,
  ShieldCheck,
  ShoppingCart,
  User,
  Wrench,
  X,
} from "lucide-react";
import { useStore } from "./StoreProvider";
import { formatJMD } from "@/lib/money";

interface NavCategory {
  id: string;
  name: string;
  slug: string;
}

interface SiteHeaderProps {
  storeName: string;
  logoUrl?: string;
  phone: string;
  announcementText: string;
  announcementEnabled: boolean;
  categories: NavCategory[];
}

export function SiteHeader({
  storeName,
  logoUrl,
  phone,
  announcementText,
  announcementEnabled,
  categories,
}: SiteHeaderProps) {
  const { user, cartCount } = useStore();
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState("");
  const [suggestions, setSuggestions] = useState<
    Array<{ id: string; name: string; slug: string; sku: string; regularPriceCents: number; salePriceCents: number | null; sellingUnit: string }>
  >([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);

  const isStaff = user?.roles?.some((r) => r !== "customer") ?? false;

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  useEffect(() => {
    if (searchQuery.trim().length < 2) {
      setSuggestions([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(searchQuery.trim())}`);
        if (res.ok) {
          const data = await res.json();
          setSuggestions(data.suggestions ?? []);
          setShowDropdown(true);
        }
      } catch {
        // ignore
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setShowDropdown(false);
    if (searchQuery.trim()) {
      router.push(`/shop?q=${encodeURIComponent(searchQuery.trim())}`);
    } else {
      router.push("/shop");
    }
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white">
      {announcementEnabled && announcementText && (
        <div className="bg-blue-950 px-4 py-2 text-center text-xs font-medium text-blue-50">
          <span className="inline-block h-2 w-2 rounded-full bg-yellow-400 mr-2 align-middle" />
          <span>{announcementText}</span>
        </div>
      )}

      {/* Main Header Bar */}
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
        {/* Left: Mobile menu button + Logo */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Toggle navigation menu"
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-nav"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 lg:hidden"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>

          <Link href="/" className="flex items-center gap-2.5">
            {logoUrl ? (
              <img
                src={logoUrl}
                alt={`${storeName} logo`}
                className="h-10 w-auto max-w-[140px] rounded-md object-contain"
              />
            ) : (
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-800 text-yellow-400 shadow-sm">
                <Wrench className="h-5 w-5" />
              </div>
            )}
            <div className="leading-tight">
              <span className="block text-base font-extrabold tracking-tight text-blue-950 sm:text-lg">
                {storeName}
              </span>
              <span className="hidden text-[11px] font-semibold uppercase tracking-wider text-emerald-700 sm:block">
                Jamaica Hardware &amp; Supply
              </span>
            </div>
          </Link>
        </div>

        {/* Center: Prominent Search Bar */}
        <div ref={searchRef} className="relative hidden max-w-xl flex-1 md:block">
          <form onSubmit={handleSearchSubmit} className="flex">
            <label htmlFor="global-search" className="sr-only">
              Search products, brands, or SKUs
            </label>
            <input
              id="global-search"
              type="search"
              role="combobox"
              aria-expanded={showDropdown && suggestions.length > 0}
              aria-autocomplete="list"
              aria-controls="search-suggestions"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onFocus={() => suggestions.length > 0 && setShowDropdown(true)}
              placeholder="Search cement, PVC pipe, DeWalt, SKU..."
              className="w-full rounded-l-lg border border-r-0 border-slate-300 bg-slate-50 px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-800 focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              aria-label="Search catalogue"
              className="inline-flex items-center gap-1.5 rounded-r-lg bg-emerald-800 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-900"
            >
              <Search className="h-4 w-4" />
              <span>Search</span>
            </button>
          </form>

          {showDropdown && suggestions.length > 0 && (
            <div className="absolute left-0 right-0 top-full mt-1 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xl">
              <ul id="search-suggestions" role="listbox" className="divide-y divide-slate-100">
                {suggestions.map((s) => (
                  <li key={s.id} role="option" aria-selected="false">
                    <Link
                      href={`/product/${s.slug}`}
                      onClick={() => setShowDropdown(false)}
                      className="flex items-center justify-between px-4 py-2.5 text-sm hover:bg-slate-50"
                    >
                      <div>
                        <p className="font-medium text-slate-900">{s.name}</p>
                        <p className="text-xs text-slate-500">SKU: {s.sku}</p>
                      </div>
                      <span className="font-semibold text-slate-900">
                        {formatJMD(s.salePriceCents ?? s.regularPriceCents)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
              <Link
                href={`/shop?q=${encodeURIComponent(searchQuery.trim())}`}
                onClick={() => setShowDropdown(false)}
                className="block border-t border-slate-100 bg-slate-50 px-4 py-2 text-center text-xs font-semibold text-amber-700 hover:bg-slate-100"
              >
                View all results for &ldquo;{searchQuery.trim()}&rdquo;
              </Link>
            </div>
          )}
        </div>

        {/* Right: Phone, Admin (if staff), Account, Wishlist, Cart */}
        <div className="flex items-center gap-2 sm:gap-3">
          <a
            href={`tel:${phone.replace(/[^+\d]/g, "")}`}
            className="hidden items-center gap-1.5 text-xs font-semibold text-blue-950 hover:text-emerald-800 xl:flex"
          >
            <Phone className="h-4 w-4 text-emerald-700" />
            <span>{phone}</span>
          </a>

          {isStaff && (
            <Link
              href="/admin"
              className="hidden items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-bold text-blue-950 hover:bg-blue-100 sm:inline-flex"
            >
              <ShieldCheck className="h-4 w-4 text-emerald-700" />
              <span>Admin</span>
            </Link>
          )}

          <Link
            href={user ? "/account" : "/login"}
            aria-label={user ? "My Account" : "Sign In"}
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
          >
            <User className="h-5 w-5" />
            <span className="hidden sm:inline">{user ? user.firstName : "Sign In"}</span>
          </Link>

          <Link
            href="/account?tab=wishlist"
            aria-label="Wishlist"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100"
          >
            <Heart className="h-5 w-5" />
          </Link>

          <Link
            href="/cart"
            aria-label={`Shopping cart with ${cartCount} items`}
            className="relative inline-flex items-center gap-1.5 rounded-lg bg-blue-950 px-3.5 py-2 text-sm font-semibold text-white hover:bg-emerald-800 transition"
          >
            <ShoppingCart className="h-4 w-4" />
            <span className="hidden sm:inline">Cart</span>
            <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-yellow-400 px-1.5 py-0.5 text-xs font-extrabold text-slate-950">
              {cartCount}
            </span>
          </Link>
        </div>
      </div>

      {/* Mobile Search Bar */}
      <div className="border-t border-slate-100 px-4 py-2 md:hidden">
        <form onSubmit={handleSearchSubmit} className="flex">
          <input
            type="search"
            aria-label="Search products, brands, SKUs"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search products, brands, SKUs..."
            className="w-full rounded-l-lg border border-r-0 border-slate-300 bg-slate-50 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            aria-label="Search"
            className="rounded-r-lg bg-amber-600 px-3.5 py-2 text-white"
          >
            <Search className="h-4 w-4" />
          </button>
        </form>
      </div>

      {/* Desktop Department Navigation */}
      <nav aria-label="Product departments" className="hidden border-t border-slate-200 bg-slate-50 lg:block">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-6 px-6 py-2">
          <div className="flex min-w-0 flex-1 items-center gap-5 overflow-x-auto text-sm font-medium text-slate-700">
            <Link href="/shop" className="whitespace-nowrap font-bold text-emerald-900 hover:text-blue-800">
              All Products
            </Link>
            {categories.slice(0, 6).map((cat) => (
              <Link
                key={cat.id}
                href={`/category/${cat.slug}`}
                className="whitespace-nowrap hover:text-emerald-800"
              >
                {cat.name}
              </Link>
            ))}
            <Link href="/brands" className="whitespace-nowrap hover:text-emerald-800">
              Brands
            </Link>
          </div>
          <div className="flex shrink-0 items-center gap-4 text-sm font-semibold">
            <Link href="/track-order" className="whitespace-nowrap text-blue-900 hover:text-emerald-800">
              Track Order
            </Link>
            <Link
              href="/specials"
              className="whitespace-nowrap rounded-md bg-yellow-400 px-3 py-1 text-slate-950 font-bold hover:bg-yellow-300 transition"
            >
              Specials
            </Link>
          </div>
        </div>
      </nav>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div id="mobile-nav" className="border-t border-slate-200 bg-white px-4 py-4 lg:hidden">
          <div className="flex flex-col gap-2 text-sm font-medium text-slate-800">
            <Link href="/shop" onClick={() => setMobileMenuOpen(false)} className="rounded px-2 py-2 hover:bg-slate-100">
              All Products
            </Link>
            <Link href="/specials" onClick={() => setMobileMenuOpen(false)} className="rounded bg-amber-50 px-2 py-2 font-semibold text-amber-900">
              Current Specials
            </Link>
            <div className="my-1 border-t border-slate-100 pt-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
              Departments
            </div>
            {categories.map((cat) => (
              <Link
                key={cat.id}
                href={`/category/${cat.slug}`}
                onClick={() => setMobileMenuOpen(false)}
                className="rounded px-2 py-1.5 hover:bg-slate-100"
              >
                {cat.name}
              </Link>
            ))}
            <div className="my-1 border-t border-slate-100 pt-2 flex flex-col gap-1">
              <Link href="/brands" onClick={() => setMobileMenuOpen(false)} className="rounded px-2 py-1.5 hover:bg-slate-100">
                Brands
              </Link>
              <Link href="/track-order" onClick={() => setMobileMenuOpen(false)} className="rounded px-2 py-1.5 hover:bg-slate-100">
                Track Order
              </Link>
              <Link href="/contact" onClick={() => setMobileMenuOpen(false)} className="rounded px-2 py-1.5 hover:bg-slate-100">
                Contact Us
              </Link>
              {isStaff && (
                <Link href="/admin" onClick={() => setMobileMenuOpen(false)} className="rounded bg-slate-900 px-3 py-2 text-white">
                  Administration Dashboard
                </Link>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
