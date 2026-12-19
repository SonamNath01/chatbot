(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const screen = document.body.dataset.screen;
  const q = new URLSearchParams(location.search);
  const demo = q.has("demo");
  const esc = (s) =>
    String(s ?? "").replace(
      /[&<>"']/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
    );

  const svg = (d, extra = "") =>
    `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${d}</svg>`;
  const I = {
    play: `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M7 4.5v15l12.5-7.5z" fill="currentColor"/></svg>`,
    pause: `<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M7 4h3.5v16H7zM13.5 4H17v16h-3.5z" fill="currentColor"/></svg>`,
    back: svg('<path d="M15 5l-7 7 7 7"/>'),
    next: svg('<path d="M5 12h14M13 6l6 6-6 6"/>'),
    close: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
    plus: svg('<path d="M12 5v14M5 12h14"/>'),
    minus: svg('<path d="M5 12h14"/>'),
    pin: svg(
      '<path d="M12 21s-6.5-5.8-6.5-11a6.5 6.5 0 0113 0c0 5.2-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
    ),
    mic: svg(
      '<rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5.5 11a6.5 6.5 0 0013 0M12 17.5V21"/>',
    ),
    send: svg('<path d="M12 19V5M6 11l6-6 6 6"/>'),
    copy: svg(
      '<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2h2"/>',
    ),
    check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
    wheel: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="4.5" r="1.6" fill="currentColor" stroke="none"/><path d="M11 8v5h5l2.5 5M8 11.2A5 5 0 1015.5 18"/></svg>`,
    bell: svg('<path d="M6 16V11a6 6 0 0112 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 004 0"/>'),
  };

  const oklch = (r, g, b) => {
    const lin = (c) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    const [R, G, B] = [r, g, b].map(lin);
    const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
    const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
    const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
    return [
      0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    ];
  };

  const build = (c, h) => ({
    deep: `oklch(0.31 ${Math.min(c * 0.8, 0.09).toFixed(3)} ${h.toFixed(1)})`,
    mid: `oklch(0.75 ${(c < 0.02 ? c : Math.min(Math.max(c * 1.2, 0.07), 0.14)).toFixed(3)} ${h.toFixed(1)})`,
    light: `oklch(0.93 ${Math.min(c * 0.35, 0.04).toFixed(3)} ${h.toFixed(1)})`,
  });
  const hashPal = (f) => build(0.08, IV.hash(f.slug) * 360);

  const extract = (f) =>
    new Promise((res) => {
      const url = IV.img(f, "poster", "w92");
      if (!url) return res(hashPal(f));
      const im = new Image();
      im.crossOrigin = "anonymous";
      im.onload = () => {
        try {
          const cv = document.createElement("canvas");
          cv.width = 23;
          cv.height = 34;
          const x = cv.getContext("2d", { willReadFrequently: true });
          x.drawImage(im, 0, 0, 23, 34);
          const d = x.getImageData(0, 0, 23, 34).data;
          const bins = Array.from({ length: 18 }, () => ({ w: 0, a: 0, b: 0 }));
          for (let i = 0; i < d.length; i += 4) {
            const [L, a, b] = oklch(d[i], d[i + 1], d[i + 2]);
            const c = Math.hypot(a, b);
            if (L < 0.18 || L > 0.96 || c < 0.025) continue;
            const bin = bins[Math.floor((((Math.atan2(b, a) * 180) / Math.PI + 360) % 360) / 20)];
            const w = c * (1 - Math.abs(L - 0.6));
            bin.w += w;
            bin.a += a * w;
            bin.b += b * w;
          }
          const top = bins.reduce((p, q) => (q.w > p.w ? q : p));
          if (top.w < 0.4) return res(build(0.012, IV.hash(f.slug) * 360));
          const a = top.a / top.w;
          const b = top.b / top.w;
          res(build(Math.hypot(a, b), ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360));
        } catch {
          res(hashPal(f));
        }
      };
      im.onerror = () => res(hashPal(f));
      im.src = url;
    });

  const pals = new Map();
  const palette = (f) => {
    if (!pals.has(f.slug)) pals.set(f.slug, extract(f));
    return pals.get(f.slug);
  };
  const paint = (el, f) =>
    palette(f).then((p) => {
      el.style.setProperty("--fd", p.deep);
      el.style.setProperty("--fm", p.mid);
      el.style.setProperty("--fl", p.light);
    });
  let themeFor = null;
  const setTone = (f) => {
    themeFor = f.slug;
    palette(f).then(() => themeFor === f.slug && paint(document.documentElement, f));
  };
  const paintAll = (root = document) =>
    $$("[data-pal]", root).forEach((el) => paint(el, IV.film(el.dataset.pal)));

  const media = (f, kind, cls = "", size, lazy) => {
    if (size === "hero" && IV.img(f, kind)) {
      const u = (z) => IV.img(f, kind, z);
      return `<div class="media ${cls}"><img src="${u("w1280")}" srcset="${u("w780")} 780w, ${u("w1280")} 1280w, ${u("original")} 2400w" sizes="100vw" alt="" decoding="async"></div>`;
    }
    const url = IV.img(f, kind, size);
    return `<div class="media ${cls}">${url ? `<img src="${url}" alt=""${lazy ? ' loading="lazy"' : ""} decoding="async">` : ""}</div>`;
  };
  const meta = (f) =>
    [f.cert, IV.runtime(f.runtime), f.lang, f.genres.slice(0, 2).join(", ")].filter(Boolean);
  const metaLine = (f) =>
    meta(f)
      .map((m) => `<span>${esc(m)}</span>`)
      .join("");
  const tsize = (f) => (f.title.length > 26 ? "xl" : f.title.length > 14 ? "l" : "");
  const filmTitle = (f, tag = "span", cls = "") =>
    `<${tag} class="${cls}" data-film-title="${esc(f.slug)}">${esc(IV.title(f))}</${tag}>`;
  const filmUrl = (f) => `film.html?film=${encodeURIComponent(f.slug)}`;
  const seatsUrl = (f, s) =>
    `seats.html?film=${encodeURIComponent(f.slug)}&show=${encodeURIComponent(s.id)}`;
  const mins = (t) => {
    const [h, m] = t.split(":").map(Number);
    return h * 60 + m;
  };
  const clock = (m) => {
    const h = Math.floor(m / 60) % 24;
    return `${((h + 11) % 12) + 1}:${String(m % 60).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
  };
  const home = screen === "home" || screen === "chat";
  const cinema = IV.cinemas[0];

  const bar = () => `
    <header class="bar" id="bar">
      <div class="bar-in wrap">
        ${screen === "seats" ? `<a class="icon-btn" href="${filmUrl(IV.film())}#showtimes" aria-label="Back to showtimes">${I.back}</a>` : ""}
        <a class="mark" href="home.html">Interval</a>
        <nav class="nav" aria-label="Main">
          <a href="${home ? "" : "home.html"}#films" data-t="films">Films</a>
          <a href="${home ? "" : "home.html"}#cinemas" data-t="cinemas">Cinemas</a>
          <a href="${home ? "" : "home.html"}#offers" data-t="offers">Offers</a>
        </nav>
        <div class="bar-end">
          <button class="city" type="button">${I.pin}<span data-t="city">Ahmedabad</span></button>
          <div class="langs" role="group" aria-label="Language">
            <button type="button" data-lang="en" aria-label="English">EN</button>
            <button type="button" data-lang="gu" aria-label="Gujarati">ગુ</button>
            <button type="button" data-lang="hi" aria-label="Hindi">हि</button>
          </div>
        </div>
      </div>
    </header>`;

  const footer = () => `
    <footer class="foot">
      <div class="wrap foot-in">
        <div class="foot-brand">
          <span class="mark mark-xl">Interval</span>
          <p>Four cinemas in Ahmedabad, Surat, Vadodara and Rajkot.</p>
        </div>
        <nav class="foot-nav" aria-label="Footer">
          <a href="home.html#films">Films</a><a href="home.html#cinemas">Cinemas</a><a href="home.html#offers">Offers</a>
          <a href="#">Help</a><a href="#">My bookings</a><a href="#">Gift cards</a>
        </nav>
        <p class="foot-small">© 2026 Interval Cinemas Pvt. Ltd.${IV.real ? ` <span class="tmdb">${esc(IV.attribution)}</span>` : ""}</p>
      </div>
    </footer>`;

  const trailerDialog = () => `
    <dialog class="trailer" id="trailer" aria-label="Trailer">
      <div class="trailer-frame" id="trailer-frame"></div>
      <button class="icon-btn trailer-close" type="button" aria-label="Close trailer" data-close>${I.close}</button>
    </dialog>`;

  const openTrailer = (f) => {
    const d = $("#trailer");
    $("#trailer-frame").innerHTML = f.trailer
      ? `<iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(f.trailer)}?autoplay=1&rel=0" title="${esc(f.title)} trailer" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>`
      : `<div class="media"></div><p class="trailer-none">No trailer for ${esc(f.title)} yet</p>`;
    d.showModal();
  };
  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-trailer]");
    if (t) openTrailer(IV.film(t.dataset.trailer));
    if (e.target.closest("[data-close]") || e.target.id === "trailer") {
      $("#trailer").close();
    }
  });

  const cut = (els) =>
    els.forEach((el, i) => {
      if (!el) return;
      el.classList.remove("cut");
      void el.offsetWidth;
      el.style.animationDelay = `${i * 70}ms`;
      el.classList.add("cut");
    });

  /* ---------- home ---------- */
  const renderHome = () => {
    const feat = IV.now.slice(0, 4);
    const f0 = feat[0];
    const today = (f) =>
      IV.shows(f.slug, cinema.slug, 0)
        .filter((s) => s.state !== "soldout")
        .slice(0, 4);
    const soonDays = (f) =>
      f.release ? Math.round((new Date(f.release) - Date.now()) / 864e5) : f.rel;
    const soonDate = (f) => {
      const d = f.release ? new Date(f.release) : new Date(Date.now() + f.rel * 864e5);
      return {
        d: d.getDate(),
        m: d.toLocaleDateString("en-IN", { month: "short" }),
        w: d.toLocaleDateString("en-IN", { weekday: "long" }),
      };
    };

    return `
    ${bar()}
    <main>
      <section class="hero" aria-label="Featured films">
        <div class="hero-media" id="hero-media">${media(f0, "backdrop", "on", "hero")}</div>
        <div class="scrim"></div>
        <div class="hero-body wrap">
          <p class="meta" id="hero-meta">${metaLine(f0)}</p>
          <h1 class="display hero-title ${tsize(f0)}" id="hero-title">${filmTitle(f0)}</h1>
          <p class="hero-tag" id="hero-tag">${esc(f0.tagline || f0.overview.split(". ")[0] + ".")}</p>
          <div class="actions">
            <a class="btn primary" id="hero-book" href="${filmUrl(f0)}"><span data-t="book">Book tickets</span></a>
            <button class="btn ghost" type="button" id="hero-trailer" data-trailer="${esc(f0.slug)}">${I.play}<span data-t="trailer">Watch trailer</span></button>
          </div>
        </div>
        <div class="hero-reel wrap">
          <ol class="reel" id="reel">
            ${feat
              .map(
                (
                  f,
                  i,
                ) => `<li><button type="button" data-feat="${i}" aria-current="${i === 0}" style="--d:7s">
                  <span class="reel-t">${esc(f.title)}</span><span class="reel-bar"><i></i></span></button></li>`,
              )
              .join("")}
          </ol>
          <button class="icon-btn ghosty" type="button" id="reel-pause" aria-label="Pause featured films" aria-pressed="false">${I.pause}</button>
        </div>
      </section>

      <section class="films wrap" id="films" aria-labelledby="films-h">
        <div class="sec-head">
          <h2 class="h2" id="films-h" data-t="now">Now showing</h2>
          <p class="sec-note">${IV.now.length} films across four cinemas this week</p>
        </div>
        <div class="rail-ctrl" aria-hidden="true">
          <button class="icon-btn" type="button" tabindex="-1" data-rail="-1">${I.back}</button>
          <button class="icon-btn" type="button" tabindex="-1" data-rail="1">${I.next}</button>
        </div>
        <ol class="rail" id="rail">
          ${IV.now
            .map((f) => {
              const nx = today(f)[0];
              return `<li><a class="card" href="${filmUrl(f)}" data-pal="${esc(f.slug)}">
                ${media(f, "poster", "card-media", "w342", true)}
                <span class="plate">
                  ${filmTitle(f, "span", "card-title display")}
                  <span class="card-meta">${esc(IV.runtime(f.runtime))} · ${esc(f.lang)} · ${esc(f.cert)}</span>
                  <span class="card-next">${nx ? `Next today <b>${nx.label}</b>` : "Shows from tomorrow"}</span>
                </span>
              </a></li>`;
            })
            .join("")}
        </ol>
      </section>

      <section class="soon" aria-labelledby="soon-h">
        <div class="wrap sec-head">
          <h2 class="h2" id="soon-h" data-t="soon">Coming soon</h2>
          <p class="sec-note">Advance booking opens a week before release</p>
        </div>
        <div class="soon-scroll">
          <ol class="soon-track wrap">
            ${IV.soon
              .map((f) => {
                const d = soonDate(f);
                const n = soonDays(f);
                return `<li class="soon-item" data-pal="${esc(f.slug)}">
                  <p class="soon-when"><span class="soon-d display">${d.d}</span><span class="soon-m">${d.m}<br><em>${n <= 1 ? "Tomorrow" : `In ${n} days`}</em></span></p>
                  ${media(f, "backdrop", "soon-media", "w780")}
                  ${filmTitle(f, "h3", "soon-title display")}
                  <p class="soon-meta">${esc(f.genres.slice(0, 2).join(", "))} · ${esc(f.lang)}</p>
                  <button class="btn quiet" type="button" data-remind aria-pressed="false">${I.bell}<span>Remind me</span></button>
                </li>`;
              })
              .join("")}
          </ol>
        </div>
      </section>

      <section class="cinemas wrap" id="cinemas" aria-labelledby="cin-h">
        <div class="sec-head">
          <h2 class="h2" id="cin-h" data-t="cinemas">Cinemas</h2>
          <p class="sec-note">Recliners, laser projection and real kitchens in every one</p>
        </div>
        <ul class="cin-list">
          ${IV.cinemas
            .map(
              (c, i) => `<li class="cin">
                <button class="cin-row" type="button" aria-expanded="${i === 0}" aria-controls="cin-${i}">
                  <span class="cin-city display">${esc(c.city[0].toUpperCase() + c.city.slice(1))}</span>
                  <span class="cin-name">${esc(c.name)}<small>${c.screens} screens</small></span>
                  <span class="cin-plus">${I.plus}</span>
                </button>
                <div class="cin-detail" id="cin-${i}"><div>
                  <p class="cin-addr">${esc(c.address)}</p>
                  <ul class="tags">${c.amenities.map((a) => `<li>${esc(a)}</li>`).join("")}</ul>
                  <p class="cin-links"><a class="btn quiet" href="#">Showtimes here</a><a class="btn quiet" href="#">${I.pin}<span>Directions</span></a></p>
                </div></div>
              </li>`,
            )
            .join("")}
        </ul>
      </section>

      <section class="offers wrap" id="offers" aria-labelledby="off-h">
        <div class="sec-head offers-head">
          <h2 class="h2" id="off-h" data-t="offers">Offers</h2>
          <p class="sec-note">Applied at checkout when you're eligible. No codes to hunt for.</p>
        </div>
        <ul class="offer-list">
          ${IV.offers
            .map(
              (o) => `<li class="offer">
                <h3>${esc(o.title)}</h3>
                <p>${esc(o.desc)}</p>
                <button class="code" type="button" data-code="${esc(o.code)}" aria-label="Copy code ${esc(o.code)}">${esc(o.code)}${I.copy}</button>
              </li>`,
            )
            .join("")}
        </ul>
      </section>
    </main>
    ${footer()}
    <button class="ask" type="button" id="ask" aria-haspopup="dialog">
      <span class="ask-mark" aria-hidden="true"></span>
      <span class="ask-label" data-t="ask">Ask Interval</span>
      <span class="ask-hint">“Two recliners tonight, after 7”</span>
      <span class="ask-mic">${I.mic}</span>
    </button>
    ${chatDialog()}
    ${trailerDialog()}`;
  };

  const swapMedia = (wrap, f, kind, size) => {
    const next = document.createElement("div");
    next.innerHTML = media(f, kind, "", size);
    const el = next.firstElementChild;
    wrap.append(el);
    requestAnimationFrame(() => {
      el.classList.add("on");
      const old = [...wrap.children].slice(0, -1);
      setTimeout(() => old.forEach((o) => o.remove()), 700);
    });
  };

  const initHome = () => {
    const feat = IV.now.slice(0, 4);
    let at = 0;
    let paused = IV.reduced;
    let timer;
    const show = (i) => {
      at = (i + feat.length) % feat.length;
      const f = feat[at];
      swapMedia($("#hero-media"), f, "backdrop", "hero");
      $("#hero-meta").innerHTML = metaLine(f);
      $("#hero-title").className = `display hero-title ${tsize(f)}`;
      $("#hero-title").innerHTML = filmTitle(f);
      $("#hero-tag").textContent = f.tagline || f.overview.split(". ")[0] + ".";
      $("#hero-book").href = filmUrl(f);
      $("#hero-trailer").dataset.trailer = f.slug;
      cut([$("#hero-meta"), $("#hero-title"), $("#hero-tag")]);
      $$("#reel [data-feat]").forEach((b) => b.setAttribute("aria-current", b.dataset.feat == at));
      setTone(f);
      schedule();
    };
    const schedule = () => {
      clearTimeout(timer);
      if (!paused) timer = setTimeout(() => show(at + 1), 7000);
    };
    $("#reel").addEventListener("click", (e) => {
      const b = e.target.closest("[data-feat]");
      if (b) show(+b.dataset.feat);
    });
    const pause = $("#reel-pause");
    const syncPause = () => {
      pause.setAttribute("aria-pressed", paused);
      pause.setAttribute("aria-label", paused ? "Play featured films" : "Pause featured films");
      pause.innerHTML = paused ? I.play : I.pause;
      $("#reel").classList.toggle("paused", paused);
    };
    pause.addEventListener("click", () => {
      paused = !paused;
      syncPause();
      schedule();
    });
    syncPause();
    schedule();
    setTone(feat[0]);

    paintAll();
    $(".rail-ctrl").addEventListener("click", (e) => {
      const b = e.target.closest("[data-rail]");
      const r = $("#rail");
      if (b)
        r.scrollBy({
          left: b.dataset.rail * r.clientWidth * 0.8,
          behavior: IV.reduced ? "auto" : "smooth",
        });
    });

    $$(".cin-row").forEach((b) =>
      b.addEventListener("click", () =>
        b.setAttribute("aria-expanded", b.getAttribute("aria-expanded") !== "true"),
      ),
    );
    document.addEventListener("click", (e) => {
      const c = e.target.closest("[data-code]");
      if (c) {
        navigator.clipboard?.writeText(c.dataset.code).catch(() => {});
        c.classList.add("copied");
        setTimeout(() => c.classList.remove("copied"), 1400);
      }
      const r = e.target.closest("[data-remind]");
      if (r) {
        const on = r.getAttribute("aria-pressed") !== "true";
        r.setAttribute("aria-pressed", on);
        r.lastElementChild.textContent = on ? "We'll remind you" : "Remind me";
      }
    });
    initChat();
  };

  /* ---------- chat ---------- */
  const chatFilms = () => IV.now.slice(0, 3);
  const chatPick = () => {
    const f = chatFilms()[0];
    const s =
      IV.shows(f.slug, cinema.slug, 0).find(
        (x) => x.state !== "soldout" && mins(x.time) >= 17 * 60,
      ) || IV.shows(f.slug, cinema.slug, 0)[0];
    return { f, s };
  };
  const pickSeats = (rows, row, n) => {
    const r = rows.find((x) => x.row === row);
    const mid = r.blocks[1];
    for (let i = Math.floor((mid.length - n) / 2), k = 0; k < mid.length; k++) {
      const start = (i + (k % 2 ? -1 : 1) * Math.ceil(k / 2) + mid.length) % mid.length;
      const run = mid.slice(start, start + n);
      if (run.length === n && run.every((s) => !s.taken)) return run.map((s) => s.id);
    }
    return mid
      .filter((s) => !s.taken)
      .slice(0, n)
      .map((s) => s.id);
  };

  const miniMap = (rows, picked) => `
    <div class="mini" aria-label="Seat map preview, your seats ${picked.join(", ")}">
      <span class="mini-screen"></span>
      ${rows
        .map(
          (r) =>
            `<div class="mini-row ${r.cat}">${r.blocks
              .map(
                (b) =>
                  `<span class="mini-blk">${b.map((s) => `<i class="${picked.includes(s.id) ? "p" : s.taken ? "t" : ""}"></i>`).join("")}</span>`,
              )
              .join("")}</div>`,
        )
        .join("")}
    </div>`;

  const chatDialog = () => {
    const { f, s } = chatPick();
    const rows = IV.layout(s.id);
    const picked = pickSeats(rows, "H", 2);
    const prime = IV.cats.find((c) => c.id === "prime").price;
    const fee = 30 * picked.length;
    const total = prime * picked.length + fee;
    const card = (x) => {
      const sh = IV.shows(x.slug, cinema.slug, 0)
        .filter((y) => y.state !== "soldout" && mins(y.time) >= 15 * 60)
        .slice(0, 3);
      return `<article class="fcard" data-pal="${esc(x.slug)}">
        <a class="fcard-top" href="${filmUrl(x)}">${media(x, "backdrop", "fcard-media", "w780")}
          <span class="fcard-cap">${filmTitle(x, "span", "fcard-title display")}<span class="fcard-meta">${esc(x.cert)} · ${esc(IV.runtime(x.runtime))} · ${esc(x.lang)}</span></span></a>
        <div class="chips">${sh.map((y) => `<button type="button" class="chip ${y.state}" data-say="${esc(x.title)}, ${y.label}">${y.label}<small>${y.state === "filling" ? "Filling" : y.fmt}</small></button>`).join("")}</div>
      </article>`;
    };
    return `
    <dialog class="chat" id="chat" aria-labelledby="chat-h">
      <div class="chat-panel" data-pal="${esc(f.slug)}">
        <header class="chat-head">
          <span class="chat-avatar" aria-hidden="true"></span>
          <div><h2 id="chat-h" tabindex="-1" autofocus>Interval</h2><p>Books in English, ગુજરાતી or हिंदी · also on WhatsApp</p></div>
          <button class="icon-btn" type="button" data-chat-close aria-label="Close assistant">${I.close}</button>
        </header>
        <div class="chat-log" id="chat-log" aria-live="polite">
          <p class="msg me">Two seats tonight in Ahmedabad, something good that isn't too late</p>
          <div class="msg bot">
            <p>Three picks at ${esc(cinema.name)} tonight with seats together. Tap a time and I'll find you the best pair.</p>
            <div class="fcards">${chatFilms().map(card).join("")}</div>
          </div>
          <p class="msg me">${esc(f.title)}, ${s.label}</p>
          <div class="msg bot">
            <p>Got two together in Prime, row H, right in the middle. They're held for you.</p>
            <div class="seatcard">
              ${miniMap(rows, picked)}
              <div class="seatcard-info">
                <p class="seat-ids display">${picked.join(" · ")}</p>
                <p>Prime · ${IV.inr(prime)} each · centre view</p>
                <div class="row-btns"><button class="btn quiet sm" type="button" data-say="Show me other seats">Other seats</button><a class="btn quiet sm" href="${seatsUrl(f, s)}">Open seat map</a></div>
              </div>
            </div>
          </div>
          <p class="msg me">Perfect. UPI please</p>
          <div class="msg bot">
            <p>Here's your order. Pay within the hold and they're yours.</p>
            <div class="pay">
              <div class="pay-head">
                ${media(f, "poster", "pay-poster", "w185")}
                <div>${filmTitle(f, "p", "pay-title display")}<p>Today · ${s.label} · ${esc(s.fmt)}</p><p>${esc(cinema.name)} · Screen 2</p></div>
              </div>
              <dl class="pay-lines">
                <div><dt>Tickets · ${picked.join(", ")}</dt><dd>${picked.length} × ${IV.inr(prime)}</dd></div>
                <div><dt>Convenience fee</dt><dd>${IV.inr(fee)}</dd></div>
                <div class="pay-total"><dt>Total</dt><dd>${IV.inr(total)}</dd></div>
              </dl>
              <p class="pay-hint">Paying with a Narmada Bank card saves 20%, up to ₹200.</p>
              <button class="btn primary block" type="button">Pay ${IV.inr(total)} with UPI</button>
              <p class="pay-hold">Seats held for <b id="hold">8:00</b> · <button type="button" class="linkbtn">Other ways to pay</button></p>
            </div>
          </div>
        </div>
        <div class="chat-foot">
          <div class="suggest">
            <button type="button" data-say="Add a combo">Add a combo</button>
            <button type="button" data-say="Send tickets on WhatsApp">Send tickets on WhatsApp</button>
            <button type="button" data-say="Recliners instead">Recliners instead</button>
          </div>
          <form class="composer" id="composer">
            <label class="sr" for="say">Message Interval</label>
            <input id="say" autocomplete="off" placeholder="Ask for a film, a time, a seat…">
            <button class="icon-btn" type="button" aria-label="Speak">${I.mic}</button>
            <button class="icon-btn send" type="submit" aria-label="Send">${I.send}</button>
          </form>
        </div>
      </div>
    </dialog>`;
  };

  const initChat = () => {
    const d = $("#chat");
    const log = $("#chat-log");
    let hold = 480;
    let holdTimer;
    const open = () => {
      d.showModal();
      document.body.classList.add("chat-open");
      $$(".msg", log).forEach(
        (m, i) => (m.style.animationDelay = IV.reduced ? "0ms" : `${180 + i * 90}ms`),
      );
      log.scrollTop = log.scrollHeight;
      setTone(chatPick().f);
      clearInterval(holdTimer);
      holdTimer = setInterval(() => {
        hold = Math.max(0, hold - 1);
        $("#hold").textContent = `${Math.floor(hold / 60)}:${String(hold % 60).padStart(2, "0")}`;
      }, 1000);
    };
    const close = () => {
      d.close();
    };
    d.addEventListener("close", () => {
      document.body.classList.remove("chat-open");
      clearInterval(holdTimer);
    });
    $("#ask").addEventListener("click", open);
    d.addEventListener("click", (e) => {
      if (e.target === d || e.target.closest("[data-chat-close]")) close();
      const s = e.target.closest("[data-say]");
      if (s) say(s.dataset.say);
    });
    paintAll(d);
    const say = (text) => {
      const p = document.createElement("p");
      p.className = "msg me";
      p.textContent = text;
      log.append(p);
      const r = document.createElement("p");
      r.className = "msg bot";
      r.style.animationDelay = "500ms";
      r.textContent =
        "On it. In this preview the booking above is the one I can complete, so I'll keep it ready while you decide.";
      log.append(r);
      log.scrollTo({ top: log.scrollHeight, behavior: IV.reduced ? "auto" : "smooth" });
    };
    $("#composer").addEventListener("submit", (e) => {
      e.preventDefault();
      const v = $("#say").value.trim();
      if (v) say(v);
      $("#say").value = "";
    });
    if (screen === "chat") open();
  };

  /* ---------- film ---------- */
  const lanes = (shows, run) => {
    const ends = [];
    return shows.map((s) => {
      const st = mins(s.time);
      let l = ends.findIndex((e) => e + 15 <= st);
      if (l < 0) l = ends.length;
      ends[l] = st + run;
      return { ...s, lane: l, st };
    });
  };

  const renderFilm = () => {
    const f = IV.film();
    const director = f.director ? `<div><dt>Director</dt><dd>${esc(f.director)}</dd></div>` : "";
    const initials = (n) =>
      n
        .split(" ")
        .map((w) => w[0])
        .slice(0, 2)
        .join("");
    return `
    ${bar()}
    <main>
      <div class="film-top">
      <section class="hero film-hero" aria-labelledby="film-h">
        <div class="hero-media">${media(f, "backdrop", "on push", "hero")}</div>
        <div class="scrim"></div>
        <div class="hero-body wrap">
          <p class="meta cut">${metaLine(f)}</p>
          <h1 class="display hero-title ${tsize(f)} cut" id="film-h">${filmTitle(f)}</h1>
          ${f.tagline ? `<p class="hero-tag cut">${esc(f.tagline)}</p>` : ""}
          <div class="actions">
            <a class="btn primary" href="#showtimes"><span data-t="book">Book tickets</span></a>
            <button class="btn ghost" type="button" data-trailer="${esc(f.slug)}">${I.play}<span data-t="trailer">Watch trailer</span></button>
          </div>
        </div>
      </section>

      <section class="about wrap" aria-label="About the film">
        ${media(f, "poster", "about-poster", "w500")}
        <div class="about-body">
          <p class="synopsis">${esc(f.overview)}</p>
          <dl class="facts">
            ${director}
            <div><dt>Languages</dt><dd>${esc(f.languages.join(", "))}</dd></div>
            <div><dt>Formats</dt><dd>${esc(f.formats.map((x) => (x === "2d" ? "2D" : x[0].toUpperCase() + x.slice(1))).join(", "))}</dd></div>
            <div><dt>Audience score</dt><dd>${f.rating}%</dd></div>
          </dl>
          <h2 class="h3">Cast</h2>
          <ul class="cast">
            ${f.cast
              .slice(0, 8)
              .map(
                (
                  c,
                ) => `<li>${c.photo ? `<img src="https://image.tmdb.org/t/p/w185${c.photo}" alt="">` : `<span class="avatar">${esc(initials(c.name))}</span>`}
                <span class="cast-n">${esc(c.name)}</span><span class="cast-r">${esc(c.role || "")}</span></li>`,
              )
              .join("")}
          </ul>
        </div>
      </section>
      </div>

      <section class="times wrap" id="showtimes" aria-labelledby="times-h">
        <div class="sec-head">
          <h2 class="h2" id="times-h">Showtimes</h2>
          <p class="sec-note times-note">Each bar runs the length of the film. The shaded part is how full the show is.</p>
        </div>
        <div class="dates" role="tablist" aria-label="Date">
          ${IV.dates
            .map(
              (
                d,
              ) => `<button type="button" role="tab" class="date" data-day="${d.i}" aria-selected="${d.i === 0}" aria-label="${esc(d.long)}">
                <span class="date-w">${esc(d.day)}</span><span class="date-n display">${d.date}</span></button>`,
            )
            .join("")}
        </div>
        <div id="sched"></div>
      </section>
    </main>
    ${footer()}
    ${trailerDialog()}`;
  };

  const sched = (f, day) => {
    const START = 9 * 60;
    const SPAN = 17 * 60;
    const now = new Date();
    const nowM = now.getHours() * 60 + now.getMinutes();
    const pct = (m) => ((m - START) / SPAN) * 100;
    const ticks = [9, 12, 15, 18, 21, 24]
      .map((h) => `<span style="left:${pct(h * 60)}%">${clock(h * 60).replace(":00", "")}</span>`)
      .join("");
    return IV.cinemas
      .map((c) => {
        const ss = lanes(IV.shows(f.slug, c.slug, day), f.runtime);
        if (!ss.length) return "";
        const n = Math.max(...ss.map((s) => s.lane)) + 1;
        const past = (s) => day === 0 && s.st < nowM;
        const block = (s) => {
          const off = s.state === "soldout" || past(s);
          const sold = Math.round(100 - (s.left / 180) * 100);
          const tag =
            s.state === "soldout"
              ? "Sold out"
              : past(s)
                ? "Started"
                : s.state === "filling"
                  ? `Filling · ${s.left} left`
                  : `${s.fmt} · ${s.left} left`;
          const inner = `<span class="b-t">${s.label}</span><span class="b-s">${tag}</span><span class="b-e">ends ${clock(s.st + f.runtime)}</span>`;
          const style = `left:${pct(s.st)}%;width:${(f.runtime / SPAN) * 100}%;top:calc(${s.lane} * var(--lane));--sold:${sold}%`;
          return off
            ? `<span class="blk off" style="${style}" aria-label="${s.label}, ${tag}">${inner}</span>`
            : `<a class="blk ${s.state}" style="${style}" href="${seatsUrl(f, s)}" aria-label="${s.label}, ${s.fmt}, ${tag}">${inner}</a>`;
        };
        const chip = (s) => {
          const off = s.state === "soldout" || past(s);
          const sm =
            s.state === "soldout"
              ? "Sold out"
              : past(s)
                ? "Started"
                : s.state === "filling"
                  ? "Filling"
                  : s.fmt;
          return off
            ? `<span class="chip off">${s.label}<small>${sm}</small></span>`
            : `<a class="chip ${s.state}" href="${seatsUrl(f, s)}" style="--sold:${Math.round(100 - (s.left / 180) * 100)}%">${s.label}<small>${sm}</small></a>`;
        };
        return `<article class="cin-sched">
          <header><h3>${esc(c.name)}</h3><p>${esc(c.city[0].toUpperCase() + c.city.slice(1))} · ${c.amenities[0]}</p></header>
          <div class="track" style="--n:${n}">
            <div class="ticks">${ticks}</div>
            ${day === 0 && nowM > START && nowM < START + SPAN ? `<span class="now" style="left:${pct(nowM)}%"><b>Now</b></span>` : ""}
            ${ss.map(block).join("")}
          </div>
          <div class="chips mob">${ss
            .filter((x) => !past(x))
            .map(chip)
            .join("")}</div>
        </article>`;
      })
      .join("");
  };

  const initFilm = () => {
    const f = IV.film();
    setTone(f);
    document.title = `${f.title} · Interval`;
    const render = (day) => {
      $("#sched").innerHTML = sched(f, day);
      cut($$(".cin-sched", $("#sched")));
    };
    const nowM = new Date().getHours() * 60 + new Date().getMinutes();
    const left = IV.cinemas
      .flatMap((c) => IV.shows(f.slug, c.slug, 0))
      .filter((x) => x.state !== "soldout" && mins(x.time) > nowM);
    const first = left.length < 5 ? 1 : 0;
    $$(".date").forEach((x) => x.setAttribute("aria-selected", x.dataset.day == first));
    render(first);
    $(".dates").addEventListener("click", (e) => {
      const b = e.target.closest(".date");
      if (!b) return;
      $$(".date").forEach((x) => x.setAttribute("aria-selected", x === b));
      render(+b.dataset.day);
    });
  };

  /* ---------- seats ---------- */
  const findShow = (f) => {
    const id = q.get("show");
    for (const c of IV.cinemas)
      for (const d of IV.dates) {
        const s = IV.shows(f.slug, c.slug, d.i).find((x) => x.id === id);
        if (s) return { s, c, d };
      }
    const nowM = new Date().getHours() * 60 + new Date().getMinutes();
    const ok = (x, d) => x.state !== "soldout" && (d > 0 || mins(x.time) > nowM);
    for (const d of IV.dates.slice(0, 2)) {
      const s =
        IV.shows(f.slug, cinema.slug, d.i).find((x) => ok(x, d.i) && mins(x.time) >= 17 * 60) ||
        IV.shows(f.slug, cinema.slug, d.i).find((x) => ok(x, d.i));
      if (s) return { s, c: cinema, d };
    }
    return { s: IV.shows(f.slug, cinema.slug, 1)[0], c: cinema, d: IV.dates[1] };
  };

  const renderSeats = () => {
    const f = IV.film();
    const { s, c, d } = findShow(f);
    const rows = IV.layout(s.id);
    const cat = (id) => IV.cats.find((x) => x.id === id);
    let last = null;
    const map = rows
      .map((r) => {
        const head =
          r.cat !== last
            ? `<p class="cat-label">${cat(r.cat).name} <span>${IV.inr(cat(r.cat).price)}</span></p>`
            : "";
        last = r.cat;
        return `${head}<div class="srow ${r.cat}"><span class="rl">${r.row}</span>${r.blocks
          .map(
            (b) =>
              `<span class="sblk">${b
                .map((x) =>
                  x.taken
                    ? `<span class="seat taken" aria-hidden="true"></span>`
                    : `<button type="button" class="seat${x.wheel ? " wheel" : ""}" data-seat="${x.id}" data-cat="${r.cat}" aria-pressed="false" aria-label="${x.id}, ${cat(r.cat).name}, ${IV.inr(cat(r.cat).price)}${x.wheel ? ", wheelchair space" : ""}"><span class="fill"></span><span class="num">${x.wheel ? I.wheel : x.n}</span></button>`,
                )
                .join("")}</span>`,
          )
          .join("")}<span class="rl">${r.row}</span></div>`;
      })
      .join("");
    return `
    ${bar()}
    <main class="seats-main wrap">
      <div class="seats-head">
        ${filmTitle(f, "h1", "display seats-title")}
        <p class="seats-sub">${esc(c.name)} · ${esc(d.day)}, ${s.label} · ${esc(s.fmt)} · ${esc(f.lang)}</p>
        <a class="link" href="${filmUrl(f)}#showtimes">Change show</a>
      </div>
      <div class="seats-grid">
        <div class="map-area">
          <div class="zoom" role="group" aria-label="Zoom seat map">
            <button class="icon-btn" type="button" data-zoom="-1" aria-label="Zoom out">${I.minus}</button>
            <button class="icon-btn" type="button" data-zoom="1" aria-label="Zoom in">${I.plus}</button>
          </div>
          <div class="map-scroll" id="map-scroll">
            <div class="map" id="map">
              <div class="screen"><span></span><p>Screen</p></div>
              ${map}
            </div>
          </div>
          <ul class="legend">
            <li><i class="lg a"></i>Available</li><li><i class="lg s"></i>Your seats</li><li><i class="lg t"></i>Taken</li><li>${I.wheel}Wheelchair space</li>
          </ul>
        </div>
        <aside class="summary" aria-live="polite">
          <div class="sum-film">${media(f, "poster", "sum-poster", "w185")}<div>${filmTitle(f, "p", "sum-title display")}<p>${esc(d.day)} · ${s.label}</p><p>${esc(c.name)}</p></div></div>
          <div id="sum-body"></div>
          <button class="btn primary block" type="button" id="go" disabled>Continue</button>
          <p class="sum-note">Seats are held for 8 minutes once you continue.</p>
        </aside>
      </div>
    </main>
    <div class="mbar" id="mbar">
      <div class="mbar-info"><p id="m-seats">Choose your seats</p><p class="mbar-total" id="m-total"></p></div>
      <button class="btn primary" type="button" id="m-go" disabled>Continue</button>
    </div>`;
  };

  const initSeats = () => {
    const f = IV.film();
    const { s } = findShow(f);
    setTone(f);
    const picked = new Map();
    const price = (cat) => IV.cats.find((x) => x.id === cat).price;
    const update = () => {
      const ids = [...picked.keys()];
      const total = [...picked.values()].reduce((a, c) => a + price(c), 0);
      const byCat = IV.cats
        .map((c) => ({ c, n: [...picked.values()].filter((x) => x === c.id).length }))
        .filter((x) => x.n);
      $("#sum-body").innerHTML = ids.length
        ? `<p class="sum-seats display">${ids.join(" ")}</p>
           <dl class="pay-lines">${byCat.map((x) => `<div><dt>${x.c.name} × ${x.n}</dt><dd>${IV.inr(x.n * x.c.price)}</dd></div>`).join("")}
           <div class="pay-total"><dt>Total</dt><dd>${IV.inr(total)}</dd></div></dl>`
        : `<p class="sum-empty">Tap seats on the map. Up to 10 per booking.</p>`;
      $("#m-seats").textContent = ids.length
        ? `${ids.length} seat${ids.length > 1 ? "s" : ""} · ${ids.join(", ")}`
        : "Choose your seats";
      $("#m-total").textContent = ids.length ? IV.inr(total) : "";
      $("#go").disabled = $("#m-go").disabled = !ids.length;
      $("#go").textContent = $("#m-go").textContent = ids.length
        ? `Continue · ${IV.inr(total)}`
        : "Continue";
      $("#mbar").classList.toggle("has", !!ids.length);
    };
    const toggle = (b) => {
      const on = b.getAttribute("aria-pressed") !== "true";
      if (on && picked.size >= 10) return;
      b.setAttribute("aria-pressed", on);
      on ? picked.set(b.dataset.seat, b.dataset.cat) : picked.delete(b.dataset.seat);
      update();
    };
    $("#map").addEventListener("click", (e) => {
      const b = e.target.closest("[data-seat]");
      if (b) toggle(b);
    });
    let z = 1;
    const pan = $(".map-scroll");
    const centre = () => (pan.scrollLeft = (pan.scrollWidth - pan.clientWidth) / 2);
    $(".zoom").addEventListener("click", (e) => {
      const b = e.target.closest("[data-zoom]");
      if (!b) return;
      const min = innerWidth <= 900 ? 0.5 : 1;
      z = Math.min(2, Math.max(min, z + b.dataset.zoom * 0.5));
      $("#map").style.setProperty("--z", z);
      $("#map").classList.toggle("zoomed", z > 1);
      $("#map").classList.toggle("small", z < 1);
      centre();
    });
    centre();
    if (demo) {
      const row = IV.layout(s.id).find((r) => r.row === "H").blocks[1];
      for (let i = 0; i + 3 <= row.length; i++) {
        const run = row.slice(i, i + 3);
        if (run.every((x) => !x.taken)) {
          run.forEach((x) => toggle($(`[data-seat="${x.id}"]`)));
          break;
        }
      }
    }
    update();
    const sc = $("#map-scroll");
    sc.scrollLeft = (sc.scrollWidth - sc.clientWidth) / 2;
  };

  /* ---------- boot ---------- */
  const app = $("#app");
  app.innerHTML = home ? renderHome() : screen === "film" ? renderFilm() : renderSeats();
  if (home) initHome();
  if (screen === "film") initFilm();
  if (screen === "seats") initSeats();

  const barEl = $("#bar");
  const onScroll = () => barEl.classList.toggle("solid", scrollY > 24 || screen === "seats");
  addEventListener("scroll", onScroll, { passive: true });
  onScroll();
  IV.setLang("en");
})();
