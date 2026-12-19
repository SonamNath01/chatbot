mountChrome();
hydrateIcons();

const HERO = [7, 0, 6, 5, 3].map((i) => FILMS.nowShowing[i]).filter(Boolean);
const DUR = 7000;
const hero = $("#hero");

hero.innerHTML =
  HERO.map(
    (
      f,
      i,
    ) => `<article class="slide${i ? "" : " on"}" aria-roledescription="slide" aria-label="${i + 1} of ${HERO.length}: ${esc(f.title)}">
      <img class="bg" src="${IMG}w1280${f.backdrop}" srcset="${IMG}w780${f.backdrop} 780w, ${IMG}w1280${f.backdrop} 1280w, ${IMG}original${f.backdrop} 2400w" sizes="100vw" alt="" ${i ? 'loading="lazy"' : 'fetchpriority="high"'} />
      <div class="slide-body">
        ${f.logo ? `<img class="slide-logo" src="${IMG}w500${f.logo}" alt="${esc(f.title)}" />` : `<h2 class="slide-title display">${esc(f.title)}</h2>`}
        <div class="slide-meta"><b class="cert">${esc(f.cert)}</b><span>${LANG[f.lang] || ""}</span><span>${esc(f.genres[0])}</span><span>${runtime(f.runtime)}</span></div>
        <p class="slide-copy">${esc(f.overview)}</p>
        <div class="slide-cta">
          <a class="btn btn-white" href="film.html?id=${f.id}" data-t="book">Book tickets</a>
          ${f.trailer ? `<button class="btn btn-glass" data-trailer="${f.trailer}">${icon("play")}<span data-t="trailer">Trailer</span></button>` : ""}
        </div>
      </div>
    </article>`,
  ).join("") +
  `<div class="hero-dots" role="tablist" aria-label="Choose featured film">${HERO.map((f, i) => `<button role="tab" aria-label="${esc(f.title)}" ${i ? "" : 'aria-current="true"'}></button>`).join("")}</div>`;

let cur = 0;
let timer;
const slides = $$(".slide", hero);
const dots = $$(".hero-dots button", hero);
hero.style.setProperty("--dur", DUR + "ms");

function go(n) {
  slides[cur].classList.remove("on");
  dots[cur].removeAttribute("aria-current");
  cur = (n + slides.length) % slides.length;
  slides[cur].classList.add("on");
  dots[cur].setAttribute("aria-current", "true");
  schedule();
}

function schedule() {
  clearTimeout(timer);
  if (!reduced && !hero.classList.contains("paused")) timer = setTimeout(() => go(cur + 1), DUR);
}

dots.forEach((d, i) => d.addEventListener("click", () => i !== cur && go(i)));
hero.addEventListener(
  "pointerenter",
  (e) => e.pointerType === "mouse" && (hero.classList.add("paused"), clearTimeout(timer)),
);
hero.addEventListener("pointerleave", () => (hero.classList.remove("paused"), go(cur)));
hero.addEventListener("focusin", () => (hero.classList.add("paused"), clearTimeout(timer)));
let sx = 0;
hero.addEventListener("touchstart", (e) => (sx = e.touches[0].clientX), { passive: true });
hero.addEventListener("touchend", (e) => {
  const dx = e.changedTouches[0].clientX - sx;
  if (Math.abs(dx) > 50) go(cur + (dx < 0 ? 1 : -1));
});
if (reduced) hero.classList.add("paused");
schedule();

document.addEventListener("click", (e) => {
  const t = e.target.closest("[data-trailer]");
  if (t) openTrailer(t.dataset.trailer);
});

const SOON = [
  [5, "18 min", "8:00 pm", "Rumble", 34],
  [7, "32 min", "8:15 pm", "Vistara", 61],
  [0, "50 min", "8:30 pm", "Lounge", 12],
  [6, "1 hr 5 min", "8:45 pm", "Screen 4", 88],
  [3, "1 hr 20 min", "9:00 pm", "Screen 5", 47],
  [8, "1 hr 45 min", "9:25 pm", "Vistara", 103],
];
$("#soon-rail").innerHTML = SOON.map(([i, inn, at, scr, left], k) => {
  const f = FILMS.nowShowing[i];
  return `<a class="soon-card rv" style="--i:${k}" href="seats.html?id=${f.id}&t=${encodeURIComponent(at)}&s=${encodeURIComponent(scr)}">
    <img src="${IMG}w300${f.backdrop}" alt="" loading="lazy" />
    <div><div class="soon-when"><span class="live-dot"></span>In ${inn}</div><h3>${esc(f.title)}</h3><p>${at} · ${scr} · ${left} left</p></div>
  </a>`;
}).join("");

