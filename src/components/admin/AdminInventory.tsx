"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Download } from "lucide-react";
import { useStore } from "@/components/StoreProvider";

export function AdminInventory() {
  const { showToast } = useStore();
  const [filter, setFilter] = useState("all");
  const [items, setItems] = useState<any[]>([]);
  const [movements, setMovements] = useState<any[]>([]);
  const [selected, setSelected] = useState<any>(null);
  const [mode, setMode] = useState<"add" | "remove" | "set">("add");
  const [qty, setQty] = useState("10");
  const [reason, setReason] = useState("");

  const load = useCallback(async () => {
    const res = await fetch(`/api/admin/inventory?filter=${filter}`, { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      setItems(d.inventory ?? []);
      setMovements(d.movements ?? []);
    }
  }, [filter]);

  useEffect(() => {
    load();
  }, [load]);

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    const res = await fetch("/api/admin/inventory", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        inventoryId: selected.inventory_id,
        mode,
        quantity: Number(qty),
        reason,
      }),
    });
    const d = await res.json();
    if (!res.ok) showToast("error", d.error || "Failed to adjust inventory.");
    else {
      showToast("success", `Stock updated (${d.before} → ${d.after}).`);
      setSelected(null);
      setReason("");
      load();
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold text-slate-900">Inventory Management</h2>
        <div className="flex items-center gap-2">
          <select value={filter} onChange={(e) => setFilter(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold">
            <option value="all">All Stock</option>
            <option value="low">Low Stock Only</option>
            <option value="out">Out of Stock Only</option>
          </select>
          <a href="/api/admin/reports?export=inventory_csv" className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold">
            <Download className="h-3.5 w-3.5" /> Export CSV
          </a>
        </div>
      </div>

      {selected && (
        <form onSubmit={handleAdjust} className="rounded-xl border border-amber-200 bg-amber-50 p-5 space-y-3">
          <h3 className="text-sm font-bold text-slate-900">
            Adjust Stock: {selected.product_name} {selected.variant_title ? `(${selected.variant_title})` : ""} — Current On-Hand: {selected.onHand}
          </h3>
          <div className="grid gap-3 sm:grid-cols-4">
            <select value={mode} onChange={(e) => setMode(e.target.value as any)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
              <option value="add">Add Stock (+)</option>
              <option value="remove">Remove Stock (−)</option>
              <option value="set">Correct Exact Qty (=)</option>
            </select>
            <input type="number" step="0.5" min="0" required value={qty} onChange={(e) => setQty(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" />
            <input required placeholder="Reason (e.g. Supplier delivery, Walk-in sale)" value={reason} onChange={(e) => setReason(e.target.value)} className="sm:col-span-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" />
          </div>
          <div className="flex gap-2">
            <button type="submit" className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-bold text-white">Save Adjustment</button>
            <button type="button" onClick={() => setSelected(null)} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-bold">Cancel</button>
          </div>
        </form>
      )}

      <div className="rounded-xl border border-slate-200 bg-white p-5 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 uppercase text-slate-500">
            <tr>
              <th className="py-2 pr-3">SKU / Product</th>
              <th className="py-2 pr-3">On Hand</th>
              <th className="py-2 pr-3">Reserved</th>
              <th className="py-2 pr-3">Available</th>
              <th className="py-2 pr-3">Status</th>
              <th className="py-2">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {items.map((item) => (
              <tr key={item.inventory_id}>
                <td className="py-2.5 pr-3">
                  <p className="font-bold text-slate-900">{item.product_name} {item.variant_title ? `— ${item.variant_title}` : ""}</p>
                  <p className="text-slate-500">{item.sku}</p>
                </td>
                <td className="py-2.5 pr-3 font-semibold">{item.onHand}</td>
                <td className="py-2.5 pr-3 text-slate-600">{item.reserved}</td>
                <td className="py-2.5 pr-3 font-bold">{item.available}</td>
                <td className="py-2.5 pr-3">
                  <span className={`rounded-full px-2 py-0.5 font-semibold ${
                    item.status === "out_of_stock" ? "bg-red-100 text-red-800" :
                    item.status === "low_stock" ? "bg-amber-100 text-amber-800" :
                    "bg-emerald-100 text-emerald-800"
                  }`}>
                    {item.status.replace(/_/g, " ")}
                  </span>
                </td>
                <td className="py-2.5">
                  <button type="button" onClick={() => setSelected(item)} className="font-bold text-amber-700 hover:underline">
                    Adjust
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <h3 className="text-sm font-bold text-slate-900">Recent Inventory History</h3>
        <ul className="mt-3 divide-y divide-slate-100 text-xs">
          {movements.slice(0, 12).map((m) => (
            <li key={m.id} className="flex flex-wrap justify-between gap-2 py-2">
              <span>
                <strong>{m.product_name}</strong> ({m.movement_type}): {Number(m.quantity_before)} → {Number(m.quantity_after)} — {m.reason}
              </span>
              <span className="text-slate-500">{m.actor_email || "system"}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
