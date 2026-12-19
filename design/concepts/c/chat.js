const PICKS = [5, 3, 7].map((i) => FILMS.nowShowing[i]);
const DRISHYAM = PICKS[0];

const filmCard = (f, times) => `<a class="c-film" href="film.html?id=${f.id}">
  <div class="c-film-img"><img src="${IMG}w500${f.backdrop}" alt="" loading="lazy" /><span class="c-rate">${icon("star")}${f.rating.toFixed(1)}</span></div>
  <div class="c-film-body"><b>${esc(f.title)}</b><span>${esc(f.cert)} · ${runtime(f.runtime)} · ${LANG[f.lang] || ""}</span>
  <div class="c-film-times">${times.map((t) => `<i>${t}</i>`).join("")}</div></div>
</a>`;

function miniMap() {
  const r = rng(77);
  let out = "";
  for (const row of ["D", "E", "F", "G", "H", "J"]) {
    out += `<div class="mm-row"><span>${row}</span>`;
    for (let i = 1; i <= 14; i++) {
      const mine = row === "G" && (i === 7 || i === 8);
      const tk = !mine && r() < (row === "G" ? 0.5 : 0.38);
      out += `<i class="${mine ? "mine" : tk ? "tk" : ""}"></i>${i === 3 || i === 11 ? "<em></em>" : ""}`;
    }
    out += `</div>`;
  }
  return out;
}

const CHAT = `
  <button class="chat-fab" data-open-chat aria-label="Ask Interval">${icon("chat")}<span data-t="ask">Ask Interval</span></button>
  <div class="chat-scrim" data-close-chat></div>
  <section class="chat" id="chat" role="dialog" aria-modal="true" aria-labelledby="chat-title" aria-hidden="true">
    <header class="chat-head">
      <span class="chat-avatar"><span class="brand-mark"></span></span>
      <div class="chat-who"><b id="chat-title">Interval Assistant</b><span><i></i>Replies in seconds · also on WhatsApp</span></div>
      <button class="close" data-close-chat aria-label="Close assistant">${icon("close")}</button>
    </header>
    <div class="chat-log" id="chat-log" aria-live="polite">
      <p class="stamp">Today, 7:42 pm</p>
      <div class="msg bot"><p>Hi! I can find a film, pick great seats and book it in under a minute. What are you in the mood for?</p>
        <div class="sugs"><button class="sug">Tonight's thrillers</button><button class="sug">Something for the family</button><button class="sug">Best seats for Dune</button></div></div>
      <div class="msg me"><p>Something gripping tonight, 2 seats near Bodakdev</p></div>
      <div class="msg bot"><p>Three gripping picks at <b>Interval Sindhu Bhavan</b>, 2.4 km from you:</p>
        <div class="c-films">${filmCard(PICKS[0], ["8:15", "9:30", "10:45"])}${filmCard(PICKS[1], ["8:40", "10:10"])}${filmCard(PICKS[2], ["8:15", "10:45"])}</div></div>
      <div class="msg me"><p>Drishyam, around 9</p></div>
      <div class="msg bot"><p>Two shows near 9. The 9:30 in Vistara has better seats left:</p>
        <div class="c-times" role="group" aria-label="Showtimes">
          <button class="c-time" data-av="full" aria-pressed="false"><b>8:15 pm</b><span>Rumble · Almost full</span></button>
          <button class="c-time" data-av="go" aria-pressed="true"><b>9:30 pm</b><span>Vistara · Available</span></button>
          <button class="c-time" data-av="busy" aria-pressed="false"><b>10:45 pm</b><span>Screen 4 · Filling fast</span></button>
        </div></div>
      <div class="msg bot wide"><div class="c-seats">
          <div class="c-seats-top"><div><b>G7 and G8</b><span>Prime · ₹280 each</span></div><span class="tag">Best in hall</span></div>
          <div class="mm"><div class="mm-screen"></div>${miniMap()}</div>
          <p class="c-note">Dead centre, two thirds back: the sweet spot for sound and picture in Vistara.</p>
          <div class="c-actions"><button class="btn btn-ink btn-sm">Book these</button><button class="btn btn-soft btn-sm">Other seats</button></div>
        </div></div>
      <div class="msg me"><p>Book these</p></div>
      <div class="msg bot wide"><p>Holding them for you. Your Narmada Bank card gets 20% off, so I've applied it.</p>
        <div class="c-pay">
          <div class="c-pay-film"><img src="${IMG}w154${DRISHYAM.poster}" alt="" /><div><b>${esc(DRISHYAM.title)}</b><span>Today, 9:30 pm · Vistara</span><span>Sindhu Bhavan · Seats G7, G8</span></div></div>
          <dl>
            <div><dt>2 × Prime</dt><dd>₹560</dd></div>
            <div><dt>Convenience fee</dt><dd>₹60</dd></div>
            <div class="off"><dt>NARMADA20</dt><dd>−₹124</dd></div>
            <div class="tot"><dt>Total</dt><dd>₹496</dd></div>
          </dl>
          <button class="btn btn-ink c-paybtn">Pay ₹496 with UPI</button>
          <div class="c-pay-foot"><span class="hold"><i></i>Seats held for <b id="hold">7:42</b></span><a href="#">Card or netbanking</a></div>
        </div></div>
    </div>
    <form class="composer" id="composer">
      <label class="sr" for="chat-input">Message</label>
      <input id="chat-input" autocomplete="off" placeholder="Ask about films, times or seats" />
      <button type="button" class="icon-btn mic" aria-label="Speak">${icon("mic")}</button>
      <button class="send" aria-label="Send" disabled>${icon("send")}</button>
    </form>
  </section>`;

