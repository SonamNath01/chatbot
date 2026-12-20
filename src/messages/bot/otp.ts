import type { ChatLang } from "@/lib/i18n/languages";

const en = {
  needMobile:
    "To pay, I need your mobile number. I'll send a 6-digit code on WhatsApp to check it's yours.",
  sent: "I've sent a 6-digit code on WhatsApp to {phone}. Type it here to continue to payment.",
  devCode: "Test code (development only): {code}",
  wrong: "That code didn't match. Check WhatsApp and try again.",
  expired: "That code has expired. Tap Resend code for a new one.",
  tooMany: "Too many codes for this number. Wait a few minutes, then try again.",
  unavailable: "I can't send a code right now. Please try again in a minute.",
  verified: "Number verified.",
  resend: "Resend code",
  change: "Change number",
};
export type OtpMessages = typeof en;

const hi: OtpMessages = {
  needMobile: "पेमेंट के लिए आपका मोबाइल नंबर चाहिए। जाँच के लिए मैं WhatsApp पर 6 अंकों का कोड भेजूँगा।",
  sent: "मैंने {phone} पर WhatsApp पर 6 अंकों का कोड भेजा है। पेमेंट पर आगे बढ़ने के लिए उसे यहाँ लिखिए।",
  devCode: "टेस्ट कोड (सिर्फ़ डेवलपमेंट): {code}",
  wrong: "कोड मेल नहीं खाया। WhatsApp देखकर फिर से कोशिश कीजिए।",
  expired: "कोड की समय-सीमा खत्म हो गई। नया कोड पाने के लिए 'कोड फिर भेजें' दबाइए।",
  tooMany: "इस नंबर पर बहुत सारे कोड भेजे जा चुके हैं। कुछ मिनट रुककर फिर कोशिश कीजिए।",
  unavailable: "अभी कोड नहीं भेज पा रहा। एक मिनट बाद फिर कोशिश कीजिए।",
  verified: "नंबर की पुष्टि हो गई।",
  resend: "कोड फिर भेजें",
  change: "नंबर बदलें",
};

const gu: OtpMessages = {
  needMobile: "પેમેન્ટ માટે તમારો મોબાઇલ નંબર જોઈએ. ખાતરી માટે હું WhatsApp પર 6 અંકનો કોડ મોકલીશ.",
  sent: "મેં {phone} પર WhatsApp પર 6 અંકનો કોડ મોકલ્યો છે. પેમેન્ટ માટે આગળ વધવા તે અહીં લખો.",
  devCode: "ટેસ્ટ કોડ (ફક્ત ડેવલપમેન્ટ): {code}",
  wrong: "કોડ મેળ ખાતો નથી. WhatsApp જોઈને ફરી પ્રયત્ન કરો.",
  expired: "કોડની મુદત પૂરી થઈ ગઈ. નવો કોડ મેળવવા 'કોડ ફરી મોકલો' દબાવો.",
  tooMany: "આ નંબર પર ઘણા કોડ મોકલાઈ ગયા છે. થોડી મિનિટ રાહ જોઈને ફરી પ્રયત્ન કરો.",
  unavailable: "અત્યારે કોડ મોકલી શકાતો નથી. એક મિનિટ પછી ફરી પ્રયત્ન કરો.",
  verified: "નંબરની ખાતરી થઈ ગઈ.",
  resend: "કોડ ફરી મોકલો",
  change: "નંબર બદલો",
};

const hinglish: OtpMessages = {
  needMobile:
    "Payment ke liye aapka mobile number chahiye. Check karne ke liye main WhatsApp pe 6-digit code bhejunga.",
  sent: "Maine {phone} pe WhatsApp par 6-digit code bheja hai. Payment ke liye use yahan type kijiye.",
  devCode: "Test code (sirf development): {code}",
  wrong: "Code match nahi hua. WhatsApp check karke phir try kijiye.",
  expired: "Code expire ho gaya. Naya code ke liye Resend code dabaiye.",
  tooMany: "Is number pe bahut saare code ja chuke hain. Kuch minute ruk kar phir try kijiye.",
  unavailable: "Abhi code nahi bhej pa raha. Ek minute baad phir try kijiye.",
  verified: "Number verify ho gaya.",
  resend: "Code phir bhejo",
  change: "Number badlo",
};

const gujlish: OtpMessages = {
  needMobile:
    "Payment mate tamaro mobile number joie. Check karva hu WhatsApp par 6-digit code moklish.",
  sent: "Me {phone} par WhatsApp par 6-digit code moklyo che. Payment mate aagal vadhva ene ahiya type karo.",
  devCode: "Test code (fakt development): {code}",
  wrong: "Code match nathi thato. WhatsApp joine fari try karo.",
  expired: "Code expire thai gayo. Navo code mate Resend code dabavo.",
  tooMany: "Aa number par ghana code mokli didha che. Thodi minute rahi ne fari try karo.",
  unavailable: "Atyare code moklai shakto nathi. Ek minute pachhi fari try karo.",
  verified: "Number verify thai gayo.",
  resend: "Code fari moklo",
  change: "Number badlo",
};

const ALL: Partial<Record<ChatLang, OtpMessages>> = { en, hi, gu, hinglish, gujlish };

/** Mobile check strings. Languages without their own copy yet fall back to English. */
export const otpMessages = (l: ChatLang) => ALL[l] ?? en;
