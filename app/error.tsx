/**
 * Route-level error boundary: if any page crashes, show a calm
 * "Something went wrong. Let's go back." screen with a big "Back to home" button
 * (en/ta/hi). Logs only the error message, never user data.
 */
"use client";

import { useEffect } from "react";
import { FriendlyErrorScreen } from "@/components/FriendlyErrorScreen";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Log only the error name: never messages, stack traces, or user data.
    console.error("BharatByte page error:", error?.name || "Error");
  }, [error]);

  return <FriendlyErrorScreen kind="error" onBackToHome={reset} />;
}
