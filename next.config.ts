/**
 * Next.js configuration for BharatByte.
 * Uses standalone output for portable deployment and compiles app/sw.ts to public/sw.js
 * in production builds only. Adds basic security headers to every route
 * (no Content-Security-Policy on purpose). The microphone stays allowed for our
 * own origin; the OCR worker and service worker are same-origin, so they keep working.
 */
import withSerwistInit from "@serwist/next";
import type { NextConfig } from "next";

const withSerwist = withSerwistInit({
  swSrc: "app/sw.ts",
  swDest: "public/sw.js",
  disable: process.env.NODE_ENV !== "production",
  reloadOnOnline: false,
});

/** Security headers sent with every response. */
export const SECURITY_HEADERS = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  {
    key: "Permissions-Policy",
    value: "microphone=(self), camera=(), geolocation=()",
  },
];

const nextConfig: NextConfig = {
  output: "standalone",
  async headers() {
    return [{ source: "/:path*", headers: SECURITY_HEADERS }];
  },
};

export default withSerwist(nextConfig);
