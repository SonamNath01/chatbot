import type { Locale } from "@/lib/types";

const en = {
  confirmSms: "Max Cinema: {film}, {when}, {cinema}. Seats {seats}. Booking {code}. Ticket: {url}",
  confirmPdf: "Your ticket as a PDF, in case you'd like to print it.",
  confirmPush: "{film} · {when} · seats {seats}",
  confirmTitle: "You're booked",
  reminderTitle: "{film} starts at {time}",
  reminder:
    "{film} starts at {time} today at {cinema}. Seats {seats}, booking {code}. Doors open 20 minutes before. See you inside.",
  viewTicket: "View ticket",
  directions: "Directions",
  cancelledTitle: "Booking cancelled",
  cancelled:
    "Booking {code} for {film} is cancelled. {amount} is on its way back to your original payment method, usually within 5–7 working days. Reference: {ref}.",
  cancelledNoRefund:
    "Booking {code} for {film} is cancelled. This one had no refund under the policy.",
  refundedTitle: "Refund credited",
  refunded: "Your refund of {amount} for booking {code} is done. Reference: {ref}.",
  walletRefund:
    "{amount} from booking {code} is in your Max Cinema wallet now. It's yours to spend on any booking.",
  changedTitle: "Your show has changed",
  changed:
    "A change to your booking {code}: {film} now starts at {when} in {screen}, {cinema}. Your seats {seats} are kept. Can't make it any more? Cancel for a full refund.",
  showCancelled:
    "Sorry, {film} on {when} at {cinema} has been cancelled by the cinema. You'll get a full refund, fees included. Reference: booking {code}.",
  myBooking: "My booking",
  recoveryTitle: "Your seats are still free",
  recovery: "Your seats for {film} at {time}, {cinema} are still free. Pick up where you left off?",
  finishBooking: "Finish booking",
  waitlistTitle: "Seats just opened up",
  waitlist:
    "Good news: {n} seats just opened up for {film} at {time}, {cinema}. They go quickly, so book now if you still want them.",
  bookNow: "Book now",
  ratingAsk: "How was {film}? Tap one, it takes a second.",
  ratingGood: "Loved it",
  ratingOkay: "It was okay",
  ratingBad: "Not great",
  ratingThanksGood:
    "Thank you! If you have a minute, a Google review helps other film fans find us: {url}",
  ratingThanksBad:
    "Sorry it wasn't a great night. Reply here with what went wrong and someone from the cinema will get back to you.",
  starTitle: "{star} has a new film",
  bookingsOpen: "Bookings are open for {film} at Max Cinema. Pick your seats before they go.",
  reRelease: "{film} is back on the big screen at Max Cinema. Bookings are open.",
  star: "{star} is on the big screen again in {film}. Bookings are open at Max Cinema.",
  seeShows: "See shows",
  winbackTitle: "We kept a seat for you",
  winback:
    "It's been a while! {film} is playing at {cinema} this week, and we think you'd like it. Your {points} Max Club points are waiting too.",
  diaryTitle: "Your {month} at the movies",
  diary:
    "Your {month} at Max Cinema: {films} films, {hours} hours in the dark. You have {points} points, {left} more to a free ticket.",
  diaryNone: "No films in {month}. Your {points} Max Club points are waiting for the next one.",
  openDiary: "Open diary",
  birthdayTitle: "Happy birthday",
  birthday:
    "Happy birthday from all of us at Max Cinema! We've added {points} points to your Max Club as a gift. Treat yourself to a film this week.",
  giftReceived:
    "{from} sent you a Max Cinema gift card worth {amount}. Your code: {code}. {message}Use it at checkout on maxcinema.in.",
  giftBought: "Your gift card of {amount} is on its way to {to}. Code {code}, in case they ask.",
  giftSubject: "A Max Cinema gift card for you",
  referral:
    "Your friend just booked their first film with Max Cinema. Here's your thank-you: {amount} off with code {code}.",
  referralWelcome: "Welcome to Max Cinema! Here's {amount} off your next booking with code {code}.",
  friendTicket:
    "{from} booked you a seat: {film}, {when} at {cinema}. Seats {seats}. Show this ticket at the door.",
  openTicket: "Open ticket",
  passActive:
    "Your Max Pass is active until {date}: {films} films a month at member prices. Enjoy the show.",
  passEnding: "Your Max Pass ends on {date}. Renew any time on My Max.",
  myMax: "My Max",
  resumeHello: "Picking up from the website. You were looking at {film}. Shall we carry on?",
  resumeNone: "Picking up from the website. What would you like to watch?",
  stopped:
    "Done. No more offers or alerts from Max Cinema. Your tickets and booking updates still come here. To turn offers back on, use My Max.",
  resumeExpired:
    "That link has expired. No problem, tell me what you'd like to watch and we'll start fresh.",
  balance: "Your Max Club: {points} points (worth {pointsValue}). Wallet: {wallet}.{pass}",
  balancePass: " Max Pass: {left} films left this month.",
  giftBalance: "Gift card {code} has {amount} left.",
  giftUnknown: "We couldn't find that gift card. Check the code and try again.",
  waitlistJoined:
    "You're on the waitlist for {film} at {time}. We'll message you here the moment {n} seats free up.",
  waitlistOpen: "Good news: seats are still free for this show, so there's no need to wait.",
  waitlistOpenCta: "Pick seats",
};

