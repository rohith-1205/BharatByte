/**
 * GET /api/status
 * Reports whether the optional SARVAM_API_KEY is configured on the server.
 * Never returns or exposes the API key itself.
 */
import { NextResponse } from "next/server";

export async function GET() {
  const sarvam = Boolean(process.env.SARVAM_API_KEY?.trim());
  return NextResponse.json({ sarvam }, { status: 200 });
}
