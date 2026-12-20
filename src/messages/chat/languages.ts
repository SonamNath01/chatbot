import type { LangCode } from "@/lib/i18n/languages";
import en, { type ChatMessages } from "./en";

type DeepPartial<T> = {
  [K in keyof T]?: T[K] extends string[]
    ? string[]
    : T[K] extends object
      ? DeepPartial<T[K]>
      : T[K];
};
/** Chat UI strings for the extra languages. Typed partial so new English keys fall back instead of breaking the build. */
export type ChatPack = DeepPartial<ChatMessages>;

const LOADERS: Record<LangCode, () => Promise<{ default: ChatPack }>> = {
  en: () => import("./en"),
  hi: () => import("./hi"),
  gu: () => import("./gu"),
  mr: () => import("./mr"),
  ta: () => import("./ta"),
  te: () => import("./te"),
  kn: () => import("./kn"),
  ml: () => import("./ml"),
  bn: () => import("./bn"),
  pa: () => import("./pa"),
  or: () => import("./or"),
  ur: () => import("./ur"),
  as: () => import("./as"),
  brx: () => import("./brx"),
  doi: () => import("./doi"),
  ks: () => import("./ks"),
  kok: () => import("./kok"),
  mai: () => import("./mai"),
  mni: () => import("./mni"),
  ne: () => import("./ne"),
  sa: () => import("./sa"),
  sat: () => import("./sat"),
  sd: () => import("./sd"),
  ar: () => import("./ar"),
  fr: () => import("./fr"),
  de: () => import("./de"),
  es: () => import("./es"),
  pt: () => import("./pt"),
  ru: () => import("./ru"),
  ja: () => import("./ja"),
  zh: () => import("./zh"),
  ko: () => import("./ko"),
  si: () => import("./si"),
};

export function mergeDeep<T>(base: T, over: unknown): T {
  if (!over || typeof over !== "object" || Array.isArray(over)) return (over ?? base) as T;
  const out = { ...(base as object) } as Record<string, unknown>;
  for (const [k, v] of Object.entries(over)) if (v !== undefined) out[k] = mergeDeep(out[k], v);
  return out as T;
}

/** Chat UI strings for any chat language, client or server. Missing keys fall back to English. */
export async function loadChatMessages(code: LangCode): Promise<ChatMessages> {
  const load = LOADERS[code] ?? LOADERS.en;
  return mergeDeep(en, (await load()).default);
}
