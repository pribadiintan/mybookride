import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { requireRole } from "@/lib/auth";
import { getDb, schema as s } from "@/db";
import { PageHeader, Card, Field, input, btn, Alert, Badge } from "@/components/ui";
import { EMP_ROLES, INACTIVE_REASONS, primaryRole, fmtDateTime } from "@/lib/format";
import { saveUser, disableUser, enableUser, deleteUser } from "../actions";
import { RoleFields } from "../role-fields";

const ERR: Record<string, string> = {
  wajib: "Nama dan email wajib diisi.",
  password: "Password awal wajib diisi untuk employee baru.",
  email: "Email sudah dipakai employee lain.",
  self: "Anda tidak bisa mengubah role akun Anda sendiri.",
  reason: "Pilih alasan nonaktif.",
  reasonNote: "Alasan 'Lainnya' wajib diberi keterangan.",
  selfdisable: "Anda tidak bisa menonaktifkan akun Anda sendiri.",
  selfdelete: "Anda tidak bisa menghapus akun Anda sendiri.",
  inuse: "Employee ini sudah punya riwayat booking, approval, atau perjalanan sehingga tidak bisa dihapus. Nonaktifkan saja dengan alasan.",
};
const OK: Record<string, string> = { "1": "Tersimpan.", disabled: "Employee dinonaktifkan.", enabled: "Employee diaktifkan kembali." };

