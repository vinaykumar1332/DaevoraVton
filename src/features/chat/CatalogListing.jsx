import { memo, useState } from 'react';
import { Check, Copy, Download, FileText, Search, Tag } from 'lucide-react';
import { Button } from '@/components/kit';
import { notify } from '@/lib/notify.js';
import { formatListing, listingToCsv } from '@/lib/listing.js';
import './catalog-listing.css';

async function copyText(text, what) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    notify({ severity: 'warn', summary: 'Copy blocked', detail: `Select the ${what} and copy it by hand.` });
    return false;
  }
}

/** Small copy button with a short "copied" tick. */
function CopyBtn({ text, label }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="cl-copy"
      aria-label={`Copy ${label}`}
      title={`Copy ${label}`}
      onClick={async () => {
        if (await copyText(text, label)) {
          setDone(true);
          setTimeout(() => setDone(false), 1400);
        }
      }}
    >
      {done ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
    </button>
  );
}

function Block({ label, text, children, copy = text }) {
  if (!text && !children) return null;
  return (
    <section className="cl-block">
      <header>
        <h4>{label}</h4>
        {copy && <CopyBtn text={copy} label={label.toLowerCase()} />}
      </header>
      {children ?? <p>{text}</p>}
    </section>
  );
}

const count = (s, max) => (
  <span className="cl-count" data-over={s.length > max || undefined}>
    {s.length}/{max}
  </span>
);

/**
 * A product catalogue listing in a chat message: title, descriptions, attributes, SEO and tags,
 * each with a copy button, plus "Copy all" and a CSV download for store imports.
 */
function CatalogListing({ listing: l }) {
  const [tab, setTab] = useState('copy');

  function downloadCsv() {
    const url = URL.createObjectURL(new Blob([listingToCsv(l)], { type: 'text/csv;charset=utf-8' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `${l.seo.slug || 'listing'}.csv` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <article className="cl" aria-label={`Catalogue listing: ${l.title}`}>
      <header className="cl-head">
        <span className="cl-kicker">
          <FileText aria-hidden="true" />
          Catalogue listing
        </span>
        {l.category && <span className="cl-cat">{l.category}</span>}
        <h3 className="cl-title">
          {l.title}
          <CopyBtn text={l.title} label="title" />
        </h3>
        {l.short_description && <p className="cl-short">{l.short_description}</p>}
      </header>

      <div className="cl-tabs" role="tablist" aria-label="Listing sections">
        {[
          ['copy', 'Details', FileText],
          ['seo', 'SEO', Search],
          ['tags', 'Tags', Tag],
        ].map(([id, label, Icon]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} className="cl-tab" onClick={() => setTab(id)}>
            <Icon aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>

      <div className="cl-body" role="tabpanel">
        {tab === 'copy' && (
          <>
            <Block label="Description" text={l.description} />
            {l.highlights.length > 0 && (
              <Block label="Highlights" copy={l.highlights.map((h) => `- ${h}`).join('\n')}>
                <ul className="cl-list">
                  {l.highlights.map((h) => (
                    <li key={h}>{h}</li>
                  ))}
                </ul>
              </Block>
            )}
            {l.attributes.length > 0 && (
              <Block label="Attributes" copy={l.attributes.map((a) => `${a.name}: ${a.value}`).join('\n')}>
                <dl className="cl-attrs">
                  {l.attributes.map((a) => (
                    <div key={a.name}>
                      <dt>{a.name}</dt>
                      <dd>{a.value}</dd>
                    </div>
                  ))}
                </dl>
              </Block>
            )}
          </>
        )}

        {tab === 'seo' && (
          <>
            <div className="cl-serp" aria-label="Search result preview">
              <span className="cl-serp-url">yourstore.com › products › {l.seo.slug}</span>
              <span className="cl-serp-title">{l.seo.meta_title}</span>
              <span className="cl-serp-desc">{l.seo.meta_description}</span>
            </div>
            <Block label="Meta title" text={l.seo.meta_title}>
              <p>
                {l.seo.meta_title} {count(l.seo.meta_title, 60)}
              </p>
            </Block>
            <Block label="Meta description" text={l.seo.meta_description}>
              <p>
                {l.seo.meta_description} {count(l.seo.meta_description, 160)}
              </p>
            </Block>
            <Block label="URL slug" text={l.seo.slug}>
              <p className="cl-mono">{l.seo.slug}</p>
            </Block>
            {l.seo.keywords.length > 0 && (
              <Block label="Keywords" copy={l.seo.keywords.join(', ')}>
                <div className="cl-chips">
                  {l.seo.keywords.map((k) => (
                    <span key={k} className="cl-chip">
                      {k}
                    </span>
                  ))}
                </div>
              </Block>
            )}
          </>
        )}

        {tab === 'tags' && (
          <Block label="Store tags" copy={l.tags.join(', ')}>
            <div className="cl-chips">
              {l.tags.map((t) => (
                <span key={t} className="cl-chip">
                  #{t}
                </span>
              ))}
            </div>
          </Block>
        )}
      </div>

      {l.to_confirm.length > 0 && (
        <p className="cl-confirm">
          <b>Check before publishing:</b> {l.to_confirm.join(' · ')}
        </p>
      )}

      <footer className="cl-foot">
        <Button size="sm" variant="solid" onClick={() => copyText(formatListing(l), 'listing').then((ok) => ok && notify({ severity: 'success', summary: 'Listing copied', life: 2000 }))}>
          <Copy aria-hidden="true" />
          Copy all
        </Button>
        <Button size="sm" onClick={downloadCsv}>
          <Download aria-hidden="true" />
          CSV
        </Button>
      </footer>
    </article>
  );
}

export default memo(CatalogListing);
