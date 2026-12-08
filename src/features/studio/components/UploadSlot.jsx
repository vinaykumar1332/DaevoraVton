import { memo, useId, useRef, useState } from 'react';
import { Check, Eye, ImagePlus, Lightbulb, Loader2, RefreshCw, TriangleAlert, X } from 'lucide-react';
import { Collapse } from '@/components/kit';
import { ACCEPT, prepareFile } from '@/lib/imageIntake.js';
import { notify } from '@/lib/notify.js';
import { tipsFor } from '../photoTips.js';

const firstImage = (list) => [...(list ?? [])].find((f) => f.type?.startsWith('image/'));

/**
 * One photo input: drop, paste (when focused) or browse. Shows the photo once added, with replace / view / remove,
 * the size it was read at, and any quality warning from imageIntake.
 * onChange(key, value | null) is shared by every slot, so the parent can pass one stable callback.
 * ensureConsent() resolves true when the user may upload (asks once per browser).
 */
function UploadSlot({ field, value, onChange, onPreview, ensureConsent, disabled, step }) {
  const inputRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [tipsOpen, setTipsOpen] = useState(false);
  const tipsId = useId();
  const tips = tipsFor(field.key);
  const filled = !!value?.src;
  const locked = disabled || busy;

  async function take(file) {
    if (!file || locked) return;
    if (!(await ensureConsent())) return;
    setBusy(true);
    try {
      onChange(field.key, await prepareFile(file));
    } catch (err) {
      notify({ severity: 'warn', summary: field.label, detail: err.message });
    } finally {
      setBusy(false);
    }
  }

  async function browse() {
    if (locked) return;
    if (await ensureConsent()) inputRef.current?.click();
  }

  return (
    <div className="st-slot" data-filled={filled || undefined}>
      <div className="st-slot-head">
        <span className="st-step" data-done={filled || undefined}>{filled ? <Check aria-hidden="true" /> : step}</span>
        <span className="st-slot-label">
          {field.label}
          {!field.required && <small> · optional</small>}
        </span>
        <button
          type="button"
          className="st-tips-btn"
          aria-expanded={tipsOpen}
          aria-controls={tipsId}
          onClick={() => setTipsOpen((o) => !o)}
        >
          <Lightbulb aria-hidden="true" />
          Tips
        </button>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT}
        hidden
        onChange={(e) => {
          take(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      <div
        className="st-drop"
        data-over={over || undefined}
        data-busy={busy || undefined}
        onDragOver={(e) => {
          if (locked) return;
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget) && setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          take(firstImage(e.dataTransfer.files));
        }}
        onPaste={(e) => {
          const file = firstImage(e.clipboardData?.files);
          if (file) {
            e.preventDefault();
            take(file);
          }
        }}
      >
        {filled ? (
          <>
            <img className="st-drop-img" src={value.src} alt={field.label} draggable={false} />
            <div className="st-drop-bar">
              <button type="button" onClick={() => onPreview?.(value.src, field.label)} aria-label={`View ${field.label}`} title="View">
                <Eye aria-hidden="true" />
              </button>
              <button type="button" onClick={browse} disabled={locked} aria-label={`Replace ${field.label}`} title="Replace">
                <RefreshCw aria-hidden="true" />
              </button>
              <button type="button" onClick={() => onChange(field.key, null)} disabled={locked} aria-label={`Remove ${field.label}`} title="Remove">
                <X aria-hidden="true" />
              </button>
            </div>
            {value.warning ? (
              <span className="st-drop-note" data-tone="warn">
                <TriangleAlert aria-hidden="true" />
                {value.warning}
              </span>
            ) : (
              value.info && <span className="st-drop-note">{value.info}</span>
            )}
          </>
        ) : (
          <button type="button" className="st-drop-empty" onClick={browse} disabled={locked} aria-describedby={field.hint ? `${tipsId}-hint` : undefined}>
            <span className="st-drop-icon">{busy ? <Loader2 className="st-spin" aria-hidden="true" /> : <ImagePlus aria-hidden="true" />}</span>
            <b>{busy ? 'Reading photo…' : over ? 'Drop to add' : `Add ${field.label.toLowerCase()}`}</b>
            <span>Drop, paste or browse</span>
            {field.hint && <small id={`${tipsId}-hint`}>{field.hint}</small>}
          </button>
        )}
        {busy && filled && (
          <span className="st-drop-busy">
            <Loader2 className="st-spin" aria-hidden="true" />
          </span>
        )}
      </div>

      <Collapse open={tipsOpen} id={tipsId}>
        <div className="st-tips">
          <p>{tips.title}</p>
          <ul>
            {tips.good.map((t) => (
              <li key={t} data-tone="ok">
                <Check aria-hidden="true" />
                {t}
              </li>
            ))}
            {tips.avoid.map((t) => (
              <li key={t} data-tone="danger">
                <X aria-hidden="true" />
                {t}
              </li>
            ))}
          </ul>
        </div>
      </Collapse>
    </div>
  );
}

export default memo(UploadSlot);
