const IMG = "https://image.tmdb.org/t/p/";
const ALL = [...FILMS.nowShowing, ...FILMS.comingSoon];
const film = (id) => ALL.find((f) => String(f.id) === String(id)) || FILMS.nowShowing[0];
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const $ = (s, el = document) => el.querySelector(s);

const LANGS = { en: "English", hi: "Hindi", te: "Telugu", ml: "Malayalam", gu: "Gujarati", ta: "Tamil" };

const CINEMAS = [
  { slug: "sindhu-bhavan", name: "Interval Sindhu Bhavan", area: "Bodakdev, Ahmedabad", km: "2.1 km", halls: ["Vistara", "Rumble", "The Lounge", "Screen 4"], amenities: ["Vistara large format", "Rumble motion seats", "Recliner lounge", "Valet"], rows: 17, perRow: 30, aisles: [5, 23] },
  { slug: "vesu", name: "Interval Vesu", area: "VIP Circle, Surat", km: "264 km", halls: ["Screen 1", "The Lounge", "Screen 3"], amenities: ["Laser projection", "Recliner lounge", "Kids' corner"], rows: 14, perRow: 22, aisles: [3, 17] },
  { slug: "alkapuri", name: "Interval Alkapuri", area: "R.C. Dutt Road, Vadodara", km: "112 km", halls: ["Rumble", "Screen 2", "Screen 3"], amenities: ["Rumble motion seats", "Recliner rows", "Rooftop café"], rows: 8, perRow: 16, aisles: [7] },
  { slug: "race-course", name: "Interval Race Course", area: "Ring Road, Rajkot", km: "216 km", halls: ["Screen 1", "Lounge", "Screen 3"], amenities: ["All-recliner lounge", "Laser projection", "Family boxes"], rows: 13, perRow: 20, aisles: [3, 15] },
];

const PRICES = { Classic: 220, Prime: 320, Recliner: 560 };

const rng = (seed) => {
  let h = 2166136261;
  for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 4294967296;
};

const SLOTS = ["10:05", "11:30", "12:50", "14:15", "15:40", "17:20", "18:45", "19:30", "20:10", "21:00", "22:30", "23:15"];

const days = () =>
  Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + i);
    return d;
  });

const shows = (f, cinema, day) => {
  const r = rng(`${f.id}${cinema.slug}${day.toDateString()}`);
  const n = 3 + Math.floor(r() * 3);
  const picked = SLOTS.filter(() => r() < n / SLOTS.length + 0.12).slice(0, 5);
  const now = new Date();
  return picked.map((t) => {
    const [h, m] = t.split(":").map(Number);
    const at = new Date(day);
    at.setHours(h, m);
    const left = r();
    return { t, at, hall: cinema.halls[Math.floor(r() * cinema.halls.length)], left, past: at - now < 5 * 60000 };
  });
};

const time12 = (t) => {
  const [h, m] = t.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
};

const runtime = (m) => (m ? `${Math.floor(m / 60)}h ${m % 60}m` : "");
const fmtDay = (d, i) => (i === 0 ? "Today" : i === 1 ? "Tomorrow" : d.toLocaleDateString("en-IN", { weekday: "short" }));
const inr = (n) => "₹" + n.toLocaleString("en-IN");
const meta = (f) => [f.cert, runtime(f.runtime), f.genres.slice(0, 2).join(", "), LANGS[f.lang] || f.lang.toUpperCase()].filter(Boolean).join(" · ");
const availability = (left) => (left < 0.18 ? ["low", "Almost full"] : left < 0.42 ? ["hot", "Filling fast"] : ["ok", "Available"]);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const I = {
  play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.6v12.8a1 1 0 0 0 1.5.86l10.2-6.4a1 1 0 0 0 0-1.72L9.5 4.74A1 1 0 0 0 8 5.6Z"/></svg>',
  ticket: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8.5V6a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v2.5a3.5 3.5 0 0 0 0 7V18a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-2.5a3.5 3.5 0 0 0 0-7Z"/><path d="M14 5v2m0 3v4m0 3v2"/></svg>',
  pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s7-6.2 7-11.5a7 7 0 1 0-14 0C5 14.8 12 21 12 21Z"/><circle cx="12" cy="9.5" r="2.5"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="8.5" r="4"/><path d="M4.5 20c1.4-3.6 4.2-5.5 7.5-5.5s6.1 1.9 7.5 5.5"/></svg>',
  left: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 5-7 7 7 7"/></svg>',
  right: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 5 7 7-7 7"/></svg>',
  down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  mic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/></svg>',
  send: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5m-6 6 6-6 6 6"/></svg>',
  chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 18.5V6.5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2H9.2L5 18.5Z"/><path d="M9 9.5h6M9 12.5h3.5"/></svg>',
  star: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="m12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8L12 3.6Z"/></svg>',
  bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15L6 16Z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  minus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 12h14"/></svg>',
  wheel: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="4.5" r="1.5"/><path d="M10 8v6h5l2.5 5M10 11h5"/><path d="M8 12.2a5 5 0 1 0 6.6 6.3"/></svg>',
};

