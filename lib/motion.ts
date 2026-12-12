/**
 * Central timing and easing constants for BharatByte ("Kolam & marigold").
 * All transitions animate transform/opacity cleanly with ease-out and stay disabled
 * under `prefers-reduced-motion`. Never drives continuous layout-shifting animations.
 */

export const EASE_OUT = [0.2, 0, 0, 1] as const;

export const MOTION_TIMINGS = {
  /** Staggered listening rings around the active microphone (2.6s). */
  listeningRingSec: 2.6,
  /** Soft target pulse on normal (non-payment) screen help targets (1.8s). */
  targetPulseSec: 1.8,
  /** Active step segment progress bar fill (600ms). */
  stepFillMs: 600,
  stepFillSec: 0.6,
  /** Each Kolam petal draw on completion (400ms each). */
  kolamPetalMs: 400,
  /** Completion tick entrance (400ms). */
  completionTickSec: 0.4,
  /** Bottom sheet and scam alert slide-up (400ms ease-out). */
  sheetSlideSec: 0.4,
  /** Answer / sent receipt cards fade-up (8px over 350ms). */
  cardFadeUpSec: 0.35,
  cardFadeUpY: 8,
  /** Button tap scale feedback (0.98 within 100ms). */
  buttonPressScale: 0.98,
  buttonPressSec: 0.1,
} as const;
