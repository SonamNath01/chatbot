"use client";
import { useEffect, useState } from "react";
import { inr } from "@/components/booking/format";
import { Field } from "@/components/ui";
import { normaliseGiftCode } from "@/lib/account/codes";
import { fmt, type Locale } from "@/lib/i18n";
import { getAccountMessages, type AccountMessages } from "@/messages/account";
import { api } from "./api";
import "./account.css";

export interface RedeemInput {
  giftCard?: string;
  points?: number;
  wallet?: boolean;
}

type Balances = { points: number; walletPaise: number; pointValuePaise: number };

/** Gift card, Max Club points and wallet at checkout. The server decides what actually applies. */
export function RedeemPanel({
  locale,
  value,
  onChange,
  credits,
}: {
  locale: Locale;
  value: RedeemInput;
  onChange: (v: RedeemInput) => void;
  credits?: { kind: string; label: string; paise: number }[];
}) {
  const [t, setT] = useState<AccountMessages | null>(null);
  const [bal, setBal] = useState<Balances | null | "guest">(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getAccountMessages(locale).then(setT);
  }, [locale]);
  useEffect(() => {
    api<Balances>("/api/me/balances", "GET").then((r) => setBal(r.ok ? r.json : "guest"));
  }, []);

  if (!t) return null;
  const r = t.redeem;
  const gift = credits?.find((c) => c.kind === "gift_card");
  const giftApplied = !!value.giftCard && !!gift;
  const giftMissing = !!value.giftCard && credits && !gift;
  const applyGift = (e: React.FormEvent) => {
    e.preventDefault();
    const norm = normaliseGiftCode(code);
    if (!norm) return setError(r.invalid);
    setError(null);
    onChange({ ...value, giftCard: norm });
  };

  return (
    <details className="mx-redeem">
      <summary>
        {r.title}
        <svg
          viewBox="0 0 24 24"
          className="size-5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden
        >
          <path d="m6 9 6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </summary>
      <form noValidate onSubmit={applyGift} className="mt-3 max-w-md">
        <Field
          label={r.giftCard}
          placeholder="MAXG-XXXX-XXXX-XXXX"
          value={giftApplied ? value.giftCard : code}
          readOnly={giftApplied}
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => {
            setCode(e.target.value.toUpperCase().slice(0, 24));
            setError(null);
          }}
          error={error ?? (giftMissing ? t.gift.notFound : null)}
          style={{ letterSpacing: "0.06em", fontWeight: 600 }}
          trailing={
            value.giftCard ? (
              <button
                type="button"
                className="bk-pill bk-sm"
                onClick={() => {
                  onChange({ ...value, giftCard: undefined });
                  setCode("");
                }}
              >
                {r.remove}
              </button>
            ) : (
              <button type="submit" className="bk-pill bk-sm" disabled={!code}>
                {r.apply}
              </button>
            )
          }
        />
        {giftApplied && (
          <p role="status" className="bk-applied">
            {r.applied} · {inr(gift.paise)}
          </p>
        )}
      </form>
      {bal === "guest" ? (
        <p className="text-fg-3 mt-4 text-sm">{r.signIn}</p>
      ) : bal && (bal.points > 0 || bal.walletPaise > 0) ? (
        <div className="mt-2">
          {bal.points > 0 && (
            <label className="bk-check">
              <input
                type="checkbox"
                checked={!!value.points}
                onChange={(e) =>
                  onChange({ ...value, points: e.target.checked ? bal.points : undefined })
                }
              />
              <span>
                {fmt(r.points, { n: bal.points.toLocaleString("en-IN") })} ·{" "}
                {inr(bal.points * bal.pointValuePaise)}
              </span>
            </label>
          )}
          {bal.walletPaise > 0 && (
            <label className="bk-check">
              <input
                type="checkbox"
                checked={!!value.wallet}
                onChange={(e) => onChange({ ...value, wallet: e.target.checked || undefined })}
              />
              <span>{fmt(r.wallet, { amount: inr(bal.walletPaise) })}</span>
            </label>
          )}
          <p className="text-fg-3 mt-2 text-[13px]">{r.floor}</p>
        </div>
      ) : bal ? (
        <p className="text-fg-3 mt-4 text-sm">{r.nothing}</p>
      ) : null}
    </details>
  );
}
