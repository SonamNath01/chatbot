/** The tear line of a stub: notches cut from both edges and a dotted rule. `edge` is a serrated top edge. */
export function Perforation({
  edge,
  notch = "var(--color-house)",
}: {
  edge?: boolean;
  notch?: string;
}) {
  if (edge)
    return (
      <div
        aria-hidden
        className="-mt-[7px] h-[7px] bg-[radial-gradient(circle_at_50%_0,transparent_3.5px,var(--color-paper)_4px)] bg-[length:12px_7px] bg-repeat-x"
      />
    );
  return (
    <div aria-hidden className="relative h-0">
      <span
        className="absolute -top-[10px] -left-[10px] size-5 rounded-full"
        style={{ background: notch }}
      />
      <span
        className="absolute -top-[10px] -right-[10px] size-5 rounded-full"
        style={{ background: notch }}
      />
      <span className="border-rule-strong absolute inset-x-5 -top-px border-t-2 border-dotted" />
    </div>
  );
}
