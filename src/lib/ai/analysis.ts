const STOP = new Set(
  "a an the is are am i me my we you your it its of to in on at for and or but do does did can could will would be been was were what which who how when where why there this that these those please hi hello hey ok okay plz pls tell know want need any some about with from have has get".split(
    " ",
  ),
);

export const tokens = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFC")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOP.has(w))
    .map((w) => (w.length > 4 && w.endsWith("s") ? w.slice(0, -1) : w));

const jaccard = (a: Set<string>, b: Set<string>) => {
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter || 1);
};

export interface Cluster {
  representative: string;
  members: string[];
  key: string;
}

/** Greedy single-pass clustering by word overlap. Good enough for a few hundred questions a week. */
export function clusterQuestions(questions: string[], threshold = 0.4): Cluster[] {
  const groups: { centre: Set<string>; members: string[] }[] = [];
  for (const q of questions) {
    const t = new Set(tokens(q));
    if (!t.size) continue;
    const best = groups.map((g) => ({ g, s: jaccard(g.centre, t) })).sort((a, b) => b.s - a.s)[0];
    if (best && best.s >= threshold) {
      best.g.members.push(q);
      for (const w of t) best.g.centre.add(w);
    } else groups.push({ centre: t, members: [q] });
  }
  return groups
    .map((g) => {
      const representative = [...g.members].sort((a, b) => a.length - b.length)[
        Math.floor(g.members.length / 2)
      ];
      return {
        representative,
        members: g.members,
        key: [...new Set(tokens(representative))].sort().slice(0, 6).join("-"),
      };
    })
    .sort((a, b) => b.members.length - a.members.length);
}

export const TOPICS: [string, RegExp][] = [
  ["refund", /refund|money back|paise wapas|paisa pacha|रिफंड|રિફંડ/i],
  ["payment", /payment|paid|deducted|upi|card|kat gaye|kapai|पेमेंट|પેમેન્ટ/i],
  ["booking", /booking|ticket|seat|book|बुकिंग|टिकट|બુકિંગ|ટિકિટ/i],
  ["food", /food|popcorn|snack|combo|cold|stale|khana|nasto|खाना|ખાવાનું/i],
  ["cleanliness", /dirty|clean|smell|washroom|toilet|गंदा|ગંદુ/i],
  ["sound_picture", /sound|audio|picture|screen|projector|blurry|volume|आवाज़|અવાજ/i],
  ["staff", /staff|rude|behaviou?r|guard|manager/i],
  ["safety", /unsafe|harass|fight|fire|emergency|safety/i],
  ["accessibility", /wheelchair|ramp|lift|accessible|disabled/i],
];

export const topicOf = (text: string) => TOPICS.find(([, re]) => re.test(text))?.[0] ?? "other";

export interface ChatForScoring {
  messages: {
    role: string;
    content: string;
    failed: boolean;
    language?: string | null;
    toolCalls?: { name: string; ok: boolean }[];
  }[];
  status: string;
  handedOff: boolean;
  booked: boolean;
  thumbsDown: number;
  thumbsUp: number;
  upsetTurns: number;
}

/** Rules judge used when the AI is off: 0–100 for accuracy, tone and resolution, with reasons. */
export function scoreChatRules(c: ChatForScoring) {
  const notes: string[] = [];
  const bot = c.messages.filter((m) => m.role === "assistant");
  const checks = bot.flatMap((m) => m.toolCalls ?? []).filter((t) => t.name.startsWith("check:"));
  const failed = bot.filter((m) => m.failed).length;
  const toolErrors = bot
    .flatMap((m) => m.toolCalls ?? [])
    .filter((t) => !t.ok && !t.name.startsWith("check:")).length;
  let accuracy = 100 - checks.length * 25 - toolErrors * 10 - c.thumbsDown * 20;
  if (checks.length) notes.push(`${checks.length} reply checks failed`);
  if (toolErrors) notes.push(`${toolErrors} tool errors`);
  if (c.thumbsDown) notes.push(`${c.thumbsDown} thumbs down`);
  const users = c.messages.filter((m) => m.role === "user");
  const langMiss = bot.filter(
    (m, i) => users[i]?.language && m.language && users[i].language !== m.language,
  ).length;
  let tone = 100 - langMiss * 15 - (c.upsetTurns > 1 && !c.handedOff ? 30 : 0) + c.thumbsUp * 5;
  if (langMiss) notes.push(`${langMiss} replies in a different language`);
  if (c.upsetTurns > 1 && !c.handedOff) notes.push("upset customer not passed to a person");
  let resolution = c.booked ? 100 : c.handedOff ? 75 : 60;
  resolution -= failed * 15;
  if (failed) notes.push(`${failed} unsure replies`);
  if (c.booked) notes.push("ended in a booking");
  const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));
  accuracy = clamp(accuracy);
  tone = clamp(tone);
  resolution = clamp(resolution);
  return {
    accuracy,
    tone,
    resolution,
    overall: clamp(accuracy * 0.5 + tone * 0.2 + resolution * 0.3),
    notes,
  };
}