export type NotifyCopy = typeof en;

const hi: NotifyCopy = {
  confirmSms: "मैक्स सिनेमा: {film}, {when}, {cinema}. सीटें {seats}. बुकिंग {code}. टिकट: {url}",
  confirmPdf: "आपका टिकट PDF में, अगर प्रिंट करना हो।",
  confirmPush: "{film} · {when} · सीटें {seats}",
  confirmTitle: "बुकिंग पक्की हो गई",
  reminderTitle: "{film} {time} बजे शुरू होगी",
  reminder:
    "{film} आज {time} बजे {cinema} में शुरू होगी। सीटें {seats}, बुकिंग {code}। दरवाज़े 20 मिनट पहले खुलते हैं। अंदर मिलते हैं।",
  viewTicket: "टिकट देखें",
  directions: "रास्ता देखें",
  cancelledTitle: "बुकिंग रद्द हुई",
  cancelled:
    "{film} की बुकिंग {code} रद्द हो गई है। {amount} आपके पेमेंट वाले खाते में लौट रहे हैं, आम तौर पर 5–7 कामकाजी दिनों में। रेफ़रेंस: {ref}।",
  cancelledNoRefund: "{film} की बुकिंग {code} रद्द हो गई है। नियम के हिसाब से इस पर रिफ़ंड नहीं बनता।",
  refundedTitle: "रिफ़ंड जमा हो गया",
  refunded: "बुकिंग {code} का {amount} रिफ़ंड पूरा हो गया। रेफ़रेंस: {ref}।",
  walletRefund: "बुकिंग {code} के {amount} अब आपके मैक्स सिनेमा वॉलेट में हैं। किसी भी बुकिंग में इस्तेमाल करें।",
  changedTitle: "आपके शो में बदलाव",
  changed:
    "बुकिंग {code} में बदलाव: {film} अब {when} बजे {screen}, {cinema} में शुरू होगी। आपकी सीटें {seats} वही रहेंगी। अब नहीं आ सकते? पूरे रिफ़ंड के साथ रद्द करें।",
  showCancelled:
    "माफ़ कीजिए, {when} को {cinema} में {film} का शो सिनेमा ने रद्द कर दिया है। फ़ीस समेत पूरा रिफ़ंड मिलेगा। बुकिंग: {code}।",
  myBooking: "मेरी बुकिंग",
  recoveryTitle: "आपकी सीटें अभी खाली हैं",
  recovery: "{cinema} में {time} बजे {film} के लिए आपकी सीटें अभी खाली हैं। वहीं से आगे बढ़ें?",
  finishBooking: "बुकिंग पूरी करें",
  waitlistTitle: "सीटें खाली हुई हैं",
  waitlist:
    "अच्छी ख़बर: {cinema} में {time} बजे {film} के लिए {n} सीटें अभी खाली हुई हैं। जल्दी भर जाती हैं, अभी बुक करें।",
  bookNow: "अभी बुक करें",
  ratingAsk: "{film} कैसी लगी? एक बटन दबाइए, बस एक सेकंड लगेगा।",
  ratingGood: "बहुत अच्छी",
  ratingOkay: "ठीक-ठाक",
  ratingBad: "अच्छी नहीं",
  ratingThanksGood:
    "शुक्रिया! एक मिनट हो तो Google पर रिव्यू लिख दीजिए, दूसरे दर्शकों को मदद मिलती है: {url}",
  ratingThanksBad:
    "माफ़ कीजिए कि शाम अच्छी नहीं रही। यहीं बताइए क्या गड़बड़ हुई, सिनेमा से कोई आपसे बात करेगा।",
  starTitle: "{star} की नई फ़िल्म",
  bookingsOpen: "Max Cinema पर {film} की बुकिंग शुरू हो गई है। सीटें जाने से पहले चुन लें।",
  reRelease: "{film} फिर से Max Cinema के बड़े पर्दे पर है। बुकिंग शुरू है।",
  star: "{star} फिर बड़े पर्दे पर हैं, {film} में। मैक्स सिनेमा पर बुकिंग खुल गई है।",
  seeShows: "शो देखें",
  winbackTitle: "आपके लिए सीट रखी है",
  winback:
    "काफ़ी दिन हो गए! इस हफ़्ते {cinema} में {film} चल रही है, आपको पसंद आएगी। आपके {points} मैक्स क्लब पॉइंट भी इंतज़ार कर रहे हैं।",
  diaryTitle: "{month} की आपकी फ़िल्में",
  diary:
    "{month} में मैक्स सिनेमा पर: {films} फ़िल्में, {hours} घंटे। आपके पास {points} पॉइंट हैं, फ़्री टिकट से बस {left} दूर।",
  diaryNone: "{month} में कोई फ़िल्म नहीं। आपके {points} मैक्स क्लब पॉइंट अगली फ़िल्म का इंतज़ार कर रहे हैं।",
  openDiary: "डायरी खोलें",
  birthdayTitle: "जन्मदिन मुबारक",
  birthday:
    "मैक्स सिनेमा की ओर से जन्मदिन की बधाई! तोहफ़े में आपके मैक्स क्लब में {points} पॉइंट जोड़ दिए हैं। इस हफ़्ते एक फ़िल्म हो जाए।",
  giftReceived:
    "{from} ने आपको {amount} का मैक्स सिनेमा गिफ़्ट कार्ड भेजा है। आपका कोड: {code}। {message}maxcinema.in पर चेकआउट में इस्तेमाल करें।",
  giftBought: "{amount} का आपका गिफ़्ट कार्ड {to} को भेजा जा रहा है। कोड {code}, अगर वे पूछें।",
  giftSubject: "आपके लिए मैक्स सिनेमा गिफ़्ट कार्ड",
  referral: "आपके दोस्त ने मैक्स सिनेमा पर पहली फ़िल्म बुक की। शुक्रिया के तौर पर कोड {code} से {amount} की छूट।",
  referralWelcome: "मैक्स सिनेमा में स्वागत है! अगली बुकिंग पर कोड {code} से {amount} की छूट।",
  friendTicket:
    "{from} ने आपके लिए सीट बुक की है: {film}, {when}, {cinema}। सीटें {seats}। गेट पर यह टिकट दिखाएँ।",
  openTicket: "टिकट खोलें",
  passActive: "आपका मैक्स पास {date} तक चालू है: हर महीने {films} फ़िल्में मेंबर दाम पर। मज़े कीजिए।",
  passEnding: "आपका मैक्स पास {date} को ख़त्म होगा। My Max पर कभी भी रिन्यू करें।",
  myMax: "My Max",
  resumeHello: "वेबसाइट से आगे बढ़ते हैं। आप {film} देख रहे थे। आगे चलें?",
  resumeNone: "वेबसाइट से आगे बढ़ते हैं। कौन सी फ़िल्म देखनी है?",
  stopped:
    "हो गया। अब मैक्स सिनेमा से ऑफ़र या अलर्ट नहीं आएँगे। टिकट और बुकिंग की जानकारी यहीं आती रहेगी। ऑफ़र फिर से चालू करने के लिए My Max खोलें।",
  resumeExpired: "यह लिंक पुराना हो गया है। कोई बात नहीं, बताइए कौन सी फ़िल्म देखनी है।",
  balance: "आपका मैक्स क्लब: {points} पॉइंट ({pointsValue} के बराबर)। वॉलेट: {wallet}।{pass}",
  balancePass: " मैक्स पास: इस महीने {left} फ़िल्में बाकी।",
  giftBalance: "गिफ़्ट कार्ड {code} में {amount} बाकी हैं।",
  giftUnknown: "यह गिफ़्ट कार्ड नहीं मिला। कोड जाँचकर फिर से भेजें।",
  waitlistJoined: "आप {time} बजे {film} की वेटलिस्ट में हैं। जैसे ही {n} सीटें खाली होंगी, हम यहीं बताएँगे।",
  waitlistOpen: "अच्छी खबर: इस शो में अभी सीटें खाली हैं, इंतज़ार की ज़रूरत नहीं।",
  waitlistOpenCta: "सीटें चुनें",
};

