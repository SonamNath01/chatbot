/*! Maxi chat for any site: <script src="https://maxcinema.in/maxi.js" data-lang="gu" async></script> */
(function () {
  var script = document.currentScript;
  if (!script || window.__maxi) return;
  window.__maxi = true;
  var origin = new URL(script.src).origin;
  var lang = /^(en|gu|hi)$/.test(script.dataset.lang || "") ? script.dataset.lang : "en";
  var side = script.dataset.side === "left" ? "left" : "right";
  var frame = document.createElement("iframe");
  frame.src = origin + "/embed/chat?lang=" + lang;
  frame.title = "Maxi, Max Cinema chat";
  frame.allow = "microphone; clipboard-write";
  frame.setAttribute("allowtransparency", "true");
  var base =
    "position:fixed;bottom:0;border:0;z-index:2147483000;background:transparent;color-scheme:normal;" +
    side +
    ":0;";
  function size(open) {
    var small = window.innerWidth < 768;
    frame.style.cssText =
      base +
      (open
        ? small
          ? "width:100%;height:100%;"
          : side +
            ":16px;bottom:16px;width:min(420px,calc(100vw - 32px));height:min(760px,calc(100vh - 32px));border-radius:24px;box-shadow:0 30px 80px rgba(0,0,0,.35);"
        : "width:104px;height:104px;");
  }
  size(false);
  window.addEventListener("message", function (e) {
    if (e.origin !== origin || e.source !== frame.contentWindow || !e.data) return;
    if (e.data.maxi === "open") size(true);
    if (e.data.maxi === "close") size(false);
  });
  function mount() {
    document.body.appendChild(frame);
  }
  if (document.body) mount();
  else document.addEventListener("DOMContentLoaded", mount);
})();
