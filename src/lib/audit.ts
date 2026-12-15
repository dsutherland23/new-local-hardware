import { query } from "./db";

const SENSITIVE_KEYS = new Set([
  "password",
  "passwordHash",
  "password_hash",
  "cvv",
  "cardNumber",
  "card_number",
  "secret",
  "token",
  "mfa_secret",
]);

function sanitizeObject(obj: unknown): unknown {
  if (!obj || typeof obj !== "object") return obj;
  if (Array.isArray(obj)) return obj.map(sanitizeObject);
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    if (SENSITIVE_KEYS.has(k)) {
      out[k] = "[REDACTED]";
    } else {
      out[k] = sanitizeObject(v);
    }
  }
  return out;
}

export async function logAudit(params: {
  actorId?: string | null;
  actorEmail?: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  details?: Record<string, unknown>;
  ipAddress?: string | null;
}): Promise<void> {
  try {
    await query(
      `INSERT INTO audit_logs (actor_id, actor_email, action, entity_type, entity_id, details_json, ip_address)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)`,
      [
        params.actorId ?? null,
        params.actorEmail ?? "system",
        params.action,
        params.entityType,
        params.entityId ?? null,
        JSON.stringify(sanitizeObject(params.details ?? {})),
        params.ipAddress ?? null,
      ]
    );
  } catch (err) {
    console.error("Failed to write audit log:", err);
  }
}

export async function logSystemError(params: {
  level?: "warn" | "error" | "critical";
  source: string;
  message: string;
  context?: Record<string, unknown>;
}): Promise<void> {
  try {
    await query(
      `INSERT INTO system_errors (level, source, message, context_json)
       VALUES ($1, $2, $3, $4::jsonb)`,
      [
        params.level ?? "error",
        params.source,
        params.message,
        JSON.stringify(sanitizeObject(params.context ?? {})),
      ]
    );
  } catch (err) {
    console.error("Failed to write system error:", err);
  }
}
