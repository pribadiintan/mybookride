"use client";
import { useFormStatus } from "react-dom";
export function SetupButton() {
  const { pending } = useFormStatus();
  return (
    <button disabled={pending} className="w-full rounded-full bg-[#009688] py-3.5 font-bold text-white hover:bg-brand-700 disabled:opacity-60">
      {pending ? "Menyiapkan database… mohon tunggu" : "Siapkan database & data dummy"}
    </button>
  );
}
