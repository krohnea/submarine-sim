/**
 * centred-slider.ts — makes a slider fill outward from its centre.
 *
 * Plain-language summary:
 *   A normal browser slider fills from its left end, which makes a rudder
 *   look lopsided: full left rudder looks "empty" and full right looks
 *   "full". Rudder and diving planes are centred controls (zero in the
 *   middle), so this paints the filled part from the centre to the handle,
 *   in the same colour on both sides. The look itself is in the page's CSS
 *   (class "centred", using the --fill-a and --fill-b values set here).
 *
 *   Call paintCentredSlider() whenever the slider's value changes, including
 *   changes made by code.
 */

export function paintCentredSlider(input: HTMLInputElement): void {
  const min = Number(input.min);
  const max = Number(input.max);
  const position = ((Number(input.value) - min) / (max - min)) * 100;
  const centre = ((0 - min) / (max - min)) * 100;
  input.style.setProperty("--fill-a", `${Math.min(position, centre)}%`);
  input.style.setProperty("--fill-b", `${Math.max(position, centre)}%`);
}

/** Set a centred slider's value from code and repaint it (skipped while the user is dragging it). */
export function setCentredSlider(input: HTMLInputElement, value: number): void {
  if (document.activeElement === input) return;
  if (input.value !== String(value)) input.value = String(value);
  paintCentredSlider(input);
}
