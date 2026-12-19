import { listFaqs } from "@/lib/catalog";
import { ok, rateLimit, route } from "@/lib/http";

/** Top FAQs for the chat's FAQ list, in the asked language. */
export const GET = route(async (req: Request) => {
  await rateLimit("chat-faqs", 60, 60);
  const q = new URL(req.url).searchParams.get("lang");
  const lang = q === "hi" || q === "gu" ? q : "en";
  const faqs = await listFaqs();
  return ok(
    { items: faqs.slice(0, 8).map((f) => ({ q: f.question[lang], a: f.answer[lang] })) },
    { headers: { "cache-control": "public, max-age=300" } },
  );
});
