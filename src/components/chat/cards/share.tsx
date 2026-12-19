"use client";

import { useChatCtx } from "../context";
import { fill } from "../format";
import { ShareIcon } from "../icons";
import { Copy } from "./primitives";

/** A shareable link: copy it, or open WhatsApp with a ready message. */
export function ShareLink({ url, text }: { url: string; text: string }) {
  const { t } = useChatCtx();
  return (
    <div className="c-share">
      <Copy value={url} label={fill(t.mx.copyWhat, { what: t.mx.link })}>
        <span className="truncate">{url.replace(/^https?:\/\//, "")}</span>
      </Copy>
      <a
        className="c-mini"
        href={`https://wa.me/?text=${encodeURIComponent(text)}`}
        target="_blank"
        rel="noopener noreferrer"
      >
        <ShareIcon />
        {t.mx.share}
      </a>
    </div>
  );
}
