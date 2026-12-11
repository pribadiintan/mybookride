import Link from "next/link";
import type { ReactNode } from "react";
import { btn } from "@/components/ui";

/** Filter row used on list pages: GET form with fields, Terapkan and Reset. Keeps `hidden` params (e.g. the active sub-tab). */
export function FilterBar({ action, children, hidden = {}, active, cols = "lg:grid-cols-6" }: { action: string; children: ReactNode; hidden?: Record<string, string>; active: boolean; cols?: string }) {
  const resetQs = new URLSearchParams(hidden).toString();
  return (
    <form action={action} className={`mb-4 grid items-end gap-2 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_3px_rgba(16,24,40,0.06)] sm:grid-cols-2 ${cols}`}>
      {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {children}
      <div className="flex gap-2">
        <button className={btn.primary}>Terapkan</button>
        {active && <Link href={resetQs ? `${action}?${resetQs}` : action} className={btn.secondary}>Reset</Link>}
      </div>
    </form>
  );
}

export const isDate = (x?: string) => /^\d{4}-\d{2}-\d{2}$/.test(x || "");
