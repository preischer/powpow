import type { Metadata } from "next";
import Link from "next/link";
import "@fontsource/rye";
import "@fontsource/zilla-slab/500.css";
import "@fontsource/zilla-slab/700.css";
import "./globals.css";
import { LogoMark, Ridge } from "@/components/Logo";

export const metadata: Metadata = {
  title: "powpow · plan ski trips with your crew",
  description: "Real snow forecasts, group polls and trip logistics in one place.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col antialiased">
        <header className="bg-slate-900 text-slate-50">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
            <Link href="/" className="flex items-center gap-2">
              <LogoMark size={44} />
              <span className="leading-none">
                <span className="block text-3xl" style={{ fontFamily: "var(--font-western)" }}>
                  powpow
                </span>
                <span className="block text-[10px] tracking-[0.3em] text-brass-400 uppercase" style={{ fontFamily: "var(--font-slab)" }}>
                  ★ Ride the storm ★
                </span>
              </span>
            </Link>
            <nav className="flex items-center gap-5 text-sm">
              <Link href="/" className="font-semibold tracking-wide uppercase hover:text-brass-400">
                Powder radar
              </Link>
              <Link href="/new" className="btn">
                Plan a trip
              </Link>
            </nav>
          </div>
          <div className="rope" />
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">{children}</main>
        <footer className="mt-8">
          <Ridge className="block h-20 w-full" />
          <div className="bg-slate-900 text-slate-300">
            <div className="mx-auto max-w-6xl px-4 py-5 text-xs">
              Weather: <a className="underline" href="https://open-meteo.com/">Open-Meteo</a> (CC BY 4.0, global model blend),{" "}
              <a className="underline" href="https://www.weather.gov/documentation/services-web-api">NOAA National Weather Service</a> (US),{" "}
              <a className="underline" href="https://www.nrcs.usda.gov/resources/data-and-reports/snow-and-climate-monitoring-snotel-network">USDA NRCS SNOTEL</a> (measured US snowpack). Forecasts are model output: check the resort report and avalanche forecast before you drop in.
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
