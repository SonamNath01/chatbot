import type { Locale } from "./config";

/**
 * Messages live in src/messages/<namespace>/<locale>.ts. `en` is the source of truth and the
 * other locales are typed against it. Each agent owns its own namespace folder.
 */
type Loader<T> = Record<Locale, () => Promise<{ default: T }>>;

export function defineMessages<T>(loaders: Loader<T>) {
  return async (locale: Locale): Promise<T> => (await loaders[locale]()).default;
}

/** Simple `{name}` interpolation. */
export function fmt(template: string, vars: Record<string, string | number> = {}) {
  return template.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? String(vars[k]) : `{${k}}`));
}

export * from "./config";
