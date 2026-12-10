/**
 * Password box with a big Show/Hide button and an optional colourful strength hint.
 * Used by the family log in, sign up, recover, set-login and change-password forms.
 */
"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { passwordStrengthHint } from "@/lib/accountClient";

// Weak to strong: muted, warning, primary, success (design tokens).
const STRENGTH_BAR = ["bg-line", "bg-warning", "bg-primary", "bg-success"];
const STRENGTH_TEXT = ["text-muted", "text-warning-ink", "text-primary", "text-success-ink"];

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
      <label htmlFor={id} className="mb-1.5 block text-[15px] font-bold text-ink">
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
          className="min-h-12 w-full min-w-0 rounded-control border border-line bg-surface px-4 text-[16px] text-ink hover:border-muted"
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
          className="inline-flex min-h-12 shrink-0 items-center gap-1.5 rounded-control border border-line bg-surface px-3 text-[15px] font-bold text-primary transition-colors duration-150 ease-calm hover:border-primary hover:bg-primary-soft"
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
                className={`h-2 flex-1 rounded-full transition-colors ${
                  hint.level >= bar ? STRENGTH_BAR[hint.level] : "bg-line"
                }`}
              />
            ))}
          </div>
          <p className={`mt-1 text-[15px] font-bold ${STRENGTH_TEXT[hint.level]}`}>
            Password strength: {hint.label}
          </p>
        </div>
      )}
    </div>
  );
}
