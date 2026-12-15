import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { formatJMD } from "./money";
import { BusinessProfileSettings } from "./settings";

export interface DocumentOrderData {
  documentType: "INVOICE" | "RECEIPT";
  documentNumber: string;
  issuedAt: string;
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  fulfilmentMethod: "delivery" | "pickup";
  addressText?: string;
  paymentMethod: string;
  paymentStatus: string;
  subtotalCents: number;
  discountCents: number;
  taxCents: number;
  deliveryFeeCents: number;
  totalCents: number;
  taxInclusive: boolean;
  items: {
    sku: string;
    name: string;
    variantTitle?: string;
    sellingUnit: string;
    quantity: number;
    unitPriceCents: number;
    lineTotalCents: number;
  }[];
  business: BusinessProfileSettings;
}

export async function generateOrderPdf(data: DocumentOrderData): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595.28, 841.89]); // A4
  const { width, height } = page.getSize();
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const slate = rgb(0.06, 0.09, 0.16);
  const muted = rgb(0.39, 0.45, 0.55);
  const amber = rgb(0.85, 0.47, 0.02);
  const lineColor = rgb(0.88, 0.91, 0.94);

  // Header band
  page.drawRectangle({ x: 0, y: height - 96, width, height: 96, color: slate });
  page.drawText(data.business.storeName.toUpperCase(), {
    x: 42,
    y: height - 44,
    size: 18,
    font: fontBold,
    color: rgb(1, 1, 1),
  });
  page.drawText(`${data.business.legalName} | TRN: ${data.business.trn} | GCT: ${data.business.gctNumber}`, {
    x: 42,
    y: height - 64,
    size: 8.5,
    font: fontRegular,
    color: rgb(0.8, 0.85, 0.9),
  });
  page.drawText(`${data.business.address} • ${data.business.phone} • ${data.business.email}`, {
    x: 42,
    y: height - 78,
    size: 8.5,
    font: fontRegular,
    color: rgb(0.8, 0.85, 0.9),
  });

  // Document badge on right
  page.drawText(data.documentType, {
    x: width - 145,
    y: height - 46,
    size: 20,
    font: fontBold,
    color: amber,
  });
  page.drawText(`#${data.documentNumber}`, {
    x: width - 145,
    y: height - 66,
    size: 9.5,
    font: fontBold,
    color: rgb(1, 1, 1),
  });

  let y = height - 125;

  // Customer & Order metadata
  page.drawText("BILL TO / CUSTOMER", { x: 42, y, size: 8.5, font: fontBold, color: muted });
  page.drawText("ORDER DETAILS", { x: 340, y, size: 8.5, font: fontBold, color: muted });
  y -= 16;

  page.drawText(data.customerName, { x: 42, y, size: 10.5, font: fontBold, color: slate });
  page.drawText(`Order #: ${data.orderNumber}`, { x: 340, y, size: 10, font: fontBold, color: slate });
  y -= 14;

  page.drawText(`${data.customerEmail} | ${data.customerPhone}`, { x: 42, y, size: 9, font: fontRegular, color: muted });
  page.drawText(`Date: ${new Date(data.issuedAt).toLocaleDateString("en-JM", { timeZone: "America/Jamaica" })}`, {
    x: 340,
    y,
    size: 9,
    font: fontRegular,
    color: muted,
  });
  y -= 14;

  const fulfilmentText =
    data.fulfilmentMethod === "pickup"
      ? "Fulfilment: In-Store Pickup"
      : `Delivery: ${data.addressText ?? "Scheduled Delivery"}`;
  page.drawText(fulfilmentText.slice(0, 56), { x: 42, y, size: 9, font: fontRegular, color: slate });
  page.drawText(`Payment: ${data.paymentMethod.replace(/_/g, " ").toUpperCase()} (${data.paymentStatus.toUpperCase()})`, {
    x: 340,
    y,
    size: 9,
    font: fontBold,
    color: slate,
  });

  y -= 28;

  // Table header
  page.drawRectangle({ x: 42, y: y - 6, width: width - 84, height: 22, color: rgb(0.95, 0.96, 0.98) });
  page.drawText("ITEM / SKU", { x: 48, y: y + 1, size: 8.5, font: fontBold, color: slate });
  page.drawText("QTY & UNIT", { x: 310, y: y + 1, size: 8.5, font: fontBold, color: slate });
  page.drawText("UNIT PRICE", { x: 395, y: y + 1, size: 8.5, font: fontBold, color: slate });
  page.drawText("TOTAL", { x: 485, y: y + 1, size: 8.5, font: fontBold, color: slate });
  y -= 24;

  for (const item of data.items) {
    if (y < 150) break;
    const label = item.variantTitle ? `${item.name} (${item.variantTitle})` : item.name;
    page.drawText(label.slice(0, 44), { x: 48, y, size: 9.5, font: fontBold, color: slate });
    page.drawText(`SKU: ${item.sku}`, { x: 48, y: y - 11, size: 8, font: fontRegular, color: muted });
    page.drawText(`${item.quantity} ${item.sellingUnit}`, { x: 310, y, size: 9, font: fontRegular, color: slate });
    page.drawText(formatJMD(item.unitPriceCents), { x: 395, y, size: 9, font: fontRegular, color: slate });
    page.drawText(formatJMD(item.lineTotalCents), { x: 485, y, size: 9.5, font: fontBold, color: slate });

    page.drawLine({
      start: { x: 42, y: y - 18 },
      end: { x: width - 42, y: y - 18 },
      thickness: 0.5,
      color: lineColor,
    });
    y -= 30;
  }

  // Totals block
  y -= 10;
  const drawTotalRow = (label: string, value: string, bold = false) => {
    page.drawText(label, { x: 350, y, size: bold ? 11 : 9.5, font: bold ? fontBold : fontRegular, color: bold ? slate : muted });
    page.drawText(value, { x: 475, y, size: bold ? 11 : 9.5, font: bold ? fontBold : fontRegular, color: slate });
    y -= 17;
  };

  drawTotalRow("Subtotal:", formatJMD(data.subtotalCents));
  if (data.discountCents > 0) {
    drawTotalRow("Discounts:", `-${formatJMD(data.discountCents)}`);
  }
  drawTotalRow(data.taxInclusive ? "GCT (Included):" : "GCT (15%):", formatJMD(data.taxCents));
  drawTotalRow("Delivery Fee:", formatJMD(data.deliveryFeeCents));
  page.drawLine({ start: { x: 350, y: y + 8 }, end: { x: width - 42, y: y + 8 }, thickness: 1, color: slate });
  y -= 4;
  drawTotalRow("TOTAL (JMD):", formatJMD(data.totalCents), true);

  // Footer
  page.drawText(
    data.documentType === "RECEIPT"
      ? "Thank you for your payment. This receipt confirms payment received in Jamaican Dollars (JMD)."
      : `Thank you for shopping with ${data.business.storeName}. Prices in Jamaican Dollars (JMD).`,
    { x: 42, y: 46, size: 8.5, font: fontRegular, color: muted }
  );

  return pdfDoc.save();
}
