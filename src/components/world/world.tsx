"use client";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useStillCut } from "@/components/ui/use-reduced-motion";
import type { Engine } from "./engine";
import { subscribeWorld, useWorldStatus, world } from "./store";

let engine: Engine | null = null;
/** Highlights a seat in the hall from the 2D plan. */
export const highlightSeat = (id: string | null) => engine?.highlight(id);

type AskMotion = { requestPermission?: () => Promise<"granted" | "denied"> };
export const canTilt = () =>
  typeof DeviceOrientationEvent !== "undefined" &&
  isSecureContext &&
  matchMedia("(pointer: coarse)").matches;

/** Looks around with the phone. Resolves to a stop function, or null when the phone says no. */
export async function startTilt() {
  const ask = (DeviceOrientationEvent as unknown as AskMotion).requestPermission;
  if (ask && (await ask().catch(() => "denied")) !== "granted") return null;
  let from: { a: number; b: number } | null = null;
  const turn = (e: DeviceOrientationEvent) => {
    if (e.alpha === null || e.beta === null) return;
    from ??= { a: e.alpha, b: e.beta };
    engine?.tilt(((e.alpha - from.a + 540) % 360) - 180, e.beta - from.b);
  };
  addEventListener("deviceorientation", turn);
  return () => {
    removeEventListener("deviceorientation", turn);
    engine?.tilt(0, 0);
  };
}

/** WebGL2 on a real GPU. Software renderers and data savers keep the still picture instead. */
function capable() {
  const nav = navigator as Navigator & {
    connection?: { saveData?: boolean };
    deviceMemory?: number;
  };
  if (nav.connection?.saveData || (nav.deviceMemory ?? 8) < 3) return false;
  const gl = document.createElement("canvas").getContext("webgl2");
  if (!gl || !gl.getExtension("EXT_color_buffer_float")) return false;
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const name = String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : "");
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  return !/swiftshader|llvmpipe|software|basic render/i.test(name);
}

/** The one hall behind the whole site. Pages direct it through `Stage`; it loads after they are usable. */
export function World() {
  const ref = useRef<HTMLCanvasElement>(null);
  const still = useStillCut();
  const pathname = usePathname();
  const { ready } = useWorldStatus();
  const [visible, setVisible] = useState(false);
  const wanted = visible && !/\/kiosk/.test(pathname ?? "");

  useEffect(() => subscribeWorld(() => setVisible(world.visible())), []);

  const [mounted, setMounted] = useState(false);
  if (wanted && !mounted) setMounted(true);

  useEffect(() => {
    const canvas = ref.current;
    if (!mounted || !canvas) return;
    if (!capable()) return world.setStatus({ supported: false });
    let off = () => {};
    let alive = true;
    import("./engine")
      .then(({ Engine }) => {
        if (!alive) return;
        const e = (engine = new Engine(canvas));
        const ro = new ResizeObserver(() => e.resize(canvas.clientWidth, canvas.clientHeight));
        ro.observe(canvas);
        const stop = subscribeWorld(e.sync);
        const move = (ev: PointerEvent) =>
          ev.pointerType === "mouse" && (ev.target as Element).closest?.("[data-stage-ui]")
            ? e.leave()
            : ev.pointerType === "mouse" && e.point(ev.clientX, ev.clientY);
        let grab: { id: number; x: number; y: number } | null = null;
        const down = (ev: PointerEvent) => {
          e.touch();
          const t = ev.target as Element;
          if (world.shot().view !== "seat" || !t.closest?.("[data-stage-look]")) return;
          if (t.closest("a, button, input, form, label, p, h1, h2, h3, li, dl, [data-stage-ui]"))
            return;
          grab = { id: ev.pointerId, x: ev.clientX, y: ev.clientY };
        };
        const drag = (ev: PointerEvent) => {
          e.touch();
          if (grab?.id !== ev.pointerId) return;
          e.look((ev.clientX - grab.x) / innerWidth, (ev.clientY - grab.y) / innerHeight);
          grab = { id: ev.pointerId, x: ev.clientX, y: ev.clientY };
        };
        const drop = () => (grab = null);
        const hold = (ev: MouseEvent) => grab && ev.preventDefault();
        const here = () => e.touch();
        const click = (ev: MouseEvent) => {
          if (world.shot().pick && (ev.target as Element).closest?.("[data-stage-pick]"))
            e.pickAt(ev.clientX, ev.clientY);
        };
        const vis = () => (document.hidden ? e.sleep() : e.wake());
        const lost = (ev: Event) => {
          ev.preventDefault();
          e.sleep();
          world.setStatus({ supported: false, ready: false });
        };
        addEventListener("pointermove", move, { passive: true });
        addEventListener("click", click);
        addEventListener("pointerdown", down, { passive: true });
        addEventListener("pointermove", drag, { passive: true });
        addEventListener("mousedown", hold);
        addEventListener("pointerup", drop);
        addEventListener("pointercancel", drop);
        addEventListener("keydown", here);
        addEventListener("scroll", here, { passive: true });
        document.addEventListener("visibilitychange", vis);
        canvas.addEventListener("webglcontextlost", lost);
        e.sync();
        off = () => {
          ro.disconnect();
          stop();
          removeEventListener("pointermove", move);
          removeEventListener("click", click);
          removeEventListener("pointerdown", down);
          removeEventListener("pointermove", drag);
          removeEventListener("mousedown", hold);
          removeEventListener("pointerup", drop);
          removeEventListener("pointercancel", drop);
          removeEventListener("keydown", here);
          removeEventListener("scroll", here);
          document.removeEventListener("visibilitychange", vis);
          canvas.removeEventListener("webglcontextlost", lost);
          e.dispose();
          engine = null;
        };
      })
      .catch(() => world.setStatus({ supported: false }));
    return () => {
      alive = false;
      off();
    };
  }, [mounted]);

  useEffect(() => {
    engine?.setStill(still);
  }, [still, ready]);

  return (
    <canvas
      ref={ref}
      aria-hidden
      data-on={(wanted && ready) || undefined}
      className="pointer-events-none fixed inset-0 z-0 h-[100lvh] w-full opacity-0 transition-opacity duration-700 data-on:opacity-100"
    />
  );
}
