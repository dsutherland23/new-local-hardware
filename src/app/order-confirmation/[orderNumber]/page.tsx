"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clock,
  FileText,
  Upload,
  XCircle,
} from "lucide-react";
import { formatJMD } from "@/lib/money";
import { trackPurchaseOnce } from "@/components/ConsentAnalytics";
import { useStore } from "@/components/StoreProvider";

interface OrderDetail {
  id: string;
  orderNumber: string;
  guestAccessToken: string;
  customerFirstName: string;
  customerLastName: string;
  customerEmail: string;
  fulfilmentMethod: "delivery" | "pickup";
  orderStatus: string;
  paymentStatus: string;
  paymentMethod: string;
  subtotalCents: number;
  discountCents: number;
  taxCents: number;
  deliveryFeeCents: number;
  totalCents: number;
  estimatedDeliveryText: string;
  items: {
    id: string;
    name_snapshot: string;
    variant_title_snapshot: string;
    selling_unit_snapshot: string;
    quantity: string;
    line_total_cents: string;
  }[];
  address: {
    street_address: string;
    community: string;
    town: string;
    parish: string;
  } | null;
  receipt: { receipt_number: string } | null;
  paymentProofs: { id: string; original_filename: string; verification_status: string }[];
}

export default function OrderConfirmationPage() {
  const { bank } = useStore();
  const params = useParams<{ orderNumber: string }>();
  const searchParams = useSearchParams();
  const token = searchParams.get("token") || "";

  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [proofFile, setProofFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadMsg, setUploadMsg] = useState<string | null>(null);

  const loadOrder = useCallback(async () => {
    try {
      const res = await fetch(
        `/api/orders/track?orderNumber=${encodeURIComponent(params.orderNumber)}&token=${encodeURIComponent(token)}`,
        { cache: "no-store" }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to load order.");
      } else {
        setOrder(data.order);
      }
    } catch {
      setError("Network error loading order.");
    } finally {
      setLoading(false);
    }
  }, [params.orderNumber, token]);

  useEffect(() => {
    loadOrder();
  }, [loadOrder]);

  // Purchase analytics: only for verified-paid orders, once per order
  useEffect(() => {
    if (order && order.paymentStatus === "paid") {
      trackPurchaseOnce(order.orderNumber, order.totalCents / 100);
    }
  }, [order]);

  const handleUploadProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!proofFile || !order) return;
    setUploading(true);
    setUploadMsg(null);
    try {
      const fd = new FormData();
      fd.append("orderNumber", order.orderNumber);
      fd.append("token", token);
      fd.append("file", proofFile);
      const res = await fetch("/api/payments/proof", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        setUploadMsg(`Error: ${data.error}`);
      } else {
        setUploadMsg(data.message);
        setProofFile(null);
        loadOrder();
      }
    } finally {
      setUploading(false);
    }
  };

  if (loading) {
    return <div className="mx-auto max-w-3xl px-4 py-14 text-sm text-slate-500">Loading order details...</div>;
  }

  if (error || !order) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <AlertTriangle className="mx-auto h-10 w-10 text-amber-600" />
        <h1 className="mt-3 text-xl font-bold text-slate-900">Order Lookup</h1>
        <p className="mt-2 text-sm text-slate-600">{error || "Order not found."}</p>
        <Link href="/track-order" className="mt-5 inline-block rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white">
          Track Your Order
        </Link>
      </div>
    );
  }

  const isPaid = order.paymentStatus === "paid";
  const isFailed = order.paymentStatus === "failed" || order.paymentStatus === "cancelled";

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
        {/* Distinct Status Header per PRD Section 13 Step 5 */}
        <div className="flex items-start gap-4 border-b border-slate-200 pb-6">
          {isPaid ? (
            <CheckCircle2 className="h-10 w-10 shrink-0 text-emerald-600" />
          ) : isFailed ? (
            <XCircle className="h-10 w-10 shrink-0 text-red-600" />
          ) : (
            <Clock className="h-10 w-10 shrink-0 text-amber-600" />
          )}
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Order #{order.orderNumber}
            </p>
            <h1 className="mt-1 text-2xl font-bold text-slate-900">
              {isPaid
                ? "Payment Confirmed — Thank You!"
                : isFailed
                  ? "Payment Not Completed"
                  : order.paymentMethod === "bank_transfer"
                    ? "Order Received — Awaiting Bank Transfer Verification"
                    : "Order Confirmed"}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Payment Status:{" "}
              <strong className="uppercase text-slate-900">{order.paymentStatus.replace(/_/g, " ")}</strong> • Order Status:{" "}
              <strong className="uppercase text-slate-900">{order.orderStatus.replace(/_/g, " ")}</strong>
            </p>
          </div>
        </div>

        {/* Bank Transfer Instructions & Private Proof Upload */}
        {order.paymentMethod === "bank_transfer" && !isPaid && !isFailed && (
          <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-5">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Building2 className="h-4 w-4 text-amber-700" />
              <span>Bank Transfer Instructions ({bank.bankName})</span>
            </div>
            <dl className="mt-3 grid gap-1.5 text-xs text-slate-800 sm:grid-cols-2">
              <div><strong>Bank:</strong> {bank.bankName}</div>
              <div><strong>Branch:</strong> {bank.branch}</div>
              <div><strong>Account Name:</strong> {bank.accountName}</div>
              <div><strong>Account #:</strong> {bank.accountNumber} ({bank.accountType})</div>
              <div className="sm:col-span-2"><strong>Reference:</strong> {order.orderNumber}</div>
            </dl>

            <form onSubmit={handleUploadProof} className="mt-4 border-t border-amber-200 pt-4">
              <label className="block text-xs font-bold text-slate-900">
                Upload Proof of Transfer (JPG, PNG, WebP, or PDF — max 5 MB)
              </label>
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <input
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,.pdf"
                  onChange={(e) => setProofFile(e.target.files?.[0] ?? null)}
                  className="text-xs text-slate-700"
                />
                <button
                  type="submit"
                  disabled={!proofFile || uploading}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>{uploading ? "Uploading..." : "Upload Proof"}</span>
                </button>
              </div>
              {uploadMsg && <p className="mt-2 text-xs font-semibold text-slate-900">{uploadMsg}</p>}
              {order.paymentProofs.length > 0 && (
                <p className="mt-2 text-xs text-emerald-800">
                  Uploaded proofs: {order.paymentProofs.map((p) => `${p.original_filename} (${p.verification_status})`).join(", ")}
                </p>
              )}
            </form>
          </div>
        )}

        {/* Order Summary */}
        <div className="mt-6">
          <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">Order Items</h2>
          <ul className="mt-2 divide-y divide-slate-100 text-sm">
            {order.items.map((i) => (
              <li key={i.id} className="flex justify-between py-2.5">
                <div>
                  <p className="font-semibold text-slate-900">{i.name_snapshot}</p>
                  <p className="text-xs text-slate-500">
                    {i.variant_title_snapshot ? `${i.variant_title_snapshot} • ` : ""}
                    {Number(i.quantity)} {i.selling_unit_snapshot}
                  </p>
                </div>
                <span className="font-semibold">{formatJMD(i.line_total_cents)}</span>
              </li>
            ))}
          </ul>

          <dl className="mt-4 space-y-1.5 border-t border-slate-200 pt-4 text-sm">
            <div className="flex justify-between"><dt className="text-slate-600">Subtotal</dt><dd>{formatJMD(order.subtotalCents)}</dd></div>
            {order.discountCents > 0 && (
              <div className="flex justify-between text-emerald-700"><dt>Discount</dt><dd>-{formatJMD(order.discountCents)}</dd></div>
            )}
            <div className="flex justify-between"><dt className="text-slate-600">GCT</dt><dd>{formatJMD(order.taxCents)}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-600">Delivery</dt><dd>{formatJMD(order.deliveryFeeCents)}</dd></div>
            <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-950">
              <dt>Total (JMD)</dt>
              <dd>{formatJMD(order.totalCents)}</dd>
            </div>
          </dl>
        </div>

        {/* Documents & Next Steps */}
        <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-slate-200 pt-6">
          <a
            href={`/api/orders/${order.id}/invoice?token=${encodeURIComponent(token || order.guestAccessToken)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50"
          >
            <FileText className="h-4 w-4 text-amber-600" />
            <span>Download Invoice (PDF)</span>
          </a>

          {order.receipt && (
            <a
              href={`/api/orders/${order.id}/receipt?token=${encodeURIComponent(token || order.guestAccessToken)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800"
            >
              <FileText className="h-4 w-4" />
              <span>Download Receipt ({order.receipt.receipt_number})</span>
            </a>
          )}

          <Link
            href="/shop"
            className="ml-auto rounded-lg bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
          >
            Continue Shopping
          </Link>
        </div>
      </div>
    </div>
  );
}