function renderNow(lang = "all") {
  const list = FILMS.nowShowing.filter((f) => lang === "all" || f.lang === lang);
  $("#now-rail").innerHTML = list
    .map(
      (
        f,
        k,
      ) => `<a class="poster-card rv" style="--i:${Math.min(k, 6)}" href="film.html?id=${f.id}">
      <div class="poster"><img src="${IMG}w500${f.poster}" alt="" loading="lazy" />${f.release >= "2026-12-17" ? '<span class="badge-new">New</span>' : ""}</div>
      <h3>${esc(f.title)}</h3><p>${LANG[f.lang] || ""} · ${runtime(f.runtime)}</p>
    </a>`,
    )
    .join("");
  $("#now-rail").scrollLeft = 0;
  reveal($("#now-rail"));
}
renderNow();
$("#lang-filter").addEventListener("change", (e) => renderNow(e.detail));

$("#coming-rail").innerHTML = FILMS.comingSoon
  .map((f, k) => {
    const d = new Date(f.release);
    return `<article class="coming-card rv" style="--i:${k}">
      <div class="coming-img"><img src="${IMG}w780${f.backdrop}" alt="" loading="lazy" /><div class="coming-date"><b>${d.getDate()}</b><span>${MON[d.getMonth()]}</span></div></div>
      <div class="coming-row"><div><h3>${esc(f.title)}</h3><p>${LANG[f.lang] || ""} · ${esc(f.genres.slice(0, 2).join(", "))}</p></div>
      <button class="btn btn-soft btn-sm remind" aria-pressed="false" aria-label="Remind me about ${esc(f.title)}">${icon("bell")}<span>Remind me</span></button></div>
    </article>`;
  })
  .join("");
$$(".remind").forEach((b) =>
  b.addEventListener("click", () => {
    const on = b.getAttribute("aria-pressed") !== "true";
    b.setAttribute("aria-pressed", on);
    b.innerHTML = `${icon(on ? "check" : "bell")}<span>${on ? "Reminder set" : "Remind me"}</span>`;
  }),
);

$("#cinema-grid").innerHTML = CINEMAS.map((c, k) => {
  const ps = FILMS.nowShowing.slice(k * 2, k * 2 + 3);
  return `<a class="cinema rv" style="--i:${k}" href="#">
    <div class="city display">${c.city}</div><div class="city-local" lang="gu">${c.local}</div>
    <h3>${c.name}</h3><address>${c.address}</address>
    <div class="chips">${c.amen.map((a) => `<span class="chip">${a}</span>`).join("")}</div>
    <div class="cinema-foot"><div class="stack">${ps.map((f) => `<img src="${IMG}w154${f.poster}" alt="" loading="lazy" />`).join("")}</div><span><b>${c.km}</b>${c.open}</span></div>
  </a>`;
}).join("");

$("#offer-rail").innerHTML = OFFERS.map(
  (o, k) => `<article class="offer rv${o.tint ? " tint-" + o.tint : ""}" style="--i:${k}">
    <div class="big display">${o.big}${o.sm ? `<small>${o.sm}</small>` : ""}</div>
    <h3>${o.title}</h3><p>${o.copy}</p>
    <div class="code"><button data-code="${o.code}" aria-label="Copy code ${o.code}">${o.code}<i>Copy</i></button></div>
  </article>`,
).join("");
$$(".code button").forEach((b) =>
  b.addEventListener("click", () => {
    navigator.clipboard?.writeText(b.dataset.code).catch(() => {});
    b.classList.add("copied");
    $("i", b).textContent = "Copied";
    setTimeout(() => (b.classList.remove("copied"), ($("i", b).textContent = "Copy")), 1800);
  }),
);

$$("section").forEach((s) => $(".rail", s) && railArrows(s));
reveal();
