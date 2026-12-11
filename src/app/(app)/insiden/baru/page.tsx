import { eq, and } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { getDb, schema as s } from "@/db";
import { PageHeader, Card, Field, input, btn, Alert } from "@/components/ui";
import { toLocalInput } from "@/lib/format";
import { reportIncident } from "../actions";
import { PhotoInput } from "../../scan/[token]/photo-input";

export const metadata = { title: "Laporkan insiden" };

export default async function NewIncident({ searchParams }: { searchParams: Promise<{ booking?: string; err?: string }> }) {
  const sp = await searchParams;
  await requireUser();
  const db = await getDb();
  const [b] = sp.booking ? await db.select().from(s.bookings).where(and(eq(s.bookings.id, Number(sp.booking)))) : [];
  const vehicles = await db.select({ id: s.vehicles.id, plate: s.vehicles.plate, model: s.vehicles.model }).from(s.vehicles).where(eq(s.vehicles.active, true)).orderBy(s.vehicles.plate);
  return (
    <>
      <PageHeader title="Laporkan insiden" subtitle="Kerusakan, kecelakaan, kehilangan, atau kejadian lain terkait kendaraan." />
      {sp.err && <div className="mb-4"><Alert tone="red">Lengkapi kendaraan, waktu, dan uraian kejadian.</Alert></div>}
      <Card>
        <form action={reportIncident} className="grid gap-4 sm:grid-cols-2">
          {b && <input type="hidden" name="bookingId" value={b.id} />}
          <Field label="Kendaraan">
            <select name="vehicleId" defaultValue={b?.vehicleId ?? ""} required className={input}>
              <option value="">Pilih kendaraan</option>
              {vehicles.map((v) => <option key={v.id} value={v.id}>{v.plate} · {v.model}</option>)}
            </select>
          </Field>
          <Field label="Waktu kejadian"><input type="datetime-local" name="occurredAt" required defaultValue={toLocalInput(new Date())} className={input} /></Field>
          <Field label="Jenis">
            <select name="type" className={input}><option value="kerusakan">Kerusakan</option><option value="kecelakaan">Kecelakaan</option><option value="kehilangan">Kehilangan</option><option value="lainnya">Lainnya</option></select>
          </Field>
          <Field label="Tingkat">
            <select name="severity" className={input}><option value="ringan">Ringan</option><option value="sedang">Sedang</option><option value="berat">Berat</option></select>
          </Field>
          <Field label="Uraian kejadian" className="sm:col-span-2"><textarea name="description" rows={3} required className={input} /></Field>
          <Field label="Foto (opsional)" className="sm:col-span-2"><PhotoInput /></Field>
          <div className="sm:col-span-2"><button className={btn.primary}>Kirim laporan</button></div>
        </form>
      </Card>
    </>
  );
}
