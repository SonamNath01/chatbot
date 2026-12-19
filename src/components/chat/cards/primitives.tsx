"use client";

import Image from "next/image";
import { useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { CheckIcon, CopyIcon } from "../icons";

export function CardShell({
  label,
  children,
  className = "",
}: {
  label?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`c-card ${className}`}>
      {label ? <div className="c-card-h">{label}</div> : null}
      {children}
    </div>
  );
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "danger" | "ghost";
};

export function Btn({ variant = "primary", className = "", ...rest }: BtnProps) {
  return (
    <button
      type="button"
      className={`c-btn ${variant === "primary" ? "" : variant} ${className}`}
      {...rest}
    />
  );
}

export function Row({ k, v }: { k: ReactNode; v: ReactNode }) {
  return (
    <div>
      <span>{k}</span>
      <span>{v}</span>
    </div>
  );
}

/** TMDB art through next/image; generated posters and backdrops are served as-is. */
export function Art({ src, sizes, alt = "" }: { src: string; sizes: string; alt?: string }) {
  return (
    <Image
      src={src}
      alt={alt}
      fill
      sizes={sizes}
      unoptimized={!src.startsWith("https://image.tmdb.org/")}
    />
  );
}

export const buzz = () => {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  navigator.vibrate?.(8);
};

/** Tap to copy: the value itself is the button, with a short "Copied" confirmation. */
export function Copy({
  value,
  label,
  children,
}: {
  value: string;
  label: string;
  children?: ReactNode;
}) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="c-copy"
      aria-label={label}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          buzz();
          setDone(true);
          setTimeout(() => setDone(false), 1600);
        } catch {}
      }}
    >
      {children === undefined ? value : children}
      <span className="c-copy-i" aria-live="polite">
        {done ? <CheckIcon /> : <CopyIcon />}
      </span>
    </button>
  );
}
