import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { getDb, schema as s } from "@/db";
import { PageHeader, Alert } from "@/components/ui";
import { BookingForm } from "../../booking-form";
import { toLocalInput } from "@/lib/format";
import { DEST_SUGGESTIONS } from "../../destinations";

export default async function EditBooking({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const settings = await getSettings();
  const db = await getDb();
  const [b] = await db.select().from(s.bookings).where(eq(s.bookings.id, Number(id)));
  if (!b || b.requesterId !== user.id || b.status !== "revise") notFound();
  const notes = await db.select().from(s.approvals).where(eq(s.approvals.bookingId, b.id));
  const last = notes.filter((n) => n.decision === "revise").pop();
  return (
    <>
      <PageHeader title={`Revisi ${b.code}`} subtitle="Perbaiki pengajuan lalu kirim ulang. Approval dimulai lagi dari lapis 1." />
      {last && (
        <div className="mb-4">
          <Alert>Catatan approver: “{last.note}”</Alert>
        </div>
      )}
      <BookingForm
        init={{ id: b.id, startAt: toLocalInput(b.startAt), endAt: toLocalInput(b.endAt), passengers: b.passengers, driveMode: b.driveMode, travelType: b.travelType, destination: b.destination, purpose: b.purpose, estimateKm: b.estimateKm }}
        maxPassengers={settings.maxPassengers}
        selfDriveAllowed={user.selfDriveAllowed}
        destinations={DEST_SUGGESTIONS}
      />
    </>
  );
}
