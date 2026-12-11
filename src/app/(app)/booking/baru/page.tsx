import { requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { unratedBooking } from "@/lib/domain";
import { PageHeader } from "@/components/ui";
import { BookingForm } from "../booking-form";
import { toLocalInput } from "@/lib/format";
import { DEST_SUGGESTIONS } from "../destinations";

export const metadata = { title: "Booking baru" };

export default async function NewBooking() {
  const user = await requireUser();
  const settings = await getSettings();
  const ur = settings.requireRating ? await unratedBooking(user.id) : null;
  const t = new Date(Date.now() + 24 * 3600_000);
  const start = toLocalInput(t).slice(0, 10) + "T08:00";
  const end = toLocalInput(t).slice(0, 10) + "T16:00";
  return (
    <>
      <PageHeader title="Booking kendaraan" subtitle="Ajukan pemakaian kendaraan operasional. Ketersediaan di samping dihitung langsung dari jadwal." />
      <BookingForm
        init={{ startAt: start, endAt: end, passengers: 1, driveMode: "with_driver", travelType: "round_trip", destination: "", purpose: "", estimateKm: 0 }}
        maxPassengers={settings.maxPassengers}
        selfDriveAllowed={user.selfDriveAllowed}
        destinations={DEST_SUGGESTIONS}
        blocked={ur ? `Beri penilaian dulu untuk perjalanan ${ur.code} sebelum membuat booking baru (lihat halaman booking tersebut).` : undefined}
      />
    </>
  );
}
