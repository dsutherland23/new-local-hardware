import fs from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { queryOne } from "@/lib/db";
import { getSessionUser, isStaff } from "@/lib/auth";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!isStaff(user)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await context.params;
  const proof = await queryOne<{
    file_path: string;
    original_filename: string;
    mime_type: string;
  }>("SELECT file_path, original_filename, mime_type FROM payment_proofs WHERE id = $1", [id]);

  if (!proof) {
    return NextResponse.json({ error: "Payment proof not found." }, { status: 404 });
  }

  if (proof.file_path.startsWith("db:")) {
    const fileId = proof.file_path.slice(3);
    const row = await queryOne<{ data: Buffer; mime_type: string }>(
      "SELECT data, mime_type FROM uploaded_files WHERE id = $1 AND folder = 'proofs'",
      [fileId]
    );
    if (!row) {
      return NextResponse.json({ error: "File no longer exists." }, { status: 404 });
    }
    return new NextResponse(new Uint8Array(row.data), {
      status: 200,
      headers: {
        "Content-Type": row.mime_type,
        "Content-Disposition": `inline; filename="${proof.original_filename.replace(/"/g, "")}"`,
        "Cache-Control": "private, no-store",
      },
    });
  }

  const fullPath = path.join(process.cwd(), proof.file_path);
  if (!fs.existsSync(fullPath)) {
    return NextResponse.json({ error: "File no longer exists on disk." }, { status: 404 });
  }

  const buffer = fs.readFileSync(fullPath);
  return new NextResponse(buffer, {
    status: 200,
    headers: {
      "Content-Type": proof.mime_type,
      "Content-Disposition": `inline; filename="${proof.original_filename.replace(/"/g, "")}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
