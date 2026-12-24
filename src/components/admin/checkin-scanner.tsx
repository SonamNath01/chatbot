"use client";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useStillCut } from "@/components/ui/use-reduced-motion";
import { spring } from "@/lib/motion";
import { fmtIST } from "@/lib/time";
import { Btn, cx, inputClass } from "./ui";

interface Booking {
  id: string;
  code: string;
  film: string;
  cinema: string;
  screen: string;
  startsAt: string;
  seats: string[];
  count: number;
  name: string | null;
  checkedInAt: string | null;
  express?: boolean;
}
interface Result {
  result: "admitted" | "already" | "refused";
  message: string;
  booking: Booking | null;
}
type Admission = Booking & { at: string };
type Camera = "idle" | "starting" | "scanning" | "unsupported" | "denied" | "error";

interface Detector {
  detect(source: HTMLVideoElement): Promise<{ rawValue: string }[]>;
}
declare global {
  interface Window {
    BarcodeDetector?: new (opts: { formats: string[] }) => Detector;
  }
}

const STORE = "ivl:checkin";
const readLog = () => sessionStorage.getItem(STORE) ?? "[]";
function subscribeLog(fn: () => void) {
  window.addEventListener("ivl:checkin", fn);
  return () => window.removeEventListener("ivl:checkin", fn);
}
function addToLog(a: Admission) {
  const list = JSON.parse(readLog()) as Admission[];
  sessionStorage.setItem(STORE, JSON.stringify([a, ...list].slice(0, 200)));
  window.dispatchEvent(new Event("ivl:checkin"));
}
const TONE = {
  admitted: { box: "border-go bg-go text-white", label: "Admit" },
  already: { box: "border-caution bg-caution text-white", label: "Already in" },
  refused: { box: "border-coral bg-coral text-[#200a04]", label: "Stop" },
} as const;

