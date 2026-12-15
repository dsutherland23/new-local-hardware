import fs from "fs";
import path from "path";
import { pool } from "../src/lib/db";
import { hashPassword } from "../src/lib/password";

function ensureProductSvg(slug: string, title: string, category: string, accent: string, sku: string): string {
  const dir = path.join(process.cwd(), "public", "images", "products");
  fs.mkdirSync(dir, { recursive: true });
  const filename = `${slug}.svg`;
  const filePath = path.join(dir, filename);

  const safeTitle = title.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const safeCat = category.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  // Word-aware wrap (never splits mid-word), max 2 lines of ~30 chars with ellipsis
  const wrapped: string[] = [""];
  for (const word of safeTitle.split(" ")) {
    const cur = wrapped[wrapped.length - 1];
    if ((cur + " " + word).trim().length <= 30) wrapped[wrapped.length - 1] = (cur + " " + word).trim();
    else wrapped.push(word);
  }
  const lines = [wrapped[0], wrapped.length > 2 ? `${wrapped[1]} …` : (wrapped[1] ?? "")];

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600" role="img" aria-label="${safeTitle}">
  <rect width="800" height="600" fill="#F8FAFC"/>
  <rect x="28" y="28" width="744" height="544" rx="16" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="2"/>
  <rect x="28" y="28" width="744" height="10" rx="5" fill="${accent}"/>
  <g transform="translate(300, 145)">
    <rect x="0" y="0" width="200" height="200" rx="24" fill="${accent}" fill-opacity="0.12" stroke="${accent}" stroke-width="3"/>
    <path d="M55 135 L100 60 L145 135 Z" fill="none" stroke="${accent}" stroke-width="6" stroke-linejoin="round"/>
    <rect x="78" y="108" width="44" height="34" rx="4" fill="${accent}" fill-opacity="0.25" stroke="${accent}" stroke-width="4"/>
    <circle cx="100" cy="84" r="7" fill="${accent}"/>
  </g>
  <text x="400" y="395" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="18" font-weight="700" fill="${accent}" letter-spacing="1.5">${safeCat.toUpperCase()}</text>
  <text x="400" y="438" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="28" font-weight="700" fill="#0F172A">${lines[0]}</text>
  ${lines[1] ? `<text x="400" y="474" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="24" font-weight="600" fill="#334155">${lines[1]}</text>` : ""}
  <text x="400" y="528" text-anchor="middle" font-family="ui-monospace, monospace" font-size="16" fill="#64748B">SKU: ${sku}</text>
</svg>`;

  if (!fs.existsSync(filePath)) {
    fs.writeFileSync(filePath, svg, "utf8");
  }
  return `/images/products/${filename}`;
}

async function seed() {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // 1. Roles
    const roles = [
      { code: "customer", name: "Registered Customer", description: "Standard storefront customer account" },
      { code: "sales_fulfilment_staff", name: "Sales & Fulfilment Staff", description: "Order preparation, dispatch, and pickup fulfilment" },
      { code: "store_manager", name: "Store Manager", description: "Catalogue, inventory, orders, customers, promotions, content, and reports" },
      { code: "super_admin", name: "Super Administrator", description: "Full system, financial, staff, and security administration" },
    ];
    const roleMap = new Map<string, string>();
    for (const r of roles) {
      const res = await client.query<{ id: string }>(
        `INSERT INTO roles (code, name, description)
         VALUES ($1, $2, $3)
         ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name
         RETURNING id`,
        [r.code, r.name, r.description]
      );
      roleMap.set(r.code, res.rows[0].id);
    }

    // 2. Demo Users (Super Admin, Store Manager, Fulfilment Staff, Customer)
    const users = [
      { email: "admin@islandbuildersja.com", password: "Admin1234!", first: "Devon", last: "Campbell", phone: "876-555-0101", role: "super_admin" },
      { email: "manager@islandbuildersja.com", password: "Manager1234!", first: "Simone", last: "Clarke", phone: "876-555-0102", role: "store_manager" },
      { email: "staff@islandbuildersja.com", password: "Staff1234!", first: "Andre", last: "Williams", phone: "876-555-0103", role: "sales_fulfilment_staff" },
      { email: "marcus.brown@example.com", password: "Customer1234!", first: "Marcus", last: "Brown", phone: "876-555-0199", role: "customer" },
    ];
    const userMap = new Map<string, string>();
    for (const u of users) {
      const res = await client.query<{ id: string }>(
        `INSERT INTO profiles (email, password_hash, first_name, last_name, phone, email_verified)
         VALUES ($1, $2, $3, $4, $5, TRUE)
         ON CONFLICT (email) DO UPDATE SET first_name = EXCLUDED.first_name
         RETURNING id`,
        [u.email, hashPassword(u.password), u.first, u.last, u.phone]
      );
      const userId = res.rows[0].id;
      userMap.set(u.email, userId);
      await client.query(
        `INSERT INTO user_roles (user_id, role_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [userId, roleMap.get(u.role)!]
      );
    }

    // Saved customer address for Marcus Brown
    const customerId = userMap.get("marcus.brown@example.com")!;
    const existingAddr = await client.query("SELECT id FROM customer_addresses WHERE user_id = $1 LIMIT 1", [customerId]);
    if (existingAddr.rowCount === 0) {
      await client.query(
        `INSERT INTO customer_addresses
         (user_id, label, recipient_name, recipient_phone, street_address, community, town, parish, landmark, delivery_instructions, is_default)
         VALUES ($1, 'Home', 'Marcus Brown', '876-555-0199', '14 Barbican Terrace', 'Barbican', 'Kingston 6', 'St. Andrew', 'Near Barbican Square', 'Call 15 minutes before arrival', TRUE)`,
        [customerId]
      );
    }

    // 3. Selling Units (all 12 from Section 9.3)
    const units = [
      { code: "each", label: "Each", plural: "Each", fractional: false, inc: 1 },
      { code: "bag", label: "Bag", plural: "Bags", fractional: false, inc: 1 },
      { code: "box", label: "Box", plural: "Boxes", fractional: false, inc: 1 },
      { code: "pack", label: "Pack", plural: "Packs", fractional: false, inc: 1 },
      { code: "foot", label: "Foot", plural: "Feet", fractional: true, inc: 0.5 },
      { code: "length", label: "Length", plural: "Lengths", fractional: false, inc: 1 },
      { code: "sheet", label: "Sheet", plural: "Sheets", fractional: false, inc: 1 },
      { code: "pound", label: "Pound", plural: "Pounds", fractional: true, inc: 0.5 },
      { code: "gallon", label: "Gallon", plural: "Gallons", fractional: false, inc: 1 },
      { code: "bucket", label: "Bucket", plural: "Buckets", fractional: false, inc: 1 },
      { code: "roll", label: "Roll", plural: "Rolls", fractional: false, inc: 1 },
      { code: "cubic_yard", label: "Cubic Yard", plural: "Cubic Yards", fractional: true, inc: 0.5 },
    ];
    const unitMap = new Map<string, string>();
    for (const u of units) {
      const res = await client.query<{ id: string }>(
        `INSERT INTO selling_units (code, label, plural_label, allow_fractional, default_increment)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (code) DO UPDATE SET label = EXCLUDED.label
         RETURNING id`,
        [u.code, u.label, u.plural, u.fractional, u.inc]
      );
      unitMap.set(u.code, res.rows[0].id);
    }

    // 4. Tax Rates (Jamaica GCT 15% + Exempt)
    const taxRates = [
      { code: "GCT_STANDARD", name: "Standard GCT (15%)", rateBps: 1500, isExempt: false, isDefault: true, appliesToDelivery: true },
      { code: "GCT_EXEMPT", name: "GCT Exempt (0%)", rateBps: 0, isExempt: true, isDefault: false, appliesToDelivery: false },
    ];
    const taxMap = new Map<string, string>();
    for (const t of taxRates) {
      const res = await client.query<{ id: string }>(
        `INSERT INTO tax_rates (code, name, rate_bps, is_exempt, is_default, applies_to_delivery)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name
         RETURNING id`,
        [t.code, t.name, t.rateBps, t.isExempt, t.isDefault, t.appliesToDelivery]
      );
      taxMap.set(t.code, res.rows[0].id);
    }

    // 5. All 14 Jamaican Parishes (Section 15.2)
    const parishes = [
      { parish: "Kingston", supported: true, fee: 180000, freeThreshold: 3500000, minOrder: 250000, maxWeight: 500, days: "Same day or next business day", heavy: true, heavyFee: 450000, notes: "Full island-hub coverage across Downtown, New Kingston, and Half Way Tree." },
      { parish: "St. Andrew", supported: true, fee: 200000, freeThreshold: 3500000, minOrder: 250000, maxWeight: 500, days: "1–2 business days", heavy: true, heavyFee: 500000, notes: "Includes Liguanea, Constant Spring, Barbican, Papine, and Red Hills." },
      { parish: "St. Catherine", supported: true, fee: 280000, freeThreshold: 4500000, minOrder: 300000, maxWeight: 500, days: "1–2 business days", heavy: true, heavyFee: 650000, notes: "Portmore, Spanish Town, Old Harbour, and Linstead." },
      { parish: "Clarendon", supported: true, fee: 420000, freeThreshold: 6000000, minOrder: 500000, maxWeight: 350, days: "2–3 business days", heavy: true, heavyFee: 950000, notes: "May Pen and major town centres." },
      { parish: "Manchester", supported: true, fee: 480000, freeThreshold: 6500000, minOrder: 500000, maxWeight: 300, days: "2–3 business days", heavy: false, heavyFee: null, notes: "Mandeville and Christiana corridor." },
      { parish: "St. Elizabeth", supported: true, fee: 550000, freeThreshold: null, minOrder: 750000, maxWeight: 250, days: "3–4 business days", heavy: false, heavyFee: null, notes: "Santa Cruz, Black River, and Junction." },
      { parish: "Westmoreland", supported: true, fee: 650000, freeThreshold: null, minOrder: 1000000, maxWeight: 200, days: "3–5 business days", heavy: false, heavyFee: null, notes: "Savanna-la-Mar and Negril main road." },
      { parish: "Hanover", supported: false, fee: 0, freeThreshold: null, minOrder: 0, maxWeight: null, days: "Pickup only", heavy: false, heavyFee: null, notes: "Direct store delivery to Hanover is currently unavailable. Please choose in-store pickup or contact us." },
      { parish: "St. James", supported: true, fee: 580000, freeThreshold: 7500000, minOrder: 750000, maxWeight: 250, days: "2–4 business days", heavy: false, heavyFee: null, notes: "Montego Bay and surrounding commercial districts." },
      { parish: "Trelawny", supported: true, fee: 520000, freeThreshold: null, minOrder: 750000, maxWeight: 250, days: "3–4 business days", heavy: false, heavyFee: null, notes: "Falmouth and Duncans corridor." },
      { parish: "St. Ann", supported: true, fee: 450000, freeThreshold: 6000000, minOrder: 500000, maxWeight: 350, days: "2–3 business days", heavy: true, heavyFee: 950000, notes: "Ocho Rios, St. Ann's Bay, and Brown's Town." },
      { parish: "St. Mary", supported: true, fee: 420000, freeThreshold: 6000000, minOrder: 500000, maxWeight: 300, days: "2–3 business days", heavy: false, heavyFee: null, notes: "Port Maria, Annotto Bay, and Highgate." },
      { parish: "Portland", supported: false, fee: 0, freeThreshold: null, minOrder: 0, maxWeight: null, days: "Pickup only", heavy: false, heavyFee: null, notes: "Direct delivery to Portland is currently scheduled by request only. Please select in-store pickup or contact us." },
      { parish: "St. Thomas", supported: true, fee: 350000, freeThreshold: 5000000, minOrder: 400000, maxWeight: 400, days: "2–3 business days", heavy: true, heavyFee: 750000, notes: "Yallahs and Morant Bay main highway." },
    ];
    const zoneMap = new Map<string, string>();
    for (const p of parishes) {
      const res = await client.query<{ id: string }>(
        `INSERT INTO delivery_zones
         (parish, is_supported, base_fee_cents, free_delivery_threshold_cents, min_order_cents, max_weight_kg, estimated_days_text, heavy_item_supported, heavy_item_fee_cents, notes)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         ON CONFLICT (parish) DO UPDATE SET base_fee_cents = EXCLUDED.base_fee_cents
         RETURNING id`,
        [p.parish, p.supported, p.fee, p.freeThreshold, p.minOrder, p.maxWeight, p.days, p.heavy, p.heavyFee, p.notes]
      );
      zoneMap.set(p.parish, res.rows[0].id);
    }

    // Community-specific rates
    const communityRates = [
      { parish: "St. Catherine", community: "Portmore", fee: 220000 },
      { parish: "St. Catherine", community: "Spanish Town", fee: 260000 },
      { parish: "St. Catherine", community: "Old Harbour", fee: 340000 },
      { parish: "St. Andrew", community: "Red Hills", fee: 260000 },
      { parish: "St. Andrew", community: "Stony Hill", fee: 280000 },
    ];
    for (const cr of communityRates) {
      await client.query(
        `INSERT INTO delivery_rates (zone_id, community_name, fee_cents, is_active)
         VALUES ($1, $2, $3, TRUE) ON CONFLICT (zone_id, community_name) DO NOTHING`,
        [zoneMap.get(cr.parish)!, cr.community, cr.fee]
      );
    }

    // 6. All 10 Proposed Departments & Subcategories (Section 8 — strictly NO Tiles & Flooring)
    const departments = [
      {
        name: "Building Materials", slug: "building-materials", featured: true, accent: "#475569",
        desc: "Portland cement, concrete blocks, steel reinforcement, aggregates, and masonry supplies.",
        subs: ["Cement", "Concrete Blocks", "Steel Reinforcement", "Sand", "Gravel", "Concrete Accessories"],
      },
      {
        name: "Lumber and Plywood", slug: "lumber-and-plywood", featured: true, accent: "#92400E",
        desc: "Pressure-treated pine, framing lumber, marine and CDX plywood, and timber accessories.",
        subs: ["Treated Lumber", "Untreated Lumber", "Plywood", "Boards", "Timber Accessories"],
      },
      {
        name: "Roofing Supplies", slug: "roofing-supplies", featured: true, accent: "#1E40AF",
        desc: "Galvanized zinc sheets, pre-painted roofing panels, fasteners, flashing, and roof sealants.",
        subs: ["Zinc Sheets", "Roofing Sheets", "Roofing Screws", "Flashing", "Sealants", "Roofing Accessories"],
      },
      {
        name: "Tools and Equipment", slug: "tools-and-equipment", featured: true, accent: "#D97706",
        desc: "Cordless power drills, angle grinders, circular saws, hand tools, and measuring equipment.",
        subs: ["Power Drills", "Grinders", "Saws", "Hand Tools", "Measuring Tools", "Tool Accessories"],
      },
      {
        name: "Plumbing", slug: "plumbing", featured: true, accent: "#0369A1",
        desc: "Schedule 40 PVC pipes, fittings, faucets, water pumps, storage tanks, and brass valves.",
        subs: ["PVC Pipes", "Pipe Fittings", "Faucets", "Water Pumps", "Water Tanks", "Valves", "Plumbing Accessories"],
      },
      {
        name: "Electrical", slug: "electrical", featured: true, accent: "#B45309",
        desc: "THHN building wire, switches, outlets, breaker panels, LED lighting, and PVC conduits.",
        subs: ["Electrical Wires", "Switches", "Outlets", "Circuit Breakers", "Lighting", "Conduits", "Electrical Accessories"],
      },
      {
        name: "Paint and Accessories", slug: "paint-and-accessories", featured: true, accent: "#0F766E",
        desc: "Tropical-grade interior & exterior emulsion paints, primers, brushes, rollers, and thinners.",
        subs: ["Interior Paint", "Exterior Paint", "Primers", "Paint Brushes", "Rollers", "Thinners", "Sealants"],
      },
      {
        name: "Doors and Windows", slug: "doors-and-windows", featured: false, accent: "#374151",
        desc: "Exterior security doors, interior doors, windows, deadbolts, hinges, and lever handles.",
        subs: ["Doors", "Windows", "Locks", "Hinges", "Handles", "Door Accessories"],
      },
      {
        name: "General Hardware", slug: "general-hardware", featured: false, accent: "#334155",
        desc: "Common nails, wood screws, anchor bolts, construction adhesives, chains, and ropes.",
        subs: ["Nails", "Screws", "Nuts", "Bolts", "Fasteners", "Adhesives", "Chains", "Ropes"],
      },
      {
        name: "Safety Equipment", slug: "safety-equipment", featured: false, accent: "#C2410C",
        desc: "Work gloves, ANSI safety glasses, hard hats, steel-toe boots, and jobsite PPE.",
        subs: ["Gloves", "Safety Glasses", "Helmets", "Safety Footwear", "Protective Equipment"],
      },
    ];

    const catMap = new Map<string, string>();
    const subMap = new Map<string, string>();

    for (let i = 0; i < departments.length; i++) {
      const dept = departments[i];
      const res = await client.query<{ id: string }>(
        `INSERT INTO categories (parent_id, name, slug, description, display_order, is_visible, is_featured)
         VALUES (NULL, $1, $2, $3, $4, TRUE, $5)
         ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description
         RETURNING id`,
        [dept.name, dept.slug, dept.desc, i + 1, dept.featured]
      );
      const deptId = res.rows[0].id;
      catMap.set(dept.slug, deptId);

      for (let j = 0; j < dept.subs.length; j++) {
        const subName = dept.subs[j];
        const subSlug = `${dept.slug}-${subName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
        const subRes = await client.query<{ id: string }>(
          `INSERT INTO categories (parent_id, name, slug, description, display_order, is_visible, is_featured)
           VALUES ($1, $2, $3, $4, $5, TRUE, FALSE)
           ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name
           RETURNING id`,
          [deptId, subName, subSlug, `${subName} in ${dept.name}`, j + 1]
        );
        subMap.set(`${dept.slug}:${subName}`, subRes.rows[0].id);
      }
    }

    // 7. Brands
    const brandNames = [
      { name: "Carib Cement", slug: "carib-cement", featured: true },
      { name: "DeWalt", slug: "dewalt", featured: true },
      { name: "Makita", slug: "makita", featured: true },
      { name: "Stanley", slug: "stanley", featured: true },
      { name: "Berger Paints", slug: "berger-paints", featured: true },
      { name: "Sherwin-Williams", slug: "sherwin-williams", featured: true },
      { name: "Schneider Electric", slug: "schneider-electric", featured: true },
      { name: "Yale", slug: "yale", featured: true },
      { name: "Truper", slug: "truper", featured: false },
      { name: "K-Pipe Jamaica", slug: "k-pipe-jamaica", featured: false },
      { name: "Tank-Weld", slug: "tank-weld", featured: true },
      { name: "3M Safety", slug: "3m-safety", featured: false },
    ];
    const brandMap = new Map<string, string>();
    for (const b of brandNames) {
      const res = await client.query<{ id: string }>(
        `INSERT INTO brands (name, slug, is_featured, is_active)
         VALUES ($1, $2, $3, TRUE)
         ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name
         RETURNING id`,
        [b.name, b.slug, b.featured]
      );
      brandMap.set(b.slug, res.rows[0].id);
    }

    // 8. Products (Simple + Variable + Heavy/Oversized across all 10 departments)
    type SeedProduct = {
      name: string;
      slug: string;
      sku: string;
      cat: string;
      sub: string;
      brand: string;
      type: "simple" | "variable";
      unit: string;
      inc?: number;
      minQty?: number;
      maxQty?: number | null;
      price: number; // JMD cents
      sale?: number | null;
      cost: number;
      tax: "GCT_STANDARD" | "GCT_EXEMPT";
      weightKg: number;
      heavy?: boolean;
      featured?: boolean;
      isNew?: boolean;
      popularity?: number;
      stock?: number;
      lowStock?: number;
      accent: string;
      shortDesc: string;
      fullDesc: string;
      warranty?: string;
      keywords?: string;
      specs: [string, string][];
      variants?: {
        sku: string;
        title: string;
        options: Record<string, string>;
        price: number;
        sale?: number | null;
        cost: number;
        weightKg: number;
        stock: number;
      }[];
    };

    const productsData: SeedProduct[] = [
      {
        name: "Carib Cement Plus Ordinary Portland Cement (42.5 kg)",
        slug: "carib-cement-plus-42-5kg",
        sku: "BM-CEM-001",
        cat: "building-materials",
        sub: "Cement",
        brand: "carib-cement",
        type: "simple",
        unit: "bag",
        price: 245000,
        sale: null,
        cost: 205000,
        tax: "GCT_STANDARD",
        weightKg: 42.5,
        featured: true,
        popularity: 180,
        stock: 420,
        lowStock: 50,
        accent: "#475569",
        shortDesc: "High-strength general purpose Portland cement trusted for concrete, block laying, and plastering across Jamaica.",
        fullDesc: "Carib Cement Plus 42.5 kg is formulated for structural concrete, foundations, blockwork, rendering, and general masonry. Manufactured in Jamaica to JS/ASTM C1157 standards.",
        keywords: "cement portland masonry concrete bag carib",
        specs: [["Weight", "42.5 kg"], ["Standard", "ASTM C1157 Type GU"], ["Application", "Structural concrete, mortar, rendering"]],
      },
      {
        name: "6-Inch Hollow Concrete Building Block",
        slug: "6-inch-hollow-concrete-block",
        sku: "BM-BLK-006",
        cat: "building-materials",
        sub: "Concrete Blocks",
        brand: "tank-weld",
        type: "simple",
        unit: "each",
        minQty: 10,
        price: 22500,
        sale: null,
        cost: 17500,
        tax: "GCT_STANDARD",
        weightKg: 15.5,
        heavy: true,
        featured: false,
        popularity: 150,
        stock: 1200,
        lowStock: 100,
        accent: "#64748B",
        shortDesc: "Standard 6-inch structural hollow concrete block for exterior and load-bearing walls.",
        fullDesc: "Machine-pressed 6-inch concrete blocks delivering consistent compressive strength and clean edges for residential and commercial wall construction. Heavy item—eligible for flatbed delivery in supported parishes or yard pickup.",
        keywords: "block concrete masonry 6 inch wall",
        specs: [["Nominal Size", "6\" × 8\" × 16\""], ["Weight", "15.5 kg"], ["Minimum Order", "10 blocks"]],
      },
      {
        name: "1/2-Inch Deformed Steel Rebar (30 ft Length)",
        slug: "half-inch-deformed-steel-rebar-30ft",
        sku: "BM-STL-012",
        cat: "building-materials",
        sub: "Steel Reinforcement",
        brand: "tank-weld",
        type: "simple",
        unit: "length",
        price: 295000,
        sale: 279000,
        cost: 235000,
        tax: "GCT_STANDARD",
        weightKg: 9.2,
        heavy: true,
        featured: true,
        popularity: 120,
        stock: 185,
        lowStock: 25,
        accent: "#334155",
        shortDesc: "Grade 60 ribbed deformed steel reinforcement bar for columns, beams, and concrete slabs.",
        fullDesc: "High-tensile Grade 60 1/2-inch (12mm) deformed steel bar in 30-foot commercial lengths. Ideal for reinforced concrete footings, columns, lintels, and slabs.",
        keywords: "steel rebar reinforcement 1/2 inch 12mm iron",
        specs: [["Diameter", "1/2 in (12 mm)"], ["Length", "30 ft"], ["Grade", "ASTM A615 Grade 60"]],
      },
      {
        name: "Washed River Sand (Construction Grade)",
        slug: "washed-river-sand-cubic-yard",
        sku: "BM-SND-001",
        cat: "building-materials",
        sub: "Sand",
        brand: "tank-weld",
        type: "simple",
        unit: "cubic_yard",
        inc: 0.5,
        minQty: 1,
        price: 1150000,
        sale: null,
        cost: 880000,
        tax: "GCT_STANDARD",
        weightKg: 1150,
        heavy: true,
        popularity: 95,
        stock: 40,
        lowStock: 8,
        accent: "#78716C",
        shortDesc: "Clean washed river sand sold by the cubic yard for concrete mixing and plastering.",
        fullDesc: "Screened, washed river sand free of silt and clay, ideal for concrete batches, block mortar, and smooth wall rendering. Sold in 0.5 cubic yard increments.",
        keywords: "sand river aggregate plastering concrete",
        specs: [["Selling Unit", "Cubic Yard (0.5 yd increments)"], ["Type", "Washed River Sand"], ["Delivery", "Dump truck / Heavy delivery"]],
      },
      {
        name: "Pressure-Treated Southern Yellow Pine Lumber",
        slug: "pressure-treated-pine-lumber",
        sku: "LP-TRL-100",
        cat: "lumber-and-plywood",
        sub: "Treated Lumber",
        brand: "tank-weld",
        type: "variable",
        unit: "length",
        price: 285000,
        sale: null,
        cost: 220000,
        tax: "GCT_STANDARD",
        weightKg: 11,
        heavy: true,
        featured: true,
        popularity: 140,
        accent: "#92400E",
        shortDesc: "Kiln-dried pressure-treated pine lumber resistant to termites and tropical moisture.",
        fullDesc: "Structural #2 Southern Yellow Pine treated for above-ground and exterior tropical exposure. Select your framing dimension and length below.",
        keywords: "lumber wood pine treated 2x4 2x6 framing roof",
        specs: [["Species", "Southern Yellow Pine #2"], ["Treatment", "MCQ Pressure Treated"], ["Usage", "Roof framing, decking, exterior carpentry"]],
        variants: [
          { sku: "LP-TRL-2412", title: "2\" × 4\" × 12 ft", options: { Dimension: "2×4", Length: "12 ft" }, price: 285000, sale: null, cost: 220000, weightKg: 9.5, stock: 160 },
          { sku: "LP-TRL-2416", title: "2\" × 4\" × 16 ft", options: { Dimension: "2×4", Length: "16 ft" }, price: 375000, sale: 355000, cost: 290000, weightKg: 12.8, stock: 110 },
          { sku: "LP-TRL-2616", title: "2\" × 6\" × 16 ft", options: { Dimension: "2×6", Length: "16 ft" }, price: 565000, sale: null, cost: 440000, weightKg: 19.0, stock: 64 },
        ],
      },
      {
        name: "3/4-Inch CDX Structural Plywood Sheet (4 ft × 8 ft)",
        slug: "three-quarter-cdx-plywood-4x8",
        sku: "LP-PLY-075",
        cat: "lumber-and-plywood",
        sub: "Plywood",
        brand: "tank-weld",
        type: "simple",
        unit: "sheet",
        price: 1085000,
        sale: 995000,
        cost: 860000,
        tax: "GCT_STANDARD",
        weightKg: 26,
        featured: true,
        popularity: 112,
        stock: 75,
        lowStock: 12,
        accent: "#B45309",
        shortDesc: "Exterior-glue 3/4-inch CDX plywood sheet for concrete formwork, roof sheathing, and subfloors.",
        fullDesc: "Full 4 ft × 8 ft 5-ply CDX structural plywood bonded with moisture-resistant exterior adhesive for decking, formwork, and carpentry.",
        keywords: "plywood sheet 4x8 3/4 cdx plyboard",
        specs: [["Dimensions", "4 ft × 8 ft"], ["Thickness", "3/4 in (18 mm)"], ["Grade", "CDX Exterior Glue"]],
      },
      {
        name: "26-Gauge Galvanized Corrugated Zinc Roofing Sheet",
        slug: "26-gauge-galvanized-zinc-roofing-sheet",
        sku: "RF-ZNC-026",
        cat: "roofing-supplies",
        sub: "Zinc Sheets",
        brand: "tank-weld",
        type: "variable",
        unit: "sheet",
        price: 345000,
        sale: null,
        cost: 275000,
        tax: "GCT_STANDARD",
        weightKg: 8.5,
        heavy: true,
        featured: true,
        popularity: 132,
        accent: "#1E40AF",
        shortDesc: "Heavy-duty 26-gauge galvanized corrugated zinc sheets engineered for hurricane-grade roofing.",
        fullDesc: "Corrosion-resistant hot-dip galvanized corrugated zinc sheets with 32-inch coverage width. Available in 8 ft, 10 ft, and 12 ft lengths.",
        keywords: "zinc roofing sheet galvanized corrugated roof",
        specs: [["Gauge", "26G"], ["Width", "32 in (approx. 28 in net coverage)"], ["Finish", "Hot-dip Galvanized"]],
        variants: [
          { sku: "RF-ZNC-2608", title: "8 ft Sheet", options: { Length: "8 ft" }, price: 345000, sale: null, cost: 275000, weightKg: 7.4, stock: 90 },
          { sku: "RF-ZNC-2610", title: "10 ft Sheet", options: { Length: "10 ft" }, price: 430000, sale: 399000, cost: 340000, weightKg: 9.2, stock: 75 },
          { sku: "RF-ZNC-2612", title: "12 ft Sheet", options: { Length: "12 ft" }, price: 515000, sale: null, cost: 410000, weightKg: 11.1, stock: 48 },
        ],
      },
      {
        name: "Hex Washer-Head Roofing Screws with EPDM Seal (Box of 100)",
        slug: "hex-roofing-screws-epdm-100pk",
        sku: "RF-SCR-100",
        cat: "roofing-supplies",
        sub: "Roofing Screws",
        brand: "truper",
        type: "simple",
        unit: "box",
        price: 185000,
        sale: null,
        cost: 125000,
        tax: "GCT_STANDARD",
        weightKg: 0.7,
        isNew: true,
        popularity: 74,
        stock: 95,
        lowStock: 15,
        accent: "#2563EB",
        shortDesc: "2-inch self-drilling zinc-plated roofing screws with bonded neoprene washers for leak-free fastening.",
        fullDesc: "Box of 100 5/16\" hex-head self-tapping roofing screws with weather-tight EPDM rubber washers to prevent roof leaks in heavy rain.",
        keywords: "roofing screws zinc fasteners washer",
        specs: [["Length", "2 in"], ["Quantity", "100 per box"], ["Washer", "Bonded EPDM neoprene"]],
      },
      {
        name: "DeWalt 20V MAX Brushless Cordless Hammer Drill Kit",
        slug: "dewalt-20v-max-brushless-hammer-drill-kit",
        sku: "TL-DRL-020",
        cat: "tools-and-equipment",
        sub: "Power Drills",
        brand: "dewalt",
        type: "simple",
        unit: "each",
        price: 3850000,
        sale: 3490000,
        cost: 2850000,
        tax: "GCT_STANDARD",
        weightKg: 3.1,
        featured: true,
        isNew: true,
        popularity: 165,
        stock: 18,
        lowStock: 5,
        accent: "#D97706",
        shortDesc: "Compact 1/2-inch brushless hammer drill/driver with two 2.0Ah lithium batteries, charger, and contractor bag.",
        fullDesc: "Built for demanding masonry, wood, and metal drilling. Features a high-efficiency brushless motor, 2-speed transmission (0–550 / 0–2,000 RPM), LED work light, and 3-year limited warranty.",
        warranty: "3-Year Limited Manufacturer Warranty (local service centre supported).",
        keywords: "drill cordless dewalt 20v brushless hammer driver",
        specs: [["Voltage", "20V MAX"], ["Chuck Size", "1/2 in Metal Ratcheting"], ["Batteries Included", "2 × 2.0Ah Li-Ion + Charger"]],
      },
      {
        name: "Makita 4-1/2\" 7.5A Corded Angle Grinder (GA4530)",
        slug: "makita-4-5-angle-grinder-ga4530",
        sku: "TL-GRD-453",
        cat: "tools-and-equipment",
        sub: "Grinders",
        brand: "makita",
        type: "simple",
        unit: "each",
        price: 1690000,
        sale: null,
        cost: 1290000,
        tax: "GCT_STANDARD",
        weightKg: 2.2,
        featured: true,
        popularity: 108,
        stock: 22,
        lowStock: 5,
        accent: "#0D9488",
        shortDesc: "Compact 11,000 RPM angle grinder with labyrinth dust seal construction for steel and masonry cutting.",
        fullDesc: "The Makita GA4530 combines a slim 2-1/4 inch barrel grip with a durable 7.5 AMP motor and machined bevel gears for extended tool life on Jamaican jobsites.",
        warranty: "1-Year Limited Manufacturer Warranty.",
        keywords: "grinder angle makita 4.5 inch cutting steel",
        specs: [["Wheel Diameter", "4-1/2 in"], ["No-Load Speed", "11,000 RPM"], ["Power", "110V / 7.5A"]],
      },
      {
        name: "Stanley FatMax 25 ft Heavy-Duty Tape Measure",
        slug: "stanley-fatmax-25ft-tape-measure",
        sku: "TL-MSR-025",
        cat: "tools-and-equipment",
        sub: "Measuring Tools",
        brand: "stanley",
        type: "simple",
        unit: "each",
        price: 425000,
        sale: 389000,
        cost: 295000,
        tax: "GCT_STANDARD",
        weightKg: 0.55,
        popularity: 92,
        stock: 44,
        lowStock: 10,
        accent: "#CA8A04",
        shortDesc: "11-foot standout BladeArmor coated steel tape measure with high-impact ABS housing.",
        fullDesc: "Trusted by carpenters and site engineers, the Stanley FatMax 25 ft tape delivers a 1-1/4 inch wide blade with Mylar polyester film coating for maximum abrasion resistance.",
        keywords: "tape measure stanley fatmax 25ft measuring",
        specs: [["Length", "25 ft"], ["Blade Width", "1-1/4 in"], ["Standout", "Up to 11 ft"]],
      },
      {
        name: "Schedule 40 Pressure PVC Pipe (20 ft Length)",
        slug: "schedule-40-pressure-pvc-pipe-20ft",
        sku: "PL-PVC-040",
        cat: "plumbing",
        sub: "PVC Pipes",
        brand: "k-pipe-jamaica",
        type: "variable",
        unit: "length",
        price: 115000,
        sale: null,
        cost: 82000,
        tax: "GCT_STANDARD",
        weightKg: 2.5,
        featured: true,
        popularity: 148,
        accent: "#0369A1",
        shortDesc: "NSF-certified white Schedule 40 potable water PVC pressure pipe in standard 20 ft lengths.",
        fullDesc: "Manufactured for residential and commercial potable cold-water supply lines. High pressure rating and smooth interior bore. Choose diameter below.",
        keywords: "pvc pipe plumbing schedule 40 water 1/2 3/4 1 inch",
        specs: [["Length", "20 ft"], ["Standard", "ASTM D1785 Schedule 40"], ["Use", "Potable Cold Water Pressure"]],
        variants: [
          { sku: "PL-PVC-050", title: "1/2\" × 20 ft", options: { Diameter: "1/2 in", Length: "20 ft" }, price: 115000, sale: null, cost: 82000, weightKg: 1.8, stock: 210 },
          { sku: "PL-PVC-075", title: "3/4\" × 20 ft", options: { Diameter: "3/4 in", Length: "20 ft" }, price: 155000, sale: 142000, cost: 110000, weightKg: 2.4, stock: 165 },
          { sku: "PL-PVC-100", title: "1\" × 20 ft", options: { Diameter: "1 in", Length: "20 ft" }, price: 225000, sale: null, cost: 165000, weightKg: 3.4, stock: 95 },
        ],
      },
      {
        name: "1000-Gallon UV-Stabilized Black Water Storage Tank",
        slug: "1000-gallon-black-water-tank",
        sku: "PL-TNK-1000",
        cat: "plumbing",
        sub: "Water Tanks",
        brand: "k-pipe-jamaica",
        type: "simple",
        unit: "each",
        price: 12800000,
        sale: 11950000,
        cost: 9600000,
        tax: "GCT_STANDARD",
        weightKg: 78,
        heavy: true,
        featured: true,
        popularity: 115,
        stock: 9,
        lowStock: 3,
        accent: "#0284C7",
        shortDesc: "Food-grade triple-layer polyethylene 1000-gallon water tank with algae-blocking black interior.",
        fullDesc: "Essential Jamaican residential and commercial water backup storage. UV-stabilized seamless body with threaded lid and 1-inch brass outlet bulkhead fitting.",
        warranty: "5-Year Structural Tank Warranty.",
        keywords: "water tank 1000 gallon black storage backup",
        specs: [["Capacity", "1,000 US Gallons"], ["Material", "FDA Food-Grade HDPE"], ["Outlet", "1\" Brass Bulkhead Included"]],
      },
      {
        name: "0.5 HP Cast-Iron Peripheral Water Booster Pump (110V)",
        slug: "0-5hp-peripheral-water-booster-pump",
        sku: "PL-PMP-050",
        cat: "plumbing",
        sub: "Water Pumps",
        brand: "truper",
        type: "simple",
        unit: "each",
        price: 2250000,
        sale: null,
        cost: 1680000,
        tax: "GCT_STANDARD",
        weightKg: 7.5,
        isNew: true,
        popularity: 88,
        stock: 14,
        lowStock: 4,
        accent: "#0369A1",
        shortDesc: "Reliable 0.5 HP 110V clean-water pump with brass impeller for domestic tank pressure systems.",
        fullDesc: "Compact peripheral booster pump with thermal overload protection and copper-wound motor, designed for household water storage tank systems.",
        warranty: "1-Year Warranty.",
        keywords: "water pump 0.5hp booster tank pressure 110v",
        specs: [["Horsepower", "0.5 HP"], ["Voltage", "110V / 50-60Hz"], ["Inlet / Outlet", "1\" × 1\" NPT"]],
      },
      {
        name: "THHN Solid Copper Building Wire (Sold per Foot)",
        slug: "thhn-copper-building-wire-per-foot",
        sku: "EL-WIR-THHN",
        cat: "electrical",
        sub: "Electrical Wires",
        brand: "schneider-electric",
        type: "variable",
        unit: "foot",
        inc: 1,
        minQty: 10,
        price: 11500,
        sale: null,
        cost: 7800,
        tax: "GCT_STANDARD",
        weightKg: 0.04,
        popularity: 126,
        accent: "#B45309",
        shortDesc: "UL-listed 600V THHN/THWN-2 pure copper building wire cut to length for conduit installations.",
        fullDesc: "Nylon-jacketed heat- and moisture-resistant copper building wire suitable for residential and commercial wiring in PVC or EMT conduit. Minimum cut: 10 feet.",
        keywords: "electrical wire thhn copper 12 awg 14 awg 10 awg",
        specs: [["Voltage Rating", "600V"], ["Conductor", "Pure Annealed Copper"], ["Standard", "UL 83 THHN/THWN-2"]],
        variants: [
          { sku: "EL-WIR-14BLK", title: "14 AWG — Black (per ft)", options: { Gauge: "14 AWG", Color: "Black" }, price: 11500, sale: null, cost: 7800, weightKg: 0.03, stock: 1500 },
          { sku: "EL-WIR-12BLK", title: "12 AWG — Black (per ft)", options: { Gauge: "12 AWG", Color: "Black" }, price: 16500, sale: 15000, cost: 11500, weightKg: 0.04, stock: 1200 },
          { sku: "EL-WIR-10BLK", title: "10 AWG — Black (per ft)", options: { Gauge: "10 AWG", Color: "Black" }, price: 24500, sale: null, cost: 17500, weightKg: 0.06, stock: 600 },
        ],
      },
      {
        name: "Schneider Square D 20A Single-Pole Circuit Breaker",
        slug: "schneider-square-d-20a-breaker",
        sku: "EL-BRK-020",
        cat: "electrical",
        sub: "Circuit Breakers",
        brand: "schneider-electric",
        type: "simple",
        unit: "each",
        price: 265000,
        sale: null,
        cost: 195000,
        tax: "GCT_STANDARD",
        weightKg: 0.2,
        popularity: 84,
        stock: 65,
        lowStock: 10,
        accent: "#D97706",
        shortDesc: "Plug-on 20-Amp 120/240V single-pole thermal-magnetic breaker for residential load centres.",
        fullDesc: "Genuine Schneider Electric Square D Homeline 20A breaker providing dependable overload and short-circuit protection.",
        keywords: "breaker circuit schneider square d 20a electrical",
        specs: [["Amperage", "20A"], ["Poles", "1-Pole"], ["Interrupt Rating", "10 kA"]],
      },
      {
        name: "Berger Everglow Low-Sheen Interior Emulsion Paint (1 Gallon — Pure White)",
        slug: "berger-everglow-interior-paint-1gal-white",
        sku: "PT-INT-001",
        cat: "paint-and-accessories",
        sub: "Interior Paint",
        brand: "berger-paints",
        type: "simple",
        unit: "gallon",
        price: 945000,
        sale: 875000,
        cost: 710000,
        tax: "GCT_STANDARD",
        weightKg: 5.2,
        featured: true,
        popularity: 138,
        stock: 56,
        lowStock: 10,
        accent: "#0F766E",
        shortDesc: "Washable, mildew-resistant low-sheen interior emulsion formulated for Jamaica's tropical humidity.",
        fullDesc: "Berger Everglow provides rich coverage, effortless stain washability, and superior anti-fungal protection for living rooms, bedrooms, and hallways.",
        keywords: "paint berger everglow interior white gallon emulsion",
        specs: [["Size", "1 US Gallon"], ["Finish", "Low Sheen"], ["Coverage", "Approx. 350–400 sq ft per gallon"]],
      },
      {
        name: "Sherwin-Williams WeatherShield Exterior Acrylic Paint (5-Gallon Bucket)",
        slug: "sherwin-williams-exterior-acrylic-5gal",
        sku: "PT-EXT-005",
        cat: "paint-and-accessories",
        sub: "Exterior Paint",
        brand: "sherwin-williams",
        type: "simple",
        unit: "bucket",
        price: 4450000,
        sale: 4150000,
        cost: 3420000,
        tax: "GCT_STANDARD",
        weightKg: 26,
        featured: true,
        isNew: true,
        popularity: 79,
        stock: 19,
        lowStock: 5,
        accent: "#115E59",
        shortDesc: "UV-fade resistant 100% acrylic exterior masonry paint in contractor 5-gallon bucket.",
        fullDesc: "High-build breathable exterior coating engineered to resist tropical sun, salt air, peeling, and blistering on concrete block and stucco exteriors.",
        keywords: "paint exterior 5 gallon bucket sherwin williams weather",
        specs: [["Size", "5 US Gallons"], ["Base", "100% Acrylic Latex"], ["Finish", "Satin Exterior"]],
      },
      {
        name: "9-Inch Heavy-Duty Paint Roller Kit with Metal Tray",
        slug: "9-inch-paint-roller-kit-metal-tray",
        sku: "PT-RLR-009",
        cat: "paint-and-accessories",
        sub: "Rollers",
        brand: "truper",
        type: "simple",
        unit: "pack",
        price: 215000,
        sale: null,
        cost: 145000,
        tax: "GCT_STANDARD",
        weightKg: 0.9,
        popularity: 68,
        stock: 48,
        lowStock: 10,
        accent: "#0D9488",
        shortDesc: "Complete 4-piece 9-inch paint roller set with metal tray, 5-wire cage frame, and two 3/8\" nap covers.",
        fullDesc: "Everything needed for smooth emulsion painting on interior or semi-rough concrete walls.",
        keywords: "paint roller tray brush kit painting",
        specs: [["Roller Width", "9 in"], ["Nap", "3/8 in Polyester"], ["Includes", "Metal tray, cage frame, 2 sleeves"]],
      },
      {
        name: "Yale Heavy-Duty Single Cylinder Deadbolt Lock (Satin Nickel)",
        slug: "yale-heavy-duty-deadbolt-satin-nickel",
        sku: "DW-LCK-001",
        cat: "doors-and-windows",
        sub: "Locks",
        brand: "yale",
        type: "simple",
        unit: "each",
        price: 685000,
        sale: null,
        cost: 495000,
        tax: "GCT_STANDARD",
        weightKg: 0.85,
        featured: true,
        popularity: 91,
        stock: 32,
        lowStock: 6,
        accent: "#374151",
        shortDesc: "ANSI Grade 2 hardened steel deadbolt with anti-pick pins and 1-inch throw bolt.",
        fullDesc: "Trusted residential and commercial door security with adjustable 2-3/8\" or 2-3/4\" backset, brass cylinder, and 3 nickel-silver keys.",
        warranty: "Lifetime Mechanical & Finish Warranty.",
        keywords: "lock deadbolt yale door security hardware",
        specs: [["Grade", "ANSI/BHMA Grade 2"], ["Finish", "Satin Nickel"], ["Keys Included", "3 Keys"]],
      },
      {
        name: "3-Inch Common Wire Nails (Sold per Pound)",
        slug: "3-inch-common-wire-nails-per-pound",
        sku: "GH-NAL-003",
        cat: "general-hardware",
        sub: "Nails",
        brand: "truper",
        type: "simple",
        unit: "pound",
        inc: 0.5,
        minQty: 1,
        price: 38000,
        sale: null,
        cost: 24000,
        tax: "GCT_STANDARD",
        weightKg: 0.45,
        popularity: 110,
        stock: 350,
        lowStock: 30,
        accent: "#475569",
        shortDesc: "Bright steel 3-inch (10d) common framing nails sold by the pound.",
        fullDesc: "Heavy-duty diamond-point steel framing nails for general carpentry, formwork, and structural timber joining.",
        keywords: "nails 3 inch framing wood fasteners pound",
        specs: [["Size", "3 in (10d)"], ["Material", "Bright Steel"], ["Selling Unit", "Pound (0.5 lb increments)"]],
      },
      {
        name: "3M SecureFit Anti-Fog Clear Safety Glasses",
        slug: "3m-securefit-clear-safety-glasses",
        sku: "SF-GLS-301",
        cat: "safety-equipment",
        sub: "Safety Glasses",
        brand: "3m-safety",
        type: "simple",
        unit: "each",
        price: 165000,
        sale: null,
        cost: 110000,
        tax: "GCT_STANDARD",
        weightKg: 0.08,
        isNew: true,
        popularity: 62,
        stock: 3, // Intentionally low stock for admin alerts!
        lowStock: 10,
        accent: "#C2410C",
        shortDesc: "ANSI Z87.1 impact-rated polycarbonate safety eyewear with Scotchgard anti-fog coating.",
        fullDesc: "Lightweight wrap-around eye protection with self-adjusting pressure diffusion temples for all-day jobsite comfort.",
        keywords: "safety glasses goggles ppe 3m eye protection",
        specs: [["Standard", "ANSI Z87.1-2020"], ["Lens", "Clear Anti-Fog Polycarbonate"], ["UV Protection", "99.9% UVA/UVB"]],
      },
      {
        name: "3M H-700 Series Ventilated Construction Hard Hat (Yellow)",
        slug: "3m-h700-construction-hard-hat-yellow",
        sku: "SF-HLM-700",
        cat: "safety-equipment",
        sub: "Helmets",
        brand: "3m-safety",
        type: "simple",
        unit: "each",
        price: 395000,
        sale: 355000,
        cost: 275000,
        tax: "GCT_STANDARD",
        weightKg: 0.42,
        popularity: 54,
        stock: 0, // Intentionally out of stock to test OOS UI & disabled Add to Cart!
        lowStock: 5,
        accent: "#EA580C",
        shortDesc: "4-point ratchet suspension ANSI Type I hard hat built for construction and electrical sites.",
        fullDesc: "Tough high-density polyethylene shell with comfortable brow pad and easy-adjust ratchet suspension.",
        keywords: "hard hat helmet safety construction ppe 3m",
        specs: [["Standard", "ANSI/ISEA Z89.1 Type I"], ["Suspension", "4-Point Ratchet"], ["Color", "High-Vis Yellow"]],
      },
    ];

    const productIdMap = new Map<string, string>();
    for (const p of productsData) {
      const catId = catMap.get(p.cat)!;
      const subId = subMap.get(`${p.cat}:${p.sub}`) ?? null;
      const brandId = brandMap.get(p.brand) ?? null;
      const unitId = unitMap.get(p.unit)!;
      const taxId = taxMap.get(p.tax)!;

      const res = await client.query<{ id: string }>(
        `INSERT INTO products (
          name, slug, sku, category_id, subcategory_id, brand_id, product_type,
          short_description, full_description, regular_price_cents, sale_price_cents, cost_price_cents,
          tax_rate_id, selling_unit_id, quantity_increment, min_purchase_qty, max_purchase_qty,
          weight_kg, delivery_eligible, pickup_eligible, is_heavy_oversized, warranty_info,
          keywords, is_featured, is_new_arrival, status, seo_title, seo_description, popularity_score
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7,
          $8, $9, $10, $11, $12,
          $13, $14, $15, $16, $17,
          $18, TRUE, TRUE, $19, $20,
          $21, $22, $23, 'published', $24, $25, $26
        )
        ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, popularity_score = EXCLUDED.popularity_score
        RETURNING id`,
        [
          p.name, p.slug, p.sku, catId, subId, brandId, p.type,
          p.shortDesc, p.fullDesc, p.price, p.sale ?? null, p.cost,
          taxId, unitId, p.inc ?? 1, p.minQty ?? 1, p.maxQty ?? null,
          p.weightKg, p.heavy ?? false, p.warranty ?? "",
          p.keywords ?? "", p.featured ?? false, p.isNew ?? false,
          `${p.name} | Island Builders Hardware Jamaica`,
          p.shortDesc,
          p.popularity ?? 50,
        ]
      );
      const productId = res.rows[0].id;
      productIdMap.set(p.slug, productId);

      // Prefer generated studio .jpg photo if present in public/images/products/, else fallback SVG
      const jpgPath = path.join(process.cwd(), "public", "images", "products", `${p.slug}.jpg`);
      const imgUrl = fs.existsSync(jpgPath)
        ? `/images/products/${p.slug}.jpg`
        : ensureProductSvg(p.slug, p.name, p.sub, p.accent, p.sku);
      const imgCheck = await client.query("SELECT id FROM product_images WHERE product_id = $1 LIMIT 1", [productId]);
      if (imgCheck.rowCount === 0) {
        await client.query(
          `INSERT INTO product_images (product_id, url, alt_text, is_primary, display_order)
           VALUES ($1, $2, $3, TRUE, 0)`,
          [productId, imgUrl, p.name]
        );
      }

      // Attributes / specs
      const attrCheck = await client.query("SELECT id FROM product_attributes WHERE product_id = $1 LIMIT 1", [productId]);
      if (attrCheck.rowCount === 0) {
        for (let k = 0; k < p.specs.length; k++) {
          await client.query(
            `INSERT INTO product_attributes (product_id, attr_key, attr_value, display_order)
             VALUES ($1, $2, $3, $4)`,
            [productId, p.specs[k][0], p.specs[k][1], k]
          );
        }
      }

      // Variants & Inventory
      if (p.type === "variable" && p.variants) {
        for (const v of p.variants) {
          const vRes = await client.query<{ id: string }>(
            `INSERT INTO product_variants (product_id, sku, title, options_json, regular_price_cents, sale_price_cents, cost_price_cents, weight_kg, is_active)
             VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7, $8, TRUE)
             ON CONFLICT (sku) DO UPDATE SET title = EXCLUDED.title
             RETURNING id`,
            [productId, v.sku, v.title, JSON.stringify(v.options), v.price, v.sale ?? null, v.cost, v.weightKg]
          );
          const variantId = vRes.rows[0].id;
          await client.query(
            `INSERT INTO inventory (product_id, variant_id, quantity_on_hand, quantity_reserved, low_stock_threshold)
             VALUES ($1, $2, $3, 0, 10)
             ON CONFLICT (product_id, variant_id) WHERE variant_id IS NOT NULL DO NOTHING`,
            [productId, variantId, v.stock]
          );
        }
      } else {
        await client.query(
          `INSERT INTO inventory (product_id, variant_id, quantity_on_hand, quantity_reserved, low_stock_threshold)
           VALUES ($1, NULL, $2, 0, $3)
           ON CONFLICT (product_id) WHERE variant_id IS NULL DO NOTHING`,
          [productId, p.stock ?? 20, p.lowStock ?? 5]
        );
      }
    }

    // 9. Promotions & Coupons
    const paintCatId = catMap.get("paint-and-accessories")!;
    await client.query(
      `INSERT INTO promotions (name, code, scope, discount_type, discount_value, min_order_cents, max_discount_cents, usage_limit, is_active)
       VALUES
       ('Builders 10% Off Orders Over J$15,000', 'BUILD10', 'order', 'percentage', 1000, 1500000, 1000000, 500, TRUE),
       ('J$1,500 Off Paint & Accessories', 'PAINT1500', 'category', 'fixed', 150000, 500000, 150000, 200, TRUE)
       ON CONFLICT (code) DO NOTHING`
    );
    await client.query(
      `UPDATE promotions SET eligible_category_id = $1 WHERE code = 'PAINT1500'`,
      [paintCatId]
    );

    // 10. Banners (3-slide auto-scrolling hero carousel + promo banner)
    const bannerCount = await client.query("SELECT count(*)::int AS c FROM banners");
    if (bannerCount.rows[0].c === 0) {
      await client.query(
        `INSERT INTO banners (title, subtitle, badge_text, image_url, cta_label, cta_href, placement, display_order, is_active) VALUES
        ('Quality Building Materials & Hardware — Delivered Across Jamaica', 'Shop cement, treated lumber, corrugated zinc, plumbing, electrical, and paint with real-time stock and islandwide delivery or free store pickup.', 'ISLANDWIDE HARDWARE', '/images/banners/hero-building-materials.jpg', 'Shop All Departments', '/shop', 'hero', 1, TRUE),
        ('Pro Power Tools Sale — DeWalt 20V Hammer Drill Now J$34,900', 'Save J$3,600 on brushless cordless drills, angle grinders, and jobsite hand tools. Use code BUILD10 for an extra 10% off orders over J$15,000.', 'FEATURED PROMO • SAVE 10%', '/images/banners/hero-power-tools.jpg', 'Shop Power Tools', '/category/tools-and-equipment', 'hero', 2, TRUE),
        ('Paint & Plumbing Deals — J$1,500 Off Paint & Accessories', 'Refresh your home with tropical-grade Berger & Sherwin-Williams paints plus Schedule 40 PVC pipes and tanks. Use code PAINT1500 at checkout.', 'PAINT & PLUMBING SPECIAL', '/images/banners/hero-paint-plumbing.jpg', 'Shop Paint & Supplies', '/category/paint-and-accessories', 'hero', 3, TRUE),
        ('Contractors & Homeowners: Save 10% on Orders Over J$15,000', 'Use code BUILD10 at checkout on eligible hardware, tools, and building supplies.', 'LIMITED PROMOTION', '', 'View Current Specials', '/specials', 'promo', 4, TRUE)`
      );
    }

    // 11. Content Pages (CMS)
    const contentPages = [
      {
        slug: "about-us",
        title: "About Island Builders Hardware",
        body: `## Built for Jamaica's Builders, Contractors & Homeowners

Island Builders Hardware has served Kingston, St. Andrew, and customers across all 14 parishes with reliable building materials, lumber, roofing supplies, power tools, plumbing, electrical, and paint.

### Why Shop With Us
- **Transparent JMD Pricing:** Clear prices with accurate stock availability updated from our Kingston yard.
- **Convenient Fulfilment:** Choose scheduled parish delivery or fast in-store pickup at our Spanish Town Road depot.
- **Trusted Brands:** Authorized stockist of Carib Cement, DeWalt, Makita, Berger Paints, Sherwin-Williams, Schneider Electric, and Yale.`,
      },
      {
        slug: "faq",
        title: "Frequently Asked Questions",
        body: `### Which parishes do you deliver to?
We offer scheduled delivery across most Jamaican parishes, with same-day or next-day service in Kingston and St. Andrew. Delivery fees and eligibility are calculated automatically at checkout based on your parish and items.

### Can I collect my order in store?
Yes. Select **In-Store Pickup** at checkout. Once your order is prepared, we will notify you by email when it is ready for collection at our Kingston store.

### What payment methods are accepted?
We accept Debit/Credit Cards, Direct Bank Transfer (NCB / Scotiabank), and Pay on Pickup (subject to store configuration).

### Are prices inclusive of GCT?
Applicable General Consumption Tax (GCT) is clearly itemized on your cart, checkout review, invoice, and receipt.`,
      },
      {
        slug: "privacy-policy",
        title: "Privacy Policy",
        body: `## Privacy Notice (Jamaica Data Protection Act)

Island Builders Hardware respects your privacy and processes personal information in accordance with the Data Protection Act of Jamaica.

### Information We Collect
We collect only the information necessary to fulfil orders, process payments securely, arrange delivery or pickup, issue invoices/receipts, and respond to customer enquiries.

### Payment Security
We never store raw debit or credit card numbers or CVV codes. All card payments are processed through secure tokenized payment gateways.

### Your Rights
You may request access to, correction of, or deletion of your personal data by contacting our store team via the Contact Us page.`,
      },
      {
        slug: "terms-and-conditions",
        title: "Terms and Conditions",
        body: `## Terms of Sale

1. **Pricing & Currency:** All prices are listed in Jamaican Dollars (JMD). Authoritative totals and GCT are calculated at checkout.
2. **Stock Availability:** Stock is reserved upon order placement. Unpaid orders with expired reservations may be cancelled automatically.
3. **Delivery & Heavy Items:** Delivery dates are estimates. Heavy or oversized materials require suitable vehicle access at the delivery address.
4. **Bank Transfers:** Orders paid via bank transfer are confirmed only after our accounts team verifies receipt of funds.`,
      },
      {
        slug: "return-and-refund-policy",
        title: "Return and Refund Policy",
        body: `## Returns & Refunds

- Unused, unopened items in original packaging may be returned within **14 days** of purchase with the original receipt or invoice.
- Custom-cut wire, opened paint tins, and damaged cement bags are non-returnable unless defective.
- Approved refunds are issued to the original payment method or via bank transfer within 5–7 business days.`,
      },
      {
        slug: "delivery-and-collection-policy",
        title: "Delivery and Collection Policy",
        body: `## Delivery & In-Store Collection

### In-Store Pickup
Collect orders at **142 Spanish Town Road, Kingston 11** during opening hours (Mon–Fri 7:30 AM – 5:00 PM, Sat 8:00 AM – 3:00 PM). Please bring your order number and valid photo ID.

### Parish Delivery
Standard and heavy-material delivery rates are configured by parish and community. Where an order exceeds standard weight limits or targets an unsupported parish, pickup or direct store arrangement will be offered prior to checkout.`,
      },
    ];
    for (const cp of contentPages) {
      await client.query(
        `INSERT INTO content_pages (slug, title, body_markdown, seo_title, seo_description, is_published)
         VALUES ($1, $2, $3, $4, $5, TRUE)
         ON CONFLICT (slug) DO NOTHING`,
        [cp.slug, cp.title, cp.body, `${cp.title} | Island Builders Hardware`, cp.title]
      );
    }

    // 12. Store Settings (100% DB-driven, zero hardcoded business info)
    const defaultSettings: Record<string, unknown> = {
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
        announcementText: "Free Kingston & St. Andrew standard delivery on orders over J$35,000 • In-store pickup ready in as little as 2 hours",
        announcementEnabled: true,
        brandPrimaryColor: "#0F172A",
        brandAccentColor: "#D97706",
        socialLinks: {
          facebook: "https://facebook.com",
          instagram: "https://instagram.com",
        },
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
          notes: "Include your Order Number as the transfer reference and upload your transfer receipt on the order confirmation page.",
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

    for (const [key, val] of Object.entries(defaultSettings)) {
      await client.query(
        `INSERT INTO store_settings (key, value_json) VALUES ($1, $2::jsonb) ON CONFLICT (key) DO NOTHING`,
        [key, JSON.stringify(val)]
      );
    }

    await client.query("COMMIT");
    console.log("Database seeded successfully!");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

seed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
