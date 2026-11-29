/**
 * Original BharatByte emblem: voice waves inside a rounded speech badge.
 * Used in the header, floating helper bubble, and assistant chat messages.
 */
"use client";

interface BharatByteMarkProps {
  className?: string;
}

export function BharatByteMark({ className = "h-7 w-7" }: BharatByteMarkProps) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect width="36" height="36" rx="11" fill="#2B3A8F" />
      <path
        d="M18 8C12.477 8 8 12.1 8 17.16c0 2.68 1.26 5.09 3.27 6.76l-.94 4.08 4.24-2.02c1.07.31 2.22.48 3.43.48 5.523 0 10-4.1 10-9.3C28 12.1 23.523 8 18 8Z"
        fill="#F28C28"
      />
      <path
        d="M14 14.5v5.3M18 12.2v9.8M22 15.2v3.9"
        stroke="#FFFFFF"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    </svg>
  );
}
