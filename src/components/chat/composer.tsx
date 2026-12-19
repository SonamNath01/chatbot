"use client";

import { AnimatePresence, motion } from "motion/react";
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { canRecognise, canRecord, startRecording, transcribe, VoiceServiceUnavailable, type Recording } from "@/lib/voice/client";
import { guessLanguage } from "@/lib/voice/text";
import type { Language } from "@/lib/types";
import { useChatCtx } from "./context";
import { mmss } from "./format";
import { MicIcon, SendIcon, StopIcon } from "./icons";

export interface ComposerHandle {
  focus(): void;
  setText(t: string): void;
}

const track = (name: string, props?: Record<string, string | number | boolean>) =>
  fetch("/api/track", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name, props }), keepalive: true }).catch(() => {});

export const Composer = forwardRef<ComposerHandle, { voiceEnabled: boolean; onVoiceUsed: (lang: Language) => void }>(function Composer({ voiceEnabled, onVoiceUsed }, ref) {
  const { t, chat, locale, reduced } = useChatCtx();
  const [text, setText] = useState("");
  const [viaVoice, setViaVoice] = useState(false);
  const [mode, setMode] = useState<"type" | "recording" | "transcribing">("type");
  const [micError, setMicError] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const area = useRef<HTMLTextAreaElement>(null);
  const rec = useRef<Recording | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const started = useRef(0);
  const micSupported = voiceEnabled && (canRecord() || canRecognise());

  useImperativeHandle(ref, () => ({ focus: () => area.current?.focus(), setText: (v) => setText(v) }));

  useEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${Math.min(120, el.scrollHeight)}px`;
  }, [text]);

  useEffect(() => () => rec.current?.cancel(), []);

  useEffect(() => {
    if (mode !== "recording") return;
    let raf = 0;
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
          ctx.fillStyle = i > n - 4 ? "#C8231B" : "#111110";
          ctx.fillRect(i * bw + bw * 0.25, (h - bh) / 2, bw * 0.5, bh);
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
      const out = await transcribe(blob, locale);
      result = out.text;
      lang = out.language;
    } catch (e) {
      result = backupTranscript;
      if (!result) setMicError(e instanceof VoiceServiceUnavailable ? t.micDenied : t.errorGeneric);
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
      rec.current = await startRecording(locale, () => void stopRecording());
      started.current = Date.now();
      setElapsed(0);
      setMode("recording");
    } catch {
      setMicError(t.micDenied);
    }
  };

  return (
    <div className="border-t border-rule bg-paper px-3 pt-2.5 pb-3">
      <AnimatePresence>
        {micError ? (
          <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="mb-2 text-[12px] text-exit" role="alert">
            {micError}
          </motion.p>
        ) : viaVoice && text ? (
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="micro mb-1.5 text-ink-3">
            ● {t.editTranscript}
          </motion.p>
        ) : null}
      </AnimatePresence>
      <form
        className="flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="relative min-h-11 flex-1 rounded-xs border border-rule-strong bg-paper transition-colors focus-within:border-ink">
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
              placeholder={t.placeholder}
              aria-label={t.placeholder}
              className="block max-h-[120px] min-h-11 w-full resize-none bg-transparent px-3 py-[11px] text-[15px] leading-[1.4] text-ink outline-none placeholder:text-ink-3"
            />
          ) : (
            <div className="flex h-11 items-center gap-3 px-3" role="status" aria-live="polite">
              {mode === "recording" ? (
                <>
                  <span className="relative flex h-2.5 w-2.5 shrink-0">
                    {!reduced ? <motion.span className="absolute inset-0 rounded-full bg-exit" animate={{ scale: [1, 2], opacity: [0.5, 0] }} transition={{ repeat: Infinity, duration: 1.1 }} /> : null}
                    <span className="relative h-2.5 w-2.5 rounded-full bg-exit" />
                  </span>
                  <canvas ref={canvas} className="h-7 min-w-0 flex-1" aria-hidden />
                  <span className="font-mono text-[12px] tabular text-ink-2">{mmss(elapsed)}</span>
                  <span className="sr-only">{t.listening}</span>
                </>
              ) : (
                <span className="micro flex items-center gap-2 text-ink-3">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-ink" />
                  {t.transcribing}
                </span>
              )}
            </div>
          )}
        </div>
        {micSupported ? (
          <motion.button
            type="button"
            whileTap={{ scale: 0.92 }}
            onClick={() => (mode === "recording" ? stopRecording() : mode === "type" ? startMic() : undefined)}
            disabled={mode === "transcribing" || chat.busy}
            aria-label={mode === "recording" ? t.micStop : t.mic}
            aria-pressed={mode === "recording"}
            className={`grid h-11 w-11 shrink-0 place-items-center rounded-xs border transition-colors disabled:opacity-45 ${mode === "recording" ? "border-exit bg-exit text-white" : "border-rule-strong text-ink hover:border-ink"}`}
          >
            {mode === "recording" ? <StopIcon /> : <MicIcon />}
          </motion.button>
        ) : null}
        <motion.button
          type="submit"
          whileTap={{ scale: 0.92 }}
          disabled={!text.trim() || chat.busy || mode !== "type"}
          aria-label={t.send}
          className="grid h-11 w-11 shrink-0 place-items-center rounded-xs bg-ink text-paper transition-colors hover:bg-ink-2 disabled:bg-paper-3 disabled:text-ink-3"
        >
          <SendIcon />
        </motion.button>
      </form>
    </div>
  );
});
