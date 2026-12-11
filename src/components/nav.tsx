"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

export type NavItem = { href: string; label: string; badge?: number; group?: string };

export function SideNav({ items }: { items: NavItem[] }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const groups: { name: string; items: NavItem[] }[] = [];
  for (const it of items) {
    const g = it.group || "";
    let grp = groups.find((x) => x.name === g);
    if (!grp) groups.push((grp = { name: g, items: [] }));
    grp.items.push(it);
  }
  const isActive = (href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(href + "/"));
  const list = (
    <nav className="space-y-5 px-3 py-4">
      {groups.map((g) => (
        <div key={g.name}>
          {g.name && <div className="mb-1 px-2 text-[11px] font-semibold uppercase tracking-wider text-teal-200/70">{g.name}</div>}
          <ul className="space-y-0.5">
            {g.items.map((it) => (
              <li key={it.href}>
                <Link
                  href={it.href}
                  onClick={() => setOpen(false)}
                  className={`flex items-center justify-between rounded-md px-2 py-1.5 text-sm ${
                    isActive(it.href) ? "bg-white/15 font-medium text-white" : "text-teal-50/85 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <span>{it.label}</span>
                  {!!it.badge && (
                    <span className="rounded-full bg-amber-400 px-1.5 text-[11px] font-semibold text-amber-950 tabular-nums">{it.badge}</span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="no-print rounded-md border border-white/30 px-2.5 py-1 text-sm text-white lg:hidden"
        aria-expanded={open}
      >
        {open ? "Tutup" : "Menu"}
      </button>
      {open && <div className="no-print fixed inset-x-0 top-14 bottom-0 z-40 overflow-y-auto bg-teal-900 lg:hidden">{list}</div>}
      <aside className="no-print fixed inset-y-0 left-0 top-14 hidden w-60 overflow-y-auto bg-teal-900 lg:block">{list}</aside>
    </>
  );
}
