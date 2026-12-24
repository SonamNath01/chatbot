"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { hallFromLayout, Stage, useWorldStatus } from "@/components/world";
import { isLocale } from "@/lib/i18n";
import type { ScreenLayout } from "@/lib/types";
import { STATES } from "@/messages/site/states";
import { HallShape } from "./hall-plan";
import { Icon } from "./icons";

function useStates() {
  const { locale } = useParams<{ locale?: string }>();
  const l = locale && isLocale(locale) ? locale : "en";
  return { l, s: STATES[l] };
}

const HALL: ScreenLayout = {
  version: 1,
  aisles: [],
  columns: 20,
  rows: Array.from({ length: 10 }, (_, r) => ({
    label: "ABCDEFGHIJ"[r],
    category: "classic",
    seats: Array.from({ length: 18 }, (_, i) => ({ n: i + 1, col: i + (i > 8 ? 2 : 0) })),
  })),
};
const EMPTY = hallFromLayout("empty", HALL);

function Words({
  title,
  body,
  children,
}: {
  title: string;
  body: string;
  children: React.ReactNode;
}) {
  return (
    <>
      <h1 className="font-display text-display-xl max-w-[13ch] text-balance [&:lang(gu)]:leading-[1.16] [&:lang(hi)]:leading-[1.16]">
        {title}
      </h1>
      <p className="mt-5 max-w-[46ch] text-[clamp(16.5px,1.2vw,20px)] leading-relaxed">{body}</p>
      <div className="mt-8 flex flex-wrap gap-3">{children}</div>
    </>
  );
}

const btn =
  "inline-flex h-[52px] items-center gap-2.5 rounded-full px-[26px] text-[16px] font-[620] transition-[background-color,transform] duration-300 active:scale-[0.96]";

export function Lost() {
  const { l, s } = useStates();
  const { ready } = useWorldStatus();
  return (
    <main>
      <Stage
        view="audience"
        film="/admin/app-icon/512"
        hall={EMPTY}
        lit={false}
        house={0.9}
        className="gutter relative isolate flex min-h-[max(640px,100svh)] flex-col justify-end pt-28 pb-[clamp(96px,11vh,140px)]"
      >
        <div
          aria-hidden
          data-gone={ready || undefined}
          className="hero-fallback absolute inset-0 -z-10 grid place-items-center overflow-hidden pb-[24vh] [--seat:clamp(12px,2.6vw,46px)]"
        >
          <HallShape layout={HALL} className="text-fg/25" />
        </div>
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-[72%] bg-[linear-gradient(0deg,rgb(10_10_9/0.94)_20%,rgb(10_10_9/0.6)_58%,rgb(10_10_9/0))]"
        />
        <Words title={s.notFoundTitle} body={s.notFoundBody}>
          <Link href={`/${l}/movies`} className={`${btn} bg-fg text-[#0d0c0b] hover:bg-white`}>
            <Icon name="ticket" />
            {s.films}
          </Link>
          <Link href={`/${l}`} className={`${btn} glass hover:bg-fg/22`}>
            {s.home}
          </Link>
        </Words>
      </Stage>
    </main>
  );
}

export function Snapped({ retry }: { retry: () => void }) {
  const { l, s } = useStates();
  return (
    <main className="gutter flex min-h-[86svh] flex-col justify-end pt-28 pb-[clamp(96px,11vh,140px)]">
      <Words title={s.errorTitle} body={s.errorBody}>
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
      </Words>
    </main>
  );
}
