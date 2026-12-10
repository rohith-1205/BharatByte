/**
 * Card: the one surface (white, hairline border, 12px radius, soft shadow).
 * padding "md" = 24px for elder cards, "sm" = 16px for dense family lists.
 * accent="left" adds a quiet primary rule on the left, used for replies.
 */
import type { HTMLAttributes, ReactNode } from "react";

interface CardProps extends HTMLAttributes<HTMLElement> {
  as?: "div" | "section" | "article" | "aside" | "li";
  padding?: "none" | "sm" | "md";
  accent?: "none" | "left";
  children: ReactNode;
}

const PADDING = { none: "", sm: "p-4", md: "p-6" };

export function Card({
  as: Tag = "div",
  padding = "md",
  accent = "none",
  className = "",
  children,
  ...rest
}: CardProps) {
  const accentClass = accent === "left" ? "border-l-4 border-l-primary" : "";
  return (
    <Tag
      className={`rounded-card border border-line bg-surface shadow-soft ${PADDING[padding]} ${accentClass} ${className}`}
      {...rest}
    >
      {children}
    </Tag>
  );
}
