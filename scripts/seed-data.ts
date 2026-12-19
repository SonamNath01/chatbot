import type { FilmFormat, FilmPalette, LayoutSpec, OfferBenefit, OfferEligibility, SeatCategory } from "./seed-types";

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
    name: "Interval Sindhu Bhavan",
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
    name: "Interval Vesu",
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
    name: "Interval Alkapuri",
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
    name: "Interval Race Course",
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

export interface FilmSeed {
  slug: string;
  title: string;
  titleLocal: { hi?: string; gu?: string; ta?: string };
  aliases: string[];
  tagline: string;
  synopsis: L;
  genres: string[];
  originalLanguage: string;
  languages: { language: string; dubbed?: boolean; subtitles?: string }[];
  formats: FilmFormat[];
  runtimeMin: number;
  certificate: "U" | "UA7+" | "UA13+" | "UA16+" | "A";
  status: "now_showing" | "coming_soon";
  releaseOffsetDays: number;
  isReRelease?: boolean;
  cast: { name: string; role: string }[];
  crew: { name: string; job: string }[];
  palette: FilmPalette;
  rating?: number;
  /** Popularity weight for scheduling and bookings. */
  weight: number;
  trailerUrl?: string;
}

export const FILMS: FilmSeed[] = [
  {
    slug: "kesudo",
    title: "Kesudo",
    titleLocal: { gu: "કેસૂડો", hi: "केसूडो" },
    aliases: ["kesudo", "kesuda", "kesudu", "palash"],
    tagline: "Every spring, the same tree. Never the same family.",
    synopsis: {
      en: "Three generations of a Bhavnagar family gather under one flowering tree for a wedding nobody wants to talk about. Over five days of Holi, old letters surface, a recipe goes missing and a grandmother quietly rewrites the guest list.",
      hi: "भावनगर का एक परिवार, तीन पीढ़ियाँ और एक फूलों से लदा पेड़। होली के पाँच दिनों में पुरानी चिट्ठियाँ निकलती हैं, एक रेसिपी गुम हो जाती है और दादी चुपचाप मेहमानों की लिस्ट बदल देती हैं।",
      gu: "ભાવનગરનો એક પરિવાર, ત્રણ પેઢી અને ફૂલોથી લચી પડેલું એક ઝાડ. હોળીના પાંચ દિવસમાં જૂના કાગળો નીકળે છે, એક રેસીપી ગુમ થાય છે અને બા ચૂપચાપ મહેમાનોની યાદી બદલી નાખે છે.",
    },
    genres: ["Drama", "Family"],
    originalLanguage: "Gujarati",
    languages: [{ language: "Gujarati", subtitles: "English" }],
    formats: ["2d", "laser"],
    runtimeMin: 128,
    certificate: "U",
    status: "now_showing",
    releaseOffsetDays: -12,
    cast: [
      { name: "Hetal Vaishnav", role: "Savita Ba" },
      { name: "Kunal Trivedi", role: "Parth" },
      { name: "Anushka Pandya", role: "Mira" },
      { name: "Bhavesh Raval", role: "Natubhai" },
    ],
    crew: [
      { name: "Riddhi Mehta", job: "Director" },
      { name: "Aalap Joshi", job: "Music" },
      { name: "Sagar Chhaya", job: "Cinematography" },
    ],
    palette: { ground: "#E2572B", ink: "#1C1410", accent: "#F4D9A8", motif: "circle" },
    rating: 86,
    weight: 1.1,
  },
  {
    slug: "pyaar-ka-interval",
    title: "Pyaar Ka Interval",
    titleLocal: { hi: "प्यार का इंटरवल", gu: "પ્યાર કા ઇન્ટરવલ" },
    aliases: ["pyar ka interval", "pyaar ka intermission", "pki"],
    tagline: "They met at the samosa counter. The second half is complicated.",
    synopsis: {
      en: "A projectionist in Lucknow and a food critic from Mumbai keep running into each other during the interval of the same old film, every Sunday. A romantic comedy about the half of the story that happens outside the hall.",
      hi: "लखनऊ का एक प्रोजेक्शनिस्ट और मुंबई की एक फ़ूड क्रिटिक हर रविवार एक ही पुरानी फ़िल्म के इंटरवल में टकराते हैं। कहानी का वो हिस्सा जो हॉल के बाहर होता है।",
      gu: "લખનઉનો એક પ્રોજેક્શનિસ્ટ અને મુંબઈની એક ફૂડ ક્રિટિક દર રવિવારે એક જ જૂની ફિલ્મના ઇન્ટરવલમાં ભટકાય છે. વાર્તાનો એ ભાગ જે હોલની બહાર થાય છે.",
    },
    genres: ["Romance", "Comedy"],
    originalLanguage: "Hindi",
    languages: [{ language: "Hindi", subtitles: "English" }],
    formats: ["2d", "laser"],
    runtimeMin: 141,
    certificate: "UA7+",
    status: "now_showing",
    releaseOffsetDays: -5,
    cast: [
      { name: "Arjun Malhotra", role: "Ishaan" },
      { name: "Tara Siddiqui", role: "Zoya" },
      { name: "Manoj Pahwa Dixit", role: "Mishra ji" },
      { name: "Neha Bakshi", role: "Pinky" },
    ],
    crew: [
      { name: "Kabir Rastogi", job: "Director" },
      { name: "Sneha Iyer", job: "Writer" },
      { name: "Raghav & Naina", job: "Music" },
    ],
    palette: { ground: "#F3E6D4", ink: "#C8231B", accent: "#1C1A17", motif: "window" },
    rating: 82,
    weight: 1.6,
  },
  {
    slug: "the-salt-line",
    title: "The Salt Line",
    titleLocal: { hi: "द सॉल्ट लाइन", gu: "ધ સૉલ્ટ લાઇન" },
    aliases: ["salt line", "saltline"],
    tagline: "Nothing grows here. Something is buried.",
    synopsis: {
      en: "When a surveyor vanishes on the white desert of Kutch, a disgraced forensic geologist is the only one who can read what the salt remembers. A slow-burn thriller shot on location across one full season.",
      hi: "कच्छ के सफ़ेद रेगिस्तान में एक सर्वेयर गायब हो जाता है। सिर्फ़ एक बदनाम फ़ॉरेंसिक जियोलॉजिस्ट ही पढ़ सकती है कि नमक क्या याद रखता है।",
      gu: "કચ્છના સફેદ રણમાં એક સર્વેયર ગુમ થાય છે. ફક્ત એક બદનામ ફોરેન્સિક જિયોલોજિસ્ટ જ વાંચી શકે છે કે મીઠું શું યાદ રાખે છે.",
    },
    genres: ["Thriller", "Mystery"],
    originalLanguage: "English",
    languages: [{ language: "English" }, { language: "Hindi", dubbed: true }],
    formats: ["2d", "vistara", "laser"],
    runtimeMin: 132,
    certificate: "UA16+",
    status: "now_showing",
    releaseOffsetDays: -19,
    cast: [
      { name: "Meera Kaul", role: "Dr. Anahita Rao" },
      { name: "Daniel Okafor", role: "Agent Brooks" },
      { name: "Vikram Sodha", role: "Jadeja" },
    ],
    crew: [
      { name: "Leah Castellan", job: "Director" },
      { name: "Imran Qureshi", job: "Cinematography" },
      { name: "Odile Varga", job: "Score" },
    ],
    palette: { ground: "#EDEDE8", ink: "#141414", accent: "#8E9AA0", motif: "horizon" },
    rating: 88,
    weight: 1.2,
  },
  {
    slug: "lohe-ka-shehar",
    title: "Lohe Ka Shehar",
    titleLocal: { hi: "लोहे का शहर", gu: "લોહે કા શહેર" },
    aliases: ["lohe ka sheher", "loha", "iron city", "lohe ka shahar"],
    tagline: "One night. One shipyard. No way out.",
    synopsis: {
      en: "An ex-crane operator has one night to get her brother out of the Alang shipbreaking yard before a syndicate cuts the power for good. Practical stunts, real steel, very little sleep.",
      hi: "एक पूर्व क्रेन ऑपरेटर के पास सिर्फ़ एक रात है, अपने भाई को अलंग के शिपब्रेकिंग यार्ड से निकालने के लिए, इससे पहले कि गिरोह बिजली हमेशा के लिए काट दे।",
      gu: "એક જૂની ક્રેન ઑપરેટર પાસે ફક્ત એક રાત છે, પોતાના ભાઈને અલંગના શિપબ્રેકિંગ યાર્ડમાંથી બહાર કાઢવા માટે, ગેંગ લાઇટ હંમેશ માટે કાપે એ પહેલાં.",
    },
    genres: ["Action", "Thriller"],
    originalLanguage: "Hindi",
    languages: [{ language: "Hindi" }, { language: "Gujarati", dubbed: true }],
    formats: ["2d", "vistara", "rumble", "laser"],
    runtimeMin: 152,
    certificate: "UA16+",
    status: "now_showing",
    releaseOffsetDays: -2,
    cast: [
      { name: "Radhika Rathore", role: "Sangeeta" },
      { name: "Farhan Lakdawala", role: "Imtiaz" },
      { name: "Sudhir Chauhan", role: "Bhatti" },
    ],
    crew: [
      { name: "Vivek Anand Rao", job: "Director" },
      { name: "Kiran Sawant", job: "Action" },
      { name: "Tushar Lall", job: "Score" },
    ],
    palette: { ground: "#1E1D1B", ink: "#E8E2D6", accent: "#C8231B", motif: "stripes" },
    rating: 79,
    weight: 1.8,
  },
  {
    slug: "chhat-pe-chaand",
    title: "Chhat Pe Chaand",
    titleLocal: { hi: "छत पे चाँद", gu: "છત પે ચાંદ" },
    aliases: ["chhat pe chand", "chat pe chaand", "moon on the terrace"],
    tagline: "The whole colony is invited. The terrace is not big enough.",
    synopsis: {
      en: "A retired music teacher in Indore decides to host one last terrace concert for Sharad Purnima, and every neighbour, ex-student and long-lost cousin has an opinion. A warm ensemble comedy.",
      hi: "इंदौर के एक रिटायर्ड संगीत मास्टर शरद पूर्णिमा पर आख़िरी बार छत पर महफ़िल सजाना चाहते हैं, और हर पड़ोसी, पुराने शागिर्द और बिछड़े रिश्तेदार की अपनी राय है।",
      gu: "ઇંદોરના એક નિવૃત્ત સંગીત શિક્ષક શરદ પૂનમે છેલ્લી વાર છત પર મહેફિલ રાખવા માંગે છે, અને દરેક પાડોશી, જૂના વિદ્યાર્થી અને ભૂલાયેલા સગાનો પોતાનો મત છે.",
    },
    genres: ["Comedy", "Family", "Musical"],
    originalLanguage: "Hindi",
    languages: [{ language: "Hindi", subtitles: "English" }],
    formats: ["2d"],
    runtimeMin: 124,
    certificate: "U",
    status: "now_showing",
    releaseOffsetDays: -26,
    cast: [
      { name: "Anupam Saxena", role: "Masterji" },
      { name: "Ritu Bhagat", role: "Kanta" },
      { name: "Siddharth Jaiswal", role: "Bunty" },
    ],
    crew: [
      { name: "Pallavi Dubey", job: "Director" },
      { name: "Ustad Rehan Ali", job: "Music" },
    ],
    palette: { ground: "#1F2A44", ink: "#F6EBD0", accent: "#F2C14E", motif: "orbit" },
    rating: 84,
    weight: 0.9,
  },
  {
    slug: "kadal-kaatru",
    title: "Kadal Kaatru",
    titleLocal: { ta: "கடல் காற்று", hi: "कडल कात्रु", gu: "કડલ કાત્રુ" },
    aliases: ["kadal katru", "sea breeze", "kadal kaatru hindi"],
    tagline: "The sea took the boat. It did not take the family.",
    synopsis: {
      en: "In a fishing village near Rameswaram, four brothers go up against a trawler cartel after a cyclone wipes out their father's boat. A full-throttle Tamil action drama, playing in Tamil and a Hindi dub.",
      hi: "रामेश्वरम के पास एक मछुआरों के गाँव में, एक तूफ़ान पिता की नाव छीन लेता है, और चार भाई ट्रॉलर माफ़िया से भिड़ जाते हैं। तमिल एक्शन ड्रामा, तमिल और हिंदी डब में।",
      gu: "રામેશ્વરમ પાસેના માછીમારોના ગામમાં, વાવાઝોડું પિતાની હોડી છીનવી લે છે, અને ચાર ભાઈ ટ્રોલર માફિયા સામે ઊભા થાય છે. તમિલ એક્શન ડ્રામા, તમિલ અને હિન્દી ડબમાં.",
    },
    genres: ["Action", "Drama"],
    originalLanguage: "Tamil",
    languages: [{ language: "Tamil", subtitles: "English" }, { language: "Hindi", dubbed: true }],
    formats: ["2d", "rumble", "laser"],
    runtimeMin: 158,
    certificate: "UA13+",
    status: "now_showing",
    releaseOffsetDays: -9,
    cast: [
      { name: "Karthik Selvan", role: "Muthu" },
      { name: "Divya Raghunathan", role: "Selvi" },
      { name: "Prakash Anbu", role: "Rajan" },
    ],
    crew: [
      { name: "S. Arumugam", job: "Director" },
      { name: "Hari Venkat", job: "Music" },
    ],
    palette: { ground: "#0F4C5C", ink: "#F3F0E7", accent: "#E36414", motif: "figure" },
    rating: 81,
    weight: 1.2,
  },
  {
    slug: "moti-and-the-moon-kite",
    title: "Moti and the Moon Kite",
    titleLocal: { hi: "मोती और चाँद की पतंग", gu: "મોતી અને ચાંદનો પતંગ" },
    aliases: ["moti", "moon kite", "moti aur chaand ki patang", "moti ane chand no patang"],
    tagline: "Hold the string. Don't let go.",
    synopsis: {
      en: "On the night before Uttarayan, a small girl from the pols of old Ahmedabad finds a kite that can fly to the moon, and has until sunrise to bring it home. Hand-drawn animation, in English, Hindi and Gujarati.",
      hi: "उत्तरायण से एक रात पहले, पुराने अहमदाबाद की पोल में रहने वाली एक छोटी लड़की को चाँद तक उड़ने वाली पतंग मिलती है, और सुबह से पहले उसे घर लाना है।",
      gu: "ઉત્તરાયણની આગલી રાતે, જૂના અમદાવાદની પોળમાં રહેતી એક નાની છોકરીને ચાંદ સુધી ઊડતો પતંગ મળે છે, અને સવાર પહેલાં એને ઘરે પાછો લાવવાનો છે.",
    },
    genres: ["Animation", "Family", "Adventure"],
    originalLanguage: "English",
    languages: [{ language: "English" }, { language: "Hindi", dubbed: true }, { language: "Gujarati", dubbed: true }],
    formats: ["2d", "3d"],
    runtimeMin: 96,
    certificate: "U",
    status: "now_showing",
    releaseOffsetDays: -15,
    cast: [
      { name: "Aarohi Shah", role: "Moti (voice)" },
      { name: "Naseer Kapadia", role: "Dada (voice)" },
      { name: "Ira Desai", role: "The Moon (voice)" },
    ],
    crew: [
      { name: "Jaanvi Parekh", job: "Director" },
      { name: "Studio Pol", job: "Animation" },
    ],
    palette: { ground: "#F7C548", ink: "#1D3557", accent: "#E63946", motif: "circle" },
    rating: 91,
    weight: 1.0,
  },
  {
    slug: "haveli-no-9",
    title: "Haveli No. 9",
    titleLocal: { hi: "हवेली नंबर 9", gu: "હવેલી નંબર 9" },
    aliases: ["haveli 9", "haveli number 9", "haveli nine"],
    tagline: "The ghost is real. The property dispute is worse.",
    synopsis: {
      en: "Two estranged cousins inherit a crumbling Jodhpur haveli, and its resident ghost has strong views about who should get the terrace. Horror comedy with more laughs than screams.",
      hi: "दो रूठे हुए कज़िन्स को जोधपुर की एक जर्जर हवेली विरासत में मिलती है, और वहाँ रहने वाले भूत की अपनी राय है कि छत किसे मिलेगी।",
      gu: "બે રિસાયેલા કઝિનને જોધપુરની એક જર્જરિત હવેલી વારસામાં મળે છે, અને ત્યાં રહેતા ભૂતનો પોતાનો મત છે કે છત કોને મળશે.",
    },
    genres: ["Horror", "Comedy"],
    originalLanguage: "Hindi",
    languages: [{ language: "Hindi" }],
    formats: ["2d", "rumble"],
    runtimeMin: 118,
    certificate: "UA13+",
    status: "now_showing",
    releaseOffsetDays: -33,
    cast: [
      { name: "Rohit Chawla", role: "Montu" },
      { name: "Sana Merchant", role: "Dolly" },
      { name: "Gajraj Bhati", role: "Thakur Saheb (the ghost)" },
    ],
    crew: [{ name: "Amit Purohit", job: "Director" }],
    palette: { ground: "#2D1E2F", ink: "#EDE3D1", accent: "#9BC53D", motif: "window" },
    rating: 74,
    weight: 0.8,
  },
  {
    slug: "chhello-station",
    title: "Chhello Station",
    titleLocal: { gu: "છેલ્લો સ્ટેશન", hi: "छेल्लो स्टेशन" },
    aliases: ["chello station", "chhelo station", "last station"],
    tagline: "The last local out of Rajkot. Seven passengers. One of them is lying.",
    synopsis: {
      en: "A night train from Rajkot to Okha, a missing suitcase full of cash and a railway constable on his final shift. A tight Gujarati thriller set almost entirely inside one coach.",
      hi: "राजकोट से ओखा की रात की ट्रेन, नकदी से भरा एक गुम सूटकेस, और अपनी आख़िरी ड्यूटी पर एक रेलवे कॉन्स्टेबल।",
      gu: "રાજકોટથી ઓખાની રાતની ટ્રેન, રોકડથી ભરેલી એક ગુમ સૂટકેસ, અને પોતાની છેલ્લી ડ્યુટી પર એક રેલવે કોન્સ્ટેબલ.",
    },
    genres: ["Thriller", "Crime"],
    originalLanguage: "Gujarati",
    languages: [{ language: "Gujarati", subtitles: "English" }],
    formats: ["2d", "laser"],
    runtimeMin: 116,
    certificate: "UA13+",
    status: "now_showing",
    releaseOffsetDays: -6,
    cast: [
      { name: "Jayesh Bhatt", role: "Constable Vaghela" },
      { name: "Komal Thakkar", role: "Nisha" },
      { name: "Darshan Gadhvi", role: "The man in seat 41" },
    ],
    crew: [
      { name: "Nirav Barot", job: "Director" },
      { name: "Kedar Upadhyay", job: "Music" },
    ],
    palette: { ground: "#0B0B0B", ink: "#F2EFE9", accent: "#F2A541", motif: "grid" },
    rating: 87,
    weight: 1.0,
  },
  {
    slug: "sitaron-ki-basti",
    title: "Sitaron Ki Basti",
    titleLocal: { hi: "सितारों की बस्ती", gu: "સિતારોં કી બસ્તી" },
    aliases: ["sitaro ki basti", "sitaron ki basti 1981", "town of stars"],
    tagline: "Restored in 4K. The songs never left.",
    synopsis: {
      en: "The 1981 musical about a touring theatre troupe stranded in a hill town for one monsoon, restored from the original negative with a remastered soundtrack. A re-release, for one month only.",
      hi: "1981 की म्यूज़िकल फ़िल्म, एक घूमती नाटक-मंडली जो एक बरसात भर पहाड़ी कस्बे में फँस जाती है। मूल नेगेटिव से 4K में रिस्टोर, एक महीने के लिए दोबारा रिलीज़।",
      gu: "1981ની મ્યુઝિકલ ફિલ્મ, એક ફરતી નાટક મંડળી જે એક ચોમાસું પહાડી ગામમાં ફસાઈ જાય છે. મૂળ નેગેટિવમાંથી 4Kમાં રિસ્ટોર, એક મહિના માટે ફરી રિલીઝ.",
    },
    genres: ["Musical", "Classic", "Drama"],
    originalLanguage: "Hindi",
    languages: [{ language: "Hindi", subtitles: "English" }],
    formats: ["2d", "laser"],
    runtimeMin: 165,
    certificate: "U",
    status: "now_showing",
    releaseOffsetDays: -3,
    isReRelease: true,
    cast: [
      { name: "Shashi Varma", role: "Raja Babu" },
      { name: "Kamini Devi", role: "Chandni" },
      { name: "Om Prakash Sood", role: "Manager Lal" },
    ],
    crew: [
      { name: "B. K. Anand", job: "Director" },
      { name: "Laxmi–Kishore", job: "Music" },
    ],
    palette: { ground: "#7A1F2B", ink: "#F6E7C1", accent: "#D4A373", motif: "stack" },
    rating: 93,
    weight: 0.7,
  },
  {
    slug: "orbit-of-small-things",
    title: "Orbit of Small Things",
    titleLocal: { hi: "ऑर्बिट ऑफ़ स्मॉल थिंग्स", gu: "ઑર્બિટ ઑફ સ્મૉલ થિંગ્સ" },
    aliases: ["orbit", "small things"],
    tagline: "The station is falling. Slowly. Beautifully.",
    synopsis: {
      en: "The last two crew members aboard a decommissioned research station have 19 days of oxygen and one shared memory they disagree about. Intimate science fiction made for the biggest screen.",
      hi: "एक बंद पड़े रिसर्च स्टेशन पर आख़िरी दो लोग, 19 दिन की ऑक्सीजन और एक साझा याद जिस पर दोनों सहमत नहीं।",
      gu: "બંધ પડેલા રિસર્ચ સ્ટેશન પર છેલ્લા બે લોકો, 19 દિવસનો ઑક્સિજન અને એક વહેંચાયેલી યાદ જેના પર બંને સહમત નથી.",
    },
    genres: ["Sci-Fi", "Drama"],
    originalLanguage: "English",
    languages: [{ language: "English" }, { language: "Hindi", dubbed: true }],
    formats: ["2d", "vistara", "3d", "laser"],
    runtimeMin: 139,
    certificate: "UA13+",
    status: "coming_soon",
    releaseOffsetDays: 9,
    cast: [
      { name: "Nadia Ferreira", role: "Commander Hale" },
      { name: "Rahul Bose Iyer", role: "Dr. Vikram Nair" },
    ],
    crew: [{ name: "Tomasz Weller", job: "Director" }],
    palette: { ground: "#0A1128", ink: "#FEFCFB", accent: "#1282A2", motif: "orbit" },
    weight: 1.4,
  },
  {
    slug: "garbo-raat",
    title: "Garbo Raat",
    titleLocal: { gu: "ગરબો રાત", hi: "गरबो रात" },
    aliases: ["garba raat", "garbo", "garba night"],
    tagline: "Nine nights. One circle. Everybody dances.",
    synopsis: {
      en: "A Vadodara dance troupe that hasn't won in twelve years recruits a Bengaluru software engineer who has never played garba. A Gujarati musical about rhythm, rivalry and the ninth night.",
      hi: "बारह साल से न जीती वडोदरा की एक गरबा मंडली, बेंगलुरु के एक सॉफ़्टवेयर इंजीनियर को शामिल करती है, जिसने कभी गरबा नहीं खेला।",
      gu: "બાર વર્ષથી ન જીતેલી વડોદરાની એક ગરબા મંડળી, બેંગલુરુના એક સૉફ્ટવેર એન્જિનિયરને સામેલ કરે છે, જેણે ક્યારેય ગરબા નથી રમ્યા.",
    },
    genres: ["Musical", "Comedy", "Drama"],
    originalLanguage: "Gujarati",
    languages: [{ language: "Gujarati", subtitles: "English" }, { language: "Hindi", dubbed: true }],
    formats: ["2d", "laser"],
    runtimeMin: 134,
    certificate: "U",
    status: "coming_soon",
    releaseOffsetDays: 16,
    cast: [
      { name: "Pooja Jhaveri", role: "Riya" },
      { name: "Aditya Rao", role: "Karthik" },
      { name: "Manisha Patel", role: "Coach Jassi" },
    ],
    crew: [
      { name: "Ketan Shah", job: "Director" },
      { name: "Aalap Joshi", job: "Music" },
    ],
    palette: { ground: "#D7263D", ink: "#FBF5EF", accent: "#1B998B", motif: "circle" },
    weight: 1.2,
  },
];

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
    description: { en: "New to Interval? Take ₹150 off when you book 2 or more tickets.", hi: "Interval पर नए हैं? 2 या ज़्यादा टिकट पर ₹150 की छूट।", gu: "Interval પર નવા છો? 2 કે વધુ ટિકિટ પર ₹150ની છૂટ." },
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
