"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { isLocale } from "@/lib/i18n";
import { STATES } from "@/messages/site/states";
import { Container } from "./page";

function useStates() {
  const { locale } = useParams<{ locale?: string }>();
  const l = locale && isLocale(locale) ? locale : "en";
  return { l, s: STATES[l] };
}

function Frame({
  code,
  title,
  body,
  children,
}: {
  code: string;
  title: string;
  body: string;
  children: React.ReactNode;
}) {
  return (
    <main className="min-h-[70vh]">
      <Container className="grid gap-10 py-20 md:grid-cols-12 md:py-32">
        <div aria-hidden className="relative md:col-span-5">
          <div className="bg-house relative aspect-[4/3] w-full overflow-hidden">
            <span className="bg-house-ink/20 absolute inset-y-0 left-1/2 w-px" />
            <span className="bg-house-ink/20 absolute inset-x-0 top-1/2 h-px" />
            <span className="border-house-ink/40 absolute top-1/2 left-1/2 aspect-square h-[62%] -translate-x-1/2 -translate-y-1/2 rounded-full border" />
            <span className="font-display text-house-ink absolute inset-0 grid place-items-center text-[clamp(4rem,10vw,8rem)] leading-none italic">
              {code}
            </span>
            <span className="micro text-house-ink-3 absolute top-4 left-4">REEL ? · FR 00</span>
            <span className="bg-exit absolute -right-3 bottom-[18%] h-[3px] w-1/2 rotate-[-8deg]" />
          </div>
        </div>
        <div className="flex flex-col justify-center md:col-span-6 md:col-start-7">
          <h1 className="font-display text-display-l">{title}</h1>
          <p className="text-body-l text-ink-2 mt-4 max-w-md">{body}</p>
          <div className="mt-8 flex flex-wrap gap-3">{children}</div>
        </div>
      </Container>
    </main>
  );
}

const btn =
  "inline-flex h-11 items-center rounded-xs px-5 text-[15px] font-medium transition-colors";

export function Lost() {
  const { l, s } = useStates();
  return (
    <Frame code="404" title={s.notFoundTitle} body={s.notFoundBody}>
      <Link href={`/${l}`} className={`${btn} bg-ink text-paper hover:bg-ink-2`}>
        {s.home}
      </Link>
    </Frame>
  );
}

export function Snapped({ retry }: { retry: () => void }) {
  const { l, s } = useStates();
  return (
    <Frame code="500" title={s.errorTitle} body={s.errorBody}>
      <button
        type="button"
        onClick={retry}
        className={`${btn} bg-exit hover:bg-exit-ink text-white`}
      >
        {s.retry}
      </button>
      <Link href={`/${l}`} className={`${btn} border-ink hover:bg-ink hover:text-paper border`}>
        {s.home}
      </Link>
    </Frame>
  );
}
