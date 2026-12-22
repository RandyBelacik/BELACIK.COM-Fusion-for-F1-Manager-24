/**
 * Categorical chart palette for the dark workspace (panel #1b2027). Every pair of colours, not only neighbours, is at
 * least ΔE 16.2 apart (OKLab) and 7.7 under simulated protanopia and deuteranopia; the first five, the most an
 * analysis shows, 19.3 and 12.7. All reach 3:1 against the panel. Slot order is fixed. Purple, red and the brand magenta stay out: the
 * interface reserves them for "best", losses and the wordmark. Shared by client charts and server tables.
 */
export const SERIES_COLORS = ["#338ced", "#e76624", "#00a888", "#e8d36a", "#7dcff2", "#806870", "#f8a8b8", "#70c828"] as const;

/** The same slots for white paper, 4.5:1 or more. Lines carry their name at the end, so colour is not the only key. */
export const SERIES_COLORS_PRINT = ["#1f6fc4", "#c04f12", "#00866d", "#5c4a00", "#0f2f4f", "#806870", "#b3476b", "#4a7a0c"] as const;
