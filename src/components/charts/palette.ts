/**
 * Categorical chart palette for the dark workspace (panel #1c2128). Validated with the data-visualisation
 * palette checker: lightness band, chroma floor, >= 3:1 against the panel, worst adjacent ΔE 21.1 (normal) and
 * 10.1 (deutan). Slot order is fixed. Purple, green and red stay out of the first slots because the interface
 * reserves them for "best", gains and losses. Shared by client charts and server tables.
 */
export const SERIES_COLORS = ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#0aac23", "#9887ef", "#eb6263"] as const;

/** Light-surface variant (landing, docs). Four slots are under 3:1 on white, so light charts need direct labels. */
export const SERIES_COLORS_LIGHT = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"] as const;
