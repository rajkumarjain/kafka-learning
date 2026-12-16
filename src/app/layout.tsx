import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "Kafka Explorer",
  description: "Learn Apache Kafka: overview, architecture and interactive 3D practical scenarios.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <header className="sticky top-0 z-10 border-b border-slate-800 bg-[#080e19]/90 backdrop-blur">
          <nav className="mx-auto flex max-w-7xl items-center gap-6 px-5 py-3 text-sm">
            <Link href="/" className="flex items-center gap-2 font-semibold text-slate-100">
              <span
                aria-hidden="true"
                className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-sky-400 bg-[#0b1220] text-sm font-bold text-slate-50"
              >
                R
              </span>
              Kafka Explorer
            </Link>
            <Link href="/" className="text-slate-400 hover:text-white">
              Overview
            </Link>
            <Link href="/patterns" className="text-slate-400 hover:text-white">
              Patterns
            </Link>
            <Link href="/scenarios" className="text-slate-400 hover:text-white">
              Practical Scenarios
            </Link>
          </nav>
        </header>
        {children}
      </body>
    </html>
  );
}
