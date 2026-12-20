import type { FilmFormat, LayoutSpec, OfferBenefit, OfferEligibility } from "./seed-types";

export const CITIES = [
  { slug: "ahmedabad", name: { en: "Ahmedabad", hi: "अहमदाबाद", gu: "અમદાવાદ" }, lat: "23.0225", lng: "72.5714", sort: 0 },
  { slug: "surat", name: { en: "Surat", hi: "सूरत", gu: "સુરત" }, lat: "21.1702", lng: "72.8311", sort: 1 },
  { slug: "vadodara", name: { en: "Vadodara", hi: "वडोदरा", gu: "વડોદરા" }, lat: "22.3072", lng: "73.1812", sort: 2 },
  { slug: "rajkot", name: { en: "Rajkot", hi: "राजकोट", gu: "રાજકોટ" }, lat: "22.3039", lng: "70.8022", sort: 3 },
];

type ScreenSeed = { name: string; formats: FilmFormat[]; premium?: boolean; spec: LayoutSpec };

const S = {
  vistara: (): ScreenSeed => ({
    name: "Vistara",
    formats: ["vistara", "laser", "3d"],
    premium: true,
    spec: {
      seatsPerRow: 30,
      aislesAfter: [5, 23],
      wheelchair: 3,
      blocks: [
        { rows: 3, category: "classic", seats: 24 },
        { rows: 8, category: "prime" },
        { rows: 4, category: "prime", gapBefore: 1 },
        { rows: 2, category: "recliner", seats: 20, pairs: true, gapBefore: 1 },
      ],
    },
  }),
  lounge: (name = "The Lounge"): ScreenSeed => ({
    name,
    formats: ["2d", "laser"],
    premium: true,
    spec: { seatsPerRow: 12, aislesAfter: [5], wheelchair: 1, blocks: [{ rows: 6, category: "recliner", pairs: true }] },
  }),
  rumble: (): ScreenSeed => ({
    name: "Rumble",
    formats: ["rumble", "3d"],
    spec: { seatsPerRow: 16, aislesAfter: [7], wheelchair: 1, blocks: [{ rows: 8, category: "prime" }] },
  }),
  standard: (name: string, rows: number, perRow: number, formats: FilmFormat[] = ["2d", "3d"]): ScreenSeed => ({
    name,
    formats,
    spec: {
      seatsPerRow: perRow,
      aislesAfter: perRow >= 18 ? [3, perRow - 5] : [Math.floor(perRow / 2) - 1],
      wheelchair: 2,
      blocks: [
        { rows: Math.max(2, Math.round(rows * 0.3)), category: "classic" },
        { rows: Math.max(2, rows - Math.round(rows * 0.3) - 2), category: "prime", gapBefore: 1 },
        { rows: 2, category: "recliner", seats: perRow - 4, pairs: true, gapBefore: 1 },
      ],
    },
  }),
};

