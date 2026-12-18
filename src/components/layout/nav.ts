import {
  Activity,
  BookOpen,
  Building2,
  CalendarRange,
  Coins,
  Database,
  FileClock,
  Flag,
  GitCompare,
  GitCompareArrows,
  LayoutDashboard,
  type LucideIcon,
  Timer,
  Upload,
  Shield,
  UserRound,
  Users,
  Wrench,
} from "lucide-react";

export type NavLink = { href: string; label: string; icon: LucideIcon; description?: string };
export type NavGroup = {
  id: string;
  label: string;
  /** Path prefixes that mark this group active. */
  match: string[];
  /** Direct link (groups without children). */
  href?: string;
  /** Icon for groups that are a single page (shown in the rail). */
  icon?: LucideIcon;
  children?: NavLink[];
};

/**
 * Application navigation: the single source for the left rail, the mobile sheet, the breadcrumb bar and the
 * command menu. Only routes that exist are listed. Two levels at most: group, then page.
 */
export const APP_NAV: NavGroup[] = [
  {
    id: "championship",
    label: "Championship",
    match: ["/dashboard", "/seasons", "/races"],
    children: [
      { href: "/dashboard", label: "Overview", icon: LayoutDashboard, description: "Standings, last result and next round of a season" },
      { href: "/seasons", label: "Seasons", icon: CalendarRange, description: "Every season with full standings and the results grid" },
      { href: "/races", label: "Calendar and results", icon: Flag, description: "Rounds of a season and each race classification" },
    ],
  },
  { id: "drivers", label: "Drivers", match: ["/drivers"], href: "/drivers", icon: UserRound },
  { id: "constructors", label: "Constructors", match: ["/teams"], href: "/teams", icon: Shield },
  {
    id: "analysis",
    label: "Analysis",
    match: ["/analysis", "/compare"],
    children: [
      { href: "/analysis", label: "Analysis workspace", icon: Activity, description: "Per-round parameters on one synchronised cursor" },
      { href: "/compare/drivers", label: "Compare drivers", icon: GitCompare, description: "Totals, averages and head-to-head across a scope" },
      { href: "/compare/teams", label: "Compare constructors", icon: GitCompareArrows, description: "Constructor totals and driver contribution" },
    ],
  },
  {
    id: "operations",
    label: "Operations",
    match: ["/paddock"],
    children: [
      { href: "/paddock/market", label: "Contracts and market", icon: Users, description: "Driver contracts, salaries and the market" },
      { href: "/paddock/finances", label: "Finances", icon: Coins, description: "Balances, income and spend of every team" },
      { href: "/paddock/development", label: "Car development", icon: Wrench, description: "Part designs, spend and stored part values" },
      { href: "/paddock/facilities", label: "Facilities", icon: Building2, description: "Headquarters building levels by team" },
      { href: "/paddock/pit-stops", label: "Pit crews", icon: Timer, description: "Pit stop times, stages and the pit crew award" },
    ],
  },
];

/** Utilities on the right of the header: data management and documentation. */
export const DATA_NAV: NavGroup = {
  id: "data",
  label: "Data",
  match: ["/data"],
  children: [
    { href: "/data/import", label: "Import a save", icon: Upload, description: "Read a .sav file in your browser" },
    { href: "/data/history", label: "Import history", icon: FileClock, description: "Every import with counts and warnings" },
    { href: "/data/sources", label: "Workspace and sources", icon: Database, description: "Your private link, loaded careers, demo data" },
  ],
};

export const DOCS_LINK: NavLink = { href: "/docs", label: "Docs", icon: BookOpen };

/** Public site navigation (landing, docs, about). */
export const SITE_NAV: { href: string; label: string }[] = [
  { href: "/#capabilities", label: "Product" },
  { href: "/docs", label: "Documentation" },
  { href: "/about", label: "About" },
];

export const ALL_GROUPS: NavGroup[] = [...APP_NAV, DATA_NAV];

export function groupFor(pathname: string) {
  return ALL_GROUPS.find((g) => g.match.some((m) => isActive(pathname, m)));
}

export function isActive(pathname: string, prefix: string) {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}
