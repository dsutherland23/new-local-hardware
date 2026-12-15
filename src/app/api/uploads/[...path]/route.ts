import fs from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { queryOne } from "@/lib/db";

const ALLOWED_FOLDERS = new Set(["branding", "products"]);
const UUID_PREFIX = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.[a-z0-9]+$/i;
const MIME_BY_EXT: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
};

export async function GET(
  _request: Request,
  context: { params: Promise<{ path: string[] }> }
) {
  const { path: segments } = await context.params;
  if (!segments || segments.length !== 2) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const [folder, filename] = segments;
  if (
    !ALLOWED_FOLDERS.has(folder) ||
    !/^[a-zA-Z0-9._-]+$/.test(filename) ||
    filename.includes("..")
  ) {
    return NextResponse.json({ error: "Invalid path" }, { status: 400 });
  }

  // 1. Check PostgreSQL uploaded_files (works on Vercel serverless + local)
  const uuidMatch = filename.match(UUID_PREFIX);
  if (uuidMatch) {
    const row = await queryOne<{ mime_type: string; data: Buffer }>(
      `SELECT mime_type, data FROM uploaded_files
       WHERE id = $1 AND folder = $2 AND is_public = TRUE`,
      [uuidMatch[1], folder]
    );
    if (row) {
      return new NextResponse(new Uint8Array(row.data), {
        status: 200,
        headers: {
          "Content-Type": row.mime_type,
          "Cache-Control": "public, max-age=31536000, immutable",
        },
      });
    }
  }

  // 2. Fallback to local disk for any legacy local uploads
  const ext = path.extname(filename).toLowerCase();
  const contentType = MIME_BY_EXT[ext];
  if (!contentType) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const filePath = path.join(process.cwd(), "public", "uploads", folder, filename);
  if (!fs.existsSync(filePath)) {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }

  const buffer = fs.readFileSync(filePath);
  return new NextResponse(buffer, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
