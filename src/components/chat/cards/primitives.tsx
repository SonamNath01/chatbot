"use client";

import Image from "next/image";
import type { ButtonHTMLAttributes, ReactNode } from "react";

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
