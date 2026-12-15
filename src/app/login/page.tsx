"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useStore } from "@/components/StoreProvider";

function LoginFormInner() {
  const { refreshSession, refreshCartCount, showToast } = useStore();
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextUrl = searchParams.get("next") || "/account";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [totp, setTotp] = useState("");
  const [mfaRequired, setMfaRequired] = useState(false);
  const [verifyMsg, setVerifyMsg] = useState<string | null>(null);
  const verifyToken = searchParams.get("verify");

  React.useEffect(() => {
    if (!verifyToken) return;
    fetch("/api/auth/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: verifyToken }),
    })
      .then((r) => r.json())
      .then((d) => setVerifyMsg(d.message || d.error))
      .catch(() => setVerifyMsg("Unable to verify email right now."));
  }, [verifyToken]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, totp: totp || undefined }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.mfaRequired) setMfaRequired(true);
        setError(data.error || "Sign in failed.");
        setLoading(false);
        return;
      }
      await refreshSession();
      await refreshCartCount();
      showToast("success", `Welcome back, ${data.user.firstName}!`);
      const isStaff = data.user.roles?.some((r: string) => r !== "customer");
      router.push(isStaff && nextUrl === "/account" ? "/admin" : nextUrl);
    } catch {
      setError("Network error while signing in.");
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-14 sm:px-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <h1 className="text-2xl font-bold text-slate-900">Sign In</h1>
        <p className="mt-1 text-sm text-slate-600">
          Access your orders, saved addresses, invoices, or staff dashboard.
        </p>

        {verifyMsg && (
          <div role="status" className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
            {verifyMsg}
          </div>
        )}
        {error && (
          <div role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="login-email" className="block text-xs font-semibold text-slate-700">Email Address</label>
            <input
              id="login-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
            />
          </div>
          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="login-pass" className="block text-xs font-semibold text-slate-700">Password</label>
              <Link href="/forgot-password" className="text-xs font-semibold text-amber-700 hover:underline">
                Forgot password?
              </Link>
            </div>
            <input
              id="login-pass"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
            />
          </div>
          {mfaRequired && (
            <div>
              <label htmlFor="login-totp" className="block text-xs font-semibold text-slate-700">Authenticator Code</label>
              <input
                id="login-totp"
                inputMode="numeric"
                autoComplete="one-time-code"
                autoFocus
                required
                maxLength={8}
                value={totp}
                onChange={(e) => setTotp(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
              />
            </div>
          )}
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-slate-900 py-3 text-sm font-bold text-white hover:bg-amber-600 disabled:opacity-50"
          >
            {loading ? "Signing In..." : "Sign In"}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-600">
          New customer?{" "}
          <Link href="/register" className="font-semibold text-amber-700 hover:underline">
            Create an account
          </Link>
        </p>

        {process.env.NEXT_PUBLIC_SHOW_DEMO_LOGINS === "true" && (
        <div className="mt-6 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600 space-y-1">
          <p className="font-bold text-slate-800">Local Demo Accounts</p>
          <p><strong>Customer:</strong> marcus.brown@example.com / Customer1234!</p>
          <p><strong>Super Admin:</strong> admin@islandbuildersja.com / Admin1234!</p>
          <p><strong>Manager:</strong> manager@islandbuildersja.com / Manager1234!</p>
          <p><strong>Staff:</strong> staff@islandbuildersja.com / Staff1234!</p>
        </div>
        )}
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-md px-4 py-14 text-sm text-slate-500">Loading...</div>}>
      <LoginFormInner />
    </Suspense>
  );
}
