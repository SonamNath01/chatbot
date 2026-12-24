import type { ChatLang } from "@/lib/i18n/languages";
import { baseLanguage } from "@/lib/i18n/languages";

const en = {
  hello: "Hello! Looking for a film, or help with a booking?",
  thanks: "Anytime. Enjoy the film.",
  robot:
    "I'm Maxi, an AI assistant, not a person. I can find films, book seats, cancel and answer questions, or bring in someone from the box office.",
  onNow: "Here's what's on. Tap a time to pick seats.",
  onDay: "Here's what's on {day}. Tap a time to pick seats.",
  closest: "Nothing showing fits that exactly. These are playing now:",
  about: "{film}. Tap a time to pick seats.",
  already: "{film} is already showing. Tap a time to pick seats.",
  dontKnow:
    "I don't have an answer to that. Someone at the box office can help, or try one of these.",
  withPerson: "Films with {who}:",
  playsIn: "{film} is playing in {formats}. Language: {languages}.",
  remind: "Set a reminder on the {film} page and we'll tell you when booking opens.",
  paymentsDown:
    "Online payments aren't working right now, so I can't finish this booking. Please try again in a few minutes, or book at the box office.",
  notOut: "{film} opens on {date}.",
  rated: "Audiences give {film} {rating} out of 10.",
  noRating: "{film} doesn't have an audience score yet.",
  cast: "{film} stars {cast}.",
  length: "{film} runs {length}.",
  ends: "{film} runs {length}. With ads and trailers, the {start} show should end around {end}.",
  superlative: {
    shortest: "The shortest one showing is {film}, at {length}.",
    longest: "The longest one showing is {film}, at {length}.",
    top: "The best rated right now is {film}, {rating} out of 10.",
  },
  upcoming: "Coming up:",
  noUpcoming: "Nothing is announced yet. These are playing now:",
  prices: "Prices per seat. They change with the day and time, so this is the range for the week.",
  lateShows: "The last shows {day}:",
  lost: "Sorry to hear that. Report it here and the team will look for it.",
  gift: "Buy a gift card or check a balance here.",
  whichCity: "{what}. Which city?",
  links: { lost: "Lost and found", gift: "Gift cards" },
  days: { tonight: "tonight", today: "today", tomorrow: "tomorrow" },
  tickets: { one: "1 ticket", many: "{n} tickets" },
  hm: "{h}h {m}m",
};
export type AnswerMessages = typeof en;

