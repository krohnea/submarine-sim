/**
 * display-scale.ts — how loud a sound must be to show on the narrowband
 * displays, and how bright: the Gain and Contrast settings.
 *
 * Plain-language summary:
 *   The displays colour each pitch from dark (background) through amber to
 *   white (strong). Two settings, one pair per display, move that scale:
 *     - Gain (dB) is added to every level before colouring. Turn it down to
 *       darken a bright screen, up to bring out faint lines and noise.
 *     - Contrast sets how quickly colours go from dark to white. At 1x the
 *       scale covers 12 dB; at 2x it covers 6 dB, so differences look bigger.
 *   They change the PICTURE only. The sonar hears exactly the same, and the
 *   contact tracker and sound don't use them.
 *
 *   Real passive-listening software has the same kind of setting: PAMGuard's
 *   spectrogram lets the user choose the loudness range its colours cover
 *   (https://www.pamguard.org/olhelp/displays/spectrogramDisplayHelp/docs/UserDisplay_Spectrogram_Configuring.html).
 *   The steps and limits here are our own choice.
 */

/** One display's Gain and Contrast. */
export interface DisplayScale {
  /** Added to every level before colouring, dB. */
  gainDb: number;
  /** 1 = the normal 12 dB scale; 2 = twice as steep. */
  contrast: number;
}

/** The settings every mission starts with. */
export const NORMAL_SCALE: Readonly<DisplayScale> = { gainDb: 0, contrast: 1 };

/** One press of − or + changes gain by this much, between these limits (dB). */
export const GAIN = { stepDb: 3, minDb: -30, maxDb: 12 } as const;
/** The contrast settings − and + step through. */
export const CONTRAST_STEPS = [0.5, 0.75, 1, 1.5, 2, 3] as const;

/** Levels up to this many dB above the background stay dark at normal gain. */
const DARK_BELOW_DB = 1;
/** Dark to white covers this many dB at 1x contrast. */
const SPAN_DB = 12;

/** Brightness of a level: 0 = dark, 1 = white. */
export function brightness(levelDb: number, scale: Readonly<DisplayScale> = NORMAL_SCALE): number {
  const t = ((levelDb + scale.gainDb - DARK_BELOW_DB) * scale.contrast) / SPAN_DB;
  return Math.min(1, Math.max(0, t));
}

/** The gain one press down (-1) or up (+1) from `gainDb`, kept within the limits. */
export function stepGain(gainDb: number, direction: -1 | 1): number {
  return Math.min(GAIN.maxDb, Math.max(GAIN.minDb, gainDb + direction * GAIN.stepDb));
}

/** The contrast one press down (-1) or up (+1) from `contrast`, kept within the list. */
export function stepContrast(contrast: number, direction: -1 | 1): number {
  const here = CONTRAST_STEPS.indexOf(contrast as (typeof CONTRAST_STEPS)[number]);
  return CONTRAST_STEPS[Math.min(CONTRAST_STEPS.length - 1, Math.max(0, here + direction))];
}
