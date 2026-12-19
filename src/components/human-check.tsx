"use client";
import { useEffect } from "react";
import { solveChallenge } from "@/lib/pow-client";

const g = globalThis as { __maxPow?: boolean };

/**
 * After too many seat holds, OTPs or complaints from one network, the server answers 428 with a
 * small proof-of-work puzzle. This solves it in the browser and retries once, so real guests never
 * see it and bots pay for every request. No third-party CAPTCHA.
 */
export function HumanCheck() {
  useEffect(() => {
    if (g.__maxPow) return;
    g.__maxPow = true;
    const original = window.fetch.bind(window);
    window.fetch = async (input, init) => {
      const res = await original(input, init);
      if (res.status !== 428) return res;
      const body = (await res
        .clone()
        .json()
        .catch(() => null)) as {
        error?: { code?: string; challenge?: string };
      } | null;
      if (body?.error?.code !== "CHALLENGE" || !body.error.challenge) return res;
      const headers = new Headers(
        init?.headers ?? (input instanceof Request ? input.headers : undefined),
      );
      headers.set("x-human-proof", await solveChallenge(body.error.challenge));
      return original(input instanceof Request ? input.clone() : input, { ...init, headers });
    };
  }, []);
  return null;
}
