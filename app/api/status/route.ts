/**
 * GET /api/status
 * Reports whether optional SARVAM_API_KEY and LLM_API_KEY (+ valid LLM_PROVIDER)
 * are configured on the server, plus whether the active LLM provider supports vision,
 * and checks Postgres health + query latency when configured.
 * Never returns or exposes secret values or connection URLs.
 */
import { NextResponse } from "next/server";
import { checkDbHealth } from "@/lib/db/client";

export const runtime = "nodejs";

const VISION_PROVIDERS = new Set(["anthropic", "gemini"]);

export async function GET() {
  const sarvam = Boolean(process.env.SARVAM_API_KEY?.trim());
  const provider = process.env.LLM_PROVIDER?.trim().toLowerCase() ?? "";
  const hasLlmKey = Boolean(process.env.LLM_API_KEY?.trim());
  const llm = hasLlmKey && (provider === "anthropic" || provider === "gemini");
  const vision = llm && VISION_PROVIDERS.has(provider);

  const startedAt = performance.now();
  const db = await checkDbHealth(2500);
  const dbLatencyMs =
    db === "ok" ? Math.max(0, Math.round(performance.now() - startedAt)) : null;

  return NextResponse.json(
    { sarvam, llm, vision, db, dbLatencyMs },
    { status: 200 }
  );
}
