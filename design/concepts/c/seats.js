const q = new URLSearchParams(location.search);
const f = film(q.get("id") || FILMS.nowShowing[7].id);
const showTime = q.get("t") || "8:15 pm";
const screenName = q.get("s") || "Vistara";
const cinemaName = q.get("c") || "Interval Sindhu Bhavan";
const FEE = 30;
const CATS = {
  classic: { name: "Classic", price: 180 },
  prime: { name: "Prime", price: 280 },
  recliner: { name: "Recliner", price: 450 },
};
const LAYOUT = [
  ...["A", "B", "C"].map((r) => ({ r, cat: "classic", n: 20, aisles: [4, 16] })),
  ...["D", "E", "F", "G", "H", "J", "K", "L"].map((r) => ({
    r,
    cat: "prime",
    n: 20,
    aisles: [4, 16],
  })),
  ...["M", "N"].map((r) => ({ r, cat: "recliner", n: 10, aisles: [2, 8], pairs: true })),
];

const r = rng(f.id + showTime.length * 13);
const taken = new Set();
LAYOUT.forEach(({ r: row, n, cat }) => {
  for (let i = 1; i <= n; i++) {
    const centre = 1 - Math.abs(i - (n + 1) / 2) / (n / 2);
    const p = cat === "prime" ? 0.22 + centre * 0.4 : cat === "recliner" ? 0.4 : 0.18;
    if (r() < p) taken.add(row + i);
  }
});
["G9", "G10", "G11", "G12", "H10", "H11"].forEach((s) => taken.delete(s));
taken.add("G8");
taken.add("G13");
const WHEEL = new Set(["L1", "L20"]);

const selected = new Map();
let want = 2;

$("#page").innerHTML = `
  <div class="seat-shell">
    <section class="stage-col">
      <div class="show-bar"><header class="show-head">
        <a class="back" href="film.html?id=${f.id}" aria-label="Back to ${esc(f.title)}">${icon("left")}</a>
        <div>
          <h1 class="display">${esc(f.title)}</h1>
          <p>${esc(cinemaName.replace("Interval ", ""))} · ${esc(screenName)} · Today, ${esc(showTime)}</p>
        </div>
      </header>
      <div class="other-times" role="group" aria-label="Other showtimes today">
        ${["5:30 pm", showTime, "10:45 pm"]
          .filter((v, i, a) => a.indexOf(v) === i)
          .map((t) => `<button class="pill" aria-pressed="${t === showTime}">${t}</button>`)
          .join("")}
      </div></div>

      <div class="hall" id="hall">
        <div class="zoom" role="group" aria-label="Zoom seat map">
          <button class="icon-btn" data-z="-1" aria-label="Zoom out">${icon("minus")}</button>
          <button class="icon-btn" data-z="1" aria-label="Zoom in">${icon("plus")}</button>
        </div>
        <div class="map-scroll" id="scroller">
          <div class="map" id="map">
            <div class="screen" aria-hidden="true"><div class="screen-img" style="background-image:url(${IMG}w1280${f.backdrop})"></div><span>Screen</span></div>
            <div class="rows" role="grid" aria-label="Seat map. Screen at the top."></div>
          </div>
        </div>
      </div>
      <div class="key" aria-hidden="true">
        <span><i class="k-av"></i>Available</span><span><i class="k-sel"></i>Your seats</span><span><i class="k-tk"></i>Taken</span><span>${icon("wheel")}Wheelchair space</span>
      </div>
    </section>

    <aside class="summary" aria-label="Booking summary">
      <div class="sum-film">
        <img src="${IMG}w185${f.poster}" alt="" />
        <div><b>${esc(f.title)}</b><span>${esc(f.cert)} · ${runtime(f.runtime)} · ${LANG[f.lang] || ""}</span><span>Today, ${esc(showTime)} · ${esc(screenName)}</span></div>
      </div>
      <div class="sum-count">
        <div><b>Tickets</b><span>We'll find seats together</span></div>
        <div class="stepper"><button class="icon-btn" data-step="-1" aria-label="Fewer tickets">${icon("minus")}</button><output id="want">2</output><button class="icon-btn" data-step="1" aria-label="More tickets">${icon("plus")}</button></div>
      </div>
      <button class="btn btn-soft best" id="best">Pick the best ${want} for me</button>
      <div class="sum-seats" id="sum-seats" aria-live="polite"></div>
      <dl class="sum-lines" id="sum-lines"></dl>
      <div class="sum-total"><span>Total</span><b id="total">₹0</b></div>
      <a class="btn btn-ink cta" id="cta" aria-disabled="true">Continue</a>
    </aside>
  </div>
  <div class="seat-dock" id="dock">
    <div class="dock-info"><b id="dock-total">₹0</b><span id="dock-seats">Tap a seat, or let us pick</span></div>
    <button class="btn btn-soft" id="dock-best">Best 2</button>
    <a class="btn btn-ink" id="dock-cta" aria-disabled="true">Continue</a>
  </div>`;

mountChrome("movies");

