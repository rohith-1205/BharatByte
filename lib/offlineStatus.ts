/**
 * Client-side check for offline readiness.
 * Never asks the server: verifies both a controlling Service Worker AND Cache Storage
 * entries containing the app shell and cached guide/app bundles on this device.
 */
export async function checkOfflineGuidesReady(): Promise<boolean> {
  if (
    typeof navigator === "undefined" ||
    !("serviceWorker" in navigator) ||
    !navigator.serviceWorker.controller ||
    typeof caches === "undefined"
  ) {
    return false;
  }

  try {
    const cacheNames = await caches.keys();
    let hasAppShell = false;
    let hasGuideData = false;
    const origin =
      typeof window !== "undefined" ? window.location.origin : "http://localhost";

    for (const name of cacheNames) {
      const cache = await caches.open(name);
      const requests = await cache.keys();
      for (const req of requests) {
        const pathname = new URL(req.url, origin).pathname;
        if (pathname === "/" || pathname === "/how-it-works") {
          hasAppShell = true;
        }
        if (
          pathname.startsWith("/_next/static/") ||
          pathname === "/api/elder/guides"
        ) {
          hasGuideData = true;
        }
      }
    }

    return hasAppShell && hasGuideData;
  } catch {
    return false;
  }
}
