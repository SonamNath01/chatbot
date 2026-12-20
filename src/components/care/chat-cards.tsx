"use client";
import { useEffect, useState } from "react";
import { useChatCtx } from "@/components/chat/context";
import { Btn } from "@/components/chat/cards/primitives";
import { CATEGORIES, OPTIONAL_PURPOSES, type Category } from "@/lib/care/rules";
import type { ChatCard } from "@/lib/types";
import { getCareMessages, type CareMessages } from "@/messages/care";
import { CONSENT_KEY } from "./consent-popup";
import { dateIN, fill, humanFetch, postJson } from "./ui";

function useCare() {
  const { locale } = useChatCtx();
  const [t, setT] = useState<CareMessages | null>(null);
  useEffect(() => {
    let on = true;
    void getCareMessages(locale).then((m) => on && setT(m));
    return () => {
      on = false;
    };
  }, [locale]);
  return t;
}

const skeleton = <div className="c-card c-skel h-48" />;

type Filed = { ref: string; token: string; status: string; expectedBy: string };

export function ChatComplaintCard({ card }: { card: Extract<ChatCard, { kind: "complaint" }> }) {
  const t = useCare();
  const { locale, chat, live } = useChatCtx();
  const [category, setCategory] = useState<Category | undefined>(
    CATEGORIES.find((c) => c === card.category),
  );
  const [description, setDescription] = useState(card.description ?? "");
  const [contact, setContact] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filed, setFiled] = useState<Filed | null>(
    card.ref
      ? {
          ref: card.ref,
          token: card.token ?? "",
          status: card.status ?? "open",
          expectedBy: card.expectedBy ?? "",
        }
      : null,
  );
  if (!t) return skeleton;
  const c = t.chat;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const v = contact.trim();
    const email = v.includes("@");
    if (!category) return setError(t.complain.errors.category);
    if (description.trim().length < 10) return setError(t.complain.errors.describe);
    if (email ? !/^\S+@\S+\.\S+$/.test(v) : !/^[+\d][\d\s-]{9,15}$/.test(v))
      return setError(t.complain.errors.contact);
    const form = new FormData();
    form.set("category", category);
    form.set("description", description.trim());
    form.set(email ? "email" : "phone", v);
    form.set("locale", locale);
    if (chat.conversationId) form.set("conversationId", chat.conversationId);
    setBusy(true);
    const r = await humanFetch("/api/complaints", { method: "POST", body: form }).catch(() => null);
    setBusy(false);
    if (!r?.ok)
      return setError(
        r?.status === 429 ? t.complain.errors.rateLimited : t.complain.errors.generic,
      );
    setFiled(await r.json());
  };

  const o = card.officer;
  if (filed)
    return (
      <div className="c-card" data-testid="chat-complaint">
        <div className="c-card-h">
          <b>{fill(c.statusTitle, { ref: filed.ref })}</b>
          <span>{t.statuses[filed.status as keyof typeof t.statuses] ?? filed.status}</span>
        </div>
        {filed.expectedBy && (
          <p className="c-sub">
            {fill(t.complain.expected, { date: dateIN(filed.expectedBy, locale) })}
          </p>
        )}
        <p className="c-sub mt-2">{fill(c.officer, { name: o.name, email: o.email })}</p>
        <div className="c-row-btns">
          <a
            className="c-btn ghost flex-1"
            href={`/${locale}/track?ref=${filed.ref}${filed.token ? `&t=${filed.token}` : ""}`}
            target="_blank"
          >
            {t.complain.track}
          </a>
        </div>
      </div>
    );

  return (
    <form className="c-card" noValidate onSubmit={submit} data-testid="chat-complaint">
      <div className="c-card-h">
        <b>{c.complaintTitle}</b>
      </div>
      <p className="c-label mt-0">{c.pick}</p>
      <div className="flex flex-wrap gap-1.5">
        {CATEGORIES.filter((x) => x !== "safety").map((x) => (
          <button
            key={x}
            type="button"
            className="c-chip h-8 px-3 text-[13px]"
            data-here={category === x ? "" : undefined}
            aria-pressed={category === x}
            disabled={!live || busy}
            onClick={() => setCategory(x)}
          >
            {t.categories[x]}
          </button>
        ))}
      </div>
      <label className="c-label" htmlFor="cc-desc">
        {c.describe}
      </label>
      <textarea
        id="cc-desc"
        className="c-input h-auto min-h-24 w-full resize-y rounded-[16px] py-3"
        value={description}
        maxLength={4000}
        disabled={!live || busy}
        onChange={(e) => setDescription(e.target.value)}
      />
      <label className="c-label" htmlFor="cc-contact">
        {c.contact}
      </label>
      <input
        id="cc-contact"
        className="c-input w-full"
        value={contact}
        autoComplete="tel"
        maxLength={200}
        disabled={!live || busy}
        onChange={(e) => setContact(e.target.value)}
      />
      {error && (
        <p role="alert" className="c-err">
          {error}
        </p>
      )}
      <div className="c-row-btns">
        <Btn type="submit" className="flex-1" disabled={!live || busy} aria-busy={busy}>
          {c.send}
        </Btn>
      </div>
      <p className="c-sub mt-3">{fill(c.officer, { name: o.name, email: o.email })}</p>
    </form>
  );
}

export function ChatConsentCard({ card }: { card: Extract<ChatCard, { kind: "consent" }> }) {
  const t = useCare();
  const { locale, live } = useChatCtx();
  const [choices, setChoices] = useState(() =>
    Object.fromEntries(OPTIONAL_PURPOSES.map((p) => [p, card.choices[p] === true])),
  );
  const [state, setState] = useState<"idle" | "busy" | "saved" | "error">("idle");
  if (!t) return skeleton;

  const save = async () => {
    setState("busy");
    const r = await postJson("/api/consent", { choices, source: "chat" });
    if (!r.ok) return setState("error");
    localStorage.setItem(CONSENT_KEY, new Date().toISOString());
    setState("saved");
  };

  return (
    <div className="c-card" data-testid="chat-consent">
      <div className="c-card-h">
        <b>{t.consent.manage}</b>
      </div>
      {OPTIONAL_PURPOSES.map((p) => (
        <button
          key={p}
          type="button"
          role="switch"
          aria-checked={choices[p]}
          className="c-switch"
          disabled={!live || state === "busy"}
          onClick={() => {
            setChoices({ ...choices, [p]: !choices[p] });
            setState("idle");
          }}
        >
          <span>
            <b>{t.purposes[p].title}</b>
            <small>{t.purposes[p].body}</small>
          </span>
          <i aria-hidden />
        </button>
      ))}
      {state === "error" && (
        <p role="alert" className="c-err">
          {t.complain.errors.generic}
        </p>
      )}
      {state === "saved" && (
        <p role="status" className="c-sub mt-2 text-[var(--c-sage)]">
          {t.consent.savedChat}
        </p>
      )}
      <div className="c-row-btns">
        <Btn
          className="flex-1"
          disabled={!live || state === "busy"}
          aria-busy={state === "busy"}
          onClick={save}
        >
          {t.consent.saveChoices}
        </Btn>
        <a className="c-btn ghost" href={`/${locale}/privacy`} target="_blank">
          {t.privacy.title}
        </a>
      </div>
    </div>
  );
}
