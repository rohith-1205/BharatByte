# BharatByte Family & Pairing Security

This document explains how family accounts and elder phone pairing stay protected without requiring passwords or third-party auth servers.

## Keys & Hashes (`lib/security/keys.ts`)
- Every family session key (`bb_family`) and elder device key (`bb_elder`) is generated from 32 cryptographically random bytes (`base64url`).
- The database stores **only** the SHA-256 hex digest (`key_hash`, `device_key_hash`, `code_hash`). Raw keys and pairing codes never sit on disk and never appear in JSON response bodies.
- Hash checks use constant-time `crypto.timingSafeEqual` (`safeEqual`).

## Cookies (`lib/security/cookies.ts`)
- Session tokens live exclusively in `HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/` cookies with a 180-day `Max-Age`.
- JavaScript running in the browser cannot read or copy these tokens.
- All responses from family, elder, pairing, and health endpoints send `Cache-Control: no-store`.

## Origin & Content-Type Guards (`lib/security/guard.ts`)
- Every mutating endpoint (`POST`, `DELETE`, `PUT`, `PATCH`) verifies `Content-Type: application/json` and checks the `Origin` header before reading the database.
- The app resolves its own origin from `x-forwarded-proto` + `x-forwarded-host` (for Vercel and reverse proxies), `request.url`, and optional `NEXT_PUBLIC_APP_URL`. Missing or cross-origin `Origin` headers receive `403 forbidden`.

## Pairing Codes & Rate Limits (`lib/security/wordlist.ts`, `lib/security/rateLimit.ts`)
- Pairing codes pick 3 random words from a 1000+ lowercase letter-only English wordlist (`e.g. river-mango-lamp`). Because they contain zero digits, privacy redaction never alters them.
- Each pairing code is valid for 10 minutes, replaces any older unused code for that elder, and becomes permanently spent (`used_at`) on its first claim.
- In-memory fixed-window rate limits cap creation at 5 codes per minute per family and claims at 10 tries per minute per client IP (`429 rate_limited`).

## Ownership, Revoke & Delete
- Creating pairing codes, revoking devices, and deleting elders filter every database query by `family_id` matching the signed-in `bb_family` cookie. Requests against another family's elder return `404`.
- **Revoke** (`POST /api/family/elders/[id]/revoke`) sets `revoked_at` and clears `device_key_hash`, immediately signing out that phone (`401` on `GET /api/elder/me`).
- **Delete** (`DELETE /api/family/elders/[id]`) removes the elder row and cascades deletion to all of its pairing codes.

## Limits for the Finale
- Rate limits are held in process memory (`Map`), so a multi-instance production rollout later needs a shared store such as Redis.
- Each family cookie represents a single family browser/device session; multi-device family sign-in and account recovery are out of scope for the finale.
