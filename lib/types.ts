/**
 * TypeScript types for BharatByte's fixed multilingual voice guides.
 * Guides are static JSON so step sequences never depend on an LLM.
 */

export type Lang = "en" | "ta" | "hi";

export type LocalText = Record<Lang, string>;

export type ScreenName =
  | "phone_home"
  | "swiggy_home"
  | "address_list"
  | "address_form"
  | "saved"
  | "wa_chats"
  | "wa_chat"
  | "wa_permission"
  | "wa_calling"
  | "uber_home"
  | "uber_search"
  | "uber_rides"
  | "uber_booked"
  | "real_app";

export interface GuideStep {
  step_id: string;
  screen: ScreenName;
  target: string | null;
  instruction_text: LocalText;
  simple_text: LocalText;
  expected_screen_keywords: string[];
  completion_signal: "user_says_done";
  next_step: string | null;
  target_words?: string[];
}

export interface Guide {
  app_id: string;
  app_name?: string;
  guide_id: string;
  guide_version: string;
  title: LocalText;
  start_phrases: string[];
  steps: GuideStep[];
  source?: "official" | "family";
  languages?: Lang[];
}
