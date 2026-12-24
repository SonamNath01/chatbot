"use client";

import type { PointerEvent, ReactNode } from "react";
import type { Locale } from "@/lib/i18n/config";
import type { ChatMessages } from "@/messages/chat";
import {
  DotsIcon,
  ExpandIcon,
  InfoIcon,
  MicIcon,
  MinIcon,
  PersonIcon,
  SpeakerIcon,
  StopIcon,
} from "./icons";
import { Maxi, type Mood } from "./mascot";
import { SIZES, setPrefs, usePrefs } from "./prefs";
import type { ConvStatus } from "./types";

export type Panel = "about" | "menu" | "reset" | "end" | "agent" | "transcript" | "search" | null;

const CORE = [
  { code: "en", native: "English" },
  { code: "gu", native: "ગુજરાતી" },
  { code: "hi", native: "हिन्दी" },
];
const SHORT: Record<string, string> = { en: "EN", gu: "ગુ", hi: "हि" };

export function ChatHeader(p: {
  t: ChatMessages;
  lang: string;
  languages: { code: string; native: string }[];
  onLang: (l: string) => void;
  mood: Mood;
  status: ConvStatus;
  staffName?: string;
  mobile: boolean;
  expanded: boolean;
  onExpand: () => void;
  onMinimise: () => void;
  onAgent: () => void;
  agentEnabled: boolean;
  panel: Panel;
  setPanel: (p: Panel) => void;
  onDragStart: (e: PointerEvent) => void;
}) {
  const { t } = p;
  const prefs = usePrefs();
  const sub =
    p.status === "human"
      ? `${p.staffName ?? t.staff} · ${t.mx.staffBadge}`
      : p.status === "waiting_human"
        ? t.handoffWaiting
        : null;
  const toggle = (x: Panel) => p.setPanel(p.panel === x ? null : x);
  return (
    <header className="c-head" onPointerDown={p.onDragStart}>
      <span className="c-grab" aria-hidden title={t.dragToMinimise} />
      {prefs.lite ? (
        <span className="c-avatar c-avatar-lite" aria-hidden />
      ) : (
        <span className="c-avatar" aria-hidden>
          <Maxi mood={p.mood} size={46} />
        </span>
      )}
      <div className="c-id">
        <b>
          {t.mx.name}
          <i data-tone={p.status === "waiting_human" ? "wait" : undefined} />
        </b>
        {sub ? (
          <small>{sub}</small>
        ) : (
          <button
            type="button"
            className="c-ailabel"
            aria-expanded={p.panel === "about"}
            onClick={() => toggle("about")}
          >
            {t.mx.aiLabel}
            <InfoIcon />
          </button>
        )}
      </div>
      <div className="c-tools">
        {p.agentEnabled ? (
          <button
            type="button"
            className="c-agent"
            onClick={p.onAgent}
            aria-label={t.mx.agent}
            disabled={p.status !== "bot"}
          >
            <PersonIcon />
            <span>{t.mx.agentShort}</span>
          </button>
        ) : null}
        <label className="c-ib c-lang" title={t.mx.language}>
          <span aria-hidden>{SHORT[p.lang] ?? p.lang.toUpperCase()}</span>
          <select
            value={p.lang}
            aria-label={t.mx.language}
            onChange={(e) => p.onLang(e.target.value)}
          >
            {(p.languages.length ? p.languages : CORE).map((l) => (
              <option key={l.code} value={l.code} lang={l.code}>
                {l.native}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="c-ib"
          aria-label={t.mx.menu}
          aria-expanded={p.panel === "menu"}
          aria-controls="ivl-chat-menu"
          onClick={() => toggle("menu")}
        >
          <DotsIcon />
        </button>
        {p.mobile ? null : (
          <button
            type="button"
            className="c-ib c-expand"
            aria-label={p.expanded ? t.mx.collapse : t.mx.expand}
            aria-pressed={p.expanded}
            onClick={p.onExpand}
          >
            <ExpandIcon open={p.expanded} />
          </button>
        )}
        <button type="button" className="c-ib" aria-label={t.mx.minimise} onClick={p.onMinimise}>
          <MinIcon />
        </button>
      </div>
    </header>
  );
}

/** Second header row: the walk to the seat, text size and the Text/Voice reply mode. */
export function ChatBar(p: {
  t: ChatMessages;
  walk?: ReactNode;
  voiceEnabled: boolean;
  speaking: boolean;
  onStop: () => void;
  quickHelp: boolean;
}) {
  const { t } = p;
  const prefs = usePrefs();
  const size = Math.max(prefs.size, prefs.senior || prefs.easy ? 3 : 0);
  return (
    <div className="c-bar">
      {p.walk ?? (
        <span className="c-qh flex-1" title={p.quickHelp ? t.mx.quickHelpNote : undefined}>
          {p.quickHelp ? t.mx.quickHelp : null}
        </span>
      )}
      <div className="c-seg" role="group" aria-label={t.mx.textSize}>
        <button
          type="button"
          aria-label={t.mx.textSmaller}
          disabled={size <= 0}
          onClick={() => setPrefs({ size: size - 1, senior: false, easy: false })}
        >
          A<sup>−</sup>
        </button>
        <button
          type="button"
          aria-label={t.mx.textBigger}
          disabled={size >= SIZES.length - 1}
          onClick={() => setPrefs({ size: size + 1 })}
        >
          A<sup>+</sup>
        </button>
      </div>
      {p.voiceEnabled ? (
        <div className="c-seg" role="group" aria-label={t.mx.replyMode}>
          <button
            type="button"
            aria-pressed={!prefs.voice}
            onClick={() => setPrefs({ voice: false })}
          >
            {t.mx.modeText}
          </button>
          <button
            type="button"
            aria-pressed={prefs.voice}
            onClick={() => setPrefs({ voice: true, muted: false })}
          >
            <MicIcon />
            <span>{t.mx.modeVoice}</span>
          </button>
        </div>
      ) : null}
      {p.voiceEnabled && prefs.voice ? (
        p.speaking ? (
          <button
            type="button"
            className="c-ib c-ib-s"
            aria-label={t.mx.stopSpeaking}
            onClick={p.onStop}
          >
            <StopIcon />
          </button>
        ) : (
          <button
            type="button"
            className="c-ib c-ib-s"
            aria-label={prefs.muted ? t.mx.unmute : t.mx.mute}
            aria-pressed={prefs.muted}
            onClick={() => setPrefs({ muted: !prefs.muted })}
          >
            <SpeakerIcon on={!prefs.muted} />
          </button>
        )
      ) : null}
    </div>
  );
}

function Switch({
  label,
  hint,
  on,
  onChange,
}: {
  label: string;
  hint: string;
  on: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      className="c-switch"
      onClick={() => onChange(!on)}
    >
      <span>
        <b>{label}</b>
        <small>{hint}</small>
      </span>
      <i aria-hidden />
    </button>
  );
}

export function ChatMenu({
  t,
  onPick,
  hasChat,
  resumeHref,
}: {
  t: ChatMessages;
  onPick: (p: Panel) => void;
  hasChat: boolean;
  resumeHref?: string;
}) {
  const prefs = usePrefs();
  const item = (label: string, panel: Panel, icon?: ReactNode) => (
    <button type="button" className="c-mitem" onClick={() => onPick(panel)}>
      {icon}
      {label}
    </button>
  );
  return (
    <div id="ivl-chat-menu" className="c-menu" role="group" aria-label={t.mx.menu}>
      <p className="c-mh">{t.mx.modes}</p>
      <Switch
        label={t.mx.senior}
        hint={t.mx.seniorHint}
        on={prefs.senior}
        onChange={(senior) => setPrefs({ senior })}
      />
      <Switch
        label={t.mx.easy}
        hint={t.mx.easyHint}
        on={prefs.easy}
        onChange={(easy) => setPrefs({ easy })}
      />
      <Switch
        label={t.mx.contrast}
        hint={t.mx.contrastHint}
        on={prefs.contrast}
        onChange={(contrast) => setPrefs({ contrast })}
      />
      <Switch
        label={t.mx.lite}
        hint={t.mx.liteHint}
        on={prefs.lite}
        onChange={(lite) => setPrefs({ lite })}
      />
      <hr />
      {hasChat ? item(t.mx.search, "search") : null}
      {hasChat ? item(t.mx.transcript, "transcript") : null}
      {resumeHref ? (
        <a className="c-mitem" href={resumeHref} target="_blank" rel="noreferrer">
          {t.mx.continueWhatsApp}
        </a>
      ) : null}
      {item(t.startOver, "reset")}
      {hasChat ? item(t.mx.endChat, "end") : null}
    </div>
  );
}

export function AboutMaxi({ t, locale }: { t: ChatMessages; locale: Locale }) {
  return (
    <div className="c-about">
      <p className="c-title">{t.mx.aiTitle}</p>
      <ul>
        {t.mx.aiLimits.map((l) => (
          <li key={l}>{l}</li>
        ))}
      </ul>
      <a className="c-link" href={`/${locale}/how-maxi-works`}>
        {t.mx.aiMore}
      </a>
    </div>
  );
}
