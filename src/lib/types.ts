/**
 * Shared TypeScript types for BharatByte's fixed guide, safety alerts,
 * simulated Swiggy screens, language preferences, and voice intents.
 */

export type LanguageCode = "en" | "ta" | "hi";

export type SimulatedScreenId =
  | "home"
  | "address_list"
  | "map_pin"
  | "address_details"
  | "confirmed"
  | "promo_popup"
  | "cart_screen"
  | "gps_permission"
  | "scam_popup";

export type LocalizedText = Record<LanguageCode, string>;

export interface GuideStep {
  id: string;
  stepNumber: number;
  screenId: SimulatedScreenId;
  targetElementId: string;
  title: LocalizedText;
  instruction: LocalizedText;
  spokenText: LocalizedText;
  hint: LocalizedText;
}

export interface RecoveryGuide {
  id: string;
  screenId: SimulatedScreenId;
  targetElementId: string;
  label: LocalizedText;
  instruction: LocalizedText;
  spokenText: LocalizedText;
}

export interface SwiggyAddressGuide {
  flowId: "swiggy_change_address";
  appName: string;
  isSimulated: true;
  steps: GuideStep[];
  recoveries: RecoveryGuide[];
}

export type SafetyRuleId =
  | "OTP_PIN_SCAM"
  | "SCREEN_SHARE_SCAM"
  | "PAYMENT_FOR_ADDRESS_SCAM"
  | "SUSPICIOUS_LINK_SCAM";

export interface SafetyAlert {
  isSafe: boolean;
  ruleId?: SafetyRuleId;
  title?: LocalizedText;
  warning?: LocalizedText;
  actionTip?: LocalizedText;
  matchedTerm?: string;
}

export type VoiceIntent =
  | "start_flow"
  | "next_step"
  | "prev_step"
  | "repeat_step"
  | "screen_different"
  | "recover_popup"
  | "recover_cart"
  | "recover_gps"
  | "scam_help"
  | "draft_whatsapp"
  | "set_address"
  | "unknown";

export interface MatchResult {
  intent: VoiceIntent;
  confidence: "high" | "medium" | "low";
  matchedKeywords: string[];
  extractedAddress?: string;
}

export interface UserPreferences {
  language: LanguageCode;
  speechRate: number;
  voiceEnabled: boolean;
}
