/** Finds an answer whose SHA-256 with the challenge starts with `bits` zero bits (about 65k tries at 16). */
export async function solveChallenge(challenge: string) {
  const bits = Number(challenge.split(".")[2]);
  const enc = new TextEncoder();
  for (let i = 0; ; i++) {
    const h = new Uint8Array(
      await crypto.subtle.digest("SHA-256", enc.encode(`${challenge}.${i}`)),
    );
    let zero = 0;
    for (const b of h) {
      if (b === 0) {
        zero += 8;
        continue;
      }
      zero += Math.clz32(b) - 24;
      break;
    }
    if (zero >= bits) return `${challenge}.${i}`;
  }
}
