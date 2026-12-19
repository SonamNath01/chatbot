export type CannedReplies = Record<"en" | "hi" | "gu", { label: string; text: string }[]>;

/** Starting set. Admins edit them on /admin/canned; `{name}` becomes the agent's name. */
export const DEFAULT_CANNED: CannedReplies = {
  en: [
    {
      label: "Hello",
      text: "Hi, this is {name} from the Max Cinema box office. I'm reading your chat now.",
    },
    { label: "One moment", text: "Give me one minute while I check that for you." },
    {
      label: "Refund sent",
      text: "Done. Your refund is on its way and should reach your account in 5–7 working days.",
    },
    {
      label: "Seats held",
      text: "I've held those seats for you. Pay from the link in this chat within 7 minutes to keep them.",
    },
    {
      label: "Call you",
      text: "It'll be quicker on a call. Can I ring you on this number in the next few minutes?",
    },
    {
      label: "Back to Maxi",
      text: "I'll hand you back to Maxi now. Ask for me again any time.",
    },
  ],
  hi: [
    { label: "नमस्ते", text: "नमस्ते, मैं मैक्स सिनेमा बॉक्स ऑफ़िस से {name} बोल रही हूँ। आपकी बात पढ़ रही हूँ।" },
    { label: "एक मिनट", text: "बस एक मिनट, मैं आपके लिए चेक कर रही हूँ।" },
    { label: "रिफंड", text: "हो गया। आपका रिफंड भेज दिया है, 5–7 कामकाजी दिनों में खाते में आ जाएगा।" },
    { label: "सीटें होल्ड", text: "आपकी सीटें होल्ड कर दी हैं। 7 मिनट के अंदर इसी चैट के लिंक से पेमेंट कर दीजिए।" },
    { label: "कॉल", text: "फ़ोन पर जल्दी हो जाएगा। क्या मैं अगले कुछ मिनटों में इसी नंबर पर कॉल करूँ?" },
    {
      label: "मैक्सी",
      text: "अब मैं आपको मैक्सी के पास वापस भेज रही हूँ। ज़रूरत हो तो फिर बुलाइए।",
    },
  ],
  gu: [
    { label: "નમસ્તે", text: "નમસ્તે, હું મેક્સ સિનેમા બોક્સ ઑફિસથી {name} બોલું છું. તમારી વાત વાંચી રહી છું." },
    { label: "એક મિનિટ", text: "બસ એક મિનિટ, હું તમારા માટે ચેક કરું છું." },
    { label: "રિફંડ", text: "થઈ ગયું. તમારું રિફંડ મોકલી દીધું છે, 5–7 કામકાજના દિવસમાં ખાતામાં આવી જશે." },
    { label: "સીટ હોલ્ડ", text: "તમારી સીટ હોલ્ડ કરી દીધી છે. 7 મિનિટમાં આ જ ચેટની લિંકથી પેમેન્ટ કરી દો." },
    { label: "કૉલ", text: "ફોન પર ઝડપથી પતી જશે. શું હું થોડી મિનિટમાં આ જ નંબર પર કૉલ કરું?" },
    {
      label: "મેક્સી",
      text: "હવે હું તમને મેક્સી પાસે પાછા મોકલું છું. જરૂર પડે તો ફરી બોલાવજો.",
    },
  ],
};
