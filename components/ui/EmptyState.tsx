/**
 * EmptyState: one line of text and at most one action. No big dashed boxes.
 */
import type { ReactNode } from "react";

export function EmptyState({ text, action }: { text: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-surface px-4 py-4">
      <p className="text-[16px] text-muted">{text}</p>
      {action}
    </div>
  );
}
