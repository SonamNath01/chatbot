import { z } from "zod";
import { getShowtimes, listActiveOffers, listCinemas, listFilms } from "@/lib/catalog";
import { resolveCinema, resolveCity, resolveFilm } from "@/lib/bot/tools";
import { parseDate } from "@/lib/bot/parse";
import { rateLimit } from "@/lib/http";
import { fmtIST, istDateKey } from "@/lib/time";

/**
 * Read-only MCP server (Streamable HTTP, JSON responses) so AI assistants such as ChatGPT apps can
 * show Max Cinema films, showtimes, cinemas and offers, and hand the customer a booking link.
 * Nothing here books, holds seats or reads personal data.
 */
const BASE = (process.env.NEXT_PUBLIC_APP_URL ?? "https://maxcinema.in").replace(/\/$/, "");
const money = (p: number) => `₹${(p / 100).toLocaleString("en-IN")}`;

const TOOLS = {
  list_films: {
    description: "Films now showing (or coming soon) at Max Cinema, Gujarat.",
    schema: z.object({ coming_soon: z.boolean().optional() }),
    async run({ coming_soon }: { coming_soon?: boolean }) {
      const films = await listFilms({ status: coming_soon ? "coming_soon" : "now_showing" });
      return films.map((f) => ({
        title: f.title,
        slug: f.slug,
        genres: f.genres,
        languages: f.languages,
        certificate: f.certificate,
        runtime_min: f.runtimeMin,
        url: `${BASE}/en/movies/${f.slug}`,
      }));
    },
  },
  get_showtimes: {
    description:
      "Showtimes for a film and/or city or cinema on a date, with the lowest price and how full each show is.",
    schema: z.object({
      film: z.string().max(120).optional(),
      city: z.string().max(60).optional(),
      cinema: z.string().max(120).optional(),
      date: z.string().max(20).optional().describe("yyyy-mm-dd, today or tomorrow"),
    }),
    async run(a: { film?: string; city?: string; cinema?: string; date?: string }) {
      const [film, city, cinema] = await Promise.all([
        resolveFilm(a.film),
        resolveCity(a.city),
        resolveCinema(a.cinema),
      ]);
      const date =
        (a.date && (/^\d{4}-\d{2}-\d{2}$/.test(a.date) ? a.date : parseDate(a.date)?.dateKey)) ||
        istDateKey();
      const [shows, cinemas, films] = await Promise.all([
        getShowtimes({
          filmId: film?.id,
          cinemaId: cinema?.id,
          cityId: cinema ? undefined : city?.id,
          date,
        }),
        listCinemas(),
        listFilms(),
      ]);
      return shows.slice(0, 40).map((s) => ({
        show_id: s.id,
        film: films.find((f) => f.id === s.filmId)?.title,
        cinema: cinemas.find((c) => c.id === s.cinemaId)?.name,
        starts: fmtIST(s.startsAt, "EEE d MMM, h:mm a"),
        language: s.language,
        format: s.format,
        from_price: money(s.minPricePaise),
        percent_full: Math.round(s.occupancy * 100),
        sold_out: s.soldOut,
        book_url: `${BASE}/en/book/${s.id}`,
      }));
    },
  },
  list_cinemas: {
    description: "Max Cinema locations with address, phone and screens.",
    schema: z.object({ city: z.string().max(60).optional() }),
    async run({ city }: { city?: string }) {
      const c = await resolveCity(city);
      return (await listCinemas({ cityId: c?.id })).map((x) => ({
        name: x.name,
        city: x.city.name.en,
        address: x.address,
        phone: x.phone,
        screens: x.screens.length,
        url: `${BASE}/en/cinemas/${x.slug}`,
      }));
    },
  },
  list_offers: {
    description: "Offers and coupon codes running now.",
    schema: z.object({}),
    async run() {
      return (await listActiveOffers()).map((o) => ({
        code: o.code,
        title: o.title.en,
        description: o.description.en,
        valid_to: o.validTo.toISOString(),
      }));
    },
  },
  booking_link: {
    description:
      "A link that opens the seat map for one show on maxcinema.in. The customer picks seats and pays there; nothing is booked here.",
    schema: z.object({ show_id: z.uuid() }),
    async run({ show_id }: { show_id: string }) {
      return {
        url: `${BASE}/en/book/${show_id}`,
        note: "Seats are chosen and paid for on maxcinema.in. Payments use Razorpay.",
      };
    },
  },
} as const;

type ToolName = keyof typeof TOOLS;
const Rpc = z.object({
  jsonrpc: z.literal("2.0"),
  id: z.union([z.string(), z.number(), z.null()]).optional(),
  method: z.string().max(80),
  params: z.record(z.string(), z.unknown()).optional(),
});

const result = (id: unknown, r: unknown) => ({ jsonrpc: "2.0", id, result: r });
const error = (id: unknown, code: number, message: string) => ({
  jsonrpc: "2.0",
  id: id ?? null,
  error: { code, message },
});

async function handle(msg: z.infer<typeof Rpc>) {
  const id = msg.id ?? null;
  switch (msg.method) {
    case "initialize":
      return result(id, {
        protocolVersion: "2025-06-18",
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "max-cinema", title: "Max Cinema", version: "1.0.0" },
        instructions:
          "Read-only Max Cinema data for Gujarat (Ahmedabad, Surat, Vadodara, Rajkot). Use booking_link to send the customer to maxcinema.in to choose seats and pay.",
      });
    case "ping":
      return result(id, {});
    case "tools/list":
      return result(id, {
        tools: Object.entries(TOOLS).map(([name, t]) => {
          const inputSchema = z.toJSONSchema(t.schema) as Record<string, unknown>;
          delete inputSchema.$schema;
          return {
            name,
            description: t.description,
            inputSchema,
            annotations: { readOnlyHint: true, openWorldHint: false },
          };
        }),
      });
    case "tools/call": {
      const name = String(msg.params?.name ?? "") as ToolName;
      const tool = TOOLS[name];
      if (!tool) return error(id, -32602, `Unknown tool ${name}`);
      const args = tool.schema.safeParse(msg.params?.arguments ?? {});
      if (!args.success)
        return result(id, {
          isError: true,
          content: [{ type: "text", text: "Invalid arguments." }],
        });
      const data = await (tool.run as (a: unknown) => Promise<unknown>)(args.data);
      return result(id, {
        content: [{ type: "text", text: JSON.stringify(data) }],
        structuredContent: { result: data },
      });
    }
    default:
      return msg.method.startsWith("notifications/") ? null : error(id, -32601, "Method not found");
  }
}

export async function POST(req: Request) {
  try {
    await rateLimit("mcp", 60, 60);
  } catch {
    return Response.json(error(null, -32000, "Rate limited"), { status: 429 });
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json(error(null, -32700, "Parse error"), { status: 400 });
  }
  const batch = Array.isArray(body) ? body.slice(0, 10) : [body];
  const out = [];
  for (const raw of batch) {
    const msg = Rpc.safeParse(raw);
    if (!msg.success) {
      out.push(error(null, -32600, "Invalid request"));
      continue;
    }
    try {
      const r = await handle(msg.data);
      if (r) out.push(r);
    } catch {
      out.push(error(msg.data.id, -32603, "Internal error"));
    }
  }
  if (!out.length) return new Response(null, { status: 202 });
  return Response.json(Array.isArray(body) ? out : out[0]);
}

export function GET() {
  return new Response("Max Cinema MCP server. POST JSON-RPC 2.0 here.", {
    status: 405,
    headers: { allow: "POST" },
  });
}