const rows = $(".rows");
rows.innerHTML = LAYOUT.map(({ r: row, n, cat, aisles, pairs }, ri) => {
  const prev = LAYOUT[ri - 1];
  const band =
    !prev || prev.cat !== cat
      ? `<div class="band-label" role="presentation"><b>${CATS[cat].name}</b><span>${inr(CATS[cat].price)}</span></div>`
      : "";
  let seats = "";
  for (let i = 1; i <= n; i++) {
    const id = row + i;
    const isTaken = taken.has(id);
    seats += `<button class="seat${pairs ? " wide" : ""}${WHEEL.has(id) ? " wheel" : ""}" role="gridcell" data-id="${id}" data-cat="${cat}" aria-label="${id}, ${CATS[cat].name}, ${inr(CATS[cat].price)}${isTaken ? ", taken" : ""}" aria-pressed="false" ${isTaken ? 'aria-disabled="true" tabindex="-1"' : ""}>${WHEEL.has(id) ? icon("wheel", "wi") : ""}<svg class="tick" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 12.5 4 4 8-9"/></svg></button>`;
    if (aisles.includes(i)) seats += `<span class="aisle"></span>`;
    if (pairs && i % 2 === 0 && !aisles.includes(i) && i < n)
      seats += `<span class="pair-gap"></span>`;
  }
  return `${band}<div class="row" role="row" data-cat="${cat}"><span class="rl">${row}</span>${seats}<span class="rl">${row}</span></div>`;
}).join("");

const scroller = $("#scroller");
const isPhone = () => innerWidth < 760;
let zoom = 1;

function fit() {
  const avail = (scroller.clientWidth - 8) * 0.9;
  const units = 20 + 19 * 0.26 + 2 * 0.8 + 2 * 1.5;
  const base = isPhone() ? 28 : Math.max(24, Math.min(40, Math.floor(avail / units)));
  $("#map").style.setProperty("--s", (base * zoom).toFixed(2) + "px");
}

function setZoom(z, centre = true) {
  const old = zoom;
  zoom = Math.max(0.6, Math.min(isPhone() ? 2 : 1.6, z));
  if (zoom === old) return;
  const cx = scroller.scrollLeft + scroller.clientWidth / 2;
  const cy = scroller.scrollTop + scroller.clientHeight / 2;
  fit();
  if (centre) {
    scroller.scrollLeft = (cx * zoom) / old - scroller.clientWidth / 2;
    scroller.scrollTop = (cy * zoom) / old - scroller.clientHeight / 2;
  }
}

fit();
addEventListener("resize", fit);
requestAnimationFrame(
  () => (scroller.scrollLeft = (scroller.scrollWidth - scroller.clientWidth) / 2),
);
$$("[data-z]").forEach((b) =>
  b.addEventListener("click", () => setZoom(zoom + +b.dataset.z * 0.2)),
);

const touches = new Map();
let pinch0 = 0;
let zoom0 = 1;
scroller.addEventListener("pointerdown", (e) => {
  if (e.pointerType !== "touch") return;
  touches.set(e.pointerId, e);
  if (touches.size === 2) {
    const [a, b] = [...touches.values()];
    pinch0 = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    zoom0 = zoom;
  }
});
scroller.addEventListener("pointermove", (e) => {
  if (!touches.has(e.pointerId)) return;
  touches.set(e.pointerId, e);
  if (touches.size === 2 && pinch0) {
    const [a, b] = [...touches.values()];
    setZoom((zoom0 * Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)) / pinch0);
  }
});
["pointerup", "pointercancel", "pointerleave"].forEach((t) =>
  scroller.addEventListener(t, (e) => {
    touches.delete(e.pointerId);
    if (touches.size < 2) pinch0 = 0;
  }),
);

function floatPrice(seat, text) {
  if (reduced) return;
  const b = seat.getBoundingClientRect();
  const el = document.createElement("span");
  el.className = "float-price";
  el.textContent = text;
  el.style.left = b.left + b.width / 2 + "px";
  el.style.top = b.top + "px";
  document.body.append(el);
  el.addEventListener("animationend", () => el.remove());
}

function toggle(seat, quiet = false) {
  if (seat.getAttribute("aria-disabled") === "true") return;
  const id = seat.dataset.id;
  const on = !selected.has(id);
  if (on && selected.size >= 10) return;
  if (on) selected.set(id, seat.dataset.cat);
  else selected.delete(id);
  seat.setAttribute("aria-pressed", on);
  seat.classList.remove("pop", "unpop");
  void seat.offsetWidth;
  seat.classList.add(on ? "pop" : "unpop");
  if (on && !quiet) floatPrice(seat, "+" + inr(CATS[seat.dataset.cat].price));
  if (on) navigator.vibrate?.(8);
  render();
}

rows.addEventListener("click", (e) => {
  const s = e.target.closest(".seat");
  if (s) toggle(s);
});

