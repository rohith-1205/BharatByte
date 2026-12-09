/// <reference lib="webworker" />
/**
 * Service worker for BharatByte PWA offline caching and local-only Share Target handling.
 * Intercepts POST /share-target, saves the shared image into Cache Storage under a single
 * fixed key, and returns a 303 redirect to /screen?shared=1 so no image reaches a server.
 */
import { defaultCache } from "@serwist/next/worker";
import type { PrecacheEntry, SerwistGlobalConfig } from "serwist";
import { Serwist } from "serwist";
import {
  SHARED_SCREENSHOT_CACHE,
  SHARED_SCREENSHOT_KEY,
} from "@/lib/screen/sharedCache";

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

async function handleShareTarget(request: Request): Promise<Response> {
  try {
    const formData = await request.formData();
    const sharedFile = formData.get("screenshot");

    if (sharedFile instanceof Blob && sharedFile.size > 0) {
      const cache = await caches.open(SHARED_SCREENSHOT_CACHE);
      const cachedResponse = new Response(sharedFile, {
        headers: {
          "Content-Type": sharedFile.type || "image/png",
        },
      });
      await cache.put(SHARED_SCREENSHOT_KEY, cachedResponse);
    }
  } catch {
    // Always redirect locally without letting POST /share-target hit the server.
  }

  return Response.redirect(new URL("/screen?shared=1", self.location.origin).href, 303);
}

self.addEventListener("fetch", (event: FetchEvent) => {
  const url = new URL(event.request.url);
  if (
    event.request.method === "POST" &&
    url.origin === self.location.origin &&
    url.pathname === "/share-target"
  ) {
    event.respondWith(handleShareTarget(event.request));
    event.stopImmediatePropagation();
  }
});

// Normalize Windows path separators in generated precache entries so offline OCR & icons match HTTP URLs.
const precacheEntries = (self.__SW_MANIFEST ?? []).map((entry) =>
  typeof entry === "string"
    ? entry.replace(/\\/g, "/")
    : { ...entry, url: entry.url.replace(/\\/g, "/") }
);

// skipWaiting + clientsClaim: an installed app switches to the newest version
// the next time it opens, instead of staying on an old cached build.
const serwist = new Serwist({
  precacheEntries,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: defaultCache,
});

serwist.addEventListeners();
