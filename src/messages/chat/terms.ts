/** Film genres and offer types for chat cards in Hindi and Gujarati; other languages show the English data. */
export const CARD_TERMS: Record<
  string,
  { genres: Record<string, string>; offerKinds: Record<string, string> }
> = {
  hi: {
    genres: {
      Fantasy: "फ़ैंटेसी",
      "Science Fiction": "साइंस फ़िक्शन",
      History: "इतिहास",
      Drama: "ड्रामा",
      Family: "पारिवारिक",
      Romance: "रोमांस",
      Comedy: "कॉमेडी",
      Thriller: "थ्रिलर",
      Mystery: "रहस्य",
      Action: "एक्शन",
      Musical: "म्यूज़िकल",
      Animation: "एनिमेशन",
      Adventure: "रोमांच",
      Horror: "हॉरर",
      Crime: "क्राइम",
      Classic: "क्लासिक",
      "Sci-Fi": "साइ-फ़ाइ",
      "Live event": "लाइव इवेंट",
    },
    offerKinds: {
      bank: "बैंक ऑफ़र",
      weekday: "हफ़्ते के दिनों की डील",
      student: "छात्र और वरिष्ठ",
      senior: "छात्र और वरिष्ठ",
      combo: "कॉम्बो",
      promo: "पहली बुकिंग",
    },
  },
  gu: {
    genres: {
      Fantasy: "ફૅન્ટસી",
      "Science Fiction": "સાયન્સ ફિક્શન",
      History: "ઇતિહાસ",
      Drama: "ડ્રામા",
      Family: "પારિવારિક",
      Romance: "રોમાન્સ",
      Comedy: "કૉમેડી",
      Thriller: "થ્રિલર",
      Mystery: "રહસ્ય",
      Action: "ઍક્શન",
      Musical: "મ્યુઝિકલ",
      Animation: "ઍનિમેશન",
      Adventure: "સાહસ",
      Horror: "હૉરર",
      Crime: "ક્રાઇમ",
      Classic: "ક્લાસિક",
      "Sci-Fi": "સાય-ફાય",
      "Live event": "લાઇવ ઇવેન્ટ",
    },
    offerKinds: {
      bank: "બેંક ઑફર",
      weekday: "અઠવાડિયાના દિવસની ડીલ",
      student: "વિદ્યાર્થી અને વડીલ",
      senior: "વિદ્યાર્થી અને વડીલ",
      combo: "કૉમ્બો",
      promo: "પહેલી બુકિંગ",
    },
  },
};

const FILM_TERMS = {
  en: {
    seat: {
      classic: "Classic",
      prime: "Prime",
      recliner: "Recliner",
      companion: "Companion",
      wheelchair: "Wheelchair",
    },
    cast: "With {names}",
    releases: "In cinemas from {date}",
    trailer: "Watch the trailer",
    perSeat: "Ticket prices per seat",
  },
  hi: {
    seat: {
      classic: "क्लासिक",
      prime: "प्राइम",
      recliner: "रिक्लाइनर",
      companion: "साथी सीट",
      wheelchair: "व्हीलचेयर",
    },
    cast: "कलाकार: {names}",
    releases: "{date} से सिनेमाघरों में",
    trailer: "ट्रेलर देखें",
    perSeat: "हर सीट के टिकट के दाम",
  },
  gu: {
    seat: {
      classic: "ક્લાસિક",
      prime: "પ્રાઇમ",
      recliner: "રિક્લાઇનર",
      companion: "સાથી સીટ",
      wheelchair: "વ્હીલચેર",
    },
    cast: "કલાકારો: {names}",
    releases: "{date}થી સિનેમાઘરોમાં",
    trailer: "ટ્રેલર જુઓ",
    perSeat: "દરેક સીટના ટિકિટના ભાવ",
  },
};
export const filmTerms = (locale: string) =>
  FILM_TERMS[locale as keyof typeof FILM_TERMS] ?? FILM_TERMS.en;
