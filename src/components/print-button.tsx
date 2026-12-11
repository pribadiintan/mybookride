"use client";
export function PrintButton({ label = "Cetak / simpan PDF" }: { label?: string }) {
  return (
    <button onClick={() => window.print()} className="rounded-lg bg-brand-700 px-3.5 py-2 text-sm font-medium text-white hover:bg-brand-800">
      {label}
    </button>
  );
}
