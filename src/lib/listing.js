// Catalogue listing: the shape the server returns, its cleanup, and the plain-text / CSV forms the UI copies.
// Shared by backend/agents/catalog.js (cleans the model output) and the chat card (copy buttons).

const LIMITS = {
  title: 80,
  short_description: 180,
  description: 1500,
  category: 60,
  meta_title: 60,
  meta_description: 160,
  slug: 80,
};

const text = (v, max) =>
  typeof v === 'string'
    ? v
        .replace(/[\u0000-\u0009\u000B-\u001F]/g, ' ')
        .replace(/[ \t]+/g, ' ')
        .trim()
        .slice(0, max)
    : '';

const words = (list, max, len = 40) => {
  const seen = new Set();
  const out = [];
  for (const v of Array.isArray(list) ? list : []) {
    const t = text(v, len).replace(/^#/, '');
    const key = t.toLowerCase();
    if (!t || seen.has(key)) continue;
    seen.add(key);
    out.push(t);
    if (out.length >= max) break;
  }
  return out;
};

export const slugify = (s) =>
  String(s ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, LIMITS.slug)
    .replace(/-+$/, '');

/** Model output -> a safe listing with bounded sizes, or null when there is no title. */
export function normalizeListing(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const title = text(raw.title, LIMITS.title);
  if (!title) return null;
  const seo = raw.seo && typeof raw.seo === 'object' ? raw.seo : {};
  const attributes = (Array.isArray(raw.attributes) ? raw.attributes : [])
    .map((a) => ({ name: text(a?.name, 40), value: text(a?.value, 120) }))
    .filter((a) => a.name && a.value && !/^(unknown|n\/a|not visible|unclear|-)$/i.test(a.value))
    .slice(0, 16);
  return {
    title,
    short_description: text(raw.short_description, LIMITS.short_description),
    description: text(raw.description, LIMITS.description),
    category: text(raw.category, LIMITS.category),
    highlights: words(raw.highlights, 6, 160),
    attributes,
    seo: {
      meta_title: text(seo.meta_title, LIMITS.meta_title) || title.slice(0, LIMITS.meta_title),
      meta_description: text(seo.meta_description, LIMITS.meta_description),
      slug: slugify(seo.slug || title),
      keywords: words(seo.keywords, 15),
    },
    tags: words(raw.tags, 15, 30),
    to_confirm: words(raw.to_confirm, 6, 120),
  };
}

/** The whole listing as labelled plain text, for "Copy all". */
export function formatListing(l) {
  if (!l) return '';
  const block = (label, body) => (body ? `${label}\n${body}` : '');
  return [
    block('Title', l.title),
    block('Category', l.category),
    block('Short description', l.short_description),
    block('Description', l.description),
    block('Highlights', l.highlights.map((h) => `- ${h}`).join('\n')),
    block('Attributes', l.attributes.map((a) => `${a.name}: ${a.value}`).join('\n')),
    block('Meta title', l.seo.meta_title),
    block('Meta description', l.seo.meta_description),
    block('URL slug', l.seo.slug),
    block('SEO keywords', l.seo.keywords.join(', ')),
    block('Tags', l.tags.join(', ')),
  ]
    .filter(Boolean)
    .join('\n\n');
}

const csvCell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;

/** One header row and one product row, ready for a store import (Shopify / WooCommerce style columns). */
export function listingToCsv(l) {
  if (!l) return '';
  const cols = [
    ['Title', l.title],
    ['Handle', l.seo.slug],
    ['Category', l.category],
    ['Short description', l.short_description],
    ['Description', l.description],
    ['Highlights', l.highlights.join(' | ')],
    ...l.attributes.map((a) => [a.name, a.value]),
    ['Tags', l.tags.join(', ')],
    ['SEO title', l.seo.meta_title],
    ['SEO description', l.seo.meta_description],
    ['SEO keywords', l.seo.keywords.join(', ')],
  ];
  return `${cols.map(([h]) => csvCell(h)).join(',')}\n${cols.map(([, v]) => csvCell(v)).join(',')}\n`;
}
