"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  FileText,
  Heart,
  KeyRound,
  LogOut,
  MapPin,
  Package,
  Settings,
  Trash2,
} from "lucide-react";
import { useStore } from "@/components/StoreProvider";
import { formatJMD } from "@/lib/money";
import { MfaPanel } from "@/components/MfaPanel";

const JAMAICAN_PARISHES = [
  "Kingston", "St. Andrew", "St. Catherine", "Clarendon", "Manchester",
  "St. Elizabeth", "Westmoreland", "Hanover", "St. James", "Trelawny",
  "St. Ann", "St. Mary", "Portland", "St. Thomas",
];

function AccountDashboardInner() {
  const { user, loadingAuth, refreshSession, showToast } = useStore();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [tab, setTab] = useState(searchParams.get("tab") || "orders");

  const [orders, setOrders] = useState<any[]>([]);
  const [wishlist, setWishlist] = useState<any[]>([]);
  const [addresses, setAddresses] = useState<any[]>([]);
  const [profileForm, setProfileForm] = useState({ firstName: "", lastName: "", phone: "" });
  const [passForm, setPassForm] = useState({ currentPassword: "", newPassword: "" });
  const [addrForm, setAddrForm] = useState({
    label: "Home",
    recipientName: "",
    recipientPhone: "",
    streetAddress: "",
    community: "",
    town: "",
    parish: "Kingston",
    landmark: "",
  });

  const loadData = useCallback(async () => {
    const [oRes, wRes, aRes] = await Promise.all([
      fetch("/api/account/orders"),
      fetch("/api/account/wishlist"),
      fetch("/api/account/addresses"),
    ]);
    if (oRes.ok) setOrders((await oRes.json()).orders ?? []);
    if (wRes.ok) setWishlist((await wRes.json()).items ?? []);
    if (aRes.ok) setAddresses((await aRes.json()).addresses ?? []);
  }, []);

  useEffect(() => {
    if (!loadingAuth && !user) {
      router.push("/login?next=/account");
      return;
    }
    if (user) {
      setProfileForm({ firstName: user.firstName, lastName: user.lastName, phone: user.phone });
      loadData();
    }
  }, [loadingAuth, user, router, loadData]);

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    await refreshSession();
    router.push("/");
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/account/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(profileForm),
    });
    const d = await res.json();
    if (!res.ok) showToast("error", d.error || "Failed to save profile.");
    else {
      showToast("success", d.message);
      refreshSession();
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/account/password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(passForm),
    });
    const d = await res.json();
    if (!res.ok) showToast("error", d.error || "Failed to change password.");
    else {
      showToast("success", d.message);
      setPassForm({ currentPassword: "", newPassword: "" });
    }
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/account/addresses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(addrForm),
    });
    const d = await res.json();
    if (!res.ok) showToast("error", d.error || "Failed to save address.");
    else {
      showToast("success", "Delivery address saved.");
      setAddrForm({ label: "Home", recipientName: "", recipientPhone: "", streetAddress: "", community: "", town: "", parish: "Kingston", landmark: "" });
      loadData();
    }
  };

  const handleDeleteAddress = async (id: string) => {
    await fetch(`/api/account/addresses?id=${id}`, { method: "DELETE" });
    loadData();
  };

  const handleRemoveWishlist = async (productId: string) => {
    await fetch(`/api/account/wishlist?productId=${productId}`, { method: "DELETE" });
    loadData();
  };

  if (loadingAuth || !user) {
    return <div className="mx-auto max-w-6xl px-4 py-14 text-sm text-slate-500">Loading account...</div>;
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Welcome, {user.firstName} {user.lastName}
          </h1>
          <p className="text-sm text-slate-500">{user.email}</p>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100"
        >
          <LogOut className="h-4 w-4" /> Sign Out
        </button>
      </div>

      <div className="mt-6 grid gap-8 lg:grid-cols-12">
        {/* Sidebar */}
        <nav className="space-y-1 lg:col-span-3">
          {[
            { id: "orders", label: "My Orders & Invoices", icon: Package },
            { id: "wishlist", label: "Wishlist", icon: Heart },
            { id: "addresses", label: "Saved Addresses", icon: MapPin },
            { id: "settings", label: "Account Settings", icon: Settings },
            { id: "password", label: "Password Security", icon: KeyRound },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex w-full items-center gap-2.5 rounded-lg px-4 py-2.5 text-sm font-semibold transition ${
                  tab === item.id
                    ? "bg-slate-900 text-white"
                    : "text-slate-700 hover:bg-slate-100"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Main Content */}
        <div className="lg:col-span-9">
          {tab === "orders" && (
            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <h2 className="text-lg font-bold text-slate-900">Order History &amp; Documents</h2>
              {orders.length === 0 ? (
                <p className="mt-4 text-sm text-slate-500">
                  You haven&apos;t placed any orders yet.{" "}
                  <Link href="/shop" className="font-semibold text-amber-700 underline">Browse products</Link>.
                </p>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="py-2.5 pr-4">Order #</th>
                        <th className="py-2.5 pr-4">Date</th>
                        <th className="py-2.5 pr-4">Status</th>
                        <th className="py-2.5 pr-4">Payment</th>
                        <th className="py-2.5 pr-4">Total</th>
                        <th className="py-2.5">Documents</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {orders.map((o) => (
                        <tr key={o.id}>
                          <td className="py-3 pr-4 font-bold text-slate-900">{o.order_number}</td>
                          <td className="py-3 pr-4 text-xs text-slate-600">
                            {new Date(o.created_at).toLocaleDateString("en-JM")}
                          </td>
                          <td className="py-3 pr-4 capitalize text-xs font-semibold">{o.order_status.replace(/_/g, " ")}</td>
                          <td className="py-3 pr-4 capitalize text-xs font-semibold">{o.payment_status.replace(/_/g, " ")}</td>
                          <td className="py-3 pr-4 font-bold">{formatJMD(o.totalCents)}</td>
                          <td className="py-3 flex gap-2">
                            <a
                              href={`/api/orders/${o.id}/invoice`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 text-xs font-semibold hover:bg-slate-50"
                            >
                              <FileText className="h-3.5 w-3.5" /> Invoice
                            </a>
                            {o.receipt_number && (
                              <a
                                href={`/api/orders/${o.id}/receipt`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded bg-emerald-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-800"
                              >
                                <FileText className="h-3.5 w-3.5" /> Receipt
                              </a>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {tab === "wishlist" && (
            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <h2 className="text-lg font-bold text-slate-900">Saved Wishlist</h2>
              {wishlist.length === 0 ? (
                <p className="mt-4 text-sm text-slate-500">No saved wishlist items yet.</p>
              ) : (
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  {wishlist.map((w) => (
                    <div key={w.wishlist_item_id} className="flex items-center gap-4 rounded-lg border border-slate-200 p-3">
                      <img src={w.image_url || "/images/products/placeholder.svg"} alt={w.name} className="h-16 w-20 rounded object-cover" />
                      <div className="flex-1">
                        <Link href={`/product/${w.slug}`} className="text-sm font-bold text-slate-900 hover:text-amber-700">
                          {w.name}
                        </Link>
                        <p className="text-xs font-bold text-slate-700">{formatJMD(w.salePriceCents ?? w.regularPriceCents)}</p>
                      </div>
                      <button type="button" onClick={() => handleRemoveWishlist(w.id)} className="text-slate-400 hover:text-red-600">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === "addresses" && (
            <div className="space-y-6">
              <div className="rounded-xl border border-slate-200 bg-white p-6">
                <h2 className="text-lg font-bold text-slate-900">Saved Delivery Addresses</h2>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {addresses.map((a) => (
                    <div key={a.id} className="flex justify-between rounded-lg border border-slate-200 p-4 text-sm">
                      <div>
                        <p className="font-bold text-slate-900">{a.label} — {a.recipient_name}</p>
                        <p className="text-xs text-slate-600">{a.street_address}, {a.community ? `${a.community}, ` : ""}{a.town}, {a.parish}</p>
                        <p className="text-xs text-slate-500">{a.recipient_phone}</p>
                      </div>
                      <button type="button" onClick={() => handleDeleteAddress(a.id)} className="text-slate-400 hover:text-red-600">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <form onSubmit={handleAddAddress} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
                <h3 className="text-base font-bold text-slate-900">Add New Address</h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <input required placeholder="Label (e.g. Home, Jobsite)" value={addrForm.label} onChange={(e) => setAddrForm({ ...addrForm, label: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                  <select value={addrForm.parish} onChange={(e) => setAddrForm({ ...addrForm, parish: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
                    {JAMAICAN_PARISHES.map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                  <input required placeholder="Recipient Name" value={addrForm.recipientName} onChange={(e) => setAddrForm({ ...addrForm, recipientName: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                  <input required placeholder="Recipient Phone" value={addrForm.recipientPhone} onChange={(e) => setAddrForm({ ...addrForm, recipientPhone: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                  <input required placeholder="Street Address" value={addrForm.streetAddress} onChange={(e) => setAddrForm({ ...addrForm, streetAddress: e.target.value })} className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                  <input placeholder="Community / District" value={addrForm.community} onChange={(e) => setAddrForm({ ...addrForm, community: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                  <input required placeholder="Town / City" value={addrForm.town} onChange={(e) => setAddrForm({ ...addrForm, town: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <button type="submit" className="rounded-lg bg-slate-900 px-5 py-2 text-sm font-semibold text-white hover:bg-amber-600">
                  Save Address
                </button>
              </form>
            </div>
          )}

          {tab === "settings" && (
            <form onSubmit={handleSaveProfile} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 max-w-lg">
              <h2 className="text-lg font-bold text-slate-900">Account Settings</h2>
              <div>
                <label className="block text-xs font-semibold text-slate-700">First Name</label>
                <input required value={profileForm.firstName} onChange={(e) => setProfileForm({ ...profileForm, firstName: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Last Name</label>
                <input required value={profileForm.lastName} onChange={(e) => setProfileForm({ ...profileForm, lastName: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Telephone</label>
                <input required value={profileForm.phone} onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <button type="submit" className="rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-amber-600">
                Save Changes
              </button>
            </form>
          )}

          {tab === "password" && (
            <div className="space-y-6">
            <form onSubmit={handleChangePassword} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 max-w-lg">
              <h2 className="text-lg font-bold text-slate-900">Change Password</h2>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Current Password</label>
                <input type="password" required value={passForm.currentPassword} onChange={(e) => setPassForm({ ...passForm, currentPassword: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">New Password (min 8 chars)</label>
                <input type="password" required minLength={8} value={passForm.newPassword} onChange={(e) => setPassForm({ ...passForm, newPassword: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <button type="submit" className="rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-amber-600">
                Update Password
              </button>
            </form>
            <MfaPanel />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function AccountPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-6xl px-4 py-14 text-sm text-slate-500">Loading account...</div>}>
      <AccountDashboardInner />
    </Suspense>
  );
}
