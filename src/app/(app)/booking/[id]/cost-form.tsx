"use client";
import { useActionState } from "react";
import { submitCost } from "../actions";
import { btn, input, Field } from "@/components/ui";

export function CostForm({ bookingId, km }: { bookingId: number; km: number }) {
  const [state, action, pending] = useActionState(submitCost, null);
  if (state?.ok) return <p className="text-sm text-emerald-700">Laporan biaya terkirim ke Admin GA.</p>;
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-3">
      <input type="hidden" name="id" value={bookingId} />
      <Field label="BBM (Rp)"><input name="fuel" type="number" min={0} className={input} /></Field>
      <Field label="Liter BBM" hint={km ? `Jarak tempuh ${km} km` : undefined}><input name="fuelLiters" type="number" step="0.1" min={0} className={input} /></Field>
      <Field label="Tol (Rp)"><input name="toll" type="number" min={0} className={input} /></Field>
      <Field label="Parkir (Rp)"><input name="parking" type="number" min={0} className={input} /></Field>
      <Field label="Lain-lain (Rp)"><input name="other" type="number" min={0} className={input} /></Field>
      <Field label="Catatan"><input name="note" className={input} /></Field>
      {state?.error && <p className="text-sm text-red-700 sm:col-span-3">{state.error}</p>}
      <div className="sm:col-span-3"><button disabled={pending} className={btn.primary}>{pending ? "Mengirim…" : "Kirim laporan biaya"}</button></div>
    </form>
  );
}
