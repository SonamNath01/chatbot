export type ApiResult<T> = {
  ok: boolean;
  status: number;
  json: T & { error?: { code?: string; message?: string } };
};

export async function api<T = Record<string, unknown>>(
  url: string,
  method = "POST",
  body?: unknown,
): Promise<ApiResult<T>> {
  const r = await fetch(url, {
    method,
    headers: body === undefined ? undefined : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  }).catch(() => null);
  if (!r) return { ok: false, status: 0, json: {} as ApiResult<T>["json"] };
  return { ok: r.ok, status: r.status, json: await r.json().catch(() => ({})) };
}
