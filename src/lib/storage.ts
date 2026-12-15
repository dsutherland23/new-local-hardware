import fs from "fs";
import path from "path";
import crypto from "crypto";

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

const ALLOWED_IMAGE_MIMES = new Set(["image/jpeg", "image/png", "image/webp"]);
const ALLOWED_PROOF_MIMES = new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]);

function detectMagicType(buffer: Buffer): string | null {
  if (buffer.length < 4) return null;
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }
  // PNG: 89 50 4E 47
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
    return "image/png";
  }
  // WEBP: RIFF....WEBP
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }
  // PDF: %PDF
  if (buffer.subarray(0, 4).toString("ascii") === "%PDF") {
    return "application/pdf";
  }
  return null;
}

function extForMime(mime: string): string {
  switch (mime) {
    case "image/jpeg":
      return ".jpg";
    case "image/png":
      return ".png";
    case "image/webp":
      return ".webp";
    case "application/pdf":
      return ".pdf";
    default:
      return "";
  }
}

export function savePrivatePaymentProof(
  buffer: Buffer
): { filePath: string; mimeType: string; sizeBytes: number } {
  if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
    throw new Error("File must be between 1 byte and 5 MB.");
  }
  const detectedMime = detectMagicType(buffer);
  if (!detectedMime || !ALLOWED_PROOF_MIMES.has(detectedMime)) {
    throw new Error("Invalid file type. Only JPEG, PNG, WebP, or PDF payment proofs are accepted.");
  }

  const dir = path.join(process.cwd(), "storage", "private", "proofs");
  fs.mkdirSync(dir, { recursive: true });
  const safeId = crypto.randomBytes(16).toString("hex");
  const filename = `${safeId}${extForMime(detectedMime)}`;
  const relativePath = path.join("storage", "private", "proofs", filename);
  fs.writeFileSync(path.join(process.cwd(), relativePath), buffer);

  return {
    filePath: relativePath,
    mimeType: detectedMime,
    sizeBytes: buffer.length,
  };
}

export function savePublicProductImage(
  buffer: Buffer
): { publicUrl: string; mimeType: string; sizeBytes: number } {
  if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
    throw new Error("Image must be between 1 byte and 5 MB.");
  }
  const detectedMime = detectMagicType(buffer);
  if (!detectedMime || !ALLOWED_IMAGE_MIMES.has(detectedMime)) {
    throw new Error("Invalid image format. Only JPEG, PNG, or WebP images are allowed.");
  }

  const dir = path.join(process.cwd(), "public", "uploads", "products");
  fs.mkdirSync(dir, { recursive: true });
  const safeId = crypto.randomBytes(16).toString("hex");
  const filename = `${safeId}${extForMime(detectedMime)}`;
  fs.writeFileSync(path.join(dir, filename), buffer);

  return {
    publicUrl: `/api/uploads/products/${filename}`,
    mimeType: detectedMime,
    sizeBytes: buffer.length,
  };
}

export function savePublicBrandLogo(
  buffer: Buffer
): { publicUrl: string; mimeType: string; sizeBytes: number } {
  if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
    throw new Error("Logo must be between 1 byte and 5 MB.");
  }
  const detectedMime = detectMagicType(buffer);
  if (!detectedMime || !ALLOWED_IMAGE_MIMES.has(detectedMime)) {
    throw new Error("Invalid logo format. Only JPEG, PNG, or WebP images are allowed.");
  }

  const dir = path.join(process.cwd(), "public", "uploads", "branding");
  fs.mkdirSync(dir, { recursive: true });
  const safeId = crypto.randomBytes(12).toString("hex");
  const filename = `logo-${safeId}${extForMime(detectedMime)}`;
  fs.writeFileSync(path.join(dir, filename), buffer);

  return {
    publicUrl: `/api/uploads/branding/${filename}`,
    mimeType: detectedMime,
    sizeBytes: buffer.length,
  };
}

export function checkStorageHealth(): { ok: boolean; error?: string } {
  try {
    const dir = path.join(process.cwd(), "storage", "private");
    fs.mkdirSync(dir, { recursive: true });
    fs.accessSync(dir, fs.constants.W_OK);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Storage not writable" };
  }
}
