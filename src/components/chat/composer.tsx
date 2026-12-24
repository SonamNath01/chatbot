"use client";

import { AnimatePresence, motion } from "motion/react";
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { Aisle } from "@/components/ui/aisle";
import type { Recording } from "@/lib/voice/client";
import { VoiceServiceUnavailable } from "@/lib/voice/player";
import { guessLanguage } from "@/lib/voice/text";
import type { Language } from "@/lib/types";
import { useChatCtx } from "./context";
import { mmss } from "./format";
import { MicIcon, StopIcon, UpIcon } from "./icons";

export interface ComposerHandle {
  focus(): void;
  setText(t: string): void;
}

const track = (name: string, props?: Record<string, string | number | boolean>) =>
  fetch("/api/track", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name, props }),
    keepalive: true,
  }).catch(() => {});

export const Composer = forwardRef<
  ComposerHandle,
  { voiceEnabled: boolean; onVoiceUsed: (lang: Language) => void }
>(function Composer({ voiceEnabled, onVoiceUsed }, ref) {
  const { t, chat, locale } = useChatCtx();
  const [text, setText] = useState("");
  const [viaVoice, setViaVoice] = useState(false);
  const [mode, setMode] = useState<"type" | "recording" | "transcribing">("type");
  const [micError, setMicError] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const area = useRef<HTMLTextAreaElement>(null);
  const rec = useRef<Recording | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const started = useRef(0);
  const [canMic] = useState(
    () =>
      (!!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== "undefined") ||
      "SpeechRecognition" in window ||
      "webkitSpeechRecognition" in window,
  );
  const micSupported = voiceEnabled && canMic;
  const code = chat.quickReplies.some((r) => r.value.startsWith("/otp"));

  useImperativeHandle(ref, () => ({
    focus: () => area.current?.focus(),
    setText: (v) => setText(v),
  }));

  useEffect(() => {
    const fit = () => {
      const el = area.current;
      if (!el) return;
      el.style.height = "0px";
      el.style.height = `${Math.min(120, el.scrollHeight)}px`;
    };
    fit();
    addEventListener("resize", fit);
    return () => removeEventListener("resize", fit);
  }, [text]);

  useEffect(() => () => rec.current?.cancel(), []);

  useEffect(() => {
    if (mode !== "recording") return;
    let raf = 0;
    const ink = canvas.current ? getComputedStyle(canvas.current).color : "#f4f1ea";
    const draw = () => {
      const c = canvas.current;
      const levels = rec.current?.levels;
      setElapsed(Date.now() - started.current);
      if (c && levels) {
        const ctx = c.getContext("2d")!;
        const dpr = window.devicePixelRatio || 1;
        const w = c.clientWidth;
        const h = c.clientHeight;
        if (c.width !== w * dpr) {
          c.width = w * dpr;
          c.height = h * dpr;
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);
        const n = levels.length;
        const bw = w / n;
        for (let i = 0; i < n; i++) {
          const v = Math.max(0.06, levels[i]);
          const bh = v * (h - 4);
          ctx.fillStyle = i > n - 4 ? "#f3b65b" : ink;
          ctx.beginPath();
          ctx.roundRect(i * bw + bw * 0.2, (h - bh) / 2, bw * 0.6, bh, bw * 0.3);
          ctx.fill();
        }
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [mode]);

  const submit = () => {
    const v = text.trim();
    if (!v || chat.busy) return;
    chat.send({ message: v, viaVoice });
    if (viaVoice) onVoiceUsed(guessLanguage(v));
    setText("");
    setViaVoice(false);
  };

  const stopRecording = async () => {
    const r = rec.current;
    if (!r) return;
    rec.current = null;
    setMode("transcribing");
    const { blob, backupTranscript } = await r.stop();
    let result = "";
    let lang: Language | null = null;
    try {
      if (!blob) throw new VoiceServiceUnavailable();
      const { transcribe } = await import("@/lib/voice/client");
      const out = await transcribe(blob, locale);
      result = out.text;
      lang = out.language;
    } catch (e) {
      result = backupTranscript;
      if (!result)
        setMicError(e instanceof VoiceServiceUnavailable ? t.voiceUnavailable : t.errorGeneric);
    }
    setMode("type");
    if (result) {
      setText((prev) => (prev ? `${prev} ${result}` : result));
      setViaVoice(true);
      track("chat_voice", { language: lang ?? guessLanguage(result), chars: result.length });
      requestAnimationFrame(() => {
        area.current?.focus();
        area.current?.setSelectionRange(area.current.value.length, area.current.value.length);
      });
    }
  };

  const startMic = async () => {
    setMicError(null);
    try {
      const { startRecording } = await import("@/lib/voice/client");
      rec.current = await startRecording(locale, () => void stopRecording());
      started.current = Date.now();
      setElapsed(0);
      setMode("recording");
    } catch (e) {
      const denied = e instanceof DOMException && /NotAllowed|Security/.test(e.name);
      setMicError(denied ? t.micDenied : t.voiceUnavailable);
    }
  };

  return (
    <div className="c-composer">
      <AnimatePresence>
        {micError ? (
          <motion.p
            key="err"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="c-hint"
            role="alert"
          >
            {micError}
          </motion.p>
        ) : viaVoice && text ? (
          <motion.p
            key="hint"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="c-hint"
          >
            <MicIcon />
            {t.editTranscript}
          </motion.p>
        ) : null}
      </AnimatePresence>
      <form
        className="c-compose"
        data-rec={mode === "recording" ? "" : undefined}
        data-code={code ? "" : undefined}
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        {mode === "type" ? (
          <textarea
            ref={area}
            rows={1}
            value={text}
            maxLength={1000}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                submit();
              }
            }}
            placeholder={code ? "······" : t.placeholder}
            inputMode={code ? "numeric" : undefined}
            autoComplete={code ? "one-time-code" : undefined}
            aria-label={t.placeholder}
          />
        ) : (
          <div className="c-rec" role="status" aria-live="polite">
            {mode === "recording" ? (
              <>
                <span className="dot" aria-hidden />
                <canvas ref={canvas} aria-hidden />
                <time>{mmss(elapsed)}</time>
                <span className="sr-only">{t.listening}</span>
              </>
            ) : (
              <span className="writing">
                <span className="c-typing m-0" aria-hidden>
                  <Aisle total={3} at={null} label="" />
                </span>
                {t.transcribing}
              </span>
            )}
          </div>
        )}
        {code && mode === "type" ? (
          <Aisle total={6} at={Math.min(6, text.replace(/\D/g, "").length)} label={t.mx.code} />
        ) : null}
        {micSupported && !code ? (
          <button
            type="button"
            className="c-ib"
            onClick={() =>
              mode === "recording" ? stopRecording() : mode === "type" ? startMic() : undefined
            }
            disabled={mode === "transcribing" || chat.busy}
            aria-label={mode === "recording" ? t.micStop : t.mic}
            aria-pressed={mode === "recording"}
          >
            {mode === "recording" ? <StopIcon /> : <MicIcon />}
          </button>
        ) : null}
        <button
          type="submit"
          className="c-send"
          disabled={!text.trim() || chat.busy || mode !== "type"}
          aria-label={t.send}
        >
          <UpIcon />
        </button>
      </form>
    </div>
  );
});
