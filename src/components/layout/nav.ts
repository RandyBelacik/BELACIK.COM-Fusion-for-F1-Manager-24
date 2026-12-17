import type { LucideIcon } from "lucide-react";
import { Activity, CalendarRange, Database, Flag, GitCompareArrows, History, Info, LayoutDashboard, Shield, Upload, Users } from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon };
export type NavSection = { title: string; items: NavItem[] };

/** Only routes that exist are listed: no placeholder navigation. */
export const NAV: NavSection[] = [
  { title: "Overview", items: [{ href: "/dashboard", label: "Dashboard", icon: LayoutDashboard }] },
  {
    title: "Championship",
    items: [
      { href: "/seasons", label: "Seasons", icon: CalendarRange },
      { href: "/races", label: "Races & Results", icon: Flag },
    ],
  },
  {
    title: "People & Teams",
    items: [
      { href: "/drivers", label: "Drivers", icon: Users },
      { href: "/teams", label: "Constructors", icon: Shield },
    ],
  },
  {
    title: "Analytics",
    items: [
      { href: "/compare/drivers", label: "Driver Comparison", icon: GitCompareArrows },
      { href: "/compare/teams", label: "Team Comparison", icon: Activity },
    ],
  },
  {
    title: "Data Management",
    items: [
      { href: "/data/import", label: "Import Data", icon: Upload },
      { href: "/data/history", label: "Import History", icon: History },
      { href: "/data/sources", label: "Data Sources", icon: Database },
    ],
  },
  { title: "System", items: [{ href: "/about", label: "Methodology", icon: Info }] },
];
