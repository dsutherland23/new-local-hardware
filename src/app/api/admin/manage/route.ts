import { NextResponse } from "next/server";
import { query, queryOne } from "@/lib/db";
import { getSessionUser, isManagerOrAdmin, isSuperAdmin } from "@/lib/auth";
import { getAllSettings, updateSetting, AllStoreSettings } from "@/lib/settings";
import { logAudit } from "@/lib/audit";
import { hashPassword } from "@/lib/password";

function stripScriptTags(input: string): string {
  return input.replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "").replace(/on\w+\s*=/gi, "");
}

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!isManagerOrAdmin(user)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const resource = searchParams.get("resource");

  switch (resource) {
    case "categories": {
      const res = await query(
        "SELECT * FROM categories ORDER BY parent_id NULLS FIRST, display_order ASC, name ASC"
      );
      return NextResponse.json({ categories: res.rows });
    }
    case "brands": {
      const res = await query("SELECT * FROM brands ORDER BY name ASC");
      return NextResponse.json({ brands: res.rows });
    }
    case "units_and_tax": {
      const [units, taxRates] = await Promise.all([
        query("SELECT * FROM selling_units ORDER BY label ASC"),
        query("SELECT * FROM tax_rates ORDER BY is_default DESC, name ASC"),
      ]);
      return NextResponse.json({ units: units.rows, taxRates: taxRates.rows });
    }
    case "promotions": {
      const res = await query(
        `SELECT pr.*, c.name AS category_name, p.name AS product_name
         FROM promotions pr
         LEFT JOIN categories c ON c.id = pr.eligible_category_id
         LEFT JOIN products p ON p.id = pr.eligible_product_id
         ORDER BY pr.created_at DESC`
      );
      return NextResponse.json({ promotions: res.rows });
    }
    case "delivery": {
      const res = await query(
        `SELECT dz.*,
                COALESCE(
                  (SELECT json_agg(json_build_object('id', dr.id, 'community_name', dr.community_name, 'fee_cents', dr.fee_cents, 'is_active', dr.is_active))
                   FROM delivery_rates dr WHERE dr.zone_id = dz.id),
                  '[]'::json
                ) AS community_rates
         FROM delivery_zones dz ORDER BY dz.parish ASC`
      );
      return NextResponse.json({ zones: res.rows });
    }
    case "customers": {
      const res = await query(
        `SELECT p.id, p.email, p.first_name, p.last_name, p.phone, p.is_restricted, p.created_at,
                COUNT(o.id)::int AS order_count,
                COALESCE(SUM(o.total_cents) FILTER (WHERE o.payment_status IN ('paid','partially_refunded')), 0)::bigint AS total_spent_cents
         FROM profiles p
         JOIN user_roles ur ON ur.user_id = p.id
         JOIN roles r ON r.id = ur.role_id
         LEFT JOIN orders o ON o.user_id = p.id
         WHERE r.code = 'customer'
         GROUP BY p.id
         ORDER BY p.created_at DESC`
      );
      return NextResponse.json({
        customers: res.rows.map((c) => ({ ...c, totalSpentCents: Number(c.total_spent_cents) })),
      });
    }
    case "content": {
      const [banners, pages] = await Promise.all([
        query("SELECT * FROM banners ORDER BY display_order ASC, created_at DESC"),
        query("SELECT * FROM content_pages ORDER BY slug ASC"),
      ]);
      return NextResponse.json({ banners: banners.rows, pages: pages.rows });
    }
    case "enquiries": {
      const res = await query("SELECT * FROM contact_messages ORDER BY created_at DESC LIMIT 100");
      return NextResponse.json({ enquiries: res.rows });
    }
    case "staff": {
      if (!isSuperAdmin(user)) {
        return NextResponse.json({ error: "Super Administrator access required." }, { status: 403 });
      }
      const [staffRes, rolesRes] = await Promise.all([
        query(
          `SELECT p.id, p.email, p.first_name, p.last_name, p.phone, p.is_restricted, p.mfa_enabled, p.created_at,
                  array_agg(r.code) AS roles
           FROM profiles p
           JOIN user_roles ur ON ur.user_id = p.id
           JOIN roles r ON r.id = ur.role_id
           WHERE r.code <> 'customer'
           GROUP BY p.id
           ORDER BY p.created_at DESC`
        ),
        query("SELECT * FROM roles ORDER BY code ASC"),
      ]);
      return NextResponse.json({ staff: staffRes.rows, roles: rolesRes.rows });
    }
    case "audit_logs": {
      if (!isSuperAdmin(user)) {
        return NextResponse.json({ error: "Super Administrator access required." }, { status: 403 });
      }
      const res = await query("SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 100");
      return NextResponse.json({ logs: res.rows });
    }
    case "settings": {
      const settings = await getAllSettings();
      return NextResponse.json({ settings });
    }
    default:
      return NextResponse.json({ error: "Unknown resource." }, { status: 400 });
  }
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!isManagerOrAdmin(user)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await request.json();
    const { resource, action, data } = body as {
      resource: string;
      action: string;
      data: Record<string, unknown>;
    };

    if (resource === "categories") {
      if (action === "create") {
        const name = String(data.name || "").trim();
        const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
        await query(
          `INSERT INTO categories (parent_id, name, slug, description, display_order, is_visible, is_featured)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [data.parentId || null, name, slug, String(data.description || ""), Number(data.displayOrder || 0), data.isVisible !== false, Boolean(data.isFeatured)]
        );
      } else if (action === "update") {
        await query(
          `UPDATE categories SET name = $1, description = $2, display_order = $3, is_visible = $4, is_featured = $5, updated_at = NOW() WHERE id = $6`,
          [String(data.name), String(data.description || ""), Number(data.displayOrder || 0), Boolean(data.isVisible), Boolean(data.isFeatured), String(data.id)]
        );
      }
      await logAudit({ actorId: user!.id, actorEmail: user!.email, action: `category_${action}`, entityType: "category", details: data });
      return NextResponse.json({ ok: true });
    }

    if (resource === "brands") {
      if (action === "create") {
        const name = String(data.name || "").trim();
        const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
        await query(
          `INSERT INTO brands (name, slug, description, is_featured, is_active) VALUES ($1, $2, $3, $4, TRUE)`,
          [name, slug, String(data.description || ""), Boolean(data.isFeatured)]
        );
      } else if (action === "toggle") {
        await query("UPDATE brands SET is_active = $1, is_featured = $2, updated_at = NOW() WHERE id = $3", [
          Boolean(data.isActive),
          Boolean(data.isFeatured),
          String(data.id),
        ]);
      }
      return NextResponse.json({ ok: true });
    }

    if (resource === "promotions") {
      if (action === "create") {
        await query(
          `INSERT INTO promotions (name, code, scope, discount_type, discount_value, eligible_category_id, min_order_cents, max_discount_cents, usage_limit, is_active)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, TRUE)`,
          [
            String(data.name),
            data.code ? String(data.code).toUpperCase().trim() : null,
            String(data.scope || "order"),
            String(data.discountType || "percentage"),
            Number(data.discountValue),
            data.eligibleCategoryId || null,
            Number(data.minOrderCents || 0),
            data.maxDiscountCents ? Number(data.maxDiscountCents) : null,
            data.usageLimit ? Number(data.usageLimit) : null,
          ]
        );
      } else if (action === "toggle") {
        await query("UPDATE promotions SET is_active = $1, updated_at = NOW() WHERE id = $2", [
          Boolean(data.isActive),
          String(data.id),
        ]);
      }
      await logAudit({ actorId: user!.id, actorEmail: user!.email, action: `promotion_${action}`, entityType: "promotion", details: data });
      return NextResponse.json({ ok: true });
    }

    if (resource === "delivery") {
      if (action === "update_zone") {
        await query(
          `UPDATE delivery_zones
           SET is_supported = $1, base_fee_cents = $2, free_delivery_threshold_cents = $3,
               min_order_cents = $4, max_weight_kg = $5, estimated_days_text = $6,
               heavy_item_supported = $7, heavy_item_fee_cents = $8, notes = $9, updated_at = NOW()
           WHERE id = $10`,
          [
            Boolean(data.isSupported),
            Number(data.baseFeeCents || 0),
            data.freeDeliveryThresholdCents != null && data.freeDeliveryThresholdCents !== ""
              ? Number(data.freeDeliveryThresholdCents)
              : null,
            Number(data.minOrderCents || 0),
            data.maxWeightKg != null && data.maxWeightKg !== "" ? Number(data.maxWeightKg) : null,
            String(data.estimatedDaysText || ""),
            Boolean(data.heavyItemSupported),
            data.heavyItemFeeCents != null && data.heavyItemFeeCents !== ""
              ? Number(data.heavyItemFeeCents)
              : null,
            String(data.notes || ""),
            String(data.id),
          ]
        );
      } else if (action === "add_community_rate") {
        await query(
          `INSERT INTO delivery_rates (zone_id, community_name, fee_cents, is_active)
           VALUES ($1, $2, $3, TRUE)
           ON CONFLICT (zone_id, community_name) DO UPDATE SET fee_cents = EXCLUDED.fee_cents, is_active = TRUE`,
          [String(data.zoneId), String(data.communityName).trim(), Number(data.feeCents)]
        );
      }
      await logAudit({ actorId: user!.id, actorEmail: user!.email, action: `delivery_${action}`, entityType: "delivery_zone", details: data });
      return NextResponse.json({ ok: true });
    }

    if (resource === "content") {
      if (action === "update_page") {
        await query(
          `UPDATE content_pages SET title = $1, body_markdown = $2, updated_by = $3, updated_at = NOW() WHERE id = $4`,
          [stripScriptTags(String(data.title)), stripScriptTags(String(data.bodyMarkdown)), user!.id, String(data.id)]
        );
      } else if (action === "update_banner") {
        await query(
          `UPDATE banners SET title = $1, subtitle = $2, badge_text = COALESCE($3, badge_text), image_url = COALESCE($4, image_url), cta_label = $5, cta_href = $6, is_active = $7, updated_at = NOW() WHERE id = $8`,
          [
            stripScriptTags(String(data.title)),
            stripScriptTags(String(data.subtitle || "")),
            data.badgeText != null ? stripScriptTags(String(data.badgeText)) : null,
            data.imageUrl != null ? String(data.imageUrl) : null,
            stripScriptTags(String(data.ctaLabel || "Shop Now")),
            String(data.ctaHref || "/shop"),
            Boolean(data.isActive),
            String(data.id),
          ]
        );
      }
      await logAudit({ actorId: user!.id, actorEmail: user!.email, action: `content_${action}`, entityType: "content", details: { id: data.id } });
      return NextResponse.json({ ok: true });
    }

    if (resource === "enquiries" && action === "update_status") {
      await query("UPDATE contact_messages SET status = $1 WHERE id = $2", [
        String(data.status),
        String(data.id),
      ]);
      return NextResponse.json({ ok: true });
    }

    if (resource === "customers" && action === "toggle_restrict") {
      await query("UPDATE profiles SET is_restricted = $1, updated_at = NOW() WHERE id = $2", [
        Boolean(data.isRestricted),
        String(data.id),
      ]);
      await logAudit({ actorId: user!.id, actorEmail: user!.email, action: "customer_restriction_updated", entityType: "customer", entityId: String(data.id), details: { isRestricted: data.isRestricted } });
      return NextResponse.json({ ok: true });
    }

    if (resource === "staff") {
      if (!isSuperAdmin(user)) {
        return NextResponse.json({ error: "Super Administrator access required." }, { status: 403 });
      }
      if (action === "create") {
        const email = String(data.email || "").toLowerCase().trim();
        const roleCode = String(data.roleCode || "sales_fulfilment_staff");
        const roleRow = await queryOne<{ id: string }>("SELECT id FROM roles WHERE code = $1", [roleCode]);
        if (!roleRow) return NextResponse.json({ error: "Invalid role." }, { status: 400 });
        const created = await queryOne<{ id: string }>(
          `INSERT INTO profiles (email, password_hash, first_name, last_name, phone, email_verified)
           VALUES ($1, $2, $3, $4, $5, TRUE) RETURNING id`,
          [email, hashPassword(String(data.password)), String(data.firstName), String(data.lastName), String(data.phone || "")]
        );
        await query("INSERT INTO user_roles (user_id, role_id, assigned_by) VALUES ($1, $2, $3)", [
          created!.id,
          roleRow.id,
          user!.id,
        ]);
        await logAudit({ actorId: user!.id, actorEmail: user!.email, action: "staff_created", entityType: "staff", entityId: created!.id, details: { email, roleCode } });
        return NextResponse.json({ ok: true }, { status: 201 });
      }
    }

    if (resource === "settings" && action === "update") {
      if (!isSuperAdmin(user) && data.key !== "homepage_sections") {
        return NextResponse.json({ error: "Super Administrator access required for business settings." }, { status: 403 });
      }
      const key = data.key as keyof AllStoreSettings;
      await updateSetting(key, data.value as AllStoreSettings[typeof key], user!.id);
      await logAudit({ actorId: user!.id, actorEmail: user!.email, action: "settings_updated", entityType: "store_settings", entityId: key });
      return NextResponse.json({ ok: true, message: "Settings saved." });
    }

    return NextResponse.json({ error: "Unsupported operation." }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Operation failed." },
      { status: 400 }
    );
  }
}