document.body.insertAdjacentHTML("beforeend", CHAT);
$(".demo-seats .mm")?.insertAdjacentHTML("beforeend", miniMap());
hydrateIcons($("#chat"));

const chatEl = $("#chat");
const log = $("#chat-log");
let chatOpener;

function openChat() {
  chatOpener = document.activeElement;
  document.body.classList.add("chat-open");
  chatEl.setAttribute("aria-hidden", "false");
  $$(".msg, .stamp", log).forEach((m, i) => m.style.setProperty("--d", Math.min(i, 8) * 60 + "ms"));
  requestAnimationFrame(() => (log.scrollTop = log.scrollHeight));
  if (matchMedia("(pointer: fine)").matches)
    setTimeout(() => $("#chat-input").focus({ preventScroll: true }), 350);
}

function closeChat() {
  document.body.classList.remove("chat-open");
  chatEl.setAttribute("aria-hidden", "true");
  chatOpener?.focus?.();
}

document.addEventListener("click", (e) => {
  if (e.target.closest("[data-open-chat]")) openChat();
  if (e.target.closest("[data-close-chat]")) closeChat();
});
addEventListener(
  "keydown",
  (e) => e.key === "Escape" && document.body.classList.contains("chat-open") && closeChat(),
);

$$(".c-time", chatEl).forEach((b) =>
  b.addEventListener("click", () =>
    $$(".c-time", chatEl).forEach((x) => x.setAttribute("aria-pressed", x === b)),
  ),
);

let hold = 7 * 60 + 42;
setInterval(() => {
  hold = Math.max(0, hold - 1);
  $("#hold").textContent = `${Math.floor(hold / 60)}:${String(hold % 60).padStart(2, "0")}`;
}, 1000);

function say(text) {
  log.insertAdjacentHTML(
    "beforeend",
    `<div class="msg me fresh"><p>${esc(text)}</p></div><div class="msg bot fresh typing"><p><i></i><i></i><i></i></p></div>`,
  );
  log.scrollTo({ top: log.scrollHeight, behavior: reduced ? "auto" : "smooth" });
  setTimeout(() => {
    const t = $(".typing", log);
    t.classList.remove("typing");
    $("p", t).textContent =
      "On it. This prototype replies with a script, the live assistant answers here in real time.";
    log.scrollTo({ top: log.scrollHeight, behavior: reduced ? "auto" : "smooth" });
  }, 1100);
}

const input = $("#chat-input");
input.addEventListener("input", () => ($(".send", chatEl).disabled = !input.value.trim()));
$("#composer").addEventListener("submit", (e) => {
  e.preventDefault();
  if (!input.value.trim()) return;
  say(input.value.trim());
  input.value = "";
  $(".send", chatEl).disabled = true;
});
$$(".sug", chatEl).forEach((b) => b.addEventListener("click", () => say(b.textContent)));

if (location.hash === "#chat") openChat();