export const CINEMAS = [
  {
    slug: "ahmedabad-sindhu-bhavan",
    city: "ahmedabad",
    name: "Max Cinema Sindhu Bhavan",
    shortCode: "AMD",
    address: "Plot 14, Sindhu Bhavan Marg, Bodakdev, Ahmedabad 380054",
    lat: "23.0396",
    lng: "72.5037",
    phone: "+91 79 4000 1201",
    amenities: ["Vistara large-format hall", "Rumble motion seats", "Recliner lounge", "Café & bar counter", "Valet"],
    parking: "Basement parking for 320 cars and 500 two-wheelers. First 3 hours free with a ticket.",
    accessibility: ["Step-free entry from the porch", "Lift to all levels", "Wheelchair spaces in every hall", "Accessible toilets on each floor", "Hearing loop in Vistara"],
    fnbNote: "Full kitchen: live popcorn, fresh vada pav, masala chai brewed every 20 minutes.",
    heroTone: "#2B2A27",
    screens: [S.vistara(), S.rumble(), S.lounge(), S.standard("Screen 4", 12, 20), S.standard("Screen 5", 10, 18), S.standard("Screen 6", 8, 14, ["2d"])],
  },
  {
    slug: "surat-vesu",
    city: "surat",
    name: "Max Cinema Vesu",
    shortCode: "SRT",
    address: "Third floor, Vesu Main Road, near VIP Circle, Surat 395007",
    lat: "21.1418",
    lng: "72.7709",
    phone: "+91 261 400 2202",
    amenities: ["Laser projection", "Recliner lounge", "Kids' play corner", "Café counter"],
    parking: "Mall parking, 1,200 spaces. Validated for 4 hours.",
    accessibility: ["Ramp at the north entry", "Lifts", "Wheelchair spaces in every hall", "Accessible toilets"],
    fnbNote: "Try the Surti locho sliders, made fresh in the evening.",
    heroTone: "#33302B",
    screens: [S.standard("Screen 1", 14, 22, ["laser", "2d", "3d"]), S.lounge(), S.standard("Screen 3", 11, 18), S.standard("Screen 4", 9, 16, ["2d"]), S.standard("Screen 5", 8, 14, ["2d"])],
  },
  {
    slug: "vadodara-alkapuri",
    city: "vadodara",
    name: "Max Cinema Alkapuri",
    shortCode: "VAD",
    address: "R.C. Dutt Road, Alkapuri, Vadodara 390007",
    lat: "22.3106",
    lng: "73.1708",
    phone: "+91 265 400 3303",
    amenities: ["Rumble motion seats", "Recliner rows", "Rooftop café"],
    parking: "Open-air parking behind the building, 180 cars.",
    accessibility: ["Step-free entry", "Lift", "Wheelchair spaces", "Accessible toilet on ground floor"],
    fnbNote: "Rooftop café opens an hour before the first show.",
    heroTone: "#2A2825",
    screens: [S.rumble(), S.standard("Screen 2", 12, 20, ["2d", "3d", "laser"]), S.standard("Screen 3", 10, 16), S.standard("Screen 4", 8, 14, ["2d"])],
  },
  {
    slug: "rajkot-race-course",
    city: "rajkot",
    name: "Max Cinema Race Course",
    shortCode: "RJT",
    address: "Ring Road, opposite Race Course Garden, Rajkot 360001",
    lat: "22.2994",
    lng: "70.7984",
    phone: "+91 281 400 4404",
    amenities: ["All-recliner lounge", "Laser projection", "Family boxes"],
    parking: "Street-level parking for 140 cars, attendants on duty.",
    accessibility: ["Ramp entry", "Lift", "Wheelchair spaces", "Accessible toilet"],
    fnbNote: "Kathiyawadi snacks counter, and the best chai on Ring Road.",
    heroTone: "#2E2B27",
    screens: [S.standard("Screen 1", 13, 20, ["laser", "2d", "3d"]), S.lounge("Lounge"), S.standard("Screen 3", 9, 16, ["2d"])],
  },
];

type L = { en: string; hi: string; gu: string };

export const PEOPLE_NAMES = [
  "Aarav Shah", "Diya Patel", "Kabir Mehta", "Ananya Desai", "Vihaan Joshi", "Ishita Trivedi", "Reyansh Pandya", "Saanvi Parikh",
  "Arjun Bhatt", "Myra Vyas", "Dhruv Thakkar", "Kiara Modi", "Yash Raval", "Aditi Chauhan", "Krish Solanki", "Riya Gandhi",
  "Parth Dave", "Nisha Rana", "Harsh Kapoor", "Pooja Sharma", "Rohan Verma", "Sneha Gupta", "Aman Khan", "Fatima Sheikh",
  "Neel Jadeja", "Heer Mistry", "Om Barot", "Tanvi Acharya", "Jay Prajapati", "Khushi Rathod",
];

