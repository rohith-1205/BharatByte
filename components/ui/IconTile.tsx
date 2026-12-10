/**
 * IconTile: a 40px rounded square with a 10% tone tint and the tone's icon colour.
 * Sits at the start of a card title or row so the colour tells you what it is about.
 */
import type { LucideIcon } from "lucide-react";
import { TONE_TILE, type Tone } from "@/components/ui/tones";

export function IconTile({
  icon: Icon,
  tone,
  className = "",
}: {
  icon: LucideIcon;
  tone: Tone;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-control ${TONE_TILE[tone]} ${className}`}
    >
      <Icon className="h-5 w-5" />
    </span>
  );
}
