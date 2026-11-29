/**
 * GET /api/health
 * Simple liveness endpoint for Docker and deployment health checks.
 */
import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({ ok: true }, { status: 200 });
}
