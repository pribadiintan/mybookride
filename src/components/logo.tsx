export function Logo({ size = "md", tagline = true }: { size?: "md" | "lg"; tagline?: boolean }) {
  const lg = size === "lg";
  return (
    <span className="inline-flex items-center gap-2.5">
      <svg viewBox="0 0 48 48" className={lg ? "h-14 w-14" : "h-9 w-9"} aria-hidden>
        <path d="M6 32a18 18 0 0 1 31-16" fill="none" stroke="#1f5fbf" strokeWidth="5" strokeLinecap="round" />
        <path d="M35 8l6 9-10.5 1.5z" fill="#1f5fbf" />
        <rect x="11" y="27" width="26" height="10" rx="3" fill="#00796b" />
        <path d="M15 27l3.5-6h11l3.5 6z" fill="#00796b" />
        <circle cx="17" cy="38" r="3" fill="#fff" stroke="#00796b" strokeWidth="2" />
        <circle cx="31" cy="38" r="3" fill="#fff" stroke="#00796b" strokeWidth="2" />
      </svg>
      <span className="leading-none">
        <span className={`block font-black tracking-tight ${lg ? "text-4xl" : "text-xl"}`}>
          <span className="text-navy-700">My</span>
          <span className="text-navy-600">Book</span>
          <span className="text-brand-700">Ride</span>
        </span>
        {tagline && <span className={`mt-0.5 block font-bold text-navy-600 ${lg ? "text-base" : "text-[11px]"}`}>Fleet Booking & Management</span>}
      </span>
    </span>
  );
}
