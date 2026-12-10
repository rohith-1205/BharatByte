/**
 * SectionTitle: an IconTile plus a 600-weight ink title, the standard top of a
 * colour-coded card. Pass `as` to choose the heading level, and `stack` to put the
 * tile above a long title on phones so words are never split.
 */
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { IconTile } from "@/components/ui/IconTile";
import type { Tone } from "@/components/ui/tones";

export function SectionTitle({
  icon,
  tone,
  as: Tag = "h2",
  size = "elder",
  stack = false,
  className = "",
  children,
}: {
  icon: LucideIcon;
  tone: Tone;
  as?: "h2" | "h3" | "p";
  size?: "elder" | "family";
  stack?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const text =
    size === "elder" ? "text-[calc(20px*var(--text-scale))] leading-snug" : "text-[18px] leading-snug";
  return (
    <div
      className={`flex gap-3 ${stack ? "flex-col items-start sm:flex-row sm:items-center" : "items-center"} ${className}`}
    >
      <IconTile icon={icon} tone={tone} />
      <Tag className={`min-w-0 break-words font-semibold text-ink ${text}`}>{children}</Tag>
    </div>
  );
}
