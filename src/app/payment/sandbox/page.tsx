"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, CreditCard, Lock, ShieldCheck, XCircle } from "lucide-react";
import { formatJMD } from "@/lib/money";
import { useStore } from "@/components/StoreProvider";

function SandboxPaymentInner() {
  const { business } = useStore();
  const searchParams = useSearchParams();
  const router = useRouter();
  const ref = searchParams.get("ref") || "";
  const orderNumber = searchParams.get("order") || "";

  const [amountCents, setAmountCents] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!ref) return;
    fetch(`/api/payments/${encodeURIComponent(ref)}/status`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.payment) setAmountCents(d.payment.amountCents);
      })
      .catch(() => {});
  }, [ref]);

  const simulate = async (outcome: "succeeded" | "failed" | "cancelled") => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/payments/sandbox-complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paymentReference: ref, outcome }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Payment simulation failed.");
        setBusy(false);
        return;
      }
      router.push(data.redirectUrl);
    } catch {
      setError("Network error communicating with payment gateway.");
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-lg px-4 py-14 sm:px-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2 text-slate-900">
            <CreditCard className="h-5 w-5 text-amber-600" />
            <span className="font-bold">Hosted Payment Gateway (Sandbox)</span>
          </div>
          <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">
            <Lock className="h-3.5 w-3.5" /> Tokenized
          </span>
        </div>

        <div className="mt-5 rounded-lg bg-slate-50 p-4 text-sm">
          <div className="flex justify-between">
            <span className="text-slate-600">Order Number</span>
            <span className="font-bold text-slate-900">{orderNumber}</span>
          </div>
          <div className="mt-1.5 flex justify-between">
            <span className="text-slate-600">Payment Reference</span>
            <span className="font-mono text-xs text-slate-700">{ref}</span>
          </div>
          {amountCents != null && (
            <div className="mt-3 flex justify-between border-t border-slate-200 pt-2.5 text-base font-bold text-slate-950">
              <span>Amount Due (JMD)</span>
              <span>{formatJMD(amountCents)}</span>
            </div>
          )}
        </div>

        <p className="mt-4 text-xs leading-relaxed text-slate-600">
          In sandbox mode, clicking an action below dispatches a real HMAC-SHA256 signed webhook to{" "}
          <code className="rounded bg-slate-100 px-1 py-0.5">/api/payments/webhook</code> to verify the payment server-side, deduct reserved inventory once, and issue a receipt.
        </p>

        {error && (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-900">
            {error}
          </div>
        )}

        <div className="mt-6 space-y-2.5">
          <button
            type="button"
            disabled={busy || !ref}
            onClick={() => simulate("succeeded")}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-3 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>{busy ? "Verifying with Gateway..." : "Authorize & Pay (Success)"}</span>
          </button>

          <button
            type="button"
            disabled={busy || !ref}
            onClick={() => simulate("failed")}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-red-300 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-800 hover:bg-red-100 disabled:opacity-50"
          >
            <XCircle className="h-4 w-4" />
            <span>Simulate Declined Card</span>
          </button>

          <button
            type="button"
            disabled={busy || !ref}
            onClick={() => simulate("cancelled")}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <span>Cancel Payment &amp; Release Stock</span>
          </button>
        </div>

        <div className="mt-6 flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
          <ShieldCheck className="h-4 w-4 text-slate-400" />
          <span>No raw card numbers or CVVs are stored on {business.storeName} servers.</span>
        </div>
      </div>
    </div>
  );
}

export default function SandboxPaymentPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-lg px-4 py-14 text-sm text-slate-500">Loading payment gateway...</div>}>
      <SandboxPaymentInner />
    </Suspense>
  );
}
