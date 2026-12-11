"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  Home, CalendarPlus, ClipboardList, CarFront, CheckSquare, ShieldCheck, QrCode, Wallet, Wrench, LayoutDashboard,
  Database, CalendarDays, ChevronDown, AlertTriangle, Bell, User, Mail, Building2, BadgeCheck, type LucideIcon,
} from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  home: Home, booking_new: CalendarPlus, booking: ClipboardList, availability: CarFront, approval: CheckSquare, ga: ShieldCheck,
  handover: QrCode, cost: Wallet, maintenance: Wrench, dashboard: LayoutDashboard, master: Database, schedule: CalendarDays, incident: AlertTriangle, bell: Bell,
};

export type NavItem = { href: string; label: string; icon: string; badge?: number; also?: string[]; children?: { href: string; label: string }[] };
export type Profile = { name: string; empNo: string; email: string; division: string; role: string };

export function SideNav({ items, profile }: { items: NavItem[]; profile: Profile }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const allHrefs = items.flatMap((i) => (i.children ? i.children.map((c) => c.href) : [i.href]));
  const matches = (href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(href + "/"));
  // only the most specific matching menu item is active (e.g. /booking/baru is not also "Booking Saya")
  const isActive = (href: string) =>
    (matches(href) && !allHrefs.some((h) => h !== href && h.length > href.length && matches(h))) ||
    !!items.find((i) => i.href === href)?.also?.some(matches);
  const masterOpenInit = items.some((i) => i.children?.some((c) => isActive(c.href)));
  const [masterOpen, setMasterOpen] = useState(masterOpenInit);

  const body = (
    <div className="flex h-full flex-col">
      <div className="border-b border-slate-200 bg-slate-50 px-5 py-4 text-[13px] text-slate-600">
        <div className="flex items-center gap-2 text-[15px] font-bold text-slate-900">
          <User className="h-4 w-4 shrink-0" aria-hidden /> <span className="truncate">{profile.name}</span>
        </div>
        <div className="mt-1.5 space-y-1">
          <div className="flex items-center gap-2"><BadgeCheck className="h-3.5 w-3.5 shrink-0" aria-hidden /> {profile.empNo} · {profile.role}</div>
          <div className="flex items-center gap-2"><Mail className="h-3.5 w-3.5 shrink-0" aria-hidden /> <span className="truncate">{profile.email}</span></div>
          <div className="flex items-center gap-2"><Building2 className="h-3.5 w-3.5 shrink-0" aria-hidden /> <span className="truncate">{profile.division}</span></div>
        </div>
      </div>
      <nav className="flex-1 overflow-y-auto py-2">
        <ul>
          {items.map((it) => {
            const Icon = ICONS[it.icon] || Home;
            if (it.children) {
              const anyActive = it.children.some((c) => isActive(c.href));
              return (
                <li key={it.label}>
                  <button
                    type="button"
                    onClick={() => setMasterOpen(!masterOpen)}
                    aria-expanded={masterOpen}
                    className={`flex w-full items-center gap-3.5 px-6 py-3 text-[15px] ${anyActive ? "font-bold text-brand-700" : "text-slate-600 hover:bg-slate-50"}`}
                  >
                    <Icon className="h-5 w-5 shrink-0 stroke-[1.6]" aria-hidden />
                    <span className="flex-1 text-left">{it.label}</span>
                    <ChevronDown className={`h-4 w-4 transition ${masterOpen ? "rotate-180" : ""}`} aria-hidden />
                  </button>
                  {masterOpen && (
                    <ul className="pb-1">
                      {it.children.map((c) => (
                        <li key={c.href}>
                          <Link href={c.href} onClick={() => setOpen(false)} className={`block py-2 pl-[60px] pr-4 text-sm ${isActive(c.href) ? "bg-slate-100 font-bold text-brand-700" : "text-slate-600 hover:bg-slate-50"}`}>
                            {c.label}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            }
            const active = isActive(it.href);
            return (
              <li key={it.href}>
                <Link
                  href={it.href}
                  onClick={() => setOpen(false)}
                  className={`flex items-center gap-3.5 px-6 py-3 text-[15px] ${active ? "bg-slate-100 font-bold text-brand-700" : "text-slate-600 hover:bg-slate-50"}`}
                >
                  <Icon className="h-5 w-5 shrink-0 stroke-[1.6]" aria-hidden />
                  <span className="flex-1">{it.label}</span>
                  {!!it.badge && <span className="rounded-full bg-amber-600 px-2 py-0.5 text-[11px] font-bold text-white tabular-nums">{it.badge}</span>}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
  return (
    <>
      <button type="button" onClick={() => setOpen(!open)} className="no-print rounded-md border border-slate-300 px-2.5 py-1 text-sm font-bold text-slate-700 lg:hidden" aria-expanded={open}>
        {open ? "Tutup" : "Menu"}
      </button>
      {open && <div className="no-print fixed inset-x-0 bottom-0 top-16 z-40 overflow-y-auto bg-white lg:hidden">{body}</div>}
      <aside className="no-print fixed bottom-0 left-0 top-16 hidden w-72 border-r border-slate-200 bg-white lg:block">{body}</aside>
    </>
  );
}