export default async function UserEdit({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  await requireRole("admin_ga");
  const db = await getDb();
  const isNew = id === "baru";
  const [u] = isNew ? [undefined] : await db.select().from(s.users).where(eq(s.users.id, Number(id)));
  if (!isNew && !u) notFound();
  const divs = await db.select().from(s.divisions).orderBy(s.divisions.code);
  const [drv] = u?.driverId ? await db.select().from(s.drivers).where(eq(s.drivers.id, u.driverId)) : [undefined];
  const matrix = await db.select({ divisionId: s.approvalMatrix.divisionId, approverId: s.approvalMatrix.approverId, name: s.users.name }).from(s.approvalMatrix).leftJoin(s.users, eq(s.users.id, s.approvalMatrix.approverId)).where(eq(s.approvalMatrix.level, 1));
  const myDivs = new Set(matrix.filter((m) => m.approverId === u?.id).map((m) => m.divisionId));
  const otherApprover = new Map(matrix.filter((m) => m.approverId !== u?.id).map((m) => [m.divisionId, m.name]));
  const role = u ? primaryRole(u.roles) : "pemohon";

  const leaderBlock = (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
      <div className="mb-2 text-sm font-bold text-slate-800">Approver (TL) untuk divisi</div>
      <div className="grid gap-1.5 sm:grid-cols-2">
        {divs.map((d) => (
          <label key={d.id} className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="approveDiv" value={d.id} defaultChecked={u ? myDivs.has(d.id) : false} className="accent-brand-700" />
            <span>{d.code} · {d.name}</span>
            {otherApprover.get(d.id) && <span className="text-xs text-slate-500">(sekarang: {otherApprover.get(d.id)})</span>}
          </label>
        ))}
      </div>
      <p className="mt-2 text-xs text-slate-500">Divisi yang dicentang akan menggunakan employee ini sebagai approver TL, menggantikan approver sebelumnya.</p>
    </div>
  );
  const driverBlock = (
    <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-4">
      <Field label="Jenis SIM"><select name="licenseType" defaultValue={drv?.licenseType ?? "A"} className={input}>{["A", "B1", "B1 Umum", "B2"].map((x) => <option key={x}>{x}</option>)}</select></Field>
      <Field label="SIM berlaku s.d."><input type="date" name="licenseExpiry" defaultValue={drv?.licenseExpiry ?? ""} className={input} /></Field>
      <Field label="Shift"><select name="shift" defaultValue={drv?.shift ?? "pagi"} className={input}><option value="pagi">Pagi 06–15</option><option value="siang">Siang 11–20</option><option value="penuh">Penuh 06–20</option></select></Field>
      <Field label="Pool"><input name="pool" defaultValue={drv?.pool ?? "Pool Jakarta"} className={input} /></Field>
      <p className="text-xs text-slate-500 sm:col-span-4">Hari kerja dan cuti driver diatur di <Link href="/master/jadwal-driver" className="font-bold text-brand-700 hover:underline">Master → Jadwal Driver</Link>.</p>
    </div>
  );

  return (
    <>
      <PageHeader
        title={isNew ? "Tambah employee" : u!.name}
        actions={<Link href="/master/karyawan" className={btn.secondary}>Kembali</Link>}
      />
      {sp.ok && <div className="mb-3"><Alert tone="emerald">{OK[sp.ok] ?? "Tersimpan."}</Alert></div>}
      {sp.err && <div className="mb-3"><Alert tone="red">{ERR[sp.err] || "Gagal menyimpan."}</Alert></div>}
      {u && !u.active && (
        <div className="mb-3"><Alert tone="amber">Nonaktif sejak {fmtDateTime(u.inactiveAt)} · Alasan: <b>{u.inactiveReason || "-"}</b>. Employee ini tidak bisa login.</Alert></div>
      )}
      <Card>
        <form action={saveUser} className="grid gap-3 sm:grid-cols-2">
          {u && <input type="hidden" name="id" value={u.id} />}
          <Field label="Nama"><input name="name" required defaultValue={u?.name} className={input} /></Field>
          <Field label="Email (untuk login)"><input name="email" type="email" required defaultValue={u?.email} className={input} /></Field>
          <Field label="NIK"><input name="empNo" defaultValue={u?.empNo} className={input} /></Field>
          <Field label="Jabatan"><input name="position" defaultValue={u?.position} className={input} /></Field>
          <Field label="Divisi"><select name="divisionId" defaultValue={u?.divisionId ?? ""} className={input}>{divs.map((d) => <option key={d.id} value={d.id}>{d.code} · {d.name}</option>)}</select></Field>
          <Field label="No. HP"><input name="phone" defaultValue={u?.phone} className={input} /></Field>
          <Field label="No. SIM"><input name="licenseNo" defaultValue={u?.licenseNo} className={input} /></Field>
          <Field label={isNew ? "Password awal" : "Reset password (kosongkan jika tidak diubah)"}><input name="password" type="text" className={input} /></Field>
          <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" name="selfDriveAllowed" defaultChecked={u?.selfDriveAllowed} className="accent-brand-700" /> Boleh setir sendiri</label>
          <RoleFields initial={role} options={EMP_ROLES.map(({ key, label }) => ({ key, label }))} leaderBlock={leaderBlock} driverBlock={driverBlock} />
          <div className="sm:col-span-2"><button className={btn.primary}>Simpan</button></div>
        </form>
      </Card>

      {u && (
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <Card title="Status employee">
            {u.active ? (
              <form action={disableUser} className="grid gap-3 sm:grid-cols-[180px_1fr]">
                <input type="hidden" name="id" value={u.id} />
                <Field label="Alasan nonaktif"><select name="reason" required defaultValue="" className={input}><option value="" disabled>Pilih…</option>{INACTIVE_REASONS.map((r) => <option key={r}>{r}</option>)}</select></Field>
                <Field label="Keterangan"><input name="note" placeholder="Wajib jika Lainnya" className={input} /></Field>
                <div className="sm:col-span-2"><button className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-bold text-amber-800 hover:bg-amber-100">Nonaktifkan</button></div>
              </form>
            ) : (
              <form action={enableUser} className="flex items-center gap-3">
                <input type="hidden" name="id" value={u.id} />
                <Badge tone="slate">Nonaktif · {u.inactiveReason}</Badge>
                <button className={btn.secondary}>Aktifkan kembali</button>
              </form>
            )}
          </Card>
          <Card title="Hapus employee">
            <form action={deleteUser} className="flex flex-wrap items-center gap-3">
              <input type="hidden" name="id" value={u.id} />
              <p className="flex-1 text-sm text-slate-600">Hanya bisa untuk employee tanpa riwayat booking, approval, atau perjalanan.</p>
              <button className="rounded-lg border border-red-300 px-4 py-2 text-sm font-bold text-red-700 hover:bg-red-50">Hapus permanen</button>
            </form>
          </Card>
        </div>
      )}
    </>
  );
}
