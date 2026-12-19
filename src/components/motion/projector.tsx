"use client";
import { useEffect, useRef } from "react";
import { cn } from "@/components/ui/cn";
import { useStillCut } from "@/components/ui/use-reduced-motion";
import type { FilmPalette } from "@/lib/types";

export interface TeaserCard {
  lines: string[];
  title: string;
  sub: string;
}

interface Props {
  palette: FilmPalette;
  className?: string;
  /** When set, the screen plays a short title-card teaser instead of the ambient loop. */
  teaser?: TeaserCard | null;
  onTeaserEnd?: () => void;
  label: string;
}

const FPS = 24;
const TEASER_MS = 14000;

const rand = (seed: number) => {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
};

/**
 * An original, generative "projector beam" piece: the view from the back row of a dark hall, a beam
 * from the booth, dust in the light, and the film's own palette and motif playing on the screen.
 */
export function Projector({ palette, className, teaser, onTeaserEnd, label }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const still = useStillCut();
  const endRef = useRef(onTeaserEnd);
  useEffect(() => {
    endRef.current = onTeaserEnd;
  }, [onTeaserEnd]);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const css = getComputedStyle(canvas);
    const display = css.getPropertyValue("--font-display") || "Georgia, serif";
    const mono = css.getPropertyValue("--font-mono") || "monospace";
    let w = 0;
    let h = 0;
    const fit = () => {
      const r = canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      w = r.width;
      h = r.height;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    fit();

    const r = rand(palette.ground.split("").reduce((a, c) => a + c.charCodeAt(0), 7));
    const dust = Array.from({ length: 70 }, () => ({
      u: r(),
      v: r(),
      s: 0.4 + r() * 1.2,
      a: 0.15 + r() * 0.5,
      vx: (r() - 0.5) * 0.0006,
      vy: (r() - 0.5) * 0.0004,
    }));
    const seats = Array.from({ length: 3 }, (_, row) =>
      Array.from({ length: 16 + row * 2 }, () => r() < 0.42),
    );
    const windows = Array.from({ length: 24 }, () => r());

    const geom = () => {
      const sw = w * (w < 640 ? 0.74 : 0.62);
      const sh = Math.min(h * 0.5, sw / 2.39);
      const sx = (w - sw) / 2;
      const sy = h * (w < 640 ? 0.14 : 0.1);
      return { sx, sy, sw, sh };
    };

    const drawMotif = (t: number, sx: number, sy: number, sw: number, sh: number, fade: number) => {
      const { ground, ink, accent, motif } = palette;
      ctx.save();
      ctx.beginPath();
      ctx.rect(sx, sy, sw, sh);
      ctx.clip();
      ctx.fillStyle = ground;
      ctx.fillRect(sx, sy, sw, sh);
      ctx.globalAlpha = fade;
      const cx = sx + sw / 2;
      const cy = sy + sh / 2;
      const u = Math.min(sw, sh);
      switch (motif) {
        case "circle": {
          const y = cy + Math.sin(t / 5200) * sh * 0.08;
          ctx.fillStyle = accent;
          ctx.beginPath();
          ctx.arc(cx - sw * 0.08, y, u * 0.34, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = ink;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(
            cx + sw * 0.04 + Math.cos(t / 7000) * sw * 0.03,
            y - sh * 0.08,
            u * 0.34,
            0,
            Math.PI * 2,
          );
          ctx.stroke();
          break;
        }
        case "horizon": {
          const hy = sy + sh * 0.6;
          ctx.fillStyle = accent;
          ctx.beginPath();
          ctx.arc(cx, hy + sh * 0.12 - ((t / 90) % (sh * 0.4)) * 0.2, u * 0.26, Math.PI, 0);
          ctx.fill();
          ctx.fillStyle = ground;
          ctx.fillRect(sx, hy, sw, sh);
          ctx.strokeStyle = ink;
          for (let i = 0; i < 12; i++) {
            const p = ((i + ((t / 1400) % 1)) / 12) ** 2;
            ctx.globalAlpha = fade * (0.15 + p * 0.7);
            ctx.lineWidth = 0.6 + p;
            ctx.beginPath();
            ctx.moveTo(sx, hy + p * sh * 0.4);
            ctx.lineTo(sx + sw, hy + p * sh * 0.4);
            ctx.stroke();
          }
          break;
        }
        case "grid": {
          const n = 9;
          const cell = sw / n;
          ctx.strokeStyle = ink;
          ctx.globalAlpha = fade * 0.35;
          ctx.lineWidth = 0.6;
          for (let i = 0; i <= n; i++) {
            ctx.beginPath();
            ctx.moveTo(sx + i * cell, sy);
            ctx.lineTo(sx + i * cell, sy + sh);
            ctx.stroke();
          }
          for (let j = 0; j * cell <= sh; j++) {
            ctx.beginPath();
            ctx.moveTo(sx, sy + j * cell);
            ctx.lineTo(sx + sw, sy + j * cell);
            ctx.stroke();
          }
          const k = Math.floor(t / 900);
          ctx.globalAlpha = fade;
          ctx.fillStyle = accent;
          ctx.fillRect(
            sx + (k % n) * cell + 1,
            sy + (Math.floor(k / n) % Math.max(1, Math.floor(sh / cell))) * cell + 1,
            cell - 2,
            cell - 2,
          );
          break;
        }
        case "figure": {
          const x = sx + ((t / 60) % (sw + 80)) - 40;
          const base = sy + sh * 0.82;
          ctx.fillStyle = accent;
          ctx.fillRect(sx, base, sw, sh);
          ctx.fillStyle = ink;
          ctx.beginPath();
          ctx.arc(x, base - sh * 0.42, sh * 0.06, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillRect(x - sh * 0.055, base - sh * 0.34, sh * 0.11, sh * 0.34);
          break;
        }
        case "stripes": {
          const gap = sw / 10;
          const off = (t / 40) % (gap * 2);
          ctx.fillStyle = accent;
          for (let x = -sh - gap * 2; x < sw + sh; x += gap * 2) {
            ctx.beginPath();
            ctx.moveTo(sx + x + off, sy + sh);
            ctx.lineTo(sx + x + off + gap * 0.5, sy + sh);
            ctx.lineTo(sx + x + off + gap * 0.5 + sh, sy);
            ctx.lineTo(sx + x + off + sh, sy);
            ctx.fill();
          }
          break;
        }
        case "stack": {
          const rows = 6;
          for (let i = 0; i < rows; i++) {
            const p = Math.min(1, Math.max(0, ((t / 2200 - i * 0.15) % 3) * 1.4));
            ctx.fillStyle = i % 2 ? accent : ink;
            ctx.globalAlpha = fade * (i % 2 ? 1 : 0.85);
            ctx.fillRect(sx + sw * 0.12, sy + sh * (0.14 + i * 0.12), sw * 0.76 * p, sh * 0.07);
          }
          break;
        }
        case "orbit": {
          ctx.fillStyle = accent;
          ctx.beginPath();
          ctx.arc(cx, cy, u * 0.18, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = ink;
          ctx.globalAlpha = fade * 0.5;
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.ellipse(cx, cy, u * 0.62, u * 0.2, -0.2, 0, Math.PI * 2);
          ctx.stroke();
          const a = t / 2400;
          ctx.globalAlpha = fade;
          ctx.fillStyle = ink;
          ctx.beginPath();
          ctx.arc(
            cx + Math.cos(a) * u * 0.62 * Math.cos(-0.2) - Math.sin(a) * u * 0.2 * Math.sin(-0.2),
            cy + Math.cos(a) * u * 0.62 * Math.sin(-0.2) + Math.sin(a) * u * 0.2 * Math.cos(-0.2),
            u * 0.035,
            0,
            Math.PI * 2,
          );
          ctx.fill();
          break;
        }
        case "window": {
          const cols = 8;
          const rows = 3;
          const cw = sw / (cols + 2);
          const ch = sh / (rows + 2);
          for (let i = 0; i < cols * rows; i++) {
            const on = (windows[i % windows.length] * 9 + t / 1800) % 3 < 1.4;
            ctx.fillStyle = on ? accent : ink;
            ctx.globalAlpha = fade * (on ? 1 : 0.18);
            ctx.fillRect(
              sx + cw * (1 + (i % cols)) + 3,
              sy + ch * (1 + Math.floor(i / cols)) + 3,
              cw - 6,
              ch - 6,
            );
          }
          break;
        }
      }
      ctx.restore();
    };

    const drawTeaser = (ms: number, sx: number, sy: number, sw: number, sh: number) => {
      if (!teaser) return;
      const { lines, title, sub } = teaser;
      const per = (TEASER_MS - 6000) / Math.max(1, lines.length);
      ctx.save();
      ctx.beginPath();
      ctx.rect(sx, sy, sw, sh);
      ctx.clip();
      ctx.fillStyle = "#0e0d0c";
      ctx.fillRect(sx, sy, sw, sh);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const cx = sx + sw / 2;
      const cy = sy + sh / 2;
      if (ms < 1500) {
        const n = 3 - Math.floor(ms / 500);
        ctx.strokeStyle = "rgba(242,239,233,.5)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(cx, cy, sh * 0.32, 0, Math.PI * 2);
        ctx.moveTo(sx, cy);
        ctx.lineTo(sx + sw, cy);
        ctx.moveTo(cx, sy);
        ctx.lineTo(cx, sy + sh);
        ctx.stroke();
        ctx.fillStyle = "rgba(26,25,23,1)";
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, sh * 0.3, -Math.PI / 2, -Math.PI / 2 + ((ms % 500) / 500) * Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#f2efe9";
        ctx.font = `${sh * 0.42}px ${display}`;
        ctx.fillText(String(n), cx, cy + sh * 0.02);
      } else if (ms < 1500 + per * lines.length) {
        const i = Math.floor((ms - 1500) / per);
        const local = (ms - 1500 - i * per) / per;
        ctx.globalAlpha = Math.min(1, local * 5, (1 - local) * 5);
        ctx.fillStyle = "#f2efe9";
        ctx.font = `italic ${Math.min(sh * 0.16, (sw / Math.max(10, lines[i].length)) * 1.5)}px ${display}`;
        ctx.fillText(lines[i], cx, cy);
      } else {
        const local = (ms - 1500 - per * lines.length) / 4500;
        ctx.fillStyle = palette.ground;
        ctx.globalAlpha = Math.min(1, local * 4);
        ctx.fillRect(sx, sy, sw, sh);
        ctx.fillStyle = palette.ink;
        ctx.font = `${Math.min(sh * 0.3, (sw / Math.max(6, title.length)) * 1.6)}px ${display}`;
        ctx.fillText(title, cx, cy - sh * 0.04);
        ctx.font = `${Math.max(9, sh * 0.055)}px ${mono}`;
        ctx.globalAlpha = Math.min(1, Math.max(0, local * 4 - 1));
        ctx.fillText(sub.toUpperCase(), cx, cy + sh * 0.22);
      }
      ctx.restore();
    };

    const start = performance.now();
    const draw = (now: number) => {
      const t = now - start;
      const { sx, sy, sw, sh } = geom();
      ctx.fillStyle = "#0e0d0c";
      ctx.fillRect(0, 0, w, h);

      const teaserMs = teaser ? t : -1;
      if (teaser && teaserMs >= TEASER_MS) endRef.current?.();
      if (teaser && teaserMs >= 0 && teaserMs < TEASER_MS) drawTeaser(teaserMs, sx, sy, sw, sh);
      else drawMotif(t, sx, sy, sw, sh, 1);

      const flick = still
        ? 0.055
        : 0.05 + Math.sin(t / 37) * 0.006 + (Math.floor(t / 41) % 7 === 0 ? -0.012 : 0);
      const beam = sw * 0.36;
      ctx.fillStyle = `rgba(255,247,230,${flick})`;
      ctx.beginPath();
      ctx.moveTo(w / 2 - beam, 0);
      ctx.lineTo(w / 2 + beam, 0);
      ctx.lineTo(sx + sw, sy);
      ctx.lineTo(sx + sw, sy + sh);
      ctx.lineTo(sx, sy + sh);
      ctx.lineTo(sx, sy);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = `rgba(255,247,230,${flick * 0.9})`;
      ctx.lineWidth = 1;
      for (let k = 0; k < 7; k++) {
        const f = (k + 0.5) / 7;
        ctx.beginPath();
        ctx.moveTo(w / 2 - beam + f * beam * 2, 0);
        ctx.lineTo(sx + f * sw, sy + sh * (0.2 + (0.6 * ((k * 5) % 7)) / 7));
        ctx.stroke();
      }

      for (const d of dust) {
        if (!still) {
          d.u = (d.u + d.vx + 1) % 1;
          d.v = (d.v + d.vy + 1) % 1;
        }
        const y = d.v * (sy + sh * 0.9);
        const k = Math.min(1, y / sy);
        const half = beam + (sw / 2 - beam) * k;
        const x = w / 2 + (d.u - 0.5) * 2 * half;
        ctx.fillStyle = `rgba(255,247,230,${d.a * (1 - k * 0.4)})`;
        ctx.fillRect(x, y, d.s, d.s);
      }

      ctx.fillStyle = "#c8231b";
      const ex = w * 0.035;
      const ey = h * 0.34;
      const ew = Math.max(22, w * 0.024);
      ctx.fillRect(ex, ey, ew, ew * 0.42);
      ctx.fillStyle = "#fff";
      ctx.font = `600 ${ew * 0.22}px ${mono}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("EXIT", ex + ew / 2, ey + ew * 0.22);

      seats.forEach((row, ri) => {
        const depth = 3 - ri;
        const seatW = (w / row.length) * 0.82;
        const top = h - depth * h * 0.07;
        const seatH = h * (0.05 + ri * 0.015);
        ctx.fillStyle = ri === 2 ? "#151412" : ri === 1 ? "#1a1917" : "#1f1e1b";
        row.forEach((head, i) => {
          const x =
            (i + 0.5) * (w / row.length) -
            seatW / 2 +
            (ri % 2) * (w / row.length / 2) -
            w / row.length / 4;
          ctx.beginPath();
          ctx.roundRect(x, top, seatW, seatH + h * 0.2, [seatW * 0.22, seatW * 0.22, 0, 0]);
          ctx.fill();
          if (head) {
            ctx.fillStyle = "#0a0a09";
            ctx.beginPath();
            ctx.ellipse(
              x + seatW / 2,
              top - seatH * 0.18,
              seatW * 0.2,
              seatW * 0.24,
              0,
              0,
              Math.PI * 2,
            );
            ctx.fill();
            ctx.fillStyle = ri === 2 ? "#151412" : ri === 1 ? "#1a1917" : "#1f1e1b";
          }
        });
      });

      if (!still && Math.floor(t / 83) % 11 === 0) {
        ctx.fillStyle = "rgba(242,239,233,.08)";
        ctx.fillRect(((t * 7) % w) | 0, 0, 1, h);
      }
    };

    let raf = 0;
    let last = 0;
    let visible = true;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (!visible || now - last < 1000 / FPS) return;
      last = now;
      draw(now);
    };
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
    io.observe(canvas);
    const ro = new ResizeObserver(() => {
      fit();
      draw(still && !teaser ? start + 4000 : performance.now());
    });
    ro.observe(canvas);
    if (still && !teaser) draw(start + 4000);
    else raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
    };
  }, [palette, still, teaser]);

  return (
    <canvas
      ref={ref}
      role="img"
      aria-label={label}
      className={cn("block h-full w-full", className)}
    />
  );
}
