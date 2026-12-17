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

export function isActive(pathname: string, prefix: string) {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}
