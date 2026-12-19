const COLOURS = ["#f3b65b", "#f4f1ea", "#a6d3a0", "#ff8f6e"];

/** A short burst of ticket-shaped confetti over the chat panel, and a two-note cheer. */
export function celebrate(host: HTMLElement, sound: boolean) {
  const canvas = document.createElement("canvas");
  const r = host.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = r.width * dpr;
  canvas.height = r.height * dpr;
  canvas.className = "c-confetti";
  canvas.setAttribute("aria-hidden", "true");
  host.appendChild(canvas);
  const ctx = canvas.getContext("2d")!;
  ctx.scale(dpr, dpr);
  const bits = Array.from({ length: 90 }, (_, i) => ({
    x: r.width / 2 + (Math.random() - 0.5) * 60,
    y: r.height * 0.45,
    vx: (Math.random() - 0.5) * 9,
    vy: -6 - Math.random() * 8,
    rot: Math.random() * Math.PI,
    vr: (Math.random() - 0.5) * 0.3,
    w: 5 + Math.random() * 5,
    h: 8 + Math.random() * 6,
    c: COLOURS[i % COLOURS.length],
  }));
  const start = performance.now();
  const tick = (now: number) => {
    const t = now - start;
    ctx.clearRect(0, 0, r.width, r.height);
    ctx.globalAlpha = Math.max(0, 1 - t / 1600);
    for (const b of bits) {
      b.vy += 0.32;
      b.vx *= 0.985;
      b.x += b.vx;
      b.y += b.vy;
      b.rot += b.vr;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.rot);
      ctx.fillStyle = b.c;
      ctx.beginPath();
      ctx.roundRect(-b.w / 2, -b.h / 2, b.w, b.h, 1.5);
      ctx.fill();
      ctx.restore();
    }
    if (t < 1600) requestAnimationFrame(tick);
    else canvas.remove();
  };
  requestAnimationFrame(tick);
  if (!sound) return;
  try {
    const ac = new AudioContext();
    [659.25, 987.77].forEach((f, i) => {
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = "triangle";
      o.frequency.value = f;
      const at = ac.currentTime + i * 0.12;
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(0.12, at + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, at + 0.5);
      o.connect(g).connect(ac.destination);
      o.start(at);
      o.stop(at + 0.55);
    });
    setTimeout(() => ac.close(), 900);
  } catch {}
}
