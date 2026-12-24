import type { Metadata, Viewport } from "next";
import "./globals.css";
import { siteUrl } from "@/lib/site";

const SITE = siteUrl();

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: "MuslimProMax · Pray on time. Scroll less. Keep your light.",
  description:
    "The iPhone app that calls you to prayer by name, pauses distracting apps at salah, and keeps your circle praying together. Join the waitlist for early access.",
  openGraph: {
    title: "MuslimProMax: join the waitlist",
    description: "Pray on time. Scroll less. Keep your light. Early access for the first on the list.",
    images: ["/og.jpg"],
    type: "website",
    siteName: "MuslimProMax",
  },
  twitter: { card: "summary_large_image", images: ["/og.jpg"] },
};

export const viewport: Viewport = { themeColor: "#070B1C", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <div className="sky" aria-hidden="true" />
        <div className="stars" aria-hidden="true" />
        {children}
      </body>
    </html>
  );
}
