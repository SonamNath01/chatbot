/** Gift card codes look like MAXG-7K3Q-PA2D-XY9M: 12 random characters, about 60 bits. */
export function normaliseGiftCode(input?: string | null) {
  const raw = (input ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!/^MAXG[A-HJ-NP-Z2-9]{12}$/.test(raw)) return null;
  return `MAXG-${raw.slice(4, 8)}-${raw.slice(8, 12)}-${raw.slice(12)}`;
}

export const maskGiftCode = (code: string) => `••${code.slice(-4)}`;
