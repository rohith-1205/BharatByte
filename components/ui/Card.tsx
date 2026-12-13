/**
 * Card: the one surface (white, hairline border, 12px radius, soft shadow).
 * padding "md" = 24px for elder cards, "sm" = 16px for dense family lists.
 * accent="left" adds a quiet primary rule on the left, used for replies.
 * tone adds the 4px colour-meaning border on the left (see components/ui/tones.ts).
 */
import type { HTMLAttributes, ReactNode } from "react";
import { TONE_BORDER, type Tone } from "@/components/ui/tones";

interface CardProps extends HTMLAttributes<HTMLElement> {
  as?: "div" | "section" | "article" | "aside" | "li";
  padding?: "none" | "sm" | "md";
  accent?: "none" | "left";
  tone?: Tone;
  children: ReactNode;
}

const PADDING = { none: "", sm: "p-4", md: "p-4 sm:p-6" };

export function Card({
  as: Tag = "div",
  padding = "md",
  accent = "none",
  tone,
  className = "",
  children,
  ...rest
}: CardProps) {
  const accentClass = tone ? TONE_BORDER[tone] : accent === "left" ? "border-l-4 border-l-primary" : "";
  return (
    <Tag
      className={`rounded-card border border-line bg-surface shadow-soft ${PADDING[padding]} ${accentClass} ${className}`}
      {...rest}
    >
      {children}
    </Tag>
  );
}
