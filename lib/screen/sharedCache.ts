/**
 * Shared Cache Storage constants for the local PWA Share Target flow.
 * The service worker saves a shared screenshot here and redirects to /screen?shared=1
 * so image bytes remain strictly on-device.
 */
export const SHARED_SCREENSHOT_CACHE = "bharatbyte-shared-screenshot-v1";
export const SHARED_SCREENSHOT_KEY = "/__shared-screenshot";
