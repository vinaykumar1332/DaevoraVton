// Photo consent is remembered per browser, so people are asked once before their first upload,
// whether that is in the chat or in a studio module.
const CONSENT_COOKIE = 'fr_photo_consent';

export const CONSENT_TEXT =
  'Photos you add are sent to our AI providers to make your look. Only add photos you have the right to use, and only of people who have agreed to this.';

export function readConsent() {
  try {
    return document.cookie.split('; ').some((c) => c === `${CONSENT_COOKIE}=1`);
  } catch {
    return false; // cookies blocked: ask again next time
  }
}

export function writeConsent() {
  try {
    const secure = location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `${CONSENT_COOKIE}=1; Max-Age=31536000; Path=/; SameSite=Lax${secure}`;
  } catch {
    /* cookies blocked: the consent is only kept for this visit */
  }
}