export function CheckinScanner() {
  const still = useStillCut();
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const busy = useRef(false);
  const last = useRef<{ code: string; at: number } | null>(null);
  const [camera, setCamera] = useState<Camera>("idle");
  const [result, setResult] = useState<Result | null>(null);
  const [checking, setChecking] = useState(false);
  const [manual, setManual] = useState("");
  const raw = useSyncExternalStore(subscribeLog, readLog, () => "[]");
  const log = useMemo(() => {
    try {
      const today = fmtIST(new Date(), "yyyy-MM-dd");
      return (JSON.parse(raw) as Admission[]).filter((a) => fmtIST(a.at, "yyyy-MM-dd") === today);
    } catch {
      return [];
    }
  }, [raw]);

  const check = useCallback(async (code: string) => {
    if (busy.current) return;
    busy.current = true;
    setChecking(true);
    try {
      const res = await fetch("/api/admin/check-in", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const data = (await res.json()) as Result | { error: { message: string } };
      const r: Result =
        "result" in data ? data : { result: "refused", message: data.error.message, booking: null };
      setResult(r);
      navigator.vibrate?.(r.result === "admitted" ? 70 : [90, 60, 90]);
      if (r.result === "admitted" && r.booking)
        addToLog({ ...r.booking, at: new Date().toISOString() });
      if (r.result === "admitted") setManual("");
    } catch {
      setResult({
        result: "refused",
        message: "No connection. Check the Wi-Fi and scan again.",
        booking: null,
      });
    } finally {
      busy.current = false;
      setChecking(false);
    }
  }, []);

  const stop = useCallback(() => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  }, []);

  const start = async () => {
    if (!window.BarcodeDetector || !navigator.mediaDevices?.getUserMedia)
      return setCamera("unsupported");
    setCamera("starting");
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      video.current!.srcObject = stream.current;
      await video.current!.play();
      setCamera("scanning");
    } catch (e) {
      stop();
      setCamera(
        e instanceof DOMException && (e.name === "NotAllowedError" || e.name === "SecurityError")
          ? "denied"
          : "error",
      );
    }
  };

  useEffect(() => {
    if (camera !== "scanning" || !window.BarcodeDetector) return;
    const detector = new window.BarcodeDetector({ formats: ["qr_code"] });
    let alive = true;
    const tick = async () => {
      if (!alive) return;
      if (!busy.current && video.current && video.current.readyState >= 2) {
        const codes = await detector.detect(video.current).catch(() => []);
        const raw = codes[0]?.rawValue;
        const now = Date.now();
        if (raw && !(last.current?.code === raw && now - last.current.at < 6000)) {
          last.current = { code: raw, at: now };
          await check(raw);
        }
      }
      setTimeout(tick, 220);
    };
    tick();
    return () => {
      alive = false;
    };
  }, [camera, check]);

  useEffect(() => stop, [stop]);

  useEffect(() => {
    if (!result) return;
    const t = setTimeout(() => setResult(null), result.result === "admitted" ? 3500 : 7000);
    return () => clearTimeout(t);
  }, [result]);

  const guests = log.reduce((n, a) => n + a.count, 0);

  return (
    <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,560px)_minmax(0,1fr)] lg:items-start">
      <div className="flex flex-col gap-4">
        <div className="bg-house text-house-ink relative aspect-[4/5] overflow-hidden sm:aspect-[4/3]">
          <video
            ref={video}
            muted
            playsInline
            aria-label="Camera preview"
            className={cx(
              "absolute inset-0 size-full object-cover",
              camera !== "scanning" && "invisible",
            )}
          />
          <Viewfinder active={camera === "scanning"} still={still} />
          {camera !== "scanning" && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-8 text-center">
              <p className="font-display text-[30px] leading-tight">{CAMERA_COPY[camera].title}</p>
              <p className="text-house-ink-3 max-w-xs text-[14px]">{CAMERA_COPY[camera].body}</p>
              {(camera === "idle" || camera === "error" || camera === "denied") && (
                <button
                  type="button"
                  onClick={start}
                  className="bg-house-ink text-house focus-visible:outline-house-ink mt-2 inline-flex min-h-12 items-center gap-3 rounded-xs px-6 text-[15px] font-medium transition-transform hover:bg-white active:scale-[0.98]"
                >
                  <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden>
                    <path
                      d="M1 5V1h4M13 1h4v4M17 13v4h-4M5 17H1v-4"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.5"
                    />
                    <rect x="6" y="6" width="6" height="6" fill="currentColor" />
                  </svg>
                  {camera === "idle" ? "Start scanning" : "Try the camera again"}
                </button>
              )}
              {camera === "starting" && (
                <span className="micro text-house-ink-3 animate-pulse">Opening camera</span>
              )}
            </div>
          )}
          {camera === "scanning" && (
            <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-3 p-4">
              <span className="micro text-house-ink flex items-center gap-2">
                <span
                  className={cx(
                    "size-2 rounded-full",
                    checking ? "bg-caution" : "bg-exit",
                    !still && "animate-pulse",
                  )}
                  aria-hidden
                />
                {checking ? "Checking" : "Live · point at the QR"}
              </span>
              <button
                type="button"
                onClick={() => {
                  stop();
                  setCamera("idle");
                }}
                className="micro text-house-ink-3 hover:text-house-ink min-h-10 px-2 underline underline-offset-4"
              >
                Stop
              </button>
            </div>
          )}
          <AnimatePresence>
            {result && (
              <ResultCard
                key={`${result.booking?.id}-${result.result}-${result.message}`}
                r={result}
                still={still}
                onClose={() => setResult(null)}
              />
            )}
          </AnimatePresence>
        </div>

        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (manual.trim()) check(manual.trim());
          }}
        >
          <label htmlFor="ci-code" className="micro text-ink-2">
            Or type the booking code
          </label>
          <div className="flex gap-2">
            <input
              id="ci-code"
              value={manual}
              onChange={(e) => setManual(e.target.value)}
              placeholder="IV7K3QPA"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              enterKeyHint="go"
              className={cx(
                inputClass,
                "min-h-12 font-mono text-[18px] tracking-[0.14em] uppercase placeholder:tracking-[0.14em]",
              )}
            />
            <Btn
              type="submit"
              variant="primary"
              className="min-h-12 px-6"
              disabled={checking || manual.trim().length < 4}
            >
              {checking ? "…" : "Admit"}
            </Btn>
          </div>
          {!result && checking && (
            <p className="micro text-ink-3" role="status">
              Checking the ticket
            </p>
          )}
        </form>
        <p aria-live="assertive" className="sr-only">
          {result
            ? `${TONE[result.result].label}${result.booking ? ` ${result.booking.count}` : ""}. ${result.message}`
            : ""}
        </p>
      </div>

      <section aria-labelledby="ci-log" className="border-rule border">
        <div className="border-rule flex items-baseline justify-between gap-3 border-b px-4 py-3">
          <h2 id="ci-log" className="text-[15px] font-semibold">
            This shift
          </h2>
          <span className="micro text-ink-3 tabular-nums">
            {log.length} tickets · {guests} guests
          </span>
        </div>
        {log.length === 0 ? (
          <p className="text-ink-3 px-4 py-10 text-center text-[14px]">
            Admissions from this device show up here.
          </p>
        ) : (
          <ol className="divide-rule divide-y">
            {log.slice(0, 40).map((a) => (
              <li
                key={`${a.id}-${a.at}`}
                className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-baseline gap-x-4 px-4 py-3"
              >
                <span className="text-ink-3 font-mono text-[12px] tabular-nums">
                  {fmtIST(a.at, "HH:mm")}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[14px]">{a.film}</span>
                  <span className="text-ink-3 block truncate font-mono text-[12px]">
                    {a.code} · {a.screen} · {a.seats.join(" ")}
                  </span>
                </span>
                <span className="font-mono text-[15px] tabular-nums">×{a.count}</span>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}

const CAMERA_COPY: Record<Exclude<Camera, "scanning">, { title: string; body: string }> = {
  idle: {
    title: "Doors open.",
    body: "Scan each guest's ticket QR. Valid tickets are admitted straight away.",
  },
  starting: { title: "Lights up…", body: "Allow camera access if your phone asks." },
  unsupported: {
    title: "No scanner here.",
    body: "This browser can't read QR codes. Use Chrome on Android, or type the booking code below.",
  },
  denied: {
    title: "Camera blocked.",
    body: "Allow camera access for this site in your browser settings, or type the booking code below.",
  },
  error: {
    title: "Camera didn't start.",
    body: "Another app may be using it. Close it and try again, or type the code below.",
  },
};

function Viewfinder({ active, still }: { active: boolean; still: boolean }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-0 size-full"
    >
      <path
        d="M0 0H100V100H0Z M22 26V74H78V26Z"
        fillRule="evenodd"
        fill="#0E0D0C"
        fillOpacity={active ? 0.45 : 0}
      />
      <g
        fill="none"
        stroke="#FFF7E6"
        strokeWidth="0.8"
        vectorEffect="non-scaling-stroke"
        opacity={active ? 1 : 0.25}
      >
        <path
          d="M22 34V26H30M70 26H78V34M78 66V74H70M30 74H22V66"
          strokeWidth="2.5"
          vectorEffect="non-scaling-stroke"
        />
        {active && <path d="M50 46V54M46 50H54" />}
      </g>
      {active && !still && (
        <rect x="23" width="54" height="0.35" fill="#C8231B">
          <animate attributeName="y" values="27;73;27" dur="2.4s" repeatCount="indefinite" />
        </rect>
      )}
    </svg>
  );
}

function ResultCard({ r, still, onClose }: { r: Result; still: boolean; onClose: () => void }) {
  const t = TONE[r.result];
  const b = r.booking;
  return (
    <motion.button
      type="button"
      onClick={onClose}
      aria-label="Dismiss and scan the next ticket"
      initial={still ? { opacity: 0 } : { opacity: 0, y: 40 }}
      animate={{ opacity: 1, y: 0 }}
      exit={still ? { opacity: 0 } : { opacity: 0, y: 24 }}
      transition={still ? { duration: 0.12 } : spring.panel}
      className={cx(
        "absolute inset-x-0 bottom-0 flex flex-col gap-3 border-t-4 p-5 text-left sm:p-6",
        t.box,
      )}
    >
      <span className="flex items-baseline justify-between gap-4">
        <span className="font-display text-[56px] leading-[0.9] sm:text-[72px]">
          {t.label}
          {b && r.result === "admitted" ? (
            <span className="ml-3 font-mono text-[0.8em] tabular-nums">{b.count}</span>
          ) : null}
        </span>
        {b && (
          <span className="micro opacity-80">
            {b.express && r.result === "admitted" ? "Express lane · " : ""}
            {b.code}
          </span>
        )}
      </span>
      {b && r.result !== "refused" && (
        <span className="font-mono text-[22px] leading-tight font-medium tracking-tight tabular-nums">
          {b.seats.join("  ")}
        </span>
      )}
      {b && (
        <span className="text-[14px] opacity-90">
          {b.film} · {b.screen} ·{" "}
          <span className="font-mono tabular-nums">{fmtIST(b.startsAt, "h:mm a")}</span>
        </span>
      )}
      <span className="border-t border-white/30 pt-3 text-[15px] font-medium">{r.message}</span>
      <span className="micro opacity-75">Tap to scan the next ticket</span>
    </motion.button>
  );
}
