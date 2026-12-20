import { customerSession, myData } from "@/lib/care/privacy";
import { getSessionId, HttpError, ok, rateLimit, route } from "@/lib/http";

/** Everything stored about the signed-in, verified mobile (guests get `{ signedIn: false }`). `?download=1` returns it as a file. */
export const GET = route(async (req: Request) => {
  const s = await customerSession();
  const download = !!new URL(req.url).searchParams.get("download");
  if (!s && !download) return ok({ signedIn: false });
  if (!s) throw new HttpError(401, "UNAUTHENTICATED", "Sign in with your mobile first.");
  await rateLimit("my-data", 20, 600, s.phone);
  const data = await myData(s, await getSessionId().catch(() => undefined));
  if (!download) return ok(data);
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": 'attachment; filename="max-cinema-my-data.json"',
      "cache-control": "no-store",
    },
  });
});
