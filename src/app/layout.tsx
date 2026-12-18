import type { Metadata } from "next";
import "./globals.css";
import "@xyflow/react/dist/style.css";
import "./command-center.css";
import "./cinematic.css";

export const metadata: Metadata = {
  title: "Context War — Campus Placement Adjudicator | CELESTIAL X",
  description:
    "Authority-aware campus placement eligibility engine and minimal proof-set adjudicator built for Klymb Vibe Code Hackathon.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-950 text-slate-100 antialiased selection:bg-emerald-500/30 selection:text-emerald-100">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-emerald-500 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-slate-950"
        >
          Skip to main content
        </a>
        {children}
      </body>
    </html>
  );
}
