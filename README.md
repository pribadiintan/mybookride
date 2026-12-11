# MyBookRide

Aplikasi web untuk booking dan pengelolaan kendaraan operasional: siapa memakai kendaraan apa, sampai kapan, siapa yang menyetujui, driver mana yang tersedia, dan berapa biayanya.

Semua data adalah **data dummy** (500 pengguna, 200 kendaraan, 30 driver, ±4.600 booking).

## Fitur
- Booking dengan cek ketersediaan kendaraan & driver secara langsung
- Approval berjenjang (Leader Employee → Leader Admin, bisa diatur 1–3 lapis), semua keputusan manual
- Penugasan oleh Admin GA dengan rekomendasi kendaraan/driver dan saran gabung perjalanan
- SPK digital, serah terima lewat QR (check-out/check-in, odometer, BBM, foto)
- Status kendaraan: Tersedia, Dipesan, Sedang dipakai, Terlambat kembali, Perawatan, Nonaktif
- Laporan biaya (BBM, tol, parkir), voucher BBM, laporan insiden, rating driver
- Pengingat pajak/KIR/servis, jadwal perawatan yang memblokir booking
- Dashboard manajemen: OPEX, biaya per km, utilisasi, BBM boros, beban driver, insight otomatis (tanpa AI)
- Data pribadi lengkap hanya untuk Admin GA

## Akun demo (password `demo123`)
| Peran | Email |
|---|---|
| Pemohon | pemohon@mybookride.test |
| Leader Employee | leader@mybookride.test |
| Leader Admin | leader.admin@mybookride.test |
| Admin GA | admin.ga@mybookride.test |
| Manajemen | manajemen@mybookride.test |
| Super Admin | superadmin@mybookride.test |

## Teknologi
Next.js 16 (App Router) · TypeScript · Tailwind CSS 4 · Drizzle ORM · Postgres (Neon) · PGlite untuk lokal.

## Menjalankan lokal
```bash
npm install
npm run dev   # tanpa DATABASE_URL memakai PGlite di ./.pglite
```
Buka `/login`, klik **Siapkan database & data dummy**.

## Variabel lingkungan
- `DATABASE_URL` – koneksi Postgres (Neon). Tanpa ini memakai PGlite lokal.
- `AUTH_SECRET` – kunci tanda tangan sesi (wajib di production).
