import type { Metadata } from "next";
import { SignInForm } from "@/components/admin/sign-in-form";

export const metadata: Metadata = { title: "Sign in" };

export default function SignInPage() {
  return (
    <main className="grid min-h-dvh md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <section className="relative hidden overflow-hidden bg-house p-12 text-house-ink md:flex md:flex-col md:justify-between">
        <p className="micro text-house-ink-3">Interval · Back of house</p>
        <div>
          <svg viewBox="0 0 400 120" className="mb-10 w-full max-w-md" aria-hidden>
            <path d="M10 100 Q200 70 390 100" fill="none" stroke="#FFF7E6" strokeWidth="2" />
            <path d="M120 0 L10 100 M280 0 L390 100" stroke="#FFF7E6" strokeOpacity="0.08" />
          </svg>
          <p className="font-display text-[64px] leading-[0.95] italic">The show runs on you.</p>
          <p className="mt-4 max-w-sm text-[15px] text-house-ink-3">Bookings, shows, refunds and the assistant inbox for all four Interval cinemas.</p>
        </div>
        <p className="font-mono text-[11px] tracking-[0.08em] text-house-ink-3">AMD · SRT · VAD · RJT</p>
      </section>
      <section className="flex items-center justify-center px-6 py-16">
        <div className="w-full max-w-sm">
          <p className="font-display text-[30px] leading-none italic md:hidden">Interval</p>
          <h1 className="mt-6 font-display text-[44px] leading-none md:mt-0">Staff sign in</h1>
          <p className="mt-3 text-[15px] text-ink-2">Use your Interval work email.</p>
          <SignInForm />
        </div>
      </section>
    </main>
  );
}
