import { NextResponse } from "next/server";
import { getSessionUser, isSuperAdmin } from "@/lib/auth";
import { savePublicBrandLogo } from "@/lib/storage";
import { getSetting, updateSetting } from "@/lib/settings";
import { logAudit } from "@/lib/audit";

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!isSuperAdmin(user)) {
    return NextResponse.json({ error: "Super Administrator access required." }, { status: 403 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Please select a logo image file." }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const saved = await savePublicBrandLogo(buffer);

    const current = await getSetting("business_profile");
    await updateSetting("business_profile", { ...current, logoUrl: saved.publicUrl }, user!.id);

    await logAudit({
      actorId: user!.id,
      actorEmail: user!.email,
      action: "company_logo_uploaded",
      entityType: "store_settings",
      entityId: "business_profile",
      details: { logoUrl: saved.publicUrl },
    });

    return NextResponse.json({ logoUrl: saved.publicUrl, message: "Company logo uploaded." }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to upload company logo." },
      { status: 400 }
    );
  }
}
