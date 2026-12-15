import { query, queryOne } from "./db";

export interface BusinessProfileSettings {
  storeName: string;
  legalName: string;
  tagline: string;
  logoUrl?: string;
  trn: string;
  gctNumber: string;
  phone: string;
  email: string;
  address: string;
  openingHours: string;
  pickupInstructions: string;
  announcementText: string;
  announcementEnabled: boolean;
  brandPrimaryColor: string;
  brandAccentColor: string;
  socialLinks: {
    facebook?: string;
    instagram?: string;
  };
}

export interface TaxConfigSettings {
  taxInclusivePricing: boolean;
  defaultTaxCode: string;
  gctRatePercent: number;
  taxDeliveryFee: boolean;
}

export interface PaymentConfigSettings {
  enabledMethods: {
    card: boolean;
    bank_transfer: boolean;
    pay_on_pickup: boolean;
    cash_on_delivery: boolean;
  };
  bankTransferInstructions: {
    bankName: string;
    branch: string;
    accountName: string;
    accountNumber: string;
    accountType: string;
    notes: string;
  };
  reservationExpiryMinutes: number;
}

export interface HomepageSectionConfig {
  key: string;
  label: string;
  enabled: boolean;
  order: number;
}

export interface AnalyticsConfigSettings {
  googleAnalyticsId: string;
  metaPixelId: string;
  requireCookieConsent: boolean;
}

export interface AllStoreSettings {
  business_profile: BusinessProfileSettings;
  tax_config: TaxConfigSettings;
  payment_config: PaymentConfigSettings;
  homepage_sections: HomepageSectionConfig[];
  analytics_config: AnalyticsConfigSettings;
}

const FALLBACK_SETTINGS: AllStoreSettings = {
  business_profile: {
    storeName: "Island Builders Hardware",
    legalName: "Island Builders Hardware & Supply Ltd.",
    tagline: "Jamaica's Trusted Hardware & Building Materials Store",
    trn: "001-842-910",
    gctNumber: "GCT-001842910-001",
    phone: "+1 (876) 923-4810",
    email: "sales@islandbuildersja.com",
    address: "142 Spanish Town Road, Kingston 11, Jamaica",
    openingHours: "Mon–Fri: 7:30 AM – 5:00 PM | Sat: 8:00 AM – 3:00 PM | Sun: Closed",
    pickupInstructions: "Proceed to the Online Order Pickup Counter at Gate B with your order number and valid photo ID.",
    announcementText: "Free Kingston & St. Andrew standard delivery on orders over J$35,000",
    announcementEnabled: true,
    brandPrimaryColor: "#0F172A",
    brandAccentColor: "#D97706",
    socialLinks: {},
  },
  tax_config: {
    taxInclusivePricing: false,
    defaultTaxCode: "GCT_STANDARD",
    gctRatePercent: 15,
    taxDeliveryFee: true,
  },
  payment_config: {
    enabledMethods: {
      card: true,
      bank_transfer: true,
      pay_on_pickup: true,
      cash_on_delivery: false,
    },
    bankTransferInstructions: {
      bankName: "National Commercial Bank Jamaica (NCB)",
      branch: "Half Way Tree Branch",
      accountName: "Island Builders Hardware & Supply Ltd.",
      accountNumber: "304-558-219",
      accountType: "JMD Chequing",
      notes: "Include your Order Number as the transfer reference.",
    },
    reservationExpiryMinutes: 30,
  },
  homepage_sections: [
    { key: "hero", label: "Hero Promotional Banner", enabled: true, order: 1 },
    { key: "categories", label: "Shop by Category", enabled: true, order: 2 },
    { key: "featured", label: "Featured Products", enabled: true, order: 3 },
    { key: "specials", label: "Current Specials", enabled: true, order: 4 },
    { key: "popular", label: "Popular Products", enabled: true, order: 5 },
    { key: "new_arrivals", label: "New Arrivals", enabled: true, order: 6 },
    { key: "brands", label: "Featured Brands", enabled: true, order: 7 },
    { key: "trust", label: "Delivery, Pickup & Secure Payment Info", enabled: true, order: 8 },
    { key: "location", label: "Store Location & Contact", enabled: true, order: 9 },
  ],
  analytics_config: {
    googleAnalyticsId: "",
    metaPixelId: "",
    requireCookieConsent: true,
  },
};

export async function getSetting<K extends keyof AllStoreSettings>(
  key: K
): Promise<AllStoreSettings[K]> {
  const row = await queryOne<{ value_json: AllStoreSettings[K] }>(
    "SELECT value_json FROM store_settings WHERE key = $1",
    [key]
  );
  return row?.value_json ?? FALLBACK_SETTINGS[key];
}

export async function getAllSettings(): Promise<AllStoreSettings> {
  const res = await query<{ key: string; value_json: unknown }>(
    "SELECT key, value_json FROM store_settings"
  );
  const merged = { ...FALLBACK_SETTINGS } as Record<string, unknown>;
  for (const r of res.rows) {
    merged[r.key] = r.value_json;
  }
  return merged as unknown as AllStoreSettings;
}

export async function updateSetting<K extends keyof AllStoreSettings>(
  key: K,
  value: AllStoreSettings[K],
  userId?: string | null
): Promise<void> {
  await query(
    `INSERT INTO store_settings (key, value_json, updated_by, updated_at)
     VALUES ($1, $2::jsonb, $3, NOW())
     ON CONFLICT (key) DO UPDATE SET value_json = EXCLUDED.value_json, updated_by = EXCLUDED.updated_by, updated_at = NOW()`,
    [key, JSON.stringify(value), userId ?? null]
  );
}
