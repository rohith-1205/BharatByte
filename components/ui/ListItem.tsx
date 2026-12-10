/**
 * ListItem: one row in a list. Leading icon, a title with optional badges, a quiet
 * meta line, and trailing actions that wrap under the text on narrow screens.
 */
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export function ListItem({
  icon: Icon,
  iconTone = "muted",
  title,
  badges,
  meta,
  children,
  actions,
  as: Tag = "li",
  className = "",
}: {
  icon?: LucideIcon;
  iconTone?: "muted" | "primary" | "danger" | "warning" | "success";
  title: ReactNode;
  badges?: ReactNode;
  meta?: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
  as?: "li" | "div" | "article";
  className?: string;
}) {
  const tone = {
    muted: "text-muted",
    primary: "text-primary",
    danger: "text-danger",
    warning: "text-warning",
    success: "text-success-ink",
  }[iconTone];
  return (
    <Tag className={`flex flex-wrap items-start gap-3 px-4 py-4 sm:flex-nowrap ${className}`}>
      {Icon && <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${tone}`} aria-hidden="true" />}
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-bold text-ink">{title}</span>
          {badges}
        </div>
        {children}
        {meta && <p className="text-[14px] text-muted tabular-nums">{meta}</p>}
      </div>
      {actions && (
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:shrink-0 sm:justify-end">
          {actions}
        </div>
      )}
    </Tag>
  );
}
