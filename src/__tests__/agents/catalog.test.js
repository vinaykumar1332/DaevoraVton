// Catalogue listings: cleanup of the model output, copy / CSV formats, and the chat turn that writes one.
import { formatListing, listingToCsv, normalizeListing, slugify } from '@/lib/listing.js';
import { CATALOG_SCHEMA, CATALOG_SYSTEM } from '../../../backend/agents/catalog.js';
import { SYSTEM, chatTurn } from '../../../backend/agents/chat.js';
import { parseTurnReply } from '@/agents/schema.js';

const raw = {
  title: 'Woven Straw Tote Bag in Natural Tan with Leather-Look Handles',
  short_description: 'A roomy woven tote for beach days and summer errands.',
  description: 'Para one.\n\nPara two.',
  category: 'Women > Bags > Tote Bags',
  highlights: ['Open top for quick access', 'Open top for quick access', 'Sturdy double handles'],
  attributes: [
    { name: 'Colour', value: 'Natural tan' },
    { name: 'Closure', value: 'unknown' },
    { name: 'Material', value: '' },
  ],
  seo: { meta_title: 'Woven Straw Tote Bag | Natural Tan', meta_description: 'Shop the woven straw tote.', slug: 'Woven Straw Tote!!', keywords: ['straw tote bag', '#summer tote'] },
  tags: ['tote', 'Tote', 'summer'],
  to_confirm: ['Exact material', 'Dimensions'],
};

describe('normalizeListing', () => {
  it('drops empty or unknown attributes and duplicate items', () => {
    const l = normalizeListing(raw);
    expect(l.attributes).toEqual([{ name: 'Colour', value: 'Natural tan' }]);
    expect(l.highlights).toHaveLength(2);
    expect(l.tags).toEqual(['tote', 'summer']);
    expect(l.seo.keywords).toEqual(['straw tote bag', 'summer tote']);
  });

  it('makes a safe slug and keeps text within limits', () => {
    const l = normalizeListing({ ...raw, title: 'x'.repeat(300) });
    expect(l.title).toHaveLength(80);
    expect(l.seo.slug).toBe('woven-straw-tote');
    expect(slugify('Été  Bag / Ñ')).toBe('ete-bag-n');
  });

  it('returns null without a title', () => {
    expect(normalizeListing({ ...raw, title: '' })).toBeNull();
    expect(normalizeListing(null)).toBeNull();
  });
});

describe('listing formats', () => {
  const l = normalizeListing(raw);

  it('copies as labelled plain text', () => {
    const t = formatListing(l);
    expect(t).toMatch(/^Title\nWoven Straw Tote/);
    expect(t).toContain('Attributes\nColour: Natural tan');
    expect(t).toContain('SEO keywords\nstraw tote bag, summer tote');
  });

  it('exports one CSV row with quotes escaped', () => {
    const csv = listingToCsv({ ...l, title: 'A "quoted" bag' });
    const [head, row] = csv.trim().split('\n');
    expect(head.startsWith('"Title","Handle"')).toBe(true);
    expect(row.startsWith('"A ""quoted"" bag"')).toBe(true);
  });
});

describe('catalogue prompts', () => {
  it('never lets the writer invent facts', () => {
    expect(CATALOG_SYSTEM).toContain('Never invent a brand, size, dimensions');
    expect(CATALOG_SCHEMA.required).toEqual(expect.arrayContaining(['title', 'short_description', 'description', 'attributes', 'seo', 'tags']));
  });

  it('the chat agent knows the catalog action', () => {
    expect(SYSTEM).toContain('action "catalog"');
    const turn = { reply: 'x', action: 'catalog', prompt: '', use_photos: [], use_previous: false, resolution: null, target_photo: 1, photo_notes: [], output_view: 'front', styling: {} };
    expect(parseTurnReply(JSON.stringify(turn)).ok).toBe(true);
  });
});

describe('chatTurn with action catalog', () => {
  const realFetch = global.fetch;
  afterEach(() => {
    global.fetch = realFetch;
  });

  function mockSequence(...bodies) {
    const calls = [];
    global.fetch = vi.fn(async (url, init) => {
      calls.push(JSON.parse(init.body));
      const body = bodies[Math.min(calls.length - 1, bodies.length - 1)];
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(body) } }], usage: { total_tokens: 5 } }), { status: 200, headers: { 'content-type': 'application/json' } });
    });
    return calls;
  }
  const turn = (over = {}) => ({
    reply: 'Here is the catalogue listing for the tan tote.',
    action: 'catalog',
    prompt: '',
    use_photos: [],
    use_previous: false,
    resolution: null,
    target_photo: 1,
    photo_notes: [],
    output_view: 'front',
    styling: { tuck: null, sleeves: null, fit: null, pose: null, model: null, background: null, add: [], remove: [] },
    ...over,
  });
  const photo = { id: 'a', src: 'data:image/png;base64,AA' };

  it('writes the listing from the product photo and the earlier request', async () => {
    const calls = mockSequence(turn(), raw);
    const out = await chatTurn({ history: [{ role: 'user', content: 'make a catalogue for my bag' }], userText: '', photos: [photo], newCount: 1, openaiKey: 'k' });
    expect(out.action).toBe('catalog');
    expect(out.listing.title).toMatch(/Woven Straw Tote/);
    expect(out.enginePrompt).toBe('');
    const writer = calls[1];
    expect(writer.messages[0].content).toBe(CATALOG_SYSTEM);
    expect(writer.messages[1].content[0].text).toContain('make a catalogue for my bag');
    expect(writer.messages[1].content[1].image_url.url).toBe(photo.src);
  });

  it('asks for a product photo when there is none', async () => {
    mockSequence(turn({ target_photo: null }));
    const out = await chatTurn({ history: [], userText: 'catalogue please', photos: [], openaiKey: 'k' });
    expect(out.action).toBe('reply');
    expect(out.reply).toMatch(/photo of the product/);
    expect(out.listing).toBeUndefined();
  });

  it('falls back to a reply when the writer returns nothing usable', async () => {
    mockSequence(turn(), { ...raw, title: '' });
    const out = await chatTurn({ history: [], userText: 'catalogue', photos: [photo], newCount: 1, openaiKey: 'k' });
    expect(out.action).toBe('reply');
    expect(out.reply).toMatch(/clearer photo/);
  });
});
