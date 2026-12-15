import { query, queryOne } from "./db";
import {
  calculatePercentDiscountCents,
  calculateTaxCents,
  clampNonNegative,
  multiplyPriceByQty,
} from "./money";
import { getSetting } from "./settings";

export interface PricedCartItem {
  cartItemId: string;
  productId: string;
  variantId: string | null;
  slug: string;
  sku: string;
  name: string;
  variantTitle: string;
  categoryId: string;
  imageUrl: string;
  sellingUnit: string;
  quantity: number;
  quantityIncrement: number;
  minPurchaseQty: number;
  maxPurchaseQty: number | null;
  unitPriceCents: number;
  regularPriceCents: number;
  lineSubtotalCents: number;
  taxRateBps: number;
  lineTaxCents: number;
  weightKg: number;
  availableStock: number;
  deliveryEligible: boolean;
  pickupEligible: boolean;
  isHeavyOversized: boolean;
  priceChanged: boolean;
  stockIssue: string | null;
}

export interface DeliveryQuote {
  eligible: boolean;
  feeCents: number;
  freeDeliveryApplied: boolean;
  estimatedDays: string;
  requiresContactForHeavy: boolean;
  reason: string | null;
}

export interface CartPricingSummary {
  items: PricedCartItem[];
  subtotalCents: number;
  discountCents: number;
  appliedPromotion: {
    id: string;
    name: string;
    code: string | null;
    discountCents: number;
  } | null;
  couponError: string | null;
  taxCents: number;
  taxInclusive: boolean;
  deliveryQuote: DeliveryQuote | null;
  deliveryFeeCents: number;
  totalCents: number;
  totalWeightKg: number;
  hasHeavyItems: boolean;
  notices: string[];
  canCheckout: boolean;
}

export async function calculateDeliveryQuote(params: {
  fulfilmentMethod: "delivery" | "pickup";
  parish?: string;
  community?: string;
  subtotalAfterDiscountCents: number;
  totalWeightKg: number;
  hasHeavyItems: boolean;
  allDeliveryEligible: boolean;
}): Promise<DeliveryQuote> {
  if (params.fulfilmentMethod === "pickup") {
    return {
      eligible: true,
      feeCents: 0,
      freeDeliveryApplied: false,
      estimatedDays: "Ready for collection in 2–4 business hours",
      requiresContactForHeavy: false,
      reason: null,
    };
  }

  if (!params.allDeliveryEligible) {
    return {
      eligible: false,
      feeCents: 0,
      freeDeliveryApplied: false,
      estimatedDays: "",
      requiresContactForHeavy: false,
      reason: "One or more items in your cart are available for in-store pickup only.",
    };
  }

  if (!params.parish) {
    return {
      eligible: false,
      feeCents: 0,
      freeDeliveryApplied: false,
      estimatedDays: "",
      requiresContactForHeavy: false,
      reason: "Please select a Jamaican parish to calculate delivery.",
    };
  }

  const zone = await queryOne<{
    id: string;
    parish: string;
    is_supported: boolean;
    base_fee_cents: string;
    free_delivery_threshold_cents: string | null;
    min_order_cents: string;
    max_weight_kg: string | null;
    estimated_days_text: string;
    heavy_item_supported: boolean;
    heavy_item_fee_cents: string | null;
    notes: string;
  }>("SELECT * FROM delivery_zones WHERE parish = $1", [params.parish]);

  if (!zone || !zone.is_supported) {
    return {
      eligible: false,
      feeCents: 0,
      freeDeliveryApplied: false,
      estimatedDays: "",
      requiresContactForHeavy: false,
      reason:
        zone?.notes ||
        `Standard delivery to ${params.parish} is not currently available. Please select in-store pickup or contact the store.`,
    };
  }

  const minOrderCents = Number(zone.min_order_cents);
  if (params.subtotalAfterDiscountCents < minOrderCents) {
    return {
      eligible: false,
      feeCents: 0,
      freeDeliveryApplied: false,
      estimatedDays: zone.estimated_days_text,
      requiresContactForHeavy: false,
      reason: `Minimum order for delivery to ${zone.parish} is J$${(minOrderCents / 100).toLocaleString("en-JM", { minimumFractionDigits: 2 })}.`,
    };
  }

  const maxWeight = zone.max_weight_kg != null ? Number(zone.max_weight_kg) : null;
  if (params.hasHeavyItems || (maxWeight != null && params.totalWeightKg > maxWeight)) {
    if (!zone.heavy_item_supported || zone.heavy_item_fee_cents == null) {
      return {
        eligible: false,
        feeCents: 0,
        freeDeliveryApplied: false,
        estimatedDays: zone.estimated_days_text,
        requiresContactForHeavy: true,
        reason: `Your order includes heavy/oversized items or exceeds standard weight limits for ${zone.parish}. Please choose in-store pickup or contact our store for heavy-delivery arrangements.`,
      };
    }
    return {
      eligible: true,
      feeCents: Number(zone.heavy_item_fee_cents),
      freeDeliveryApplied: false,
      estimatedDays: zone.estimated_days_text,
      requiresContactForHeavy: false,
      reason: null,
    };
  }

  // Check community-specific override rate
  let feeCents = Number(zone.base_fee_cents);
  if (params.community && params.community.trim()) {
    const commRate = await queryOne<{ fee_cents: string }>(
      `SELECT fee_cents FROM delivery_rates
       WHERE zone_id = $1 AND LOWER(community_name) = LOWER($2) AND is_active = TRUE`,
      [zone.id, params.community.trim()]
    );
    if (commRate) {
      feeCents = Number(commRate.fee_cents);
    }
  }

  const freeThreshold =
    zone.free_delivery_threshold_cents != null
      ? Number(zone.free_delivery_threshold_cents)
      : null;

  if (freeThreshold != null && params.subtotalAfterDiscountCents >= freeThreshold) {
    return {
      eligible: true,
      feeCents: 0,
      freeDeliveryApplied: true,
      estimatedDays: zone.estimated_days_text,
      requiresContactForHeavy: false,
      reason: null,
    };
  }

  return {
    eligible: true,
    feeCents,
    freeDeliveryApplied: false,
    estimatedDays: zone.estimated_days_text,
    requiresContactForHeavy: false,
    reason: null,
  };
}

