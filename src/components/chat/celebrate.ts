/** A two-note chime when the ticket prints. The light does the rest. */
export function celebrate() {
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
