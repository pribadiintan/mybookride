import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { requireUser, hasRole } from "@/lib/auth";
import { getDb, schema as s } from "@/db";
import { PageHeader, Card, Badge, Field, input, btn } from "@/components/ui";
import { fmtDateTime, rupiah } from "@/lib/format";
import { resolveIncident } from "../actions";

export default async function IncidentDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const db = await getDb();
  const [row] = await db
    .select({ i: s.incidents, v: s.vehicles, reporter: s.users.name })
    .from(s.incidents)
    .innerJoin(s.vehicles, eq(s.vehicles.id, s.incidents.vehicleId))
    .innerJoin(s.users, eq(s.users.id, s.incidents.reportedById))
    .where(eq(s.incidents.id, Number(id)));
  if (!row || !(row.i.reportedById === user.id || hasRole(user, "admin_ga", "manajemen"))) notFound();
  const { i, v } = row;
  return (
    <>
      <PageHeader title={`Insiden · ${v.plate}`} subtitle={<span className="flex gap-2"><Badge tone={i.status === "open" ? "amber" : "emerald"}>{i.status === "open" ? "Terbuka" : "Selesai"}</Badge><span className="capitalize">{i.type} · {i.severity}</span></span>} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Kejadian">
          <p className="text-sm text-slate-800">{i.description}</p>
          <p className="mt-2 text-xs text-slate-500">{fmtDateTime(i.occurredAt)} · dilaporkan {row.reporter}{i.bookingId && <> · <Link className="text-teal-700 hover:underline" href={`/booking/${i.bookingId}`}>lihat booking</Link></>}</p>
          {i.photo && <img src={i.photo} alt="Foto insiden" className="mt-3 max-h-64 rounded border" />}
        </Card>
        <Card title="Penanganan">
          {i.status === "resolved" ? (
            <p className="text-sm text-slate-700">{i.resolvedNote || "Selesai"} · biaya {rupiah(i.repairCost)}</p>
          ) : hasRole(user, "admin_ga") ? (
            <form action={resolveIncident} className="space-y-3">
              <input type="hidden" name="id" value={i.id} />
              <Field label="Biaya perbaikan (Rp)"><input name="repairCost" type="number" min={0} className={input} /></Field>
              <Field label="Catatan penanganan"><input name="resolvedNote" className={input} /></Field>
              <button className={btn.primary}>Tandai selesai</button>
            </form>
          ) : (
            <p className="text-sm text-slate-500">Sedang ditangani Admin GA.</p>
          )}
        </Card>
      </div>
    </>
  );
}
