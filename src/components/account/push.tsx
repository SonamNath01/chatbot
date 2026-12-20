"use client";
import { useEffect, useState } from "react";
import { toast } from "@/components/ui";
import type { AccountMessages } from "@/messages/account";
import { api } from "./api";

const b64ToBytes = (b64: string) => {
  const s = atob(b64.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
};

type State = "loading" | "on" | "off" | "blocked" | "unsupported" | "not_ready";

/** Web Push opt-in for this device. The subscription is stored against the signed-in number. */
export function PushToggle({ ready, t }: { ready: boolean; t: AccountMessages }) {
  const c = t.consent;
  const [state, setState] = useState<State>("loading");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      if (!ready) return "not_ready";
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) return "unsupported";
      if (Notification.permission === "denied") return "blocked";
      const reg = await navigator.serviceWorker.getRegistration("/");
      return (await reg?.pushManager.getSubscription()) ? "on" : "off";
    })()
      .then((s) => alive && setState(s as State))
      .catch(() => alive && setState("off"));
    return () => {
      alive = false;
    };
  }, [ready]);

  const toggle = async () => {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const existing = await reg.pushManager.getSubscription();
      if (existing) {
        await api("/api/me/push", "DELETE", { endpoint: existing.endpoint });
        await existing.unsubscribe();
        setState("off");
        toast({ title: c.pushDisabled });
        return;
      }
      if ((await Notification.requestPermission()) !== "granted") return setState("blocked");
      const key = await api<{ publicKey: string | null }>("/api/me/push", "GET");
      if (!key.json.publicKey) return setState("not_ready");
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: b64ToBytes(key.json.publicKey),
      });
      const r = await api("/api/me/push", "POST", sub.toJSON());
      if (!r.ok) {
        await sub.unsubscribe();
        throw new Error("save failed");
      }
      setState("on");
      toast({ title: c.pushEnabled, tone: "success" });
    } catch {
      toast({ title: t.errors.generic, tone: "error" });
    } finally {
      setBusy(false);
    }
  };

  const note =
    state === "blocked"
      ? c.pushBlocked
      : state === "unsupported"
        ? c.pushUnsupported
        : state === "not_ready"
          ? c.pushNotReady
          : c.pushBody;
  const usable = state === "on" || state === "off";
  return (
    <div className="mx-row">
      <div>
        <b id="consent-push">{c.push}</b>
        <small>{note}</small>
      </div>
      <button
        type="button"
        role="switch"
        className="mx-toggle"
        aria-labelledby="consent-push"
        aria-checked={state === "on"}
        aria-busy={busy || state === "loading" || undefined}
        disabled={!usable || busy}
        onClick={toggle}
      />
    </div>
  );
}
