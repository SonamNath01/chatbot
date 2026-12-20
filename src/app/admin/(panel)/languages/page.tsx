import { asc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { db, schema } from "@/db";
import { Badge, Denied, PageHeader, Panel, Skeleton, Table } from "@/components/admin/ui";
import { pageStaffWith } from "@/lib/admin/guard";
import { romanisedQuestions, testQuestions } from "@/lib/i18n/checklist";
import { LANGUAGES, LIVE_BY_DEFAULT, type LangCode } from "@/lib/i18n/languages";
import { getLanguageStates } from "@/lib/i18n/status";
import { getSetting } from "@/lib/settings";
import { can } from "@/lib/staff";
import { languagePack } from "@/messages/bot";
import { returnToDraft, reviewGlossary, runLanguageTests } from "./actions";
import { ActBtn, IslForm, SignOffForm } from "./ui";

export const metadata: Metadata = { title: "Languages" };

export default function LanguagesPage(props: PageProps<"/admin/languages">) {
  return (
    <>
      <PageHeader
        eyebrow="Assistant"
        title="Languages"
        description="Each new chat language needs a reviewed glossary, a pass on 100 test questions and a native reviewer's sign-off before it appears in the chat menu. Until then Maxi answers it in English."
      />
      <Suspense fallback={<Skeleton className="mt-8 h-[640px]" />}>
        <Content searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

const pct = (n: number, d: number) => (d ? `${Math.round((n / d) * 100)}%` : "–");

async function Content({
  searchParams,
}: {
  searchParams: PageProps<"/admin/languages">["searchParams"];
}) {
  const { staff, allowed } = await pageStaffWith("analytics.read");
  if (!allowed) return <Denied what="languages" />;
  const sp = await searchParams;
  const pick = LANGUAGES.find((l) => l.code === sp.lang)?.code as LangCode | undefined;
  const [states, faqs, isl] = await Promise.all([
    getLanguageStates(),
    db
      .select()
      .from(schema.faqs)
      .where(eq(schema.faqs.active, true))
      .orderBy(asc(schema.faqs.sort))
      .limit(8),
    getSetting<Record<string, string>>("faq_isl", {}),
  ]);
  const canWrite = can(staff.role, "bot.write");
  return (
    <div className="mt-8 flex flex-col gap-10">
      <Panel
        title="All chat languages"
        meta={`${Object.values(states).filter((s) => s.status === "live").length} live of ${LANGUAGES.length}`}
      >
        <Table>
          <thead>
            <tr>
              <th>Language</th>
              <th>Status</th>
              <th>Script</th>
              <th>Voice</th>
              <th>Glossary</th>
              <th>Test run</th>
              <th>Reviewer</th>
            </tr>
          </thead>
          <tbody>
            {LANGUAGES.map((l) => {
              const s = states[l.code];
              return (
                <tr key={l.code}>
                  <td>
                    <Link
                      href={`/admin/languages?lang=${l.code}#detail`}
                      className="underline-offset-4 hover:underline"
                    >
                      <span lang={l.code} dir={"rtl" in l && l.rtl ? "rtl" : undefined}>
                        {l.native}
                      </span>{" "}
                      <span className="text-ink-3">{l.name}</span>
                    </Link>
                  </td>
                  <td>
                    <Badge tone={s.status === "live" ? "go" : "caution"}>
                      {s.status === "live" ? "Live" : "Draft"}
                    </Badge>
                  </td>
                  <td className="capitalize">
                    {l.script}
                    {"rtl" in l && l.rtl ? " · RTL" : ""}
                  </td>
                  <td className="font-mono text-[13px]">{l.bcp47}</td>
                  <td>
                    {LIVE_BY_DEFAULT.includes(l.code) || s.glossaryReviewed ? "Reviewed" : "–"}
                  </td>
                  <td>
                    {s.testRun ? `${pct(s.testRun.detected, s.testRun.total)} recognised` : "–"}
                  </td>
                  <td>
                    {s.signOff?.reviewer ?? (LIVE_BY_DEFAULT.includes(l.code) ? "Launch set" : "–")}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      </Panel>

      {pick ? <Detail code={pick} state={states[pick]} canWrite={canWrite} /> : null}

      <Panel id="isl" title="Indian Sign Language answers" meta="Top FAQs">
        <p className="text-ink-2 mb-6 max-w-2xl text-[14px]">
          Each top FAQ has a slot for a short ISL video. The chat shows a play button next to the
          answer once a video is saved. The videos themselves still need to be filmed with a
          certified signer.
        </p>
        <div className="flex flex-col gap-8">
          {faqs.map((f) => (
            <IslForm key={f.id} faqId={f.id} url={isl[f.id] ?? ""} question={f.question.en} />
          ))}
        </div>
      </Panel>
    </div>
  );
}

async function Detail({
  code,
  state,
  canWrite,
}: {
  code: LangCode;
  state: Awaited<ReturnType<typeof getLanguageStates>>[LangCode];
  canWrite: boolean;
}) {
  const info = LANGUAGES.find((l) => l.code === code)!;
  const pack = languagePack(code);
  const qs = [...testQuestions(code), ...romanisedQuestions(code)];
  const core = LIVE_BY_DEFAULT.includes(code);
  const dir = "rtl" in info && info.rtl ? "rtl" : undefined;
  return (
    <section id="detail" className="flex flex-col gap-6" aria-label={`${info.name} checklist`}>
      <h2 className="font-display text-[2rem] leading-none">
        <span lang={code} dir={dir}>
          {info.native}
        </span>{" "}
        <span className="text-ink-3">{info.name}</span>
      </h2>
      <ol className="grid gap-4 md:grid-cols-3">
        <li className="border-rule border p-4">
          <p className="micro text-ink-3">1. Glossary</p>
          <p className="mt-2 text-[14px]">
            {state.glossaryReviewed || core
              ? `Reviewed${state.glossaryReviewed ? ` by ${state.glossaryReviewed.by}` : ""}`
              : "Not reviewed yet"}
          </p>
          {canWrite && !core ? (
            <div className="mt-3">
              <ActBtn
                act={reviewGlossary.bind(null, code)}
                label="Mark glossary reviewed"
                success="Glossary marked reviewed."
              />
            </div>
          ) : null}
        </li>
        <li className="border-rule border p-4">
          <p className="micro text-ink-3">2. Test questions</p>
          <p className="mt-2 text-[14px]">
            {state.testRun
              ? `${state.testRun.detected}/${state.testRun.total} recognised, ${state.testRun.passed} routed right`
              : "Not run yet"}
          </p>
          {canWrite ? (
            <div className="mt-3">
              <ActBtn
                act={runLanguageTests.bind(null, code)}
                label="Run the questions"
                busy="Running…"
                success="Test run saved."
              />
            </div>
          ) : null}
        </li>
        <li className="border-rule border p-4">
          <p className="micro text-ink-3">3. Native sign-off</p>
          {state.status === "live" ? (
            <>
              <p className="mt-2 text-[14px]">
                {state.signOff ? `Live, signed off by ${state.signOff.reviewer}` : "Live"}
              </p>
              {canWrite && !core ? (
                <div className="mt-3">
                  <ActBtn
                    act={returnToDraft.bind(null, code)}
                    label="Return to draft"
                    variant="danger"
                    success="Back to draft."
                  />
                </div>
              ) : null}
            </>
          ) : canWrite ? (
            <div className="mt-3">
              <SignOffForm code={code} disabled={!state.glossaryReviewed || !state.testRun} />
            </div>
          ) : (
            <p className="mt-2 text-[14px]">Waiting for sign-off</p>
          )}
        </li>
      </ol>

      {pack ? (
        <Panel title="Glossary" meta={`${Object.keys(pack.glossary).length} cinema terms`}>
          <dl className="grid gap-x-6 gap-y-2 text-[14px] sm:grid-cols-2 lg:grid-cols-3">
            {Object.entries(pack.glossary).map(([k, v]) => (
              <div key={k} className="border-rule flex justify-between gap-3 border-b py-1.5">
                <dt className="text-ink-3">{k}</dt>
                <dd lang={code} dir={dir}>
                  {v}
                </dd>
              </div>
            ))}
          </dl>
        </Panel>
      ) : null}

      <Panel
        title="Test questions"
        meta={`${qs.length} questions · ${pct(qs.filter((q) => q.langOk).length, qs.length)} recognised · ${pct(qs.filter((q) => q.intentOk).length, qs.length)} routed`}
      >
        <Table>
          <thead>
            <tr>
              <th>Question</th>
              <th>Style</th>
              <th>Detected</th>
              <th>Expected intent</th>
              <th>Routed to</th>
            </tr>
          </thead>
          <tbody>
            {qs.map((q, i) => (
              <tr key={i}>
                <td
                  lang={code}
                  dir={q.style === "native" ? dir : undefined}
                  className="max-w-[420px]"
                >
                  {q.text}
                </td>
                <td>{q.style === "native" ? "Script" : "English letters"}</td>
                <td>
                  <Badge tone={q.langOk ? "go" : "exit"}>{q.detected}</Badge>
                </td>
                <td>{q.intent}</td>
                <td>
                  <Badge tone={q.intentOk ? "go" : "caution"}>{q.routed}</Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Panel>
    </section>
  );
}
