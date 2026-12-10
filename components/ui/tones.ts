/**
 * Colour = meaning. One tone per kind of thing, used as a 4px left border on cards
 * and as a 40px icon tile with a 10% tint: guide (indigo, steps), family (teal),
 * screen (saffron, screen help), caution (amber, help), safety (red, scams).
 */
export type Tone = "guide" | "family" | "screen" | "caution" | "safety";

export const TONE_BORDER: Record<Tone, string> = {
  guide: "border-l-4 border-l-primary",
  family: "border-l-4 border-l-success",
  screen: "border-l-4 border-l-accent",
  caution: "border-l-4 border-l-warning",
  safety: "border-l-4 border-l-danger",
};

// 10% tint behind an icon in the tone's AA-safe ink colour.
export const TONE_TILE: Record<Tone, string> = {
  guide: "bg-primary/10 text-primary",
  family: "bg-success/10 text-success-ink",
  screen: "bg-accent/10 text-accent-ink",
  caution: "bg-warning/10 text-warning-ink",
  safety: "bg-danger/10 text-danger-ink",
};
