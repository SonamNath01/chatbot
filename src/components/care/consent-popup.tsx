"use client";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useStillCut } from "@/components/ui/use-reduced-motion";
import { OPTIONAL_PURPOSES } from "@/lib/care/rules";
import type { Locale } from "@/lib/i18n";
import type { CareMessages } from "@/messages/care";
import { ConsentChoices, noneChosen, type OptionalChoices } from "./consent-choices";
import { ParentConsent } from "./parent-consent";
import { Alert, postJson } from "./ui";

export const CONSENT_KEY = "mc:consent:v1";

/**
 * First-visit consent: age first, a parent's OTP for under-18s, then one switch per purpose with
 * nothing optional switched on. Non-blocking, so the site stays usable. Automated browsers skip it
 * unless the `mc_consent_e2e` cookie asks for it, so other test suites aren't covered by it.
 */
export function ConsentPopup({
  t,
  purposes,
  locale,
}: {
  t: CareMessages["consent"];
  purposes: CareMessages["purposes"];
  locale: Locale;
}) {
  const still = useStillCut();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<"age" | "parent" | "choices">("age");
  const [age, setAge] = useState<"adult" | "minor">("adult");
  const [parentId, setParentId] = useState<string | undefined>();
  const [choices, setChoices] = useState<OptionalChoices>(noneChosen);
  const [busy, setBusy] = useState<"needed" | "save" | "all" | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    const decided = localStorage.getItem(CONSENT_KEY);
    const robot = navigator.webdriver && !document.cookie.includes("mc_consent_e2e=1");
    if (decided || robot) return;
    const id = setTimeout(() => setOpen(true), 900);
    return () => clearTimeout(id);
  }, []);

  const save = async (kind: "needed" | "save" | "all") => {
    const c =
      kind === "all"
        ? (Object.fromEntries(OPTIONAL_PURPOSES.map((p) => [p, true])) as OptionalChoices)
        : kind === "needed"
          ? noneChosen()
          : choices;
    setBusy(kind);
    setError(false);
    const r = await postJson("/api/consent", {
      choices: c,
      source: "popup",
      age,
      parentOtpId: parentId,
    });
    setBusy(null);
    if (!r.ok) return setError(true);
    localStorage.setItem(CONSENT_KEY, new Date().toISOString());
    setOpen(false);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.section
          role="dialog"
          aria-modal="false"
          aria-labelledby="consent-t"
          data-testid="consent-popup"
          initial={still ? { opacity: 0 } : { opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          exit={still ? { opacity: 0 } : { opacity: 0, y: 24 }}
          transition={{ duration: still ? 0.12 : 0.55, ease: [0.16, 1, 0.3, 1] }}
          className="material fixed inset-x-3 bottom-3 z-[60] max-h-[min(640px,calc(100dvh-90px))] overflow-y-auto rounded-[22px] p-5 shadow-[var(--shadow-float)] sm:right-auto sm:bottom-5 sm:left-5 sm:w-[440px] sm:p-6"
        >
          <h2
            id="consent-t"
            className="text-[19px] font-[720] tracking-[-0.01em] [font-stretch:112%]"
          >
            {t.title}
          </h2>
          <p className="text-fg-2 mt-1.5 text-[14.5px]">{t.body}</p>

          {step === "age" && (
            <div className="mt-5">
              <p className="text-[15px] font-[620]">{t.age}</p>
              <div className="mt-3 flex flex-wrap gap-2.5">
                <Button size="sm" onClick={() => (setAge("adult"), setStep("choices"))}>
                  {t.adult}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => (setAge("minor"), setStep("parent"))}
                >
                  {t.minor}
                </Button>
              </div>
            </div>
          )}

          {step === "parent" && (
            <div className="mt-5">
              <ParentConsent
                t={t}
                onVerified={(id) => {
                  setParentId(id);
                  setStep("choices");
                }}
              />
            </div>
          )}

          {step === "choices" && (
            <div className="mt-3">
              {parentId && <p className="text-sage mb-2 text-[14px] font-[600]">{t.parentOk}</p>}
              <ConsentChoices
                compact
                purposes={purposes}
                needed={t.needed}
                value={choices}
                onChange={setChoices}
              />
              {error && (
                <div className="mt-3">
                  <Alert>{t.expiredCode}</Alert>
                </div>
              )}
              <div className="bg-bg-1/95 sticky -bottom-5 -mx-5 mt-4 flex flex-wrap gap-2 px-5 pt-3 pb-5 sm:static sm:mx-0 sm:bg-transparent sm:p-0">
                <Button
                  size="sm"
                  state={busy === "save" ? "loading" : "idle"}
                  disabled={!!busy}
                  onClick={() => save("save")}
                >
                  {t.saveChoices}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  state={busy === "all" ? "loading" : "idle"}
                  disabled={!!busy}
                  onClick={() => save("all")}
                >
                  {t.acceptAll}
                </Button>
                <Button
                  size="sm"
                  variant="link"
                  state={busy === "needed" ? "loading" : "idle"}
                  disabled={!!busy}
                  onClick={() => save("needed")}
                >
                  {t.onlyNeeded}
                </Button>
              </div>
            </div>
          )}
          <Link
            href={`/${locale}/privacy`}
            className="text-fg-3 hover:text-fg mt-4 inline-block text-[13.5px] underline-offset-4 hover:underline"
          >
            {t.manage}
          </Link>
        </motion.section>
      )}
    </AnimatePresence>
  );
}
