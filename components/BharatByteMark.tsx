/**
 * Original SVG mark for BharatByte: an indigo speech bubble whose tail extends
 * into a small guiding path line, with a warm saffron dot ("voice that guides the way").
 * Used in the header, floating bubble, chat turns, footer, and favicon.
 * variant="light" draws the bubble in white for the indigo header band.
 */
"use client";

interface BharatByteMarkProps {
  className?: string;
  variant?: "default" | "light";
}

export function BharatByteMark({ className = "h-8 w-8", variant = "default" }: BharatByteMarkProps) {
  const bubble = variant === "light" ? "#FFFFFF" : "#1C2260";
  return (
    <svg
      width={36}
      height={36}
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M18 5.5C11.373 5.5 6 10.18 6 15.95c0 3.05 1.5 5.8 3.92 7.72-.22 2.48-1.3 4.65-3.38 6.33 3.05-.36 5.66-1.56 7.66-3.25 1.2.3 2.48.46 3.8.46 6.627 0 12-4.68 12-10.45C30 10.18 24.627 5.5 18 5.5Z"
        fill={bubble}
      />
      {/* Tail path line guiding outward */}
      <path
        d="M6.8 30.2c4.4-.55 7.8-2.3 10.4-5.1"
        stroke={bubble}
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      {/* Warm marigold beacon dot */}
      <circle cx="18" cy="15.8" r="3.6" fill="#F2A12E" />
    </svg>
  );
}
