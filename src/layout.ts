/** Frame size the design was drawn for. The card is about 317 px tall at scale 1; the extra height leaves room for fonts with taller lines, such as Segoe UI. */
export const BASE_WIDTH = 400;
export const BASE_HEIGHT = 360;

export const MIN_SCALE = 0.5;
export const MAX_SCALE = 3;

/** Scale that fits the design inside a frame; 1 until the frame has a size. */
export function fitScale(width: number, height: number): number {
  if (width <= 0 || height <= 0) {
    return 1;
  }
  const scale = Math.min(width / BASE_WIDTH, height / BASE_HEIGHT);
  return Math.min(Math.max(scale, MIN_SCALE), MAX_SCALE);
}
