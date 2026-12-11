import { getDb, isInstalled } from "@/db";
import { getUser } from "@/lib/auth";
import { redirect } from "next/navigation";
import { LoginForm } from "./form";
import { setupDatabase } from "./actions";
import { SetupButton } from "./setup-button";
import { Logo } from "@/components/logo";

export const dynamic = "force-dynamic";
export const metadata = { title: "Masuk" };

const DEMO = [
  ["user@mybookride.test", "User", "Karyawan yang mengajukan booking"],
  ["leader@mybookride.test", "Leader", "Approval tahap 1 (Divisi Operasi Proyek)"],
  ["admin.ga@mybookride.test", "Admin GA", "Approval tahap 2 & penugasan, serah terima, master data, dashboard"],
  ["driver@mybookride.test", "Driver", "Check-out & check-in kendaraan lewat scan QR"],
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
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#cfe0f2] p-4">
      <svg className="absolute inset-0 h-full w-full" preserveAspectRatio="xMidYMid slice" viewBox="0 0 1440 900" aria-hidden>
        <defs>
          <linearGradient id="sky" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#b8cfe8" />
            <stop offset="1" stopColor="#e6eff8" />
          </linearGradient>
          <pattern id="glass" width="46" height="34" patternUnits="userSpaceOnUse" patternTransform="skewY(-8)">
            <rect width="46" height="34" fill="#9fbad8" />
            <rect x="2" y="2" width="42" height="30" fill="#c3d6ec" />
          </pattern>
        </defs>
        <rect width="1440" height="900" fill="url(#sky)" />
        <path d="M0 900V120Q260 40 520 0H0z" fill="url(#glass)" opacity="0.55" />
        <path d="M0 900V260Q240 200 420 160L470 900z" fill="url(#glass)" opacity="0.5" />
        <path d="M1180 900V380h70v-60h60v60h130v520z" fill="url(#glass)" opacity="0.45" />
      </svg>
      <div className="relative w-full max-w-[560px] rounded-[28px] border border-white/70 bg-white/75 px-8 py-10 shadow-xl backdrop-blur-md sm:px-16">
        <div className="text-right text-xs text-slate-500">v1.2 · data demo</div>
        <div className="mt-2 flex justify-center"><Logo size="lg" /></div>
        <h2 className="mt-10 text-2xl text-slate-800">Selamat datang!</h2>
        {dbError ? (
          <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            {dbError === "nodb" ? (
              <>
                <p className="font-bold">Database belum terhubung.</p>
                <p className="mt-1">Di Vercel: project <b>mybookride</b> → <b>Storage</b> → <b>Create Database</b> → <b>Neon</b> → hubungkan ke project ini, lalu redeploy.</p>
              </>
            ) : (
              <p>Database sedang tidak bisa dihubungi. Coba muat ulang halaman dalam beberapa detik.</p>
            )}
          </div>
        ) : !installed ? (
          <div className="mt-4 space-y-3">
            {sp.proses && <p className="rounded-lg border border-sky-200 bg-sky-50 p-3 text-sm text-sky-900">Data sedang disiapkan. Tunggu sekitar 1 menit lalu muat ulang halaman ini.</p>}
            <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
              Database masih kosong. Siapkan tabel dan data dummy (±500 pengguna, 200 kendaraan, 30 driver, ±4.600 booking). Proses ini sekitar 30–60 detik.
            </p>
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
  );
}
