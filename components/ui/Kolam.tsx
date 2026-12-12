/**
 * Inline decorative Kolam motif SVG (centre circle, four looping petals, dot grid).
 * Strictly aria-hidden and decorative; never placed behind low-contrast body text.
 */
import type { CSSProperties } from "react";

export interface KolamProps {
  /** Pixel width and height for intrinsic SVG sizing without layout shift. */
  size?: number;
  /** Stroke and dot colour. Defaults to currentColor. */
  color?: string;
  /** Opacity applied cleanly on the root SVG. */
  opacity?: number;
  /** Optional className for positioning (e.g. pointer-events-none absolute). */
  className?: string;
  /** Draws the 4 petals sequentially when used on completion celebrations. */
  animatePetals?: boolean;
  /** Duration of each petal draw in milliseconds. */
  petalDurationMs?: number;
  style?: CSSProperties;
}

const PETAL_PATHS = [
  // Top petal loop
  "M60 44 C44 26, 44 12, 60 12 C76 12, 76 26, 60 44",
  // Right petal loop
  "M76 60 C94 44, 108 44, 108 60 C108 76, 94 76, 76 60",
  // Bottom petal loop
  "M60 76 C76 94, 76 108, 60 108 C44 108, 44 94, 60 76",
  // Left petal loop
  "M44 60 C26 76, 12 76, 12 60 C12 44, 26 44, 44 60",
] as const;

const DOT_POINTS: ReadonlyArray<[number, number]> = [
  [30, 30],
  [90, 30],
  [30, 90],
  [90, 90],
  [60, 26],
  [94, 60],
  [60, 94],
  [26, 60],
];

export function Kolam({
  size = 120,
  color = "currentColor",
  opacity = 0.2,
  className = "",
  animatePetals = false,
  petalDurationMs = 400,
  style,
}: KolamProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={`pointer-events-none shrink-0 ${className}`}
      style={{ opacity, color, ...style }}
    >
      {animatePetals && (
        <style>{`
          @keyframes bb-kolam-petal-draw {
            from { stroke-dashoffset: 120; }
            to { stroke-dashoffset: 0; }
          }
          @media (prefers-reduced-motion: reduce) {
            .bb-kolam-petal-anim {
              animation: none !important;
              stroke-dashoffset: 0 !important;
            }
          }
        `}</style>
      )}
      {DOT_POINTS.map(([cx, cy]) => (
        <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="2.6" fill="currentColor" />
      ))}
      {PETAL_PATHS.map((d, idx) => (
        <path
          key={d}
          d={d}
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={animatePetals ? "bb-kolam-petal-anim" : undefined}
          style={
            animatePetals
              ? {
                  strokeDasharray: 120,
                  strokeDashoffset: 120,
                  animation: `bb-kolam-petal-draw ${petalDurationMs}ms ease-out ${idx * petalDurationMs}ms forwards`,
                }
              : undefined
          }
        />
      ))}
      <circle cx="60" cy="60" r="16" stroke="currentColor" strokeWidth="2.5" />
      <circle cx="60" cy="60" r="4.5" fill="currentColor" />
    </svg>
  );
}
