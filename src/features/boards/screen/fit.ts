// The letter of a sticky note or a shape shrinks to fit the object: the largest whole size, from
// the object's own largest down to the floor, at which its text fits. The caller measures (the
// browser lays the text out); this only picks which sizes to try, as few as it can: the largest
// first (short text in a big note is the common case, one measure), then halving.

/** The smallest letter an object's text gets (the interface's caption size). */
export const FONT_FLOOR = 12
/** The largest, on the biggest objects. */
export const FONT_CEILING = 48

/** The largest size worth trying in an object of this size: about seven lines of a word or two. */
export function largestFontFor(width: number, height: number): number {
  const side = Math.min(width, height)
  return Math.max(FONT_FLOOR, Math.min(FONT_CEILING, Math.round(side / 7)))
}

/** The largest whole size in [min, max] at which `fits` holds (it holds for every smaller size). */
export function fitFontSize(fits: (px: number) => boolean, min: number, max: number): number {
  if (max <= min || fits(max)) return Math.max(min, max)
  let low = min
  let high = max - 1
  // Invariant: everything above `high` is known not to fit; `low` is the floor, taken when none fits.
  while (low < high) {
    const middle = Math.ceil((low + high) / 2)
    if (fits(middle)) low = middle
    else high = middle - 1
  }
  return low
}
