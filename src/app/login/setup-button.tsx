"use client";
import { useFormStatus } from "react-dom";
export function SetupButton() {
  const { pending } = useFormStatus();
  return (
    <button disabled={pending} className="w-full rounded-lg bg-teal-700 px-4 py-2.5 font-medium text-white hover:bg-teal-800 disabled:opacity-60">
      {pending ? "Menyiapkan database… mohon tunggu" : "Siapkan database & data dummy"}
    </button>
  );
}
