import { requireRole } from "@/lib/auth";
import { PageHeader, Card } from "@/components/ui";
import { ImportForm } from "./form";

export const metadata = { title: "Impor karyawan" };

export default async function ImportPage() {
  await requireRole("admin_ga", "super_admin");
  return (
    <>
      <PageHeader title="Impor karyawan dari CSV" subtitle="Untuk mengisi data karyawan sekaligus. Atasan (approver) per divisi diatur di menu Setelan." />
      <Card>
        <p className="mb-2 text-sm text-slate-700">Kolom wajib: <code>nik, nama, email, kode_divisi</code>. Opsional: <code>telepon, jabatan, sim, boleh_setir_sendiri (ya/tidak), peran</code> (pisahkan dengan <code>|</code>, mis. <code>pemohon|leader</code>).</p>
        <pre className="mb-4 overflow-x-auto rounded-lg bg-slate-50 p-3 text-xs">nik,nama,email,kode_divisi,telepon,jabatan,sim,boleh_setir_sendiri,peran{"\n"}NIK900001,Contoh Karyawan,contoh.karyawan@mybookride.test,OPS,081200000000,Staf,,tidak,pemohon</pre>
        <ImportForm />
      </Card>
    </>
  );
}
