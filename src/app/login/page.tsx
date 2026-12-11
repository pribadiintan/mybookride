import { getDb, isInstalled } from "@/db";
import { getUser } from "@/lib/auth";
import { redirect } from "next/navigation";
import { LoginForm } from "./form";
import { setupDatabase } from "./actions";
import { SetupButton } from "./setup-button";

export const dynamic = "force-dynamic";
export const metadata = { title: "Masuk" };

const DEMO = [
  ["pemohon@mybookride.test", "Pemohon", "Karyawan yang mengajukan booking"],
  ["leader@mybookride.test", "Leader Employee", "Approval lapis 1 (Divisi Operasi Proyek)"],
  ["leader.admin@mybookride.test", "Leader Admin", "Approval lapis 2"],
  ["admin.ga@mybookride.test", "Admin GA", "Penugasan, serah terima QR, biaya, master data"],
  ["manajemen@mybookride.test", "Manajemen", "Dashboard OPEX & efisiensi"],
  ["superadmin@mybookride.test", "Super Admin", "Pengguna, divisi, setelan aplikasi"],
];

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ siap?: string; proses?: string }> }) {
  const sp = await searchParams;
  let installed = false;
  let dbError = "";
  const noDbOnServer = !!process.env.VERCEL && !process.env.DATABASE_URL && !process.env.POSTGRES_URL;
  if (noDbOnServer) dbError = "nodb";
  else
    try {
      installed = await isInstalled(await getDb());
    } catch (e) {
      console.error("DB connection failed", e);
      dbError = "conn";
    }
  if (installed && (await getUser())) redirect("/");
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="hidden flex-col justify-between bg-teal-800 p-10 text-white lg:flex">
        <div className="flex items-center gap-2 text-lg font-semibold">
          <span className="grid h-8 w-8 place-items-center rounded-md bg-amber-400 font-bold text-teal-950">MB</span>
          My<span className="-ml-2 text-amber-300">BookRide</span>
        </div>
        <div>
          <h1 className="text-3xl font-semibold leading-tight">Siapa memakai kendaraan apa, sampai kapan, dan berapa biayanya.</h1>
          <p className="mt-4 max-w-md text-teal-100">
            Booking kendaraan operasional dengan approval berjenjang, penugasan driver, serah terima lewat QR, dan insight biaya untuk manajemen.
          </p>
        </div>
        <p className="text-xs text-teal-200/80">Versi demo. Semua nama, kendaraan, dan nomor adalah data fiktif.</p>
      </div>
      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-md">
          <h2 className="text-2xl font-semibold text-slate-900">Masuk</h2>
          {dbError ? (
            <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              {dbError === "nodb" ? (
                <>
                  <p className="font-medium">Database belum terhubung.</p>
                  <p className="mt-1">Di Vercel: project <b>mybookride</b> → <b>Storage</b> → <b>Create Database</b> → <b>Neon</b> → hubungkan ke project ini, lalu redeploy. Setelah itu halaman ini menampilkan tombol untuk menyiapkan data dummy.</p>
                </>
              ) : (
                <p>Database sedang tidak bisa dihubungi. Coba muat ulang halaman dalam beberapa detik.</p>
              )}
            </div>
          ) : !installed ? (
            <div className="mt-4 space-y-3">
              <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                Database masih kosong. Siapkan tabel dan data dummy (±500 pengguna, 200 kendaraan, 30 driver, ±4.600 booking). Proses ini sekitar 30–60 detik.
              </p>
              {sp.proses && <p className="rounded-lg border border-sky-200 bg-sky-50 p-3 text-sm text-sky-900">Data sedang disiapkan dari tab/klik lain. Tunggu sekitar 1 menit lalu muat ulang halaman ini.</p>}
              <form action={setupDatabase}>
                <SetupButton />
              </form>
            </div>
          ) : (
            <>
              {sp.siap && <p className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">Database siap. Silakan masuk dengan akun demo.</p>}
              <LoginForm demo={DEMO} />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