export async function priceCart(params: {
  cartId: string;
  fulfilmentMethod?: "delivery" | "pickup";
  parish?: string;
  community?: string;
}): Promise<CartPricingSummary> {
  const taxConfig = await getSetting("tax_config");

  const cart = await queryOne<{ id: string; coupon_code: string | null }>(
    "SELECT id, coupon_code FROM carts WHERE id = $1",
    [params.cartId]
  );

  const rows = await query<{
    cart_item_id: string;
    product_id: string;
    variant_id: string | null;
    quantity: string;
    unit_price_snapshot_cents: string;
    slug: string;
    product_sku: string;
    product_name: string;
    category_id: string;
    product_status: string;
    product_regular_cents: string;
    product_sale_cents: string | null;
    product_weight: string;
    quantity_increment: string;
    min_purchase_qty: string;
    max_purchase_qty: string | null;
    delivery_eligible: boolean;
    pickup_eligible: boolean;
    is_heavy_oversized: boolean;
    variant_sku: string | null;
    variant_title: string | null;
    variant_regular_cents: string | null;
    variant_sale_cents: string | null;
    variant_weight: string | null;
    variant_active: boolean | null;
    unit_label: string;
    tax_rate_bps: number | null;
    tax_is_exempt: boolean | null;
    qty_on_hand: string | null;
    qty_reserved: string | null;
    primary_image: string | null;
  }>(
    `SELECT
       ci.id AS cart_item_id, ci.product_id, ci.variant_id, ci.quantity, ci.unit_price_snapshot_cents,
       p.slug, p.sku AS product_sku, p.name AS product_name, p.category_id, p.status AS product_status,
       p.regular_price_cents AS product_regular_cents, p.sale_price_cents AS product_sale_cents,
       p.weight_kg AS product_weight, p.quantity_increment, p.min_purchase_qty, p.max_purchase_qty,
       p.delivery_eligible, p.pickup_eligible, p.is_heavy_oversized,
       pv.sku AS variant_sku, pv.title AS variant_title,
       pv.regular_price_cents AS variant_regular_cents, pv.sale_price_cents AS variant_sale_cents,
       pv.weight_kg AS variant_weight, pv.is_active AS variant_active,
       su.label AS unit_label,
       tr.rate_bps AS tax_rate_bps, tr.is_exempt AS tax_is_exempt,
       inv.quantity_on_hand AS qty_on_hand, inv.quantity_reserved AS qty_reserved,
       (SELECT url FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.is_primary DESC, pi.display_order ASC LIMIT 1) AS primary_image
     FROM cart_items ci
     JOIN products p ON p.id = ci.product_id
     JOIN selling_units su ON su.id = p.selling_unit_id
     LEFT JOIN product_variants pv ON pv.id = ci.variant_id
     LEFT JOIN tax_rates tr ON tr.id = p.tax_rate_id
     LEFT JOIN inventory inv ON inv.product_id = p.id AND (
       (ci.variant_id IS NULL AND inv.variant_id IS NULL) OR inv.variant_id = ci.variant_id
     )
     WHERE ci.cart_id = $1
     ORDER BY ci.created_at ASC`,
    [params.cartId]
  );

  const notices: string[] = [];
  const items: PricedCartItem[] = [];
  let subtotalCents = 0;
  let totalWeightKg = 0;
  let hasHeavyItems = false;
  let allDeliveryEligible = true;
  let hasBlockingIssue = false;

  for (const r of rows.rows) {
    const qty = Number(r.quantity);
    const regularPriceCents = Number(r.variant_regular_cents ?? r.product_regular_cents);
    const salePriceCents =
      r.variant_id != null
        ? r.variant_sale_cents != null
          ? Number(r.variant_sale_cents)
          : null
        : r.product_sale_cents != null
          ? Number(r.product_sale_cents)
          : null;
    const unitPriceCents =
      salePriceCents != null && salePriceCents < regularPriceCents
        ? salePriceCents
        : regularPriceCents;

    const snapshotCents = Number(r.unit_price_snapshot_cents);
    const priceChanged = snapshotCents > 0 && snapshotCents !== unitPriceCents;
    if (priceChanged) {
      notices.push(`Price updated for "${r.product_name}" to current catalogue price.`);
    }

    const availableStock = Math.max(
      0,
      Number(r.qty_on_hand ?? 0) - Number(r.qty_reserved ?? 0)
    );
    let stockIssue: string | null = null;
    if (r.product_status !== "published" || (r.variant_id && r.variant_active === false)) {
      stockIssue = "This item is no longer available.";
      hasBlockingIssue = true;
    } else if (availableStock < qty) {
      stockIssue =
        availableStock <= 0
          ? "Out of stock."
          : `Only ${availableStock} available in stock.`;
      hasBlockingIssue = true;
    }

    const minQty = Number(r.min_purchase_qty);
    const maxQty = r.max_purchase_qty != null ? Number(r.max_purchase_qty) : null;
    if (!stockIssue && qty < minQty) {
      stockIssue = `Minimum purchase quantity is ${minQty}.`;
      hasBlockingIssue = true;
    }
    if (!stockIssue && maxQty != null && qty > maxQty) {
      stockIssue = `Maximum purchase quantity is ${maxQty}.`;
      hasBlockingIssue = true;
    }

    const lineSubtotalCents = multiplyPriceByQty(unitPriceCents, qty);
    const taxRateBps = r.tax_is_exempt ? 0 : (r.tax_rate_bps ?? taxConfig.gctRatePercent * 100);
    const weightKg = Number(r.variant_weight ?? r.product_weight) * qty;

    subtotalCents += lineSubtotalCents;
    totalWeightKg += weightKg;
    if (r.is_heavy_oversized) hasHeavyItems = true;
    if (!r.delivery_eligible) allDeliveryEligible = false;

    items.push({
      cartItemId: r.cart_item_id,
      productId: r.product_id,
      variantId: r.variant_id,
      slug: r.slug,
      sku: r.variant_sku ?? r.product_sku,
      name: r.product_name,
      variantTitle: r.variant_title ?? "",
      categoryId: r.category_id,
      imageUrl: r.primary_image ?? "/images/products/placeholder.svg",
      sellingUnit: r.unit_label,
      quantity: qty,
      quantityIncrement: Number(r.quantity_increment),
      minPurchaseQty: minQty,
      maxPurchaseQty: maxQty,
      unitPriceCents,
      regularPriceCents,
      lineSubtotalCents,
      taxRateBps,
      lineTaxCents: 0, // computed after discount allocation
      weightKg,
      availableStock,
      deliveryEligible: r.delivery_eligible,
      pickupEligible: r.pickup_eligible,
      isHeavyOversized: r.is_heavy_oversized,
      priceChanged,
      stockIssue,
    });
  }

  // Validate coupon / promotion server-side (single promotion only — no invalid stacking)
  let discountCents = 0;
  let appliedPromotion: CartPricingSummary["appliedPromotion"] = null;
  let couponError: string | null = null;

  if (cart?.coupon_code && items.length > 0) {
    const promo = await queryOne<{
      id: string;
      name: string;
      code: string;
      scope: "order" | "category" | "product";
      discount_type: "percentage" | "fixed";
      discount_value: number;
      eligible_category_id: string | null;
      eligible_product_id: string | null;
      min_order_cents: string;
      max_discount_cents: string | null;
      usage_limit: number | null;
      usage_count: number;
      starts_at: Date | null;
      ends_at: Date | null;
      is_active: boolean;
    }>(`SELECT * FROM promotions WHERE UPPER(code) = UPPER($1)`, [cart.coupon_code]);

    const now = new Date();
    if (!promo || !promo.is_active) {
      couponError = "Coupon code is invalid or inactive.";
    } else if (promo.starts_at && promo.starts_at > now) {
      couponError = "This promotion has not started yet.";
    } else if (promo.ends_at && promo.ends_at < now) {
      couponError = "This coupon has expired.";
    } else if (promo.usage_limit != null && promo.usage_count >= promo.usage_limit) {
      couponError = "This coupon has reached its usage limit.";
    } else if (subtotalCents < Number(promo.min_order_cents)) {
      couponError = `Minimum order of J$${(Number(promo.min_order_cents) / 100).toLocaleString("en-JM", { minimumFractionDigits: 2 })} required for ${promo.code}.`;
    } else {
      let eligibleSubtotal = 0;
      if (promo.scope === "order") {
        eligibleSubtotal = subtotalCents;
      } else if (promo.scope === "category") {
        eligibleSubtotal = items
          .filter((i) => i.categoryId === promo.eligible_category_id)
          .reduce((sum, i) => sum + i.lineSubtotalCents, 0);
      } else if (promo.scope === "product") {
        eligibleSubtotal = items
          .filter((i) => i.productId === promo.eligible_product_id)
          .reduce((sum, i) => sum + i.lineSubtotalCents, 0);
      }

      if (eligibleSubtotal <= 0) {
        couponError = `Coupon ${promo.code} does not apply to items currently in your cart.`;
      } else {
        const maxCap = promo.max_discount_cents != null ? Number(promo.max_discount_cents) : null;
        if (promo.discount_type === "percentage") {
          discountCents = calculatePercentDiscountCents(eligibleSubtotal, promo.discount_value, maxCap);
        } else {
          discountCents = Math.min(promo.discount_value, eligibleSubtotal, maxCap ?? eligibleSubtotal);
        }
        appliedPromotion = {
          id: promo.id,
          name: promo.name,
          code: promo.code,
          discountCents,
        };
      }
    }

    if (couponError) {
      notices.push(couponError);
    }
  }

  // Allocate discount proportionally across items for accurate per-line GCT
  let totalTaxCents = 0;
  let remainingDiscount = discountCents;
  for (let idx = 0; idx < items.length; idx++) {
    const item = items[idx];
    const lineDiscount =
      subtotalCents > 0
        ? idx === items.length - 1
          ? remainingDiscount
          : Math.round((item.lineSubtotalCents / subtotalCents) * discountCents)
        : 0;
    remainingDiscount = Math.max(0, remainingDiscount - lineDiscount);
    const netLine = clampNonNegative(item.lineSubtotalCents - lineDiscount);
    item.lineTaxCents = calculateTaxCents(netLine, item.taxRateBps, taxConfig.taxInclusivePricing);
    totalTaxCents += item.lineTaxCents;
  }

  const subtotalAfterDiscountCents = clampNonNegative(subtotalCents - discountCents);

  // Delivery quote if fulfilment method provided
  let deliveryQuote: DeliveryQuote | null = null;
  let deliveryFeeCents = 0;
  if (params.fulfilmentMethod) {
    deliveryQuote = await calculateDeliveryQuote({
      fulfilmentMethod: params.fulfilmentMethod,
      parish: params.parish,
      community: params.community,
      subtotalAfterDiscountCents,
      totalWeightKg,
      hasHeavyItems,
      allDeliveryEligible,
    });
    if (deliveryQuote.eligible) {
      deliveryFeeCents = deliveryQuote.feeCents;
      if (taxConfig.taxDeliveryFee && deliveryFeeCents > 0) {
        totalTaxCents += calculateTaxCents(
          deliveryFeeCents,
          taxConfig.gctRatePercent * 100,
          taxConfig.taxInclusivePricing
        );
      }
    }
  }

  const totalCents = taxConfig.taxInclusivePricing
    ? clampNonNegative(subtotalAfterDiscountCents + deliveryFeeCents)
    : clampNonNegative(subtotalAfterDiscountCents + totalTaxCents + deliveryFeeCents);

  const canCheckout =
    items.length > 0 &&
    !hasBlockingIssue &&
    (deliveryQuote == null || deliveryQuote.eligible);

  return {
    items,
    subtotalCents,
    discountCents,
    appliedPromotion,
    couponError,
    taxCents: totalTaxCents,
    taxInclusive: taxConfig.taxInclusivePricing,
    deliveryQuote,
    deliveryFeeCents,
    totalCents,
    totalWeightKg: Math.round(totalWeightKg * 100) / 100,
    hasHeavyItems,
    notices,
    canCheckout,
  };
}
