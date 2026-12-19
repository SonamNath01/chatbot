"use client";
import { useEffect } from "react";

const THEME = { down: "#0e0d0c", up: "#ffffff" };

/** Dims the site to the auditorium while mounted (DESIGN.md §6.2). */
export function HouseLights({ state = "down" }: { state?: "down" | "up" }) {
  useEffect(() => {
    const html = document.documentElement;
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    html.dataset.house = state;
    meta?.setAttribute("content", THEME[state]);
    return () => {
      html.dataset.house = "up";
      meta?.setAttribute("content", THEME.up);
    };
  }, [state]);
  return null;
}

export function raiseHouseLights() {
  document.documentElement.dataset.house = "up";
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEME.up);
}
