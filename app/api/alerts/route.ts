/**
 * POST /api/alerts and GET /api/alerts
 * Lets a paired elder send structured help/scam/teach alerts built from fixed
 * templates (with 60s deduplication, 6/min rate limit, and 30-day retention cleanup),
 * and lets the paired family fetch the latest 50 alerts newest-first.
 * Only "teach" alerts carry requestText; the server redacts, trims and
 * safety-checks it again before saving.
 */
import { and, desc, eq, gte, isNull, lt } from "drizzle-orm";
import { buildAlertSummary } from "@/lib/alerts/summary";
import { AlertCreateSchema, type AlertView } from "@/lib/contracts/alert";
import { getDb } from "@/lib/db/client";
import { alerts, elders } from "@/lib/db/schema";
import { getElder, touchElderLastSeen } from "@/lib/security/auth";
import { requireFamilySession } from "@/lib/security/familySession";
import {
  cleanTeachRequestText,
  isUnsafeTeachRequest,
} from "@/lib/teachRequest";
import { requireJson, requireSameOrigin } from "@/lib/security/guard";
import { apiError, json } from "@/lib/security/http";
import { checkRateLimit } from "@/lib/security/rateLimit";

export const runtime = "nodejs";

const ALERT_RATE_LIMIT = 6;
const ALERT_RATE_WINDOW_MS = 60 * 1000;
const DEDUP_WINDOW_MS = 60 * 1000;
const RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

export async function GET(request: Request) {
  const db = await getDb();
  if (!db) {
    return apiError("not_configured", "Family features need a database.", 503);
  }

  const auth = await requireFamilySession(request, db);
  if (!auth.ok) return auth.response;
  const family = auth.family;

  const rows = await db
    .select({
      alert: alerts,
      elderName: elders.displayName,
    })
    .from(alerts)
    .innerJoin(elders, eq(alerts.elderId, elders.id))
    .where(eq(alerts.familyId, family.id))
    .orderBy(desc(alerts.createdAt), desc(alerts.id))
    .limit(50);

  const views: AlertView[] = rows.map(({ alert, elderName }) => ({
    id: alert.id,
    elderName,
    kind: alert.kind,
    // Always include elderId so the family dashboard matches contacts by ID, not name.
    elderId: alert.elderId,
    ...(alert.reason ? { reason: alert.reason } : {}),
    ...(alert.requestText ? { requestText: alert.requestText } : {}),
    summary: alert.summary,
    createdAt: alert.createdAt.toISOString(),
    seen: alert.seenAt !== null,
  }));

  return json(views, 200);
}

export async function POST(request: Request) {
  const originError = requireSameOrigin(request);
  if (originError) return originError;

  const jsonError = requireJson(request);
  if (jsonError) return jsonError;

  const db = await getDb();
  if (!db) {
    return apiError("not_configured", "Family features need a database.", 503);
  }

  const session = await getElder(request, db);
  if (!session) {
    return apiError("unauthorized", "Elder device is not signed in.", 401);
  }
  await touchElderLastSeen(db, session.elder);

  const rl = checkRateLimit(
    `alerts:${session.elder.id}`,
    ALERT_RATE_LIMIT,
    ALERT_RATE_WINDOW_MS
  );
  if (!rl.allowed) {
    return apiError(
      "rate_limited",
      "Too many alerts sent. Please wait a minute.",
      429
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return apiError("bad_request", "Invalid JSON body.", 400);
  }

  const parsed = AlertCreateSchema.safeParse(rawBody);
  if (!parsed.success) {
    return apiError("bad_request", "Invalid alert payload.", 400);
  }

  const { kind, reason, guideId, stepId } = parsed.data;

  // Request text rules: required for "teach", forbidden for every other kind.
  let requestText: string | null = null;
  if (kind === "teach") {
    if (!parsed.data.requestText) {
      return apiError("bad_request", "Teach alerts need the request text.", 400);
    }
    // Redact again on the server, then refuse anything that looks like a scam.
    requestText = cleanTeachRequestText(parsed.data.requestText);
    if (
      !requestText ||
      isUnsafeTeachRequest(parsed.data.requestText) ||
      isUnsafeTeachRequest(requestText)
    ) {
      return apiError(
        "bad_request",
        "This request cannot be sent to your family.",
        400
      );
    }
  } else if (parsed.data.requestText !== undefined) {
    return apiError(
      "bad_request",
      "Only teach alerts may include request text.",
      400
    );
  }

  const built = buildAlertSummary({
    elderName: session.elder.displayName,
    kind,
    reason,
    guideId,
    stepId,
    requestText,
  });

  const nowMs = Date.now();
  const retentionCutoff = new Date(nowMs - RETENTION_MS);

  // Enforce 30-day retention per family on every new alert attempt.
  await db
    .delete(alerts)
    .where(
      and(
        eq(alerts.familyId, session.family.id),
        lt(alerts.createdAt, retentionCutoff)
      )
    );

  // Return an existing alert if the same elder sent the same kind/guide/step
  // (and, for teach alerts, the same request text) within 60 seconds.
  const dedupSince = new Date(nowMs - DEDUP_WINDOW_MS);
  const existing = await db
    .select({ id: alerts.id, createdAt: alerts.createdAt })
    .from(alerts)
    .where(
      and(
        eq(alerts.elderId, session.elder.id),
        eq(alerts.kind, kind),
        built.guideId
          ? eq(alerts.guideId, built.guideId)
          : isNull(alerts.guideId),
        built.stepId ? eq(alerts.stepId, built.stepId) : isNull(alerts.stepId),
        requestText
          ? eq(alerts.requestText, requestText)
          : isNull(alerts.requestText),
        gte(alerts.createdAt, dedupSince)
      )
    )
    .orderBy(desc(alerts.createdAt))
    .limit(1);

  if (existing[0]) {
    return json(
      {
        id: existing[0].id,
        createdAt: existing[0].createdAt.toISOString(),
      },
      200
    );
  }

  const [created] = await db
    .insert(alerts)
    .values({
      familyId: session.family.id,
      elderId: session.elder.id,
      kind,
      reason: kind === "scam" ? (reason ?? null) : null,
      guideId: built.guideId,
      stepId: built.stepId,
      summary: built.summary,
      requestText,
    })
    .returning({ id: alerts.id, createdAt: alerts.createdAt });

  return json(
    {
      id: created.id,
      createdAt: created.createdAt.toISOString(),
    },
    201
  );
}
