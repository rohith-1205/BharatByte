/**
 * Privacy redaction utilities.
 * Never store, log, or transmit OTPs, PINs, or 4-8 digit numbers to any server.
 */

export interface RedactionResult {
  sanitized: string;
  hadRedaction: boolean;
}

const FOUR_TO_EIGHT_DIGIT_REGEX = /\b\d{4,8}\b/g;

/**
 * Redacts all standalone 4-to-8 digit numbers (e.g. OTPs, PINs, bank codes)
 * before any text is logged or sent to an API route.
 */
export function redactSensitiveNumbers(input: string): RedactionResult {
  if (!input) {
    return { sanitized: "", hadRedaction: false };
  }

  let hadRedaction = false;
  const sanitized = input.replace(FOUR_TO_EIGHT_DIGIT_REGEX, () => {
    hadRedaction = true;
    return "[REDACTED-NUMBER]";
  });

  return { sanitized, hadRedaction };
}

/**
 * Checks whether raw user text contains a 4-to-8 digit number that might be an OTP or PIN.
 */
export function containsFourToEightDigitNumber(input: string): boolean {
  if (!input) return false;
  FOUR_TO_EIGHT_DIGIT_REGEX.lastIndex = 0;
  return FOUR_TO_EIGHT_DIGIT_REGEX.test(input);
}
