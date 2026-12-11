import type { Metadata, Viewport } from "next";
import "@fontsource/lato/400.css";
import "@fontsource/lato/700.css";
import "@fontsource/lato/900.css";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Remala Book Ride", template: "%s · Remala Book Ride" },
  description: "Booking dan pengelolaan kendaraan operasional: siapa memakai apa, sampai kapan, dan berapa biayanya.",
};
export const viewport: Viewport = { themeColor: "#095591" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className="h-full antialiased">
      <body className="min-h-full font-sans">{children}</body>
    </html>
  );
}
