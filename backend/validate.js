// Input checks shared by the AI endpoints. Requests come from the browser, so nothing in them is trusted:
// only known fields pass, images must be inline photos or https links, and sizes are bounded.

const DATA_IMAGE_PREFIX = /^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/]/;
const HTTPS_URL = /^https:\/\/[^\s"'<>]+$/;
const MAX_URL = 2048;

/** An inline photo (data URI) or an https link. Anything else (http, file, javascript, blob) is refused. */
export function isImageSrc(v) {
  if (typeof v !== 'string') return false;
  if (v.startsWith('data:')) return DATA_IMAGE_PREFIX.test(v);
  return v.length <= MAX_URL && HTTPS_URL.test(v);
}

const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : undefined);
const int = (v, min, max) => (Number.isInteger(v) && v >= min && v <= max ? v : undefined);

export const MAX_SESSION_PHOTOS = 60; // a long chat keeps all its photos; the 20 MB body cap bounds the size

/** Body of POST /api/chat/turn -> the fields chatTurn() accepts, or { error }. */
export function chatTurnInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { error: 'Invalid request body.' };
  const photos = Array.isArray(body.photos) ? body.photos : [];
  if (photos.length > MAX_SESSION_PHOTOS) return { error: `At most ${MAX_SESSION_PHOTOS} photos per chat.` };
  const clean = [];
  for (const p of photos) {
    if (!p || typeof p !== 'object' || !isImageSrc(p.src)) return { error: 'One of the photos is not a valid image.' };
    clean.push({ id: str(p.id, 80) ?? String(clean.length), src: p.src });
  }
  const newCount = int(body.newCount, 0, clean.length) ?? 0;
  const photoMeta = body.photoMeta && typeof body.photoMeta === 'object' && !Array.isArray(body.photoMeta) ? body.photoMeta : {};
  return {
    value: {
      history: Array.isArray(body.history) ? body.history.slice(-40) : [],
      userText: str(body.userText, 2000) ?? '',
      photos: clean,
      newCount,
      lastPrompt: str(body.lastPrompt, 4000),
      hasPrevious: body.hasPrevious === true,
      forcePrevious: body.forcePrevious === true,
      photoMeta,
    },
  };
}

/** Added to every image-generation prompt on the server, so a direct API call cannot drop the safety rules. */
export const SAFETY_RULE = 'Adults only, fully clothed, no nudity or sexual content. Only use people from the photos the user sent.';

export function withSafety(prompt) {
  const p = String(prompt ?? '').trim();
  return p.includes('Adults only') ? p : `${p}\n\n${SAFETY_RULE}`.trim();
}

const MODES = ['fast', 'balanced', 'quality'];
const RESOLUTIONS = ['1k', '2k', '3k', '4k'];
const RATIOS = /^\d{1,2}:\d{1,2}$/;

/** Body of POST /api/job/agent -> a safe FASHN agent request, or { error }. */
export function agentJobInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { error: 'Invalid request body.' };
  const prompt = str(body.prompt, 10000);
  if (!prompt?.trim()) return { error: 'prompt is required.' };
  const images = Array.isArray(body.images) ? body.images.slice(0, 6) : [];
  if (!images.length) return { error: 'At least one image is required.' };
  if (!images.every(isImageSrc)) return { error: 'One of the images is not a valid image.' };
  const out = {
    prompt: withSafety(prompt),
    images,
    resolution: RESOLUTIONS.includes(body.resolution) ? body.resolution : '1k',
    generation_mode: MODES.includes(body.generation_mode) ? body.generation_mode : 'balanced',
  };
  if (typeof body.aspect_ratio === 'string' && RATIOS.test(body.aspect_ratio)) out.aspect_ratio = body.aspect_ratio;
  return { value: out };
}
