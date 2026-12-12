/**
 * Next.js middleware assigning an opaque HttpOnly device-id cookie (bb_device) on first visit.
 * Keeps mentors/elders sharing one venue Wi-Fi IP separated for per-device rate limiting.
 */
import { NextResponse, type NextRequest } from "next/server";
import { DEVICE_COOKIE_NAME, setDeviceCookie } from "@/lib/security/cookies";

export function middleware(request: NextRequest) {
  const response = NextResponse.next();
  if (!request.cookies.get(DEVICE_COOKIE_NAME)?.value) {
    setDeviceCookie(response, crypto.randomUUID());
  }
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|sw\\.js|favicon\\.ico|icons/|tesseract/).*)",
  ],
};
