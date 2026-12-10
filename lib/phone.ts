/**
 * Phone number normalization, link formatting (tel:, wa.me), and display formatting
 * for BharatByte's family & elder calling features.
 * Indian mobiles normalize to E.164 ("+91XXXXXXXXXX", starting 6-9, 10 digits);
 * valid international E.164 numbers (+ followed by 8-15 digits) are also accepted.
 * Privacy invariant: normalized numbers must NEVER be put into alerts, summaries,
 * AI requests, logs, or analytics.
 */

/**
 * Normalizes Indian phone numbers (e.g. "98765 43210", "+91 98765-43210",
 * "09876543210") to "+91XXXXXXXXXX" (Indian mobiles must start with 6-9).
 * Also accepts other valid international E.164 numbers ("+" + 8-15 digits).
 * Returns null if the input is empty or invalid.
 */
export function normalizeIndianPhone(input: string): string | null {
  const cleaned = input.trim().replace(/[\s\-().]/g, "");
  if (!cleaned) return null;

  if (cleaned.startsWith("+")) {
    const rest = cleaned.slice(1);
    if (!/^\d{8,15}$/.test(rest)) return null;
    if (rest.startsWith("91")) {
      const local = rest.slice(2);
      if (/^[6-9]\d{9}$/.test(local)) {
        return `+91${local}`;
      }
      return null;
    }
    if (/^[1-9]\d{7,14}$/.test(rest)) {
      return `+${rest}`;
    }
    return null;
  }

  // Strip optional leading trunk "0" for 11-digit domestic format like "09876543210".
  const digits =
    cleaned.length === 11 && cleaned.startsWith("0")
      ? cleaned.slice(1)
      : cleaned;

  if (!/^\d+$/.test(digits)) return null;

  if (/^91[6-9]\d{9}$/.test(digits)) {
    return `+${digits}`;
  }

  if (/^[6-9]\d{9}$/.test(digits)) {
    return `+91${digits}`;
  }

  return null;
}

/** Builds a safe `tel:` href (e.g. "tel:+919876543210") from a stored or raw phone number. */
export function telHref(phone: string): string {
  const normalized = normalizeIndianPhone(phone);
  if (normalized) return `tel:${normalized}`;
  const fallback = phone.trim().replace(/[^\d+]/g, "");
  return fallback ? `tel:${fallback}` : "tel:";
}

/** Builds a WhatsApp `wa.me` href using digits only and optional URI-encoded text. */
export function waHref(phone: string, text?: string): string {
  const normalized = normalizeIndianPhone(phone) ?? phone;
  const digits = normalized.replace(/\D/g, "");
  const base = `https://wa.me/${digits}`;
  if (typeof text === "string" && text.length > 0) {
    return `${base}?text=${encodeURIComponent(text)}`;
  }
  return base;
}

/** Formats "+91XXXXXXXXXX" as "+91 XXXXX XXXXX" for readable display. */
export function formatPhoneForDisplay(phone: string): string {
  const normalized = normalizeIndianPhone(phone) ?? phone.trim();
  const indian = /^\+91(\d{5})(\d{5})$/.exec(normalized);
  if (indian) {
    return `+91 ${indian[1]} ${indian[2]}`;
  }
  return normalized;
}
