"use client";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { Button, type ButtonState } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { Field } from "@/components/ui/field";
import { useStillCut } from "@/components/ui/use-reduced-motion";
import type { TicketReason } from "@/lib/care/trackers";
import type { Locale } from "@/lib/i18n";
import type { CareMessages } from "@/messages/care";
import { Alert, Card, dateIN, fill, postJson } from "./ui";

interface Result {
  valid: boolean;
  reason: TicketReason | null;
  code?: string;
  film?: string;
  cinema?: string;
  startsAt?: string;
  seats?: number;
}

export function TicketCheck({ t, locale }: { t: CareMessages; locale: Locale }) {
  const k = t.ticket;
  const still = useStillCut();
  const [value, setValue] = useState("");
  const [state, setState] = useState<ButtonState>("idle");
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);

  const check = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (value.trim().length < 4) return setError(k.reasons.unknown);
    setState("loading");
    const r = await postJson<Result>("/api/track/ticket", { value: value.trim() });
    setState("idle");
    if (!r.ok)
      return setError(r.status === 429 ? t.complain.errors.rateLimited : t.complain.errors.generic);
    setResult(r.data);
  };

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <form
          noValidate
          onSubmit={check}
          className="grid items-start gap-4 sm:grid-cols-[1fr_auto]"
        >
          <Field
            label={k.input}
            value={value}
            autoCapitalize="characters"
            autoComplete="off"
            maxLength={200}
            placeholder="IVAB23CD"
            onChange={(e) => {
              setValue(e.target.value);
              setResult(null);
            }}
          />
          <Button type="submit" state={state} className="sm:mt-[30px]">
            {k.check}
          </Button>
        </form>
      </Card>
      {error && <Alert>{error}</Alert>}
      <AnimatePresence mode="wait">
        {result && (
          <motion.div
            key={`${result.code}-${result.valid}`}
            initial={still ? false : { opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
          >
            <div
              data-testid="ticket-result"
              role="status"
              className={cn(
                "rounded-[22px] p-[clamp(20px,2.6vw,36px)]",
                result.valid
                  ? "bg-sage/10 shadow-[inset_0_0_0_1px_rgb(166_211_160/0.35)]"
                  : "bg-coral/10 shadow-[inset_0_0_0_1px_rgb(255_143_110/0.35)]",
              )}
            >
              <p className="flex items-center gap-3">
                <span
                  aria-hidden
                  className={cn(
                    "grid size-10 place-items-center rounded-full",
                    result.valid ? "bg-sage text-[#0d1a0c]" : "bg-coral text-[#2a0d04]",
                  )}
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="size-5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                  >
                    {result.valid ? (
                      <path d="M5 12.5l4.2 4.2L19 7" />
                    ) : (
                      <path d="M7 7l10 10M17 7 7 17" />
                    )}
                  </svg>
                </span>
                <span
                  className={cn(
                    "text-[clamp(24px,3vw,34px)] font-[800] tracking-[-0.02em] [font-stretch:115%]",
                    result.valid ? "text-sage" : "text-coral",
                  )}
                >
                  {result.valid ? k.valid : k.invalid}
                </span>
              </p>
              {result.reason && (
                <p className="text-fg-2 mt-3 text-[15.5px]">{k.reasons[result.reason]}</p>
              )}
              {result.film && (
                <dl className="mt-5 grid gap-x-8 gap-y-3 sm:grid-cols-3">
                  <div>
                    <dt className="text-fg-3 text-[13.5px]">{t.track.bookingCode}</dt>
                    <dd className="text-[16px] font-[620] tabular-nums">{result.code}</dd>
                  </div>
                  <div>
                    <dt className="sr-only">Film</dt>
                    <dd className="text-[16px] font-[620]">{result.film}</dd>
                    <dd className="text-fg-2 text-[14.5px]">
                      {result.seats === 1 ? k.seat : fill(k.seats, { count: result.seats ?? 0 })}
                    </dd>
                  </div>
                  <div>
                    <dt className="sr-only">Show</dt>
                    <dd className="text-[16px] font-[620]">
                      {dateIN(result.startsAt!, locale, true)}
                    </dd>
                    <dd className="text-fg-2 text-[14.5px]">{result.cinema}</dd>
                  </div>
                </dl>
              )}
            </div>
            {result.valid && <p className="text-fg-3 mt-4 text-[14px]">{k.caution}</p>}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