export const FNB = [
  { slug: "salted-popcorn", name: { en: "Salted Popcorn (Large)", hi: "नमकीन पॉपकॉर्न (बड़ा)", gu: "નમકીન પોપકોર્ન (મોટું)" }, description: { en: "Popped every 15 minutes, sea salt, real butter.", hi: "हर 15 मिनट में ताज़ा, समुद्री नमक और असली मक्खन।", gu: "દર 15 મિનિટે તાજું, દરિયાઈ મીઠું અને અસલી માખણ." }, pricePaise: 26000, sort: 1 },
  { slug: "caramel-popcorn", name: { en: "Gur Caramel Popcorn", hi: "गुड़ कैरमल पॉपकॉर्न", gu: "ગોળ કેરેમલ પોપકોર્ન" }, description: { en: "Jaggery caramel, a pinch of salt.", hi: "गुड़ का कैरमल, चुटकी भर नमक।", gu: "ગોળનું કેરેમલ, ચપટી મીઠું." }, pricePaise: 29000, sort: 2 },
  { slug: "vada-pav", name: { en: "Vada Pav (2)", hi: "वड़ा पाव (2)", gu: "વડા પાઉં (2)" }, description: { en: "Fried fresh, dry garlic chutney.", hi: "ताज़ा तला हुआ, सूखी लहसुन चटनी।", gu: "તાજા તળેલા, સૂકી લસણની ચટણી." }, pricePaise: 16000, sort: 3 },
  { slug: "samosa", name: { en: "Punjabi Samosa (2)", hi: "पंजाबी समोसा (2)", gu: "પંજાબી સમોસા (2)" }, description: { en: "With tamarind and mint chutneys.", hi: "इमली और पुदीने की चटनी के साथ।", gu: "આમલી અને ફુદીનાની ચટણી સાથે." }, pricePaise: 14000, sort: 4 },
  { slug: "nachos", name: { en: "Nachos & Salsa", hi: "नाचोज़ और साल्सा", gu: "નાચોઝ અને સાલ્સા" }, description: { en: "Warm cheese sauce, jalapeños.", hi: "गरम चीज़ सॉस, हालापेन्यो।", gu: "ગરમ ચીઝ સૉસ, હાલાપેન્યો." }, pricePaise: 24000, sort: 5 },
  { slug: "masala-chai", name: { en: "Masala Chai", hi: "मसाला चाय", gu: "મસાલા ચા" }, description: { en: "Brewed every 20 minutes.", hi: "हर 20 मिनट में ताज़ा।", gu: "દર 20 મિનિટે તાજી." }, pricePaise: 8000, sort: 6 },
  { slug: "cold-coffee", name: { en: "Cold Coffee", hi: "कोल्ड कॉफ़ी", gu: "કોલ્ડ કૉફી" }, description: { en: "Thick, sweet, the way it should be.", hi: "गाढ़ी और मीठी, जैसी होनी चाहिए।", gu: "ઘટ્ટ અને મીઠી, જેવી હોવી જોઈએ." }, pricePaise: 17000, sort: 7 },
  { slug: "soft-drink", name: { en: "Soft Drink (500ml)", hi: "सॉफ़्ट ड्रिंक (500ml)", gu: "સૉફ્ટ ડ્રિંક (500ml)" }, description: { en: "Cola, lemon or jeera soda.", hi: "कोला, लेमन या जीरा सोडा।", gu: "કોલા, લેમન કે જીરા સોડા." }, pricePaise: 12000, sort: 8 },
  { slug: "interval-combo", isCombo: true, name: { en: "Interval Combo", hi: "इंटरवल कॉम्बो", gu: "ઇન્ટરવલ કૉમ્બો" }, description: { en: "Large salted popcorn + 2 soft drinks.", hi: "बड़ा नमकीन पॉपकॉर्न + 2 सॉफ़्ट ड्रिंक।", gu: "મોટું નમકીન પોપકોર્ન + 2 સૉફ્ટ ડ્રિંક." }, pricePaise: 42000, sort: 0 },
  { slug: "chai-samosa-combo", isCombo: true, name: { en: "Chai & Samosa", hi: "चाय-समोसा", gu: "ચા-સમોસા" }, description: { en: "2 samosas + 2 masala chai.", hi: "2 समोसे + 2 मसाला चाय।", gu: "2 સમોસા + 2 મસાલા ચા." }, pricePaise: 24000, sort: 0 },
  { slug: "family-combo", isCombo: true, name: { en: "Family Combo", hi: "फ़ैमिली कॉम्बो", gu: "ફેમિલી કૉમ્બો" }, description: { en: "2 large popcorns, nachos, 4 drinks.", hi: "2 बड़े पॉपकॉर्न, नाचोज़, 4 ड्रिंक।", gu: "2 મોટા પોપકોર્ન, નાચોઝ, 4 ડ્રિંક." }, pricePaise: 99000, sort: 0 },
];

