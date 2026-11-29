/**
 * GET /api/status
 * Reports whether optional SARVAM_API_KEY and LLM_API_KEY (+ valid LLM_PROVIDER)
 * are configured on the server, plus whether the active LLM provider supports vision.
 * Never returns or exposes secret values.
 */
import { NextResponse } from "next/server";

const VISION_PROVIDERS = new Set(["anthropic", "gemini"]);

export async function GET() {
  const sarvam = Boolean(process.env.SARVAM_API_KEY?.trim());
  const provider = process.env.LLM_PROVIDER?.trim().toLowerCase() ?? "";
  const hasLlmKey = Boolean(process.env.LLM_API_KEY?.trim());
  const llm = hasLlmKey && (provider === "anthropic" || provider === "gemini");
  const vision = llm && VISION_PROVIDERS.has(provider);

  return NextResponse.json({ sarvam, llm, vision }, { status: 200 });
}
