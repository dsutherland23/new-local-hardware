import fs from "fs";
import path from "path";

const dir = path.join(process.cwd(), "public", "images", "products");
fs.mkdirSync(dir, { recursive: true });

interface CustomArt {
  slug: string;
  label: string;
  sub: string;
  sku: string;
  accent: string;
  artwork: string;
}

const items: CustomArt[] = [
  {
    slug: "26-gauge-galvanized-zinc-roofing-sheet",
    label: "26G Galvanized Zinc Roofing Sheet",
    sub: "ROOFING SUPPLIES",
    sku: "RF-ZNC-026",
    accent: "#1E3A8A",
    artwork: `
      <g transform="translate(170,110)">
        <polygon points="40,180 420,120 450,200 70,260" fill="#CBD5E1" stroke="#64748B" stroke-width="3"/>
        <polygon points="20,150 400,90 430,170 50,230" fill="#E2E8F0" stroke="#475569" stroke-width="3"/>
        <path d="M55,144 L85,224 M110,135 L140,215 M165,126 L195,206 M220,118 L250,198 M275,109 L305,189 M330,100 L360,180" stroke="#94A3B8" stroke-width="6" stroke-linecap="round"/>
        <path d="M68,142 L98,222 M123,133 L153,213 M178,124 L208,204 M233,116 L263,196 M288,107 L318,187 M343,98 L373,178" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round"/>
      </g>`,
  },
  {
    slug: "hex-roofing-screws-epdm-100pk",
    label: "Hex Roofing Screws + EPDM Seal",
    sub: "ROOFING FASTENERS • BOX OF 100",
    sku: "RF-SCR-100",
    accent: "#1E3A8A",
    artwork: `
      <g transform="translate(230,115)">
        <rect x="20" y="130" width="160" height="120" rx="10" fill="#1E3A8A" stroke="#0F172A" stroke-width="3"/>
        <rect x="35" y="155" width="130" height="40" rx="6" fill="#FACC15"/>
        <text x="100" y="182" text-anchor="middle" font-family="system-ui,sans-serif" font-size="18" font-weight="800" fill="#0F172A">100 PCS</text>
        <g transform="translate(220,30) rotate(18)">
          <rect x="0" y="0" width="44" height="22" rx="4" fill="#94A3B8" stroke="#334155" stroke-width="3"/>
          <ellipse cx="22" cy="28" rx="28" ry="8" fill="#1E293B"/>
          <rect x="13" y="34" width="18" height="120" rx="3" fill="#CBD5E1" stroke="#475569" stroke-width="3"/>
          <path d="M11,54 L33,62 M11,72 L33,80 M11,90 L33,98 M11,108 L33,116 M11,126 L33,134" stroke="#475569" stroke-width="3"/>
          <polygon points="13,154 31,154 22,175" fill="#64748B"/>
        </g>
      </g>`,
  },
  {
    slug: "0-5hp-peripheral-water-booster-pump",
    label: "0.5 HP Peripheral Water Pump",
    sub: "PLUMBING • 110V BOOSTER",
    sku: "PL-PMP-050",
    accent: "#065F46",
    artwork: `
      <g transform="translate(200,125)">
        <rect x="130" y="55" width="200" height="125" rx="16" fill="#065F46" stroke="#0F172A" stroke-width="4"/>
        <line x1="160" y1="75" x2="300" y2="75" stroke="#10B981" stroke-width="5"/>
        <line x1="160" y1="98" x2="300" y2="98" stroke="#10B981" stroke-width="5"/>
        <line x1="160" y1="121" x2="300" y2="121" stroke="#10B981" stroke-width="5"/>
        <line x1="160" y1="144" x2="300" y2="144" stroke="#10B981" stroke-width="5"/>
        <circle cx="95" cy="118" r="56" fill="#1E3A8A" stroke="#0F172A" stroke-width="4"/>
        <circle cx="95" cy="118" r="24" fill="#FACC15" stroke="#0F172A" stroke-width="3"/>
        <rect x="78" y="25" width="34" height="42" rx="4" fill="#94A3B8" stroke="#0F172A" stroke-width="3"/>
        <rect x="10" y="100" width="36" height="36" rx="4" fill="#94A3B8" stroke="#0F172A" stroke-width="3"/>
        <rect x="115" y="180" width="190" height="20" rx="5" fill="#334155"/>
      </g>`,
  },
  {
    slug: "3m-securefit-clear-safety-glasses",
    label: "3M SecureFit Anti-Fog Safety Glasses",
    sub: "SAFETY EQUIPMENT • ANSI Z87.1",
    sku: "SF-GLS-301",
    accent: "#1E3A8A",
    artwork: `
      <g transform="translate(185,155)">
        <path d="M25,65 Q25,20 115,25 Q185,30 215,58 Q245,30 315,25 Q405,20 405,65 Q405,135 315,135 Q245,135 215,92 Q185,135 115,135 Q25,135 25,65 Z" fill="#E0F2FE" fill-opacity="0.85" stroke="#1E3A8A" stroke-width="6"/>
        <path d="M55,55 Q115,40 165,55" stroke="#FFFFFF" stroke-width="6" fill="none" stroke-linecap="round"/>
        <path d="M265,55 Q325,40 375,55" stroke="#FFFFFF" stroke-width="6" fill="none" stroke-linecap="round"/>
        <path d="M25,52 L5,18 L60,12" stroke="#065F46" stroke-width="8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M405,52 L425,18 L370,12" stroke="#065F46" stroke-width="8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      </g>`,
  },
  {
    slug: "3m-h700-construction-hard-hat-yellow",
    label: "3M H-700 Construction Hard Hat",
    sub: "SAFETY EQUIPMENT • ANSI TYPE I",
    sku: "SF-HLM-700",
    accent: "#CA8A04",
    artwork: `
      <g transform="translate(215,110)">
        <path d="M50,185 C50,80 110,30 185,30 C260,30 320,80 320,185 Z" fill="#FACC15" stroke="#854D0E" stroke-width="5"/>
        <path d="M155,34 C160,15 210,15 215,34 L220,115 L150,115 Z" fill="#EAB308" stroke="#854D0E" stroke-width="3"/>
        <path d="M20,185 Q185,165 360,192 Q355,214 315,214 L50,206 Q20,204 20,185 Z" fill="#EAB308" stroke="#854D0E" stroke-width="4"/>
      </g>`,
  },
  {
    slug: "6-inch-hollow-concrete-block",
    label: "6-Inch Hollow Concrete Block",
    sub: "BUILDING MATERIALS • MASONRY",
    sku: "BM-BLK-006",
    accent: "#475569",
    artwork: `
      <g transform="translate(195,125)">
        <polygon points="30,70 120,25 390,25 300,70" fill="#CBD5E1" stroke="#475569" stroke-width="4"/>
        <polygon points="30,70 300,70 300,210 30,210" fill="#94A3B8" stroke="#475569" stroke-width="4"/>
        <polygon points="300,70 390,25 390,165 300,210" fill="#64748B" stroke="#334155" stroke-width="4"/>
        <polygon points="85,55 135,34 205,34 155,55" fill="#334155"/>
        <polygon points="215,55 265,34 335,34 285,55" fill="#334155"/>
      </g>`,
  },
  {
    slug: "washed-river-sand-cubic-yard",
    label: "Washed River Sand (Cubic Yard)",
    sub: "BUILDING MATERIALS • AGGREGATE",
    sku: "BM-SND-001",
    accent: "#78716C",
    artwork: `
      <g transform="translate(180,145)">
        <path d="M20,195 Q110,45 220,35 Q330,45 420,195 Z" fill="#D6C7B2" stroke="#78716C" stroke-width="4"/>
        <path d="M130,195 Q220,75 310,195 Z" fill="#C4B299" opacity="0.7"/>
        <circle cx="150" cy="145" r="4" fill="#78716C"/><circle cx="210" cy="115" r="4" fill="#78716C"/>
        <circle cx="265" cy="155" r="4" fill="#78716C"/><circle cx="310" cy="175" r="4" fill="#78716C"/>
        <circle cx="185" cy="170" r="3" fill="#78716C"/><circle cx="240" cy="135" r="3" fill="#78716C"/>
      </g>`,
  },
  {
    slug: "stanley-fatmax-25ft-tape-measure",
    label: "Stanley FatMax 25 ft Tape Measure",
    sub: "TOOLS & EQUIPMENT • MEASURING",
    sku: "TL-MSR-025",
    accent: "#CA8A04",
    artwork: `
      <g transform="translate(205,120)">
        <rect x="40" y="30" width="210" height="195" rx="46" fill="#FACC15" stroke="#0F172A" stroke-width="6"/>
        <rect x="70" y="60" width="150" height="135" rx="28" fill="#1E293B"/>
        <text x="145" y="138" text-anchor="middle" font-family="system-ui,sans-serif" font-size="30" font-weight="900" fill="#FACC15">25 FT</text>
        <rect x="245" y="168" width="145" height="36" fill="#FDE047" stroke="#0F172A" stroke-width="4"/>
        <path d="M265,168 V184 M285,168 V192 M305,168 V184 M325,168 V192 M345,168 V184 M365,168 V192" stroke="#0F172A" stroke-width="3"/>
        <rect x="386" y="164" width="12" height="54" rx="2" fill="#64748B" stroke="#0F172A" stroke-width="3"/>
      </g>`,
  },
  {
    slug: "thhn-copper-building-wire-per-foot",
    label: "THHN Solid Copper Building Wire",
    sub: "ELECTRICAL • 600V BUILDING WIRE",
    sku: "EL-WIR-THHN",
    accent: "#B45309",
    artwork: `
      <g transform="translate(215,115)">
        <circle cx="170" cy="125" r="105" fill="none" stroke="#0F172A" stroke-width="26"/>
        <circle cx="170" cy="125" r="76" fill="none" stroke="#1E293B" stroke-width="18"/>
        <circle cx="170" cy="125" r="52" fill="none" stroke="#334155" stroke-width="12"/>
        <path d="M265,165 L345,195" stroke="#0F172A" stroke-width="16" stroke-linecap="round"/>
        <path d="M335,191 L375,206" stroke="#D97706" stroke-width="10" stroke-linecap="round"/>
      </g>`,
  },
  {
    slug: "schneider-square-d-20a-breaker",
    label: "Schneider Square D 20A Breaker",
    sub: "ELECTRICAL • CIRCUIT PROTECTION",
    sku: "EL-BRK-020",
    accent: "#065F46",
    artwork: `
      <g transform="translate(225,110)">
        <rect x="40" y="25" width="270" height="190" rx="12" fill="#1E293B" stroke="#0F172A" stroke-width="5"/>
        <rect x="70" y="55" width="90" height="45" rx="6" fill="#065F46"/>
        <text x="115" y="85" text-anchor="middle" font-family="system-ui,sans-serif" font-size="22" font-weight="800" fill="#FFFFFF">20A</text>
        <rect x="215" y="75" width="60" height="90" rx="8" fill="#0F172A" stroke="#64748B" stroke-width="3"/>
        <rect x="225" y="85" width="40" height="36" rx="4" fill="#FACC15"/>
        <circle cx="95" cy="165" r="14" fill="#94A3B8" stroke="#475569" stroke-width="3"/>
      </g>`,
  },
  {
    slug: "9-inch-paint-roller-kit-metal-tray",
    label: "9-Inch Paint Roller Kit & Tray",
    sub: "PAINT & ACCESSORIES • 4-PIECE SET",
    sku: "PT-RLR-009",
    accent: "#065F46",
    artwork: `
      <g transform="translate(195,115)">
        <polygon points="30,130 330,130 380,215 10,215" fill="#CBD5E1" stroke="#475569" stroke-width="4"/>
        <polygon points="55,148 310,148 340,198 40,198" fill="#94A3B8"/>
        <rect x="115" y="30" width="180" height="58" rx="18" fill="#FFFFFF" stroke="#065F46" stroke-width="5"/>
        <path d="M115,59 H90 V105 H195 V145" fill="none" stroke="#475569" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
        <rect x="180" y="135" width="30" height="75" rx="8" fill="#065F46" stroke="#0F172A" stroke-width="3"/>
      </g>`,
  },
  {
    slug: "3-inch-common-wire-nails-per-pound",
    label: "3-Inch Common Wire Nails (per lb)",
    sub: "GENERAL HARDWARE • FASTENERS",
    sku: "GH-NAL-003",
    accent: "#334155",
    artwork: `
      <g transform="translate(220,115)">
        ${[0, 38, 76, 114, 152, 190]
          .map(
            (x, idx) => `
          <g transform="translate(${x}, ${idx % 2 === 0 ? 10 : 28}) rotate(${idx % 2 === 0 ? -6 : 5})">
            <rect x="0" y="0" width="34" height="10" rx="3" fill="#64748B" stroke="#1E293B" stroke-width="2"/>
            <rect x="12" y="10" width="10" height="165" fill="#CBD5E1" stroke="#334155" stroke-width="2"/>
            <polygon points="12,175 22,175 17,196" fill="#475569"/>
          </g>`
          )
          .join("")}
      </g>`,
  },
];

for (const item of items) {
  const safeLabel = item.label.replace(/&/g, "&amp;");
  const safeSub = item.sub.replace(/&/g, "&amp;");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600" role="img" aria-label="${safeLabel}">
  <rect width="800" height="600" fill="#F8FAFC"/>
  <rect x="24" y="24" width="752" height="552" rx="18" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="2"/>
  <rect x="24" y="24" width="752" height="10" rx="5" fill="${item.accent}"/>
  ${item.artwork}
  <text x="400" y="445" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="16" font-weight="700" fill="${item.accent}" letter-spacing="1.4">${safeSub}</text>
  <text x="400" y="488" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="26" font-weight="800" fill="#0F172A">${safeLabel}</text>
  <text x="400" y="532" text-anchor="middle" font-family="ui-monospace, monospace" font-size="15" fill="#64748B">SKU: ${item.sku}</text>
</svg>`;
  fs.writeFileSync(path.join(dir, `${item.slug}.svg`), svg, "utf8");
}

console.log(`Generated ${items.length} custom product illustrations.`);
