import { NextResponse } from "next/server";
import { readSheet } from "read-excel-file/node";
import { parseCsv, rowsToObjects, toCsv } from "@/lib/csv";

const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
const MAX_IMPORT_ROWS = 5000;
import { query, withTransaction } from "@/lib/db";
import { getSessionUser, isManagerOrAdmin } from "@/lib/auth";
import { toCents } from "@/lib/money";
import { logAudit } from "@/lib/audit";

const TEMPLATE_HEADERS = [
  "sku",
  "name",
  "category",
  "brand",
  "short_description",
  "price_jmd",
  "sale_price_jmd",
  "cost_price_jmd",
  "stock_quantity",
  "selling_unit",
  "weight_kg",
  "status",
];

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!isManagerOrAdmin(user)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const mode = searchParams.get("mode") || "template";

  if (mode === "export") {
    const res = await query(
      `SELECT p.sku, p.name, c.name AS category, COALESCE(b.name,'') AS brand,
              p.short_description, (p.regular_price_cents / 100.0) AS price_jmd,
              CASE WHEN p.sale_price_cents IS NOT NULL THEN (p.sale_price_cents / 100.0) ELSE NULL END AS sale_price_jmd,
              CASE WHEN p.cost_price_cents IS NOT NULL THEN (p.cost_price_cents / 100.0) ELSE NULL END AS cost_price_jmd,
              COALESCE((SELECT SUM(inv.quantity_on_hand) FROM inventory inv WHERE inv.product_id = p.id), 0) AS stock_quantity,
              su.code AS selling_unit, p.weight_kg, p.status
       FROM products p
       JOIN categories c ON c.id = p.category_id
       LEFT JOIN brands b ON b.id = p.brand_id
       JOIN selling_units su ON su.id = p.selling_unit_id
       ORDER BY p.sku ASC`
    );

    const csv = toCsv(res.rows);
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="island-builders-products-export.csv"',
      },
    });
  }

  // Downloadable CSV import template
  const sampleRow = [
    "BM-NEW-001",
    "Portland Cement 42.5kg Bag",
    "Building Materials",
    "Carib Cement",
    "General purpose construction cement",
    "2450.00",
    "",
    "2050.00",
    "100",
    "bag",
    "42.5",
    "published",
  ];
  const csv = `${TEMPLATE_HEADERS.join(",")}\n${sampleRow.map((v) => `"${v}"`).join(",")}\n`;
  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="product-import-template.csv"',
    },
  });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!isManagerOrAdmin(user)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    const dryRun = String(formData.get("dryRun") ?? "true") === "true";
    const allowUpdate = String(formData.get("allowUpdate") ?? "true") === "true";

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Please upload a CSV or Excel (.xlsx) file." }, { status: 400 });
    }

    if (file.size > MAX_IMPORT_BYTES) {
      return NextResponse.json({ error: "Import file must be 5 MB or smaller." }, { status: 400 });
    }
    const buf = Buffer.from(await file.arrayBuffer());
    const lowerName = file.name.toLowerCase();
    let rawRows: unknown[][];
    if (lowerName.endsWith(".xlsx")) {
      rawRows = (await readSheet(buf)) as unknown[][];
    } else if (lowerName.endsWith(".csv")) {
      rawRows = parseCsv(buf.toString("utf8"));
    } else {
      return NextResponse.json({ error: "Unsupported file type. Upload a .csv or .xlsx file." }, { status: 400 });
    }
    const rows = rowsToObjects(rawRows);
    if (rows.length > MAX_IMPORT_ROWS) {
      return NextResponse.json({ error: `Import is limited to ${MAX_IMPORT_ROWS} rows per file.` }, { status: 400 });
    }

    if (rows.length === 0) {
      return NextResponse.json({ error: "The uploaded file has no data rows." }, { status: 400 });
    }

    const [catsRes, brandsRes, unitsRes, existingSkusRes] = await Promise.all([
      query<{ id: string; name: string; slug: string }>("SELECT id, name, slug FROM categories WHERE parent_id IS NULL"),
      query<{ id: string; name: string }>("SELECT id, name FROM brands"),
      query<{ id: string; code: string; label: string }>("SELECT id, code, label FROM selling_units"),
      query<{ id: string; sku: string }>("SELECT id, sku FROM products"),
    ]);

    const catByName = new Map(catsRes.rows.map((c) => [c.name.toLowerCase(), c.id]));
    const brandByName = new Map(brandsRes.rows.map((b) => [b.name.toLowerCase(), b.id]));
    const unitByCode = new Map(unitsRes.rows.map((u) => [u.code.toLowerCase(), u.id]));
    const existingBySku = new Map(existingSkusRes.rows.map((p) => [p.sku.toUpperCase(), p.id]));

    const seenSkusInFile = new Set<string>();
    const validRows: Array<{
      rowNumber: number;
      sku: string;
      name: string;
      categoryId: string;
      brandId: string | null;
      shortDescription: string;
      priceCents: number;
      salePriceCents: number | null;
      costPriceCents: number | null;
      stockQty: number;
      sellingUnitId: string;
      weightKg: number;
      status: "draft" | "published" | "archived";
      action: "create" | "update";
      existingId?: string;
    }> = [];
    const failedRows: Array<{ rowNumber: number; sku: string; reason: string }> = [];

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const rowNum = i + 2; // 1-indexed + header
      const sku = String(r.sku ?? "").trim().toUpperCase();
      const name = String(r.name ?? "").trim();
      const category = String(r.category ?? "").trim().toLowerCase();
      const brand = String(r.brand ?? "").trim().toLowerCase();
      const unit = String(r.selling_unit ?? "each").trim().toLowerCase();
      const priceVal = Number(r.price_jmd);
      const stockVal = Number(r.stock_quantity ?? 0);
      const statusRaw = String(r.status ?? "draft").trim().toLowerCase();

      if (!sku) {
        failedRows.push({ rowNumber: rowNum, sku: "", reason: "Missing required SKU." });
        continue;
      }
      if (seenSkusInFile.has(sku)) {
        failedRows.push({ rowNumber: rowNum, sku, reason: "Duplicate SKU within import file." });
        continue;
      }
      seenSkusInFile.add(sku);

      if (!name) {
        failedRows.push({ rowNumber: rowNum, sku, reason: "Missing required product name." });
        continue;
      }
      if (Number.isNaN(priceVal) || priceVal < 0) {
        failedRows.push({ rowNumber: rowNum, sku, reason: "Invalid price_jmd." });
        continue;
      }
      if (Number.isNaN(stockVal) || stockVal < 0) {
        failedRows.push({ rowNumber: rowNum, sku, reason: "Invalid stock_quantity (must be >= 0)." });
        continue;
      }

      const categoryId = catByName.get(category);
      if (!categoryId) {
        failedRows.push({ rowNumber: rowNum, sku, reason: `Unknown category "${r.category}".` });
        continue;
      }

      const sellingUnitId = unitByCode.get(unit) ?? unitByCode.get("each")!;
      const existingId = existingBySku.get(sku);
      if (existingId && !allowUpdate) {
        failedRows.push({ rowNumber: rowNum, sku, reason: "SKU already exists and updates are disabled." });
        continue;
      }

      const status: "draft" | "published" | "archived" =
        statusRaw === "published" || statusRaw === "archived" ? statusRaw : "draft";

      validRows.push({
        rowNumber: rowNum,
        sku,
        name,
        categoryId,
        brandId: brand ? (brandByName.get(brand) ?? null) : null,
        shortDescription: String(r.short_description ?? "").trim(),
        priceCents: toCents(priceVal),
        salePriceCents: r.sale_price_jmd !== "" && !Number.isNaN(Number(r.sale_price_jmd)) ? toCents(Number(r.sale_price_jmd)) : null,
        costPriceCents: r.cost_price_jmd !== "" && !Number.isNaN(Number(r.cost_price_jmd)) ? toCents(Number(r.cost_price_jmd)) : null,
        stockQty: stockVal,
        sellingUnitId,
        weightKg: Number(r.weight_kg ?? 0) || 0,
        status,
        action: existingId ? "update" : "create",
        existingId,
      });
    }

    if (dryRun) {
      return NextResponse.json({
        dryRun: true,
        totalRows: rows.length,
        validCount: validRows.length,
        failedCount: failedRows.length,
        preview: validRows.slice(0, 25),
        failedRows,
      });
    }

    let createdCount = 0;
    let updatedCount = 0;

    await withTransaction(async (client) => {
      for (const row of validRows) {
        if (row.action === "update" && row.existingId) {
          await client.query(
            `UPDATE products
             SET name = $1, category_id = $2, brand_id = $3, short_description = $4,
                 regular_price_cents = $5, sale_price_cents = $6, cost_price_cents = $7,
                 selling_unit_id = $8, weight_kg = $9, status = $10, updated_at = NOW()
             WHERE id = $11`,
            [
              row.name, row.categoryId, row.brandId, row.shortDescription,
              row.priceCents, row.salePriceCents, row.costPriceCents,
              row.sellingUnitId, row.weightKg, row.status, row.existingId,
            ]
          );
          await client.query(
            `UPDATE inventory SET quantity_on_hand = $1, updated_at = NOW()
             WHERE product_id = $2 AND variant_id IS NULL AND $1 >= quantity_reserved`,
            [row.stockQty, row.existingId]
          );
          updatedCount++;
        } else {
          const slug = `${row.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}-${row.sku.toLowerCase()}`;
          const ins = await client.query<{ id: string }>(
            `INSERT INTO products (
              name, slug, sku, category_id, brand_id, product_type, short_description,
              regular_price_cents, sale_price_cents, cost_price_cents, selling_unit_id,
              weight_kg, status
            ) VALUES ($1,$2,$3,$4,$5,'simple',$6,$7,$8,$9,$10,$11,$12) RETURNING id`,
            [
              row.name, slug, row.sku, row.categoryId, row.brandId, row.shortDescription,
              row.priceCents, row.salePriceCents, row.costPriceCents, row.sellingUnitId,
              row.weightKg, row.status,
            ]
          );
          await client.query(
            `INSERT INTO inventory (product_id, variant_id, quantity_on_hand, quantity_reserved, low_stock_threshold)
             VALUES ($1, NULL, $2, 0, 5)`,
            [ins.rows[0].id, row.stockQty]
          );
          createdCount++;
        }
      }
    });

    await logAudit({
      actorId: user!.id,
      actorEmail: user!.email,
      action: "bulk_product_import",
      entityType: "product",
      details: { filename: file.name, createdCount, updatedCount, failedCount: failedRows.length },
    });

    return NextResponse.json({
      dryRun: false,
      createdCount,
      updatedCount,
      failedCount: failedRows.length,
      failedRows,
      message: `Import complete: ${createdCount} created, ${updatedCount} updated, ${failedRows.length} failed.`,
    });
  } catch (err) {
    console.error("POST /api/admin/products/import error:", err);
    return NextResponse.json({ error: "Failed to process import file." }, { status: 400 });
  }
}
