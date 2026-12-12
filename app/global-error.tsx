/**
 * Last-resort error boundary for crashes in the root layout itself.
 * Must render its own <html> and <body>. Shows the same friendly
 * "Something went wrong. Let's go back." screen and logs only the error message.
 */
"use client";

import { useEffect } from "react";
import { FriendlyErrorScreen } from "@/components/FriendlyErrorScreen";
import "./globals.css";

export default function GlobalError({
  error,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("BharatByte app error:", error?.name || "Error");
  }, [error]);

  return (
    <html lang="en">
      <body className="min-h-screen bg-page antialiased">
        <FriendlyErrorScreen kind="error" />
      </body>
    </html>
  );
}
