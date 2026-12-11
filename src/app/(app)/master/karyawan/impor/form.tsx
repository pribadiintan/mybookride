"use client";
import { useActionState } from "react";
import { importUsers } from "../actions";
import { btn, input, Field } from "@/components/ui";

export function ImportForm() {
  const [state, action, pending] = useActionState(importUsers, null);
  return (
    <form action={action} className="space-y-3">
      <Field label="File CSV"><input type="file" name="file" accept=".csv,text/csv" className="block text-sm" /></Field>
      <Field label="atau tempel isi CSV"><textarea name="text" rows={5} className={`${input} font-mono text-xs!`} /></Field>
      <Field label="Password awal untuk semua akun baru"><input name="password" defaultValue="mybookride123" className={input} /></Field>
      <button disabled={pending} className={btn.primary}>{pending ? "Mengimpor…" : "Impor"}</button>
      {state?.error && <p className="text-sm text-red-700">{state.error}</p>}
      {state?.ok && <p className="text-sm text-emerald-700">{state.ok}</p>}
      {!!state?.errors?.length && <ul className="list-disc pl-5 text-xs text-amber-800">{state.errors.map((e: string) => <li key={e}>{e}</li>)}</ul>}
    </form>
  );
}
