import type { Metadata } from "next";
import { DoomFooter } from "@/components/DoomFooter";
import { DoomNavbar } from "@/components/DoomNavbar";
import "./globals.css";

export const metadata: Metadata = {
  title: "DoomMed — Clinic Appointments",
  description:
    "Minimalistic hospital clinic, physician, and appointment booking interface.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="dark h-full antialiased">
      <body className="min-h-full flex flex-col bg-doom-obsidian text-doom-text selection:bg-doom-cloak/30 selection:text-doom-text">
        <DoomNavbar />
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6">
          {children}
        </main>
        <DoomFooter />
      </body>
    </html>
  );
}
