import "server-only";
import { prefsFromText, rankFilms } from "@/lib/ai/recommend";
import { pricesForShow } from "@/lib/booking/holds";
import {
  getFilm,
  getShowtimes,
  listCinemas,
  listCities,
  listFaqs,
  listFilms,
  searchFilms,
  toCardFilm,
  type Film,
} from "@/lib/catalog";
import { trailerEmbedUrl } from "@/lib/catalog/urls";
import { fmt } from "@/lib/i18n";
import { foldKey } from "@/lib/catalog/search";
import { fmtIST, istDateKey } from "@/lib/time";
import type { CardFilm, ChatCard, QuickReply, SeatCategory } from "@/lib/types";
import { answerMessages } from "@/messages/bot/answers";
import { advanceBooking, card, menuReplies, say, type TurnState } from "./flow";
import { localeOf } from "./language";
import {
  parseCategory,
  parseCity,
  parseCount,
  parseDate,
  parseFormat,
  parseLanguagePref,
  parseMoney,
  parseTime,
} from "./parse";
import { filmsInText, groupShowtimes } from "./tools";

const ADS_MINUTES = 10;
const DATE_LOCALE = { en: "en-IN", hi: "hi-IN", gu: "gu-IN" } as const;

const HELLO =
  /^(hi+|hey+|hello+|hlo|helo|namaste|namaskar|kem cho|good (morning|afternoon|evening)|yo|नमस्ते|हेलो|नमस्कार|નમસ્તે|કેમ છો|હેલો)( maxi| there| ji)?$/;
const THANKS =
  /^(ok(ay)? )?(thanks?|thank you|thanku|thx|ty|shukriya|dhanyavaad|dhanyavad|aabhar|abhar|धन्यवाद|शुक्रिया|આભાર|ધન્યવાદ)( so much| a lot| maxi| bhai| yaar| very much)?$/;
const ROBOT =
  /\b(are you|r u|is this|am i (talking|speaking) to) (an? |the )?(real |actual )?(robot|bot|ai|human|person|machine)\b|who are you|what are you|what can you do|tum kaun|aap kaun|tame kon|तुम कौन|आप कौन|તમે કોણ|તું કોણ/;
const POLICY =
  /\b(policy|policies|rules?|terms)\b|\b(can|could|do|does|will|would|how|if|when|what|kitna|kitne|kya|ketla|ketlu)\b.*\b(refund|cancel\w*)\b.*(\?|before|if|back|hours?|get|charge|fee|work|milega|male|possible)|\b(how much|kitna|ketlu)\b.*\brefund/;
const OKAY =
  /^(ok|okay|okk|k|cool|great|nice|fine|alright|hm+|theek hai|thik hai|barabar|saru|ठीक है|अच्छा|બરાબર|સારું)$/;
const CHILD =
  /\b(kids?|child|children|baby|babies|infants?|toddlers?|years? old|bachch?[aeo]n?|balako?)\b|बच्च|બાળક/;
const CHILD_RULE =
  /\b(tickets?|bring|allowed|free|lap|need|enter|entry|age|la sakt\w*|lavi)\b|टिकट|ला सकत|ટિકિટ|લાવી/;
const REMIND = /\b(remind|notify|alert|let me know|yaad dila\w*|yaad karav\w*)\b|याद दिला|યાદ કરાવ/;
const REFUND = /refund|cancel|रिफ|कैंसल|रद्द|રિફંડ|કેન્સલ|રદ/;
const POLICY_INDIC = /पॉलिसी|नियम|कितना|कैसे|पॉलिसि|પોલિસી|પૉલિસી|નિયમ|કેટલું|કેવી રીતે/;
const PRICE =
  /\b(price|prices|pricing|cost|costs|rate|rates|how much|kitne ka|kitne ki|kitna|kitne rupaye|bhav|ketla ni|ketla no|ketla rupiya|daam|kimat|kimmat)\b|भाव|दाम|क़ीमत|कीमत|कितने का|कितने की|કિંમત|ભાવ|કેટલા ની|કેટલાની|કેટલા રૂપિયા/;
