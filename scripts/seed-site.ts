import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as schema from "../src/db/schema";
import { fromIST } from "../src/lib/time";

type L = { en: string; hi: string; gu: string };

const AUDIO_DESCRIBED = new Set(["ramayana-rise-of-a-legend", "amba", "avengers-doomsday", "wildwood", "yeh-prem-mol-liya"]);

const SUMMARIES: Record<string, L> = {
  "avengers-doomsday": { en: "Heroes from three universes collide as Doctor Doom threatens everything.", hi: "तीन ब्रह्मांडों के नायक आमने-सामने, और डॉक्टर डूम सब कुछ मिटाने पर तुला है।", gu: "ત્રણ બ્રહ્માંડના નાયકો સામસામે છે, અને ડૉક્ટર ડૂમ બધું ખતમ કરવા માગે છે." },
  "dune-part-three": { en: "Emperor Paul Atreides faces the cost of his rule as old allies return.", hi: "सम्राट पॉल एट्रीडीज़ को अपने राज की कीमत चुकानी है, पुराने साथी लौट आए हैं।", gu: "સમ્રાટ પૉલ એટ્રીડીઝે પોતાના શાસનની કિંમત ચૂકવવી પડે છે, જૂના સાથીઓ પાછા આવ્યા છે." },
  "the-hunger-games-sunrise-on-the-reaping": { en: "Panem, 24 years before Katniss: the reaping for the 50th Hunger Games.", hi: "कैटनिस से 24 साल पहले का पैनम: 50वें हंगर गेम्स का चुनाव।", gu: "કેટનિસનાં 24 વર્ષ પહેલાંનું પેનમ: 50મી હંગર ગેમ્સની પસંદગી." },
  "ramayana-rise-of-a-legend": { en: "Ram and Sita's marriage and exile begin a legend of love and duty.", hi: "राम और सीता का विवाह और वनवास, प्रेम और कर्तव्य की गाथा की शुरुआत।", gu: "રામ અને સીતાનાં લગ્ન અને વનવાસથી પ્રેમ અને ફરજની ગાથા શરૂ થાય છે." },
  "i-play-rocky": { en: "The true story of how an unknown Sylvester Stallone fought to star in Rocky.", hi: "अनजान सिल्वेस्टर स्टैलोन की सच्ची कहानी, जिसने रॉकी में हीरो बनने की ज़िद की।", gu: "અજાણ્યા સિલ્વેસ્ટર સ્ટેલોનની સાચી વાર્તા, જેણે રૉકીમાં હીરો બનવાની જીદ પકડી." },
  wildwood: { en: "Prue enters a magical forest to rescue her baby brother from the crows.", hi: "प्रू अपने छोटे भाई को कौओं से छुड़ाने एक जादुई जंगल में जाती है।", gu: "પ્રૂ પોતાના નાના ભાઈને કાગડાઓથી છોડાવવા જાદુઈ જંગલમાં જાય છે." },
  scene: { en: "A retired officer returns for a case that echoes one he closed years ago.", hi: "रिटायर्ड अफ़सर एक ऐसे केस के लिए लौटता है जो सालों पुराने केस जैसा है।", gu: "નિવૃત્ત અધિકારી એવા કેસ માટે પાછા ફરે છે જે વર્ષો જૂના કેસ જેવો છે." },
  "godzilla-minus-zero": { en: "Two years after the war, a new Godzilla threatens Japan's fragile peace.", hi: "युद्ध के दो साल बाद, नया गॉडज़िला जापान की नाज़ुक शांति को खतरे में डालता है।", gu: "યુદ્ધનાં બે વર્ષ પછી, નવો ગૉડઝિલા જાપાનની નાજુક શાંતિ જોખમમાં મૂકે છે." },
  "o-m-operation-mole": { en: "An undercover agent takes on a red sanders smuggling cartel.", hi: "एक अंडरकवर एजेंट लाल चंदन तस्करी के गिरोह से भिड़ता है।", gu: "એક અંડરકવર એજન્ટ લાલ ચંદનની દાણચોરી કરતી ટોળકી સામે લડે છે." },
  dnk: { en: "A young man's stealing habit drags his whole family into trouble.", hi: "एक युवक की चोरी की आदत पूरे परिवार को मुसीबत में डाल देती है।", gu: "એક યુવાનની ચોરીની આદત આખા પરિવારને મુશ્કેલીમાં મૂકે છે." },
  bouma: { en: "A singer returns to a secretive estate as a missing-women case closes in.", hi: "एक गायिका रहस्यमयी हवेली लौटती है, जहाँ लापता औरतों का केस खुलता है।", gu: "એક ગાયિકા રહસ્યમય હવેલીમાં પાછી ફરે છે, જ્યાં ગુમ થયેલી સ્ત્રીઓનો કેસ ખૂલે છે." },
  eetha: { en: "The rise of Tamasha and Lavani star Vithabai Narayangaonkar.", hi: "तमाशा और लावणी की स्टार विठाबाई नारायणगांवकर का सफ़र।", gu: "તમાશા અને લાવણીની સ્ટાર વિઠાબાઈ નારાયણગાંવકરની સફર." },
  "yeh-prem-mol-liya": { en: "Two best friends fall in love, until one lie tests both families.", hi: "दो पक्के दोस्तों को प्यार हो जाता है, पर एक झूठ दोनों परिवारों को परखता है।", gu: "બે પાકા મિત્રો પ્રેમમાં પડે છે, પણ એક જૂઠ બંને પરિવારોની કસોટી કરે છે." },
  "maatrubhumi-may-war-rest-in-peace": { en: "Indian soldiers hold the line at Galwan on 15 June 2020.", hi: "15 जून 2020 को गलवान में डटे रहे भारतीय सैनिकों की कहानी।", gu: "15 જૂન 2020ના રોજ ગલવાનમાં અડગ રહેલા ભારતીય સૈનિકોની વાર્તા." },
  bokshi: { en: "A grieving girl faces her destiny on a school trip to an ancient site.", hi: "माँ को खो चुकी एक लड़की स्कूल ट्रिप पर अपनी किस्मत से टकराती है।", gu: "માતાને ગુમાવનારી છોકરી સ્કૂલ પ્રવાસમાં પોતાના ભાગ્યનો સામનો કરે છે." },
  amba: { en: "A girl of Gir and the lion king: a story of people and wildlife living together.", hi: "गिर की बेटी और जंगल का राजा: इंसान और वन्यजीवों के साथ की कहानी।", gu: "ગીરની દીકરી અને જંગલનો રાજા: માણસ અને વન્યજીવના સાથની વાર્તા." },
  "jumanji-open-world": { en: "Jumanji breaks out of the console and its chaos comes home.", hi: "जुमांजी कंसोल से बाहर निकलता है और उसका हंगामा घर तक आ जाता है।", gu: "જુમાનજી કન્સોલમાંથી બહાર આવે છે અને તેનો હંગામો ઘર સુધી પહોંચે છે." },
  "the-angry-birds-movie-3": { en: "Red takes on fatherhood while saving the world.", hi: "रेड पिता बनने की चुनौती और दुनिया बचाने का काम साथ निभाता है।", gu: "રેડ પિતા બનવાનો પડકાર અને દુનિયા બચાવવાનું કામ સાથે નિભાવે છે." },
  "narnia-the-magician-s-nephew": { en: "Two children find pools to other worlds and wake a deadly queen.", hi: "दो बच्चे दूसरी दुनिया के रास्ते ढूँढते हैं और एक खतरनाक रानी को जगा देते हैं।", gu: "બે બાળકો બીજી દુનિયાના રસ્તા શોધે છે અને એક ખતરનાક રાણીને જગાડી દે છે." },
  king: { en: "A mentor and his disciple fight to survive against impossible odds.", hi: "गुरु और शिष्य नामुमकिन हालात में ज़िंदा रहने की जंग लड़ते हैं।", gu: "ગુરુ અને શિષ્ય અશક્ય સંજોગોમાં જીવતા રહેવાની લડાઈ લડે છે." },
  "golmaal-5": { en: "The Golmaal gang is back after 20 years for a brand-new comedy.", hi: "20 साल बाद गोलमाल गैंग एक नई कॉमेडी के साथ लौट आया है।", gu: "20 વર્ષ પછી ગોલમાલ ગેંગ નવી કૉમેડી સાથે પાછી આવી છે." },
  athimanoharam: { en: "A police officer's demanding job collides with his family life.", hi: "एक पुलिस अफ़सर की कठिन नौकरी उसके परिवार से टकराती है।", gu: "એક પોલીસ અધિકારીની કઠિન નોકરી તેના પરિવાર સાથે ટકરાય છે." },
};

