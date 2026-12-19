const f = film(new URLSearchParams(location.search).get("id") || FILMS.nowShowing[7].id);
document.title = `${f.title} · Interval Cinemas`;

$("#page").innerHTML = `
  <div class="film-hero"><img src="${IMG}original${f.backdrop}" srcset="${IMG}w780${f.backdrop} 780w, ${IMG}w1280${f.backdrop} 1280w, ${IMG}original${f.backdrop} 2400w" sizes="100vw" alt="" fetchpriority="high" /></div>
  <article class="film-sheet">
    <div class="wrap">
      <div class="film-top">
        <div class="film-poster"><img src="${IMG}w500${f.poster}" alt="${esc(f.title)} poster" /></div>
        <div class="film-head">
          <h1 class="display">${esc(f.title)}</h1>
          <div class="film-meta">
            <span class="rating">${icon("star")}${f.rating.toFixed(1)}</span><span class="dot"></span>
            <span class="cert">${esc(f.cert)}</span><span class="dot"></span>
            <span>${runtime(f.runtime)}</span><span class="dot"></span>
            <span>${LANG[f.lang] || ""}</span>
          </div>
          <p class="film-genres">${esc(f.genres.join(", "))}</p>
          <div class="film-actions">
            <a class="btn btn-ink" href="#showtimes" data-t="book">Book tickets</a>
            ${f.trailer ? `<button class="btn btn-soft" data-trailer="${f.trailer}">${icon("play")}<span data-t="trailer">Trailer</span></button>` : ""}
            <button class="icon-btn" style="width:48px;height:48px;background:rgba(20,20,20,.06)" aria-label="Share">${icon("share")}</button>
          </div>
        </div>
        <div class="quick hide-sm">
          <p>Next at Sindhu Bhavan</p>
          <div class="times">${shows(f.id, 0, 0)
            .filter((x) => x.av !== "sold")
            .slice(-3)
            .map(
              (x) =>
                `<a class="time" data-av="${x.av}" href="seats.html?id=${f.id}&t=${encodeURIComponent(x.label)}&s=${encodeURIComponent(x.screen)}"><b>${x.label}</b><span>${x.screen}</span></a>`,
            )
            .join("")}</div>
        </div>
      </div>

      <div class="film-body">
        <div>
          ${f.tagline ? `<p class="display rv" style="font-size:clamp(24px,2.2vw,34px);margin-bottom:16px">${esc(f.tagline)}</p>` : ""}
          <p class="overview rv" style="--i:1">${esc(f.overview)}</p>
          <dl class="facts rv" style="--i:2">
            <div><dt>Director</dt><dd>${esc(f.director || "—")}</dd></div>
            <div><dt>Released</dt><dd>${new Date(f.release).getDate()} ${MON[new Date(f.release).getMonth()]} ${new Date(f.release).getFullYear()}</dd></div>
            <div><dt>Audio</dt><dd>${LANG[f.lang] || "English"}${f.lang === "en" ? ", Hindi" : ""}</dd></div>
            <div><dt>Formats</dt><dd>Vistara, Laser, 2D</dd></div>
          </dl>
          <h2 class="cast-title display">Cast</h2>
          <div class="cast">${f.cast
            .map(
              (c) =>
                `<div class="person">${c.photo ? `<img src="${IMG}w185${c.photo}" alt="" loading="lazy" />` : `<div class="ph"></div>`}<b>${esc(c.name)}</b><span>${esc(c.role)}</span></div>`,
            )
            .join("")}</div>
        </div>

        <aside class="book" id="showtimes" aria-labelledby="book-h">
          <h2 class="display" id="book-h">Showtimes</h2>
          <p class="sub">Pick a day, then a time. Seats come next.</p>
          <div class="dates" role="group" aria-label="Date">${days
            .map(
              (d, i) =>
                `<button class="date" aria-pressed="${!i}" data-d="${i}" aria-label="${DOW[d.getDay()]} ${d.getDate()} ${MON[d.getMonth()]}"><small>${i ? DOW[d.getDay()] : "Today"}</small><b>${d.getDate()}</b></button>`,
            )
            .join("")}</div>
          <div class="venues" id="venues"></div>
          <div class="legend" aria-hidden="true"><span><i style="background:var(--go)"></i>Available</span><span><i style="background:var(--busy)"></i>Filling fast</span><span><i style="background:var(--full)"></i>Almost full</span></div>
          <div class="book-cta"><p id="pick">Choose a showtime<b>to see seats</b></p><a class="btn btn-ink" id="go" aria-disabled="true">Choose seats</a></div>
        </aside>
      </div>
    </div>
  </article>
  <div class="dock" aria-live="polite"><p id="dock-pick" style="font-size:14px;color:var(--ink-2);line-height:1.3"></p><a class="btn btn-ink" id="dock-go" href="#showtimes">Showtimes</a></div>`;

