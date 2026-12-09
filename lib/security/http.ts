/**
 * JSON and standard ApiError response helpers enforcing Cache-Control: no-store
 * on every sensitive family and elder endpoint.
 */
import { NextResponse } from "next/server";
import type { ApiError, ApiErrorCode } from "@/lib/contracts/errors";

/** Returns a JSON response with Cache-Control: no-store. */
export function json<T>(data: T, status: number = 200): NextResponse<T> {
  return NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store",
    },
  });
}

/** Returns a standardized ApiError JSON response with Cache-Control: no-store. */
export function apiError(
  code: ApiErrorCode,
  message: string,
  status: number
): NextResponse<ApiError> {
  return NextResponse.json(
    {
      error: {
        code,
        message,
      },
    },
    {
      status,
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}
