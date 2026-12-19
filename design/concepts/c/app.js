const IMG = "https://image.tmdb.org/t/p/";
const ALL = [...FILMS.nowShowing, ...FILMS.comingSoon];
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const inr = (n) => "₹" + n.toLocaleString("en-IN");
const film = (id) => ALL.find((f) => f.id === +id) || FILMS.nowShowing[0];
const LANG = {
  hi: "Hindi",
  en: "English",
  te: "Telugu",
  ta: "Tamil",
  ml: "Malayalam",
  gu: "Gujarati",
  kn: "Kannada",
};
const runtime = (m) => (m ? `${Math.floor(m / 60)}h ${m % 60}m` : "");

const ICON = {
  play: '<path d="M7 4.8v14.4a1 1 0 0 0 1.5.86l12-7.2a1 1 0 0 0 0-1.72l-12-7.2A1 1 0 0 0 7 4.8Z" fill="currentColor" stroke="none"/>',
  left: '<path d="m15 18-6-6 6-6"/>',
  right: '<path d="m9 18 6-6-6-6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  close: '<path d="M18 6 6 18M6 6l12 12"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  pin: '<path d="M12 21s-7-6.1-7-11.5a7 7 0 0 1 14 0C19 14.9 12 21 12 21Z"/><circle cx="12" cy="9.5" r="2.5"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9Z" fill="currentColor" stroke="none"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  chat: '<path d="M20 11.5a8 8 0 0 1-11.8 7L4 20l1.4-4A8 8 0 1 1 20 11.5Z"/>',
  mic: '<rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  send: '<path d="M12 19V5M5 12l7-7 7 7"/>',
  share: '<path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>',
  menu: '<path d="M4 8h16M4 16h16"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  wheel: '<circle cx="12" cy="4.5" r="1.6"/><path d="M10 8h3v5h4l2 5M10 10a6 6 0 1 0 6.5 8.5"/>',
};
const icon = (n, cls = "") =>
  `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[n]}</svg>`;

const CINEMAS = [
  {
    slug: "ahmedabad-sindhu-bhavan",
    city: "Ahmedabad",
    local: "અમદાવાદ",
    name: "Interval Sindhu Bhavan",
    area: "Bodakdev",
    address: "Plot 14, Sindhu Bhavan Marg, Bodakdev",
    amen: ["Vistara large format", "Rumble motion", "Recliners", "Valet"],
    screens: ["Vistara", "Rumble", "Lounge", "Screen 4", "Screen 5"],
    km: "2.4 km",
    open: "Open till 1:30 am",
  },
  {
    slug: "surat-vesu",
    city: "Surat",
    local: "સુરત",
    name: "Interval Vesu",
    area: "Vesu",
    address: "Third floor, Vesu Main Road, near VIP Circle",
    amen: ["Laser projection", "Recliner lounge", "Kids' corner"],
    screens: ["Screen 1 Laser", "Lounge", "Screen 3", "Screen 4"],
    km: "264 km",
    open: "Open till 1:00 am",
  },
  {
    slug: "vadodara-alkapuri",
    city: "Vadodara",
    local: "વડોદરા",
    name: "Interval Alkapuri",
    area: "Alkapuri",
    address: "R.C. Dutt Road, Alkapuri",
    amen: ["Rumble motion", "Recliner rows", "Rooftop café"],
    screens: ["Rumble", "Screen 2 Laser", "Screen 3"],
    km: "112 km",
    open: "Open till 12:45 am",
  },
  {
    slug: "rajkot-race-course",
    city: "Rajkot",
    local: "રાજકોટ",
    name: "Interval Race Course",
    area: "Ring Road",
    address: "Ring Road, opposite Race Course Garden",
    amen: ["All-recliner lounge", "Laser", "Family boxes"],
    screens: ["Screen 1 Laser", "Lounge", "Screen 3"],
    km: "216 km",
    open: "Open till 1:00 am",
  },
];

const OFFERS = [
  {
    big: "₹99",
    sm: "",
    title: "Tuesdays",
    copy: "Every Classic seat, every show, every Tuesday.",
    code: "TUESDAY99",
    tint: "ember",
  },
  {
    big: "20%",
    sm: "off",
    title: "Narmada Bank cards",
    copy: "Up to ₹200 off tickets, any day of the week.",
    code: "NARMADA20",
  },
  {
    big: "25%",
    sm: "off",
    title: "Students",
    copy: "Monday to Thursday, shows before 6 pm. Bring your college ID.",
    code: "STUDENT",
  },
  {
    big: "30%",
    sm: "off",
    title: "Seniors' matinee",
    copy: "Guests 60 and over, any show before 5 pm.",
    code: "SENIOR",
  },
];

