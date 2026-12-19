"use client";

const KEY = "ivl:inbox-alerts";

export const alertsEnabled = () =>
  typeof window !== "undefined" && localStorage.getItem(KEY) !== "off";
const subs = new Set<() => void>();
export const subscribeAlerts = (fn: () => void) => {
  subs.add(fn);
  return () => {
    subs.delete(fn);
  };
};
export const setAlertsEnabled = (on: boolean) => {
  localStorage.setItem(KEY, on ? "on" : "off");
  subs.forEach((f) => f());
};

let ctx: AudioContext | null = null;

/** The foyer chime: two soft bell tones, the way a hall calls people back from the interval. */
export function chime() {
  if (!alertsEnabled()) return;
  try {
    ctx ??= new AudioContext();
    const t0 = ctx.currentTime;
    [
      [880, 0],
      [659.25, 0.22],
    ].forEach(([f, at]) => {
      const o = ctx!.createOscillator();
      const g = ctx!.createGain();
      o.type = "sine";
      o.frequency.value = f;
      g.gain.setValueAtTime(0, t0 + at);
      g.gain.linearRampToValueAtTime(0.18, t0 + at + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + 0.9);
      o.connect(g).connect(ctx!.destination);
      o.start(t0 + at);
      o.stop(t0 + at + 1);
    });
  } catch {}
}

export function desktopNotify(title: string, body: string, onClick?: () => void) {
  if (
    !alertsEnabled() ||
    typeof Notification === "undefined" ||
    Notification.permission !== "granted"
  )
    return;
  const n = new Notification(title, { body, tag: "ivl-inbox", icon: "/favicon.ico" });
  n.onclick = () => {
    window.focus();
    onClick?.();
    n.close();
  };
}
