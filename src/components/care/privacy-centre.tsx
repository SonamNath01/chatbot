"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Button, type ButtonState } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { Skeleton } from "@/components/ui/skeleton";
import { authClient } from "@/lib/auth-client";
import { RIGHTS, type Right } from "@/lib/care/rules";
import type { Locale } from "@/lib/i18n";
import type { CareMessages } from "@/messages/care";
import { ConsentChoices, fromServer, type OptionalChoices } from "./consent-choices";
import { CONSENT_KEY } from "./consent-popup";
import { PhoneSignIn } from "./phone-sign-in";
import { Alert, Card, dateIN, fill, postJson, TextArea } from "./ui";

interface Mine {
  consentHistory: { purpose: string; granted: boolean; source: string; at: string }[];
  requests: {
    ref: string;
    kind: Right;
    status: "open" | "in_progress" | "done" | "rejected";
    dueAt: string;
    createdAt: string;
  }[];
}

export function PrivacyCentre({ t, locale }: { t: CareMessages; locale: Locale }) {
  const p = t.privacy;
  const [loaded, setLoaded] = useState(false);
  const [phone, setPhone] = useState<string | null>(null);
  const [choices, setChoices] = useState<OptionalChoices>(fromServer(undefined));
  const [saveState, setSaveState] = useState<ButtonState>("idle");
  const [saved, setSaved] = useState(false);
  const [mine, setMine] = useState<Mine | null>(null);
  const [kind, setKind] = useState<Right>("access");
  const [details, setDetails] = useState("");
  const [reqState, setReqState] = useState<ButtonState>("idle");
  const [notice, setNotice] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  const load = useCallback(async () => {
    const r = await fetch("/api/consent", { cache: "no-store" })
      .then((x) => (x.ok ? x.json() : null))
      .catch(() => null);
    setChoices(fromServer(r?.choices));
    setPhone(r?.phone ?? null);
    if (r?.phone) {
      const m = await fetch("/api/privacy/my-data", { cache: "no-store" })
        .then((x) => (x.ok ? x.json() : null))
        .catch(() => null);
      setMine(m);
    } else setMine(null);
    setLoaded(true);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount; state is set after the response
    void load();
  }, [load]);

  const save = async () => {
    setSaveState("loading");
    setSaved(false);
    const r = await postJson<{ choices: Record<string, boolean | null> }>("/api/consent", {
      choices,
      source: "centre",
    });
    if (!r.ok) {
      setSaveState("idle");
      return setNotice({ tone: "error", text: t.complain.errors.generic });
    }
    localStorage.setItem(CONSENT_KEY, new Date().toISOString());
    setSaveState("success");
    setSaved(true);
    setTimeout(() => setSaveState("idle"), 1400);
    if (phone) void load();
  };

  const request = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    if (kind === "nominate" && details.trim().length < 5)
      return setNotice({ tone: "error", text: p.nominee });
    setReqState("loading");
    const r = await postJson<{ request: { ref: string } }>("/api/privacy/requests", {
      kind,
      details,
      locale,
    });
    setReqState("idle");
    if (!r.ok)
      return setNotice({
        tone: "error",
        text: r.status === 429 ? t.complain.errors.rateLimited : t.complain.errors.generic,
      });
    setNotice({ tone: "ok", text: fill(p.requestSent, { ref: r.data.request.ref }) });
    setDetails("");
    void load();
  };

  if (!loaded)
    return (
      <div className="flex flex-col gap-6" aria-busy="true">
        <Skeleton className="h-96 w-full rounded-[22px]" />
        <Skeleton className="h-56 w-full rounded-[22px]" />
      </div>
    );

  return (
    <div className="flex flex-col gap-8">
      <Card>
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 className="text-[21px] font-[700] [font-stretch:112%]">{p.thisBrowser}</h2>
          {phone && <span className="text-fg-3 text-[14px]">{fill(p.signedInAs, { phone })}</span>}
        </div>
        <div className="mt-3">
          <ConsentChoices
            purposes={t.purposes}
            needed={p.necessary}
            value={choices}
            onChange={(v) => (setChoices(v), setSaved(false))}
          />
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-4">
          <Button onClick={save} state={saveState}>
            {p.save}
          </Button>
          {saved && (
            <p role="status" className="text-sage text-[14.5px] font-[600]">
              {p.saved}
            </p>
          )}
        </div>
      </Card>

      {!phone ? (
        <Card>
          <p className="text-fg-2 mb-5 max-w-[52ch] text-[15.5px]">{p.signInPrompt}</p>
          <PhoneSignIn t={t.signIn} onSignedIn={load} />
        </Card>
      ) : (
        <>
          <Card>
            <h2 className="text-[21px] font-[700] [font-stretch:112%]">{p.newRequest}</h2>
            <form noValidate onSubmit={request} className="mt-5 flex flex-col gap-5">
              <fieldset>
                <legend className="sr-only">{p.newRequest}</legend>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {RIGHTS.map((r) => (
                    <label
                      key={r}
                      className={cn(
                        "has-focus-visible:outline-fg flex cursor-pointer flex-col gap-1 rounded-[16px] p-4 transition-[background-color,box-shadow] duration-200 has-focus-visible:outline-2 has-focus-visible:outline-offset-2",
                        kind === r
                          ? "bg-fg/10 shadow-[inset_0_0_0_1.5px_var(--color-fg)]"
                          : "rim hover:bg-fg/5",
                      )}
                    >
                      <input
                        type="radio"
                        name="right"
                        value={r}
                        checked={kind === r}
                        onChange={() => setKind(r)}
                        className="sr-only"
                      />
                      <span className="text-[15.5px] font-[640]">{t.rights[r].title}</span>
                      <span className="text-fg-3 text-[14px]">{t.rights[r].body}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <TextArea
                label={kind === "nominate" ? p.nominee : p.requestDetails}
                value={details}
                maxLength={2000}
                onChange={(e) => setDetails(e.target.value)}
                className="[&_textarea]:min-h-24"
              />
              {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}
              <Button type="submit" state={reqState} className="self-start">
                {p.send}
              </Button>
            </form>
          </Card>

          <div className="grid gap-8 lg:grid-cols-2">
            <Card>
              <h2 className="text-[19px] font-[680] [font-stretch:112%]">{p.requests}</h2>
              {mine?.requests.length ? (
                <ul className="mt-3">
                  {mine.requests.map((r) => (
                    <li
                      key={r.ref}
                      className="py-3 shadow-[0_1px_0_var(--color-line)] last:shadow-none"
                    >
                      <span className="flex justify-between gap-3">
                        <b className="text-[15px] font-[620]">{t.rights[r.kind].title}</b>
                        <span
                          className={cn(
                            "text-[13.5px] font-[620]",
                            r.status === "done" ? "text-sage" : "text-amber",
                          )}
                        >
                          {p.requestStatus[r.status]}
                        </span>
                      </span>
                      <span className="text-fg-3 block text-[13.5px] tabular-nums">
                        {r.ref} · {fill(p.due, { date: dateIN(r.dueAt, locale) })}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-fg-3 mt-3 text-[14.5px]">{p.requestsEmpty}</p>
              )}
            </Card>
            <Card>
              <h2 className="text-[19px] font-[680] [font-stretch:112%]">{p.history}</h2>
              {mine?.consentHistory.length ? (
                <ul className="mt-3 max-h-80 overflow-y-auto">
                  {mine.consentHistory.map((h, i) => (
                    <li
                      key={i}
                      className="flex justify-between gap-3 py-2.5 text-[14.5px] shadow-[0_1px_0_var(--color-line)] last:shadow-none"
                    >
                      <span>
                        {t.purposes[h.purpose as keyof typeof t.purposes]?.title ?? h.purpose}
                        <span
                          className={cn("ml-2 font-[620]", h.granted ? "text-sage" : "text-coral")}
                        >
                          {h.granted ? p.given : p.withdrawn}
                        </span>
                      </span>
                      <span className="text-fg-3 shrink-0 text-[13.5px]">
                        {dateIN(h.at, locale, true)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-fg-3 mt-3 text-[14.5px]">{p.historyEmpty}</p>
              )}
            </Card>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href={`/${locale}/my-data`}
              className="bg-fg inline-flex h-12 items-center rounded-full px-6 text-[15.5px] font-[620] text-[#0d0c0b] transition-[background-color,transform] hover:bg-white active:scale-[0.96]"
            >
              {p.myData}
            </Link>
            <Button variant="outline" onClick={() => authClient.signOut().then(load)}>
              {t.signIn.signOut}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
