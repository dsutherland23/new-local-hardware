"use client";

import React, { useState } from "react";
import { FileText, Search } from "lucide-react";
import { formatJMD } from "@/lib/money";

export default function TrackOrderPage() {
  const [orderNumber, setOrderNumber] = useState("");
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [order, setOrder] = useState<any>(null);

  const handleTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setOrder(null);
    try {
      const res = await fetch(
        `/api/orders/track?orderNumber=${encodeURIComponent(orderNumber.trim())}&email=${encodeURIComponent(email.trim())}`
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Order not found.");
      } else {
        setOrder(data.order);
      }
    } catch {
      setError("Unable to look up order right now.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-bold text-slate-900">Track Your Order</h1>
      <p className="mt-2 text-sm text-slate-600">
        Enter your order number and the email address used during checkout to check fulfilment status.
      </p>

      <form onSubmit={handleTrack} className="mt-6 grid gap-4 rounded-xl border border-slate-200 bg-white p-6 sm:grid-cols-3">
        <div>
          <label htmlFor="t-num" className="block text-xs font-semibold text-slate-700">Order Number *</label>
          <input
            id="t-num"
            required
            placeholder="IBH-261215-12345"
            value={orderNumber}
            onChange={(e) => setOrderNumber(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label htmlFor="t-email" className="block text-xs font-semibold text-slate-700">Order Email *</label>
          <input
            id="t-email"
            type="email"
            required
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div className="flex items-end">
          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-600 disabled:opacity-50"
          >
            <Search className="h-4 w-4" />
            <span>{loading ? "Checking..." : "Track Order"}</span>
          </button>
        </div>
      </form>

      {error && (
        <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-900">{error}</div>
      )}

      {order && (
        <div className="mt-6 rounded-xl border border-slate-200 bg-white p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Order {order.orderNumber}</h2>
              <p className="text-xs text-slate-500">
                Placed {new Date(order.createdAt).toLocaleString("en-JM", { timeZone: "America/Jamaica" })}
              </p>
            </div>
            <div className="flex gap-2 text-xs font-bold uppercase">
              <span className="rounded-full bg-slate-100 px-3 py-1 text-slate-800">
                {order.orderStatus.replace(/_/g, " ")}
              </span>
              <span className="rounded-full bg-amber-100 px-3 py-1 text-amber-900">
                {order.paymentStatus.replace(/_/g, " ")}
              </span>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">Status History</h3>
            <ul className="mt-2 space-y-2 border-l-2 border-amber-500 pl-4 text-sm">
              {order.history?.map((h: any) => (
                <li key={h.id}>
                  <p className="font-semibold capitalize text-slate-900">{h.to_status.replace(/_/g, " ")}</p>
                  {h.note && <p className="text-xs text-slate-600">{h.note}</p>}
                  <p className="text-[11px] text-slate-400">
                    {new Date(h.created_at).toLocaleString("en-JM", { timeZone: "America/Jamaica" })}
                  </p>
                </li>
              ))}
            </ul>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 text-sm">
            <span className="font-bold text-slate-950">Total: {formatJMD(order.totalCents)}</span>
            <div className="flex gap-2">
              <a
                href={`/api/orders/${order.id}/invoice?token=${encodeURIComponent(order.guestAccessToken)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
              >
                <FileText className="h-3.5 w-3.5" /> Invoice PDF
              </a>
              {order.receipt && (
                <a
                  href={`/api/orders/${order.id}/receipt?token=${encodeURIComponent(order.guestAccessToken)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                >
                  <FileText className="h-3.5 w-3.5" /> Receipt PDF
                </a>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
