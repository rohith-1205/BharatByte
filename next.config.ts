/**
 * Next.js configuration for BharatByte.
 * Uses standalone output for portable deployment and compiles app/sw.ts to public/sw.js
 * in production builds only.
 */
import withSerwistInit from "@serwist/next";
import type { NextConfig } from "next";

const withSerwist = withSerwistInit({
  swSrc: "app/sw.ts",
  swDest: "public/sw.js",
  disable: process.env.NODE_ENV !== "production",
  reloadOnOnline: false,
});

const nextConfig: NextConfig = {
  output: "standalone",
};

export default withSerwist(nextConfig);
