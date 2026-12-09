/**
 * Safe browser-only localStorage helper for optional family parent phone numbers.
 * Never transmitted to the BharatByte server; used only for one-tap tel: links on /family.
 */

const FAMILY_PHONES_KEY = "bharatbyte_family_phones_v1";

export type FamilyPhoneMap = Record<string, string>;

/** Loads saved parent phone numbers keyed by elderId cleanly inside try/catch. */
export function loadFamilyPhones(): FamilyPhoneMap {
  if (typeof window === "undefined") return {};

  try {
    const raw = window.localStorage.getItem(FAMILY_PHONES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    const clean: FamilyPhoneMap = {};
    for (const [key, val] of Object.entries(parsed)) {
      if (typeof val === "string") {
        clean[key] = val;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

/** Saves a single parent's optional local phone number safely inside try/catch. */
export function saveFamilyPhone(
  elderId: string,
  phone: string
): FamilyPhoneMap {
  const current = loadFamilyPhones();
  const next: FamilyPhoneMap = { ...current };
  if (phone.trim()) {
    next[elderId] = phone;
  } else {
    delete next[elderId];
  }

  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(FAMILY_PHONES_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota or private-mode errors safely.
    }
  }

  return next;
}

/** Formats a dialable tel: string or returns null if empty. */
export function toTelHref(rawPhone: string | undefined): string | null {
  if (!rawPhone) return null;
  const cleaned = rawPhone.replace(/[^\d+]/g, "");
  return cleaned.length >= 3 ? `tel:${cleaned}` : null;
}
