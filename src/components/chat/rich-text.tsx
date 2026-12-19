import { Fragment, type ReactNode } from "react";

/** Minimal, safe inline formatting for assistant text: **bold**, *italic*, line breaks. */
export function RichText({ text }: { text: string }) {
  const paras = text.split(/\n{2,}/);
  return (
    <>
      {paras.map((p, i) => (
        <p key={i} className={i ? "mt-2" : undefined}>
          {p.split("\n").map((line, j) => (
            <Fragment key={j}>
              {j ? <br /> : null}
              {inline(line)}
            </Fragment>
          ))}
        </p>
      ))}
    </>
  );
}

function inline(s: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /\*\*([^*]+)\*\*|\*([^*]+)\*|`([^`]+)`/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) {
    if (m.index > last) out.push(s.slice(last, m.index));
    if (m[1]) out.push(<strong key={m.index} className="font-semibold">{m[1]}</strong>);
    else if (m[2]) out.push(<em key={m.index} className="font-display text-[1.12em] italic">{m[2]}</em>);
    else out.push(<code key={m.index} className="font-mono text-[0.92em]">{m[3]}</code>);
    last = m.index + m[0].length;
  }
  if (last < s.length) out.push(s.slice(last));
  return out;
}
