"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, Building2, CreditCard, Lock, PackageCheck, Truck } from "lucide-react";
import { formatJMD } from "@/lib/money";
import { useStore } from "@/components/StoreProvider";
import { trackEvent } from "@/components/ConsentAnalytics";

interface DeliveryZone {
  id: string;
  parish: string;
  is_supported: boolean;
  base_fee_cents: number;
  estimated_days_text: string;
  notes: string;
  community_rates: { id: string; communityName: string; feeCents: number }[];
}

interface CartSummary {
  items: {
    cartItemId: string;
    name: string;
    variantTitle: string;
    sellingUnit: string;
    quantity: number;
    lineSubtotalCents: number;
    stockIssue: string | null;
  }[];
  subtotalCents: number;
  discountCents: number;
  taxCents: number;
  taxInclusive: boolean;
  deliveryFeeCents: number;
  totalCents: number;
  deliveryQuote: {
    eligible: boolean;
    feeCents: number;
    freeDeliveryApplied: boolean;
    estimatedDays: string;
    requiresContactForHeavy: boolean;
    reason: string | null;
  } | null;
  canCheckout: boolean;
}

export default function CheckoutPage() {
  const { user, refreshCartCount, showToast, business, bank } = useStore();
  const router = useRouter();

  const [zones, setZones] = useState<DeliveryZone[]>([]);
  const [summary, setSummary] = useState<CartSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Form state
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");

  const [fulfilmentMethod, setFulfilmentMethod] = useState<"delivery" | "pickup">("delivery");
  const [parish, setParish] = useState("Kingston");
  const [community, setCommunity] = useState("");
  const [town, setTown] = useState("");
  const [streetAddress, setStreetAddress] = useState("");
  const [landmark, setLandmark] = useState("");
  const [recipientName, setRecipientName] = useState("");
  const [recipientPhone, setRecipientPhone] = useState("");
  const [deliveryInstructions, setDeliveryInstructions] = useState("");

  const [paymentMethod, setPaymentMethod] = useState<"card" | "bank_transfer" | "pay_on_pickup">("card");
  const [acceptTerms, setAcceptTerms] = useState(false);

  // Prefill from logged-in customer profile & default saved address
  useEffect(() => {
    if (user) {
      setFirstName(user.firstName);
      setLastName(user.lastName);
      setEmail(user.email);
      setPhone(user.phone);
      setRecipientName(`${user.firstName} ${user.lastName}`);
      setRecipientPhone(user.phone);
      fetch("/api/account/addresses")
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          const def = data?.addresses?.[0];
          if (def) {
            setStreetAddress(def.street_address || "");
            setCommunity(def.community || "");
            setTown(def.town || "");
            setParish(def.parish || "Kingston");
            setLandmark(def.landmark || "");
            setDeliveryInstructions(def.delivery_instructions || "");
          }
        })
        .catch(() => {});
    }
  }, [user]);

  useEffect(() => {
    fetch("/api/checkout/delivery")
      .then((r) => r.json())
      .then((d) => setZones(d.zones ?? []))
      .catch(() => {});
  }, []);

  const refreshPricing = useCallback(async () => {
    try {
      const res = await fetch("/api/checkout/delivery", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fulfilmentMethod,
          parish: fulfilmentMethod === "delivery" ? parish : undefined,
          community: fulfilmentMethod === "delivery" ? community : undefined,
        }),
      });
      if (res.ok) {
        setSummary(await res.json());
      }
    } finally {
      setLoading(false);
    }
  }, [fulfilmentMethod, parish, community]);

  useEffect(() => {
    refreshPricing();
  }, [refreshPricing]);

  const beganCheckout = React.useRef(false);
  useEffect(() => {
    if (summary && summary.items.length > 0 && !beganCheckout.current) {
      beganCheckout.current = true;
      trackEvent("begin_checkout", { currency: "JMD", value: summary.totalCents / 100 });
    }
  }, [summary]);

  // If user switches to delivery while pay_on_pickup is selected, reset payment method to card
  useEffect(() => {
    if (fulfilmentMethod === "delivery" && paymentMethod === "pay_on_pickup") {
      setPaymentMethod("card");
    }
  }, [fulfilmentMethod, paymentMethod]);

  const selectedZone = zones.find((z) => z.parish === parish);

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!acceptTerms) {
      setError("Please accept the Terms and Conditions before placing your order.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/checkout/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerFirstName: firstName,
          customerLastName: lastName,
          customerEmail: email,
          customerPhone: phone,
          fulfilmentMethod,
          paymentMethod,
          acceptTerms: true,
          address:
            fulfilmentMethod === "delivery"
              ? {
                  recipientName: recipientName || `${firstName} ${lastName}`,
                  recipientPhone: recipientPhone || phone,
                  streetAddress,
                  community,
                  town,
                  parish,
                  landmark,
                  deliveryInstructions,
                }
              : undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to place order.");
        setSubmitting(false);
        return;
      }

      refreshCartCount();

      if (paymentMethod === "card" && data.hostedPaymentUrl) {
        router.push(data.hostedPaymentUrl);
      } else {
        showToast("success", `Order ${data.orderNumber} placed successfully.`);
        router.push(`/order-confirmation/${data.orderNumber}?token=${data.guestAccessToken}`);
      }
    } catch {
      setError("Network error while creating your order. Please try again.");
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="h-96 animate-pulse rounded-xl bg-white border border-slate-200" />
      </div>
    );
  }

  if (!summary || summary.items.length === 0) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 text-center">
        <h1 className="text-2xl font-bold text-slate-900">Your cart is empty</h1>
        <Link href="/shop" className="mt-4 inline-block rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white">
          Return to Shop
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">Secure Checkout</h1>
          <p className="mt-1 text-sm text-slate-600">
            {user ? `Signed in as ${user.email}` : "Guest checkout available — or "}
            {!user && (
              <Link href="/login?next=/checkout" className="font-semibold text-amber-700 underline">
                sign in to use saved addresses
              </Link>
            )}
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
          <Lock className="h-4 w-4" /> Server-verified JMD totals &amp; stock
        </span>
      </div>

      {error && (
        <div role="alert" className="mt-5 rounded-lg border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-900">
          {error}
        </div>
      )}

      <form onSubmit={handlePlaceOrder} className="mt-6 grid gap-8 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          {/* Step 1: Customer Information */}
          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-bold text-slate-900">1. Customer Information</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="chk-first" className="block text-xs font-semibold text-slate-700">First Name *</label>
                <input id="chk-first" required value={firstName} onChange={(e) => setFirstName(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label htmlFor="chk-last" className="block text-xs font-semibold text-slate-700">Last Name *</label>
                <input id="chk-last" required value={lastName} onChange={(e) => setLastName(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label htmlFor="chk-email" className="block text-xs font-semibold text-slate-700">Email Address *</label>
                <input id="chk-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label htmlFor="chk-phone" className="block text-xs font-semibold text-slate-700">Telephone Number *</label>
                <input id="chk-phone" required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="876-555-0199" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
            </div>
          </section>

          {/* Step 2: Delivery or Pickup */}
          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-bold text-slate-900">2. Delivery or In-Store Pickup</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setFulfilmentMethod("delivery")}
                className={`flex items-start gap-3 rounded-lg border p-4 text-left ${
                  fulfilmentMethod === "delivery"
                    ? "border-amber-600 bg-amber-50/60 ring-1 ring-amber-600"
                    : "border-slate-200 hover:border-slate-400"
                }`}
              >
                <Truck className="mt-0.5 h-5 w-5 text-amber-600" />
                <div>
                  <p className="text-sm font-bold text-slate-900">Parish Delivery</p>
                  <p className="text-xs text-slate-600">Delivered to your Jamaican address</p>
                </div>
              </button>
              <button
                type="button"
                onClick={() => setFulfilmentMethod("pickup")}
                className={`flex items-start gap-3 rounded-lg border p-4 text-left ${
                  fulfilmentMethod === "pickup"
                    ? "border-amber-600 bg-amber-50/60 ring-1 ring-amber-600"
                    : "border-slate-200 hover:border-slate-400"
                }`}
              >
                <PackageCheck className="mt-0.5 h-5 w-5 text-amber-600" />
                <div>
                  <p className="text-sm font-bold text-slate-900">In-Store Pickup (Free)</p>
                  <p className="text-xs text-slate-600">Collect at {business.address}</p>
                </div>
              </button>
            </div>

            {fulfilmentMethod === "delivery" ? (
              <div className="mt-5 space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="chk-parish" className="block text-xs font-semibold text-slate-700">Parish *</label>
                    <select
                      id="chk-parish"
                      value={parish}
                      onChange={(e) => {
                        setParish(e.target.value);
                        setCommunity("");
                      }}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      {zones.map((z) => (
                        <option key={z.id} value={z.parish}>
                          {z.parish} {!z.is_supported ? "(Pickup Only)" : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="chk-comm" className="block text-xs font-semibold text-slate-700">Community / District</label>
                    {selectedZone && selectedZone.community_rates?.length > 0 ? (
                      <select
                        id="chk-comm"
                        value={community}
                        onChange={(e) => setCommunity(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                      >
                        <option value="">Standard {parish} area</option>
                        {selectedZone.community_rates.map((c) => (
                          <option key={c.id} value={c.communityName}>
                            {c.communityName} ({formatJMD(c.feeCents)})
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        id="chk-comm"
                        value={community}
                        onChange={(e) => setCommunity(e.target.value)}
                        placeholder="e.g. Barbican, Portmore"
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    )}
                  </div>
                </div>

                {summary.deliveryQuote && !summary.deliveryQuote.eligible && (
                  <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3.5 text-xs text-red-900">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                    <div>
                      <p className="font-semibold">{summary.deliveryQuote.reason}</p>
                      <button
                        type="button"
                        onClick={() => setFulfilmentMethod("pickup")}
                        className="mt-1.5 font-bold underline"
                      >
                        Switch to Free In-Store Pickup
                      </button>
                    </div>
                  </div>
                )}

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label htmlFor="chk-street" className="block text-xs font-semibold text-slate-700">Street Address *</label>
                    <input id="chk-street" required value={streetAddress} onChange={(e) => setStreetAddress(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                  </div>
                  <div>
                    <label htmlFor="chk-town" className="block text-xs font-semibold text-slate-700">Town / City *</label>
                    <input id="chk-town" required value={town} onChange={(e) => setTown(e.target.value)} placeholder="e.g. Kingston 6" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                  </div>
                  <div>
                    <label htmlFor="chk-landmark" className="block text-xs font-semibold text-slate-700">Nearby Landmark</label>
                    <input id="chk-landmark" value={landmark} onChange={(e) => setLandmark(e.target.value)} placeholder="e.g. Opposite Total Gas Station" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                  </div>
                  <div>
                    <label htmlFor="chk-rname" className="block text-xs font-semibold text-slate-700">Recipient Name *</label>
                    <input id="chk-rname" required value={recipientName} onChange={(e) => setRecipientName(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                  </div>
                  <div>
                    <label htmlFor="chk-rphone" className="block text-xs font-semibold text-slate-700">Recipient Phone *</label>
                    <input id="chk-rphone" required value={recipientPhone} onChange={(e) => setRecipientPhone(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="chk-inst" className="block text-xs font-semibold text-slate-700">Delivery Instructions (Optional)</label>
                    <textarea id="chk-inst" rows={2} value={deliveryInstructions} onChange={(e) => setDeliveryInstructions(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700 space-y-1">
                <p className="font-bold text-slate-900">{business.storeName}</p>
                <p>{business.address}</p>
                <p>{business.openingHours}</p>
                <p className="pt-1 text-slate-600">{business.pickupInstructions}</p>
              </div>
            )}
          </section>

          {/* Step 3: Payment Method */}
          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-bold text-slate-900">3. Payment Method</h2>
            <div className="mt-4 space-y-3">
              <label className={`flex cursor-pointer items-start gap-3 rounded-lg border p-4 ${paymentMethod === "card" ? "border-amber-600 bg-amber-50/50" : "border-slate-200"}`}>
                <input type="radio" name="pay" checked={paymentMethod === "card"} onChange={() => setPaymentMethod("card")} className="mt-1" />
                <div className="flex-1">
                  <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    <CreditCard className="h-4 w-4 text-amber-600" /> Debit / Credit Card (Hosted Secure Checkout)
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600">Pay online in JMD via tokenized gateway. We never store your card details.</p>
                </div>
              </label>

              <label className={`flex cursor-pointer items-start gap-3 rounded-lg border p-4 ${paymentMethod === "bank_transfer" ? "border-amber-600 bg-amber-50/50" : "border-slate-200"}`}>
                <input type="radio" name="pay" checked={paymentMethod === "bank_transfer"} onChange={() => setPaymentMethod("bank_transfer")} className="mt-1" />
                <div className="flex-1">
                  <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    <Building2 className="h-4 w-4 text-amber-600" /> Direct Bank Transfer ({bank.bankName})
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600">Transfer to our {bank.bankName} account and upload your transfer confirmation for staff verification.</p>
                </div>
              </label>

              {fulfilmentMethod === "pickup" && (
                <label className={`flex cursor-pointer items-start gap-3 rounded-lg border p-4 ${paymentMethod === "pay_on_pickup" ? "border-amber-600 bg-amber-50/50" : "border-slate-200"}`}>
                  <input type="radio" name="pay" checked={paymentMethod === "pay_on_pickup"} onChange={() => setPaymentMethod("pay_on_pickup")} className="mt-1" />
                  <div className="flex-1">
                    <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                      <PackageCheck className="h-4 w-4 text-amber-600" /> Pay on Pickup
                    </div>
                    <p className="mt-0.5 text-xs text-slate-600">Reserve your order now and pay by card or cash when collecting in store.</p>
                  </div>
                </label>
              )}
            </div>
          </section>
        </div>

        {/* Step 4: Review & Submit */}
        <aside className="lg:col-span-5">
          <div className="sticky top-28 rounded-xl border border-slate-200 bg-white p-6 space-y-5">
            <h2 className="text-base font-bold text-slate-900">4. Review Order</h2>
            <ul className="divide-y divide-slate-100 text-sm">
              {summary.items.map((i) => (
                <li key={i.cartItemId} className="flex justify-between gap-3 py-2.5">
                  <div>
                    <p className="font-medium text-slate-900">{i.name}</p>
                    <p className="text-xs text-slate-500">
                      {i.variantTitle ? `${i.variantTitle} • ` : ""}
                      {i.quantity} {i.sellingUnit}
                    </p>
                  </div>
                  <span className="font-semibold text-slate-900">{formatJMD(i.lineSubtotalCents)}</span>
                </li>
              ))}
            </ul>

            <dl className="space-y-2 border-t border-slate-200 pt-4 text-sm">
              <div className="flex justify-between">
                <dt className="text-slate-600">Subtotal</dt>
                <dd className="font-semibold">{formatJMD(summary.subtotalCents)}</dd>
              </div>
              {summary.discountCents > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <dt>Discount</dt>
                  <dd className="font-semibold">-{formatJMD(summary.discountCents)}</dd>
                </div>
              )}
              <div className="flex justify-between">
                <dt className="text-slate-600">GCT {summary.taxInclusive ? "(Included)" : "(15%)"}</dt>
                <dd className="font-semibold">{formatJMD(summary.taxCents)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-600">
                  {fulfilmentMethod === "pickup" ? "In-Store Pickup" : `Delivery (${parish})`}
                </dt>
                <dd className="font-semibold">
                  {summary.deliveryQuote?.freeDeliveryApplied
                    ? "FREE"
                    : formatJMD(summary.deliveryFeeCents)}
                </dd>
              </div>
              {summary.deliveryQuote?.estimatedDays && (
                <p className="text-xs text-slate-500">Est. fulfilment: {summary.deliveryQuote.estimatedDays}</p>
              )}
              <div className="flex justify-between border-t border-slate-200 pt-3 text-lg font-bold text-slate-950">
                <dt>Total Payable (JMD)</dt>
                <dd>{formatJMD(summary.totalCents)}</dd>
              </div>
            </dl>

            <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={acceptTerms}
                onChange={(e) => setAcceptTerms(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300"
              />
              <span>
                I accept the{" "}
                <Link href="/pages/terms-and-conditions" target="_blank" className="font-semibold text-amber-700 underline">
                  Terms &amp; Conditions
                </Link>{" "}
                and{" "}
                <Link href="/pages/return-and-refund-policy" target="_blank" className="font-semibold text-amber-700 underline">
                  Return Policy
                </Link>
                .
              </span>
            </label>

            <button
              type="submit"
              disabled={!summary.canCheckout || submitting}
              className="w-full rounded-lg bg-emerald-800 px-6 py-3.5 text-sm font-bold text-white transition hover:bg-blue-900 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500"
            >
              {submitting
                ? "Processing Order..."
                : paymentMethod === "card"
                  ? `Continue to Secure Card Payment (${formatJMD(summary.totalCents)})`
                  : `Place Order (${formatJMD(summary.totalCents)})`}
            </button>
          </div>
        </aside>
      </form>
    </div>
  );
}
