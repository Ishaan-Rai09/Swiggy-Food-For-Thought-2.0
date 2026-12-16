import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Offline",
};

export default function OfflinePage() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-ivory px-5">
      <div className="w-full max-w-[420px] rounded-[10px] border border-line bg-paper p-6 text-center">
        <span className="mx-auto grid size-10 place-items-center rounded-[8px] bg-orange font-display text-[16px] font-bold text-white">
          F
        </span>
        <h1 className="mt-4 font-display text-[20px] font-semibold">You are offline</h1>
        <p className="mt-2 text-[12.5px] leading-relaxed text-muted">
          FlexiFest does not cache role pages or live data. Reconnect to load a page you have not opened yet, or go back
          to the last cached screen.
        </p>
        <Link
          href="/"
          className="mt-5 inline-flex h-10 items-center justify-center rounded-full border border-orange bg-orange px-5 text-[13.5px] font-semibold text-white"
        >
          Go to home
        </Link>
      </div>
    </main>
  );
}
