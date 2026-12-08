/**
 * Web App Manifest for BharatByte PWA installation and Android Share Target support.
 * Declares standalone display, elder-friendly brand colors, PNG/maskable icons,
 * and a POST /share-target handler intercepted locally by the service worker.
 */
import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "BharatByte",
    short_name: "BharatByte",
    description:
      "Voice-first step-by-step phone help for India's elders with on-device screen reading.",
    start_url: "/",
    display: "standalone",
    background_color: "#FFF8EE",
    theme_color: "#2B3A8F",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-192-maskable.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/icons/icon-512-maskable.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    share_target: {
      action: "/share-target",
      method: "POST",
      enctype: "multipart/form-data",
      params: {
        files: [
          {
            name: "screenshot",
            accept: ["image/*"],
          },
        ],
      },
    },
  };
}
