/**
 * Badge: a small rounded label for status ("Connected", "New", "Step 1 of 4").
 * Tones carry meaning only: neutral, primary, success, warning, danger, accent (current step).
 * "band" and "bandFamily" are for pills sitting on the indigo header band.
 */
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export type BadgeTone =
  | "neutral"
  | "primary"
  | "success"
  | "warning"
  | "danger"
  | "accent"
  | "band"
  | "bandFamily";

const TONES: Record<BadgeTone, string> = {
  neutral: "border-line bg-page text-muted",
  primary: "border-primary/20 bg-primary-soft text-primary",
  success: "border-success/30 bg-success-soft text-success-ink",
  warning: "border-warning/30 bg-warning-soft text-warning-ink",
  danger: "border-danger/30 bg-danger-soft text-danger-ink",
  // Badges never use marigold (reserved for mic + tap ring); step badges use primary ink.
  accent: "border-primary/25 bg-primary-soft text-primary",
  band: "border-white/25 bg-white/10 text-white",
  bandFamily: "border-white/20 bg-success-strong text-white",
};

export function Badge({
  tone = "neutral",
  size = "md",
  icon: Icon,
  className = "",
  children,
}: {
  tone?: BadgeTone;
  size?: "sm" | "md";
  icon?: LucideIcon;
  className?: string;
  children: ReactNode;
}) {
  const sizeClass = size === "sm" ? "px-2 py-0.5 text-[13px]" : "px-3 py-1 text-[16px]";
  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full border font-bold ${TONES[tone]} ${sizeClass} ${className}`}
    >
      {Icon && <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />}
      <span>{children}</span>
    </span>
  );
}
