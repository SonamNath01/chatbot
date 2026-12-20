"use client";

import { bcp47For, serverVoiceFor, speakableText } from "./text";

export class VoiceServiceUnavailable extends Error {}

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

const browserVoice = (tag: string) => {
  const voices = typeof window !== "undefined" ? (window.speechSynthesis?.getVoices() ?? []) : [];
  const base = tag.split("-")[0];
  return voices.find((v) => v.lang === tag) ?? voices.find((v) => v.lang.split(/[-_]/)[0] === base);
};

/** Whether replies in this language can be read aloud here; if not, keep the speaker button hidden and show text only. */
export const canSpeak = (language: string) =>
  (!serverTtsDown && !!serverVoiceFor(language)) || !!browserVoice(bcp47For(language));

export const player = {
  rate: 1.02,
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  get: () => state,
  async toggle(id: string, text: string, language: string) {
    if (state.id === id && state.status === "playing") return player.pause();
    if (state.id === id && state.status === "paused") {
      if (audio) await audio.play().catch(() => {});
      else window.speechSynthesis?.resume();
      return set({ id, status: "playing" });
    }
    return player.play(id, text, language);
  },
  async play(id: string, text: string, language: string) {
    player.stop();
    const mine = ++token;
    set({ id, status: "loading" });
    const speak = speakableText(text);
    if (!speak) return set({ id: null, status: "idle" });
    const server = serverVoiceFor(language);
    if (!serverTtsDown && server) {
      try {
        let url = urls.get(id);
        if (!url) {
          const res = await fetch("/api/voice/speak", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ text: speak, language: server }),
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
    u.lang = bcp47For(language);
    const voice = browserVoice(u.lang);
    if (!voice && !server) return set({ id: null, status: "idle" });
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
