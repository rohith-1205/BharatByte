/**
 * Tabs: a segmented control. Each option is a button with aria-pressed so screen
 * readers announce which one is on. Used for the language switch and the family login.
 */
import type { LucideIcon } from "lucide-react";

export interface TabOption<T extends string> {
  value: T;
  label: string;
  ariaLabel?: string;
  icon?: LucideIcon;
}

export function Tabs<T extends string>({
  options,
  value,
  onChange,
  groupLabel,
  size = "md",
  className = "",
}: {
  options: ReadonlyArray<TabOption<T>>;
  value: T;
  onChange: (value: T) => void;
  groupLabel: string;
  size?: "md" | "elder";
  className?: string;
}) {
  const height = size === "elder" ? "min-h-[60px] text-[calc(18px*var(--text-scale))]" : "min-h-11 text-[15px]";
  return (
    <div
      role="group"
      aria-label={groupLabel}
      className={`flex rounded-control border border-line bg-page p-1 ${className}`}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        const Icon = opt.icon;
        return (
          <button
            key={opt.value}
            type="button"
            aria-pressed={active}
            aria-label={opt.ariaLabel}
            onClick={() => onChange(opt.value)}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-[8px] px-3 font-bold transition-colors duration-150 ease-calm ${height} ${
              active
                ? "bg-surface text-primary shadow-soft ring-1 ring-line"
                : "text-muted hover:text-ink"
            }`}
          >
            {Icon && <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />}
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
