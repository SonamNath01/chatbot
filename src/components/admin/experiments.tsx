"use client";
import { useState } from "react";
import { createExperiment, endExperiment } from "@/app/admin/(panel)/experiments/actions";
import { Badge, Btn, EmptyState, Field, Input, Panel, Select, Textarea, cx } from "./ui";
import { useAction } from "./use-action";

type Test = {
  id: string;
  name: string;
  kind: "greeting" | "offer";
  status: "running" | "ended";
  winner: string | null;
  started: string;
  ended: string | null;
  leader: string | null;
  confident: boolean;
  variants: {
    key: string;
    label: string;
    detail: string;
    exposures: number;
    conversions: number;
    rate: number;
  }[];
};

export function ExperimentList({ tests, canWrite }: { tests: Test[]; canWrite: boolean }) {
  const { run, pending } = useAction();
  if (tests.length === 0)
    return (
      <EmptyState
        art="reel"
        title="No tests yet."
        body="Start one below: two greetings, or two offers, and let visitors decide."
      />
    );
  return (
    <div className="flex flex-col gap-6">
      {tests.map((t) => {
        const max = Math.max(...t.variants.map((v) => v.rate), 0.0001);
        return (
          <Panel
            key={t.id}
            title={t.name}
            meta={`${t.kind === "greeting" ? "Greeting" : "Offer"} · started ${t.started}${t.ended ? ` · ended ${t.ended}` : ""}`}
          >
            <ul className="flex flex-col gap-4">
              {t.variants.map((v) => {
                const lead = t.status === "running" && v.key === t.leader && v.exposures > 0;
                return (
                  <li
                    key={v.key}
                    className="grid gap-2 md:grid-cols-[minmax(0,1fr)_400px] md:items-center"
                  >
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2 text-[15px] font-medium">
                        {v.label}
                        {t.winner === v.key && <Badge tone="go">Kept</Badge>}
                        {lead && (
                          <Badge tone={t.confident ? "go" : "neutral"}>
                            {t.confident ? "Clear leader" : "Ahead"}
                          </Badge>
                        )}
                      </p>
                      <p className="text-ink-2 truncate text-[13.5px]">{v.detail}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="bg-paper-2 relative h-2 min-w-20 flex-1 overflow-hidden rounded-full">
                        <span
                          className={cx(
                            "absolute inset-y-0 left-0 rounded-full",
                            lead ? "bg-amber" : "bg-ink-3",
                          )}
                          style={{ width: `${(v.rate / max) * 100}%` }}
                        />
                      </span>
                      <span className="w-[120px] text-right font-mono text-[13px] tabular-nums">
                        {(v.rate * 100).toFixed(1)}% · {v.conversions}/{v.exposures}
                      </span>
                      {t.status === "running" && canWrite && (
                        <Btn
                          size="sm"
                          variant="ghost"
                          disabled={pending}
                          onClick={() =>
                            confirm(
                              t.kind === "greeting"
                                ? `Keep "${v.label}"? It becomes Maxi's greeting and the test ends.`
                                : `Keep "${v.label}"? The other offers in this test are switched off and the test ends.`,
                            ) &&
                            run(() => endExperiment(t.id, v.key), { success: `Kept ${v.label}.` })
                          }
                        >
                          Keep
                        </Btn>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
            <div className="border-rule mt-5 flex flex-wrap items-center gap-3 border-t pt-4">
              <p className="text-ink-3 mr-auto text-[12.5px]">
                {t.status === "ended"
                  ? "Ended."
                  : t.confident
                    ? "The leader is ahead by more than chance would explain (95% confidence)."
                    : "Too close to call yet. Let more visitors through before keeping a winner."}
              </p>
              {t.status === "running" && canWrite && (
                <Btn
                  size="sm"
                  variant="outline"
                  disabled={pending}
                  onClick={() =>
                    confirm("End the test without keeping a winner? Nothing else changes.") &&
                    run(() => endExperiment(t.id, null), { success: "Test ended." })
                  }
                >
                  End without a winner
                </Btn>
              )}
            </div>
          </Panel>
        );
      })}
    </div>
  );
}

type Greeting = { en: string; hi: string; gu: string };

export function NewExperiment({
  offers,
  greeting,
  running,
}: {
  offers: { id: string; label: string }[];
  greeting: Greeting;
  running: ("greeting" | "offer")[];
}) {
  const [kind, setKind] = useState<"greeting" | "offer">(
    running.includes("greeting") ? "offer" : "greeting",
  );
  const [name, setName] = useState("");
  const [greetings, setGreetings] = useState([
    { label: "Current", greeting },
    { label: "New", greeting: { en: "", hi: "", gu: "" } },
  ]);
  const [picks, setPicks] = useState([
    { label: "A", offerId: offers[0]?.id ?? "" },
    { label: "B", offerId: offers[1]?.id ?? "" },
  ]);
  const { run, pending } = useAction();
  const busy = running.includes(kind);

  return (
    <Panel title="New test" meta={busy ? `A ${kind} test is already running` : "Starts at once"}>
      <form
        className="flex flex-col gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          run(
            () =>
              createExperiment(
                kind === "greeting"
                  ? { kind, name, variants: greetings }
                  : { kind, name, variants: picks },
              ),
            { success: "Test started.", onOk: () => setName("") },
          );
        }}
      >
        <div className="grid gap-4 md:grid-cols-[200px_minmax(0,1fr)]">
          <Field label="Testing">
            <Select value={kind} onChange={(e) => setKind(e.target.value as "greeting" | "offer")}>
              <option value="greeting">Greetings</option>
              <option value="offer">Offers</option>
            </Select>
          </Field>
          <Field label="Name">
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Shorter greeting, December"
              maxLength={80}
              required
            />
          </Field>
        </div>
        {kind === "greeting" ? (
          <ol className="flex flex-col gap-5">
            {greetings.map((g, i) => (
              <li key={i} className="border-rule flex flex-col gap-3 border-t pt-4">
                <div className="flex items-end gap-3">
                  <Field label={`Variant ${String.fromCharCode(65 + i)}`} className="flex-1">
                    <Input
                      value={g.label}
                      maxLength={40}
                      onChange={(e) =>
                        setGreetings(
                          greetings.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)),
                        )
                      }
                    />
                  </Field>
                  {greetings.length > 2 && (
                    <Btn
                      size="sm"
                      variant="ghost"
                      onClick={() => setGreetings(greetings.filter((_, j) => j !== i))}
                    >
                      Remove
                    </Btn>
                  )}
                </div>
                <div className="grid gap-3 md:grid-cols-3">
                  {(["en", "hi", "gu"] as const).map((l) => (
                    <Field key={l} label={{ en: "English", hi: "हिन्दी", gu: "ગુજરાતી" }[l]}>
                      <Textarea
                        lang={l}
                        value={g.greeting[l]}
                        maxLength={280}
                        required
                        className="min-h-24"
                        onChange={(e) =>
                          setGreetings(
                            greetings.map((x, j) =>
                              j === i
                                ? { ...x, greeting: { ...x.greeting, [l]: e.target.value } }
                                : x,
                            ),
                          )
                        }
                      />
                    </Field>
                  ))}
                </div>
              </li>
            ))}
            {greetings.length < 4 && (
              <li>
                <Btn
                  size="sm"
                  onClick={() =>
                    setGreetings([
                      ...greetings,
                      { label: "", greeting: { en: "", hi: "", gu: "" } },
                    ])
                  }
                >
                  Add a greeting
                </Btn>
              </li>
            )}
          </ol>
        ) : offers.length < 2 ? (
          <p className="text-ink-2 text-[14px]">
            You need at least two active offers to test against each other.
          </p>
        ) : (
          <ol className="flex flex-col gap-3">
            {picks.map((p, i) => (
              <li
                key={i}
                className="grid gap-3 md:grid-cols-[200px_minmax(0,1fr)_auto] md:items-end"
              >
                <Field label={`Variant ${String.fromCharCode(65 + i)}`}>
                  <Input
                    value={p.label}
                    maxLength={40}
                    onChange={(e) =>
                      setPicks(picks.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))
                    }
                  />
                </Field>
                <Field label="Offer">
                  <Select
                    value={p.offerId}
                    onChange={(e) =>
                      setPicks(
                        picks.map((x, j) => (j === i ? { ...x, offerId: e.target.value } : x)),
                      )
                    }
                  >
                    {offers.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </Select>
                </Field>
                {picks.length > 2 && (
                  <Btn
                    size="sm"
                    variant="ghost"
                    onClick={() => setPicks(picks.filter((_, j) => j !== i))}
                  >
                    Remove
                  </Btn>
                )}
              </li>
            ))}
            {picks.length < 4 && (
              <li>
                <Btn
                  size="sm"
                  onClick={() =>
                    setPicks([
                      ...picks,
                      { label: String.fromCharCode(65 + picks.length), offerId: offers[0].id },
                    ])
                  }
                >
                  Add an offer
                </Btn>
              </li>
            )}
          </ol>
        )}
        <div className="flex justify-end">
          <Btn type="submit" variant="primary" disabled={pending || busy}>
            {pending ? "Starting…" : "Start test"}
          </Btn>
        </div>
      </form>
    </Panel>
  );
}
