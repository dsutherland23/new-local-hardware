"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Download, ImagePlus, Printer, Trash2 } from "lucide-react";
import { formatJMD, toCents } from "@/lib/money";
import { useStore } from "@/components/StoreProvider";

export function AdminOperations({
  section,
}: {
  section:
    | "promotions"
    | "delivery"
    | "customers"
    | "enquiries"
    | "content"
    | "reports"
    | "staff"
    | "audit_logs"
    | "settings";
}) {
  const { showToast } = useStore();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [reportDays, setReportDays] = useState(30);

  // Forms
  const [promoForm, setPromoForm] = useState({ name: "", code: "", discountType: "percentage", discountValue: "10", minOrderJmd: "10000" });
  const [staffForm, setStaffForm] = useState({ firstName: "", lastName: "", email: "", phone: "", password: "", roleCode: "sales_fulfilment_staff" });
  const [editingPage, setEditingPage] = useState<any>(null);
  const [editingBanner, setEditingBanner] = useState<any>(null);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setData(null);
    try {
      const url =
        section === "reports"
          ? `/api/admin/reports?days=${reportDays}`
          : `/api/admin/manage?resource=${section}`;
      const res = await fetch(url, { cache: "no-store" });
      if (res.ok) setData(await res.json());
      else {
        const d = await res.json();
        showToast("error", d.error || "Access denied.");
      }
    } finally {
      setLoading(false);
    }
  }, [section, reportDays, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const mutate = async (resource: string, action: string, payload: Record<string, unknown>, msg = "Saved.") => {
    const res = await fetch("/api/admin/manage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ resource, action, data: payload }),
    });
    const d = await res.json();
    if (!res.ok) showToast("error", d.error || "Operation failed.");
    else {
      showToast("success", d.message || msg);
      load();
    }
  };

  if (loading || !data) {
    return <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white" />;
  }

  if (section === "promotions") {
    return (
      <div className="space-y-6">
        <h2 className="text-xl font-bold text-slate-900">Discounts &amp; Promotions</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const val = promoForm.discountType === "percentage" ? Number(promoForm.discountValue) * 100 : toCents(promoForm.discountValue);
            mutate("promotions", "create", {
              name: promoForm.name,
              code: promoForm.code,
              discountType: promoForm.discountType,
              discountValue: val,
              minOrderCents: toCents(promoForm.minOrderJmd),
            }, "Promotion created.");
            setPromoForm({ name: "", code: "", discountType: "percentage", discountValue: "10", minOrderJmd: "10000" });
          }}
          className="grid gap-3 rounded-xl border border-slate-200 bg-white p-5 sm:grid-cols-5"
        >
          <input required placeholder="Promotion Name" value={promoForm.name} onChange={(e) => setPromoForm({ ...promoForm, name: e.target.value })} className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          <input required placeholder="Coupon Code" value={promoForm.code} onChange={(e) => setPromoForm({ ...promoForm, code: e.target.value.toUpperCase() })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs uppercase" />
          <select value={promoForm.discountType} onChange={(e) => setPromoForm({ ...promoForm, discountType: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs">
            <option value="percentage">Percentage (%)</option>
            <option value="fixed">Fixed (JMD)</option>
          </select>
          <input required type="number" placeholder="Value (% or JMD)" value={promoForm.discountValue} onChange={(e) => setPromoForm({ ...promoForm, discountValue: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          <input type="number" placeholder="Min Order (JMD)" value={promoForm.minOrderJmd} onChange={(e) => setPromoForm({ ...promoForm, minOrderJmd: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          <button type="submit" className="rounded-lg bg-emerald-800 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-900">Create Coupon</button>
        </form>

        <div className="rounded-xl border border-slate-200 bg-white p-5 overflow-x-auto">
          <table className="w-full min-w-[600px] text-left text-xs">
            <thead className="border-b border-slate-200 uppercase text-slate-500">
              <tr>
                <th className="py-2 pr-3">Name / Code</th>
                <th className="py-2 pr-3">Discount</th>
                <th className="py-2 pr-3">Min Order</th>
                <th className="py-2 pr-3">Uses</th>
                <th className="py-2">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.promotions?.map((p: any) => (
                <tr key={p.id}>
                  <td className="py-2.5 pr-3"><p className="font-bold">{p.name}</p><p className="font-mono text-blue-800">{p.code}</p></td>
                  <td className="py-2.5 pr-3">{p.discount_type === "percentage" ? `${p.discount_value / 100}%` : formatJMD(p.discount_value)}</td>
                  <td className="py-2.5 pr-3">{formatJMD(p.min_order_cents)}</td>
                  <td className="py-2.5 pr-3">{p.usage_count}{p.usage_limit ? ` / ${p.usage_limit}` : ""}</td>
                  <td className="py-2.5">
                    <button type="button" onClick={() => mutate("promotions", "toggle", { id: p.id, isActive: !p.is_active })} className={`rounded px-2.5 py-1 font-bold ${p.is_active ? "bg-emerald-100 text-emerald-800" : "bg-slate-200 text-slate-700"}`}>
                      {p.is_active ? "Active" : "Inactive"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (section === "delivery") {
    return (
      <div className="space-y-6">
        <h2 className="text-xl font-bold text-slate-900">Jamaican Parish Delivery Configuration</h2>
        <div className="rounded-xl border border-slate-200 bg-white p-5 overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead className="border-b border-slate-200 uppercase text-slate-500">
              <tr>
                <th className="py-2 pr-3">Parish</th>
                <th className="py-2 pr-3">Supported</th>
                <th className="py-2 pr-3">Base Fee</th>
                <th className="py-2 pr-3">Free Over</th>
                <th className="py-2 pr-3">Heavy Fee</th>
                <th className="py-2">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.zones?.map((z: any) => (
                <tr key={z.id}>
                  <td className="py-2.5 pr-3 font-bold text-slate-900">{z.parish}</td>
                  <td className="py-2.5 pr-3">{z.is_supported ? "Yes" : "Pickup Only"}</td>
                  <td className="py-2.5 pr-3">{formatJMD(z.base_fee_cents)}</td>
                  <td className="py-2.5 pr-3">{z.free_delivery_threshold_cents ? formatJMD(z.free_delivery_threshold_cents) : "—"}</td>
                  <td className="py-2.5 pr-3">{z.heavy_item_supported && z.heavy_item_fee_cents ? formatJMD(z.heavy_item_fee_cents) : "Not supported"}</td>
                  <td className="py-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        mutate("delivery", "update_zone", {
                          id: z.id,
                          isSupported: !z.is_supported,
                          baseFeeCents: z.base_fee_cents,
                          freeDeliveryThresholdCents: z.free_delivery_threshold_cents,
                          minOrderCents: z.min_order_cents,
                          maxWeightKg: z.max_weight_kg,
                          estimatedDaysText: z.estimated_days_text,
                          heavyItemSupported: z.heavy_item_supported,
                          heavyItemFeeCents: z.heavy_item_fee_cents,
                          notes: z.notes,
                        }, `Updated ${z.parish} delivery status.`)
                      }
                      className="font-bold text-blue-800 hover:underline"
                    >
                      Toggle Supported
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (section === "customers") {
    return (
      <div className="space-y-6">
        <h2 className="text-xl font-bold text-slate-900">Customer Directory</h2>
        <div className="rounded-xl border border-slate-200 bg-white p-5 overflow-x-auto">
          <table className="w-full min-w-[600px] text-left text-xs">
            <thead className="border-b border-slate-200 uppercase text-slate-500">
              <tr>
                <th className="py-2 pr-3">Customer</th>
                <th className="py-2 pr-3">Phone</th>
                <th className="py-2 pr-3">Orders</th>
                <th className="py-2 pr-3">Total Spent</th>
                <th className="py-2">Access</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.customers?.map((c: any) => (
                <tr key={c.id}>
                  <td className="py-2.5 pr-3"><p className="font-bold">{c.first_name} {c.last_name}</p><p className="text-slate-500">{c.email}</p></td>
                  <td className="py-2.5 pr-3">{c.phone}</td>
                  <td className="py-2.5 pr-3">{c.order_count}</td>
                  <td className="py-2.5 pr-3 font-bold">{formatJMD(c.totalSpentCents)}</td>
                  <td className="py-2.5">
                    <button
                      type="button"
                      onClick={() => mutate("customers", "toggle_restrict", { id: c.id, isRestricted: !c.is_restricted })}
                      className={`rounded px-2.5 py-1 font-bold ${c.is_restricted ? "bg-red-100 text-red-800" : "bg-emerald-100 text-emerald-800"}`}
                    >
                      {c.is_restricted ? "Restricted (Unblock)" : "Active"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (section === "enquiries") {
    return (
      <div className="space-y-6">
        <h2 className="text-xl font-bold text-slate-900">Contact Enquiries</h2>
        <div className="space-y-3">
          {data.enquiries?.map((enq: any) => (
            <div key={enq.id} className="rounded-xl border border-slate-200 bg-white p-4 text-xs space-y-2">
              <div className="flex justify-between">
                <p className="font-bold text-slate-900">{enq.subject} — {enq.name} ({enq.email})</p>
                <span className="rounded bg-blue-50 px-2 py-0.5 uppercase font-bold text-blue-900">{enq.status}</span>
              </div>
              <p className="text-slate-700">{enq.message}</p>
              <div className="flex gap-3">
                <button type="button" onClick={() => mutate("enquiries", "update_status", { id: enq.id, status: "replied" })} className="font-bold text-emerald-700 hover:underline">Mark Replied</button>
                <button type="button" onClick={() => mutate("enquiries", "update_status", { id: enq.id, status: "archived" })} className="font-bold text-slate-500 hover:underline">Archive</button>
              </div>
            </div>
          ))}
          {data.enquiries?.length === 0 && <p className="text-sm text-slate-500">No enquiries received yet.</p>}
        </div>
      </div>
    );
  }

  if (section === "content") {
    return (
      <div className="space-y-6">
        <h2 className="text-xl font-bold text-slate-900">Website Content, Banners &amp; Policy Pages</h2>

        {editingBanner && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              mutate("content", "update_banner", {
                id: editingBanner.id,
                title: editingBanner.title,
                subtitle: editingBanner.subtitle,
                badgeText: editingBanner.badge_text,
                imageUrl: editingBanner.image_url,
                ctaLabel: editingBanner.cta_label,
                ctaHref: editingBanner.cta_href,
                isActive: editingBanner.is_active,
              }, "Banner updated.");
              setEditingBanner(null);
            }}
            className="rounded-xl border border-blue-200 bg-white p-5 space-y-3"
          >
            <h3 className="text-sm font-bold text-slate-900">Edit Banner ({editingBanner.placement})</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <input value={editingBanner.badge_text ?? ""} onChange={(e) => setEditingBanner({ ...editingBanner, badge_text: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" placeholder="Badge Text (e.g. FEATURED PROMO)" />
              <input value={editingBanner.image_url ?? ""} onChange={(e) => setEditingBanner({ ...editingBanner, image_url: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" placeholder="Image URL (e.g. /images/banners/hero-power-tools.jpg)" />
            </div>
            <input value={editingBanner.title} onChange={(e) => setEditingBanner({ ...editingBanner, title: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" placeholder="Headline" />
            <textarea rows={2} value={editingBanner.subtitle} onChange={(e) => setEditingBanner({ ...editingBanner, subtitle: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" placeholder="Subtitle" />
            <div className="grid gap-3 sm:grid-cols-2">
              <input value={editingBanner.cta_label} onChange={(e) => setEditingBanner({ ...editingBanner, cta_label: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" placeholder="Button Label" />
              <input value={editingBanner.cta_href} onChange={(e) => setEditingBanner({ ...editingBanner, cta_href: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" placeholder="Button Link (e.g. /shop)" />
            </div>
            <label className="flex items-center gap-2 text-xs">
              <input type="checkbox" checked={Boolean(editingBanner.is_active)} onChange={(e) => setEditingBanner({ ...editingBanner, is_active: e.target.checked })} />
              <span>Active on Homepage</span>
            </label>
            <div className="flex gap-2">
              <button type="submit" className="rounded-lg bg-emerald-800 px-4 py-2 text-xs font-bold text-white">Save Banner</button>
              <button type="button" onClick={() => setEditingBanner(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-bold">Cancel</button>
            </div>
          </form>
        )}

        <div className="space-y-2">
          <h3 className="text-sm font-bold text-slate-800">Homepage Banners</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            {data.banners?.map((b: any) => (
              <div key={b.id} className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4">
                <div>
                  <span className="rounded bg-blue-50 px-2 py-0.5 text-[10px] font-bold uppercase text-blue-800">{b.placement}</span>
                  <p className="mt-1 text-sm font-bold text-slate-900">{b.title}</p>
                </div>
                <button type="button" onClick={() => setEditingBanner(b)} className="text-xs font-bold text-blue-800 hover:underline">Edit</button>
              </div>
            ))}
          </div>
        </div>

        {editingPage && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              mutate("content", "update_page", { id: editingPage.id, title: editingPage.title, bodyMarkdown: editingPage.body_markdown }, "Page updated.");
              setEditingPage(null);
            }}
            className="rounded-xl border border-emerald-200 bg-white p-5 space-y-3"
          >
            <h3 className="text-sm font-bold">Editing: {editingPage.slug}</h3>
            <input value={editingPage.title} onChange={(e) => setEditingPage({ ...editingPage, title: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <textarea rows={8} value={editingPage.body_markdown} onChange={(e) => setEditingPage({ ...editingPage, body_markdown: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono" />
            <div className="flex gap-2">
              <button type="submit" className="rounded-lg bg-emerald-800 px-4 py-2 text-xs font-bold text-white">Save Content</button>
              <button type="button" onClick={() => setEditingPage(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-bold">Cancel</button>
            </div>
          </form>
        )}

        <div className="space-y-2">
          <h3 className="text-sm font-bold text-slate-800">Editable Policy &amp; Info Pages</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            {data.pages?.map((pg: any) => (
              <div key={pg.id} className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4">
                <div>
                  <p className="text-sm font-bold text-slate-900">{pg.title}</p>
                  <p className="text-xs text-slate-500">/pages/{pg.slug}</p>
                </div>
                <button type="button" onClick={() => setEditingPage(pg)} className="text-xs font-bold text-blue-800 hover:underline">Edit</button>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (section === "reports") {
    const sales = data.sales;
    const invVal = data.inventoryValuation;
    if (!sales || !invVal) {
      return <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white" />;
    }
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-slate-900">Sales, Tax &amp; Inventory Reports</h2>
            <p className="text-xs text-slate-500">Reconciled against verified PostgreSQL transaction records (JMD)</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={reportDays}
              onChange={(e) => setReportDays(Number(e.target.value))}
              aria-label="Report date range"
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold"
            >
              <option value={7}>Last 7 Days</option>
              <option value={30}>Last 30 Days</option>
              <option value={90}>Last 90 Days</option>
              <option value={365}>Last 12 Months</option>
            </select>
            <a href={`/api/admin/reports?days=${reportDays}&export=sales_csv`} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-50">
              <Download className="h-3.5 w-3.5" /> Sales CSV
            </a>
            <a href="/api/admin/reports?export=inventory_csv" className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-50">
              <Download className="h-3.5 w-3.5" /> Inventory CSV
            </a>
            <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-900">
              <Printer className="h-3.5 w-3.5" /> Print
            </button>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs text-slate-500 uppercase font-semibold">Gross Sales</p>
            <p className="mt-1 text-xl font-bold text-slate-900">{formatJMD(sales.grossSalesCents)}</p>
            <p className="mt-1 text-xs text-slate-500">Discounts: -{formatJMD(sales.discountsCents)}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs text-slate-500 uppercase font-semibold">Net Sales</p>
            <p className="mt-1 text-xl font-bold text-emerald-700">{formatJMD(sales.netSalesCents)}</p>
            <p className="mt-1 text-xs text-slate-500">Refunds: {formatJMD(sales.refundsCents)} • AOV: {formatJMD(sales.avgOrderCents)}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs text-slate-500 uppercase font-semibold">GCT &amp; Delivery</p>
            <p className="mt-1 text-xl font-bold text-blue-900">{formatJMD(sales.taxCollectedCents)}</p>
            <p className="mt-1 text-xs text-slate-500">Delivery revenue: {formatJMD(sales.deliveryRevenueCents)}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs text-slate-500 uppercase font-semibold">Inventory Valuation</p>
            <p className="mt-1 text-sm font-bold text-slate-900">Cost: {formatJMD(invVal.costValueCents)}</p>
            <p className="mt-0.5 text-xs text-slate-600">Retail: {formatJMD(invVal.retailValueCents)} ({invVal.totalUnits} units)</p>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-sm font-bold text-slate-900">Sales by Department</h3>
            <ul className="mt-3 divide-y divide-slate-100 text-xs">
              {data.salesByCategory?.map((c: any) => (
                <li key={c.category} className="flex justify-between py-2">
                  <span>{c.category} ({c.unitsSold} units • {c.orders_count} orders)</span>
                  <span className="font-bold text-slate-900">{formatJMD(c.revenueCents)}</span>
                </li>
              ))}
              {(!data.salesByCategory || data.salesByCategory.length === 0) && (
                <li className="py-4 text-slate-500">No paid sales in this period.</li>
              )}
            </ul>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-sm font-bold text-slate-900">Payments by Method</h3>
            <ul className="mt-3 divide-y divide-slate-100 text-xs">
              {data.paymentMethods?.map((pm: any, idx: number) => (
                <li key={idx} className="flex justify-between py-2 capitalize">
                  <span>{pm.method.replace(/_/g, " ")} — {pm.status.replace(/_/g, " ")} ({pm.tx_count})</span>
                  <span className="font-bold text-slate-900">{formatJMD(pm.totalCents)}</span>
                </li>
              ))}
              {(!data.paymentMethods || data.paymentMethods.length === 0) && (
                <li className="py-4 text-slate-500">No payment transactions in this period.</li>
              )}
            </ul>
          </div>
        </div>
      </div>
    );
  }

  if (section === "staff") {
    return (
      <div className="space-y-6">
        <h2 className="text-xl font-bold text-slate-900">Staff &amp; Role Permissions</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            mutate("staff", "create", staffForm, "Staff member created.");
            setStaffForm({ firstName: "", lastName: "", email: "", phone: "", password: "", roleCode: "sales_fulfilment_staff" });
          }}
          className="grid gap-3 rounded-xl border border-slate-200 bg-white p-5 sm:grid-cols-3"
        >
          <input required placeholder="First Name" value={staffForm.firstName} onChange={(e) => setStaffForm({ ...staffForm, firstName: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          <input required placeholder="Last Name" value={staffForm.lastName} onChange={(e) => setStaffForm({ ...staffForm, lastName: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          <input required type="email" placeholder="Work Email" value={staffForm.email} onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          <input placeholder="Phone" value={staffForm.phone} onChange={(e) => setStaffForm({ ...staffForm, phone: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          <input required type="password" minLength={8} placeholder="Temp Password" value={staffForm.password} onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          <select value={staffForm.roleCode} onChange={(e) => setStaffForm({ ...staffForm, roleCode: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs">
            <option value="sales_fulfilment_staff">Sales &amp; Fulfilment Staff</option>
            <option value="store_manager">Store Manager</option>
            <option value="super_admin">Super Administrator</option>
          </select>
          <button type="submit" className="rounded-lg bg-emerald-800 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-900">Add Staff Account</button>
        </form>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <ul className="divide-y divide-slate-100 text-xs">
            {data.staff?.map((s: any) => (
              <li key={s.id} className="flex justify-between py-2.5">
                <div>
                  <p className="font-bold text-slate-900">{s.first_name} {s.last_name} ({s.email})</p>
                  <p className="text-slate-500">Roles: {Array.isArray(s.roles) ? s.roles.join(", ") : s.roles} • MFA: {s.mfa_enabled ? "Enabled" : "Not Enabled"}</p>
                </div>
                <span className="rounded bg-emerald-50 px-2 py-1 font-semibold text-emerald-800">Active</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    );
  }

  if (section === "audit_logs") {
    return (
      <div className="space-y-4">
        <h2 className="text-xl font-bold text-slate-900">Administrative Activity &amp; Audit Logs</h2>
        <div className="rounded-xl border border-slate-200 bg-white p-5 overflow-x-auto">
          <table className="w-full min-w-[600px] text-left text-xs">
            <thead className="border-b border-slate-200 uppercase text-slate-500">
              <tr>
                <th className="py-2 pr-3">Time</th>
                <th className="py-2 pr-3">Actor</th>
                <th className="py-2 pr-3">Action</th>
                <th className="py-2">Entity</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.logs?.map((l: any) => (
                <tr key={l.id}>
                  <td className="py-2 pr-3 text-slate-500">{new Date(l.created_at).toLocaleString("en-JM")}</td>
                  <td className="py-2 pr-3 font-semibold">{l.actor_email}</td>
                  <td className="py-2 pr-3 font-mono">{l.action}</td>
                  <td className="py-2">{l.entity_type} {l.entity_id ? `(${l.entity_id.slice(0, 8)})` : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // Settings (Business Profile, GCT Tax, Payment Methods, Analytics IDs, Homepage Sections)
  const bp = data.settings?.business_profile;
  const tax = data.settings?.tax_config;
  const pay = data.settings?.payment_config;
  const analytics = data.settings?.analytics_config;
  const homeSections: any[] = data.settings?.homepage_sections ?? [];

  const updateLocalSetting = (key: string, nextVal: unknown) => {
    setData({ ...data, settings: { ...data.settings, [key]: nextVal } });
  };

  const moveSection = (idx: number, dir: -1 | 1) => {
    const sorted = [...homeSections].sort((a, b) => a.order - b.order);
    const target = idx + dir;
    if (target < 0 || target >= sorted.length) return;
    [sorted[idx], sorted[target]] = [sorted[target], sorted[idx]];
    const reordered = sorted.map((s, i) => ({ ...s, order: i + 1 }));
    updateLocalSetting("homepage_sections", reordered);
  };

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-bold text-slate-900">Business, Tax, Payments, Analytics &amp; Homepage Settings</h2>

      {bp && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            mutate("settings", "update", { key: "business_profile", value: bp }, "Business profile updated.");
          }}
          className="rounded-xl border border-slate-200 bg-white p-6 space-y-4"
        >
          <h3 className="text-sm font-bold text-slate-900">1. Business Profile, Company Logo &amp; Announcement Bar</h3>
          <div className="flex flex-wrap items-center gap-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
            {bp.logoUrl ? (
              <img
                src={bp.logoUrl}
                alt="Company logo preview"
                className="h-14 w-auto max-w-[180px] rounded border border-slate-200 bg-white p-1.5 object-contain"
              />
            ) : (
              <div className="flex h-14 w-28 items-center justify-center rounded border border-dashed border-slate-300 bg-white text-[11px] font-medium text-slate-400">
                No logo yet
              </div>
            )}
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-blue-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-800">
                  <ImagePlus className="h-4 w-4" />
                  <span>{uploadingLogo ? "Uploading..." : "Upload Company Logo"}</span>
                  <input
                    type="file"
                    accept=".png,.jpg,.jpeg,.webp"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      setUploadingLogo(true);
                      try {
                        const fd = new FormData();
                        fd.append("file", file);
                        const res = await fetch("/api/admin/settings/logo", { method: "POST", body: fd });
                        const d = await res.json();
                        if (!res.ok) showToast("error", d.error || "Logo upload failed.");
                        else {
                          updateLocalSetting("business_profile", { ...bp, logoUrl: d.logoUrl });
                          showToast("success", "Company logo uploaded! Refresh to see it in the header.");
                        }
                      } finally {
                        setUploadingLogo(false);
                        e.target.value = "";
                      }
                    }}
                  />
                </label>
                {bp.logoUrl && (
                  <button
                    type="button"
                    onClick={() => mutate("settings", "update", { key: "business_profile", value: { ...bp, logoUrl: "" } }, "Company logo removed.")}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-bold text-red-700 hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Remove
                  </button>
                )}
              </div>
              <p className="text-[11px] text-slate-500">Recommended: Transparent PNG or WebP (max 5 MB). Displays in the site header and footer.</p>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600">Store Display Name</label>
              <input value={bp.storeName} onChange={(e) => updateLocalSetting("business_profile", { ...bp, storeName: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600">Registered Legal Name</label>
              <input value={bp.legalName} onChange={(e) => updateLocalSetting("business_profile", { ...bp, legalName: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600">Phone</label>
              <input value={bp.phone} onChange={(e) => updateLocalSetting("business_profile", { ...bp, phone: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600">Business Email</label>
              <input value={bp.email} onChange={(e) => updateLocalSetting("business_profile", { ...bp, email: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-600">Store Address</label>
              <input value={bp.address} onChange={(e) => updateLocalSetting("business_profile", { ...bp, address: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-600">Opening Hours</label>
              <input value={bp.openingHours} onChange={(e) => updateLocalSetting("business_profile", { ...bp, openingHours: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-600">In-Store Pickup Instructions</label>
              <input value={bp.pickupInstructions} onChange={(e) => updateLocalSetting("business_profile", { ...bp, pickupInstructions: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-600">Top Announcement Bar</label>
              <input value={bp.announcementText} onChange={(e) => updateLocalSetting("business_profile", { ...bp, announcementText: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs">
            <input type="checkbox" checked={Boolean(bp.announcementEnabled)} onChange={(e) => updateLocalSetting("business_profile", { ...bp, announcementEnabled: e.target.checked })} />
            <span>Show Announcement Bar</span>
          </label>
          <button type="submit" className="rounded-lg bg-emerald-800 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-900">Save Business Profile</button>
        </form>
      )}

      {tax && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            mutate("settings", "update", { key: "tax_config", value: tax }, "GCT settings saved.");
          }}
          className="rounded-xl border border-slate-200 bg-white p-6 space-y-4"
        >
          <h3 className="text-sm font-bold text-slate-900">2. GCT / Tax Configuration (JMD)</h3>
          <div className="grid gap-3 sm:grid-cols-3 text-xs">
            <div>
              <label className="block font-semibold text-slate-600">Standard GCT Rate (%)</label>
              <input type="number" step="0.5" min="0" max="50" value={tax.gctRatePercent} onChange={(e) => updateLocalSetting("tax_config", { ...tax, gctRatePercent: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <label className="flex items-center gap-2 pt-5">
              <input type="checkbox" checked={Boolean(tax.taxInclusivePricing)} onChange={(e) => updateLocalSetting("tax_config", { ...tax, taxInclusivePricing: e.target.checked })} />
              <span>Prices are GCT-Inclusive</span>
            </label>
            <label className="flex items-center gap-2 pt-5">
              <input type="checkbox" checked={Boolean(tax.taxDeliveryFee)} onChange={(e) => updateLocalSetting("tax_config", { ...tax, taxDeliveryFee: e.target.checked })} />
              <span>Apply GCT to Delivery Fee</span>
            </label>
          </div>
          <button type="submit" className="rounded-lg bg-emerald-800 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-900">Save Tax Settings</button>
        </form>
      )}

      {pay && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            mutate("settings", "update", { key: "payment_config", value: pay }, "Payment settings saved.");
          }}
          className="rounded-xl border border-slate-200 bg-white p-6 space-y-4"
        >
          <h3 className="text-sm font-bold text-slate-900">3. Payment Methods &amp; Bank Transfer Instructions</h3>
          <div className="flex flex-wrap gap-5 text-xs">
            {(["card", "bank_transfer", "pay_on_pickup", "cash_on_delivery"] as const).map((m) => (
              <label key={m} className="flex items-center gap-2 capitalize">
                <input
                  type="checkbox"
                  checked={Boolean(pay.enabledMethods?.[m])}
                  onChange={(e) =>
                    updateLocalSetting("payment_config", {
                      ...pay,
                      enabledMethods: { ...pay.enabledMethods, [m]: e.target.checked },
                    })
                  }
                />
                <span>{m.replace(/_/g, " ")}</span>
              </label>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-2 text-xs">
            <input placeholder="Bank Name" value={pay.bankTransferInstructions?.bankName ?? ""} onChange={(e) => updateLocalSetting("payment_config", { ...pay, bankTransferInstructions: { ...pay.bankTransferInstructions, bankName: e.target.value } })} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <input placeholder="Branch" value={pay.bankTransferInstructions?.branch ?? ""} onChange={(e) => updateLocalSetting("payment_config", { ...pay, bankTransferInstructions: { ...pay.bankTransferInstructions, branch: e.target.value } })} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <input placeholder="Account Name" value={pay.bankTransferInstructions?.accountName ?? ""} onChange={(e) => updateLocalSetting("payment_config", { ...pay, bankTransferInstructions: { ...pay.bankTransferInstructions, accountName: e.target.value } })} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <input placeholder="Account Number" value={pay.bankTransferInstructions?.accountNumber ?? ""} onChange={(e) => updateLocalSetting("payment_config", { ...pay, bankTransferInstructions: { ...pay.bankTransferInstructions, accountNumber: e.target.value } })} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <button type="submit" className="rounded-lg bg-emerald-800 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-900">Save Payment Settings</button>
        </form>
      )}

      {analytics && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            mutate("settings", "update", { key: "analytics_config", value: analytics }, "Analytics settings saved.");
          }}
          className="rounded-xl border border-slate-200 bg-white p-6 space-y-4"
        >
          <h3 className="text-sm font-bold text-slate-900">4. Analytics (Google Analytics 4 &amp; Meta Pixel)</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600">GA4 Measurement ID</label>
              <input placeholder="G-XXXXXXXXXX" value={analytics.googleAnalyticsId ?? ""} onChange={(e) => updateLocalSetting("analytics_config", { ...analytics, googleAnalyticsId: e.target.value.trim() })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600">Meta Pixel ID</label>
              <input placeholder="123456789012345" value={analytics.metaPixelId ?? ""} onChange={(e) => updateLocalSetting("analytics_config", { ...analytics, metaPixelId: e.target.value.trim() })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs">
            <input type="checkbox" checked={Boolean(analytics.requireCookieConsent)} onChange={(e) => updateLocalSetting("analytics_config", { ...analytics, requireCookieConsent: e.target.checked })} />
            <span>Require visitor cookie consent before firing analytics trackers</span>
          </label>
          <button type="submit" className="rounded-lg bg-emerald-800 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-900">Save Analytics Settings</button>
        </form>
      )}

      {homeSections.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">5. Homepage Sections (Visibility &amp; Order)</h3>
            <button
              type="button"
              onClick={() => mutate("settings", "update", { key: "homepage_sections", value: homeSections }, "Homepage layout saved.")}
              className="rounded-lg bg-emerald-800 px-4 py-1.5 text-xs font-bold text-white hover:bg-emerald-900"
            >
              Save Layout
            </button>
          </div>
          <ul className="divide-y divide-slate-100 text-xs">
            {[...homeSections].sort((a, b) => a.order - b.order).map((sec, idx) => (
              <li key={sec.key} className="flex items-center justify-between py-2.5">
                <label className="flex items-center gap-2.5 font-semibold text-slate-800">
                  <input
                    type="checkbox"
                    checked={Boolean(sec.enabled)}
                    onChange={(e) => {
                      const next = homeSections.map((s) => (s.key === sec.key ? { ...s, enabled: e.target.checked } : s));
                      updateLocalSetting("homepage_sections", next);
                    }}
                  />
                  <span>{sec.label}</span>
                </label>
                <div className="flex items-center gap-1">
                  <button type="button" onClick={() => moveSection(idx, -1)} aria-label={`Move ${sec.label} up`} className="rounded border border-slate-200 p-1 hover:bg-slate-100"><ArrowUp className="h-3.5 w-3.5" /></button>
                  <button type="button" onClick={() => moveSection(idx, 1)} aria-label={`Move ${sec.label} down`} className="rounded border border-slate-200 p-1 hover:bg-slate-100"><ArrowDown className="h-3.5 w-3.5" /></button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
