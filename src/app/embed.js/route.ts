/**
 * One-line install for any website:
 *   <script src="https://chat.maxcinema.in/embed.js" data-lang="gu" async></script>
 * Adds an "Ask Maxi" button that opens the chat in an iframe served from this app.
 */
export function GET(req: Request) {
  const origin = process.env.NEXT_PUBLIC_APP_URL ?? new URL(req.url).origin;
  const js = `(()=>{if(window.__maxEmbed)return;window.__maxEmbed=1;
var s=document.currentScript,l=(s&&s.dataset.lang)||"en";if(!/^(en|hi|gu)$/.test(l))l="en";
var o=${JSON.stringify(origin)},f,b=document.createElement("button");
b.type="button";b.textContent=l==="hi"?"मैक्सी से पूछें":l==="gu"?"મૅક્સીને પૂછો":"Ask Maxi";b.setAttribute("aria-expanded","false");
b.style.cssText="position:fixed;right:20px;bottom:20px;z-index:2147483646;border:0;border-radius:999px;padding:14px 20px;font:600 15px system-ui,sans-serif;background:#f3b65b;color:#1d1407;box-shadow:0 8px 24px rgba(0,0,0,.3);cursor:pointer";
b.onclick=function(){if(!f){f=document.createElement("iframe");f.src=o+"/embed/"+l;f.title="Max Cinema chat";f.allow="microphone";
f.style.cssText="position:fixed;right:16px;bottom:84px;z-index:2147483647;width:min(420px,calc(100vw - 32px));height:min(680px,calc(100vh - 110px));border:0;border-radius:20px;background:#0a0a09;box-shadow:0 12px 40px rgba(0,0,0,.4)";
document.body.appendChild(f);b.setAttribute("aria-expanded","true");return}
var open=f.style.display==="none";f.style.display=open?"":"none";b.setAttribute("aria-expanded",String(open))};
document.body.appendChild(b)})();`;
  return new Response(js, {
    headers: {
      "content-type": "text/javascript; charset=utf-8",
      "cache-control": "public, max-age=300",
      "access-control-allow-origin": "*",
    },
  });
}
