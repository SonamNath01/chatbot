"use client";

import { motion } from "motion/react";
import type { CardFilm } from "@/lib/types";
import { stagger } from "@/lib/motion";
import { useChatCtx } from "../context";
import { fill } from "../format";

export function FilmsCard({ films }: { films: CardFilm[] }) {
  const { t, chat, live } = useChatCtx();
  return (
    <div className="-mx-4 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
      <ul className="flex snap-x snap-mandatory gap-3" aria-label="Films">
        {films.map((f, i) => (
          <motion.li
            key={f.id}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: stagger(i), duration: 0.32 }}
            className="w-[150px] shrink-0 snap-start"
          >
            <div className="group relative aspect-[2/3] overflow-hidden border border-rule bg-paper-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={f.posterUrl} alt={`${f.title} poster`} loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" />
              <span className="micro absolute top-2 left-2 bg-paper px-1.5 py-0.5 text-ink">{f.certificate}</span>
            </div>
            <p className="mt-2 font-display text-[19px] leading-tight">{f.title}</p>
            <p className="micro mt-1 truncate text-ink-3">
              {f.languages.slice(0, 2).join(" · ")} · {Math.floor(f.runtimeMin / 60)}h {f.runtimeMin % 60}m
            </p>
            <div className="mt-2 flex gap-1.5">
              <button
                type="button"
                disabled={!live || chat.busy}
                onClick={() => chat.send({ message: fill("Book {title}", { title: f.title }), display: `${t.book}: ${f.title}`, action: { type: "select_film", payload: { filmId: f.id, slug: f.slug } } })}
                className="h-8 flex-1 rounded-xs bg-ink text-[13px] font-medium text-paper transition-colors hover:bg-ink-2 disabled:opacity-45"
              >
                {t.book}
              </button>
            </div>
          </motion.li>
        ))}
      </ul>
    </div>
  );
}