const TODAY = new Date(2026, 11, 19);
const days = Array.from({ length: 7 }, (_, i) => new Date(TODAY.getTime() + i * 864e5));
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
}

function shows(filmId, cinemaIdx, dayIdx) {
  const r = rng(filmId * 31 + cinemaIdx * 7 + dayIdx * 101);
  const slots = [
    "09:40",
    "10:30",
    "11:55",
    "13:15",
    "14:40",
    "16:05",
    "17:30",
    "18:50",
    "20:15",
    "21:30",
    "22:45",
  ];
  const c = CINEMAS[cinemaIdx];
  return slots
    .filter(() => r() > 0.55)
    .slice(0, 6)
    .map((t, i) => {
      const x = r();
      const [h, m] = t.split(":").map(Number);
      const late = h >= 18;
      return {
        id: `${filmId}-${cinemaIdx}-${dayIdx}-${i}`,
        t,
        label: `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h >= 12 ? "pm" : "am"}`,
        screen: c.screens[Math.floor(r() * c.screens.length)],
        av:
          x > 0.93
            ? "sold"
            : x > (late ? 0.55 : 0.8)
              ? "full"
              : x > (late ? 0.25 : 0.55)
                ? "busy"
                : "go",
      };
    });
}

const AV = { go: "Available", busy: "Filling fast", full: "Almost full", sold: "Sold out" };

const I18N = {
  en: {
    movies: "Movies",
    cinemas: "Cinemas",
    offers: "Offers",
    help: "Help",
    book: "Book tickets",
    trailer: "Trailer",
    now: "Now showing",
    soon: "Coming soon",
    ask: "Ask Interval",
  },
  gu: {
    movies: "ફિલ્મો",
    cinemas: "સિનેમા",
    offers: "ઑફર",
    help: "મદદ",
    book: "ટિકિટ બુક કરો",
    trailer: "ટ્રેલર",
    now: "હાલમાં ચાલે છે",
    soon: "ટૂંક સમયમાં",
    ask: "ઇન્ટરવલને પૂછો",
  },
  hi: {
    movies: "फ़िल्में",
    cinemas: "सिनेमा",
    offers: "ऑफ़र",
    help: "मदद",
    book: "टिकट बुक करें",
    trailer: "ट्रेलर",
    now: "अभी चल रही हैं",
    soon: "जल्द आ रही हैं",
    ask: "इंटरवल से पूछें",
  },
};

function setLang(l) {
  document.documentElement.lang = l;
  $$("[data-t]").forEach((el) => (el.textContent = I18N[l][el.dataset.t]));
  localStorage.setItem("c-lang", l);
}

function navHTML(active = "") {
  const links = ["movies", "cinemas", "offers", "help"]
    .map(
      (k) =>
        `<a href="index.html#${k}" ${active === k ? 'aria-current="page"' : ""} data-t="${k}">${I18N.en[k]}</a>`,
    )
    .join("");
  return `<header class="nav"><div class="wrap">
    <a class="brand" href="index.html" aria-label="Interval home"><span class="brand-mark"></span>Interval</a>
    <nav class="nav-links" aria-label="Primary">${links}</nav>
    <div class="nav-right">
      <button class="city-btn" aria-label="City: Ahmedabad">${icon("pin")}Ahmedabad</button>
      <div class="seg" role="group" aria-label="Language">
        <span class="thumb"></span>
        <button aria-pressed="true" data-lang="en">EN</button><button aria-pressed="false" data-lang="gu" lang="gu">ગુ</button><button aria-pressed="false" data-lang="hi" lang="hi">हि</button>
      </div>
      <button class="icon-btn" aria-label="Search">${icon("search")}</button>
      <button class="icon-btn hide-sm" aria-label="Account">${icon("user")}</button>
    </div>
  </div></header>`;
}

