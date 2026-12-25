import {
  Aperture,
  Activity,
  Atom,
  BookOpen,
  Building2,
  CalendarRange,
  CalendarSync,
  CarFront,
  ClipboardList,
  Coins,
  Columns2,
  Database,
  FileClock,
  Flag,
  Gauge,
  Hourglass,
  GitCompare,
  GitCompareArrows,
  History,
  LayoutDashboard,
  ListChecks,
  type LucideIcon,
  Timer,
  Upload,
  Waypoints,
  Shield,
  SwatchBook,
  ShieldCheck,
  TableProperties,
  UserRound,
  Users,
  Wrench,
} from "lucide-react";

export type NavLink = { href: string; label: string; icon: LucideIcon; description?: string; /** What people look for on the page, in their words: metrics, topics, tabs. */ keywords?: string; /** Hidden with the records from before the career. */ past?: boolean };
export type NavGroup = {
  id: string;
  label: string;
  /** Path prefixes that mark this group active. */
  match: string[];
  children: NavLink[];
};

/**
 * Application navigation: the single source for the left rail, the mobile sheet, the breadcrumb bar and the
 * command menu. Only routes that exist are listed. Two levels at most: group, then page.
 */
export const APP_NAV: NavGroup[] = [
  {
    id: "core",
    label: "Core",
    match: ["/core"],
    children: [{ href: "/core", label: "The Core", icon: Atom, description: "Every record of the career as one living graph, with a console that answers questions", keywords: "brain graph network reactor explore connections links ask question console query everything map 3d" }],
  },
  {
    id: "championship",
    label: "Championship",
    match: ["/dashboard", "/seasons", "/log", "/poster", "/races", "/drivers", "/teams", "/before"],
    children: [
      { href: "/dashboard", label: "Overview", icon: LayoutDashboard, description: "The career or one season: champions, standings, last result and next round", keywords: "standings championship table points title leader next race last result dashboard home summary" },
      { href: "/seasons", label: "Seasons", icon: CalendarRange, description: "Every season with full standings and the results grid", keywords: "standings championship table title fight results grid matrix statistics season report print pdf winners" },
      { href: "/log", label: "Season log", icon: ClipboardList, description: "A season weekend by weekend for one constructor, with your own notes", keywords: "diary logbook notes journal story of a season weekend by weekend starts finishes post reddit share" },
      { href: "/races", label: "Calendar and results", icon: Flag, description: "Rounds of a season and each race classification", keywords: "schedule rounds grand prix classification weather safety car sprint podium sponsor target overtakes" },
      { href: "/drivers", label: "Drivers", icon: UserRound, description: "Totals, profiles and career records of every driver", keywords: "ratings attributes ability overall wins podiums poles career records teammate age sponsor targets met" },
      { href: "/teams", label: "Constructors", icon: Shield, description: "Totals and profiles of every constructor", keywords: "teams car budget both cars points against the field compare rival board confidence target history" },
      { href: "/poster", label: "Posters", icon: Aperture, description: "The career, a season, a race, a driver or a constructor as one picture, in twenty-six designs", keywords: "picture image wallpaper art share png download print portrait" },
      { href: "/before", label: "Before the career", icon: Hourglass, description: "Final tables, race results and totals the save holds from before the career", keywords: "history historic records past seasons all-time 2020 2021 2022 2023 champions titles former drivers archive old results", past: true },
    ],
  },
  {
    id: "analysis",
    label: "Analysis",
    match: ["/analysis", "/patterns", "/qualifying", "/reliability", "/compare", "/career"],
    children: [
      { href: "/analysis", label: "Analysis workspace", icon: Activity, description: "Up to four measures on one cursor, over a season or the career", keywords: "chart graph trend gap points progression cumulative position plot telemetry line sponsor target expectation" },
      { href: "/patterns", label: "Patterns and records", icon: Waypoints, description: "Elo rating, title race, duels, streaks, record book, winning margins, rivalries, racecraft, lap records and more", keywords: "record book hall of fame most wins hat trick perfect weekend one-two front row margin closest finish rivalry overtakes defence second half nations country lap record elo rating strength ranking title fight duel h2h matrix grid to finish order changes points systems balance dominance rain wet safety car streak run youngest oldest age form circuit favourite analytics statistics" },
      { href: "/qualifying", label: "Qualifying", icon: Gauge, description: "One-lap pace: gaps to pole, to the stage best and to the teammate", keywords: "gap to pole pole position q1 q2 q3 one-lap pace teammate laps grid sprint shootout" },
      { href: "/reliability", label: "Reliability", icon: ShieldCheck, description: "Retirements, part condition and power units used", keywords: "retirements dnf engine ers gearbox power units penalties condition wear parts faults" },
      { href: "/compare/drivers", label: "Compare drivers", icon: GitCompare, description: "Results, pace and head to head for a season or the career", keywords: "teammate head to head versus h2h comparison duel" },
      { href: "/compare/teams", label: "Compare constructors", icon: GitCompareArrows, description: "Results, both cars and circuit types side by side", keywords: "teams versus comparison circuit types head to head" },
      { href: "/compare/seasons", label: "Compare seasons", icon: CalendarSync, description: "Two seasons side by side: title, form, line-up and circuits", keywords: "year against year versus season comparison before last champion transfers moved line-up gained lost" },
      { href: "/compare/saves", label: "Compare saves", icon: Columns2, description: "Two careers, or a save file, side by side", keywords: "versus two careers saves files friend difference side by side branch timeline sav" },
      { href: "/career", label: "Career states", icon: History, description: "What changed between two dates of the career", keywords: "changes before after history snapshots progress development save dates difference what changed" },
    ],
  },
  {
    id: "operations",
    label: "Operations",
    match: ["/car", "/paddock"],
    children: [
      { href: "/car", label: "Car engineering", icon: CarFront, description: "Every part of a car, its stored values and what they mean", keywords: "vehicle car parts front wing rear wing floor sidepods suspension engine ers gearbox downforce drag aerodynamics condition design compare exploded cutaway" },
      { href: "/paddock/market", label: "Contracts and market", icon: Users, description: "Driver contracts, salaries and the market", keywords: "salary salaries wages contract expiry transfer transfers release clause bonus retirement marketability staff" },
      { href: "/paddock/finances", label: "Finances", icon: Coins, description: "Balances, income and spend of every team", keywords: "money balance budget cost cap income spending ledger transactions prize sponsors cash bankrupt" },
      { href: "/paddock/development", label: "Car development", icon: Wrench, description: "Part designs, spend and stored part values", keywords: "upgrades parts design front wing rear wing floor suspension sidepods chassis expertise downforce drag research wind tunnel cfd" },
      { href: "/paddock/facilities", label: "Facilities", icon: Building2, description: "Headquarters building levels by team", keywords: "buildings headquarters wind tunnel simulator factory upgrades condition board" },
      { href: "/paddock/pit-stops", label: "Pit crews", icon: Timer, description: "Pit stop times, stages and the pit crew award", keywords: "pit stop times mechanics tyre change crew incidents fastest" },
    ],
  },
];

/** Utilities on the right of the header: data management and documentation. */
export const DATA_NAV: NavGroup = {
  id: "data",
  label: "Data",
  match: ["/data", "/settings"],
  children: [
    { href: "/data/import", label: "Import a save", icon: Upload, description: "Read a .sav file in your browser", keywords: "upload sav file new save add update" },
    { href: "/data/explorer", label: "Data explorer", icon: TableProperties, description: "Every table, field and record of a save", keywords: "raw tables sql database records fields staff_ races_ sqlite" },
    { href: "/data/coverage", label: "Field coverage", icon: ListChecks, description: "How far each field of the save is understood, stored and used", keywords: "fields registry unknown data completeness extraction lineage which fields are read" },
    { href: "/data/history", label: "Import history", icon: FileClock, description: "Every import with its checks and notes", keywords: "imports log warnings checks report duplicate" },
    { href: "/data/sources", label: "Workspace and careers", icon: Database, description: "Your private link, loaded careers, demo data", keywords: "private link share delete demo workspace careers remove data another device" },
    { href: "/settings", label: "Appearance and charts", icon: SwatchBook, description: "Light or dark, accent, table rows, look of every chart", keywords: "settings theme dark light accent colour density motion preferences chart defaults customise" },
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
