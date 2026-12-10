/**
 * Password box with a big Show/Hide button and an optional colourful strength hint.
 * Used by the family log in, sign up, recover, set-login and change-password forms.
 */
"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { passwordStrengthHint } from "@/lib/accountClient";

const STRENGTH_COLOURS = ["#94A3B8", "#F28C28", "#2B3A8F", "#0E9F8E"];

export function PasswordField({
  id,
  label,
  value,
  onChange,
  showStrength = false,
  autoComplete = "current-password",
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  showStrength?: boolean;
  autoComplete?: string;
}) {
  const [visible, setVisible] = useState(false);
  const hint = passwordStrengthHint(value);

  return (
    <div>
      <label htmlFor={id} className="mb-2 block text-[20px] font-extrabold text-[#1A1F36]">
        {label}
      </label>
      <div className="flex gap-2">
        <input
          id={id}
          type={visible ? "text" : "password"}
          value={value}
          maxLength={72}
          autoComplete={autoComplete}
          onChange={(e) => onChange(e.target.value)}
          className="min-h-[56px] w-full min-w-0 rounded-2xl border-2 border-[#2B3A8F]/30 bg-[#FFF8EE] px-4 text-[20px] font-semibold focus:border-[#2B3A8F] focus:outline-none"
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
          className="inline-flex min-h-[56px] shrink-0 items-center gap-1.5 rounded-2xl border-2 border-[#2B3A8F]/25 bg-white px-3 text-[16px] font-bold text-[#2B3A8F] transition hover:border-[#2B3A8F]"
        >
          {visible ? (
            <EyeOff className="h-5 w-5" aria-hidden="true" />
          ) : (
            <Eye className="h-5 w-5" aria-hidden="true" />
          )}
          <span>{visible ? "Hide" : "Show"}</span>
        </button>
      </div>

      {showStrength && (
        <div className="mt-2" aria-live="polite">
          <div className="flex gap-1.5" aria-hidden="true">
            {[1, 2, 3].map((bar) => (
              <span
                key={bar}
                className="h-2 flex-1 rounded-full transition-colors"
                style={{
                  backgroundColor:
                    hint.level >= bar ? STRENGTH_COLOURS[hint.level] : "#E2E8F0",
                }}
              />
            ))}
          </div>
          <p
            className="mt-1 text-[16px] font-bold"
            style={{ color: STRENGTH_COLOURS[hint.level] }}
          >
            Password strength: {hint.label}
          </p>
        </div>
      )}
    </div>
  );
}
