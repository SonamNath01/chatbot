"use client";

import type { Language } from "@/lib/types";
import { BCP47, speakableText } from "./text";

export class VoiceServiceUnavailable extends Error {}

/* ---------------- Recording ---------------- */

type SpeechRecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult:
    | ((e: {
        results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;
      }) => void)
    | null;
  onerror: ((e: unknown) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
};

function speechRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export const canRecord = () =>
  typeof window !== "undefined" &&
  !!navigator.mediaDevices?.getUserMedia &&
  typeof MediaRecorder !== "undefined";
export const canRecognise = () => !!speechRecognitionCtor();

let serverSttDown = false;

export interface Recording {
  /** Live 0..1 input levels, newest last; read it on animation frames. */
  levels: Float32Array;
  stop(): Promise<{ blob: Blob | null; backupTranscript: string }>;
  cancel(): void;
}

const MAX_MS = 60_000;

/** Starts the mic. Records audio for server STT and, where supported, runs Web Speech as a live backup. */
export async function startRecording(lang: Language, onAutoStop: () => void): Promise<Recording> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 },
  });
  const mime = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"].find(
    (m) => MediaRecorder.isTypeSupported(m),
  );
  const recorder = serverSttDown
    ? null
    : new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 32000 } : undefined);
  const chunks: Blob[] = [];
  recorder?.addEventListener("dataavailable", (e) => e.data.size && chunks.push(e.data));
  recorder?.start(250);

  const Ctx =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new Ctx();
  const source = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 512;
  source.connect(analyser);
  const levels = new Float32Array(48);
  const buf = new Uint8Array(analyser.fftSize);
  let raf = 0;
  const sample = () => {
    analyser.getByteTimeDomainData(buf);
    let sum = 0;
    for (let i = 0; i < buf.length; i++) {
      const v = (buf[i] - 128) / 128;
      sum += v * v;
    }
    levels.copyWithin(0, 1);
    levels[levels.length - 1] = Math.min(1, Math.sqrt(sum / buf.length) * 4.2);
    raf = requestAnimationFrame(sample);
  };
  raf = requestAnimationFrame(sample);

  let backup = "";
  let recognition: SpeechRecognitionLike | null = null;
  const SR = speechRecognitionCtor();
  if (SR) {
    try {
      recognition = new SR();
      recognition.lang = BCP47[lang];
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.onresult = (e) => {
        backup = Array.from(e.results)
          .map((r) => r[0]?.transcript ?? "")
          .join(" ")
          .trim();
      };
      recognition.onerror = () => {};
      recognition.start();
    } catch {
      recognition = null;
    }
  }

  const timer = setTimeout(onAutoStop, MAX_MS);
  const teardown = () => {
    clearTimeout(timer);
    cancelAnimationFrame(raf);
    stream.getTracks().forEach((t) => t.stop());
    ctx.close().catch(() => {});
  };

  return {
    levels,
    stop: () =>
      new Promise((resolve) => {
        const finish = () => {
          teardown();
          const blob = chunks.length
            ? new Blob(chunks, { type: recorder?.mimeType || mime || "audio/webm" })
            : null;
          setTimeout(() => resolve({ blob, backupTranscript: backup }), recognition ? 350 : 0);
          try {
            recognition?.stop();
          } catch {}
        };
        if (recorder && recorder.state !== "inactive") {
          recorder.addEventListener("stop", finish, { once: true });
          recorder.stop();
        } else finish();
      }),
    cancel: () => {
      try {
        if (recorder && recorder.state !== "inactive") recorder.stop();
        recognition?.abort();
      } catch {}
      teardown();
    },
  };
}

export async function transcribe(
  blob: Blob,
  hint: Language,
): Promise<{ text: string; language: Language }> {
  const form = new FormData();
  form.set("audio", blob, "voice.webm");
  form.set("hint", hint);
  const res = await fetch("/api/voice/transcribe", { method: "POST", body: form });
  if (res.status === 503) {
    serverSttDown = true;
    throw new VoiceServiceUnavailable();
  }
  if (!res.ok)
    throw new Error(
      ((await res.json().catch(() => ({}))) as { error?: { message?: string } }).error?.message ??
        "Transcription failed",
    );
  return res.json();
}

/* ---------------- Playback ---------------- */

export type PlayerState = { id: string | null; status: "idle" | "loading" | "playing" | "paused" };

let state: PlayerState = { id: null, status: "idle" };
const listeners = new Set<() => void>();
const urls = new Map<string, string>();
let audio: HTMLAudioElement | null = null;
let serverTtsDown = false;
let token = 0;

const set = (s: PlayerState) => {
  state = s;
  listeners.forEach((l) => l());
};

export const player = {
  rate: 1.02,
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  get: () => state,
  async toggle(id: string, text: string, language: Language) {
    if (state.id === id && state.status === "playing") return player.pause();
    if (state.id === id && state.status === "paused") {
      if (audio) await audio.play().catch(() => {});
      else window.speechSynthesis?.resume();
      return set({ id, status: "playing" });
    }
    return player.play(id, text, language);
  },
  async play(id: string, text: string, language: Language) {
    player.stop();
    const mine = ++token;
    set({ id, status: "loading" });
    const speak = speakableText(text);
    if (!speak) return set({ id: null, status: "idle" });
    if (!serverTtsDown) {
      try {
        let url = urls.get(id);
        if (!url) {
          const res = await fetch("/api/voice/speak", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ text: speak, language }),
          });
          if (res.status === 503) throw new VoiceServiceUnavailable();
          if (!res.ok) throw new Error("tts");
          url = URL.createObjectURL(await res.blob());
          urls.set(id, url);
        }
        if (mine !== token) return;
        audio = new Audio(url);
        audio.playbackRate = Math.min(1, player.rate);
        audio.onended = () => mine === token && set({ id: null, status: "idle" });
        audio.onerror = () => mine === token && set({ id: null, status: "idle" });
        await audio.play();
        return set({ id, status: "playing" });
      } catch (e) {
        if (e instanceof VoiceServiceUnavailable) serverTtsDown = true;
        else if (mine === token && e instanceof DOMException && e.name === "NotAllowedError")
          return set({ id: null, status: "idle" });
      }
    }
    if (mine !== token) return;
    const synth = typeof window !== "undefined" ? window.speechSynthesis : null;
    if (!synth) return set({ id: null, status: "idle" });
    const u = new SpeechSynthesisUtterance(speak);
    u.lang = BCP47[language];
    const voice =
      synth.getVoices().find((v) => v.lang === u.lang) ??
      synth.getVoices().find((v) => v.lang.startsWith(u.lang.slice(0, 2)));
    if (voice) u.voice = voice;
    u.rate = player.rate;
    u.onend = () => mine === token && set({ id: null, status: "idle" });
    synth.speak(u);
    set({ id, status: "playing" });
  },
  pause() {
    if (audio) audio.pause();
    else window.speechSynthesis?.pause();
    if (state.id) set({ id: state.id, status: "paused" });
  },
  stop() {
    token++;
    audio?.pause();
    audio = null;
    if (typeof window !== "undefined") window.speechSynthesis?.cancel();
    if (state.status !== "idle") set({ id: null, status: "idle" });
  },
};
