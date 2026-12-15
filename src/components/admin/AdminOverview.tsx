"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Database, HardDrive, CreditCard } from "lucide-react";
import { formatJMD } from "@/lib/money";

export function AdminOverview({ mode }: { mode: "overview" | "health" }) {
  const [days, setDays] = useState(30);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/dashboard?days=${days}`, { cache: "no-store" });
      if (res.ok) setData(await res.json());
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading || !data) {
    return <div className="h-64 animate-pulse rounded-xl bg-white border border-slate-200" />;
  }

  if (mode === "health") {
    const h = data.systemHealth;
    return (
      <div className="space-y-6">
        <h2 className="text-xl font-bold text-slate-900">System Health &amp; Diagnostics</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase text-slate-500">PostgreSQL Database</span>
              <Database className="h-5 w-5 text-slate-600" />
            </div>
            <p className="mt-2 flex items-center gap-1.5 text-sm font-bold text-emerald-700">
              <CheckCircle2 className="h-4 w-4" /> {h.database.ok ? `Connected (${h.database.latencyMs}ms)` : "Error"}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase text-slate-500">File Storage</span>
              <HardDrive className="h-5 w-5 text-slate-600" />
            </div>
            <p className="mt-2 flex items-center gap-1.5 text-sm font-bold text-emerald-700">
              <CheckCircle2 className="h-4 w-4" /> {h.storage.ok ? "Writable (Private + Public)" : h.storage.error}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase text-slate-500">Payment Gateway</span>
              <CreditCard className="h-5 w-5 text-slate-600" />
            </div>
            <p className="mt-2 text-sm font-bold text-slate-900">
              {h.paymentGateway.provider.toUpperCase()} — {h.paymentGateway.mode}
            </p>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-sm font-bold text-slate-900">Recent Failed / Cancelled Payments</h3>
            {h.failedPayments.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500">No failed payment events recorded.</p>
            ) : (
              <ul className="mt-3 divide-y divide-slate-100 text-xs">
                {h.failedPayments.map((fp: any) => (
                  <li key={fp.reference} className="flex justify-between py-2">
                    <span><strong>{fp.order_number}</strong> ({fp.status})</span>
                    <span className="font-semibold">{formatJMD(fp.amount_cents)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-sm font-bold text-slate-900">Recent Application Errors</h3>
            {h.recentErrors.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500">No application errors logged.</p>
            ) : (
              <ul className="mt-3 divide-y divide-slate-100 text-xs">
                {h.recentErrors.map((e: any) => (
                  <li key={e.id} className="py-2">
                    <span className="font-bold text-red-700">[{e.source}]</span> {e.message}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    );
  }

  const m = data.metrics;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold text-slate-900">Dashboard Overview</h2>
        <select
          value={days}
          onChange={(e) => setDays(Number(e.target.value))}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium"
        >
          <option value={7}>Last 7 Days</option>
          <option value={30}>Last 30 Days</option>
          <option value={90}>Last 90 Days</option>
          <option value={365}>Last 12 Months</option>
        </select>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-semibold uppercase text-slate-500">Net Paid Revenue</p>
          <p className="mt-1.5 text-2xl font-bold text-emerald-700">{formatJMD(m.netRevenueCents)}</p>
          <p className="mt-1 text-xs text-slate-500">
            Paid: {formatJMD(m.paidRevenueCents)} • Refunds: {formatJMD(m.refundedCents)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-semibold uppercase text-slate-500">Unpaid / Pending Value</p>
          <p className="mt-1.5 text-2xl font-bold text-amber-700">{formatJMD(m.unpaidOrdersValueCents)}</p>
          <p className="mt-1 text-xs text-slate-500">
            {m.pendingOrders} awaiting fulfilment • {m.paidOrders} paid / {m.totalOrders} total orders
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-semibold uppercase text-slate-500">Catalogue &amp; Customers</p>
          <p className="mt-1.5 text-2xl font-bold text-slate-900">{m.totalProducts} Products</p>
          <p className="mt-1 text-xs text-slate-500">{m.activeCustomers} registered customers</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-semibold uppercase text-slate-500">Inventory Alerts</p>
          <p className="mt-1.5 flex items-center gap-2 text-2xl font-bold text-red-700">
            <AlertTriangle className="h-5 w-5" /> {m.outOfStockCount} OOS
          </p>
          <p className="mt-1 text-xs text-amber-800">{m.lowStockCount} low-stock SKUs</p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7">
          <h3 className="text-sm font-bold text-slate-900">Recent Orders</h3>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500 uppercase">
                <tr>
                  <th className="py-2 pr-3">Order #</th>
                  <th className="py-2 pr-3">Customer</th>
                  <th className="py-2 pr-3">Order</th>
                  <th className="py-2 pr-3">Payment</th>
                  <th className="py-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.recentOrders.map((o: any) => (
                  <tr key={o.id}>
                    <td className="py-2.5 pr-3 font-bold text-slate-900">{o.order_number}</td>
                    <td className="py-2.5 pr-3">{o.customer_first_name} {o.customer_last_name}</td>
                    <td className="py-2.5 pr-3 capitalize">{o.order_status.replace(/_/g, " ")}</td>
                    <td className="py-2.5 pr-3 capitalize">{o.payment_status.replace(/_/g, " ")}</td>
                    <td className="py-2.5 text-right font-bold">{formatJMD(o.totalCents)}</td>
                  </tr>
                ))}
                {data.recentOrders.length === 0 && (
                  <tr><td colSpan={5} className="py-6 text-center text-slate-500">No orders placed yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5">
          <h3 className="text-sm font-bold text-slate-900">Best-Selling Products (Paid)</h3>
          <ul className="mt-3 divide-y divide-slate-100 text-xs">
            {data.topProducts.map((tp: any) => (
              <li key={tp.sku} className="flex items-center justify-between py-2.5">
                <div>
                  <p className="font-semibold text-slate-900">{tp.name}</p>
                  <p className="text-slate-500">SKU: {tp.sku} • {tp.unitsSold} sold</p>
                </div>
                <span className="font-bold text-slate-900">{formatJMD(tp.revenueCents)}</span>
              </li>
            ))}
            {data.topProducts.length === 0 && (
              <li className="py-6 text-center text-slate-500">No paid sales recorded yet.</li>
            )}
          </ul>
        </div>
      </div>
    </div>
  );
}
