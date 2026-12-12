/**
 * Cookie helpers for BharatByte family (bb_family) and elder (bb_elder) sessions.
 * All session cookies are HttpOnly, Secure, SameSite=Lax, Path=/. The family cookie holds a
 * login-session token and lasts 30 days; the elder phone cookie lasts 180 days.
 */
import type { NextResponse } from "next/server";

export const FAMILY_COOKIE_NAME = "bb_family";
export const ELDER_COOKIE_NAME = "bb_elder";
export const DEVICE_COOKIE_NAME = "bb_device";
export const SESSION_COOKIE_MAX_AGE_SECONDS = 180 * 24 * 60 * 60;
export const FAMILY_COOKIE_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

const BASE_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: "lax" as const,
  path: "/",
};

/** Sets the family login-session token cookie (30 days) on the response. */
export function setFamilyCookie(response: NextResponse, sessionToken: string): void {
  response.cookies.set(FAMILY_COOKIE_NAME, sessionToken, {
    ...BASE_COOKIE_OPTIONS,
    maxAge: FAMILY_COOKIE_MAX_AGE_SECONDS,
  });
}

/** Clears the family session cookie. */
export function clearFamilyCookie(response: NextResponse): void {
  response.cookies.set(FAMILY_COOKIE_NAME, "", {
    ...BASE_COOKIE_OPTIONS,
    maxAge: 0,
  });
}

/** Sets the paired elder device session cookie on the response. */
export function setElderCookie(response: NextResponse, rawKey: string): void {
  response.cookies.set(ELDER_COOKIE_NAME, rawKey, {
    ...BASE_COOKIE_OPTIONS,
    maxAge: SESSION_COOKIE_MAX_AGE_SECONDS,
  });
}

/** Clears the elder device session cookie. */
export function clearElderCookie(response: NextResponse): void {
  response.cookies.set(ELDER_COOKIE_NAME, "", {
    ...BASE_COOKIE_OPTIONS,
    maxAge: 0,
  });
}

/** Sets an opaque HttpOnly device-id cookie used to separate devices behind one Wi-Fi IP. */
export function setDeviceCookie(response: NextResponse, deviceId: string): void {
  response.cookies.set(DEVICE_COOKIE_NAME, deviceId, {
    ...BASE_COOKIE_OPTIONS,
    maxAge: SESSION_COOKIE_MAX_AGE_SECONDS,
  });
}

/** Reads a named cookie value from the standard Cookie header on any Request. */
export function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get("cookie");
  if (!header) return null;

  for (const part of header.split(";")) {
    const eqIndex = part.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = part.slice(0, eqIndex).trim();
    if (key !== name) continue;
    const rawValue = part.slice(eqIndex + 1).trim();
    if (!rawValue) return null;
    try {
      return decodeURIComponent(rawValue);
    } catch {
      return rawValue;
    }
  }
  return null;
}
