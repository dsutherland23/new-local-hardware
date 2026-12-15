import { NextResponse } from "next/server";
import { z } from "zod";
import { query } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

const updateSchema = z.object({
  firstName: z.string().trim().min(1).max(80),
  lastName: z.string().trim().min(1).max(80),
  phone: z.string().trim().min(7).max(30),
});

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json({ profile: user });
}

export async function PATCH(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json();
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Please provide valid name and telephone number." }, { status: 400 });
  }

  await query(
    `UPDATE profiles SET first_name = $1, last_name = $2, phone = $3, updated_at = NOW() WHERE id = $4`,
    [parsed.data.firstName, parsed.data.lastName, parsed.data.phone, user.id]
  );

  return NextResponse.json({ message: "Profile updated successfully." });
}
