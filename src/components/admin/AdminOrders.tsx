"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, FileText } from "lucide-react";
import { formatJMD, toCents } from "@/lib/money";
import { useStore } from "@/components/StoreProvider";

const ORDER_STATUSES = [
  "pending_payment",
  "confirmed",
  "processing",
  "ready_for_pickup",
  "dispatched",
  "delivered",
  "collected",
  "cancelled",
];

export function AdminOrders({ canRefund }: { canRefund: boolean }) {
  const { showToast } = useStore();
  const [orders, setOrders] = useState<any[]>([]);
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selectedOrder, setSelectedOrder] = useState<any>(null);
  const [nextStatus, setNextStatus] = useState("");
  const [statusNote, setStatusNote] = useState("");
  const [refundAmount, setRefundAmount] = useState("");
  const [refundReason, setRefundReason] = useState("");
  const [restockItems, setRestockItems] = useState(false);

  const loadOrders = useCallback(async () => {
    const res = await fetch(
      `/api/admin/orders?q=${encodeURIComponent(q)}&orderStatus=${statusFilter}`,
      { cache: "no-store" }
    );
    if (res.ok) setOrders((await res.json()).orders ?? []);
  }, [q, statusFilter]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const openOrder = async (id: string) => {
    const res = await fetch(`/api/admin/orders/${id}`, { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      setSelectedOrder(d.order);
      setNextStatus(d.order.order_status);
      setRefundAmount((d.order.totalCents / 100).toFixed(2));
    }
  };

  const handleUpdateStatus = async () => {
    if (!selectedOrder) return;
    const res = await fetch(`/api/admin/orders/${selectedOrder.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "update_status", orderStatus: nextStatus, note: statusNote }),
    });
    const d = await res.json();
    if (!res.ok) showToast("error", d.error || "Update failed.");
    else {
      showToast("success", d.message);
      setStatusNote("");
      openOrder(selectedOrder.id);
      loadOrders();
    }
  };

  const handleVerifyPayment = async () => {
    if (!selectedOrder || !window.confirm("Confirm that payment has been received for this order?")) return;
    const res = await fetch(`/api/admin/orders/${selectedOrder.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "verify_payment" }),
    });
    const d = await res.json();
    if (!res.ok) showToast("error", d.error || "Verification failed.");
    else {
      showToast("success", d.message);
      openOrder(selectedOrder.id);
      loadOrders();
    }
  };

  const handleRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder || !window.confirm("Process this refund now?")) return;
    const res = await fetch(`/api/admin/orders/${selectedOrder.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "refund",
        refundAmountCents: toCents(refundAmount),
        refundReason,
        restockItems,
      }),
    });
    const d = await res.json();
    if (!res.ok) showToast("error", d.error || "Refund failed.");
    else {
      showToast("success", d.message);
      setRefundReason("");
      openOrder(selectedOrder.id);
      loadOrders();
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold text-slate-900">Order &amp; Fulfilment Management</h2>
        <div className="flex flex-wrap gap-2">
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search order # or customer..."
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
          />
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs">
            <option value="all">All Statuses</option>
            {ORDER_STATUSES.map((s) => <option key={s} value={s}>{s.replace(/_/g, " ")}</option>)}
          </select>
        </div>
      </div>

      {selectedOrder && (
        <div className="rounded-xl border border-slate-300 bg-white p-6 space-y-5 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <h3 className="text-lg font-bold text-slate-900">Order {selectedOrder.order_number}</h3>
              <p className="text-xs text-slate-600">
                {selectedOrder.customer_first_name} {selectedOrder.customer_last_name} ({selectedOrder.customer_email} • {selectedOrder.customer_phone})
              </p>
              <p className="text-xs text-slate-500 capitalize">
                Fulfilment: {selectedOrder.fulfilment_method} • Payment: {selectedOrder.payment_method.replace(/_/g, " ")} ({selectedOrder.payment_status.replace(/_/g, " ")})
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <a href={`/api/orders/${selectedOrder.id}/invoice`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded border border-slate-300 px-3 py-1.5 text-xs font-bold">
                <FileText className="h-3.5 w-3.5" /> Invoice PDF
              </a>
              {selectedOrder.receipt && (
                <a href={`/api/orders/${selectedOrder.id}/receipt`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white">
                  <FileText className="h-3.5 w-3.5" /> Receipt PDF
                </a>
              )}
              <button type="button" onClick={() => setSelectedOrder(null)} className="rounded border border-slate-300 px-3 py-1.5 text-xs font-bold">
                Close
              </button>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div>
              <h4 className="text-xs font-bold uppercase text-slate-500">Items ({formatJMD(selectedOrder.totalCents)})</h4>
              <ul className="mt-2 divide-y divide-slate-100 text-xs">
                {selectedOrder.items?.map((i: any) => (
                  <li key={i.id} className="flex justify-between py-2">
                    <span>{i.name_snapshot} {i.variant_title_snapshot ? `(${i.variant_title_snapshot})` : ""} × {Number(i.quantity)} {i.selling_unit_snapshot}</span>
                    <span className="font-bold">{formatJMD(i.line_total_cents)}</span>
                  </li>
                ))}
              </ul>
              {selectedOrder.address && (
                <div className="mt-3 rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
                  <p className="font-bold text-slate-900">Delivery Address</p>
                  <p>{selectedOrder.address.recipient_name} ({selectedOrder.address.recipient_phone})</p>
                  <p>{selectedOrder.address.street_address}, {selectedOrder.address.community ? `${selectedOrder.address.community}, ` : ""}{selectedOrder.address.town}, {selectedOrder.address.parish}</p>
                </div>
              )}
            </div>

            <div className="space-y-4">
              {/* Status Update */}
              <div className="rounded-lg border border-slate-200 p-4 space-y-2.5">
                <h4 className="text-xs font-bold uppercase text-slate-500">Update Order Status</h4>
                <div className="flex gap-2">
                  <select value={nextStatus} onChange={(e) => setNextStatus(e.target.value)} className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs">
                    {ORDER_STATUSES.map((s) => <option key={s} value={s}>{s.replace(/_/g, " ")}</option>)}
                  </select>
                  <button type="button" onClick={handleUpdateStatus} className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-bold text-white">
                    Update
                  </button>
                </div>
                <input placeholder="Optional note (e.g. Dispatched via Truck #2)" value={statusNote} onChange={(e) => setStatusNote(e.target.value)} className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs" />
              </div>

              {/* Payment Verification */}
              {selectedOrder.payment_status !== "paid" && selectedOrder.payment_status !== "refunded" && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 space-y-2">
                  <p className="text-xs font-bold text-amber-950">Payment Verification</p>
                  {selectedOrder.proofs?.length > 0 && (
                    <div className="text-xs">
                      {selectedOrder.proofs.map((pr: any) => (
                        <a key={pr.id} href={`/api/admin/proofs/${pr.id}`} target="_blank" rel="noopener noreferrer" className="block font-semibold text-amber-800 underline">
                          View Uploaded Proof: {pr.original_filename}
                        </a>
                      ))}
                    </div>
                  )}
                  <button type="button" onClick={handleVerifyPayment} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-bold text-white">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Confirm Payment Received &amp; Issue Receipt
                  </button>
                </div>
              )}

              {/* Refund (Manager / Super Admin) */}
              {canRefund && (selectedOrder.payment_status === "paid" || selectedOrder.payment_status === "partially_refunded") && (
                <form onSubmit={handleRefund} className="rounded-lg border border-red-200 bg-red-50/60 p-4 space-y-2">
                  <p className="text-xs font-bold text-red-900">Process Refund</p>
                  <div className="grid grid-cols-2 gap-2">
                    <input type="number" step="0.01" required value={refundAmount} onChange={(e) => setRefundAmount(e.target.value)} placeholder="Amount (JMD)" className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs" />
                    <input required value={refundReason} onChange={(e) => setRefundReason(e.target.value)} placeholder="Refund reason" className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs" />
                  </div>
                  <label className="flex items-center gap-2 text-xs text-slate-800">
                    <input type="checkbox" checked={restockItems} onChange={(e) => setRestockItems(e.target.checked)} />
                    <span>Return undamaged items back to available stock</span>
                  </label>
                  <button type="submit" className="rounded-lg bg-red-700 px-3.5 py-1.5 text-xs font-bold text-white">
                    Issue Refund
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white p-5 overflow-x-auto">
        <table className="w-full min-w-[680px] text-left text-xs">
          <thead className="border-b border-slate-200 uppercase text-slate-500">
            <tr>
              <th className="py-2 pr-3">Order #</th>
              <th className="py-2 pr-3">Customer</th>
              <th className="py-2 pr-3">Fulfilment</th>
              <th className="py-2 pr-3">Order Status</th>
              <th className="py-2 pr-3">Payment</th>
              <th className="py-2 pr-3">Total</th>
              <th className="py-2">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {orders.map((o) => (
              <tr key={o.id}>
                <td className="py-2.5 pr-3 font-bold text-slate-900">{o.order_number}</td>
                <td className="py-2.5 pr-3">{o.customer_first_name} {o.customer_last_name}</td>
                <td className="py-2.5 pr-3 capitalize">{o.fulfilment_method} {o.parish ? `(${o.parish})` : ""}</td>
                <td className="py-2.5 pr-3 capitalize font-semibold">{o.order_status.replace(/_/g, " ")}</td>
                <td className="py-2.5 pr-3 capitalize font-semibold">{o.payment_status.replace(/_/g, " ")}</td>
                <td className="py-2.5 pr-3 font-bold">{formatJMD(o.totalCents)}</td>
                <td className="py-2.5">
                  <button type="button" onClick={() => openOrder(o.id)} className="font-bold text-amber-700 hover:underline">
                    Manage
                  </button>
                </td>
              </tr>
            ))}
            {orders.length === 0 && (
              <tr><td colSpan={7} className="py-8 text-center text-slate-500">No orders match the current filter.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