const hi: AnswerMessages = {
  hello: "नमस्ते! कोई फ़िल्म देखनी है, या बुकिंग में मदद चाहिए?",
  thanks: "कभी भी। फ़िल्म का मज़ा लीजिए।",
  robot:
    "मैं Maxi हूँ, एक AI असिस्टेंट, इंसान नहीं। मैं फ़िल्म ढूँढ सकता हूँ, सीट बुक या कैंसल कर सकता हूँ, सवालों के जवाब दे सकता हूँ, या बॉक्स ऑफिस से किसी को बुला सकता हूँ।",
  onNow: "अभी ये फ़िल्में लगी हैं। सीट चुनने के लिए समय पर टैप करें।",
  onDay: "{day} ये फ़िल्में लगी हैं। सीट चुनने के लिए समय पर टैप करें।",
  closest: "बिल्कुल वैसी कोई फ़िल्म नहीं लगी है। अभी ये चल रही हैं:",
  about: "{film}। सीट चुनने के लिए समय पर टैप करें।",
  already: "{film} लग चुकी है। सीट चुनने के लिए समय पर टैप करें।",
  dontKnow: "इसका जवाब मेरे पास नहीं है। बॉक्स ऑफिस से कोई मदद कर सकता है, या इनमें से कुछ चुनें।",
  withPerson: "{who} की फ़िल्में:",
  playsIn: "{film} {formats} में लगी है। भाषा: {languages}।",
  remind: "{film} के पेज पर रिमाइंडर लगाएँ, बुकिंग खुलते ही हम बता देंगे।",
  paymentsDown:
    "अभी ऑनलाइन पेमेंट नहीं हो पा रहा, इसलिए बुकिंग पूरी नहीं कर सकता। कुछ मिनट बाद फिर कोशिश करें, या बॉक्स ऑफिस पर बुक करें।",
  notOut: "{film} {date} को रिलीज़ होगी।",
  rated: "दर्शकों ने {film} को 10 में से {rating} दिए हैं।",
  noRating: "{film} की दर्शक रेटिंग अभी नहीं आई है।",
  cast: "{film} में {cast} हैं।",
  length: "{film} {length} की है।",
  ends: "{film} {length} की है। विज्ञापन और ट्रेलर मिलाकर {start} का शो लगभग {end} बजे ख़त्म होगा।",
  superlative: {
    shortest: "अभी सबसे छोटी फ़िल्म {film} है, {length}।",
    longest: "अभी सबसे लंबी फ़िल्म {film} है, {length}।",
    top: "अभी सबसे अच्छी रेटिंग {film} की है, 10 में से {rating}।",
  },
  upcoming: "जल्द आ रही हैं:",
  noUpcoming: "अभी किसी नई फ़िल्म की घोषणा नहीं हुई है। फ़िलहाल ये चल रही हैं:",
  prices: "एक सीट की क़ीमत। दिन और समय के साथ बदलती है, इसलिए यह पूरे हफ़्ते की रेंज है।",
  lateShows: "{day} के आख़िरी शो:",
  lost: "यह सुनकर अफ़सोस हुआ। यहाँ रिपोर्ट करें, टीम ढूँढेगी।",
  gift: "गिफ़्ट कार्ड ख़रीदें या बैलेंस यहाँ देखें।",
  whichCity: "{what}। किस शहर में?",
  links: { lost: "खोया-पाया", gift: "गिफ़्ट कार्ड" },
  days: { tonight: "आज रात", today: "आज", tomorrow: "कल" },
  tickets: { one: "1 टिकट", many: "{n} टिकट" },
  hm: "{h} घं {m} मि",
};

