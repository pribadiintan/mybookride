import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { requireRole, canSeePrivate } from "@/lib/auth";
import { getDb, schema as s } from "@/db";
import { PageHeader, Card, Field, input, btn, Alert } from "@/components/ui";
import { ROLE_LABEL, maskPhone, maskId } from "@/lib/format";
import { saveUser } from "../actions";

const ERR: Record<string, string> = { wajib: "Nama dan email wajib diisi.", password: "Password awal wajib diisi untuk pengguna baru.", email: "Email sudah dipakai pengguna lain." };

export default async function UserEdit({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const me = await requireRole("admin_ga");
  const db = await getDb();
  const isNew = id === "baru";
  const [u] = isNew ? [undefined] : await db.select().from(s.users).where(eq(s.users.id, Number(id)));
  if (!isNew && !u) notFound();
  const divs = await db.select().from(s.divisions).orderBy(s.divisions.code);
  const drivers = await db.select({ id: s.drivers.id, name: s.drivers.name, empNo: s.drivers.empNo }).from(s.drivers).orderBy(s.drivers.name);
  const priv = canSeePrivate(me);
  const isSuper = me.roles.includes("admin_ga");
  return (
    <>
      <PageHeader title={isNew ? "Tambah karyawan" : u!.name} />
      {sp.ok && <div className="mb-3"><Alert tone="emerald">Tersimpan.</Alert></div>}
      {sp.err && <div className="mb-3"><Alert tone="red">{ERR[sp.err] || "Gagal menyimpan."}</Alert></div>}
      <Card>
        <form action={saveUser} className="grid gap-3 sm:grid-cols-2">
          {u && <input type="hidden" name="id" value={u.id} />}
          <Field label="Nama"><input name="name" defaultValue={u?.name} className={input} /></Field>
          <Field label="Email (untuk login)"><input name="email" type="email" defaultValue={u?.email} className={input} /></Field>
          <Field label="NIK"><input name="empNo" defaultValue={u?.empNo} className={input} /></Field>
          <Field label="Jabatan"><input name="position" defaultValue={u?.position} className={input} /></Field>
          <Field label="Divisi"><select name="divisionId" defaultValue={u?.divisionId ?? ""} className={input}>{divs.map((d) => <option key={d.id} value={d.id}>{d.code} · {d.name}</option>)}</select></Field>
          {priv ? (
            <>
              <Field label="No. HP"><input name="phone" defaultValue={u?.phone} className={input} /></Field>
              <Field label="No. SIM"><input name="licenseNo" defaultValue={u?.licenseNo} className={input} /></Field>
            </>
          ) : (
            <Field label="No. HP / SIM" hint="Hanya Admin GA yang dapat melihat dan mengubah."><input disabled value={`${maskPhone(u?.phone || "")} · ${maskId(u?.licenseNo || "")}`} className={input} /></Field>
          )}
          <Field label={isNew ? "Password awal" : "Reset password (kosongkan jika tidak diubah)"}><input name="password" type="text" className={input} /></Field>
          <div className="flex flex-wrap gap-4 text-sm sm:col-span-2">
            <label className="flex items-center gap-2"><input type="checkbox" name="selfDriveAllowed" defaultChecked={u?.selfDriveAllowed} /> Boleh setir sendiri</label>
            <label className="flex items-center gap-2"><input type="checkbox" name="active" defaultChecked={u?.active ?? true} /> Aktif</label>
          </div>
          <fieldset className="sm:col-span-2">
            <legend className="mb-1 text-sm font-medium text-slate-700">Peran {!isSuper && <span className="text-xs font-normal text-slate-500">(hanya Admin GA yang dapat mengubah)</span>}</legend>
            <div className="flex flex-wrap gap-4 text-sm">
              {Object.entries(ROLE_LABEL).map(([k, l]) => (
                <label key={k} className="flex items-center gap-2"><input type="checkbox" name={`role_${k}`} disabled={!isSuper} defaultChecked={(u?.roles ?? ["pemohon"]).includes(k)} /> {l}</label>
              ))}
            </div>
          </fieldset>
          {isSuper && (
            <Field label="Tautkan ke data driver (untuk peran Driver)" className="sm:col-span-2">
              <select name="driverId" defaultValue={u?.driverId ?? ""} className={input}>
                <option value="">-</option>
                {drivers.map((d) => <option key={d.id} value={d.id}>{d.name} · {d.empNo}</option>)}
              </select>
            </Field>
          )}
          <div className="sm:col-span-2"><button className={btn.primary}>Simpan</button></div>
        </form>
      </Card>
    </>
  );
}