export const OFFERS: {
  code: string;
  kind: "bank" | "weekday" | "student" | "senior" | "combo" | "promo";
  title: L;
  description: L;
  benefit: OfferBenefit;
  eligibility: OfferEligibility;
  usageLimit?: number;
  perUserLimit?: number;
}[] = [
  {
    code: "NARMADA20",
    kind: "bank",
    title: { en: "20% off with Narmada Bank cards", hi: "नर्मदा बैंक कार्ड पर 20% छूट", gu: "નર્મદા બેંક કાર્ડ પર 20% છૂટ" },
    description: { en: "Up to ₹200 off tickets on any day. Credit and debit cards starting 411111 or 524242.", hi: "किसी भी दिन टिकट पर ₹200 तक की छूट। 411111 या 524242 से शुरू होने वाले कार्ड।", gu: "કોઈપણ દિવસે ટિકિટ પર ₹200 સુધીની છૂટ. 411111 અથવા 524242 થી શરૂ થતાં કાર્ડ." },
    benefit: { type: "percent", percent: 20, maxPaise: 20000, appliesTo: "tickets" },
    eligibility: { cardBins: ["411111", "524242"], minTickets: 2 },
    perUserLimit: 2,
  },
  {
    code: "TUESDAY99",
    kind: "weekday",
    title: { en: "₹99 Tuesdays", hi: "₹99 वाला मंगलवार", gu: "₹99 મંગળવાર" },
    description: { en: "Classic seats at ₹99 for every Tuesday show.", hi: "हर मंगलवार, क्लासिक सीट सिर्फ़ ₹99 में।", gu: "દર મંગળવારે, ક્લાસિક સીટ ફક્ત ₹99માં." },
    benefit: { type: "seat_price", pricePaise: 9900, category: "classic" },
    eligibility: { daysOfWeek: [2], categories: ["classic"], maxTickets: 6 },
  },
  {
    code: "STUDENT",
    kind: "student",
    title: { en: "Student pricing", hi: "स्टूडेंट प्राइस", gu: "સ્ટુડન્ટ પ્રાઇસ" },
    description: { en: "25% off tickets, Monday to Thursday, shows before 6 pm. Show a valid college ID at entry.", hi: "सोमवार से गुरुवार, शाम 6 बजे से पहले के शो पर 25% छूट। एंट्री पर कॉलेज ID दिखाएँ।", gu: "સોમથી ગુરુવાર, સાંજે 6 પહેલાંના શો પર 25% છૂટ. એન્ટ્રી પર કૉલેજ ID બતાવો." },
    benefit: { type: "percent", percent: 25, maxPaise: 15000, appliesTo: "tickets" },
    eligibility: { daysOfWeek: [1, 2, 3, 4], endMinute: 18 * 60, requiresId: "student", maxTickets: 2 },
    perUserLimit: 4,
  },
  {
    code: "SENIOR",
    kind: "senior",
    title: { en: "Seniors' matinee", hi: "सीनियर सिटिज़न मैटिनी", gu: "સિનિયર સિટીઝન મેટિની" },
    description: { en: "30% off tickets for guests 60+, shows before 5 pm, any day. Photo ID at entry.", hi: "60+ उम्र के मेहमानों के लिए शाम 5 बजे से पहले के शो पर 30% छूट। एंट्री पर फ़ोटो ID।", gu: "60+ ઉંમરના મહેમાનો માટે સાંજે 5 પહેલાંના શો પર 30% છૂટ. એન્ટ્રી પર ફોટો ID." },
    benefit: { type: "percent", percent: 30, appliesTo: "tickets" },
    eligibility: { endMinute: 17 * 60, requiresId: "senior", maxTickets: 4 },
  },
  {
    code: "COMBO249",
    kind: "combo",
    title: { en: "Interval Combo at ₹249", hi: "इंटरवल कॉम्बो ₹249 में", gu: "ઇન્ટરવલ કૉમ્બો ₹249માં" },
    description: { en: "Pre-order the Interval Combo online and pay ₹249 instead of ₹420.", hi: "ऑनलाइन प्री-ऑर्डर करें और इंटरवल कॉम्बो ₹420 की जगह ₹249 में पाएँ।", gu: "ઓનલાઇન પ્રી-ઓર્ડર કરો અને ઇન્ટરવલ કૉમ્બો ₹420ને બદલે ₹249માં મેળવો." },
    benefit: { type: "fnb_combo", itemSlug: "interval-combo", pricePaise: 24900 },
    eligibility: {},
  },
  {
    code: "FIRSTSHOW",
    kind: "promo",
    title: { en: "₹150 off your first booking", hi: "पहली बुकिंग पर ₹150 की छूट", gu: "પહેલી બુકિંગ પર ₹150ની છૂટ" },
    description: { en: "New to Max Cinema? Take ₹150 off when you book 2 or more tickets.", hi: "मैक्स सिनेमा पर नए हैं? 2 या ज़्यादा टिकट पर ₹150 की छूट।", gu: "મેક્સ સિનેમા પર નવા છો? 2 કે વધુ ટિકિટ પર ₹150ની છૂટ." },
    benefit: { type: "flat", amountPaise: 15000, appliesTo: "total" },
    eligibility: { minTickets: 2, newCustomersOnly: true },
    perUserLimit: 1,
  },
  {
    code: "RECLINE2",
    kind: "weekday",
    title: { en: "Wednesday recliners: buy 1, get 1", hi: "बुधवार रिक्लाइनर: एक के साथ एक", gu: "બુધવાર રિક્લાઇનર: એક સાથે એક" },
    description: { en: "Every second recliner is free on Wednesday shows.", hi: "बुधवार के शो पर हर दूसरा रिक्लाइनर मुफ़्त।", gu: "બુધવારના શોમાં દરેક બીજું રિક્લાઇનર મફત." },
    benefit: { type: "bogo", category: "recliner" },
    eligibility: { daysOfWeek: [3], categories: ["recliner"], minTickets: 2 },
    usageLimit: 500,
  },
  {
    code: "CAMPUS15",
    kind: "student",
    title: { en: "College code: 15% off", hi: "कॉलेज कोड: 15% छूट", gu: "કૉલેજ કોડ: 15% છૂટ" },
    description: { en: "For college partners. 15% off tickets on any show. Show your college ID at entry.", hi: "पार्टनर कॉलेजों के लिए, किसी भी शो पर 15% छूट। एंट्री पर कॉलेज ID दिखाएँ।", gu: "પાર્ટનર કૉલેજો માટે, કોઈપણ શો પર 15% છૂટ. એન્ટ્રી પર કૉલેજ ID બતાવો." },
    benefit: { type: "percent", percent: 15, maxPaise: 12000, appliesTo: "tickets" },
    eligibility: { requiresId: "student", maxTickets: 4 },
    perUserLimit: 6,
  },
  {
    code: "TEAMMAX",
    kind: "promo",
    title: { en: "Corporate partner: 12% off", hi: "कॉर्पोरेट पार्टनर: 12% छूट", gu: "કૉર્પોરેટ પાર્ટનર: 12% છૂટ" },
    description: { en: "For staff of partner companies. Book with your work email (@infosys.com, @adani.com, @torrentpower.com).", hi: "पार्टनर कंपनियों के स्टाफ़ के लिए। अपने ऑफ़िस ईमेल से बुक करें।", gu: "પાર્ટનર કંપનીઓના સ્ટાફ માટે. તમારા ઑફિસ ઈમેલથી બુક કરો." },
    benefit: { type: "percent", percent: 12, appliesTo: "total" },
    eligibility: { emailDomains: ["infosys.com", "adani.com", "torrentpower.com"] },
  },
];

