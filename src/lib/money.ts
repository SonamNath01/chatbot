export const rupees = (paise: number) => paise / 100;
export const paise = (rupees: number) => Math.round(rupees * 100);

const fmt = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2, minimumFractionDigits: 0 });
const fmtWhole = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });

export function formatINR(p: number, opts: { whole?: boolean } = {}) {
  const r = p / 100;
  return opts.whole || Number.isInteger(r) ? fmtWhole.format(Math.round(r)) : fmt.format(r);
}
