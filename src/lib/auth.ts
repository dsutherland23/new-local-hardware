import { cookies } from "next/headers";
import { query, queryOne } from "./db";
import { generateSecureToken, hashToken } from "./password";

export type RoleCode =
  | "customer"
  | "sales_fulfilment_staff"
  | "store_manager"
  | "super_admin";

export interface SessionUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string;
  emailVerified: boolean;
  mfaEnabled: boolean;
  isRestricted: boolean;
  roles: RoleCode[];
}

export const SESSION_COOKIE_NAME = "ibh_session";
export const GUEST_CART_COOKIE_NAME = "ibh_guest_cart";
const SESSION_TTL_DAYS = 7;

export function hasRole(user: SessionUser | null, allowed: RoleCode[]): boolean {
  if (!user) return false;
  return user.roles.some((r) => allowed.includes(r));
}

export function isStaff(user: SessionUser | null): boolean {
  return hasRole(user, ["sales_fulfilment_staff", "store_manager", "super_admin"]);
}

export function isManagerOrAdmin(user: SessionUser | null): boolean {
  return hasRole(user, ["store_manager", "super_admin"]);
}

export function isSuperAdmin(user: SessionUser | null): boolean {
  return hasRole(user, ["super_admin"]);
}

export async function createSession(
  userId: string,
  ipAddress?: string | null,
  userAgent?: string | null
): Promise<string> {
  const rawToken = generateSecureToken(32);
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);

  await query(
    `INSERT INTO sessions (user_id, token_hash, ip_address, user_agent, expires_at)
     VALUES ($1, $2, $3, $4, $5)`,
    [userId, tokenHash, ipAddress ?? null, userAgent ?? null, expiresAt]
  );

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });

  return rawToken;
}

export async function destroySession(): Promise<void> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (rawToken) {
    await query("DELETE FROM sessions WHERE token_hash = $1", [hashToken(rawToken)]);
  }
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!rawToken) return null;

  const tokenHash = hashToken(rawToken);
  const row = await queryOne<{
    id: string;
    email: string;
    first_name: string;
    last_name: string;
    phone: string;
    email_verified: boolean;
    mfa_enabled: boolean;
    is_restricted: boolean;
    roles: RoleCode[] | null;
  }>(
    `SELECT p.id, p.email, p.first_name, p.last_name, p.phone,
            p.email_verified, p.mfa_enabled, p.is_restricted,
            array_agg(r.code) FILTER (WHERE r.code IS NOT NULL) AS roles
     FROM sessions s
     JOIN profiles p ON p.id = s.user_id
     LEFT JOIN user_roles ur ON ur.user_id = p.id
     LEFT JOIN roles r ON r.id = ur.role_id
     WHERE s.token_hash = $1 AND s.expires_at > NOW()
     GROUP BY p.id`,
    [tokenHash]
  );

  if (!row || row.is_restricted) {
    return null;
  }

  return {
    id: row.id,
    email: row.email,
    firstName: row.first_name,
    lastName: row.last_name,
    phone: row.phone,
    emailVerified: row.email_verified,
    mfaEnabled: row.mfa_enabled,
    isRestricted: row.is_restricted,
    roles: row.roles ?? ["customer"],
  };
}

export async function getOrCreateGuestToken(): Promise<string> {
  const cookieStore = await cookies();
  const existing = cookieStore.get(GUEST_CART_COOKIE_NAME)?.value;
  if (existing && existing.length >= 24) {
    return existing;
  }
  const token = generateSecureToken(24);
  const expires = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  cookieStore.set(GUEST_CART_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires,
  });
  return token;
}

export async function getGuestToken(): Promise<string | null> {
  const cookieStore = await cookies();
  return cookieStore.get(GUEST_CART_COOKIE_NAME)?.value ?? null;
}