rows.addEventListener("keydown", (e) => {
  const s = e.target.closest(".seat");
  if (!s || !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
  e.preventDefault();
  const all = $$(".seat:not([aria-disabled])", rows);
  const rb = s.getBoundingClientRect();
  const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[
    e.key
  ];
  let best = null;
  let bd = Infinity;
  for (const o of all) {
    if (o === s) continue;
    const ob = o.getBoundingClientRect();
    const dx = ob.left - rb.left;
    const dy = ob.top - rb.top;
    if ((dir[0] && Math.sign(dx) !== dir[0]) || (dir[1] && Math.sign(dy) !== dir[1])) continue;
    if (dir[0] && Math.abs(dy) > 4) continue;
    const d = Math.abs(dx) + Math.abs(dy) * 3;
    if (d < bd) ((bd = d), (best = o));
  }
  best?.focus();
});

let shown = 0;
function tween(el, to) {
  const from = +(el.dataset.v || 0);
  el.dataset.v = to;
  if (reduced) return (el.textContent = inr(to));
  const t0 = performance.now();
  const step = (t) => {
    const k = Math.min(1, (t - t0) / 450);
    const e = 1 - Math.pow(1 - k, 3);
    el.textContent = inr(Math.round(from + (to - from) * e));
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function render() {
  const list = [...selected.entries()];
  const sub = list.reduce((a, [, c]) => a + CATS[c].price, 0);
  const fees = list.length * FEE;
  const total = sub + fees;
  $("#sum-seats").innerHTML = list.length
    ? list
        .map(
          ([id, c]) =>
            `<button class="seat-tag${shown < list.length && id === list[list.length - 1][0] ? " enter" : ""}" data-id="${id}" aria-label="Remove ${id}"><b>${id}</b><span>${CATS[c].name}</span>${icon("close")}</button>`,
        )
        .join("")
    : `<p class="empty">Tap any open seat on the map. The centre of rows G and H is our pick for this hall.</p>`;
  shown = list.length;
  $("#sum-lines").innerHTML = list.length
    ? Object.keys(CATS)
        .map((c) => [c, list.filter(([, x]) => x === c).length])
        .filter(([, n]) => n)
        .map(
          ([c, n]) =>
            `<div><dt>${n} × ${CATS[c].name}</dt><dd>${inr(n * CATS[c].price)}</dd></div>`,
        )
        .join("") + `<div><dt>Convenience fee</dt><dd>${inr(fees)}</dd></div>`
    : "";
  tween($("#total"), total);
  tween($("#dock-total"), total);
  const ids = list.map(([id]) => id).join(", ");
  $("#dock-seats").textContent = list.length
    ? `${list.length} seat${list.length > 1 ? "s" : ""} · ${ids}`
    : "Tap a seat, or let us pick";
  ["#cta", "#dock-cta"].forEach((s) => {
    const el = $(s);
    if (list.length) {
      el.removeAttribute("aria-disabled");
      el.href = "#";
    } else {
      el.setAttribute("aria-disabled", "true");
      el.removeAttribute("href");
    }
  });
  $("#dock").classList.toggle("has", list.length > 0);
  $("#hall").classList.toggle("choosing", list.length > 0);
}

$("#sum-seats").addEventListener("click", (e) => {
  const t = e.target.closest(".seat-tag");
  if (t) toggle($(`.seat[data-id="${t.dataset.id}"]`));
});

function best() {
  [...selected.keys()].forEach((id) => toggle($(`.seat[data-id="${id}"]`), true));
  const order = ["G", "H", "F", "J", "E", "K", "D", "L"];
  for (const row of order) {
    const L = LAYOUT.find((x) => x.r === row);
    const mid = (L.n + 1) / 2;
    const starts = [];
    for (let s = 1; s + want - 1 <= L.n; s++) starts.push(s);
    starts.sort((a, b) => Math.abs(a + (want - 1) / 2 - mid) - Math.abs(b + (want - 1) / 2 - mid));
    for (const s of starts) {
      const ids = Array.from({ length: want }, (_, k) => row + (s + k));
      const crossesAisle = L.aisles.some((a) => a >= s && a < s + want - 1);
      if (!crossesAisle && ids.every((id) => !taken.has(id))) {
        ids.forEach((id, k) =>
          setTimeout(() => toggle($(`.seat[data-id="${id}"]`), k > 0), reduced ? 0 : k * 90),
        );
        const first = $(`.seat[data-id="${ids[0]}"]`);
        const sb = first.getBoundingClientRect();
        const cb = scroller.getBoundingClientRect();
        scroller.scrollBy({
          left: sb.left - cb.left - cb.width / 2 + (sb.width * want) / 2,
          behavior: reduced ? "auto" : "smooth",
        });
        return;
      }
    }
  }
}

function setWant(n) {
  want = Math.max(1, Math.min(10, n));
  $("#want").textContent = want;
  $("#best").textContent = `Pick the best ${want} for me`;
  $("#dock-best").textContent = `Best ${want}`;
}

$$("[data-step]").forEach((b) =>
  b.addEventListener("click", () => setWant(want + +b.dataset.step)),
);
$("#best").addEventListener("click", best);
$("#dock-best").addEventListener("click", best);
$$(".other-times .pill").forEach((b) =>
  b.addEventListener("click", () => {
    if (b.getAttribute("aria-pressed") === "true") return;
    location.search = `?id=${f.id}&t=${encodeURIComponent(b.textContent)}&s=${encodeURIComponent(screenName)}`;
  }),
);
render();
