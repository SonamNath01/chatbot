"use client";
import { useEffect } from "react";

const hsl = (r: number, g: number, b: number) => {
  [r, g, b] = [r / 255, g / 255, b / 255];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h =
    max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s];
};

/** Samples the backdrop's dominant hue and tints the page with it (`--spill`), so the film lights the room. */
export function Spill({ src }: { src: string }) {
  useEffect(() => {
    const root = document.documentElement;
    const img = new Image();
    img.src = `/_next/image?url=${encodeURIComponent(src)}&w=32&q=50`;
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = 12;
      c.height = 7;
      const x = c.getContext("2d", { willReadFrequently: true });
      if (!x) return;
      x.drawImage(img, 0, 0, 12, 7);
      const d = x.getImageData(0, 0, 12, 7).data;
      let r = 0;
      let g = 0;
      let b = 0;
      let w = 0;
      for (let i = 0; i < d.length; i += 4) {
        const k =
          (Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) + 8) *
          (Math.max(d[i], d[i + 1], d[i + 2]) > 30 ? 1 : 0.2);
        r += d[i] * k;
        g += d[i + 1] * k;
        b += d[i + 2] * k;
        w += k;
      }
      const [h, s] = hsl(r / w, g / w, b / w);
      const sat = h > 185 && h < 300 ? Math.min(s, 0.1) : Math.min(s, 0.42);
      root.style.setProperty("--spill", `hsl(${h.toFixed(0)} ${(sat * 100).toFixed(0)}% 14%)`);
    };
    return () => {
      img.onload = null;
      root.style.removeProperty("--spill");
    };
  }, [src]);
  return null;
}
