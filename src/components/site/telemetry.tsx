"use client";
import { usePathname } from "next/navigation";
import { useEffect } from "react";

const post = (url: string, body: object) =>
  fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    keepalive: true,
  }).catch(() => {});

/** Server errors already reach error_log with their digest, so only browser-side errors are sent. */
export function reportClientError(error: unknown) {
  if ((error as { digest?: string } | null)?.digest) return;
  const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  void post("/api/client-error", { message: message.slice(0, 500), path: location.pathname });
}

const UUID = /^[0-9a-f-]{36}$/i;

/** Funnel events (visit, showtimes, seat map, checkout) plus window error reporting. */
export function Telemetry() {
  const pathname = usePathname() ?? "";

  useEffect(() => {
    const onError = (e: ErrorEvent) => reportClientError(e.error ?? e.message);
    const onRejection = (e: PromiseRejectionEvent) => reportClientError(e.reason);
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);

  useEffect(() => {
    const [, , section, id, step] = pathname.split("/");
    if (!sessionStorage.getItem("mc-visit")) {
      sessionStorage.setItem("mc-visit", "1");
      void post("/api/track", { name: "visit", props: { path: pathname } });
    }
    if ((section === "movies" || section === "cinemas") && id)
      void post("/api/track", { name: "showtime_view", props: { [section]: id } });
    if (section === "book" && id && UUID.test(id) && (!step || step === "checkout"))
      void post("/api/track", { name: step ? "checkout_start" : "seat_map_view", showId: id });
  }, [pathname]);

  return null;
}
