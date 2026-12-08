// Workflow registry for the tools the AI Studio chat calls directly: Upscale and Remove background.
// The chat itself (assistant, prompts, quality check) lives in features/chat and backend/agents.
import { api, sleep, toFashnError, FashnError, runAgent, pollAgent, extractAgentResults, agentCostPerImage, tryonCost } from '@/api/fashn.js';
import { FASHN_RUN, FASHN_STATUS } from '@/api/endpoints.js';
import { friendlyStatus } from '@/lib/messages.js';

/* Low-level FASHN helpers */

const srcOf = (v) => v?.src;
const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== ''));

async function startRun(model_name, inputs, signal) {
  const data = await api(FASHN_RUN, { method: 'POST', body: { model_name, inputs: clean(inputs) }, signal });
  if (data?.error) throw toFashnError(data);
  if (!data?.id) throw toFashnError(data ?? 'No job id returned');
  return data.id;
}

async function pollRun(id, { signal, onUpdate }) {
  for (;;) {
    const d = await api(FASHN_STATUS(id), { signal });
    onUpdate?.(d);
    if (d.status === 'completed') {
      const images = Array.isArray(d.output) ? d.output : (d.output?.images ?? []);
      return { images, credits: d.credits_used ?? null };
    }
    if (d.status === 'failed' || d.status === 'canceled') throw toFashnError(d.error ?? { error: d.status });
    await sleep(2000, signal);
  }
}

/** Generic /v1/run job: model_name + inputs. */
async function fashnRun(model_name, inputs, { signal, onStatus }) {
  const id = await startRun(model_name, inputs, signal);
  onStatus?.('Preparing your image…');
  const r = await pollRun(id, { signal, onUpdate: (d) => onStatus?.(friendlyStatus(d.status)) });
  return { images: r.images, credits: r.credits, jobIds: [id] };
}

/** FASHN Agent job (prompt + up to 6 images). */
export async function agentJob({ prompt, images, resolution, generation_mode, aspect_ratio }, { signal, onStatus }) {
  const id = await runAgent({ prompt, images, resolution, generation_mode, aspect_ratio }, signal);
  onStatus?.('Preparing your image…');
  const final = await pollAgent(id, {
    signal,
    onUpdate: (d) => {
      const tools = (d.predictions ?? []).map((p) => p.tool).filter(Boolean);
      onStatus?.(friendlyStatus(d.status));
    },
  });
  const ex = extractAgentResults(final);
  return { images: ex.images, credits: ex.creditsUsed, tools: ex.tools, jobIds: [id] };
}


/* Option lists */

const GEN = ['fast', 'balanced', 'quality'];
const RES_AGENT = ['1k', '2k', '3k', '4k'];

/* Field builders */

const img = (key, label, o = {}) => ({ key, label, type: 'image', ...o });
const txt = (key, label, o = {}) => ({ key, label, type: 'text', ...o });
const sel = (key, label, list, def, { auto, ...o } = {}) => ({
  key,
  label,
  type: 'select',
  options: [...(auto ? [{ label: auto, value: '' }] : []), ...list.map((v) => (typeof v === 'string' ? { label: v, value: v } : v))],
  default: def,
  ...o,
});

/* FASHN AI Feature Modules + Tools */

