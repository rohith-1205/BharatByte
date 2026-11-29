/**
 * TypeScript types for BharatByte's fixed multilingual voice guides.
 * Guides are static JSON so step sequences never depend on an LLM.
 */

export type Lang = "en" | "ta" | "hi";

export type LocalText = Record<Lang, string>;

export type ScreenName =
  | "swiggy_home"
  | "address_list"
  | "address_form"
  | "saved";

export interface GuideStep {
  step_id: string;
  screen: ScreenName;
  target: string;
  instruction_text: LocalText;
  simple_text: LocalText;
  expected_screen_keywords: string[];
  completion_signal: "user_says_done";
  next_step: string | null;
}

export interface Guide {
  app_id: string;
  guide_id: string;
  guide_version: string;
  title: LocalText;
  start_phrases: string[];
  steps: GuideStep[];
}
