/**
 * GET /api/health
 * Liveness + database readiness endpoint for Docker and deployment checks.
 * Reports db status as "ok" | "down" | "not_configured" without exposing URLs or secrets.
 */
import { checkDbHealth } from "@/lib/db/client";
import { json } from "@/lib/security/http";

export const runtime = "nodejs";

export async function GET() {
  const db = await checkDbHealth(2000);
  return json({ ok: true, db }, 200);
}