function topbar(active) {
  const links = [
    ["Films", "index.html#now"],
    ["Cinemas", "index.html#cinemas"],
    ["Offers", "index.html#offers"],
  ];
  document.body.insertAdjacentHTML(
    "afterbegin",
    `<header class="topbar" id="topbar">
      <a class="mark" href="index.html" aria-label="Interval home"><i></i>Interval</a>
      <nav class="nav" aria-label="Main">${links.map(([l, h]) => `<a href="${h}"${l === active ? ' aria-current="page"' : ""}>${l}</a>`).join("")}</nav>
      <span class="spacer"></span>
      <button class="city" aria-label="City: Ahmedabad">${I.pin}Ahmedabad</button>
      <div class="lang" role="group" aria-label="Language"><button aria-pressed="true">EN</button><button aria-pressed="false" lang="gu">ગુ</button><button aria-pressed="false" lang="hi">हि</button></div>
      <button class="icon-btn" aria-label="Search">${I.search}</button>
      <button class="icon-btn" aria-label="Account">${I.user}</button>
    </header>`,
  );
  const bar = $("#topbar");
  const onScroll = () => bar.classList.toggle("solid", scrollY > 24);
  addEventListener("scroll", onScroll, { passive: true });
  onScroll();
  bar.querySelectorAll(".lang button").forEach((b) =>
    b.addEventListener("click", () => bar.querySelectorAll(".lang button").forEach((x) => x.setAttribute("aria-pressed", x === b))),
  );
}

function footer() {
  document.body.insertAdjacentHTML(
    "beforeend",
    `<footer class="footer">
      <div class="footer-grid">
        <div><a class="mark" href="index.html"><i></i>Interval</a><p style="max-width:34ch;margin:14px 0 0">Cinemas in Ahmedabad, Surat, Vadodara and Rajkot. Book here, on WhatsApp, or just ask.</p></div>
        <div><h4>Watch</h4><ul><li><a href="index.html#now">Now showing</a></li><li><a href="index.html#soon">Coming soon</a></li><li><a href="index.html#offers">Offers</a></li></ul></div>
        <div><h4>Cinemas</h4><ul>${CINEMAS.map((c) => `<li><a href="index.html#cinemas">${c.name.replace("Interval ", "")}</a></li>`).join("")}</ul></div>
        <div><h4>Help</h4><ul><li><a href="#">Find my booking</a></li><li><a href="#">Refunds</a></li><li><a href="#">Accessibility</a></li></ul></div>
      </div>
      <div class="legal"><span>© 2026 Interval Cinemas</span><span>This product uses the TMDB API but is not endorsed or certified by TMDB.</span></div>
    </footer>`,
  );
}

function askPill(onOpen) {
  const lines = ["2 seats for Dune tonight, after 8", "આજે રાત્રે કોઈ થ્રિલર?", "Recliners for Ramayana on Sunday", "कल शाम की कोई फैमिली फ़िल्म"];
  document.body.insertAdjacentHTML(
    "beforeend",
    `<button class="ask material" id="ask" aria-label="Ask Interval to book">
      <span class="orb">${I.chat}</span>
      <span class="say"><b>Ask Interval</b> &nbsp;<span id="ask-line">${lines[0]}</span></span>
      <span class="mic" aria-hidden="true">${I.mic}</span>
    </button>`,
  );
  const ask = $("#ask");
  ask.addEventListener("click", () => (onOpen ? onOpen() : (location.href = "index.html#assistant")));
  let lastY = scrollY;
  addEventListener(
    "scroll",
    () => {
      if (Math.abs(scrollY - lastY) < 12) return;
      ask.classList.toggle("mini", scrollY > lastY && scrollY > 240);
      lastY = scrollY;
    },
    { passive: true },
  );
  if (reduced) return;
  let i = 0;
  const line = $("#ask-line");
  setInterval(() => {
    line.animate([{ opacity: 1 }, { opacity: 0, transform: "translateY(-6px)" }], { duration: 220, fill: "forwards" }).onfinish = () => {
      line.textContent = lines[(i = (i + 1) % lines.length)];
      line.animate([{ opacity: 0, transform: "translateY(6px)" }, { opacity: 1, transform: "none" }], { duration: 420, easing: "cubic-bezier(.16,1,.3,1)", fill: "forwards" });
    };
  }, 3600);
}

