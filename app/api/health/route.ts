/**
 * GET /api/health
 * Liveness + database readiness endpoint for Docker and deployment checks.
 * Reports db status as "ok" | "down" | "not_configured" (6s timeout) without exposing URLs or secrets.
 */
import { checkDbHealth } from "@/lib/db/client";
import { json } from "@/lib/security/http";

export const runtime = "nodejs";

export async function GET() {
  const db = await checkDbHealth(6000);
  return json({ ok: true, db }, 200);
}