function footHTML() {
  return `<footer class="foot"><div class="wrap">
    <div class="foot-grid">
      <div><a class="brand" href="index.html"><span class="brand-mark"></span>Interval</a><p style="margin-top:12px;max-width:34ch">Four cinemas across Gujarat. Recliners, real chai and the best seat in the house, picked in seconds.</p></div>
      <div><h4>Watch</h4><ul><li><a href="#">Now showing</a></li><li><a href="#">Coming soon</a></li><li><a href="#">Formats</a></li></ul></div>
      <div><h4>Visit</h4><ul><li><a href="#">Ahmedabad</a></li><li><a href="#">Surat</a></li><li><a href="#">Vadodara</a></li><li><a href="#">Rajkot</a></li></ul></div>
      <div><h4>Help</h4><ul><li><a href="#">My bookings</a></li><li><a href="#">Refunds</a></li><li><a href="#">WhatsApp us</a></li></ul></div>
    </div>
    <div class="foot-base"><span>© 2026 Interval Cinemas Pvt. Ltd.</span><span>This product uses the TMDB API but is not endorsed or certified by TMDB.</span></div>
  </div></footer>`;
}

function mountChrome(active) {
  document.body.insertAdjacentHTML("afterbegin", navHTML(active));
  if (!document.body.dataset.nofoot) document.body.insertAdjacentHTML("beforeend", footHTML());
  document.body.insertAdjacentHTML(
    "beforeend",
    `<div class="scrim" id="scrim"></div><div class="trailer" id="trailer" role="dialog" aria-modal="true" aria-label="Trailer"><button class="close" aria-label="Close trailer">${icon("close")}</button><div class="frame"></div></div>`,
  );
  const nav = $(".nav");
  const onScroll = () => nav.classList.toggle("scrolled", scrollY > 8);
  addEventListener("scroll", onScroll, { passive: true });
  onScroll();
  $$(".seg").forEach(segment);
  $$(".nav .seg button").forEach((b) => b.addEventListener("click", () => setLang(b.dataset.lang)));
  const saved = localStorage.getItem("c-lang");
  if (saved && saved !== "en") $(`.nav .seg [data-lang="${saved}"]`).click();
  $("#scrim").addEventListener("click", closeTrailer);
  $("#trailer .close").addEventListener("click", closeTrailer);
  addEventListener("keydown", (e) => e.key === "Escape" && closeTrailer());
}

function segment(seg) {
  const thumb = $(".thumb", seg);
  const move = () => {
    const on = $('[aria-pressed="true"]', seg);
    if (!on || !thumb) return;
    thumb.style.left = on.offsetLeft + "px";
    thumb.style.width = on.offsetWidth + "px";
  };
  $$("button", seg).forEach((b) =>
    b.addEventListener("click", () => {
      $$("button", seg).forEach((x) => x.setAttribute("aria-pressed", x === b));
      move();
      seg.dispatchEvent(new CustomEvent("change", { detail: b.dataset.v }));
    }),
  );
  document.fonts.ready.then(move);
  move();
}

let lastFocus;
function openTrailer(key) {
  if (!key) return;
  lastFocus = document.activeElement;
  $("#trailer .frame").innerHTML =
    `<iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(key)}?autoplay=1&rel=0&modestbranding=1" title="Trailer" referrerpolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>`;
  $("#scrim").classList.add("on");
  $("#trailer").classList.add("on");
  $("#trailer .close").focus();
}

function closeTrailer() {
  if (!$("#trailer.on")) return;
  $("#scrim").classList.remove("on");
  $("#trailer").classList.remove("on");
  setTimeout(() => ($("#trailer .frame").innerHTML = ""), 400);
  lastFocus?.focus();
}

function reveal(root = document) {
  const io = new IntersectionObserver(
    (es) =>
      es.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add("in");
          io.unobserve(e.target);
        }
      }),
    { rootMargin: "0px 0px -8% 0px" },
  );
  $$(".rv", root).forEach((el) => io.observe(el));
}

function railArrows(section) {
  const rail = $(".rail", section);
  const [prev, next] = $$(".arrow", section);
  if (!prev) return;
  const sync = () => {
    prev.disabled = rail.scrollLeft < 4;
    next.disabled = rail.scrollLeft + rail.clientWidth > rail.scrollWidth - 4;
  };
  const step = (d) =>
    rail.scrollBy({ left: d * rail.clientWidth * 0.8, behavior: reduced ? "auto" : "smooth" });
  prev.addEventListener("click", () => step(-1));
  next.addEventListener("click", () => step(1));
  rail.addEventListener("scroll", sync, { passive: true });
  addEventListener("resize", sync);
  sync();
}

function hydrateIcons(root = document) {
  $$("[data-i]", root).forEach((el) => el.insertAdjacentHTML("afterbegin", icon(el.dataset.i)));
  $$("[data-i-end]", root).forEach((el) =>
    el.insertAdjacentHTML("beforeend", icon(el.dataset.iEnd)),
  );
}
