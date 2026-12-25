/**
 * On a window larger than a full HD screen the page grows with it instead of leaving the words as small as before: nothing changes up to
 * 1920 by 1080, a window of 2560 by 1440 gets words a sixth larger, a 4K window without scaling by half. A wide but low window counts by its height.
 * The rule for the page is the font size of `html` in `globals.css`; what is drawn on a canvas asks here. A test compares the two.
 */
export const TEXT_SCALE = { from: 1920, step: 0.00026, most: 1.5, wide: 16 / 9 } as const;

export const scaleFor = (width: number, height: number): number => {
  const big = Math.min(width, height * TEXT_SCALE.wide);
  return Math.min(TEXT_SCALE.most, Math.max(1, 1 + (big - TEXT_SCALE.from) * TEXT_SCALE.step));
};
/** Calls back whenever the window changes; for useSyncExternalStore. */
export const onScale = (f: () => void) => { window.addEventListener("resize", f); return () => window.removeEventListener("resize", f); };
/** How much larger words are drawn in the window as it is now. */
export const textScale = (): number => (typeof window === "undefined" ? 1 : scaleFor(window.innerWidth, window.innerHeight));
