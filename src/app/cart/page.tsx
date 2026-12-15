"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRight, ShoppingBag, Tag, Trash2 } from "lucide-react";
import { formatJMD } from "@/lib/money";
import { useStore } from "@/components/StoreProvider";

interface CartItem {
  cartItemId: string;
  productId: string;
  slug: string;
  sku: string;
  name: string;
  variantTitle: string;
  imageUrl: string;
  sellingUnit: string;
  quantity: number;
  quantityIncrement: number;
  minPurchaseQty: number;
  unitPriceCents: number;
  lineSubtotalCents: number;
  availableStock: number;
  stockIssue: string | null;
}

interface CartState {
  items: CartItem[];
  subtotalCents: number;
  discountCents: number;
  appliedPromotion: { name: string; code: string | null; discountCents: number } | null;
  taxCents: number;
  taxInclusive: boolean;
  totalCents: number;
  notices: string[];
  canCheckout: boolean;
}

export default function CartPage() {
  const { refreshCartCount, showToast } = useStore();
  const [cart, setCart] = useState<CartState | null>(null);
  const [loading, setLoading] = useState(true);
  const [couponInput, setCouponInput] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadCart = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/cart", { cache: "no-store" });
      if (res.ok) {
        setCart(await res.json());
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCart();
  }, [loadCart]);

  const updateQty = async (itemId: string, newQty: number) => {
    setBusyId(itemId);
    try {
      const res = await fetch(`/api/cart/items/${itemId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ quantity: newQty }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast("error", data.error || "Unable to update quantity.");
      } else {
        setCart(data);
        refreshCartCount();
      }
    } finally {
      setBusyId(null);
    }
  };

  const removeItem = async (itemId: string) => {
    setBusyId(itemId);
    try {
      const res = await fetch(`/api/cart/items/${itemId}`, { method: "DELETE" });
      if (res.ok) {
        setCart(await res.json());
        refreshCartCount();
      }
    } finally {
      setBusyId(null);
    }
  };

  const applyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/cart/coupon", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: couponInput.trim() || null }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast("error", data.error || "Invalid coupon code.");
    } else {
      setCart(data);
      setCouponInput("");
      showToast("success", "Coupon applied.");
    }
  };

  const removeCoupon = async () => {
    const res = await fetch("/api/cart/coupon", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: null }),
    });
    if (res.ok) {
      setCart(await res.json());
      showToast("success", "Coupon removed.");
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="h-64 animate-pulse rounded-xl bg-white border border-slate-200" />
      </div>
    );
  }

  if (!cart || cart.items.length === 0) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 text-center">
        <ShoppingBag className="mx-auto h-12 w-12 text-slate-300" />
        <h1 className="mt-4 text-2xl font-bold text-slate-900">Your shopping cart is empty</h1>
        <p className="mt-2 text-sm text-slate-600">
          Browse our hardware departments to add building materials, tools, and supplies.
        </p>
        <Link
          href="/shop"
          className="mt-6 inline-flex items-center gap-2 rounded-lg bg-slate-900 px-6 py-3 text-sm font-semibold text-white hover:bg-amber-600"
        >
          Continue Shopping
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">Shopping Cart</h1>

      {cart.notices.length > 0 && (
        <div className="mt-4 space-y-2">
          {cart.notices.map((n, i) => (
            <div key={i} className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
              <span>{n}</span>
            </div>
          ))}
        </div>
      )}

      <div className="mt-6 grid gap-8 lg:grid-cols-12">
        {/* Cart Items */}
        <div className="space-y-4 lg:col-span-8">
          {cart.items.map((item) => (
            <div
              key={item.cartItemId}
              className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center"
            >
              <img
                src={item.imageUrl}
                alt={item.name}
                className="h-24 w-28 shrink-0 rounded-lg border border-slate-100 object-cover"
              />
              <div className="flex-1">
                <Link href={`/product/${item.slug}`} className="text-sm font-bold text-slate-900 hover:text-amber-700">
                  {item.name}
                </Link>
                {item.variantTitle && (
                  <p className="text-xs font-medium text-amber-800">{item.variantTitle}</p>
                )}
                <p className="text-xs text-slate-500">
                  SKU: {item.sku} • {formatJMD(item.unitPriceCents)} / {item.sellingUnit}
                </p>
                {item.stockIssue && (
                  <p className="mt-1 text-xs font-semibold text-red-600">{item.stockIssue}</p>
                )}
              </div>

              <div className="flex items-center justify-between gap-4 sm:flex-col sm:items-end">
                <span className="text-base font-bold text-slate-950">
                  {formatJMD(item.lineSubtotalCents)}
                </span>

                <div className="flex items-center gap-2">
                  <div className="flex items-center rounded-lg border border-slate-300">
                    <button
                      type="button"
                      disabled={busyId === item.cartItemId || item.quantity <= item.minPurchaseQty}
                      onClick={() =>
                        updateQty(
                          item.cartItemId,
                          Math.max(item.minPurchaseQty, Number((item.quantity - item.quantityIncrement).toFixed(3)))
                        )
                      }
                      className="px-2.5 py-1 text-sm font-bold text-slate-700 disabled:opacity-40"
                    >
                      −
                    </button>
                    <span className="px-2.5 text-sm font-semibold">{item.quantity}</span>
                    <button
                      type="button"
                      disabled={busyId === item.cartItemId}
                      onClick={() =>
                        updateQty(
                          item.cartItemId,
                          Number((item.quantity + item.quantityIncrement).toFixed(3))
                        )
                      }
                      className="px-2.5 py-1 text-sm font-bold text-slate-700 disabled:opacity-40"
                    >
                      +
                    </button>
                  </div>

                  <button
                    type="button"
                    aria-label={`Remove ${item.name}`}
                    disabled={busyId === item.cartItemId}
                    onClick={() => removeItem(item.cartItemId)}
                    className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Summary */}
        <aside className="lg:col-span-4">
          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
            <h2 className="text-lg font-bold text-slate-900">Order Summary</h2>

            {/* Coupon Form */}
            {cart.appliedPromotion ? (
              <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
                <span className="flex items-center gap-1.5 font-semibold">
                  <Tag className="h-3.5 w-3.5" />
                  {cart.appliedPromotion.code}: -{formatJMD(cart.appliedPromotion.discountCents)}
                </span>
                <button type="button" onClick={removeCoupon} className="font-bold underline">
                  Remove
                </button>
              </div>
            ) : (
              <form onSubmit={applyCoupon} className="flex gap-2">
                <input
                  type="text"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value)}
                  placeholder="Promo code (e.g. BUILD10)"
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase"
                />
                <button
                  type="submit"
                  className="rounded-lg border border-slate-900 px-3.5 py-2 text-xs font-bold text-slate-900 hover:bg-slate-900 hover:text-white"
                >
                  Apply
                </button>
              </form>
            )}

            <dl className="space-y-2.5 border-t border-slate-100 pt-4 text-sm">
              <div className="flex justify-between">
                <dt className="text-slate-600">Subtotal</dt>
                <dd className="font-semibold text-slate-900">{formatJMD(cart.subtotalCents)}</dd>
              </div>
              {cart.discountCents > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <dt>Discount</dt>
                  <dd className="font-semibold">-{formatJMD(cart.discountCents)}</dd>
                </div>
              )}
              <div className="flex justify-between">
                <dt className="text-slate-600">
                  Estimated GCT {cart.taxInclusive ? "(Included)" : "(15%)"}
                </dt>
                <dd className="font-semibold text-slate-900">{formatJMD(cart.taxCents)}</dd>
              </div>
              <div className="flex justify-between text-xs text-slate-500">
                <dt>Delivery</dt>
                <dd>Calculated at checkout</dd>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-3 text-base font-bold text-slate-950">
                <dt>Estimated Total</dt>
                <dd>{formatJMD(cart.totalCents)}</dd>
              </div>
            </dl>

            <Link
              href="/checkout"
              aria-disabled={!cart.canCheckout}
              className={`flex w-full items-center justify-center gap-2 rounded-lg px-5 py-3 text-sm font-bold text-white transition ${
                cart.canCheckout
                  ? "bg-emerald-800 hover:bg-blue-900"
                  : "pointer-events-none bg-slate-300 text-slate-500"
              }`}
            >
              <span>Proceed to Checkout</span>
              <ArrowRight className="h-4 w-4" />
            </Link>

            <Link
              href="/shop"
              className="block text-center text-xs font-semibold text-slate-600 hover:text-slate-900"
            >
              Continue Shopping
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
