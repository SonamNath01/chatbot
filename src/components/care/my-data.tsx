"use client";
import { useCallback, useEffect, useState } from "react";
import { ButtonLink } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { Skeleton } from "@/components/ui/skeleton";
import type { MyData } from "@/lib/care/privacy";
import type { Locale } from "@/lib/i18n";
import type { CareMessages } from "@/messages/care";
import { PhoneSignIn } from "./phone-sign-in";
import { Card, dateIN, fill } from "./ui";

type Data = Omit<MyData, "account"> & {
  account: Omit<MyData["account"], "createdAt"> & { createdAt: string | null };
};

const inr = (p: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: p % 100 ? 2 : 0,
  }).format(p / 100);

function Section({
  title,
  count,
  children,
}: {
  title: string;
  count?: number;
  children: React.ReactNode;
}) {
  return (
    <Card className="flex flex-col">
      <h2 className="flex items-baseline justify-between gap-3 text-[18px] font-[680] [font-stretch:112%]">
        {title}
        {count !== undefined && (
          <span className="text-fg-3 text-[14px] font-[560] tabular-nums">{count}</span>
        )}
      </h2>
      <div className="mt-3">{children}</div>
    </Card>
  );
}

const row =
  "flex justify-between gap-4 py-2.5 text-[14.5px] shadow-[0_1px_0_var(--color-line)] last:shadow-none";

export function MyDataView({ t, locale }: { t: CareMessages; locale: Locale }) {
  const m = t.myData;
  const [state, setState] = useState<"loading" | "guest" | "ready" | "error">("loading");
  const [data, setData] = useState<Data | null>(null);

  const load = useCallback(async () => {
    const r = await fetch("/api/privacy/my-data", { cache: "no-store" }).catch(() => null);
    if (!r) return setState("error");
    if (!r.ok) return setState("error");
    const j = await r.json();
    if (j.signedIn === false) return setState("guest");
    setData(j);
    setState("ready");
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount; state is set after the response
    void load();
  }, [load]);

  if (state === "loading")
    return (
      <div className="grid gap-6 md:grid-cols-2" aria-busy="true">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-48 w-full rounded-[22px]" />
        ))}
      </div>
    );
  if (state === "guest")
    return (
      <Card>
        <p className="text-fg-2 mb-5 max-w-[52ch] text-[15.5px]">{t.privacy.signInPrompt}</p>
        <PhoneSignIn t={t.signIn} onSignedIn={load} />
      </Card>
    );
  if (state === "error" || !data)
    return (
      <Card>
        <p className="text-fg-2 text-[15.5px]">{t.signIn.error}</p>
      </Card>
    );

  const none = <p className="text-fg-3 text-[14.5px]">{m.none}</p>;
  const a = data.account;
  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-6 md:grid-cols-2">
        <Section title={m.account}>
          <dl>
            {[
              [t.complain.phone, a.phone],
              [t.complain.email, a.email],
              [t.complain.name, a.name],
              [m.language, a.language],
              [m.created, a.createdAt ? dateIN(a.createdAt, locale) : null],
            ]
              .filter(([, v]) => v)
              .map(([k, v]) => (
                <div key={k} className={row}>
                  <dt className="text-fg-3">{k}</dt>
                  <dd className="tabular-nums">{v}</dd>
                </div>
              ))}
          </dl>
        </Section>
        <Section title={m.consents}>
          <ul>
            {Object.entries(data.consent).map(([p, v]) => (
              <li key={p} className={row}>
                <span>{t.purposes[p as keyof typeof t.purposes].title}</span>
                <span
                  className={cn("font-[620]", p === "booking" || v ? "text-sage" : "text-fg-3")}
                >
                  {p === "booking"
                    ? t.privacy.necessary
                    : v
                      ? t.privacy.given
                      : v === false
                        ? t.privacy.withdrawn
                        : "—"}
                </span>
              </li>
            ))}
          </ul>
        </Section>
        <Section title={m.bookings} count={data.bookings.length}>
          {data.bookings.length ? (
            <ul className="max-h-80 overflow-y-auto">
              {data.bookings.map((b) => (
                <li key={b.code} className={row}>
                  <span className="min-w-0">
                    <b className="block truncate font-[620]">{b.film}</b>
                    <span className="text-fg-3 text-[13.5px]">
                      {b.code} · {b.cinema} · {dateIN(String(b.startsAt), locale)}
                    </span>
                  </span>
                  <span className="shrink-0 tabular-nums">{inr(b.totalPaise)}</span>
                </li>
              ))}
            </ul>
          ) : (
            none
          )}
        </Section>
        <Section title={m.conversations} count={data.conversations.length}>
          {data.conversations.length ? (
            <ul className="max-h-80 overflow-y-auto">
              {data.conversations.map((c) => (
                <li key={c.id} className={row}>
                  <span>
                    {c.channel === "whatsapp" ? "WhatsApp" : "Web"} ·{" "}
                    {dateIN(String(c.createdAt), locale)}
                  </span>
                  <span className="text-fg-3">{fill(m.messages, { count: c.messages })}</span>
                </li>
              ))}
            </ul>
          ) : (
            none
          )}
        </Section>
        <Section title={m.complaints} count={data.complaints.length}>
          {data.complaints.length ? (
            <ul>
              {data.complaints.map((c) => (
                <li key={c.ref} className={row}>
                  <span className="tabular-nums">
                    {c.ref} · {t.categories[c.category as keyof typeof t.categories]}
                  </span>
                  <span className="text-fg-3">{t.statuses[c.status]}</span>
                </li>
              ))}
            </ul>
          ) : (
            none
          )}
        </Section>
        <Section title={m.requests} count={data.requests.length}>
          {data.requests.length ? (
            <ul>
              {data.requests.map((r) => (
                <li key={r.ref} className={row}>
                  <span className="tabular-nums">
                    {r.ref} · {t.rights[r.kind].title}
                  </span>
                  <span className="text-fg-3">{t.privacy.requestStatus[r.status]}</span>
                </li>
              ))}
            </ul>
          ) : (
            none
          )}
        </Section>
      </div>
      <ButtonLink
        href="/api/privacy/my-data?download=1"
        variant="outline"
        className="self-start"
        download
      >
        {m.download}
      </ButtonLink>
    </div>
  );
}
