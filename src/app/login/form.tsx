"use client";
import { useActionState, useRef } from "react";
import { login } from "./actions";

export function LoginForm({ demo }: { demo: string[][] }) {
  const [state, action, pending] = useActionState(login, null);
  const email = useRef<HTMLInputElement>(null);
  const pw = useRef<HTMLInputElement>(null);
  return (
    <>
      <form action={action} className="mt-6 space-y-4">
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-slate-700">Email</span>
          <input ref={email} name="email" type="email" required autoComplete="username" className="block w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20" />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-slate-700">Password</span>
          <input ref={pw} name="password" type="password" required autoComplete="current-password" className="block w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20" />
        </label>
        {state?.error && <p className="text-sm text-red-700">{state.error}</p>}
        <button disabled={pending} className="w-full rounded-lg bg-teal-700 px-4 py-2.5 font-medium text-white hover:bg-teal-800 disabled:opacity-60">
          {pending ? "Memproses…" : "Masuk"}
        </button>
      </form>
      <div className="mt-8">
        <h3 className="text-sm font-semibold text-slate-800">Akun demo</h3>
        <p className="text-xs text-slate-500">Semua akun memakai password <code className="rounded bg-slate-100 px-1">demo123</code>. Klik untuk mengisi form.</p>
        <ul className="mt-3 divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
          {demo.map(([e, role, desc]) => (
            <li key={e}>
              <button
                type="button"
                onClick={() => {
                  if (email.current) email.current.value = e;
                  if (pw.current) pw.current.value = "demo123";
                }}
                className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left hover:bg-slate-50"
              >
                <span>
                  <span className="block text-sm font-medium text-slate-800">{role}</span>
                  <span className="block text-xs text-slate-500">{desc}</span>
                </span>
                <span className="shrink-0 text-xs text-teal-700">{e}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
