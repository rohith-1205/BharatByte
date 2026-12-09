/**
 * Small network helper so slow networks never hang the app on stage.
 *  - fetchJson: same-origin fetch with an 8-second timeout that reads the JSON body.
 *  - Retry rules: GET retries once after 1 second. POST/DELETE never retry,
 *    EXCEPT POST /api/alerts (the server ignores duplicates within 60 seconds).
 *  - wakeDatabase: fire-and-forget GET /api/health so a sleeping database
 *    (e.g. Neon) starts waking before the user taps anything.
 */

/** Give up on a request after this long. */
export const FETCH_TIMEOUT_MS = 8000;
/** Wait this long before the single automatic retry. */
export const RETRY_DELAY_MS = 1000;

/** Why a request failed before we got any HTTP response. */
export type NetFailure = "timeout" | "network";

/** Thrown by fetchJson when no HTTP response arrived (offline, timeout, DNS...). */
export class NetError extends Error {
  readonly kind: NetFailure;

  constructor(kind: NetFailure) {
    super(kind === "timeout" ? "Request timed out" : "Network request failed");
    this.name = "NetError";
    this.kind = kind;
  }
}

export interface FetchJsonResult {
  /** The HTTP response (status, headers). */
  response: Response;
  /** Parsed JSON body, or null when the body was empty / not JSON. */
  body: unknown;
}

export interface FetchJsonOptions {
  /** Override the 8-second timeout (mainly for tests). */
  timeoutMs?: number;
  /** Override the 1-second retry delay (mainly for tests). */
  retryDelayMs?: number;
}

/**
 * Decides whether a request may be retried automatically.
 * GET is always safe to repeat. Of the writes, only POST /api/alerts is,
 * because the server treats a repeat within 60 seconds as the same alert.
 */
export function canRetry(url: string, method = "GET"): boolean {
  const upper = method.toUpperCase();
  if (upper === "GET" || upper === "HEAD") return true;
  const path = url.split("?")[0];
  return upper === "POST" && path === "/api/alerts";
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** One attempt: fetch with a timeout, then read the JSON body (if any). */
async function attempt(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<FetchJsonResult> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    const response = await fetch(url, {
      credentials: "same-origin",
      ...init,
      signal: controller.signal,
    });

    let body: unknown = null;
    try {
      body = await response.json();
    } catch {
      body = null;
    }
    return { response, body };
  } catch {
    throw new NetError(timedOut ? "timeout" : "network");
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetches a same-origin JSON endpoint with an 8-second timeout.
 * Retries once after 1 second (only where canRetry allows) when no response
 * arrived at all: the network failed or the request timed out. A real HTTP
 * answer (even an error) is returned as-is so the caller can show it.
 * Throws NetError when no response could be obtained.
 */
export async function fetchJson(
  url: string,
  init: RequestInit = {},
  options: FetchJsonOptions = {},
): Promise<FetchJsonResult> {
  const timeoutMs = options.timeoutMs ?? FETCH_TIMEOUT_MS;
  const retryDelayMs = options.retryDelayMs ?? RETRY_DELAY_MS;
  const retryAllowed = canRetry(url, init.method ?? "GET");

  try {
    return await attempt(url, init, timeoutMs);
  } catch (error) {
    if (!retryAllowed) throw error;
  }

  // Exactly one retry, after a short pause.
  await wait(retryDelayMs);
  return attempt(url, init, timeoutMs);
}

/**
 * Starts waking the database in the background (result ignored).
 * Call once when /family, /connect or the elder home loads.
 */
export function wakeDatabase(): void {
  try {
    void fetch("/api/health", { method: "GET", cache: "no-store" }).catch(
      () => {},
    );
  } catch {
    // Never let a wake-up ping break the page.
  }
}
