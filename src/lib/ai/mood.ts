const ANGRY = [
  /\b(worst|terrible|pathetic|useless|horrible|disgusting|ridiculous|fraud|scam|cheat(ed|ing)?|rubbish|nonsense|angry|furious|fed up|unacceptable|shameful|disappointed|never again|consumer court|complain(t)?)\b/i,
  /\b(bakwas|bekar|bekaar|ghatiya|faltu|dhokha|chor|pagal|gussa|pareshan|sharam|bewakoof|nakama|bekaar che|ghatiya che|chhetarpindi)\b/i,
  /बकवास|बेकार|घटिया|धोखा|फालतू|गुस्सा|परेशान|शर्म|शिकायत|बेवकूफ|चोर/,
  /બકવાસ|બેકાર|ઘટિયા|છેતરપિંડી|ગુસ્સો|પરેશાન|શરમ|ફરિયાદ|નકામું/,
];
const SOFT =
  /\b(still|again|already told|third time|waiting (for|since)|no reply|not working|money (was )?deducted|paise kat|paisa kapay|refund nahi|refund nathi)\b|पैसे कट|પૈસા કપા/i;

export interface Mood {
  upset: boolean;
  score: number;
}

/** Cheap rules for "this customer is upset": angry words, shouting, piles of !!!, and repeated grievances. */
export function detectMood(text: string, previousScore = 0): Mood {
  let score = 0;
  for (const r of ANGRY) if (r.test(text)) score += 2;
  if (SOFT.test(text)) score += 1;
  const letters = text.replace(/[^A-Za-z]/g, "");
  if (letters.length >= 12 && letters === letters.toUpperCase()) score += 1;
  if (/[!?]{3,}/.test(text)) score += 1;
  const total = score + (score > 0 ? Math.min(previousScore, 2) : 0);
  return { upset: total >= 2, score: total };
}