const gu: NotifyCopy = {
  confirmSms: "મેક્સ સિનેમા: {film}, {when}, {cinema}. સીટો {seats}. બુકિંગ {code}. ટિકિટ: {url}",
  confirmPdf: "તમારી ટિકિટ PDF માં, પ્રિન્ટ કરવી હોય તો.",
  confirmPush: "{film} · {when} · સીટો {seats}",
  confirmTitle: "બુકિંગ કન્ફર્મ",
  reminderTitle: "{film} {time} વાગ્યે શરૂ થશે",
  reminder:
    "{film} આજે {time} વાગ્યે {cinema} માં શરૂ થશે. સીટો {seats}, બુકિંગ {code}. દરવાજા 20 મિનિટ પહેલાં ખૂલે છે. અંદર મળીએ.",
  viewTicket: "ટિકિટ જુઓ",
  directions: "રસ્તો જુઓ",
  cancelledTitle: "બુકિંગ રદ થયું",
  cancelled:
    "{film} નું બુકિંગ {code} રદ થયું છે. {amount} તમારી ચુકવણીની રીતમાં પાછા આવી રહ્યા છે, સામાન્ય રીતે 5–7 કામકાજના દિવસમાં. રેફરન્સ: {ref}.",
  cancelledNoRefund: "{film} નું બુકિંગ {code} રદ થયું છે. નિયમ પ્રમાણે આમાં રિફંડ નથી.",
  refundedTitle: "રિફંડ જમા થયું",
  refunded: "બુકિંગ {code} નું {amount} રિફંડ પૂરું થયું. રેફરન્સ: {ref}.",
  walletRefund: "બુકિંગ {code} ના {amount} હવે તમારા મેક્સ સિનેમા વૉલેટમાં છે. કોઈ પણ બુકિંગમાં વાપરો.",
  changedTitle: "તમારા શોમાં ફેરફાર",
  changed:
    "બુકિંગ {code} માં ફેરફાર: {film} હવે {when} વાગ્યે {screen}, {cinema} માં શરૂ થશે. તમારી સીટો {seats} એ જ રહેશે. હવે નથી આવી શકતા? પૂરા રિફંડ સાથે રદ કરો.",
  showCancelled:
    "માફ કરશો, {when} ના {cinema} માં {film} નો શો સિનેમાએ રદ કર્યો છે. ફી સહિત પૂરું રિફંડ મળશે. બુકિંગ: {code}.",
  myBooking: "મારું બુકિંગ",
  recoveryTitle: "તમારી સીટો હજી ખાલી છે",
  recovery: "{cinema} માં {time} વાગ્યે {film} માટે તમારી સીટો હજી ખાલી છે. ત્યાંથી આગળ વધીએ?",
  finishBooking: "બુકિંગ પૂરું કરો",
  waitlistTitle: "સીટો ખાલી થઈ",
  waitlist:
    "સારા સમાચાર: {cinema} માં {time} વાગ્યે {film} માટે {n} સીટો હમણાં ખાલી થઈ છે. જલ્દી ભરાઈ જાય છે, હમણાં બુક કરો.",
  bookNow: "હમણાં બુક કરો",
  ratingAsk: "{film} કેવી લાગી? એક બટન દબાવો, એક સેકન્ડ લાગશે.",
  ratingGood: "ખૂબ ગમી",
  ratingOkay: "ઠીક હતી",
  ratingBad: "ના ગમી",
  ratingThanksGood: "આભાર! એક મિનિટ હોય તો Google પર રિવ્યૂ લખો, બીજા દર્શકોને મદદ થાય છે: {url}",
  ratingThanksBad: "માફ કરશો કે સાંજ સારી ન રહી. અહીં જ જણાવો શું ખોટું થયું, સિનેમામાંથી કોઈ તમારો સંપર્ક કરશે.",
  starTitle: "{star} ની નવી ફિલ્મ",
  bookingsOpen: "Max Cinema પર {film} નું બુકિંગ શરૂ થયું છે. સીટો જાય તે પહેલાં પસંદ કરો.",
  reRelease: "{film} ફરી Max Cinema ના મોટા પડદે છે. બુકિંગ શરૂ છે.",
  star: "{star} ફરી મોટા પડદે છે, {film} માં. મેક્સ સિનેમા પર બુકિંગ ખુલ્લું છે.",
  seeShows: "શો જુઓ",
  winbackTitle: "તમારા માટે સીટ રાખી છે",
  winback:
    "ઘણા દિવસ થયા! આ અઠવાડિયે {cinema} માં {film} ચાલે છે, તમને ગમશે. તમારા {points} મેક્સ ક્લબ પોઇન્ટ પણ રાહ જુએ છે.",
  diaryTitle: "{month} ની તમારી ફિલ્મો",
  diary:
    "{month} માં મેક્સ સિનેમા પર: {films} ફિલ્મો, {hours} કલાક. તમારી પાસે {points} પોઇન્ટ છે, ફ્રી ટિકિટથી ફક્ત {left} દૂર.",
  diaryNone: "{month} માં કોઈ ફિલ્મ નહીં. તમારા {points} મેક્સ ક્લબ પોઇન્ટ આગલી ફિલ્મની રાહ જુએ છે.",
  openDiary: "ડાયરી ખોલો",
  birthdayTitle: "જન્મદિવસની શુભેચ્છા",
  birthday:
    "મેક્સ સિનેમા તરફથી જન્મદિવસની શુભેચ્છા! ભેટ તરીકે તમારા મેક્સ ક્લબમાં {points} પોઇન્ટ ઉમેર્યા છે. આ અઠવાડિયે એક ફિલ્મ થઈ જાય.",
  giftReceived:
    "{from} એ તમને {amount} નું મેક્સ સિનેમા ગિફ્ટ કાર્ડ મોકલ્યું છે. તમારો કોડ: {code}. {message}maxcinema.in પર ચેકઆઉટમાં વાપરો.",
  giftBought: "{amount} નું તમારું ગિફ્ટ કાર્ડ {to} ને મોકલાઈ રહ્યું છે. કોડ {code}, જો પૂછે તો.",
  giftSubject: "તમારા માટે મેક્સ સિનેમા ગિફ્ટ કાર્ડ",
  referral: "તમારા મિત્રે મેક્સ સિનેમા પર પહેલી ફિલ્મ બુક કરી. આભાર રૂપે કોડ {code} થી {amount} ની છૂટ.",
  referralWelcome: "મેક્સ સિનેમામાં સ્વાગત છે! આગલા બુકિંગ પર કોડ {code} થી {amount} ની છૂટ.",
  friendTicket:
    "{from} એ તમારા માટે સીટ બુક કરી છે: {film}, {when}, {cinema}. સીટો {seats}. દરવાજે આ ટિકિટ બતાવો.",
  openTicket: "ટિકિટ ખોલો",
  passActive: "તમારો મેક્સ પાસ {date} સુધી ચાલુ છે: દર મહિને {films} ફિલ્મો મેમ્બર ભાવે. મજા કરો.",
  passEnding: "તમારો મેક્સ પાસ {date} એ પૂરો થશે. My Max પર ગમે ત્યારે રિન્યૂ કરો.",
  myMax: "My Max",
  resumeHello: "વેબસાઇટથી આગળ વધીએ. તમે {film} જોતા હતા. આગળ ચાલીએ?",
  resumeNone: "વેબસાઇટથી આગળ વધીએ. કઈ ફિલ્મ જોવી છે?",
  stopped:
    "થઈ ગયું. હવે મેક્સ સિનેમા તરફથી ઑફર કે અલર્ટ નહીં આવે. ટિકિટ અને બુકિંગની માહિતી અહીં જ આવતી રહેશે. ઑફર ફરી ચાલુ કરવા My Max ખોલો.",
  resumeExpired: "આ લિંક જૂની થઈ ગઈ છે. વાંધો નહીં, કહો કઈ ફિલ્મ જોવી છે.",
  balance: "તમારું મેક્સ ક્લબ: {points} પોઇન્ટ ({pointsValue} જેટલા). વૉલેટ: {wallet}.{pass}",
  balancePass: " મેક્સ પાસ: આ મહિને {left} ફિલ્મો બાકી.",
  giftBalance: "ગિફ્ટ કાર્ડ {code} માં {amount} બાકી છે.",
  giftUnknown: "આ ગિફ્ટ કાર્ડ મળ્યું નહીં. કોડ તપાસીને ફરી મોકલો.",
  waitlistJoined: "તમે {time} વાગ્યે {film} ની વેઇટલિસ્ટમાં છો. {n} સીટો ખાલી થતાં જ અમે અહીં જણાવીશું.",
  waitlistOpen: "સારા સમાચાર: આ શોમાં હજી સીટો ખાલી છે, રાહ જોવાની જરૂર નથી.",
  waitlistOpenCta: "સીટો પસંદ કરો",
};

export const NOTIFY_COPY: Record<Locale, NotifyCopy> = { en, hi, gu };
export const notifyCopy = (l: string | null | undefined): NotifyCopy =>
  NOTIFY_COPY[l === "hi" || l === "hinglish" ? "hi" : l === "gu" || l === "gujlish" ? "gu" : "en"];
export const fill = (s: string, v: Record<string, string | number>) =>
  s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ""));
