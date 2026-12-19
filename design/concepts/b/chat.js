function initChat() {
  const pick = film(1269325);
  const thrillers = [pick, ...FILMS.nowShowing.filter((f) => f !== pick && f.genres.includes("Thriller"))].slice(0, 3);
  const times = [
    ["9:30 PM", "Vistara", 0.82, "hot"],
    ["10:15 PM", "Screen 4", 0.46, "ok"],
    ["11:00 PM", "The Lounge", 0.93, "low"],
  ];
  const ROWS = "DEFGHJK";
  const r = rng("chat-map");
  const held = ["H8", "H9"];
  const seatRows = [...ROWS]
    .map((row) => {
      let cells = `<em>${row}</em>`;
      for (let n = 1; n <= 16; n++) {
        if (n === 4 || n === 14) cells += '<span class="gap"></span>';
        const id = row + n;
        const mine = held.includes(id);
        const taken = !mine && r() < 0.18 + (Math.abs(n - 8.5) < 4 ? 0.3 : 0);
        cells += `<button class="c-seat" data-id="${id}" aria-label="Seat ${id}${taken ? ", taken" : ""}" aria-pressed="${mine}" ${taken ? "disabled" : ""}></button>`;
      }
      return `<div class="c-row">${cells}<em>${row}</em></div>`;
    })
    .join("");

  const msgs = [
    ["bot", `<p>Good evening. Tell me a film, a time or just a mood, and I'll find you the seats.</p>`],
    ["me", `<p lang="gu">આજે રાત્રે બે ટિકિટ જોઈએ, કંઈક થ્રિલર</p>`],
    [
      "bot",
      `<p>Here are the thrillers playing near Bodakdev tonight. <b>Drishyam</b> is the one everyone's booking.</p>
      <div class="c-films">${thrillers
        .map(
          (f) => `<article class="c-film">
            <div class="art"><img src="${IMG}w780${f.backdrop}" alt="" /><h4>${esc(f.title)}</h4></div>
            <div class="body"><span><b>${I.star}${f.rating.toFixed(1)}</b> · ${f.cert || "UA"} · ${runtime(f.runtime)}<br />${f.genres.slice(0, 2).join(", ")}</span><a class="mini-btn" href="film.html?id=${f.id}" style="display:grid;place-items:center">Times</a></div>
          </article>`,
        )
        .join("")}</div>`,
    ],
    ["me", `<p lang="hi">Drishyam, 9 के बाद</p>`],
    [
      "bot",
      `<p>Three shows after 9 at <b>Interval Sindhu Bhavan</b>. The 9:30 in Vistara is filling fast.</p>
      <div class="rich c-times">${times
        .map(
          ([t, h, full, cls], i) =>
            `<button class="c-time" aria-pressed="${i === 0}"><b class="num">${t}</b><span>${h}</span><i class="${cls}" style="--full:${full}"></i></button>`,
        )
        .join("")}</div>`,
    ],
    [
      "bot",
      `<p>I've held the best pair left in Prime, dead centre. Tap a seat to change it.</p>
      <div class="rich c-card">
        <div class="c-screen"><div style="background-image:url(${IMG}w780${pick.backdrop})"></div></div>
        <div class="c-map" id="c-map">${seatRows}</div>
        <div class="c-map-foot"><span>Prime · ${inr(PRICES.Prime)} each</span><b id="c-seats">${held.join(", ")}</b></div>
      </div>`,
    ],
    [
      "bot",
      `<div class="c-card c-pay">
        <div class="top"><img src="${IMG}w185${pick.poster}" alt="" /><div><h4>${esc(pick.title)}</h4><p>Tonight, 9:30 PM · Vistara<br />Interval Sindhu Bhavan</p></div></div>
        <div class="c-lines" id="c-lines"></div>
        <div class="c-total"><span>Total</span><b class="num" id="c-total"></b></div>
        <div class="c-methods" role="group" aria-label="Payment method"><button aria-pressed="true">UPI</button><button aria-pressed="false">Card</button><button aria-pressed="false">Netbanking</button></div>
        <button class="btn btn-primary" id="c-pay"></button>
        <p class="c-hold">Seats held for <b class="num" id="c-clock">7:59</b>. Ticket arrives here and on WhatsApp.</p>
      </div>`,
    ],
  ];

  document.body.insertAdjacentHTML(
    "beforeend",
    `<div class="scrim" id="c-scrim"></div>
    <aside class="chat" id="chat" role="dialog" aria-modal="true" aria-label="Interval Assistant" inert>
      <header class="c-head">
        <span class="grab" aria-hidden="true"></span>
        <span class="c-avatar"><i></i></span>
        <div class="c-id"><b>Interval</b><small>Books in English, ગુજરાતી and हिन्दी. Also on WhatsApp.</small></div>
        <button class="icon-btn" id="c-close" aria-label="Close assistant">${I.close}</button>
      </header>
      <div class="c-log" id="c-log" aria-live="polite">${msgs.map(([who, body], i) => `<div class="msg ${who}" style="--i:${i}">${body}</div>`).join("")}</div>
      <div class="c-suggest">${["Add a popcorn combo", "Make it 3 seats", "Send to WhatsApp", "Another day"].map((s) => `<button>${s}</button>`).join("")}</div>
      <form class="c-compose" id="c-form">
        <input id="c-input" placeholder="Ask for a film, a time, a seat…" aria-label="Message" autocomplete="off" />
        <button type="button" class="icon-btn" aria-label="Speak">${I.mic}</button>
        <button class="send" aria-label="Send">${I.send}</button>
      </form>
    </aside>`,
  );

  const chat = $("#chat");
  const scrim = $("#c-scrim");
  const log = $("#c-log");
  const open = () => {
    document.body.classList.add("chat-open");
    scrim.classList.add("on");
    chat.inert = false;
    history.replaceState(null, "", "#assistant");
    if (matchMedia("(pointer: fine)").matches) setTimeout(() => $("#c-input").focus({ preventScroll: true }), 500);
    setTimeout(() => log.scrollTo({ top: log.scrollHeight, behavior: reduced ? "auto" : "smooth" }), 1300);
  };
  const close = () => {
    document.body.classList.remove("chat-open");
    scrim.classList.remove("on");
    chat.inert = true;
    history.replaceState(null, "", location.pathname);
  };
  $("#c-close").onclick = close;
  scrim.onclick = close;
  addEventListener("keydown", (e) => e.key === "Escape" && document.body.classList.contains("chat-open") && close());
  askPill(open);

  const price = () => {
    const seats = [...chat.querySelectorAll('.c-seat[aria-pressed="true"]')].map((b) => b.dataset.id);
    const sub = seats.length * PRICES.Prime;
    const fees = seats.length * 30;
    const gst = Math.round(fees * 0.18);
    $("#c-seats").textContent = seats.join(", ") || "None yet";
    $("#c-lines").innerHTML = `<div><span>${seats.length} × Prime</span><span class="num">${inr(sub)}</span></div><div><span>Fee + GST</span><span class="num">${inr(fees + gst)}</span></div>`;
    $("#c-total").textContent = inr(sub + fees + gst);
    $("#c-pay").textContent = seats.length ? `Pay ${inr(sub + fees + gst)} with UPI` : "Pick a seat";
    $("#c-pay").disabled = !seats.length;
  };
  $("#c-map").addEventListener("click", (e) => {
    const b = e.target.closest(".c-seat");
    if (!b || b.disabled) return;
    b.setAttribute("aria-pressed", b.getAttribute("aria-pressed") !== "true");
    price();
  });
  chat.querySelectorAll(".c-times, .c-methods").forEach((g) =>
    g.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      g.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b));
      if (g.classList.contains("c-methods")) $("#c-pay").textContent = $("#c-pay").textContent.replace(/with .*/, `with ${b.textContent}`);
    }),
  );
  price();

  let left = 479;
  setInterval(() => {
    if (!document.body.classList.contains("chat-open") || left <= 0) return;
    left--;
    $("#c-clock").textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
  }, 1000);

  const say = (text) => {
    if (!text.trim()) return;
    log.insertAdjacentHTML("beforeend", `<div class="msg me" style="--i:0"><p>${esc(text)}</p></div><div class="msg bot" style="--i:1"><div class="typing" aria-label="Interval is typing"><i></i><i></i><i></i></div></div>`);
    log.scrollTo({ top: log.scrollHeight, behavior: reduced ? "auto" : "smooth" });
  };
  $("#c-form").onsubmit = (e) => {
    e.preventDefault();
    say($("#c-input").value);
    $("#c-input").value = "";
  };
  chat.querySelectorAll(".c-suggest button").forEach((b) => (b.onclick = () => say(b.textContent)));

  if (location.hash === "#assistant") requestAnimationFrame(open);
}