const FESTIVAL_OFFERS = [
  { code: "PATANG15", from: "2027-01-10", to: "2027-01-16", percent: 15, title: { en: "Uttarayan: 15% off", hi: "उत्तरायण: 15% छूट", gu: "ઉત્તરાયણ: 15% છૂટ" }, description: { en: "15% off tickets for the kite-festival week, up to ₹150.", hi: "पतंग उत्सव के हफ़्ते में टिकट पर 15% छूट, ₹150 तक।", gu: "પતંગ ઉત્સવના અઠવાડિયે ટિકિટ પર 15% છૂટ, ₹150 સુધી." } },
  { code: "EID2027", from: "2027-03-08", to: "2027-03-14", percent: 10, title: { en: "Eid Mubarak: 10% off", hi: "ईद मुबारक: 10% छूट", gu: "ઈદ મુબારક: 10% છૂટ" }, description: { en: "10% off tickets for Eid week, up to ₹150.", hi: "ईद के हफ़्ते में टिकट पर 10% छूट, ₹150 तक।", gu: "ઈદના અઠવાડિયે ટિકિટ પર 10% છૂટ, ₹150 સુધી." } },
  { code: "GARBA20", from: "2027-09-30", to: "2027-10-09", percent: 20, title: { en: "Navratri: 20% off matinees", hi: "नवरात्रि: मैटिनी पर 20% छूट", gu: "નવરાત્રિ: મેટિની પર 20% છૂટ" }, description: { en: "Catch a film before garba. 20% off shows before 5 pm.", hi: "गरबा से पहले फ़िल्म देखें। शाम 5 बजे से पहले के शो पर 20% छूट।", gu: "ગરબા પહેલાં ફિલ્મ જુઓ. સાંજે 5 પહેલાંના શો પર 20% છૂટ." }, endMinute: 17 * 60 },
  { code: "DIWALI25", from: "2027-10-26", to: "2027-11-04", percent: 25, title: { en: "Diwali: 25% off family tickets", hi: "दिवाली: फ़ैमिली टिकट पर 25% छूट", gu: "દિવાળી: ફેમિલી ટિકિટ પર 25% છૂટ" }, description: { en: "Book 4 or more seats and save 25%, up to ₹400.", hi: "4 या ज़्यादा सीटें बुक करें और 25% बचाएँ, ₹400 तक।", gu: "4 કે વધુ સીટ બુક કરો અને 25% બચાવો, ₹400 સુધી." }, minTickets: 4, max: 40000 },
];

/** Site stream extras: film flags and summaries, festival offers. */
export async function seedSite(db: PostgresJsDatabase<typeof schema>, films: { id: string; slug: string }[]) {
  await db.insert(schema.filmFlags).values(
    films.map((f) => ({ filmId: f.id, audioDescription: AUDIO_DESCRIBED.has(f.slug), summary: SUMMARIES[f.slug] ?? null })),
  );
  await db.insert(schema.offers).values(
    FESTIVAL_OFFERS.map((o) => ({
      code: o.code,
      kind: "promo" as const,
      title: o.title,
      description: o.description,
      benefit: { type: "percent" as const, percent: o.percent, maxPaise: o.max ?? 15000, appliesTo: "tickets" as const },
      eligibility: { ...(o.minTickets ? { minTickets: o.minTickets } : {}), ...(o.endMinute ? { endMinute: o.endMinute } : {}) },
      validFrom: fromIST(o.from, "00:00"),
      validTo: fromIST(o.to, "23:59"),
    })),
  );
}
