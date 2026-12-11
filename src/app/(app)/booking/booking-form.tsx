"use client";
import { useActionState, useEffect, useState, useTransition } from "react";
import { saveBooking, checkAvailability } from "./actions";
import { btn, input, Field } from "@/components/ui";

type Init = {
  id?: number;
  startAt: string;
  endAt: string;
  passengers: number;
  driveMode: string;
  travelType: string;
  destination: string;
  purpose: string;
  estimateKm: number;
};
type Avail = Awaited<ReturnType<typeof checkAvailability>>;

export function BookingForm({ init, maxPassengers, selfDriveAllowed, destinations, blocked }: { init: Init; maxPassengers: number; selfDriveAllowed: boolean; destinations: string[]; blocked?: string }) {
  const [state, action, pending] = useActionState(saveBooking, null);
  const [start, setStart] = useState(init.startAt);
  const [end, setEnd] = useState(init.endAt);
  const [pax, setPax] = useState(init.passengers);
  const [mode, setMode] = useState(init.driveMode);
  const [avail, setAvail] = useState<Avail>(null);
  const [checking, startCheck] = useTransition();

  useEffect(() => {
    const t = setTimeout(() => {
      startCheck(async () => setAvail(await checkAvailability(start, end, pax, init.id)));
    }, 350);
    return () => clearTimeout(t);
  }, [start, end, pax, init.id]);

  const driverNeeded = mode === "with_driver";
  const short = avail && (avail.vehicles === 0 || (driverNeeded && avail.drivers === 0));
  const tight = avail && !short && (avail.vehicles <= 3 || (driverNeeded && avail.drivers <= 2));

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
      <form action={action} className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        {init.id && <input type="hidden" name="id" value={init.id} />}
        {blocked && <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{blocked}</div>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Berangkat">
            <input type="datetime-local" name="startAt" required value={start} onChange={(e) => setStart(e.target.value)} className={input} />
          </Field>
          <Field label="Kembali (perkiraan)">
            <input type="datetime-local" name="endAt" required value={end} onChange={(e) => setEnd(e.target.value)} className={input} />
          </Field>
          <Field label="Jumlah penumpang (termasuk Anda)">
            <select name="passengers" value={pax} onChange={(e) => setPax(Number(e.target.value))} className={input}>
              {Array.from({ length: maxPassengers }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>{n} orang</option>
              ))}
            </select>
          </Field>
          <Field label="Pengemudi" hint={!selfDriveAllowed ? "Setir sendiri hanya untuk karyawan yang punya izin (SIM terdaftar)." : undefined}>
            <select name="driveMode" value={mode} onChange={(e) => setMode(e.target.value)} className={input}>
              <option value="with_driver">Dengan driver</option>
              <option value="self_drive" disabled={!selfDriveAllowed}>Setir sendiri</option>
            </select>
          </Field>
          <Field label="Jenis perjalanan">
            <select name="travelType" defaultValue={init.travelType} className={input}>
              <option value="round_trip">Pulang pergi</option>
              <option value="one_way">Sekali jalan</option>
              <option value="group">Perjalanan grup / beberapa tujuan</option>
            </select>
          </Field>
          <Field label="Perkiraan jarak (km, pulang pergi)" hint="Opsional, membantu estimasi biaya.">
            <input type="number" min={0} name="estimateKm" defaultValue={init.estimateKm || ""} className={input} />
          </Field>
          <Field label="Tujuan" className="sm:col-span-2">
            <input name="destination" required list="dest-list" defaultValue={init.destination} placeholder="Mis. Proyek Gedung Kuningan" className={input} />
            <datalist id="dest-list">
              {destinations.map((d) => (
                <option key={d} value={d} />
              ))}
            </datalist>
          </Field>
          <Field label="Keperluan" className="sm:col-span-2">
            <textarea name="purpose" required rows={3} defaultValue={init.purpose} placeholder="Mis. Rapat koordinasi dengan klien" className={input} />
          </Field>
        </div>
        {state?.errors && (
          <ul className="list-disc space-y-1 rounded-lg border border-red-200 bg-red-50 py-2 pl-8 pr-3 text-sm text-red-800">
            {state.errors.map((e: string) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        )}
        <div className="flex items-center gap-3">
          <button disabled={pending || !!blocked} className={btn.primary}>
            {pending ? "Mengirim…" : init.id ? "Kirim ulang untuk approval" : "Ajukan booking"}
          </button>
          <span className="text-xs text-slate-500">Kendaraan dan driver akan ditentukan Admin GA setelah disetujui.</span>
        </div>
      </form>

      <aside className="space-y-3">
        <div className={`rounded-xl border p-4 shadow-sm ${short ? "border-red-200 bg-red-50" : tight ? "border-amber-200 bg-amber-50" : "border-emerald-200 bg-emerald-50"}`}>
          <h3 className="text-sm font-semibold text-slate-800">Ketersediaan di jam ini</h3>
          {!avail ? (
            <p className="mt-2 text-sm text-slate-600">{checking ? "Mengecek…" : "Isi jam berangkat dan kembali."}</p>
          ) : (
            <>
              <dl className="mt-3 grid grid-cols-2 gap-2">
                <div className="rounded-lg bg-white/70 p-2.5">
                  <dt className="text-xs text-slate-500">Kendaraan ≥ {pax} kursi</dt>
                  <dd className="text-2xl font-semibold tabular-nums text-slate-900">{avail.vehicles}</dd>
                </div>
                <div className="rounded-lg bg-white/70 p-2.5">
                  <dt className="text-xs text-slate-500">Driver bebas</dt>
                  <dd className="text-2xl font-semibold tabular-nums text-slate-900">{driverNeeded ? avail.drivers : "–"}</dd>
                </div>
              </dl>
              {driverNeeded && avail.drivers > avail.driversInShift && (
                <p className="mt-2 text-xs text-slate-600">{avail.drivers - avail.driversInShift} driver bebas tapi jam ini di luar shift mereka.</p>
              )}
              <p className="mt-2 text-xs text-slate-600">
                {Object.entries(avail.byType)
                  .map(([t, n]) => `${t}: ${n}`)
                  .join(" · ")}
              </p>
              {avail.blockedByDocs > 0 && <p className="mt-1 text-xs text-slate-500">{avail.blockedByDocs} kendaraan tidak dihitung karena pajak/KIR kedaluwarsa.</p>}
              {short && <p className="mt-2 text-sm font-medium text-red-800">Penuh di jam ini. Coba geser jadwal, atau tetap ajukan dan Admin GA akan mencarikan solusi.</p>}
              {tight && <p className="mt-2 text-sm font-medium text-amber-900">Tersisa sedikit. Ajukan secepatnya.</p>}
            </>
          )}
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs leading-relaxed text-slate-600 shadow-sm">
          <b className="text-slate-800">Alur:</b> pengajuan → approval Leader Employee → approval Leader Admin → Admin GA menugaskan kendaraan & driver → serah terima (scan QR) → kembali → laporan biaya & penilaian.
        </div>
      </aside>
    </div>
  );
}
