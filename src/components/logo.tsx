/* eslint-disable @next/next/no-img-element */
export function Logo({ size = "md", tagline = true }: { size?: "md" | "lg"; tagline?: boolean }) {
  const lg = size === "lg";
  return (
    <span className="inline-flex items-center gap-2.5">
      <img src="/brand/remala-logo.webp" alt="Remala" width={144} height={109} className={lg ? "h-14 w-auto" : "h-9 w-auto"} />
      <span className="leading-none">
        <span className={`block font-black tracking-tight ${lg ? "text-4xl" : "text-xl"}`}>
          <span className="text-navy-700">Remala </span>
          <span className="text-brand-500">Book Ride</span>
        </span>
        {tagline && <span className={`mt-0.5 block font-bold text-brand-700 ${lg ? "text-base" : "text-[11px]"}`}>Fleet Booking & Management</span>}
      </span>
    </span>
  );
}