mountChrome("movies");
document.addEventListener("click", (e) => {
  const t = e.target.closest("[data-trailer]");
  if (t) openTrailer(t.dataset.trailer);
});

let day = 0;
let open = 0;
let picked = null;

function renderVenues() {
  $("#venues").innerHTML = CINEMAS.map((c, ci) => {
    const list = shows(f.id, ci, day);
    return `<section class="venue" data-open="${ci === open}">
      <button class="venue-head" aria-expanded="${ci === open}"><div><b>${c.name}</b><span>${c.area}, ${c.city} · ${list.length} shows</span></div>${icon("down")}</button>
      <div class="venue-times"><div><div class="times">${list
        .map(
          (s) =>
            `<button class="time" data-av="${s.av}" data-id="${s.id}" data-label="${s.label}" data-screen="${s.screen}" data-cinema="${c.name}" aria-pressed="${picked === s.id}" aria-label="${s.label}, ${s.screen}, ${AV[s.av]}" ${s.av === "sold" ? "disabled" : ""}><b>${s.label}</b><span>${s.screen}</span></button>`,
        )
        .join("")}</div></div></div>
    </section>`;
  }).join("");
  $$(".venue-head").forEach((b, i) =>
    b.addEventListener("click", () => {
      open = open === i ? -1 : i;
      $$(".venue").forEach((v, k) => {
        v.dataset.open = k === open;
        $(".venue-head", v).setAttribute("aria-expanded", k === open);
      });
    }),
  );
  $$("#venues .time").forEach((b) => b.addEventListener("click", () => pick(b)));
}

function pick(b) {
  picked = b.dataset.id;
  $$("#venues .time").forEach((x) => x.setAttribute("aria-pressed", x === b));
  const d = days[day];
  const when = `${day ? DOW[d.getDay()] + " " + d.getDate() + " " + MON[d.getMonth()] : "Today"}, ${b.dataset.label}`;
  $("#pick").innerHTML = `${esc(b.dataset.cinema)} · ${esc(b.dataset.screen)}<b>${when}</b>`;
  const href = `seats.html?id=${f.id}&t=${encodeURIComponent(b.dataset.label)}&s=${encodeURIComponent(b.dataset.screen)}&c=${encodeURIComponent(b.dataset.cinema)}`;
  $("#go").href = href;
  $("#go").removeAttribute("aria-disabled");
  $("#dock-pick").innerHTML =
    `<b style="display:block;color:var(--ink);font-size:15.5px">${when}</b>${esc(b.dataset.cinema.replace("Interval ", ""))} · ${esc(b.dataset.screen)}`;
  $("#dock-go").textContent = "Choose seats";
  $("#dock-go").href = href;
}

$$(".date").forEach((b) =>
  b.addEventListener("click", () => {
    day = +b.dataset.d;
    picked = null;
    $$(".date").forEach((x) => x.setAttribute("aria-pressed", x === b));
    renderVenues();
    $("#go").setAttribute("aria-disabled", "true");
    $("#go").removeAttribute("href");
    $("#pick").innerHTML = "Choose a showtime<b>to see seats</b>";
  }),
);

const first = shows(f.id, 0, 0).find((s) => s.av !== "sold");
$("#dock-pick").innerHTML =
  `<b style="display:block;color:var(--ink);font-size:15.5px">${shows(f.id, 0, 0).length + shows(f.id, 1, 0).length + shows(f.id, 2, 0).length + shows(f.id, 3, 0).length} shows today</b>From ${first ? first.label : "tomorrow"} near you`;
renderVenues();
reveal();
new IntersectionObserver(([e]) =>
  $(".dock").classList.toggle("on", !e.isIntersecting && e.boundingClientRect.top < 0),
).observe($(".film-actions"));
