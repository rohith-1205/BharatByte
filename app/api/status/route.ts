/**
 * GET /api/status
 * Reports whether optional SARVAM_API_KEY and LLM_API_KEY (+ valid LLM_PROVIDER)
 * are configured on the server. Never returns or exposes secret values.
 */
import { NextResponse } from "next/server";

export async function GET() {
  const sarvam = Boolean(process.env.SARVAM_API_KEY?.trim());
  const provider = process.env.LLM_PROVIDER?.trim().toLowerCase();
  const hasLlmKey = Boolean(process.env.LLM_API_KEY?.trim());
  const llm =
    hasLlmKey && (provider === "anthropic" || provider === "gemini");

  return NextResponse.json({ sarvam, llm }, { status: 200 });
}