/** Live events screened as shows: they book like films, with their own seat map. */
export const EVENTS: { slug: string; kind: "cricket" | "concert" | "comedy" | "gaming"; title: string; titleLocal: { hi: string; gu: string }; host: string; runtimeMin: number; certificate: "U" | "UA13+"; language: string; tagline: string; synopsis: L; accent: string; day: number; time: string }[] = [
  { slug: "live-ind-aus-boxing-day", kind: "cricket", title: "India v Australia, Boxing Day Test: Day 1 live", titleLocal: { hi: "भारत बनाम ऑस्ट्रेलिया, बॉक्सिंग डे टेस्ट: पहला दिन लाइव", gu: "ભારત વિ. ઑસ્ટ્રેલિયા, બૉક્સિંગ ડે ટેસ્ટ: પહેલો દિવસ લાઇવ" }, host: "Star Sports feed", runtimeMin: 420, certificate: "U", language: "Hindi", tagline: "Every ball on the big screen.", synopsis: { en: "The first day of the Boxing Day Test from Melbourne, live on the big screen with stadium sound.", hi: "मेलबर्न से बॉक्सिंग डे टेस्ट का पहला दिन, बड़े पर्दे पर लाइव, स्टेडियम जैसी आवाज़ के साथ।", gu: "મેલબર્નથી બૉક્સિંગ ડે ટેસ્ટનો પહેલો દિવસ, મોટા પડદે લાઇવ, સ્ટેડિયમ જેવા અવાજ સાથે." }, accent: "#3E7BD6", day: 6, time: "05:00" },
  { slug: "live-arijit-unplugged", kind: "concert", title: "Arijit Singh: Unplugged, live from Mumbai", titleLocal: { hi: "अरिजीत सिंह: अनप्लग्ड, मुंबई से लाइव", gu: "અરિજીત સિંહ: અનપ્લગ્ડ, મુંબઈથી લાઇવ" }, host: "Live concert relay", runtimeMin: 150, certificate: "U", language: "Hindi", tagline: "Sing along, loud.", synopsis: { en: "A live relay of the unplugged night in Mumbai, with Dolby sound.", hi: "मुंबई के अनप्लग्ड शो का लाइव प्रसारण, डॉल्बी साउंड के साथ।", gu: "મુંબઈના અનપ્લગ્ડ શોનું લાઇવ પ્રસારણ, ડૉલ્બી સાઉન્ડ સાથે." }, accent: "#C2563A", day: 3, time: "20:00" },
  { slug: "live-gujarati-standup-night", kind: "comedy", title: "Hasya Raat: Gujarati stand-up night", titleLocal: { hi: "हास्य रात: गुजराती स्टैंड-अप नाइट", gu: "હાસ્ય રાત: ગુજરાતી સ્ટેન્ડ-અપ નાઇટ" }, host: "Four comics, one mic", runtimeMin: 120, certificate: "UA13+", language: "Gujarati", tagline: "Laugh in your own language.", synopsis: { en: "Four of Gujarat's sharpest comics, live on stage in the hall.", hi: "गुजरात के चार बेहतरीन कॉमेडियन, हॉल में लाइव।", gu: "ગુજરાતના ચાર શ્રેષ્ઠ કૉમેડિયન, હૉલમાં લાઇવ." }, accent: "#D9A23B", day: 2, time: "21:00" },
  { slug: "live-bgmi-finals-screening", kind: "gaming", title: "BGMI India Series finals, big-screen watch party", titleLocal: { hi: "BGMI इंडिया सीरीज़ फ़ाइनल, बड़े पर्दे पर वॉच पार्टी", gu: "BGMI ઇન્ડિયા સિરીઝ ફાઇનલ, મોટા પડદે વૉચ પાર્ટી" }, host: "Esports relay", runtimeMin: 240, certificate: "UA13+", language: "Hindi", tagline: "The final circle, twelve metres wide.", synopsis: { en: "Watch the finals live with the crowd, casters and all.", hi: "फ़ाइनल लाइव देखिए, भीड़ और कमेंटेटर के साथ।", gu: "ફાઇનલ લાઇવ જુઓ, ભીડ અને કૉમેન્ટેટર સાથે." }, accent: "#6FA35B", day: 4, time: "18:00" },
];

