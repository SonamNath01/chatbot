"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { isLocale } from "@/lib/i18n";
import { STATES } from "@/messages/site/states";
import { Icon } from "./icons";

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
    <main className="gutter relative isolate flex min-h-[86svh] flex-col justify-end overflow-hidden pt-28 pb-[clamp(72px,9vh,120px)]">
      <span
        aria-hidden
        className="text-fg/[0.04] absolute top-1/2 right-[-0.06em] -z-10 -translate-y-1/2 text-[clamp(180px,34vw,560px)] leading-none font-[800] tracking-[-0.06em] [font-stretch:125%] select-none"
      >
        {code}
      </span>
      <h1 className="font-display text-display-l animate-rise max-w-[14ch]">{title}</h1>
      <p className="text-fg-2 animate-rise mt-4 max-w-[46ch] text-[clamp(15.5px,1.1vw,18px)] [animation-delay:80ms]">
        {body}
      </p>
      <div className="animate-rise mt-8 flex flex-wrap gap-3 [animation-delay:160ms]">
        {children}
      </div>
    </main>
  );
}

const btn =
  "inline-flex h-[52px] items-center gap-2.5 rounded-full px-[26px] text-[16px] font-[620] transition-[background-color,transform] duration-300 active:scale-[0.96]";

export function Lost() {
  const { l, s } = useStates();
  return (
    <Frame code="404" title={s.notFoundTitle} body={s.notFoundBody}>
      <Link href={`/${l}/movies`} className={`${btn} bg-fg text-[#0d0c0b] hover:bg-white`}>
        <Icon name="ticket" />
        {s.films}
      </Link>
      <Link href={`/${l}`} className={`${btn} glass hover:bg-fg/22`}>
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
        className={`${btn} bg-fg text-[#0d0c0b] hover:bg-white`}
      >
        {s.retry}
      </button>
      <Link href={`/${l}`} className={`${btn} glass hover:bg-fg/22`}>
        {s.home}
      </Link>
    </Frame>
  );
}
