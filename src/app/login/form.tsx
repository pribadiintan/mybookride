"use client";
import { useActionState, useRef, useState } from "react";
import { UserRound, LockKeyhole, Eye, EyeOff } from "lucide-react";
import { login } from "./actions";

export function LoginForm({ demo }: { demo: string[][] }) {
  const [state, action, pending] = useActionState(login, null);
  const [show, setShow] = useState(false);
  const email = useRef<HTMLInputElement>(null);
  const pw = useRef<HTMLInputElement>(null);
  const field = "block w-full rounded-full border-0 bg-[#eaf1fd] py-3.5 pl-12 pr-12 text-[15px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-600/40";
  return (
    <>
      <form action={action} className="mt-5 space-y-4">
        <label className="relative block">
          <span className="sr-only">Email</span>
          <UserRound className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" aria-hidden />
          <input ref={email} name="email" type="email" required autoComplete="username" placeholder="Email" className={field} />
        </label>
        <label className="relative block">
          <span className="sr-only">Password</span>
          <LockKeyhole className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" aria-hidden />
          <input ref={pw} name="password" type={show ? "text" : "password"} required autoComplete="current-password" placeholder="Password" className={field} />
          <button type="button" onClick={() => setShow(!show)} className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-500" aria-label={show ? "Sembunyikan password" : "Tampilkan password"}>
            {show ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
          </button>
        </label>
        {state?.error && <p className="text-sm text-red-700">{state.error}</p>}
        <button disabled={pending} className="w-full rounded-full bg-[#009688] py-3.5 text-[17px] font-bold text-white shadow-sm hover:bg-brand-700 disabled:opacity-60">
          {pending ? "Memproses…" : "Masuk"}
        </button>
      </form>
      <p className="mt-4 text-sm text-slate-600">Ada kendala atau pertanyaan? Hubungi <b>Admin GA</b>.</p>
      <div className="mt-6 border-t border-slate-200/80 pt-4">
        <h3 className="text-sm font-bold text-slate-800">Akun demo <span className="font-normal text-slate-500">· password <code className="rounded bg-white/70 px-1">demo123</code></span></h3>
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          {demo.map(([e, role, desc]) => (
            <button
              key={e}
              type="button"
              title={desc}
              onClick={() => {
                if (email.current) email.current.value = e;
                if (pw.current) pw.current.value = "demo123";
              }}
              className="rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-left hover:border-brand-600"
            >
              <span className="block text-sm font-bold text-slate-800">{role}</span>
              <span className="block truncate text-[11px] text-slate-500">{e}</span>
            </button>
          ))}
        </div>
      </div>
    </>
  );
}
