/*! Maxi, Max Cinema's booking assistant, for any website.
 * <script src="https://maxcinema.in/maxi.js" async></script>
 * Options (all optional): data-lang="auto|en|hi|gu" data-theme="auto|dark|light" data-side="right|left"
 * API: Maxi.open(), Maxi.open("2 tickets for tonight"), Maxi.close()
 * The frame stays invisible until Max Cinema confirms this site is on its allowed list.
 */
(function () {
  "use strict";
  if (window.Maxi) return;
  var script =
    document.currentScript ||
    document.querySelector('script[src$="/maxi.js"], script[src*="/maxi.js?"]');
  if (!script) return;
  var origin = new URL(script.src, location.href).origin;
  var data = script.dataset || {};
  var LANGS = ["en", "hi", "gu"];
  var pick = function (v, list, fallback) {
    v = String(v || "").toLowerCase();
    return list.indexOf(v) >= 0 ? v : fallback;
  };
  var lang = pick(data.lang, LANGS.concat("auto"), "auto");
  if (lang === "auto") {
    var wanted = [document.documentElement.lang].concat(
      navigator.languages || [navigator.language],
    );
    lang = "en";
    for (var i = 0; i < wanted.length; i++) {
      var tag = String(wanted[i] || "")
        .slice(0, 2)
        .toLowerCase();
      if (LANGS.indexOf(tag) >= 0) {
        lang = tag;
        break;
      }
    }
  }
  var theme = pick(data.theme, ["auto", "dark", "light"], "auto");
  var side = pick(data.side, ["right", "left"], "right");

  var frame = document.createElement("iframe");
  frame.src = origin + "/embed/chat?lang=" + lang + "&host=" + encodeURIComponent(location.origin);
  frame.title =
    lang === "hi"
      ? "Maxi, Max Cinema चैट"
      : lang === "gu"
        ? "Maxi, Max Cinema ચેટ"
        : "Maxi, Max Cinema chat";
  frame.allow = "microphone; clipboard-write";
  frame.setAttribute("allowtransparency", "true");
  frame.setAttribute("data-maxi", "");

  var open = false;
  var ready = false;
  var queue = [];
  var rootOverflow = "";
  var scheme = theme === "auto" ? "light dark" : theme;
  var base =
    "position:fixed;bottom:0;border:0;margin:0;padding:0;z-index:2147483000;background:transparent;max-width:none;max-height:none;color-scheme:" +
    scheme +
    ";" +
    side +
    ":0;";

  function small() {
    return window.innerWidth < 768;
  }
  function size() {
    frame.style.cssText =
      base +
      (ready ? "" : "visibility:hidden;pointer-events:none;") +
      (open
        ? small()
          ? "width:100%;height:100%;height:100dvh;"
          : side +
            ":16px;bottom:16px;width:min(420px,calc(100vw - 32px));height:min(760px,calc(100vh - 32px));border-radius:24px;box-shadow:0 30px 80px rgba(0,0,0,.35);"
        : "width:104px;height:104px;");
    var lock = open && small();
    var root = document.documentElement.style;
    if (lock && root.overflow !== "hidden") {
      rootOverflow = root.overflow;
      root.overflow = "hidden";
    } else if (!lock && root.overflow === "hidden") root.overflow = rootOverflow;
  }

  function send(msg) {
    if (ready) frame.contentWindow.postMessage(msg, origin);
    else queue.push(msg);
  }

  window.addEventListener("message", function (e) {
    if (e.origin !== origin || e.source !== frame.contentWindow || !e.data) return;
    var m = e.data.maxi;
    if (m === "ready") {
      ready = true;
      size();
      while (queue.length) frame.contentWindow.postMessage(queue.shift(), origin);
    } else if (m === "open" || m === "close") {
      open = m === "open";
      size();
    }
  });
  window.addEventListener("resize", function () {
    if (open) size();
  });

  window.Maxi = {
    open: function (ask) {
      send(
        typeof ask === "string" && ask
          ? { maxi: "open", ask: ask.slice(0, 300) }
          : { maxi: "open" },
      );
    },
    close: function () {
      send({ maxi: "close" });
    },
  };

  size();
  function mount() {
    document.body.appendChild(frame);
  }
  if (document.body) mount();
  else document.addEventListener("DOMContentLoaded", mount);
})();