export const FAQS: { topic: string; keywords: string[]; question: L; answer: L }[] = [
  {
    topic: "cancellation",
    keywords: ["cancel", "refund", "radd", "रद्द", "રદ", "paisa wapas"],
    question: { en: "Can I cancel my tickets?", hi: "क्या मैं टिकट कैंसल कर सकता हूँ?", gu: "શું હું ટિકિટ કેન્સલ કરી શકું?" },
    answer: {
      en: "Yes. Up to 4 hours before the show you get a full refund minus ₹20 per ticket. Between 4 hours and 1 hour you get 50% back. Under 1 hour, tickets can't be cancelled. The convenience fee isn't refundable. Refunds reach your account in 5–7 working days.",
      hi: "हाँ। शो से 4 घंटे पहले तक पूरा रिफंड मिलता है, बस ₹20 प्रति टिकट कटते हैं। 4 घंटे से 1 घंटे के बीच 50% वापस मिलता है। 1 घंटे से कम समय में कैंसल नहीं होता। कन्वीनियंस फ़ीस वापस नहीं होती। रिफंड 5–7 कामकाजी दिनों में आ जाता है।",
      gu: "હા. શોના 4 કલાક પહેલાં સુધી પૂરું રિફંડ મળે છે, ફક્ત ટિકિટ દીઠ ₹20 કપાય છે. 4 કલાકથી 1 કલાક વચ્ચે 50% પાછા મળે છે. 1 કલાકથી ઓછા સમયમાં કેન્સલ થતું નથી. કન્વીનિયન્સ ફી પાછી મળતી નથી. રિફંડ 5–7 કામકાજના દિવસમાં આવી જાય છે.",
    },
  },
  {
    topic: "arrival",
    keywords: ["early", "arrive", "entry", "pehle", "vahela"],
    question: { en: "How early should I arrive?", hi: "कितनी जल्दी पहुँचना चाहिए?", gu: "કેટલા વહેલા પહોંચવું જોઈએ?" },
    answer: {
      en: "Fifteen minutes is perfect. Ads and trailers run for about 10 minutes, and the doors open 20 minutes before the show.",
      hi: "15 मिनट पहले पहुँचना सबसे अच्छा है। विज्ञापन और ट्रेलर लगभग 10 मिनट चलते हैं, और दरवाज़े शो से 20 मिनट पहले खुलते हैं।",
      gu: "15 મિનિટ વહેલા પહોંચવું શ્રેષ્ઠ છે. જાહેરાત અને ટ્રેલર લગભગ 10 મિનિટ ચાલે છે, અને દરવાજા શોના 20 મિનિટ પહેલાં ખૂલે છે.",
    },
  },
  {
    topic: "outside_food",
    keywords: ["outside food", "bahar ka khana", "bahar nu khavanu", "tiffin", "water bottle"],
    question: { en: "Can I bring outside food?", hi: "क्या बाहर का खाना ला सकते हैं?", gu: "શું બહારનું ખાવાનું લાવી શકાય?" },
    answer: {
      en: "Outside food isn't allowed, except baby food and food for medical needs. Drinking water is free at every counter.",
      hi: "बाहर का खाना अलाउड नहीं है, सिवाय बच्चों के खाने और मेडिकल ज़रूरत के। पीने का पानी हर काउंटर पर मुफ़्त है।",
      gu: "બહારનું ખાવાનું માન્ય નથી, સિવાય બાળકોના ખોરાક અને મેડિકલ જરૂરિયાત. પીવાનું પાણી દરેક કાઉન્ટર પર મફત છે.",
    },
  },
  {
    topic: "kids",
    keywords: ["kids", "child", "baby", "bachcha", "baalak", "age"],
    question: { en: "Do children need a ticket?", hi: "क्या बच्चों को टिकट चाहिए?", gu: "શું બાળકોને ટિકિટ જોઈએ?" },
    answer: {
      en: "Children under 3 sitting on a lap don't need a ticket for U and UA7+ films. Everyone else needs their own seat. A-rated films are 18+ only, and ID may be checked.",
      hi: "U और UA7+ फ़िल्मों के लिए गोद में बैठने वाले 3 साल से छोटे बच्चों को टिकट नहीं चाहिए। बाक़ी सबको अपनी सीट चाहिए। A रेटेड फ़िल्में सिर्फ़ 18+ के लिए हैं।",
      gu: "U અને UA7+ ફિલ્મો માટે ખોળામાં બેસતા 3 વર્ષથી નાના બાળકોને ટિકિટ નથી જોઈતી. બાકી બધાને પોતાની સીટ જોઈએ. A રેટેડ ફિલ્મો ફક્ત 18+ માટે છે.",
    },
  },
  {
    topic: "wheelchair",
    keywords: ["wheelchair", "accessible", "disabled", "divyang", "ramp", "lift"],
    question: { en: "Are your cinemas wheelchair accessible?", hi: "क्या सिनेमा व्हीलचेयर के लिए सुलभ है?", gu: "શું સિનેમા વ્હીલચેર માટે સુલભ છે?" },
    answer: {
      en: "Yes. Every hall has wheelchair spaces with a companion seat beside each, priced at the Classic rate. All four cinemas have step-free entry, lifts and accessible toilets.",
      hi: "हाँ। हर हॉल में व्हीलचेयर स्पेस है, हर एक के साथ एक साथी की सीट, क्लासिक के दाम पर। चारों सिनेमा में बिना सीढ़ी के एंट्री, लिफ़्ट और सुलभ टॉयलेट हैं।",
      gu: "હા. દરેક હોલમાં વ્હીલચેર સ્પેસ છે, દરેકની બાજુમાં સાથીની સીટ, ક્લાસિકના ભાવે. ચારેય સિનેમામાં પગથિયાં વગરની એન્ટ્રી, લિફ્ટ અને સુલભ ટોઇલેટ છે.",
    },
  },
  {
    topic: "formats",
    keywords: ["vistara", "rumble", "laser", "imax", "4dx", "3d", "format"],
    question: { en: "What are Vistara and Rumble?", hi: "Vistara और Rumble क्या हैं?", gu: "Vistara અને Rumble શું છે?" },
    answer: {
      en: "Vistara is our large-format hall: a floor-to-ceiling screen, dual-laser projection and 12-channel sound. Rumble has motion seats that move with the film, plus wind and water effects. Both carry a small surcharge.",
      hi: "Vistara हमारा लार्ज-फ़ॉर्मेट हॉल है: फ़र्श से छत तक स्क्रीन, डुअल-लेज़र प्रोजेक्शन और 12-चैनल साउंड। Rumble में सीटें फ़िल्म के साथ हिलती हैं, साथ में हवा और पानी के इफ़ेक्ट। दोनों पर थोड़ा अतिरिक्त चार्ज है।",
      gu: "Vistara અમારો લાર્જ-ફોર્મેટ હોલ છે: ફ્લોરથી છત સુધી સ્ક્રીન, ડ્યુઅલ-લેસર પ્રોજેક્શન અને 12-ચેનલ સાઉન્ડ. Rumbleમાં સીટ ફિલ્મ સાથે હલે છે, સાથે પવન અને પાણીની ઇફેક્ટ. બંને પર થોડો વધારાનો ચાર્જ છે.",
    },
  },
  {
    topic: "payment_failed",
    keywords: ["payment failed", "money deducted", "paise kat gaye", "paisa kapaya", "debited"],
    question: { en: "My payment failed but money was deducted.", hi: "पेमेंट फ़ेल हुआ लेकिन पैसे कट गए।", gu: "પેમેન્ટ ફેલ થયું પણ પૈસા કપાઈ ગયા." },
    answer: {
      en: "Don't worry. If a payment is captured but the booking didn't complete, it's refunded automatically within 5–7 working days. Share your phone number and we'll check it right away.",
      hi: "चिंता मत कीजिए। अगर पैसे कट गए पर बुकिंग पूरी नहीं हुई, तो 5–7 कामकाजी दिनों में अपने-आप रिफंड हो जाता है। अपना फ़ोन नंबर बताइए, हम अभी चेक करते हैं।",
      gu: "ચિંતા ન કરો. જો પૈસા કપાયા પણ બુકિંગ પૂરી ન થઈ, તો 5–7 કામકાજના દિવસમાં આપમેળે રિફંડ થઈ જાય છે. તમારો ફોન નંબર આપો, અમે હમણાં ચેક કરીએ.",
    },
  },
  {
    topic: "convenience_fee",
    keywords: ["convenience fee", "booking fee", "gst", "tax", "charges"],
    question: { en: "What is the convenience fee?", hi: "कन्वीनियंस फ़ीस क्या है?", gu: "કન્વીનિયન્સ ફી શું છે?" },
    answer: {
      en: "₹30 per ticket plus 18% GST on that fee, for booking online, on WhatsApp or through the assistant. Ticket prices already include GST, and we show the full breakdown before you pay.",
      hi: "ऑनलाइन, व्हाट्सऐप या असिस्टेंट से बुकिंग पर ₹30 प्रति टिकट और उस पर 18% GST। टिकट के दाम में GST पहले से शामिल है, और पेमेंट से पहले पूरा ब्रेकडाउन दिखता है।",
      gu: "ઓનલાઇન, વૉટ્સએપ કે આસિસ્ટન્ટથી બુકિંગ પર ટિકિટ દીઠ ₹30 અને તેના પર 18% GST. ટિકિટના ભાવમાં GST પહેલેથી સામેલ છે, અને પેમેન્ટ પહેલાં આખું બ્રેકડાઉન દેખાય છે.",
    },
  },
  {
    topic: "parking",
    keywords: ["parking", "car", "bike", "gaadi"],
    question: { en: "Is there parking?", hi: "क्या पार्किंग है?", gu: "શું પાર્કિંગ છે?" },
    answer: {
      en: "Yes, at all four cinemas. Ahmedabad has free basement parking for the first 3 hours, Surat validates mall parking for 4 hours, and Vadodara and Rajkot have open parking with attendants.",
      hi: "हाँ, चारों सिनेमा में। अहमदाबाद में पहले 3 घंटे बेसमेंट पार्किंग मुफ़्त है, सूरत में मॉल पार्किंग 4 घंटे वैलिडेट होती है, वडोदरा और राजकोट में अटेंडेंट वाली ओपन पार्किंग है।",
      gu: "હા, ચારેય સિનેમામાં. અમદાવાદમાં પહેલા 3 કલાક બેઝમેન્ટ પાર્કિંગ મફત છે, સુરતમાં મૉલ પાર્કિંગ 4 કલાક વેલિડેટ થાય છે, વડોદરા અને રાજકોટમાં એટેન્ડન્ટવાળું ખુલ્લું પાર્કિંગ છે.",
    },
  },
  {
    topic: "ticket_not_received",
    keywords: ["ticket not received", "no email", "ticket nahi aaya", "ticket nathi aavi", "resend"],
    question: { en: "I didn't get my ticket.", hi: "मुझे टिकट नहीं मिला।", gu: "મને ટિકિટ નથી મળી." },
    answer: {
      en: "Check your spam folder first. You can also look it up anytime with your booking ID and phone number, or ask me to resend it on WhatsApp or email.",
      hi: "पहले स्पैम फ़ोल्डर देखिए। आप बुकिंग ID और फ़ोन नंबर से कभी भी टिकट देख सकते हैं, या मुझसे व्हाट्सऐप या ईमेल पर दोबारा भेजने को कहिए।",
      gu: "પહેલાં સ્પામ ફોલ્ડર જુઓ. તમે બુકિંગ ID અને ફોન નંબરથી ગમે ત્યારે ટિકિટ જોઈ શકો છો, અથવા મને વૉટ્સએપ કે ઇમેઇલ પર ફરી મોકલવા કહો.",
    },
  },
  {
    topic: "seat_change",
    keywords: ["change seat", "seat badalna", "seat badalvi", "swap"],
    question: { en: "Can I change my seats after booking?", hi: "क्या बुकिंग के बाद सीट बदल सकते हैं?", gu: "શું બુકિંગ પછી સીટ બદલી શકાય?" },
    answer: {
      en: "Seats can't be swapped online. You can cancel within the policy and rebook, or ask the box office on arrival. They'll help if there's space.",
      hi: "ऑनलाइन सीट नहीं बदल सकते। पॉलिसी के अंदर कैंसल करके दोबारा बुक कर सकते हैं, या पहुँचने पर बॉक्स ऑफ़िस से पूछ सकते हैं।",
      gu: "ઓનલાઇન સીટ બદલી શકાતી નથી. પોલિસી મુજબ કેન્સલ કરીને ફરી બુક કરી શકો, અથવા પહોંચીને બૉક્સ ઑફિસને પૂછી શકો.",
    },
  },
  {
    topic: "offers",
    keywords: ["offer", "discount", "coupon", "promo", "code"],
    question: { en: "What offers are running?", hi: "अभी कौन से ऑफ़र चल रहे हैं?", gu: "અત્યારે કઈ ઑફર ચાલે છે?" },
    answer: {
      en: "₹99 Classic seats on Tuesdays, buy-one-get-one recliners on Wednesdays, student and seniors' pricing, 20% off with Narmada Bank cards, and the Interval Combo at ₹249. See the Offers page for the rules.",
      hi: "मंगलवार को ₹99 में क्लासिक सीट, बुधवार को रिक्लाइनर पर एक के साथ एक, स्टूडेंट और सीनियर प्राइस, नर्मदा बैंक कार्ड पर 20% छूट, और इंटरवल कॉम्बो ₹249 में।",
      gu: "મંગળવારે ₹99માં ક્લાસિક સીટ, બુધવારે રિક્લાઇનર પર એક સાથે એક, સ્ટુડન્ટ અને સિનિયર પ્રાઇસ, નર્મદા બેંક કાર્ડ પર 20% છૂટ, અને ઇન્ટરવલ કૉમ્બો ₹249માં.",
    },
  },
];
