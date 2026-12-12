/**
 * Shared multilingual payment detection patterns used by both the family guide
 * safety linter (lib/guides/guideLint.ts) and on-device ScreenHelp payment cautions.
 */

// Payment and money transfer patterns (English, Tamil, Tanglish, Hindi, Hinglish).
export const PAYMENT_PATTERNS: RegExp[] = [
  /\bpay\b/i,
  /\bpaying\b/i,
  /\bpayment\b/i,
  /\bpayments\b/i,
  /\bsend\s+money\b/i,
  /\bmoney\s+transfer\b/i,
  /\btransfer\s+money\b/i,
  /\btransfer\b/i,
  /\bupi\b/i,
  /\bgpay\b/i,
  /\bphonepe\b/i,
  /\bpaytm\b/i,
  /\bnet\s*banking\b/i,
  /\bpaise\s+(?:anuppu|bhejo|bhejna|dalo|transfer)\b/i,
  /\bpaisa\s+(?:bhejo|anuppu|transfer)\b/i,
  /\bpanam\s+(?:anuppu|kattu|seluthu)\b/i,
  /\bkaasu\s+anuppu\b/i,
  /பணம்\s*(?:அனுப்பு|அனுப்ப|கட்டு|செலுத்து)/u,
  /யுபிஐ/u,
  /पैसे\s*(?:भेजो|भेजें|भेज|डालो)/u,
  /पैसा\s*(?:भेजो|भेजें|भेज)/u,
  /भुगतान/u,
  /पेमेंट/u,
  /यूपीआई/u,
];

const PROCEED_STYLE_PATTERN =
  /\b(?:proceed|continue|checkout|check\s*out|place\s*order|confirm\s*order|confirm\s*&\s*pay)\b/i;

const AMOUNT_PATTERN = /₹\s*\d|₹|\b(?:rs\.?|inr)\s*\d/i;

/** Returns true when text matches any explicit multilingual payment pattern. */
export function matchesPaymentPattern(text: string): boolean {
  return PAYMENT_PATTERNS.some((pattern) => pattern.test(text));
}

/**
 * Flags a screen target button as a payment action when:
 * 1) its label matches PAYMENT_PATTERNS directly (e.g. "Pay ₹205", "UPI"), OR
 * 2) its label is a proceed/continue/checkout/place-order style button AND the
 *    screen contains a currency amount or a payment pattern.
 * Normal "Continue" / "Proceed" buttons on non-payment screens return false.
 */
export function isPaymentActionTarget(
  targetText: string | null | undefined,
  screenLines?: readonly { text: string }[]
): boolean {
  if (!targetText || !targetText.trim()) return false;
  if (matchesPaymentPattern(targetText)) return true;

  if (!PROCEED_STYLE_PATTERN.test(targetText)) return false;
  if (!screenLines || screenLines.length === 0) return false;

  return screenLines.some(
    (line) => AMOUNT_PATTERN.test(line.text) || matchesPaymentPattern(line.text)
  );
}
