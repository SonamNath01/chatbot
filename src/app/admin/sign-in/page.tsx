import type { Metadata } from "next";
import { EmptyHall } from "@/components/admin/empty-hall";
import { SignInForm } from "@/components/admin/sign-in-form";
import { Wordmark } from "@/components/site/wordmark";

export const metadata: Metadata = { title: "Sign in" };

export default function SignInPage() {
  return (
    <EmptyHall>
      <main className="flex min-h-dvh items-end justify-center p-4 md:items-center md:justify-end md:p-[clamp(24px,4vw,72px)]">
        <div className="material w-full max-w-[440px] rounded-[24px] p-6 md:p-10">
          <Wordmark className="text-[19px]" />
          <h1 className="font-display unsqueeze mt-10 text-[38px] leading-none">Staff sign in</h1>
          <p className="text-ink-2 mt-3 text-[15.5px]">
            Use your Max Cinema work email. Bookings, shows, refunds and Maxi&apos;s inbox for all
            four cinemas.
          </p>
          <SignInForm />
        </div>
      </main>
    </EmptyHall>
  );
}
