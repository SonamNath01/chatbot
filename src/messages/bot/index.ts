import type { ChatLang } from "@/lib/i18n/languages";
import en, { pack as enPack, type BotMessages, type LanguagePack } from "./en";
import hi_, { pack as hi_pack } from "./hi";
import gu_, { pack as gu_pack } from "./gu";
import hinglish_, { pack as hinglish_pack } from "./hinglish";
import gujlish_, { pack as gujlish_pack } from "./gujlish";
import mr_, { pack as mr_pack } from "./mr";
import ta_, { pack as ta_pack } from "./ta";
import te_, { pack as te_pack } from "./te";
import kn_, { pack as kn_pack } from "./kn";
import ml_, { pack as ml_pack } from "./ml";
import bn_, { pack as bn_pack } from "./bn";
import pa_, { pack as pa_pack } from "./pa";
import or_, { pack as or_pack } from "./or";
import ur_, { pack as ur_pack } from "./ur";
import as_, { pack as as_pack } from "./as";
import brx_, { pack as brx_pack } from "./brx";
import doi_, { pack as doi_pack } from "./doi";
import ks_, { pack as ks_pack } from "./ks";
import kok_, { pack as kok_pack } from "./kok";
import mai_, { pack as mai_pack } from "./mai";
import mni_, { pack as mni_pack } from "./mni";
import ne_, { pack as ne_pack } from "./ne";
import sa_, { pack as sa_pack } from "./sa";
import sat_, { pack as sat_pack } from "./sat";
import sd_, { pack as sd_pack } from "./sd";
import mr_latn_, { pack as mr_latn_pack } from "./mr-latn";
import ta_latn_, { pack as ta_latn_pack } from "./ta-latn";
import te_latn_, { pack as te_latn_pack } from "./te-latn";
import kn_latn_, { pack as kn_latn_pack } from "./kn-latn";
import ml_latn_, { pack as ml_latn_pack } from "./ml-latn";
import bn_latn_, { pack as bn_latn_pack } from "./bn-latn";
import pa_latn_, { pack as pa_latn_pack } from "./pa-latn";
import or_latn_, { pack as or_latn_pack } from "./or-latn";
import ur_latn_, { pack as ur_latn_pack } from "./ur-latn";
import as_latn_, { pack as as_latn_pack } from "./as-latn";
import brx_latn_, { pack as brx_latn_pack } from "./brx-latn";
import doi_latn_, { pack as doi_latn_pack } from "./doi-latn";
import ks_latn_, { pack as ks_latn_pack } from "./ks-latn";
import kok_latn_, { pack as kok_latn_pack } from "./kok-latn";
import mai_latn_, { pack as mai_latn_pack } from "./mai-latn";
import mni_latn_, { pack as mni_latn_pack } from "./mni-latn";
import ne_latn_, { pack as ne_latn_pack } from "./ne-latn";
import sa_latn_, { pack as sa_latn_pack } from "./sa-latn";
import sat_latn_, { pack as sat_latn_pack } from "./sat-latn";
import sd_latn_, { pack as sd_latn_pack } from "./sd-latn";
import ar_, { pack as ar_pack } from "./ar";
import fr_, { pack as fr_pack } from "./fr";
import de_, { pack as de_pack } from "./de";
import es_, { pack as es_pack } from "./es";
import pt_, { pack as pt_pack } from "./pt";
import ru_, { pack as ru_pack } from "./ru";
import ja_, { pack as ja_pack } from "./ja";
import zh_, { pack as zh_pack } from "./zh";
import ko_, { pack as ko_pack } from "./ko";
import si_, { pack as si_pack } from "./si";