export const WORKFLOWS = [
  {
    id: 'vton',
    group: 'Studio',
    label: 'Virtual Try-On',
    short: 'Dress a model in any garment',
    icon: 'Shirt',
    engine: 'Try-On Max',
    blurb: 'Fits a garment onto your model photo while preserving face, pose, skin tone, and background.',
    steps: ['Upload model & garment photos', 'Pick quality & resolution', 'Generate'],
    fields: [
      img('model', 'Model photo', { required: true, hint: 'Person or mannequin' }),
      img('garment', 'Garment photo', { required: true, hint: 'Flat-lay, hanger, or worn' }),
      sel('category', 'Garment type', ['tops', 'bottoms', 'one-pieces'], '', { auto: 'Auto-detect' }),
      sel('generation_mode', 'Quality', GEN, 'balanced'),
      sel('resolution', 'Resolution', ['1k', '2k', '4k'], '1k'),
      txt('prompt', 'Styling note (optional)', { placeholder: 'e.g. tucked in, natural studio lighting' }),
    ],
    credits: (v) => tryonCost(v.generation_mode || 'balanced', v.resolution || '1k', 1),
    costNote: 'per try-on output',
    run: (v, ctx) =>
      fashnRun(
        'tryon-max',
        {
          model_image: srcOf(v.model),
          product_image: srcOf(v.garment),
          category: v.category || undefined,
          mode: v.generation_mode || 'balanced',
          resolution: v.resolution || '1k',
          prompt: v.prompt?.trim() || undefined,
        },
        ctx
      ),
  },
  {
    id: 'background',
    group: 'Studio',
    label: 'Background Change',
    short: 'Replace or remove backdrop',
    icon: 'Image',
    engine: 'Agent / Cutout',
    blurb: 'Replace the scene behind your subject with a custom backdrop or cut out a transparent PNG.',
    steps: ['Upload subject photo', 'Describe new backdrop or choose Cutout', 'Generate'],
    fields: [
      img('image', 'Subject photo', { required: true }),
      sel(
        'action',
        'Mode',
        [
          { label: 'Change background (AI)', value: 'change' },
          { label: 'Remove background (PNG)', value: 'remove' },
        ],
        'change'
      ),
      img('bg_ref', 'Backdrop reference (optional)', { hint: 'Used when changing background' }),
      txt('prompt', 'Background description', { placeholder: 'e.g. Sunlit minimalist concrete loft with soft shadows' }),
      sel('generation_mode', 'Quality', GEN, 'balanced'),
      sel('resolution', 'Resolution', RES_AGENT, '2k'),
    ],
    credits: (v) => (v.action === 'remove' ? 1 : agentCostPerImage(v.generation_mode || 'balanced', v.resolution || '2k')),
    costNote: '1 credit for cutout; Agent rate for AI backdrop',
    run: (v, ctx) => {
      if (v.action === 'remove') {
        return fashnRun('background-remove', { image: srcOf(v.image) }, ctx);
      }
      const images = [srcOf(v.image), ...(srcOf(v.bg_ref) ? [srcOf(v.bg_ref)] : [])];
      const scene = v.prompt?.trim() || (srcOf(v.bg_ref) ? 'the environment shown in the second reference photo' : 'a clean, softly lit modern editorial studio backdrop');
      return agentJob(
        {
          prompt: `Keep the person, face, hair, pose, body proportions, and outfit from the first photo completely unchanged. Replace only the background with ${scene}. Match natural contact shadows and realistic lighting on the subject so they blend seamlessly into the new scene.`,
          images,
          resolution: v.resolution || '2k',
          generation_mode: v.generation_mode || 'balanced',
        },
        ctx
      );
    },
  },
  {
    id: 'swap',
    group: 'Studio',
    label: 'Model & Look Swap',
    short: 'Transfer outfit or swap model',
    icon: 'Repeat',
    engine: 'Agent',
    blurb: 'Transfer a complete look onto your subject, or swap a garment onto a different model.',
    steps: ['Upload source & target reference', 'Choose swap direction', 'Generate'],
    fields: [
      img('source', 'Source person', { required: true, hint: 'Person whose identity or garment is kept' }),
      img('target', 'Reference look / model', { required: true, hint: 'Target outfit, pose, or model' }),
      sel(
        'swap_type',
        'Swap mode',
        [
          { label: 'Outfit swap (keep source person)', value: 'outfit' },
          { label: 'Model swap (wear source outfit on target model)', value: 'model' },
          { label: 'Identity & pose transfer', value: 'identity' },
        ],
        'outfit'
      ),
      sel('generation_mode', 'Quality', GEN, 'balanced'),
      sel('resolution', 'Resolution', RES_AGENT, '2k'),
      txt('prompt', 'Extra direction (optional)', { placeholder: 'e.g. full-body shot, crisp natural daylight' }),
    ],
    credits: (v) => agentCostPerImage(v.generation_mode || 'balanced', v.resolution || '2k'),
    costNote: 'per swap output',
    run: (v, ctx) => {
      const extra = v.prompt?.trim() ? ` Additional direction: ${v.prompt.trim()}.` : '';
      const prompts = {
        outfit: `Keep the person from the first photo (exact face, skin tone, hair, and pose) and dress them in the complete outfit from the second photo, matching fabric, pattern, colour, and fit accurately.${extra}`,
        model: `Take the garment/outfit worn in the first photo and dress the model from the second photo in it, preserving the second photo's model face, body, pose, and background.${extra}`,
        identity: `Place the person from the first photo (exact face, skin tone, and hair) into the pose, framing, and outfit style of the second photo.${extra}`,
      };
      return agentJob(
        {
          prompt: prompts[v.swap_type || 'outfit'],
          images: [srcOf(v.source), srcOf(v.target)],
          resolution: v.resolution || '2k',
          generation_mode: v.generation_mode || 'balanced',
        },
        ctx
      );
    },
  },
  {
    id: 'upscale',
    group: 'Tools',
    label: 'Upscale',
    short: 'Sharpen to 2K–4K',
    icon: 'Maximize2',
    engine: 'Agent',
    blurb: 'Upscales an existing image through the Agent, keeping composition, face, garment and colour unchanged.',
    steps: ['Upload the image to upscale', 'Pick the target size', 'Generate'],
    fields: [
      img('image', 'Image to upscale', { required: true }),
      sel('resolution', 'Target resolution', ['2k', '3k', '4k'], '4k'),
      sel('generation_mode', 'Quality', GEN, 'quality'),
    ],
    credits: (v) => agentCostPerImage(v.generation_mode, v.resolution),
    costNote: 'per output image (+1 for the upscale step)',
    run: (v, ctx) =>
      agentJob(
        {
          prompt:
            `Upscale this image to ${v.resolution} resolution. This is an upscale only: do not redraw, restyle, re-pose, re-light or re-crop anything. The person must stay the same person: the face, skin tone, facial features, hair, body shape and expression must match the input exactly, with no new or altered facial features. Keep the garment, colours, background and composition exactly as they are. Only add real fine detail (fabric weave, embroidery, zari, hair, skin texture) and remove blur and compression artefacts. Do not add or remove any element.`,
          images: [srcOf(v.image)],
          resolution: v.resolution,
          generation_mode: v.generation_mode,
        },
        ctx
      ),
  },
  {
    id: 'background-remove',
    group: 'Tools',
    label: 'Remove background',
    short: 'Transparent PNG cutout',
    icon: 'Copy',
    engine: 'Studio',
    blurb: 'Cuts out the main subject as a transparent PNG. Fast, about 1 credit.',
    steps: ['Upload the image', 'Generate'],
    fields: [img('image', 'Image', { required: true, hint: 'At least 128 × 128 px' })],
    credits: () => 1,
    run: (v, ctx) => fashnRun('background-remove', { image: srcOf(v.image) }, ctx),
  },
];

export const findWorkflow = (id) => WORKFLOWS.find((w) => w.id === id);
