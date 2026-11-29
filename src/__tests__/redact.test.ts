/**
 * Unit tests for 4-8 digit number redaction utilities.
 */
import { describe, expect, it } from "vitest";
import {
  containsFourToEightDigitNumber,
  redactSensitiveNumbers,
} from "@/lib/redact";

describe("redactSensitiveNumbers", () => {
  it("redacts 4-digit, 6-digit, and 8-digit numbers", () => {
    const input = "My OTP is 4829 and PIN 600020 and code 12345678";
    const result = redactSensitiveNumbers(input);

    expect(result.hadRedaction).toBe(true);
    expect(result.sanitized).toBe(
      "My OTP is [REDACTED-NUMBER] and PIN [REDACTED-NUMBER] and code [REDACTED-NUMBER]"
    );
  });

  it("keeps 2-digit and 3-digit house numbers untouched", () => {
    const input = "Deliver to Flat 22, Block 105, Gandhi Road";
    const result = redactSensitiveNumbers(input);

    expect(result.hadRedaction).toBe(false);
    expect(result.sanitized).toBe(input);
  });

  it("detects 4-8 digit numbers accurately", () => {
    expect(containsFourToEightDigitNumber("code 9981")).toBe(true);
    expect(containsFourToEightDigitNumber("Flat 12")).toBe(false);
    expect(containsFourToEightDigitNumber("")).toBe(false);
  });
});
