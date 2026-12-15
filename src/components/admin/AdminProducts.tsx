"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Download, Edit3, FolderTree, ImagePlus, Plus, Star, Trash2, Upload } from "lucide-react";
import { formatJMD, toCents } from "@/lib/money";
import { useStore } from "@/components/StoreProvider";

export function AdminProducts() {
  const { showToast } = useStore();
  const [subTab, setSubTab] = useState<"products" | "categories" | "brands">("products");
  const [products, setProducts] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [brands, setBrands] = useState<any[]>([]);
  const [units, setUnits] = useState<any[]>([]);
  const [q, setQ] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [editImages, setEditImages] = useState<any[]>([]);
  const [uploadingImg, setUploadingImg] = useState(false);

  const [form, setForm] = useState({
    name: "",
    sku: "",
    categoryId: "",
    brandId: "",
    sellingUnitId: "",
    regularPrice: "",
    salePrice: "",
    costPrice: "",
    initialStock: "20",
    shortDescription: "",
    status: "published",
  });

  const [catForm, setCatForm] = useState({ name: "", parentId: "", description: "", displayOrder: "10" });
  const [brandForm, setBrandForm] = useState({ name: "", description: "", isFeatured: false });

  const [importFile, setImportFile] = useState<File | null>(null);
  const [importPreview, setImportPreview] = useState<any>(null);

  const load = useCallback(async () => {
    const [pRes, cRes, bRes, uRes] = await Promise.all([
      fetch(`/api/admin/products?q=${encodeURIComponent(q)}`, { cache: "no-store" }),
      fetch("/api/admin/manage?resource=categories", { cache: "no-store" }),
      fetch("/api/admin/manage?resource=brands", { cache: "no-store" }),
      fetch("/api/admin/manage?resource=units_and_tax", { cache: "no-store" }),
    ]);
    if (pRes.ok) setProducts((await pRes.json()).products ?? []);
    if (cRes.ok) {
      const cats = (await cRes.json()).categories ?? [];
      setCategories(cats);
      const firstParent = cats.find((c: any) => !c.parent_id);
      if (firstParent) setForm((f) => ({ ...f, categoryId: f.categoryId || firstParent.id }));
    }
    if (bRes.ok) setBrands((await bRes.json()).brands ?? []);
    if (uRes.ok) {
      const u = (await uRes.json()).units ?? [];
      setUnits(u);
      if (u[0]) setForm((f) => ({ ...f, sellingUnitId: f.sellingUnitId || u[0].id }));
    }
  }, [q]);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/products", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: form.name,
        sku: form.sku,
        categoryId: form.categoryId,
        brandId: form.brandId || null,
        sellingUnitId: form.sellingUnitId,
        regularPriceCents: toCents(form.regularPrice),
        salePriceCents: form.salePrice ? toCents(form.salePrice) : null,
        costPriceCents: form.costPrice ? toCents(form.costPrice) : null,
        initialStock: Number(form.initialStock) || 0,
        shortDescription: form.shortDescription,
        status: form.status,
      }),
    });
    const d = await res.json();
    if (!res.ok) showToast("error", d.error || "Failed to create product.");
    else {
      showToast("success", "Product created.");
      setShowCreate(false);
      setForm({ ...form, name: "", sku: "", regularPrice: "", salePrice: "", costPrice: "", shortDescription: "" });
      load();
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const res = await fetch(`/api/admin/products/${editing.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: editing.name,
        shortDescription: editing.short_description,
        regularPriceCents: toCents(editing.regularPriceJmd),
        salePriceCents: editing.salePriceJmd ? toCents(editing.salePriceJmd) : null,
        costPriceCents: editing.costPriceJmd ? toCents(editing.costPriceJmd) : null,
        isFeatured: Boolean(editing.is_featured),
        isNewArrival: Boolean(editing.is_new_arrival),
        isHeavyOversized: Boolean(editing.is_heavy_oversized),
        status: editing.status,
      }),
    });
    const d = await res.json();
    if (!res.ok) showToast("error", d.error || "Failed to update product.");
    else {
      showToast("success", "Product updated.");
      setEditing(null);
      load();
    }
  };

  const loadProductImages = async (productId: string) => {
    const res = await fetch(`/api/admin/products/${productId}/images`, { cache: "no-store" });
    if (res.ok) setEditImages((await res.json()).images ?? []);
  };

  const handleUploadImages = async (productId: string, files: FileList) => {
    setUploadingImg(true);
    try {
      const fd = new FormData();
      Array.from(files).forEach((f) => fd.append("files", f));
      const res = await fetch(`/api/admin/products/${productId}/images`, { method: "POST", body: fd });
      const d = await res.json();
      if (!res.ok) showToast("error", d.error || "Image upload failed.");
      else {
        setEditImages(d.images ?? []);
        showToast("success", d.message || "Images uploaded.");
      }
    } finally {
      setUploadingImg(false);
    }
  };

  const handleImageAction = async (productId: string, payload: Record<string, unknown>) => {
    const res = await fetch(`/api/admin/products/${productId}/images`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const d = await res.json();
    if (!res.ok) showToast("error", d.error || "Failed to update gallery.");
    else {
      setEditImages(d.images ?? []);
      showToast("success", d.message || "Gallery updated.");
    }
  };

  const handleDeleteImage = async (productId: string, imageId: string) => {
    if (!window.confirm("Remove this image from the product gallery?")) return;
    const res = await fetch(`/api/admin/products/${productId}/images?imageId=${imageId}`, { method: "DELETE" });
    const d = await res.json();
    if (!res.ok) showToast("error", d.error || "Failed to delete image.");
    else {
      setEditImages(d.images ?? []);
      showToast("success", "Image removed.");
    }
  };

  const handleToggleStatus = async (p: any, nextStatus: string) => {
    if (nextStatus === "archived" && !window.confirm(`Archive "${p.name}"? It will be hidden from the storefront.`)) {
      return;
    }
    const res = await fetch(`/api/admin/products/${p.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      showToast("success", `Product marked ${nextStatus}.`);
      load();
    }
  };

  const runImport = async (dryRun: boolean) => {
    if (!importFile) return;
    const fd = new FormData();
    fd.append("file", importFile);
    fd.append("dryRun", String(dryRun));
    fd.append("allowUpdate", "true");
    const res = await fetch("/api/admin/products/import", { method: "POST", body: fd });
    const d = await res.json();
    if (!res.ok) {
      showToast("error", d.error || "Import failed.");
    } else {
      setImportPreview(d);
      if (!dryRun) {
        showToast("success", d.message);
        load();
      }
    }
  };

  const manageMeta = async (resource: "categories" | "brands", action: string, data: Record<string, unknown>, msg: string) => {
    const res = await fetch("/api/admin/manage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ resource, action, data }),
    });
    const d = await res.json();
    if (!res.ok) showToast("error", d.error || "Operation failed.");
    else {
      showToast("success", msg);
      load();
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h2 className="text-xl font-bold text-slate-900">Catalogue</h2>
          <div className="ml-2 flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs font-semibold">
            {(["products", "categories", "brands"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setSubTab(t)}
                className={`rounded-md px-3 py-1.5 capitalize transition ${
                  subTab === t ? "bg-emerald-800 text-white" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        {subTab === "products" && (
          <div className="flex flex-wrap gap-2">
            <a
              href="/api/admin/products/import?mode=export"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50"
            >
              <Download className="h-4 w-4" /> Export CSV
            </a>
            <button
              type="button"
              onClick={() => setShowImport(!showImport)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50"
            >
              <Upload className="h-4 w-4" /> Bulk Import
            </button>
            <button
              type="button"
              onClick={() => setShowCreate(!showCreate)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-900"
            >
              <Plus className="h-4 w-4" /> Add Product
            </button>
          </div>
        )}
      </div>

      {subTab === "categories" && (
        <div className="space-y-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              manageMeta("categories", "create", {
                name: catForm.name,
                parentId: catForm.parentId || null,
                description: catForm.description,
                displayOrder: Number(catForm.displayOrder) || 0,
              }, "Category added.");
              setCatForm({ name: "", parentId: "", description: "", displayOrder: "10" });
            }}
            className="grid gap-3 rounded-xl border border-slate-200 bg-white p-5 sm:grid-cols-4"
          >
            <input required placeholder="Category / Subcategory Name *" value={catForm.name} onChange={(e) => setCatForm({ ...catForm, name: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <select value={catForm.parentId} onChange={(e) => setCatForm({ ...catForm, parentId: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs">
              <option value="">Top-Level Department</option>
              {categories.filter((c) => !c.parent_id).map((c) => (
                <option key={c.id} value={c.id}>Subcategory of {c.name}</option>
              ))}
            </select>
            <input placeholder="Short Description" value={catForm.description} onChange={(e) => setCatForm({ ...catForm, description: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <button type="submit" className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-800 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-900">
              <FolderTree className="h-3.5 w-3.5" /> Add Category
            </button>
          </form>

          <div className="rounded-xl border border-slate-200 bg-white p-5 overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-xs">
              <thead className="border-b border-slate-200 uppercase text-slate-500">
                <tr>
                  <th className="py-2 pr-3">Name</th>
                  <th className="py-2 pr-3">Level</th>
                  <th className="py-2 pr-3">Order</th>
                  <th className="py-2">Visibility</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {categories.map((c) => (
                  <tr key={c.id}>
                    <td className="py-2.5 pr-3 font-bold text-slate-900">{c.parent_id ? `↳ ${c.name}` : c.name}</td>
                    <td className="py-2.5 pr-3 text-slate-500">{c.parent_id ? "Subcategory" : "Department"}</td>
                    <td className="py-2.5 pr-3">{c.display_order}</td>
                    <td className="py-2.5">
                      <button
                        type="button"
                        onClick={() => manageMeta("categories", "update", {
                          id: c.id,
                          name: c.name,
                          description: c.description,
                          displayOrder: c.display_order,
                          isVisible: !c.is_visible,
                          isFeatured: c.is_featured,
                        }, `Updated visibility for ${c.name}.`)}
                        className={`rounded px-2.5 py-1 font-bold ${c.is_visible ? "bg-emerald-100 text-emerald-800" : "bg-slate-200 text-slate-600"}`}
                      >
                        {c.is_visible ? "Visible" : "Hidden"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === "brands" && (
        <div className="space-y-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              manageMeta("brands", "create", brandForm, "Brand added.");
              setBrandForm({ name: "", description: "", isFeatured: false });
            }}
            className="grid gap-3 rounded-xl border border-slate-200 bg-white p-5 sm:grid-cols-4"
          >
            <input required placeholder="Brand Name *" value={brandForm.name} onChange={(e) => setBrandForm({ ...brandForm, name: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <input placeholder="Description" value={brandForm.description} onChange={(e) => setBrandForm({ ...brandForm, description: e.target.value })} className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <button type="submit" className="rounded-lg bg-emerald-800 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-900">
              Add Brand
            </button>
          </form>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {brands.map((b) => (
              <div key={b.id} className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4 text-xs">
                <div>
                  <p className="font-bold text-slate-900">{b.name}</p>
                  <p className="text-slate-500">{b.is_featured ? "Featured on Homepage" : "Standard"}</p>
                </div>
                <button
                  type="button"
                  onClick={() => manageMeta("brands", "toggle", { id: b.id, isActive: b.is_active, isFeatured: !b.is_featured }, `Updated ${b.name}.`)}
                  className="font-bold text-blue-800 hover:underline"
                >
                  {b.is_featured ? "Unfeature" : "Feature"}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === "products" && (
        <>
          {/* Bulk Import Panel */}
          {showImport && (
            <div className="rounded-xl border border-yellow-300 bg-yellow-50/70 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Bulk Product Import (CSV / Excel .xlsx)</h3>
                  <p className="text-xs text-slate-600">Preview &amp; validate rows before committing. Existing SKUs are updated cleanly.</p>
                </div>
                <a href="/api/admin/products/import?mode=template" className="text-xs font-bold text-blue-800 underline">
                  Download CSV Template
                </a>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <input type="file" accept=".csv,.xlsx" onChange={(e) => setImportFile(e.target.files?.[0] ?? null)} className="text-xs" />
                <button type="button" disabled={!importFile} onClick={() => runImport(true)} className="rounded-lg border border-slate-900 bg-white px-3.5 py-1.5 text-xs font-bold text-slate-900 disabled:opacity-40">
                  1. Validate &amp; Preview
                </button>
                <button type="button" disabled={!importFile} onClick={() => runImport(false)} className="rounded-lg bg-emerald-800 px-3.5 py-1.5 text-xs font-bold text-white disabled:opacity-40">
                  2. Commit Import
                </button>
              </div>
              {importPreview && (
                <div className="rounded-lg bg-white p-3 text-xs space-y-1 border border-slate-200">
                  <p className="font-bold text-slate-900">
                    {importPreview.dryRun
                      ? `Preview: ${importPreview.validCount} valid rows, ${importPreview.failedCount} failed rows`
                      : importPreview.message}
                  </p>
                  {importPreview.failedRows?.length > 0 && (
                    <ul className="mt-1 list-disc pl-5 text-red-700">
                      {importPreview.failedRows.slice(0, 8).map((fr: any, idx: number) => (
                        <li key={idx}>Row {fr.rowNumber} ({fr.sku || "no SKU"}): {fr.reason}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Edit Product Panel */}
          {editing && (
            <form onSubmit={handleSaveEdit} className="rounded-xl border border-blue-200 bg-blue-50/40 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">Edit Product: {editing.sku}</h3>
                <button type="button" onClick={() => setEditing(null)} className="text-xs font-bold text-slate-600 hover:underline">Close</button>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <input required value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} placeholder="Product Name" className="sm:col-span-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" />
                <select value={editing.status} onChange={(e) => setEditing({ ...editing, status: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
                  <option value="published">Published</option>
                  <option value="draft">Draft</option>
                  <option value="archived">Archived</option>
                </select>
                <input required type="number" step="0.01" value={editing.regularPriceJmd} onChange={(e) => setEditing({ ...editing, regularPriceJmd: e.target.value })} placeholder="Regular Price (JMD)" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" />
                <input type="number" step="0.01" value={editing.salePriceJmd} onChange={(e) => setEditing({ ...editing, salePriceJmd: e.target.value })} placeholder="Sale Price (JMD)" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" />
                <input type="number" step="0.01" value={editing.costPriceJmd} onChange={(e) => setEditing({ ...editing, costPriceJmd: e.target.value })} placeholder="Cost Price (Staff Only)" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" />
                <input value={editing.short_description} onChange={(e) => setEditing({ ...editing, short_description: e.target.value })} placeholder="Short Description" className="sm:col-span-3 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" />
              </div>
              <div className="flex flex-wrap items-center gap-4 text-xs">
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={Boolean(editing.is_featured)} onChange={(e) => setEditing({ ...editing, is_featured: e.target.checked })} /> Featured</label>
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={Boolean(editing.is_new_arrival)} onChange={(e) => setEditing({ ...editing, is_new_arrival: e.target.checked })} /> New Arrival</label>
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={Boolean(editing.is_heavy_oversized)} onChange={(e) => setEditing({ ...editing, is_heavy_oversized: e.target.checked })} /> Heavy / Oversized</label>
              </div>
              {/* Multi-Image Gallery Manager */}
              <div className="space-y-3 border-t border-blue-200 pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wide text-blue-950">
                      Product Image Gallery ({editImages.length}/10)
                    </h4>
                    <p className="text-[11px] text-slate-600">
                      Upload multiple photos, set the primary card photo, reorder, or remove unused images.
                    </p>
                  </div>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-blue-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-800">
                    <ImagePlus className="h-4 w-4" />
                    <span>{uploadingImg ? "Uploading..." : "Upload Images (Multi-Select)"}</span>
                    <input
                      type="file"
                      multiple
                      accept=".jpg,.jpeg,.png,.webp"
                      className="hidden"
                      onChange={(e) => {
                        if (e.target.files?.length) handleUploadImages(editing.id, e.target.files);
                        e.target.value = "";
                      }}
                    />
                  </label>
                </div>

                {editImages.length > 0 && (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5">
                    {editImages.map((img, idx) => (
                      <div
                        key={img.id}
                        className={`flex flex-col overflow-hidden rounded-lg border bg-white p-2 ${
                          img.is_primary ? "border-emerald-600 ring-1 ring-emerald-600" : "border-slate-200"
                        }`}
                      >
                        <div className="relative aspect-[4/3] overflow-hidden rounded bg-slate-50">
                          <img src={img.url} alt={img.alt_text || editing.name} className="h-full w-full object-cover" />
                          {img.is_primary && (
                            <span className="absolute left-1 top-1 rounded bg-emerald-800 px-1.5 py-0.5 text-[10px] font-bold text-yellow-300">
                              PRIMARY
                            </span>
                          )}
                        </div>
                        <div className="mt-2 flex items-center justify-between gap-1">
                          <div className="flex items-center gap-1">
                            {!img.is_primary && (
                              <button
                                type="button"
                                title="Set as primary image"
                                onClick={() => handleImageAction(editing.id, { action: "set_primary", imageId: img.id })}
                                className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-emerald-50 hover:text-emerald-800"
                              >
                                <Star className="h-3.5 w-3.5" />
                              </button>
                            )}
                            {idx > 0 && (
                              <button
                                type="button"
                                title="Move left"
                                onClick={() => {
                                  const next = [...editImages];
                                  [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                                  handleImageAction(editing.id, { action: "reorder", orderedIds: next.map((x) => x.id) });
                                }}
                                className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-100"
                              >
                                <ArrowLeft className="h-3 w-3" />
                              </button>
                            )}
                            {idx < editImages.length - 1 && (
                              <button
                                type="button"
                                title="Move right"
                                onClick={() => {
                                  const next = [...editImages];
                                  [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
                                  handleImageAction(editing.id, { action: "reorder", orderedIds: next.map((x) => x.id) });
                                }}
                                className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-100"
                              >
                                <ArrowRight className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                          <button
                            type="button"
                            title="Delete image"
                            onClick={() => handleDeleteImage(editing.id, img.id)}
                            className="rounded border border-red-200 p-1 text-red-600 hover:bg-red-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex justify-end pt-2">
                  <button type="submit" className="rounded-lg bg-emerald-800 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-900">
                    Save Product Details
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* Add Product Form */}
          {showCreate && (
            <form onSubmit={handleCreate} className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
              <h3 className="text-sm font-bold text-slate-900">New Product</h3>
              <div className="grid gap-3 sm:grid-cols-3">
                <input required placeholder="Product Name *" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                <input required placeholder="Unique SKU *" value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                <select required value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
                  {categories.filter((c) => !c.parent_id).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
                <select value={form.brandId} onChange={(e) => setForm({ ...form, brandId: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
                  <option value="">No Brand</option>
                  {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
                <select required value={form.sellingUnitId} onChange={(e) => setForm({ ...form, sellingUnitId: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
                  {units.map((u) => <option key={u.id} value={u.id}>{u.label}</option>)}
                </select>
                <input required type="number" step="0.01" placeholder="Regular Price (JMD) *" value={form.regularPrice} onChange={(e) => setForm({ ...form, regularPrice: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                <input type="number" step="0.01" placeholder="Sale Price (JMD)" value={form.salePrice} onChange={(e) => setForm({ ...form, salePrice: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                <input type="number" step="0.01" placeholder="Cost Price (Staff Only)" value={form.costPrice} onChange={(e) => setForm({ ...form, costPrice: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                <input required type="number" min="0" placeholder="Initial Stock *" value={form.initialStock} onChange={(e) => setForm({ ...form, initialStock: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
                  <option value="published">Published</option>
                  <option value="draft">Draft</option>
                </select>
                <input placeholder="Short Description" value={form.shortDescription} onChange={(e) => setForm({ ...form, shortDescription: e.target.value })} className="sm:col-span-3 rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <button type="submit" className="rounded-lg bg-emerald-800 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-900">
                Save Product
              </button>
            </form>
          )}

          {/* Search & Table */}
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search products by name or SKU..."
              className="mb-4 w-full max-w-sm rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />

            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-xs">
                <thead className="border-b border-slate-200 uppercase text-slate-500">
                  <tr>
                    <th className="py-2 pr-3">Product / SKU</th>
                    <th className="py-2 pr-3">Category</th>
                    <th className="py-2 pr-3">Price</th>
                    <th className="py-2 pr-3">Cost</th>
                    <th className="py-2 pr-3">Stock</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {products.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2.5 pr-3">
                        <p className="font-bold text-slate-900">{p.name}</p>
                        <p className="text-slate-500">{p.sku} • {p.product_type}</p>
                      </td>
                      <td className="py-2.5 pr-3">{p.category_name}</td>
                      <td className="py-2.5 pr-3 font-semibold">
                        {formatJMD(p.salePriceCents ?? p.regularPriceCents)}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-600">
                        {p.costPriceCents != null ? formatJMD(p.costPriceCents) : "—"}
                      </td>
                      <td className="py-2.5 pr-3 font-semibold">{p.totalStock} {p.selling_unit}</td>
                      <td className="py-2.5 pr-3 capitalize">{p.status}</td>
                      <td className="py-2.5 flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            setEditing({
                              ...p,
                              regularPriceJmd: (p.regularPriceCents / 100).toFixed(2),
                              salePriceJmd: p.salePriceCents != null ? (p.salePriceCents / 100).toFixed(2) : "",
                              costPriceJmd: p.costPriceCents != null ? (p.costPriceCents / 100).toFixed(2) : "",
                            });
                            loadProductImages(p.id);
                          }}
                          className="inline-flex items-center gap-1 font-bold text-blue-800 hover:underline"
                        >
                          <Edit3 className="h-3.5 w-3.5" /> Edit
                        </button>
                        {p.status !== "published" && (
                          <button type="button" onClick={() => handleToggleStatus(p, "published")} className="font-bold text-emerald-700 hover:underline">
                            Publish
                          </button>
                        )}
                        {p.status !== "archived" && (
                          <button type="button" onClick={() => handleToggleStatus(p, "archived")} className="font-bold text-red-700 hover:underline">
                            Archive
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
