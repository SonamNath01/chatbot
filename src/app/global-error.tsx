"use client";
import { useEffect } from "react";
import { fontVariables } from "@/app/fonts";
import { Snapped } from "@/components/site/states";
import { reportClientError } from "@/components/site/telemetry";
import "./globals.css";

export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => reportClientError(error), [error]);
  return (
    <html lang="en" className={fontVariables}>
      <body>
        <title>Max Cinema</title>
        <Snapped retry={retry} />
      </body>
    </html>
  );
}
