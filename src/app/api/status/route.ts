/**
 * GET /api/status
 * Reports whether optional AI keys are configured on the server.
 * Always succeeds and returns "key not set" when keys are missing.
 */
import { NextResponse } from "next/server";
import { getOptionalProviderStatus } from "@/lib/serverConfig";

export async function GET() {
  const status = getOptionalProviderStatus();
  return NextResponse.json(status, { status: 200 });
}