function tilt(root = document) {
  if (reduced || !matchMedia("(hover: hover)").matches) return;
  root.querySelectorAll(".lift").forEach((el) => {
    el.addEventListener("pointermove", (e) => {
      const r = el.getBoundingClientRect();
      el.style.setProperty("--ry", `${((e.clientX - r.left) / r.width - 0.5) * 7}deg`);
      el.style.setProperty("--rx", `${((e.clientY - r.top) / r.height - 0.5) * -7}deg`);
    });
    el.addEventListener("pointerleave", () => {
      el.style.removeProperty("--rx");
      el.style.removeProperty("--ry");
    });
  });
}

function railNav(root = document) {
  root.querySelectorAll("[data-rail]").forEach((nav) => {
    const rail = document.getElementById(nav.dataset.rail);
    const [prev, next] = nav.querySelectorAll("button");
    const sync = () => {
      prev.disabled = rail.scrollLeft < 8;
      next.disabled = rail.scrollLeft + rail.clientWidth > rail.scrollWidth - 8;
    };
    prev.onclick = () => rail.scrollBy({ left: -rail.clientWidth * 0.85, behavior: "smooth" });
    next.onclick = () => rail.scrollBy({ left: rail.clientWidth * 0.85, behavior: "smooth" });
    rail.addEventListener("scroll", sync, { passive: true });
    sync();
  });
}

function trailer(key) {
  if (!key) return;
  document.body.insertAdjacentHTML(
    "beforeend",
    `<div class="scrim" id="t-scrim"></div><div class="trailer" id="t-sheet" role="dialog" aria-modal="true" aria-label="Trailer"></div>`,
  );
  const scrim = $("#t-scrim");
  const sheet = $("#t-sheet");
  const close = () => {
    scrim.classList.remove("on");
    sheet.classList.remove("on");
    setTimeout(() => (sheet.innerHTML = ""), 400);
    $("#t-close")?.remove();
  };
  scrim.onclick = close;
  addEventListener("keydown", (e) => e.key === "Escape" && close());
  return () => {
    sheet.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${key}?autoplay=1&rel=0&modestbranding=1&playsinline=1" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen title="Trailer"></iframe>`;
    scrim.classList.add("on");
    sheet.classList.add("on");
    document.body.insertAdjacentHTML("beforeend", `<button class="icon-btn btn-ghost trailer-close" id="t-close" aria-label="Close trailer">${I.close}</button>`);
    $("#t-close").onclick = close;
    $("#t-close").focus();
  };
}

function spill(path, target = document.documentElement) {
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.src = IMG + "w92" + path;
  img.onload = () => {
    const c = document.createElement("canvas");
    c.width = 12;
    c.height = 7;
    const x = c.getContext("2d");
    x.drawImage(img, 0, 0, 12, 7);
    const d = x.getImageData(0, 0, 12, 7).data;
    let r = 0, g = 0, b = 0, w = 0;
    for (let i = 0; i < d.length; i += 4) {
      const max = Math.max(d[i], d[i + 1], d[i + 2]);
      const min = Math.min(d[i], d[i + 1], d[i + 2]);
      const k = (max - min + 8) * (max > 30 ? 1 : 0.2);
      r += d[i] * k;
      g += d[i + 1] * k;
      b += d[i + 2] * k;
      w += k;
    }
    const [h, s] = hsl(r / w, g / w, b / w);
    const sat = h > 185 && h < 300 ? Math.min(s, 0.1) : Math.min(s, 0.42);
    target.style.setProperty("--spill", `hsl(${h} ${sat * 100}% 14%)`);
  };
}

function hsl(r, g, b) {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
