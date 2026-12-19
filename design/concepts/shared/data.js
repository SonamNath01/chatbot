(() => {
  const seed = window.IV_SEED;
  const tmdb = window.IV_TMDB;
  const IMG = "https://image.tmdb.org/t/p/";

  const films = tmdb
    ? [
        ...tmdb.now.map((f) => ({ ...f, status: "now" })),
        ...tmdb.soon.map((f) => ({ ...f, status: "soon" })),
      ]
    : seed.films;

  const hash = (s) => {
    let h = 2166136261;
    for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    h ^= h >>> 16;
    h = Math.imul(h, 0x85ebca6b);
    h ^= h >>> 13;
    h = Math.imul(h, 0xc2b2ae35);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };

  const today = new Date();
  const dates = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(today);
    d.setDate(d.getDate() + i);
    return {
      i,
      day:
        i === 0
          ? "Today"
          : i === 1
            ? "Tomorrow"
            : d.toLocaleDateString("en-IN", { weekday: "short" }),
      dow: d.toLocaleDateString("en-IN", { weekday: "short" }),
      date: d.getDate(),
      month: d.toLocaleDateString("en-IN", { month: "short" }),
      long: d.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" }),
    };
  });

  const SLOTS = [
    "09:40",
    "11:15",
    "12:30",
    "14:05",
    "15:50",
    "17:20",
    "18:45",
    "20:10",
    "21:35",
    "22:50",
  ];

  const shows = (slug, cinema, day = 0) => {
    const f = films.find((x) => x.slug === slug) || films[0];
    return SLOTS.filter((t, i) => hash(slug + cinema + day + i) > 0.48).map((time, i) => {
      const fill = hash(time + slug + cinema + day);
      const formats = f.formats && f.formats.length ? f.formats : ["2d"];
      const fmt = formats[i % formats.length].toUpperCase();
      const [h] = time.split(":").map(Number);
      return {
        id: `${slug}-${cinema}-${day}-${time}`,
        time,
        label: `${((h + 11) % 12) + 1}:${time.slice(3)} ${h < 12 ? "am" : "pm"}`,
        fmt: fmt === "LASER" ? "Laser" : fmt === "VISTARA" ? "Vistara" : fmt,
        lang: f.lang,
        state: fill > 0.93 ? "soldout" : fill > 0.78 ? "filling" : "available",
        left: Math.max(2, Math.round((1 - fill) * 180)),
        from: fill > 0.5 ? 240 : 180,
      };
    });
  };

  const CATS = [
    { id: "recliner", name: "Recliner", price: 520, rows: ["L", "M"] },
    { id: "prime", name: "Prime", price: 320, rows: ["F", "G", "H", "J", "K"] },
    { id: "classic", name: "Classic", price: 220, rows: ["A", "B", "C", "D", "E"] },
  ];

  const layout = (key = "show") =>
    CATS.slice()
      .reverse()
      .flatMap((cat) =>
        cat.rows.map((row) => {
          const recliner = cat.id === "recliner";
          const blocks = recliner ? [4, 6, 4] : [4, 10, 4];
          let n = 0;
          return {
            row,
            cat: cat.id,
            blocks: blocks.map((len, b) =>
              Array.from({ length: len }, () => {
                n += 1;
                const id = `${row}${n}`;
                const r = hash(key + id);
                const centre = b === 1 ? 0.18 : 0;
                return {
                  id,
                  n,
                  taken: r < 0.2 + centre * (["G", "H", "J"].includes(row) ? 1.6 : 0.4),
                  wheel: row === "A" && b === 0 && n <= 2,
                };
              }),
            ),
          };
        }),
      );

  const img = (f, kind, size) => {
    const p = f && f[kind];
    if (!p) return null;
    return IMG + (size || (kind === "poster" ? "w500" : "w1280")) + p;
  };

  const inr = (n) => "₹" + Number(n).toLocaleString("en-IN");
  const runtime = (m) => (m ? `${Math.floor(m / 60)}h ${m % 60}m` : "");

  const STR = {
    en: {
      home: "Home",
      films: "Films",
      cinemas: "Cinemas",
      offers: "Offers",
      book: "Book tickets",
      trailer: "Watch trailer",
      now: "Now showing",
      soon: "Coming soon",
      ask: "Ask Interval",
      seats: "Choose seats",
      pay: "Pay",
      city: "Ahmedabad",
    },
    gu: {
      home: "હોમ",
      films: "ફિલ્મો",
      cinemas: "સિનેમા",
      offers: "ઑફર",
      book: "ટિકિટ બુક કરો",
      trailer: "ટ્રેલર જુઓ",
      now: "હવે ચાલી રહી છે",
      soon: "જલ્દી આવી રહી છે",
      ask: "ઇન્ટરવલને પૂછો",
      seats: "સીટ પસંદ કરો",
      pay: "ચૂકવો",
      city: "અમદાવાદ",
    },
    hi: {
      home: "होम",
      films: "फ़िल्में",
      cinemas: "सिनेमा",
      offers: "ऑफ़र",
      book: "टिकट बुक करें",
      trailer: "ट्रेलर देखें",
      now: "अभी चल रही हैं",
      soon: "जल्द आ रही हैं",
      ask: "इंटरवल से पूछें",
      seats: "सीट चुनें",
      pay: "भुगतान करें",
      city: "अहमदाबाद",
    },
  };

  const lang = () => document.documentElement.lang || "en";
  const t = (k) => (STR[lang()] || STR.en)[k] || STR.en[k];
  const title = (f) => (lang() !== "en" && f.local && f.local[lang()]) || f.title;

  const setLang = (l) => {
    document.documentElement.lang = l;
    document.querySelectorAll("[data-t]").forEach((el) => (el.textContent = t(el.dataset.t)));
    document.querySelectorAll("[data-film-title]").forEach((el) => {
      const f = films.find((x) => x.slug === el.dataset.filmTitle);
      if (f) el.textContent = title(f);
    });
    document
      .querySelectorAll("[data-lang]")
      .forEach((b) => b.setAttribute("aria-pressed", b.dataset.lang === l));
  };

  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-lang]");
    if (b) setLang(b.dataset.lang);
  });

  const q = new URLSearchParams(location.search);

  window.IV = {
    films,
    now: films.filter((f) => f.status === "now"),
    soon: films.filter((f) => f.status === "soon"),
    film: (slug) => films.find((f) => f.slug === (slug || q.get("film"))) || films[0],
    cinemas: seed.cinemas,
    offers: seed.offers,
    cats: CATS,
    dates,
    shows,
    layout,
    img,
    inr,
    runtime,
    t,
    title,
    setLang,
    hash,
    real: !!tmdb,
    attribution: "This product uses the TMDB API but is not endorsed or certified by TMDB.",
    reduced: matchMedia("(prefers-reduced-motion: reduce)").matches,
  };
})();