const gu: AnswerMessages = {
  hello: "નમસ્તે! કોઈ ફિલ્મ જોવી છે, કે બુકિંગમાં મદદ જોઈએ?",
  thanks: "ગમે ત્યારે. ફિલ્મની મજા માણો.",
  robot:
    "હું Maxi છું, એક AI આસિસ્ટન્ટ, માણસ નહીં. હું ફિલ્મ શોધી શકું, સીટ બુક કે કેન્સલ કરી શકું, સવાલોના જવાબ આપી શકું, અથવા બૉક્સ ઑફિસમાંથી કોઈને બોલાવી શકું.",
  onNow: "અત્યારે આ ફિલ્મો ચાલે છે. સીટ પસંદ કરવા સમય પર ટૅપ કરો.",
  onDay: "{day} આ ફિલ્મો ચાલે છે. સીટ પસંદ કરવા સમય પર ટૅપ કરો.",
  closest: "બરાબર એવી કોઈ ફિલ્મ ચાલતી નથી. અત્યારે આ ચાલે છે:",
  about: "{film}. સીટ પસંદ કરવા સમય પર ટૅપ કરો.",
  already: "{film} ચાલુ થઈ ગઈ છે. સીટ પસંદ કરવા સમય પર ટૅપ કરો.",
  dontKnow: "આનો જવાબ મારી પાસે નથી. બૉક્સ ઑફિસમાંથી કોઈ મદદ કરી શકે, અથવા આમાંથી કંઈક પસંદ કરો.",
  withPerson: "{who}ની ફિલ્મો:",
  playsIn: "{film} {formats}માં ચાલે છે. ભાષા: {languages}.",
  remind: "{film}ના પેજ પર રિમાઇન્ડર મૂકો, બુકિંગ ખૂલતાં જ અમે જણાવીશું.",
  paymentsDown:
    "અત્યારે ઑનલાઇન પેમેન્ટ થતું નથી, એટલે બુકિંગ પૂરું કરી શકતો નથી. થોડી મિનિટ પછી ફરી પ્રયત્ન કરો, અથવા બૉક્સ ઑફિસ પર બુક કરો.",
  notOut: "{film} {date}એ રિલીઝ થશે.",
  rated: "દર્શકોએ {film}ને 10માંથી {rating} આપ્યા છે.",
  noRating: "{film}નું દર્શક રેટિંગ હજી આવ્યું નથી.",
  cast: "{film}માં {cast} છે.",
  length: "{film} {length}ની છે.",
  ends: "{film} {length}ની છે. જાહેરાતો અને ટ્રેલર સાથે {start}નો શો લગભગ {end} વાગ્યે પૂરો થશે.",
  superlative: {
    shortest: "અત્યારે સૌથી ટૂંકી ફિલ્મ {film} છે, {length}.",
    longest: "અત્યારે સૌથી લાંબી ફિલ્મ {film} છે, {length}.",
    top: "અત્યારે સૌથી સારું રેટિંગ {film}નું છે, 10માંથી {rating}.",
  },
  upcoming: "ટૂંક સમયમાં આવે છે:",
  noUpcoming: "હજી કોઈ નવી ફિલ્મ જાહેર થઈ નથી. અત્યારે આ ચાલે છે:",
  prices: "એક સીટનો ભાવ. દિવસ અને સમય પ્રમાણે બદલાય છે, એટલે આ આખા અઠવાડિયાની રેન્જ છે.",
  lateShows: "{day}ના છેલ્લા શો:",
  lost: "સાંભળીને દુઃખ થયું. અહીં જાણ કરો, ટીમ શોધશે.",
  gift: "ગિફ્ટ કાર્ડ ખરીદો કે બૅલેન્સ અહીં જુઓ.",
  whichCity: "{what}. કયા શહેરમાં?",
  links: { lost: "ખોવાયેલી વસ્તુઓ", gift: "ગિફ્ટ કાર્ડ" },
  days: { tonight: "આજે રાત્રે", today: "આજે", tomorrow: "કાલે" },
  tickets: { one: "1 ટિકિટ", many: "{n} ટિકિટ" },
  hm: "{h} ક {m} મિ",
};

const hinglish: AnswerMessages = {
  hello: "Hello! Koi film dekhni hai, ya booking mein help chahiye?",
  thanks: "Anytime. Film enjoy karo.",
  robot:
    "Main Maxi hoon, ek AI assistant, insaan nahi. Film dhoondh sakta hoon, seat book ya cancel kar sakta hoon, ya box office se kisi ko bula sakta hoon.",
  onNow: "Abhi yeh films lagi hain. Seat chunne ke liye time par tap karo.",
  onDay: "{day} yeh films lagi hain. Seat chunne ke liye time par tap karo.",
  closest: "Bilkul waisi film nahi lagi hai. Abhi yeh chal rahi hain:",
  about: "{film}. Seat chunne ke liye time par tap karo.",
  already: "{film} lag chuki hai. Seat chunne ke liye time par tap karo.",
  dontKnow:
    "Iska jawab mere paas nahi hai. Box office se koi help kar sakta hai, ya inme se kuch chuno.",
  withPerson: "{who} ki films:",
  playsIn: "{film} {formats} mein lagi hai. Language: {languages}.",
  remind: "{film} ke page par reminder lagao, booking khulte hi hum bata denge.",
  paymentsDown:
    "Abhi online payment nahi ho pa raha, isliye booking poori nahi kar sakta. Kuch minute baad phir try karo, ya box office par book karo.",
  notOut: "{film} {date} ko release hogi.",
  rated: "Audience ne {film} ko 10 mein se {rating} diye hain.",
  noRating: "{film} ki audience rating abhi nahi aayi.",
  cast: "{film} mein {cast} hain.",
  length: "{film} {length} ki hai.",
  ends: "{film} {length} ki hai. Ads aur trailers ke saath {start} ka show lagbhag {end} baje khatam hoga.",
  superlative: {
    shortest: "Abhi sabse chhoti film {film} hai, {length}.",
    longest: "Abhi sabse lambi film {film} hai, {length}.",
    top: "Abhi sabse achhi rating {film} ki hai, 10 mein se {rating}.",
  },
  upcoming: "Jaldi aa rahi hain:",
  noUpcoming: "Abhi koi nayi film announce nahi hui. Filhaal yeh chal rahi hain:",
  prices:
    "Ek seat ka price. Din aur time ke saath badalta hai, isliye yeh poore hafte ki range hai.",
  lateShows: "{day} ke last shows:",
  lost: "Sunkar bura laga. Yahan report karo, team dhoondhegi.",
  gift: "Gift card kharido ya balance yahan dekho.",
  whichCity: "{what}. Kis city mein?",
  links: { lost: "Lost and found", gift: "Gift cards" },
  days: { tonight: "aaj raat", today: "aaj", tomorrow: "kal" },
  tickets: { one: "1 ticket", many: "{n} tickets" },
  hm: "{h}h {m}m",
};

