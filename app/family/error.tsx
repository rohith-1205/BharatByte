/**
 * Route-level error boundary for /family: logs only error.name and shows friendly recovery UI.
 */
"use client";

import { useEffect } from "react";
import { FriendlyErrorScreen } from "@/components/FriendlyErrorScreen";

export default function FamilyErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("BharatByte family error:", error?.name || "Error");
  }, [error]);

  return <FriendlyErrorScreen kind="error" onBackToHome={reset} />;
}
