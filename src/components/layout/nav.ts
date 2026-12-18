export type NavLink = { href: string; label: string };
export type NavItem = NavLink & {
  /** Paths that also mark this item active (sections with their own sub-navigation). */
  match: string;
  children?: NavLink[];
};

/** Only routes that exist are listed: no placeholder navigation. */
export const NAV: NavItem[] = [
  { href: "/dashboard", label: "Overview", match: "/dashboard" },
  { href: "/seasons", label: "Seasons", match: "/seasons" },
  { href: "/races", label: "Races", match: "/races" },
  { href: "/drivers", label: "Drivers", match: "/drivers" },
  { href: "/teams", label: "Teams", match: "/teams" },
  { href: "/analysis", label: "Analysis", match: "/analysis" },
  {
    href: "/paddock/market",
    label: "Paddock",
    match: "/paddock",
    children: [
      { href: "/paddock/market", label: "Driver market" },
      { href: "/paddock/finances", label: "Finances" },
      { href: "/paddock/development", label: "Car development" },
      { href: "/paddock/facilities", label: "Facilities" },
      { href: "/paddock/pit-stops", label: "Pit stops" },
    ],
  },
  {
    href: "/compare/drivers",
    label: "Compare",
    match: "/compare",
    children: [
      { href: "/compare/drivers", label: "Drivers" },
      { href: "/compare/teams", label: "Teams" },
    ],
  },
  {
    href: "/data/import",
    label: "Data",
    match: "/data",
    children: [
      { href: "/data/import", label: "Import" },
      { href: "/data/history", label: "History" },
      { href: "/data/sources", label: "Sources & workspace" },
    ],
  },
];

/**
 * Section colours (Redwood data-visualisation hues, darkened where needed to reach 4.5:1 on white).
 * The header publishes the current one as the CSS variable --section.
 */
export const SECTION_COLORS: { match: string; color: string }[] = [
  { match: "/dashboard", color: "#c74634" },
  { match: "/seasons", color: "#245d63" },
  { match: "/races", color: "#a35a10" },
  { match: "/drivers", color: "#0e7297" },
  { match: "/teams", color: "#317a45" },
  { match: "/analysis", color: "#3a56a5" },
  { match: "/paddock", color: "#6c3fb5" },
  { match: "/compare", color: "#83401e" },
  { match: "/data", color: "#4e4137" },
  { match: "/about", color: "#514c47" },
];

export function sectionColor(pathname: string) {
  return SECTION_COLORS.find((s) => isActive(pathname, s.match))?.color ?? "#c74634";
}

export function isActive(pathname: string, prefix: string) {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}