const gujlish: AnswerMessages = {
  hello: "Hello! Koi film jovi che, ke booking ma help joie che?",
  thanks: "Game tyare. Film enjoy karo.",
  robot:
    "Hu Maxi chu, ek AI assistant, manas nahi. Film shodhi saku, seat book ke cancel kari saku, ke box office mathi koi ne bolavi saku.",
  onNow: "Atyare aa films chale che. Seat pasand karva time par tap karo.",
  onDay: "{day} aa films chale che. Seat pasand karva time par tap karo.",
  closest: "Barabar evi film nathi chalti. Atyare aa chale che:",
  about: "{film}. Seat pasand karva time par tap karo.",
  already: "{film} chalu thai gai che. Seat pasand karva time par tap karo.",
  dontKnow:
    "Aano jawab mari pase nathi. Box office mathi koi help kari sake, ke aama thi kaik pasand karo.",
  withPerson: "{who} ni films:",
  playsIn: "{film} {formats} ma chale che. Language: {languages}.",
  remind: "{film} na page par reminder muko, booking khulta j ame janavishu.",
  paymentsDown:
    "Atyare online payment thatu nathi, etle booking puru kari shakto nathi. Thodi minute pachhi fari try karo, ke box office par book karo.",
  notOut: "{film} {date} e release thashe.",
  rated: "Audience e {film} ne 10 mathi {rating} aapya che.",
  noRating: "{film} nu audience rating haji nathi aavyu.",
  cast: "{film} ma {cast} che.",
  length: "{film} {length} ni che.",
  ends: "{film} {length} ni che. Ads ane trailers sathe {start} no show lagbhag {end} vagye puro thashe.",
  superlative: {
    shortest: "Atyare sauthi tunki film {film} che, {length}.",
    longest: "Atyare sauthi lambi film {film} che, {length}.",
    top: "Atyare sauthi saru rating {film} nu che, 10 mathi {rating}.",
  },
  upcoming: "Tunk samay ma aave che:",
  noUpcoming: "Haji koi navi film announce nathi thai. Atyare aa chale che:",
  prices: "Ek seat no bhav. Divas ane time pramane badlay che, etle aa aakha week ni range che.",
  lateShows: "{day} na chhella shows:",
  lost: "Sambhli ne dukh thayu. Ahi report karo, team shodhshe.",
  gift: "Gift card kharido ke balance ahi juo.",
  whichCity: "{what}. Kaya city ma?",
  links: { lost: "Lost and found", gift: "Gift cards" },
  days: { tonight: "aaje raate", today: "aaje", tomorrow: "kale" },
  tickets: { one: "1 ticket", many: "{n} tickets" },
  hm: "{h}h {m}m",
};

const ALL: Partial<Record<string, AnswerMessages>> = { en, hi, gu, hinglish, gujlish };

/** Answers for languages without their own copy come in the closest core language. */
export const answerMessages = (l: ChatLang): AnswerMessages => ALL[l] ?? ALL[baseLanguage(l)] ?? en;
