"use client";
import { useState, type ReactNode } from "react";

export function RoleFields({ initial, options, leaderBlock, driverBlock }: { initial: string; options: { key: string; label: string }[]; leaderBlock: ReactNode; driverBlock: ReactNode }) {
  const [role, setRole] = useState(initial);
  return (
    <>
      <fieldset className="sm:col-span-2">
        <legend className="mb-1.5 text-sm font-bold text-slate-700">Role</legend>
        <div className="flex flex-wrap gap-2">
          {options.map((o) => (
            <label key={o.key} className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm ${role === o.key ? "border-brand-700 bg-brand-50 font-bold text-brand-800" : "border-slate-300 text-slate-700"}`}>
              <input type="radio" name="role" value={o.key} checked={role === o.key} onChange={() => setRole(o.key)} className="accent-brand-700" /> {o.label}
            </label>
          ))}
        </div>
      </fieldset>
      {role === "leader" && <div className="sm:col-span-2">{leaderBlock}</div>}
      {role === "driver" && <div className="sm:col-span-2">{driverBlock}</div>}
    </>
  );
}
