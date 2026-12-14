/**
 * Quick-reply chips under an assistant message. Tapping one sends its text back to the
 * assistant as the user's next message, so a chip must be something the assistant can act on.
 */

// "Upload a model photo" / "Send a garment picture" / "Take a photo" are chores for the user
// (they add photos with the Photos and Camera buttons), not requests. "Add sunglasses to the image" is kept.
const PHOTO_CHORE =
  /\b(upload|attach)\b|\b(send|take|add|share|snap)\s+(?:(?:a|an|my|your|the|another|new|one|some|more)\s+)?(?:\w+\s+)?(photo|picture|pic|image|selfie)s?\b/i;

/** True when the chip asks the user to add a photo rather than asking the assistant to do something. */
export const isPhotoChore = (text) => PHOTO_CHORE.test(String(text ?? ''));

/** Up to 3 short, distinct, actionable quick replies. */
export function cleanSuggestions(raw) {
  const seen = new Set();
  return (Array.isArray(raw) ? raw : [])
    .map((s) => (typeof s === 'string' ? s.replace(/[\r\n]+/g, ' ').trim().slice(0, 40) : ''))
    .filter((s) => {
      const key = s.toLowerCase();
      if (!s || isPhotoChore(s) || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 3);
}