const ALL: Record<ChatLang, { bot: BotMessages; pack: LanguagePack }> = {
  en: { bot: en, pack: enPack },
  hi: { bot: hi_, pack: hi_pack },
  gu: { bot: gu_, pack: gu_pack },
  hinglish: { bot: hinglish_, pack: hinglish_pack },
  gujlish: { bot: gujlish_, pack: gujlish_pack },
  mr: { bot: mr_, pack: mr_pack },
  ta: { bot: ta_, pack: ta_pack },
  te: { bot: te_, pack: te_pack },
  kn: { bot: kn_, pack: kn_pack },
  ml: { bot: ml_, pack: ml_pack },
  bn: { bot: bn_, pack: bn_pack },
  pa: { bot: pa_, pack: pa_pack },
  or: { bot: or_, pack: or_pack },
  ur: { bot: ur_, pack: ur_pack },
  as: { bot: as_, pack: as_pack },
  brx: { bot: brx_, pack: brx_pack },
  doi: { bot: doi_, pack: doi_pack },
  ks: { bot: ks_, pack: ks_pack },
  kok: { bot: kok_, pack: kok_pack },
  mai: { bot: mai_, pack: mai_pack },
  mni: { bot: mni_, pack: mni_pack },
  ne: { bot: ne_, pack: ne_pack },
  sa: { bot: sa_, pack: sa_pack },
  sat: { bot: sat_, pack: sat_pack },
  sd: { bot: sd_, pack: sd_pack },
  "mr-Latn": { bot: mr_latn_, pack: mr_latn_pack },
  "ta-Latn": { bot: ta_latn_, pack: ta_latn_pack },
  "te-Latn": { bot: te_latn_, pack: te_latn_pack },
  "kn-Latn": { bot: kn_latn_, pack: kn_latn_pack },
  "ml-Latn": { bot: ml_latn_, pack: ml_latn_pack },
  "bn-Latn": { bot: bn_latn_, pack: bn_latn_pack },
  "pa-Latn": { bot: pa_latn_, pack: pa_latn_pack },
  "or-Latn": { bot: or_latn_, pack: or_latn_pack },
  "ur-Latn": { bot: ur_latn_, pack: ur_latn_pack },
  "as-Latn": { bot: as_latn_, pack: as_latn_pack },
  "brx-Latn": { bot: brx_latn_, pack: brx_latn_pack },
  "doi-Latn": { bot: doi_latn_, pack: doi_latn_pack },
  "ks-Latn": { bot: ks_latn_, pack: ks_latn_pack },
  "kok-Latn": { bot: kok_latn_, pack: kok_latn_pack },
  "mai-Latn": { bot: mai_latn_, pack: mai_latn_pack },
  "mni-Latn": { bot: mni_latn_, pack: mni_latn_pack },
  "ne-Latn": { bot: ne_latn_, pack: ne_latn_pack },
  "sa-Latn": { bot: sa_latn_, pack: sa_latn_pack },
  "sat-Latn": { bot: sat_latn_, pack: sat_latn_pack },
  "sd-Latn": { bot: sd_latn_, pack: sd_latn_pack },
  ar: { bot: ar_, pack: ar_pack },
  fr: { bot: fr_, pack: fr_pack },
  de: { bot: de_, pack: de_pack },
  es: { bot: es_, pack: es_pack },
  pt: { bot: pt_, pack: pt_pack },
  ru: { bot: ru_, pack: ru_pack },
  ja: { bot: ja_, pack: ja_pack },
  zh: { bot: zh_, pack: zh_pack },
  ko: { bot: ko_, pack: ko_pack },
  si: { bot: si_, pack: si_pack },
};

/** Bot templates are small and needed synchronously on the server, so they're bundled together. */
export const botMessages = (l: ChatLang): BotMessages => ALL[l]?.bot ?? en;
export const languagePack = (l: ChatLang): LanguagePack | undefined => ALL[l]?.pack;
export const allPacks = () => Object.values(ALL).map((x) => x.pack);
export const packEntries = () =>
  Object.entries(ALL).map(([lang, x]) => ({ lang: lang as ChatLang, pack: x.pack }));
export type { BotMessages, LanguagePack };
export { TEST_INTENTS } from "./en";
