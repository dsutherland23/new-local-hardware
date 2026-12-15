"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { BusinessProfileSettings, PaymentConfigSettings } from "@/lib/settings";

export type BankInstructions = PaymentConfigSettings["bankTransferInstructions"];

interface UserInfo {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string;
  roles: string[];
}

interface StoreContextValue {
  business: BusinessProfileSettings;
  bank: BankInstructions;
  user: UserInfo | null;
  cartCount: number;
  loadingAuth: boolean;
  toast: { type: "success" | "error"; message: string } | null;
  showToast: (type: "success" | "error", message: string) => void;
  refreshSession: () => Promise<void>;
  refreshCartCount: () => Promise<void>;
  addToCart: (productId: string, variantId: string | null, quantity: number) => Promise<boolean>;
  toggleWishlist: (productId: string) => Promise<void>;
}

const StoreContext = createContext<StoreContextValue | null>(null);

export function StoreProvider({
  children,
  business,
  bank,
}: {
  children: React.ReactNode;
  business: BusinessProfileSettings;
  bank: BankInstructions;
}) {
  const [user, setUser] = useState<UserInfo | null>(null);
  const [cartCount, setCartCount] = useState(0);
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const showToast = useCallback((type: "success" | "error", message: string) => {
    setToast({ type, message });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 3800);
  }, []);

  const refreshSession = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setUser(data.user ?? null);
      }
    } finally {
      setLoadingAuth(false);
    }
  }, []);

  const refreshCartCount = useCallback(async () => {
    try {
      const res = await fetch("/api/cart", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setCartCount(Array.isArray(data.items) ? data.items.length : 0);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    refreshSession();
    refreshCartCount();
  }, [refreshSession, refreshCartCount]);

  const addToCart = useCallback(
    async (productId: string, variantId: string | null, quantity: number) => {
      try {
        const res = await fetch("/api/cart/items", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ productId, variantId, quantity }),
        });
        const data = await res.json();
        if (!res.ok) {
          showToast("error", data.error || "Unable to add item to cart.");
          return false;
        }
        setCartCount(Array.isArray(data.items) ? data.items.length : cartCount + 1);
        showToast("success", "Added to shopping cart.");
        return true;
      } catch {
        showToast("error", "Network error adding item to cart.");
        return false;
      }
    },
    [cartCount, showToast]
  );

  const toggleWishlist = useCallback(
    async (productId: string) => {
      if (!user) {
        showToast("error", "Please sign in to save items to your wishlist.");
        return;
      }
      try {
        const res = await fetch("/api/account/wishlist", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ productId }),
        });
        const data = await res.json();
        if (!res.ok) {
          showToast("error", data.error || "Could not update wishlist.");
          return;
        }
        showToast("success", data.message || "Saved to wishlist.");
      } catch {
        showToast("error", "Network error updating wishlist.");
      }
    },
    [user, showToast]
  );

  return (
    <StoreContext.Provider
      value={{
        business,
        bank,
        user,
        cartCount,
        loadingAuth,
        toast,
        showToast,
        refreshSession,
        refreshCartCount,
        addToCart,
        toggleWishlist,
      }}
    >
      {children}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 right-5 z-50 max-w-sm rounded-lg border px-4 py-3 text-sm font-medium shadow-lg ${
            toast.type === "success"
              ? "border-emerald-200 bg-emerald-950 text-white"
              : "border-red-200 bg-red-950 text-white"
          }`}
        >
          {toast.message}
        </div>
      )}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore must be used inside StoreProvider");
  return ctx;
}
