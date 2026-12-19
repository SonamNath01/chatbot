"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { toast, Toaster } from "@/components/ui/toast";
import { chime, desktopNotify } from "./alerts";
import { ROLE_LABEL, type NavItem } from "@/lib/admin/nav";
import { cx } from "./ui";

interface Props {
  nav: { group: string; items: NavItem[] }[];
  staff: { name: string; role: string; cinema: string | null };
  children: ReactNode;
}

export function AdminShell({ nav, staff, children }: Props) {
  const pathname = usePathname();
  const [openAt, setOpenAt] = useState<string | null>(null);
  const open = openAt === pathname;
  const setOpen = (fn: (v: boolean) => boolean) => setOpenAt(fn(open) ? pathname : null);
  const [waiting, setWaiting] = useState(0);

  const router = useRouter();
  const hasInbox = nav.some((g) => g.items.some((i) => i.key === "inbox"));
  useEffect(() => {
    if (!hasInbox) return;
    let alive = true;
    let seeded = false;
    const alerted = new Set<string>();
    const alert = (id: string) => {
      chime();
      toast({
        title: "A customer is waiting",
        body: "Someone asked for the box office.",
        tone: "live",
        action: { label: "Open", onClick: () => router.push(`/admin/inbox?c=${id}`) },
      });
      desktopNotify("A customer is waiting", "Someone asked Maxi for the box office.", () =>
        router.push(`/admin/inbox?c=${id}`),
      );
    };
    const load = () =>
      fetch("/api/admin/inbox/count")
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { waiting?: number; forYou?: string[] } | null) => {
          if (!alive || !d) return;
          setWaiting(d.waiting ?? 0);
          const fresh = (d.forYou ?? []).filter((id) => !alerted.has(id));
          fresh.forEach((id) => alerted.add(id));
          if (seeded && fresh.length) alert(fresh[0]);
          seeded = true;
        })
        .catch(() => {});
    load();
    const t = setInterval(load, 30000);
    const es = new EventSource("/api/admin/inbox/stream");
    es.onmessage = (m) => {
      if ((JSON.parse(m.data) as { type: string }).type === "inbox") load();
    };
    return () => {
      alive = false;
      clearInterval(t);
      es.close();
    };
  }, [hasInbox, router]);

  const isActive = (href: string) =>
    href === "/admin"
      ? pathname === "/admin"
      : pathname === href || pathname.startsWith(`${href}/`);

  const navList = (
    <nav aria-label="Admin" className="flex flex-col gap-6">
      {nav.map((g) => (
        <div key={g.group}>
          <p className="micro text-ink-3 px-3 pb-2">{g.group}</p>
          <ul className="flex flex-col">
            {g.items.map((i) => {
              const active = isActive(i.href);
              return (
                <li key={i.href}>
                  <Link
                    href={i.href}
                    aria-current={active ? "page" : undefined}
                    className={cx(
                      "relative flex min-h-9 items-center justify-between gap-2 px-3 text-[14px] transition-colors",
                      active
                        ? "bg-paper-3 text-ink font-medium"
                        : "text-ink-2 hover:bg-paper-2 hover:text-ink",
                    )}
                  >
                    {active && (
                      <span aria-hidden className="bg-exit absolute inset-y-1.5 left-0 w-[2px]" />
                    )}
                    {i.label}
                    {i.key === "inbox" && waiting > 0 && (
                      <span
                        className="bg-exit inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 font-mono text-[11px] text-white tabular-nums"
                        aria-label={`${waiting} waiting`}
                      >
                        {waiting}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );

  return (
    <div className="bg-paper text-ink min-h-dvh">
      <a
        href="#admin-main"
        className="focus:bg-ink focus:text-paper sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-3 focus:py-2"
      >
        Skip to content
      </a>
      <header className="border-rule bg-paper sticky top-0 z-30 flex h-14 items-center justify-between border-b px-4 lg:hidden">
        <Wordmark />
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls="admin-mobile-nav"
          className="inline-flex min-h-10 items-center gap-2 px-2 text-[14px]"
        >
          <span className="micro">{open ? "Close" : "Menu"}</span>
          <svg width="18" height="12" viewBox="0 0 18 12" aria-hidden>
            <path
              d={open ? "M3 1l12 10M15 1L3 11" : "M0 1h18M0 6h18M0 11h18"}
              stroke="currentColor"
              strokeWidth="1.4"
            />
          </svg>
          {waiting > 0 && !open && <span className="bg-exit size-2 rounded-full" aria-hidden />}
        </button>
      </header>
      {open && (
        <div
          id="admin-mobile-nav"
          className="border-rule bg-paper fixed inset-x-0 top-14 bottom-0 z-20 overflow-y-auto border-t px-3 py-6 lg:hidden"
        >
          {navList}
          <Account staff={staff} />
        </div>
      )}
      <div className="lg:grid lg:grid-cols-[248px_minmax(0,1fr)]">
        <aside className="border-rule sticky top-0 hidden h-dvh flex-col justify-between overflow-y-auto border-r px-3 py-6 lg:flex">
          <div className="flex flex-col gap-8">
            <div className="px-3">
              <Wordmark />
            </div>
            {navList}
          </div>
          <Account staff={staff} />
        </aside>
        <main id="admin-main" className="min-w-0 px-4 py-6 md:px-8 md:py-8 xl:px-12">
          {children}
        </main>
      </div>
      <Toaster />
    </div>
  );
}

function Wordmark() {
  return (
    <Link href="/admin" className="flex items-baseline gap-2" aria-label="Max Cinema admin home">
      <span className="font-display text-[24px] leading-none font-bold tracking-[-0.03em]">
        Max Cinema
      </span>
      <span className="micro text-exit">Admin</span>
    </Link>
  );
}

function Account({ staff }: { staff: Props["staff"] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <div className="border-rule mt-8 border-t px-3 pt-4">
      <p className="text-[14px] font-medium">{staff.name}</p>
      <p className="micro text-ink-3 mt-1">
        {ROLE_LABEL[staff.role] ?? staff.role}
        {staff.cinema ? ` · ${staff.cinema}` : ""}
      </p>
      <Link
        href="/admin/two-step"
        className="text-ink-2 decoration-rule-strong hover:text-ink hover:decoration-ink mt-3 mr-4 inline-block text-[13px] underline underline-offset-4"
      >
        Two-step sign-in
      </Link>
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          const { authClient } = await import("@/lib/auth-client");
          await authClient.signOut();
          router.replace("/admin/sign-in");
          router.refresh();
        }}
        className="text-ink-2 decoration-rule-strong hover:text-ink hover:decoration-ink mt-3 text-[13px] underline underline-offset-4"
      >
        {busy ? "Signing out…" : "Sign out"}
      </button>
    </div>
  );
}
