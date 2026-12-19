import { cx } from "./ui";

const isObj = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const show = (v: unknown) =>
  v === undefined ? "—" : typeof v === "string" ? v : JSON.stringify(v, null, 1);

/** Before/after of one audit entry. Values render as text, never HTML. */
export function AuditDiff({ before, after }: { before: unknown; after: unknown }) {
  const b = isObj(before) ? before : before == null ? {} : { value: before };
  const a = isObj(after) ? after : after == null ? {} : { value: after };
  const keys = [...new Set([...Object.keys(b), ...Object.keys(a)])];
  const changed = keys.filter((k) => JSON.stringify(b[k]) !== JSON.stringify(a[k]));
  const created = before == null;
  const deleted = !created && after == null;
  return (
    <details className="group mt-1.5">
      <summary className="micro text-ink-3 hover:text-ink inline-flex min-h-7 cursor-pointer list-none items-center gap-2 transition-colors select-none [&::-webkit-details-marker]:hidden">
        <svg
          width="8"
          height="8"
          viewBox="0 0 8 8"
          aria-hidden
          className="transition-transform group-open:rotate-90"
        >
          <path d="M2 1l4 3-4 3z" fill="currentColor" />
        </svg>
        {created || deleted
          ? `${keys.length} ${keys.length === 1 ? "field" : "fields"} ${deleted ? "removed" : "recorded"}`
          : `${changed.length} ${changed.length === 1 ? "change" : "changes"}`}
      </summary>
      <div className="border-rule mt-2 overflow-x-auto border">
        <table className="[&_td]:border-rule [&_th]:text-ink-3 w-full min-w-[480px] border-collapse font-mono text-[12px] [&_td]:border-t [&_td]:px-3 [&_td]:py-1.5 [&_td]:align-top [&_th]:px-3 [&_th]:py-1.5 [&_th]:text-left [&_th]:font-normal [&_th]:tracking-[0.08em] [&_th]:uppercase">
          <thead className="bg-paper-2">
            <tr>
              <th className="w-[22%]">Field</th>
              {!created && <th>{deleted ? "Removed value" : "Before"}</th>}
              {!deleted && <th>{created ? "Value" : "After"}</th>}
            </tr>
          </thead>
          <tbody>
            {keys.map((k) => {
              const diff = !deleted && changed.includes(k);
              return (
                <tr key={k} className={cx(!diff && "text-ink-3")}>
                  <td className="break-all">
                    {diff && !created && (
                      <span
                        aria-hidden
                        className="bg-exit mr-1.5 inline-block size-1.5 rounded-full align-middle"
                      />
                    )}
                    {k}
                    {diff && !created && <span className="sr-only"> (changed)</span>}
                  </td>
                  {!created && (
                    <td
                      className={cx(
                        "break-all whitespace-pre-wrap",
                        diff && "bg-exit-wash/60 text-exit-ink decoration-exit/40 line-through",
                      )}
                    >
                      {show(b[k])}
                    </td>
                  )}
                  {!deleted && (
                    <td
                      className={cx(
                        "break-all whitespace-pre-wrap",
                        diff && !created && "bg-paper-2 text-ink",
                      )}
                    >
                      {show(a[k])}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </details>
  );
}
