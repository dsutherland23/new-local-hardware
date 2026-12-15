"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  BarChart3,
  Boxes,
  FileText,
  LayoutDashboard,
  Mail,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  ShieldAlert,
  Tag,
  Truck,
  Users,
  UserCog,
} from "lucide-react";
import { useStore } from "@/components/StoreProvider";
import { AdminOverview } from "@/components/admin/AdminOverview";
import { AdminProducts } from "@/components/admin/AdminProducts";
import { AdminInventory } from "@/components/admin/AdminInventory";
import { AdminOrders } from "@/components/admin/AdminOrders";
import { AdminOperations } from "@/components/admin/AdminOperations";

export default function AdminDashboardPage() {
  const { user, loadingAuth } = useStore();
  const router = useRouter();
  const [tab, setTab] = useState("overview");
  const [collapsed, setCollapsed] = useState(false);

  const roles = user?.roles ?? [];
  const isSuperAdmin = roles.includes("super_admin");
  const isManagerOrAdmin = isSuperAdmin || roles.includes("store_manager");
  const isStaff = isManagerOrAdmin || roles.includes("sales_fulfilment_staff");

  useEffect(() => {
    if (!loadingAuth && !isStaff) {
      router.push("/login?next=/admin");
    }
  }, [loadingAuth, isStaff, router]);

  if (loadingAuth || !isStaff) {
    return <div className="mx-auto max-w-6xl px-4 py-14 text-sm text-slate-500">Verifying staff permissions...</div>;
  }

  const navItems = [
    { id: "overview", label: "Overview", icon: LayoutDashboard, allowed: true },
    { id: "orders", label: "Orders & Fulfilment", icon: Package, allowed: true },
    { id: "products", label: "Products & Import", icon: Boxes, allowed: isManagerOrAdmin },
    { id: "inventory", label: "Inventory", icon: BarChart3, allowed: isManagerOrAdmin },
    { id: "customers", label: "Customers", icon: Users, allowed: isManagerOrAdmin },
    { id: "promotions", label: "Promotions", icon: Tag, allowed: isManagerOrAdmin },
    { id: "delivery", label: "Delivery Zones", icon: Truck, allowed: isManagerOrAdmin },
    { id: "content", label: "Website Content", icon: FileText, allowed: isManagerOrAdmin },
    { id: "enquiries", label: "Contact Enquiries", icon: Mail, allowed: isManagerOrAdmin },
    { id: "reports", label: "Reports", icon: BarChart3, allowed: isManagerOrAdmin },
    { id: "staff", label: "Staff & Permissions", icon: UserCog, allowed: isSuperAdmin },
    { id: "audit_logs", label: "Audit Logs", icon: ShieldAlert, allowed: isSuperAdmin },
    { id: "health", label: "System Health", icon: Activity, allowed: isSuperAdmin },
    { id: "settings", label: "Business Settings", icon: Settings, allowed: isSuperAdmin },
  ].filter((item) => item.allowed);

  return (
    <div className="mx-auto flex max-w-[1440px] flex-col gap-6 px-4 py-6 sm:px-6 lg:flex-row">
      {/* Collapsible Sidebar */}
      <aside
        className={`shrink-0 rounded-xl border border-slate-200 bg-white p-3 transition-all ${
          collapsed ? "lg:w-16" : "lg:w-64"
        }`}
      >
        <div className="mb-3 flex items-center justify-between border-b border-slate-100 px-2 pb-2.5">
          {!collapsed && (
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-blue-950">Admin Console</p>
              <p className="text-[11px] text-emerald-700 font-semibold capitalize">{roles[0]?.replace(/_/g, " ")}</p>
            </div>
          )}
          <button
            type="button"
            aria-label="Toggle sidebar"
            onClick={() => setCollapsed(!collapsed)}
            className="hidden rounded p-1 text-slate-500 hover:bg-slate-100 lg:inline-flex"
          >
            {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </button>
        </div>

        <nav className="flex gap-1 overflow-x-auto lg:flex-col">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                title={item.label}
                className={`flex items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold transition ${
                  tab === item.id
                    ? "bg-emerald-800 text-white shadow-sm"
                    : "text-slate-700 hover:bg-blue-50 hover:text-blue-950"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!collapsed && <span>{item.label}</span>}
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Main Admin Workspace */}
      <div className="min-w-0 flex-1">
        {tab === "overview" && <AdminOverview mode="overview" />}
        {tab === "health" && <AdminOverview mode="health" />}
        {tab === "products" && <AdminProducts />}
        {tab === "inventory" && <AdminInventory />}
        {tab === "orders" && <AdminOrders canRefund={isManagerOrAdmin} />}
        {(tab === "promotions" ||
          tab === "delivery" ||
          tab === "customers" ||
          tab === "enquiries" ||
          tab === "content" ||
          tab === "reports" ||
          tab === "staff" ||
          tab === "audit_logs" ||
          tab === "settings") && <AdminOperations key={tab} section={tab} />}
      </div>
    </div>
  );
}
