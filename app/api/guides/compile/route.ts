/**
 * POST /api/guides/compile
 * Compiles a family TeachRequest (steps array or dictatedText) into a Guide v2 draft
 * using rule compilation + optional LLM tidy-up, runs guideLint, and returns
 * { draft, safety } without saving anything to Postgres. Rate limited: 10/min/family.
 *
 * "Draft steps with AI" mode (draftWithAI: true): only app + task + language are
 * needed; the optional LLM drafts up to 6 steps, which still go through the rule
 * compiler and guideLint, and come back as { draft, safety, aiDraft: true }.
 * Nothing is ever published here: the family must review and tap Approve.
 */
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { LangSchema } from "@/lib/contracts/guide";
import { getDb } from "@/lib/db/client";
import { elders } from "@/lib/db/schema";
import {
  draftStepsWithLLM,
  isLlmConfigured,
  tidyGuideWithLLM,
} from "@/lib/guides/compileLLM";
import { compileGuideFromRules, splitSteps } from "@/lib/guides/compileRules";
import { guideLint } from "@/lib/guides/guideLint";
import { UuidSchema } from "@/lib/guides/serverHelpers";
import { requireFamilySession } from "@/lib/security/familySession";
import { requireJson, requireSameOrigin } from "@/lib/security/guard";
import { apiError, json } from "@/lib/security/http";
import { checkRateLimit } from "@/lib/security/rateLimit";

export const runtime = "nodejs";

const CompileBodySchema = z
  .object({
    elderId: z.string().min(1),
    language: LangSchema,
    app: z.string().trim().min(1).max(80),
    task: z.string().trim().min(1).max(120),
    steps: z.array(z.string().trim().min(1)).max(20).optional(),
    dictatedText: z.string().trim().min(1).max(4000).optional(),
    phrases: z.array(z.string().trim().min(1)).max(8).optional(),
    tidyWithAI: z.boolean().optional().default(false),
    draftWithAI: z.boolean().optional().default(false),
  })
  .refine(
    (data) =>
      data.draftWithAI ||
      (Array.isArray(data.steps) && data.steps.length > 0) ||
      Boolean(data.dictatedText),
    {
      message: "Provide steps or dictatedText.",
    }
  );

export async function POST(request: Request) {
  const originError = requireSameOrigin(request);
  if (originError) return originError;

  const jsonError = requireJson(request);
  if (jsonError) return jsonError;

  const db = await getDb();
  if (!db) {
    return apiError("not_configured", "Family features need a database.", 503);
  }

  const auth = await requireFamilySession(request, db);
  if (!auth.ok) return auth.response;
  const family = auth.family;

  const rl = checkRateLimit(`guides_compile:${family.id}`, 10, 60_000);
  if (!rl.allowed) {
    return apiError(
      "rate_limited",
      "Too many compile requests. Please wait a minute.",
      429
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError("bad_request", "Invalid JSON body.", 400);
  }

  const parsed = CompileBodySchema.safeParse(body);
  if (!parsed.success) {
    return apiError("bad_request", "Invalid compile request payload.", 400);
  }

  if (!UuidSchema.safeParse(parsed.data.elderId).success) {
    return apiError("bad_request", "Elder not found.", 404);
  }

  const ownedElder = await db
    .select({ id: elders.id })
    .from(elders)
    .where(
      and(
        eq(elders.id, parsed.data.elderId),
        eq(elders.familyId, family.id)
      )
    )
    .limit(1);

  if (!ownedElder[0]) {
    return apiError("bad_request", "Elder not found.", 404);
  }

  // "Draft steps with AI": let the LLM suggest steps, then lint them like any other draft.
  if (parsed.data.draftWithAI) {
    if (!isLlmConfigured()) {
      return apiError("not_configured", "AI drafting is not switched on.", 503);
    }

    const aiSteps = await draftStepsWithLLM({
      app: parsed.data.app,
      task: parsed.data.task,
      language: parsed.data.language,
    });
    if (!aiSteps || aiSteps.length === 0) {
      return apiError(
        "bad_request",
        "The AI could not draft steps right now. Please write them yourself.",
        502
      );
    }

    const ruleDraft = compileGuideFromRules({
      elderId: parsed.data.elderId,
      familyId: family.id,
      language: parsed.data.language,
      app: parsed.data.app,
      task: parsed.data.task,
      steps: aiSteps.map((step) => step.text),
      phrases: parsed.data.phrases,
    });

    // Prefer the AI's suggested button words; keep the rule-extracted ones as a fallback.
    const aiDraft = {
      ...ruleDraft,
      steps: ruleDraft.steps.map((step, idx) => {
        const suggested = aiSteps[idx]?.targetWords ?? [];
        return suggested.length > 0 ? { ...step, target_words: suggested } : step;
      }),
    };

    return json({ draft: aiDraft, safety: guideLint(aiDraft), aiDraft: true }, 200);
  }

  const resolvedSteps =
    parsed.data.steps && parsed.data.steps.length > 0
      ? parsed.data.steps
      : splitSteps(parsed.data.dictatedText ?? "");

  let draft = compileGuideFromRules({
    elderId: parsed.data.elderId,
    familyId: family.id,
    language: parsed.data.language,
    app: parsed.data.app,
    task: parsed.data.task,
    steps: resolvedSteps,
    phrases: parsed.data.phrases,
  });

  if (parsed.data.tidyWithAI) {
    draft = await tidyGuideWithLLM(draft);
  }

  const safety = guideLint(draft);
  return json({ draft, safety }, 200);
}
