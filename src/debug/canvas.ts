/**
 * canvas.ts — keeps a drawing surface sharp and the right size.
 *
 * Plain-language summary:
 *   Browser canvases are like sheets of graph paper with a fixed number of
 *   squares. If the window resizes, or the screen is high-resolution, the
 *   sheet must be resized too or drawings look blurry. This helper does that
 *   automatically and lets the drawing code work in ordinary screen pixels.
 */

export interface SizedCanvas {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  /** Current size in CSS pixels (what the drawing code should use). */
  width: number;
  height: number;
}

/** Wrap a canvas so it tracks its on-screen size. `onResize` runs after every size change. */
export function trackCanvasSize(canvas: HTMLCanvasElement, onResize: () => void): SizedCanvas {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser cannot draw on a canvas.");
  const sized: SizedCanvas = { canvas, ctx, width: 1, height: 1 };
  const measure = () => {
    const ratio = window.devicePixelRatio || 1;
    sized.width = Math.max(1, canvas.clientWidth);
    sized.height = Math.max(1, canvas.clientHeight);
    canvas.width = Math.round(sized.width * ratio);
    canvas.height = Math.round(sized.height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  };
  // Measure now, but only call onResize on later changes: the caller's
  // object isn't finished being built yet at this point.
  measure();
  const observer = new ResizeObserver(() => {
    measure();
    onResize();
  });
  observer.observe(canvas);
  return sized;
}
