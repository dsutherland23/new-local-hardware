import crypto from "crypto";
import { query, queryOne } from "./db";

// Keep under 4 MB so uploads fit cleanly within Vercel's 4.5 MB serverless request body limit
const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

const ALLOWED_IMAGE_MIMES = new Set(["image/jpeg", "image/png", "image/webp"]);
const ALLOWED_PROOF_MIMES = new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]);

function detectMagicType(buffer: Buffer): string | null {
  if (buffer.length < 4) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "image/jpeg";
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) return "image/png";
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }
  if (buffer.subarray(0, 4).toString("ascii") === "%PDF") return "application/pdf";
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

export async function savePrivatePaymentProof(
  buffer: Buffer
): Promise<{ filePath: string; mimeType: string; sizeBytes: number }> {
  if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
    throw new Error("File must be between 1 byte and 4 MB.");
  }
  const detectedMime = detectMagicType(buffer);
  if (!detectedMime || !ALLOWED_PROOF_MIMES.has(detectedMime)) {
    throw new Error("Invalid file type. Only JPEG, PNG, WebP, or PDF payment proofs are accepted.");
  }

  const filename = `proof-${crypto.randomBytes(8).toString("hex")}${extForMime(detectedMime)}`;
  const row = await queryOne<{ id: string }>(
    `INSERT INTO uploaded_files (folder, filename, mime_type, size_bytes, is_public, data)
     VALUES ('proofs', $1, $2, $3, FALSE, $4) RETURNING id`,
    [filename, detectedMime, buffer.length, buffer]
  );

  return {
    filePath: `db:${row!.id}`,
    mimeType: detectedMime,
    sizeBytes: buffer.length,
  };
}

export async function savePublicProductImage(
  buffer: Buffer
): Promise<{ publicUrl: string; mimeType: string; sizeBytes: number }> {
  if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
    throw new Error("Image must be between 1 byte and 4 MB.");
  }
  const detectedMime = detectMagicType(buffer);
  if (!detectedMime || !ALLOWED_IMAGE_MIMES.has(detectedMime)) {
    throw new Error("Invalid image format. Only JPEG, PNG, or WebP images are allowed.");
  }

  const ext = extForMime(detectedMime);
  const filename = `prod-${crypto.randomBytes(8).toString("hex")}${ext}`;
  const row = await queryOne<{ id: string }>(
    `INSERT INTO uploaded_files (folder, filename, mime_type, size_bytes, is_public, data)
     VALUES ('products', $1, $2, $3, TRUE, $4) RETURNING id`,
    [filename, detectedMime, buffer.length, buffer]
  );

  return {
    publicUrl: `/api/uploads/products/${row!.id}${ext}`,
    mimeType: detectedMime,
    sizeBytes: buffer.length,
  };
}

export async function savePublicBrandLogo(
  buffer: Buffer
): Promise<{ publicUrl: string; mimeType: string; sizeBytes: number }> {
  if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
    throw new Error("Logo must be between 1 byte and 4 MB.");
  }
  const detectedMime = detectMagicType(buffer);
  if (!detectedMime || !ALLOWED_IMAGE_MIMES.has(detectedMime)) {
    throw new Error("Invalid logo format. Only JPEG, PNG, or WebP images are allowed.");
  }

  const ext = extForMime(detectedMime);
  const filename = `logo-${crypto.randomBytes(8).toString("hex")}${ext}`;
  const row = await queryOne<{ id: string }>(
    `INSERT INTO uploaded_files (folder, filename, mime_type, size_bytes, is_public, data)
     VALUES ('branding', $1, $2, $3, TRUE, $4) RETURNING id`,
    [filename, detectedMime, buffer.length, buffer]
  );

  return {
    publicUrl: `/api/uploads/branding/${row!.id}${ext}`,
    mimeType: detectedMime,
    sizeBytes: buffer.length,
  };
}

export async function deleteUploadedFileByUrl(url: string): Promise<void> {
  const match = url.match(/^\/api\/uploads\/(branding|products)\/([0-9a-f-]{36})\./i);
  if (match) {
    await query("DELETE FROM uploaded_files WHERE id = $1", [match[2]]);
  }
}

export function checkStorageHealth(): { ok: boolean; error?: string } {
  return { ok: true };
}
