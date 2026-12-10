/**
 * IconButton: a compact button with an icon and a short visible label (never icon-only).
 * Used for small actions like "More", "Close" and row actions on family screens.
 */
import type { LucideIcon } from "lucide-react";
import type { ButtonHTMLAttributes } from "react";

export function IconButton({
  icon: Icon,
  label,
  className = "",
  type = "button",
  ...rest
}: {
  icon: LucideIcon;
  label: string;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children">) {
  return (
    <button
      type={type}
      className={`inline-flex min-h-11 items-center gap-1.5 rounded-control border border-line bg-surface px-3 text-[15px] font-bold text-ink transition-colors duration-150 ease-calm hover:border-primary hover:text-primary disabled:opacity-50 ${className}`}
      {...rest}
    >
      <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </button>
  );
}