const UPCOMING =
  /\b(coming soon|upcoming|next month|new releases?|releasing soon|aane wali|aavnari|aavvani)\b|आने वाली|આવનારી|આવવાની/;
const RELEASE =
  /\b(releas\w*|come out|coming out|opens?|opening|kab aa\w*|kyare aav\w*|launch)\b|कब आ|रिलीज|रिलीज़|ક્યારે આવ|રિલીઝ/;
const ENDS =
  /\b(end|ends|ending|finish\w*|get out|get over|over by|khatam|puri thay|puru thay|chhut\w*)\b|ख़त्म|खत्म|પૂરી થ|પૂરું થ/;
const LENGTH =
  /\b(how long|length|duration|runtime|run time|kitni lambi|kitne ghante|ketli lambi|ketla kalak)\b|कितनी लंबी|कितने घंटे|કેટલી લાંબી|કેટલા કલાક/;
const CAST =
  /\b(who('s| is| are)?( \w+)? in|cast|star(s|ring)?|actors?|actress|hero|heroine|director|directed|kaun hai|kon che|kon chhe)\b|कौन है|कलाकार|કોણ છે|કલાકાર/;
const GOOD =
  /\b(any good|good|worth|rating|rated|reviews?|imdb|kaisi|kevi|saras)\b|कैसी|रेटिंग|કેવી|રેટિંગ/;
const ABOUT =
  /\b(about|story|plot|synopsis|what is|what's|tell me|kahani|varta)\b|कहानी|के बारे|વાર્તા|વિશે/;
const TOP =
  /\b(best|top|highest rated|top rated|sabse ac+h+i|sauthi saari|sauthi sari)\b|सबसे अच्छी|સૌથી સારી/;
const SHORT = /\b(shortest|sabse ch+oti|sauthi tunki)\b|सबसे छोटी|સૌથી ટૂંકી/;
const LONG = /\b(longest|sabse lambi|sauthi lambi)\b|सबसे लंबी|સૌથી લાંબી/;
const LATE =
  /\b(last|late|latest|aakhri|aakhiri|chhello|chhella|chello) (night )?(show|shows|showing)\b|आख़िरी शो|आखिरी शो|છેલ્લો શો|છેલ્લા શો/;
const LOST =
  /\b(lost|left|forgot|misplaced|kho gaya|kho gayi|bhool gaya|bhuli gay\w*|khovai\w*)\b.*\b(phone|wallet|bag|purse|keys?|umbrella|jacket|earphones?|airpods|glasses|watch|card|helmet|something|item|it|cinema|hall|theatre)\b|lost (and|&) found|खो गया|खो गई|ખોવાઈ/;
const GIFT = /\bgift ?(cards?|vouchers?)\b|गिफ़्ट|गिफ्ट|ગિફ્ટ/;
const WHAT_IS =
  /\b(what('s| is| are| does)|difference|meaning|kya hai|kya hota|su che|su chhe|shu che|matlab)\b|क्या है|मतलब|શું છે|મતલબ/;
const FILM_WORD =
  /\b(films?|movies?|picture|pictures|cinema mein kya|showing|playing|on tonight|on today|chal rah\w*|chale che|chale chhe|lagi hai|lagi hain|lageli)\b|फ़िल्म|फिल्म|मूवी|ફિલ્મ|મૂવી|પિક્ચર/;
const ASKS =
  /\?|\b(what|which|any|show me|kaun ?si|kaunsi|kai|kayi|konsi|suggest|recommend|koi|koi bhi|bata|batao|batavo|something)\b|कौन|कौनसी|बताओ|કઈ|કયી|બતાવ/;

const WATCH = /\b(watch|bored|see something|dekhna|dekhni|jovi|jovu)\b|देखना|देखनी|જોવી|જોવું/;
const QUESTION =
  /\?|^(is|are|was|do|does|did|can|could|will|would|should|why|how|what|where|when|which|who|kya|kyun|kaise|kahan|shu|kem|kevi rite|kya che)\b|^(क्या|क्यों|कैसे|कहाँ)|^(શું|કેમ|કેવી રીતે|ક્યાં)/;
const BUYING = /\b(book|tickets?|seats?)\b|टिकट|सीट|बुक|ટિકિટ|સીટ|બુક/;

/** A question rather than a request to buy, so not knowing is said plainly. */
export const isQuestion = (raw: string) => {
  const text = tidy(raw);
  return QUESTION.test(text) && !BUYING.test(text);
};

const LANGS: [RegExp, string][] = [
  [/\btelugu\b|तेलुगु|તેલુગુ/, "Telugu"],
  [/\bmalayalam\b|मलयालम|મલયાલમ/, "Malayalam"],
  [/\bmarathi\b|मराठी|મરાઠી/, "Marathi"],
  [/\bpunjabi\b|पंजाबी|પંજાબી/, "Punjabi"],
  [/\bkannada\b|कन्नड़|કન્નડ/, "Kannada"],
  [/\bbengali\b|बंगाली|બંગાળી/, "Bengali"],
  [/\bjapanese\b|anime|जापानी|જાપાની/, "Japanese"],
];
const languageIn = (text: string) =>
  parseLanguagePref(text) ?? LANGS.find(([re]) => re.test(text))?.[1] ?? null;

export const tidy = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFC")
    .replace(/[’`]/g, "'")
    .replace(/[!.,।]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Film cards with their next few bookable shows, so a guest can go straight to seats. */
export async function withTimes(
  films: Film[],
  where: { cityId?: string; cinemaId?: string; date?: string; from?: number; to?: number } = {},
): Promise<CardFilm[]> {
  const shows = await getShowtimes({
    cityId: where.cinemaId ? undefined : where.cityId,
    cinemaId: where.cinemaId,
    date: where.date ?? istDateKey(),
    days: where.date ? 1 : 3,
    fromMinute: where.from,
    toMinute: where.to,
  });
  const cinemas = new Map((await listCinemas()).map((c) => [c.id, c.name]));
  return films.map((f) => ({
    ...toCardFilm(f),
    times: shows
      .filter((s) => s.filmId === f.id && !s.soldOut)
      .slice(0, 4)
      .map((s) => ({
        id: s.id,
        startsAt: s.startsAt.toISOString(),
        cinemaName: cinemas.get(s.cinemaId) ?? "",
        minPricePaise: s.minPricePaise,
        soldOut: false,
      })),
  }));
}

export async function filmInfo(
  f: Film,
  s: Pick<TurnState, "tc">,
): Promise<Extract<ChatCard, { kind: "film_info" }>> {
  const { ctx, language } = s.tc;
  const today = istDateKey();
  const out = f.releaseDate > today || f.status === "coming_soon";
  const [film] = await withTimes([f], {
    cityId: ctx.cityId,
    cinemaId: ctx.cinemaId,
    date: ctx.date,
  });
  return {
    kind: "film_info",
    film: film.times?.length || !ctx.date ? film : (await withTimes([f], ctx))[0],
    synopsis: f.synopsis[localeOf(language)] ?? f.synopsis.en,
    cast: f.cast.slice(0, 5).map((c) => c.name),
    ...(out ? { releaseDate: f.releaseDate } : {}),
    trailerUrl: trailerEmbedUrl(f.trailerUrl),
  };
}

const cap = (t: string) => t[0].toUpperCase() + t.slice(1);

const rating = (f: Film) => (f.rating ? (f.rating / 10).toFixed(1).replace(/\.0$/, "") : null);

/** "tomorrow", "Sunday, 28 December" in the guest's language. */
export function dayLabel(dateKey: string, s: Pick<TurnState, "tc">) {
  const a = answerMessages(s.tc.lang);
  const today = istDateKey();
  if (dateKey === today)
    return (s.tc.ctx.fromMinute ?? 0) >= 19 * 60 ? a.days.tonight : a.days.today;
  if (dateKey === istDateKey(new Date(Date.now() + 86_400_000))) return a.days.tomorrow;
  return new Intl.DateTimeFormat(DATE_LOCALE[localeOf(s.tc.language)], {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "Asia/Kolkata",
  }).format(new Date(`${dateKey}T12:00:00+05:30`));
}

async function cityReplies(s: TurnState): Promise<QuickReply[]> {
  if (s.tc.ctx.cityId || s.tc.ctx.cinemaId) return [];
  return (await listCities()).map((c) => ({
    label: c.name[localeOf(s.tc.language)] ?? c.name.en,
    value: `/city ${c.slug}`,
  }));
}

async function faq(s: TurnState, topic: string) {
  const f = (await listFaqs()).find((x) => x.topic === topic);
  if (!f) return false;
  s.intent = "faq";
  say(s, f.answer[localeOf(s.tc.language)] ?? f.answer.en);
  s.replies = menuReplies(s.t);
  return true;
}

/** Remembers whatever the message settled, so a question never costs the guest their place. */
async function remember(s: TurnState, text: string, film?: Film) {
  const { ctx } = s.tc;
  const slug = parseCity(text);
  const city = slug ? (await listCities()).find((c) => c.slug === slug) : null;
  if (city && ctx.cityId !== city.id) {
    ctx.cityId = city.id;
    delete ctx.cinemaId;
    delete ctx.showId;
  }
  const date = parseDate(text);
  if (date && ctx.date !== date.dateKey) {
    ctx.date = date.dateKey;
    delete ctx.showId;
  }
  const time = parseTime(text);
  if (time) [ctx.fromMinute, ctx.toMinute] = [time.fromMinute, time.toMinute];
  const count = parseCount(text);
  if (count) ctx.count = count;
  if (film && ctx.filmId !== film.id) {
    ctx.filmId = film.id;
    delete ctx.showId;
  }
}

async function aboutFilm(s: TurnState, text: string, f: Film) {
  const a = answerMessages(s.tc.lang);
  const said = (re: RegExp) => re.test(text);
  const info = await filmInfo(f, s);
  const film = f.title;
  const length = fmt(a.hm, { h: Math.floor(f.runtimeMin / 60), m: f.runtimeMin % 60 });
  s.intent = "faq";
  if (info.releaseDate) {
    const date = new Intl.DateTimeFormat(DATE_LOCALE[localeOf(s.tc.language)], {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(new Date(info.releaseDate));
    say(s, fmt(a.notOut, { film, date }));
  } else if (said(ENDS) && info.film.times?.length) {
    const start = new Date(info.film.times[0].startsAt);
    const end = new Date(start.getTime() + (f.runtimeMin + ADS_MINUTES) * 60_000);
    say(
      s,
      fmt(a.ends, { film, length, start: fmtIST(start, "h:mm a"), end: fmtIST(end, "h:mm a") }),
    );
  } else if (said(ENDS) || said(LENGTH)) say(s, fmt(a.length, { film, length }));
  else if (said(CAST) && info.cast.length)
    say(s, fmt(a.cast, { film, cast: info.cast.slice(0, 3).join(", ") }));
  else if (said(GOOD)) {
    const r = rating(f);
    say(s, r ? fmt(a.rated, { film, rating: r }) : fmt(a.noRating, { film }));
  } else say(s, fmt(said(RELEASE) ? a.already : a.about, { film }));
  card(s, info);
  s.replies = info.releaseDate ? menuReplies(s.t) : await cityReplies(s);
}

async function prices(s: TurnState, text: string, film?: Film) {
  const { ctx } = s.tc;
  const want = parseCategory(text);
  const loc = localeOf(s.tc.language);
  const cinemas = await listCinemas({ cityId: ctx.cityId });
  const shows = await getShowtimes({
    cityId: ctx.cityId,
    cinemaId: ctx.cinemaId,
    filmId: film?.id,
    date: ctx.date ?? istDateKey(),
    days: ctx.date ? 1 : 7,
  });
  const rows = new Map<
    string,
    { place: string; category: SeatCategory; from: number; to: number }
  >();
  const seen = new Set<string>();
  for (const show of shows) {
    const cinema = cinemas.find((c) => c.id === show.cinemaId);
    if (!cinema) continue;
    const slot = `${show.cinemaId}|${show.format}|${show.dateKey}|${fmtIST(show.startsAt, "H")}`;
    if (seen.has(slot)) continue;
    seen.add(slot);
    const place = ctx.cityId ? cinema.name : (cinema.city.name[loc] ?? cinema.city.name.en);
    for (const [k, paise] of Object.entries(await pricesForShow(show))) {
      const category = k as SeatCategory;
      if (!paise || category === "wheelchair" || category === "companion") continue;
      if (want && want !== category) continue;
      const r = rows.get(`${place}|${category}`);
      rows.set(`${place}|${category}`, {
        place,
        category,
        from: Math.min(r?.from ?? paise, paise),
        to: Math.max(r?.to ?? paise, paise),
      });
    }
  }
  if (!rows.size) return false;
  s.intent = "faq";
  const a = answerMessages(s.tc.lang);
  say(s, ctx.date ? fmt(a.pricesOn, { day: dayLabel(ctx.date, s) }) : a.prices);
  card(s, {
    kind: "prices",
    rows: [...rows.values()].map(({ from, to, ...r }) => ({ ...r, fromPaise: from, toPaise: to })),
  });
  s.replies = [{ label: s.t.qr.book, value: "/book" }, ...(await cityReplies(s))];
  return true;
}

/** Films that fit what was asked: mood, genre, language, format, budget, day. Never a dead end. */
async function browse(s: TurnState, text: string) {
  const { ctx } = s.tc;
  const a = answerMessages(s.tc.lang);
  const want = prefsFromText(text);
  const language = languageIn(text);
  const format = parseFormat(text);
  const budget = parseMoney(text);
  const days = ctx.date ? 1 : 3;
  const [films, shows] = await Promise.all([
    listFilms({ status: "now_showing" }),
    getShowtimes({
      cityId: ctx.cityId,
      cinemaId: ctx.cinemaId,
      date: ctx.date ?? istDateKey(),
      days,
      fromMinute: ctx.fromMinute,
      toMinute: ctx.toMinute,
    }),
  ]);
  const rank = (p: Parameters<typeof rankFilms>[2]) => rankFilms(films, shows, p);
  const picky = !!(want.genres.length || language || format || budget);
  let ranked = rank({ ...want, language, format, maxPricePaise: budget });
  const fits = ranked.length > 0;
  if (!fits) ranked = rank({ genres: [], family: want.family });
  if (!ranked.length) return false;
  s.intent = "showtimes";
  if (!ctx.showId) delete ctx.filmId;

  const by = !FILM_WORD.test(text)
    ? null
    : SHORT.test(text)
      ? "shortest"
      : LONG.test(text)
        ? "longest"
        : TOP.test(text)
          ? "top"
          : null;
  if (by) {
    const f = ranked
      .map((r) => r.film)
      .sort((x, y) =>
        by === "top"
          ? (y.rating ?? 0) - (x.rating ?? 0)
          : (x.runtimeMin - y.runtimeMin) * (by === "shortest" ? 1 : -1),
      )[0];
    ctx.filmId = f.id;
    say(
      s,
      fmt(a.superlative[by], {
        film: f.title,
        length: fmt(a.hm, { h: Math.floor(f.runtimeMin / 60), m: f.runtimeMin % 60 }),
        rating: rating(f) ?? "",
      }),
    );
    card(s, await filmInfo(f, s));
    s.replies = await cityReplies(s);
    return true;
  }

  say(
    s,
    picky
      ? fits
        ? s.t.chooseHere
        : a.closest
      : ctx.date
        ? cap(fmt(a.onDay, { day: dayLabel(ctx.date, s) }))
        : a.onNow,
  );
  card(s, {
    kind: "films",
    films: await withTimes(
      ranked.slice(0, 6).map((r) => r.film),
      {
        cityId: ctx.cityId,
        cinemaId: ctx.cinemaId,
        date: ctx.date,
        from: ctx.fromMinute,
        to: ctx.toMinute,
      },
    ),
  });
  ctx.flow = "film";
  s.replies = await cityReplies(s);
  return true;
}

async function lateShows(s: TurnState) {
  const { ctx } = s.tc;
  const date = ctx.date ?? istDateKey();
  const shows = (
    await getShowtimes({ cityId: ctx.cityId, cinemaId: ctx.cinemaId, filmId: ctx.filmId, date })
  )
    .filter((x) => !x.soldOut)
    .slice(-5);
  if (!shows.length) return false;
  const [cinemas, films] = await Promise.all([listCinemas(), listFilms()]);
  s.intent = "showtimes";
  say(s, cap(fmt(answerMessages(s.tc.lang).lateShows, { day: dayLabel(date, s) })));
  card(s, groupShowtimes(shows.reverse(), cinemas, null, localeOf(s.tc.language), films));
  s.replies = await cityReplies(s);
  return true;
}

const link = (s: TurnState, label: string, path: string) =>
  card(s, { kind: "links", links: [{ label, href: `/${localeOf(s.tc.language)}${path}` }] });

/**
 * Answers a question with what the cinema actually knows before any booking talk starts.
 * Returns false when the message isn't a question it can answer, so the booking flow takes over.
 */
export async function answer(s: TurnState, raw: string): Promise<boolean> {
  const { ctx } = s.tc;
  const a = answerMessages(s.tc.lang);
  const text = tidy(raw);
  const plain = text.replace(/\?/g, "").trim();
  if (HELLO.test(plain)) {
    s.intent = "greeting";
    say(s, a.hello);
    s.replies = menuReplies(s.t);
    return true;
  }
  if (THANKS.test(plain)) {
    s.intent = "greeting";
    say(s, a.thanks);
    s.replies = [];
    return true;
  }
  if (ROBOT.test(text)) {
    s.intent = "faq";
    say(s, a.robot);
    s.replies = menuReplies(s.t);
    return true;
  }
  if (OKAY.test(plain)) {
    if (ctx.filmId || ctx.cityId || ctx.showId) {
      await advanceBooking(s);
      return true;
    }
    s.intent = "greeting";
    say(s, a.hello);
    s.replies = menuReplies(s.t);
    return true;
  }
  if (LOST.test(text)) {
    s.intent = "faq";
    say(s, a.lost);
    link(s, a.links.lost, "/lost-found");
    s.replies = [];
    return true;
  }
  if (GIFT.test(text)) {
    s.intent = "faq";
    say(s, a.gift);
    link(s, a.links.gift, "/gift-cards");
    s.replies = [];
    return true;
  }
  if (
    REFUND.test(text) &&
    (POLICY.test(text) || POLICY_INDIC.test(text)) &&
    (await faq(s, "cancellation"))
  ) {
    s.replies = [{ label: s.t.qr.cancelMyBooking, value: "/cancel" }, ...menuReplies(s.t)].slice(
      0,
      4,
    );
    return true;
  }
  const count = parseCount(text);
  if (
    CHILD.test(text) &&
    CHILD_RULE.test(text) &&
    !FILM_WORD.test(text) &&
    !count &&
    (await faq(s, "kids"))
  )
    return true;
  if (parseCategory(text) === "wheelchair" && !count && !ctx.showId && (await faq(s, "wheelchair")))
    return true;
  if (parseFormat(text) && WHAT_IS.test(text) && (await faq(s, "formats"))) return true;

  const films = await filmsInText(raw);
  const film = films.length === 1 ? films[0] : undefined;
  if (REMIND.test(text)) {
    const f = film ?? (ctx.filmId ? await getFilm(ctx.filmId) : null);
    if (f && f.releaseDate > istDateKey()) {
      s.intent = "faq";
      say(s, fmt(a.remind, { film: f.title }));
      link(s, f.title, `/movies/${f.slug}`);
      s.replies = [];
      return true;
    }
  }
  if (UPCOMING.test(text) && !film) {
    const today = istDateKey();
    const soon = (await listFilms())
      .filter((f) => f.status === "coming_soon" && f.releaseDate > today)
      .sort((x, y) => x.releaseDate.localeCompare(y.releaseDate));
    if (soon.length) {
      s.intent = "showtimes";
      say(s, a.upcoming);
      card(s, { kind: "films", films: soon.slice(0, 6).map(toCardFilm) });
      s.replies = menuReplies(s.t);
      return true;
    }
    say(s, a.noUpcoming);
    return browse(s, "");
  }

  if (PRICE.test(text) && !count) {
    await remember(s, text, film);
    if (await prices(s, text, film)) return true;
  }

  if (
    film &&
    !count &&
    !RELEASE.test(text) &&
    (parseFormat(text) || languageIn(text)) &&
    QUESTION.test(text)
  ) {
    await remember(s, text, film);
    const shows = await getShowtimes({
      filmId: film.id,
      cityId: ctx.cityId,
      date: ctx.date ?? istDateKey(),
      days: ctx.date ? 1 : 7,
    });
    if (shows.length) {
      const formats = [...new Set(shows.map((x) => x.format))].map((f) =>
        /^\d/.test(f) ? f.toUpperCase() : cap(f),
      );
      const languages = [...new Set(shows.map((x) => x.language))];
      s.intent = "faq";
      say(
        s,
        fmt(a.playsIn, {
          film: film.title,
          formats: formats.join(", "),
          languages: languages.join(", "),
        }),
      );
      card(s, await filmInfo(film, s));
      s.replies = await cityReplies(s);
      return true;
    }
  }

  const place = !!parseCity(text);
  const asksAboutFilm = [RELEASE, ENDS, LENGTH, CAST, GOOD, ABOUT].some((re) => re.test(text));
  const booking = count || parseCategory(text) || parseTime(text) || parseDate(text) || place;
  if (film && (asksAboutFilm || film.status === "coming_soon" || !booking)) {
    const onlyName = !asksAboutFilm && film.status !== "coming_soon";
    if (onlyName && (ctx.cityId || ctx.cinemaId)) return false;
    await remember(s, text, film);
    await aboutFilm(s, text, film);
    return true;
  }
  if (films.length) return false;

  const squashed = foldKey(raw).replace(/ /g, "");
  const inCast = (await listFilms()).flatMap((f) =>
    [...f.cast, ...f.crew]
      .map((p) => p.name)
      .filter((n) => foldKey(n).length >= 8 && squashed.includes(foldKey(n).replace(/ /g, "")))
      .slice(0, 1)
      .map((who) => ({ who, film: f })),
  );
  if (inCast.length) {
    await remember(s, text);
    if (!ctx.showId) delete ctx.filmId;
    s.intent = "showtimes";
    say(s, fmt(a.withPerson, { who: inCast[0].who }));
    card(s, {
      kind: "films",
      films: await withTimes(
        inCast.slice(0, 6).map((x) => x.film),
        ctx,
      ),
    });
    s.replies = await cityReplies(s);
    return true;
  }

  if (LATE.test(text)) {
    await remember(s, text);
    delete ctx.fromMinute;
    delete ctx.toMinute;
    if (await lateShows(s)) return true;
  }

  const wants = prefsFromText(text);
  const superlative = [TOP, SHORT, LONG].some((re) => re.test(text)) && FILM_WORD.test(text);
  const tasted = wants.genres.length || wants.family || languageIn(text);
  if (
    superlative ||
    tasted ||
    WATCH.test(text) ||
    (FILM_WORD.test(text) && ((ASKS.test(text) && !count) || parseMoney(text)))
  ) {
    await remember(s, text);
    return browse(s, text);
  }

  if (!booking && foldKey(raw).length >= 3 && text.split(" ").length <= 6) {
    const hits = (await searchFilms(raw, { limit: 6 })).filter((h) => h.score >= 0.75);
    if (hits.length) {
      s.intent = "showtimes";
      say(s, s.t.chooseHere);
      card(s, {
        kind: "films",
        films: await withTimes(
          hits.map((h) => h.film),
          ctx,
        ),
      });
      s.replies = await cityReplies(s);
      return true;
    }
  }
  return false;
}

/** "Interstellar, tomorrow, 2 tickets. Which city?": shows the guest nothing they said was lost. */
export function askCityText(s: TurnState, filmTitle?: string) {
  const { ctx } = s.tc;
  const a = answerMessages(s.tc.lang);
  const what = [
    filmTitle,
    ctx.date ? dayLabel(ctx.date, s) : null,
    ctx.count ? (ctx.count === 1 ? a.tickets.one : fmt(a.tickets.many, { n: ctx.count })) : null,
  ]
    .filter(Boolean)
    .join(", ");
  return what ? fmt(a.whichCity, { what: cap(what) }) : s.t.askCity;
}
