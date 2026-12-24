/**
 * Multilingual, typo-tolerant matching. Folds Gujarati/Devanagari script to a rough Latin key and
 * normalises common Hinglish/Gujlish spellings ("pyar"→"pyaar", "dil"→"dil", "w"→"v").
 */
const DEVANAGARI: Record<string, string> = {
  अ: "a", आ: "aa", इ: "i", ई: "ee", उ: "u", ऊ: "oo", ए: "e", ऐ: "ai", ओ: "o", औ: "au", ऋ: "ri",
  क: "k", ख: "kh", ग: "g", घ: "gh", ङ: "n", च: "ch", छ: "chh", ज: "j", झ: "jh", ञ: "n", ट: "t", ठ: "th", ड: "d", ढ: "dh", ण: "n",
  त: "t", थ: "th", द: "d", ध: "dh", न: "n", प: "p", फ: "f", ब: "b", भ: "bh", म: "m", य: "y", र: "r", ल: "l", व: "v",
  श: "sh", ष: "sh", स: "s", ह: "h", "ा": "aa", "ि": "i", "ी": "ee", "ु": "u", "ू": "oo", "े": "e", "ै": "ai", "ो": "o", "ौ": "au",
  "ं": "n", "ँ": "n", "ः": "h", "्": "", "़": "", "ृ": "ri", ऑ: "o", "ॉ": "o", "ॅ": "e",
};
const GUJARATI: Record<string, string> = {
  અ: "a", આ: "aa", ઇ: "i", ઈ: "ee", ઉ: "u", ઊ: "oo", એ: "e", ઐ: "ai", ઓ: "o", ઔ: "au", ઋ: "ri",
  ક: "k", ખ: "kh", ગ: "g", ઘ: "gh", ઙ: "n", ચ: "ch", છ: "chh", જ: "j", ઝ: "jh", ઞ: "n", ટ: "t", ઠ: "th", ડ: "d", ઢ: "dh", ણ: "n",
  ત: "t", થ: "th", દ: "d", ધ: "dh", ન: "n", પ: "p", ફ: "f", બ: "b", ભ: "bh", મ: "m", ય: "y", ર: "r", લ: "l", ળ: "l", વ: "v",
  શ: "sh", ષ: "sh", સ: "s", હ: "h", "ા": "aa", "િ": "i", "ી": "ee", "ુ": "u", "ૂ": "oo", "ે": "e", "ૈ": "ai", "ો": "o", "ૌ": "au",
  "ં": "n", "ઁ": "n", "ઃ": "h", "્": "", "઼": "", "ૃ": "ri", ઑ: "o", "ૉ": "o", "ૅ": "e",
};
const CONSONANT = /[\u0915-\u0939\u0A95-\u0AB9]/;
const MATRA_OR_VIRAMA = /[\u093E-\u094D\u0ABE-\u0ACD\u0902\u0903\u0A82\u0A83]/;

export function transliterate(input: string) {
  let out = "";
  const chars = [...input];
  chars.forEach((c, i) => {
    const m = DEVANAGARI[c] ?? GUJARATI[c];
    if (m === undefined) {
      out += c;
      return;
    }
    out += m;
    const next = chars[i + 1];
    if (CONSONANT.test(c) && next && !MATRA_OR_VIRAMA.test(next) && (DEVANAGARI[next] !== undefined || GUJARATI[next] !== undefined)) out += "a";
  });
  return out;
}

export function foldKey(s: string) {
  return transliterate(s.normalize("NFC"))
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/w/g, "v")
    .replace(/ph/g, "f")
    .replace(/z/g, "j")
    .replace(/ee|ii/g, "i")
    .replace(/oo|uu/g, "u")
    .replace(/aa/g, "a")
    .replace(/(.)\1+/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

export function levenshtein(a: string, b: string) {
  if (a === b) return 0;
  const dp = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length];
}

/** Score 0..1 of how well `query` matches any of the `names`. */
export function matchScore(query: string, names: string[]) {
  const raw = query.normalize("NFC").trim().toLowerCase();
  if (raw && names.some((n) => n.normalize("NFC").trim().toLowerCase() === raw)) return 1;
  const q = foldKey(query);
  if (!q) return 0;
  let best = 0;
  for (const n of names) {
    const k = foldKey(n);
    if (!k) continue;
    if (k === q) return 1;
    if (k.startsWith(q)) best = Math.max(best, 0.92);
    else if (k.includes(q)) best = Math.max(best, 0.85);
    const words = k.split(" ");
    for (const w of words) {
      if (w.startsWith(q) && q.length >= 2) best = Math.max(best, 0.8);
      const d = levenshtein(q, w);
      const tol = q.length <= 4 ? 1 : q.length <= 8 ? 2 : 3;
      if (d <= tol) best = Math.max(best, 0.75 - d * 0.08);
    }
    const qWords = q.split(" ");
    if (qWords.length > 1 && qWords.every((qw) => words.some((w) => w.startsWith(qw) || levenshtein(qw, w) <= (qw.length <= 4 ? 1 : 2)))) best = Math.max(best, 0.7);
    const dAll = levenshtein(q, k);
    if (dAll <= Math.max(1, Math.floor(k.length / 4))) best = Math.max(best, 0.78 - dAll * 0.05);
  }
  return best;
}

export const SEARCH_THRESHOLD = 0.55;

type Searchable = { title: string; slug: string; titleLocal?: Record<string, string | undefined> | null; aliases?: string[] | null; genres: string[]; cast: { name: string }[] };

export function filmNames(f: Pick<Searchable, "title" | "titleLocal" | "aliases" | "slug">) {
  return [f.title, f.slug.replace(/-/g, " "), ...Object.values(f.titleLocal ?? {}), ...(f.aliases ?? [])].filter(Boolean) as string[];
}

/** The score `searchFilms` ranks by; client-safe so the films page can search instantly. */
export function filmScore(q: string, f: Searchable) {
  return Math.max(matchScore(q, filmNames(f)), matchScore(q, f.genres) * 0.6, matchScore(q, f.cast.map((c) => c.name)) * 0.7);
}
