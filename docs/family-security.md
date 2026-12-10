# BharatByte Family & Pairing Security

This document explains how family accounts and elder phone pairing stay protected without third-party auth servers. Families log in with email + password; elders never log in (their phone is paired).

## Keys & Hashes (`lib/security/keys.ts`)
- Every family session token (`bb_family`) and elder device key (`bb_elder`) is generated from 32 cryptographically random bytes (`base64url`).
- The database stores **only** the SHA-256 hex digest (`family_sessions.token_hash`, `device_key_hash`, `code_hash`). Raw keys and pairing codes never sit on disk and never appear in JSON response bodies.
- Hash checks use constant-time `crypto.timingSafeEqual` (`safeEqual`).

## Cookies (`lib/security/cookies.ts`)
- Session tokens live exclusively in `HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/` cookies: 30-day `Max-Age` for families (`bb_family`), 180 days for elder phones (`bb_elder`).
- JavaScript running in the browser cannot read or copy these tokens.
- All responses from family, elder, pairing, and health endpoints send `Cache-Control: no-store`.

## Family Login (`lib/security/password.ts`, `lib/security/familySession.ts`, migration `0006_family_login`)
- **Passwords** are hashed with Node's built-in scrypt (N=16384, r=8, p=1, 64-byte key, random 16-byte salt) and stored as `scrypt$16384$8$1$<salt b64>$<hash b64>`. Checks use `crypto.timingSafeEqual`. Rules: 8-72 characters, not the email, not one of the 50 most common passwords.
- **Sessions**: `family_sessions` rows hold the SHA-256 of a 256-bit random token, a device label (e.g. "Chrome on Windows"), and a 30-day sliding expiry (extended when used and last marked more than a day ago). `requireFamilySession()` is the single check used by every family route; revoked or expired sessions get `401`.
- **Login** (`POST /api/family/login`) answers wrong email and wrong password with the same `401 "Email or password is wrong"`, spending the same scrypt time. 5 tries per 15 minutes per IP **and** per email.
- **Recovery code**: 4 words + a 2-digit number (`mango-river-lamp-tiger-42`), shown once at signup / set-login / recovery; only its SHA-256 is stored. `POST /api/family/recover` resets the password, revokes every session, signs this browser in and issues a new code (the old code stops working). Rate limited like login.
- **Devices**: `GET /api/family/sessions`, `DELETE /api/family/sessions/[id]`, `POST /api/family/logout`, `POST /api/family/logout-all` (`keepCurrent` optional). `POST /api/family/change-password` signs out the other devices.
- **Old families** (raw family key in the cookie): `GET /api/family` accepts that key once, rotates `key_hash` so it never works again, sets a session cookie, and the dashboard shows "Secure your family: set an email and password" (`POST /api/family/set-login`). Other routes refuse raw keys.
- No email is sent; passwords, tokens and recovery codes are never logged.

## Origin & Content-Type Guards (`lib/security/guard.ts`)
- Every mutating endpoint (`POST`, `DELETE`, `PUT`, `PATCH`) verifies `Content-Type: application/json` and checks the `Origin` header before reading the database.
- The app resolves its own origin from `x-forwarded-proto` + `x-forwarded-host` (for Vercel and reverse proxies), `request.url`, and optional `NEXT_PUBLIC_APP_URL`. Missing or cross-origin `Origin` headers receive `403 forbidden`.

## Pairing Codes & Rate Limits (`lib/security/wordlist.ts`, `lib/security/rateLimit.ts`)
- Pairing codes pick 3 random words from a 1000+ lowercase letter-only English wordlist (`e.g. river-mango-lamp`). Because they contain zero digits, privacy redaction never alters them.
- Each pairing code is valid for 10 minutes, replaces any older unused code for that elder, and becomes permanently spent (`used_at`) on its first claim.
- In-memory fixed-window rate limits cap creation at 5 codes per minute per family and claims at 10 tries per minute per client IP (`429 rate_limited`).

## Ownership, Revoke & Delete
- Creating pairing codes, revoking devices, and deleting elders filter every database query by `family_id` of the signed-in family session. Requests against another family's elder return `404`.
- **Revoke** (`POST /api/family/elders/[id]/revoke`) sets `revoked_at` and clears `device_key_hash`, immediately signing out that phone (`401` on `GET /api/elder/me`).
- **Delete** (`DELETE /api/family/elders/[id]`) removes the elder row and cascades deletion to all of its pairing codes.

## Limits for the Finale
- Rate limits are held in process memory (`Map`), so a multi-instance production rollout later needs a shared store such as Redis.
- Recovery is by recovery code only (no email sending). A family that loses both its password and recovery code cannot get back in.
