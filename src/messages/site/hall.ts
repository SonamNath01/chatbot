import type { Locale } from "@/lib/i18n";

const en = {
  now: "now",
  taken: "Taken",
  free: "Free",
  seatsLeft: "{n} left",
  ends: "ends {time}",
  day: "Day",
  jump: "Go to",
  places: "Cinemas",
  halls: "Halls",
  boardHint: "Each show is drawn at its real start and length.",
  inHall: "You're in {hall} at {cinema}. The {time} show has {n} seats free.",
  credits: "Cast and crew",
  jobs: { Writer: "Written by", Music: "Music", Cinematography: "Cinematography" } as Record<
    string,
    string
  >,
  story: "The story",
  facts: "Details",
};
export type HallCopy = typeof en;

const gu: HallCopy = {
  now: "હમણાં",
  taken: "ભરાયેલી",
  free: "ખાલી",
  seatsLeft: "{n} બાકી",
  ends: "{time}એ પૂરો",
  day: "દિવસ",
  jump: "અહીં જાઓ",
  places: "સિનેમા",
  halls: "હોલ",
  boardHint: "દરેક શો તેના સાચા સમય અને લંબાઈ પ્રમાણે દોરેલો છે.",
  inHall: "તમે {cinema}ના {hall} હોલમાં છો. {time}ના શોમાં {n} સીટ ખાલી છે.",
  credits: "કલાકારો અને ટીમ",
  jobs: { Writer: "લેખન", Music: "સંગીત", Cinematography: "સિનેમેટોગ્રાફી" },
  story: "વાર્તા",
  facts: "વિગતો",
};
const hi: HallCopy = {
  now: "अभी",
  taken: "भरी हुई",
  free: "खाली",
  seatsLeft: "{n} बाकी",
  ends: "{time} पर ख़त्म",
  day: "दिन",
  jump: "यहाँ जाएँ",
  places: "सिनेमा",
  halls: "हॉल",
  boardHint: "हर शो अपने असली समय और लंबाई के हिसाब से दिखाया गया है.",
  inHall: "आप {cinema} के {hall} हॉल में हैं. {time} के शो में {n} सीटें ख़ाली हैं.",
  credits: "कलाकार और टीम",
  jobs: { Writer: "लेखन", Music: "संगीत", Cinematography: "सिनेमैटोग्राफ़ी" },
  story: "कहानी",
  facts: "जानकारी",
};
export const hallCopy = (l: Locale) => ({ en, gu, hi })[l];
