/**
 * PageHeader: a page or section title, an optional one-line description and actions
 * on the right (they wrap below on narrow screens).
 */
import type { ReactNode } from "react";

export function PageHeader({
  title,
  description,
  actions,
  level = 1,
  size = "family",
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  level?: 1 | 2;
  size?: "family" | "elder";
}) {
  const Heading = level === 1 ? "h1" : "h2";
  const titleSize =
    size === "elder"
      ? "font-display text-[calc(28px*var(--text-scale))]"
      : "font-display text-[24px]";
  const descSize = size === "elder" ? "type-body" : "text-[16px]";
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0 space-y-1">
        <Heading className={`${titleSize} font-bold leading-tight text-ink`}>{title}</Heading>
        {description && <p className={`${descSize} text-muted`}>{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
