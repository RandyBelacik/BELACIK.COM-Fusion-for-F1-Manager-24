import Link from "next/link";
import { ArrowRight, CalendarRange, Flag, LayoutDashboard, UserRound } from "lucide-react";
import { ButtonLink } from "@/components/ui/misc";

const LINKS = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/seasons", label: "Seasons", icon: CalendarRange },
  { href: "/races", label: "Races", icon: Flag },
  { href: "/drivers", label: "Drivers", icon: UserRound },
];

export default function NotFound() {
  return (
    <section className="hero px-6 py-12 md:px-12 md:py-16">
      <span aria-hidden className="hero-watermark">
        404
      </span>
      <div className="max-w-xl">
        <div className="text-xs font-medium text-white/60">Error 404</div>
        <h1 className="mt-2 text-[32px] font-extrabold leading-tight tracking-[-0.03em] md:text-[40px]">Off the racing line.</h1>
        <p className="mt-3 text-[15px] leading-6 text-white/75">
          This page does not exist, or the record belongs to a data source that was removed or to another workspace.
        </p>
        <div className="mt-6">
          <ButtonLink href="/dashboard" variant="primary">
            Back to the overview
          </ButtonLink>
        </div>
      </div>
      <ul className="mt-10 grid max-w-3xl gap-2 sm:grid-cols-4">
        {LINKS.map(({ href, label, icon: Icon }) => (
          <li key={href}>
            <Link href={href} className="glass group flex items-center gap-2.5 px-3.5 py-3 text-sm font-medium transition-colors hover:bg-white/12">
              <Icon className="size-4 text-white/70" aria-hidden />
              {label}
              <ArrowRight className="ml-auto size-3.5 text-white/50 transition-transform group-hover:translate-x-0.5" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
