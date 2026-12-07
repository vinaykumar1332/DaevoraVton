import { memo } from 'react';
import { ScanLine, Shirt, Sparkles } from 'lucide-react';
import { BRAND, BrandMark } from '@/components/brand/BrandMark.jsx';

const STEPS = ['Add a model photo', 'Pick a garment', 'See it on'];

/* Desktop showcase beside the sign-in form: a model photo in an AI viewfinder with a sweeping scan line. Decorative only. */
function LoginHero() {
  return (
    <aside className="lg-hero" aria-hidden="true">
      <div className="lg-brand">
        <span className="lg-logo">
          <BrandMark />
        </span>
        <strong>{BRAND.name}</strong>
      </div>

      <figure className="lg-stage">
        <div className="lg-frame">
          <img src="/Images/login-model.jpg" alt="" width="737" height="1100" decoding="async" fetchPriority="high" />
          <span className="lg-scan" />
          <i className="lg-corner lg-corner--tl" />
          <i className="lg-corner lg-corner--tr" />
          <i className="lg-corner lg-corner--bl" />
          <i className="lg-corner lg-corner--br" />
        </div>
        <span className="lg-chip lg-chip--garment">
          <Shirt /> Linen shirt · navy
        </span>
        <span className="lg-chip lg-chip--fit">
          <ScanLine /> Fit mapped
        </span>
        <span className="lg-chip lg-chip--ai">
          <Sparkles /> AI try-on ready
        </span>
      </figure>

      <div className="lg-copy">
        <h2>{BRAND.tagline}</h2>
        <ol>
          {STEPS.map((s, i) => (
            <li key={s}>
              <b>{String(i + 1).padStart(2, '0')}</b>
              {s}
            </li>
          ))}
        </ol>
      </div>
    </aside>
  );
}

export default memo(LoginHero);
