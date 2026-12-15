"use client";

import React, { useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { useStore } from "@/components/StoreProvider";

export function MfaPanel() {
  const { showToast, refreshSession } = useStore();
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [isStaff, setIsStaff] = useState(false);
  const [setup, setSetup] = useState<{ secret: string; uri: string } | null>(null);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");

  const load = async () => {
    const res = await fetch("/api/auth/mfa", { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      setEnabled(d.mfaEnabled);
      setIsStaff(d.isStaff);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const call = async (body: Record<string, unknown>) => {
    const res = await fetch("/api/auth/mfa", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const d = await res.json();
    if (!res.ok) {
      showToast("error", d.error || "Request failed.");
      return null;
    }
    return d;
  };

  if (enabled === null) return null;

  return (
    <section aria-labelledby="mfa-heading" className="max-w-lg rounded-xl border border-slate-200 bg-white p-6 space-y-4">
      <h2 id="mfa-heading" className="flex items-center gap-2 text-lg font-bold text-slate-900">
        <ShieldCheck className="h-5 w-5 text-emerald-600" /> Two-Factor Authentication
      </h2>
      {isStaff && !enabled && (
        <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
          Staff accounts should enable two-factor authentication to protect orders, payments, and customer data.
        </p>
      )}

      {enabled ? (
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            const d = await call({ action: "disable", code, password });
            if (d) {
              showToast("success", d.message);
              setCode("");
              setPassword("");
              load();
              refreshSession();
            }
          }}
        >
          <p className="text-sm text-emerald-700 font-semibold">Enabled — an authenticator code is required at sign-in.</p>
          <label className="block text-xs font-semibold text-slate-700" htmlFor="mfa-dis-pass">Password</label>
          <input id="mfa-dis-pass" type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <label className="block text-xs font-semibold text-slate-700" htmlFor="mfa-dis-code">Authenticator code</label>
          <input id="mfa-dis-code" inputMode="numeric" autoComplete="one-time-code" required value={code} onChange={(e) => setCode(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <button type="submit" className="rounded-lg border border-red-300 bg-red-50 px-4 py-2 text-xs font-bold text-red-800">Disable two-factor</button>
        </form>
      ) : setup ? (
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            const d = await call({ action: "enable", code });
            if (d) {
              showToast("success", d.message);
              setSetup(null);
              setCode("");
              load();
              refreshSession();
            }
          }}
        >
          <p className="text-sm text-slate-700">
            Add this key to an authenticator app (Google Authenticator, Authy, 1Password), then enter the 6-digit code.
          </p>
          <p className="break-all rounded-lg bg-slate-100 p-3 font-mono text-sm font-bold tracking-wider text-slate-900" aria-label="Setup key">
            {setup.secret}
          </p>
          <a href={setup.uri} className="text-xs font-semibold text-amber-700 underline">Open in authenticator app</a>
          <label className="block text-xs font-semibold text-slate-700" htmlFor="mfa-en-code">6-digit code</label>
          <input id="mfa-en-code" inputMode="numeric" autoComplete="one-time-code" required maxLength={8} value={code} onChange={(e) => setCode(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <button type="submit" className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-amber-600">Verify &amp; enable</button>
        </form>
      ) : (
        <button
          type="button"
          onClick={async () => {
            const d = await call({ action: "setup" });
            if (d) setSetup(d);
          }}
          className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-amber-600"
        >
          Set up two-factor authentication
        </button>
      )}
    </section>
  );
}
