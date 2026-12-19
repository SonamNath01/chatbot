import "server-only";
import { normalisePhone } from "@/lib/booking/checkout";
import { blindIndex, decryptMaybe, encryptMaybe } from "@/lib/fieldcrypt";

/** Phones and emails in care tables are AES-GCM encrypted, with a keyed hash for look-ups. */
export function sealContact(phone: string | null, email: string | null) {
  return {
    phoneEnc: encryptMaybe(phone),
    phoneHash: phone ? blindIndex(phone) : null,
    emailEnc: encryptMaybe(email),
    emailHash: email ? blindIndex(email) : null,
  };
}

export const phoneHashOf = (raw: string | null | undefined) => {
  const p = normalisePhone(raw);
  return p ? blindIndex(p) : null;
};

export const openContact = (c: { phoneEnc: string | null; emailEnc: string | null }) => ({
  phone: decryptMaybe(c.phoneEnc),
  email: decryptMaybe(c.emailEnc),
});

/** Consent subject for a mobile: a blind index, so the plain number never sits in the log. */
export const mobileSubject = (phone: string) => `m:${blindIndex(phone)}`;
