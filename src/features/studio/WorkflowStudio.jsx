import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Coins, Lock, Plus, ShieldCheck, Sparkles, Square } from 'lucide-react';
import { findWorkflow } from '@/workflows/engines.js';
import { CHAT_ENHANCE } from '@/api/endpoints.js';
import { downloadImage } from '@/api/fashn.js';
import { friendlyError } from '@/lib/messages.js';
import { notify } from '@/lib/notify.js';
import { formatNumber } from '@/lib/format.js';
import { CONSENT_TEXT, readConsent, writeConsent } from '@/lib/photoConsent.js';
import { useElapsed } from '@/hooks/useElapsed.js';
import { useAuth } from '@/auth/context/AuthContext.jsx';
import OutOfCredits from '@/components/common/OutOfCredits.jsx';
import { cannotAfford, isOutOfCredits } from '@/lib/credits.js';
import { Button, Modal, Pill } from '@/components/kit';
import Lightbox from '@/components/common/Lightbox.jsx';
import UploadSlot from './components/UploadSlot.jsx';
import OptionField from './components/OptionField.jsx';
import ResultTile from './components/ResultTile.jsx';
import './studio.css';

const HISTORY_MAX = 12;
const FILE_PREFIX = 'daevora';

function defaultsFor(workflow) {
  const init = {};
  for (const f of workflow?.fields || []) init[f.key] = f.type === 'image' ? null : (f.default ?? '');
  return init;
}

/** Fields that do not apply to the current choice (cut-out needs no backdrop, prompt or quality). */
function isHidden(workflowId, field, values) {
  return workflowId === 'background' && values.action === 'remove' && ['bg_ref', 'prompt', 'generation_mode', 'resolution'].includes(field.key);
}

/**
 * Shared studio page for the FASHN workflows (Virtual Try-On, Background Change, Model Swap …).
 * Layout: the photos are the page — input tiles + result tile in one row — with the settings and Generate below.
 */
export default function WorkflowStudio({ workflowId, credits, onJobSettled, onRequestCredits }) {
  const workflow = useMemo(() => findWorkflow(workflowId), [workflowId]);
  const isAdmin = useAuth().user?.role === 'admin';
  const [values, setValues] = useState(() => defaultsFor(workflow));
  const [run, setRun] = useState(null); // { startedAt, status, before } while a job runs
  const [result, setResult] = useState(null); // { image, images, before }
  const [error, setError] = useState(null); // { text, outOfCredits }
  const [history, setHistory] = useState([]);
  const [viewer, setViewer] = useState(null); // { images, index }
  const [askConsent, setAskConsent] = useState(false);
  const [suggestingKey, setSuggestingKey] = useState(null);
  const abortRef = useRef(null);
  const consentRef = useRef(null);
  const resultRef = useRef(null);
  const elapsed = useElapsed(run?.startedAt);

  // A different module starts clean; leaving the page stops a running job.
  useEffect(() => {
    abortRef.current?.abort();
    setValues(defaultsFor(workflow));
    setRun(null);
    setResult(null);
    setError(null);
    setHistory([]);
  }, [workflow]);
  useEffect(() => () => abortRef.current?.abort(), []);

  const setField = useCallback((key, value) => setValues((v) => ({ ...v, [key]: value })), []);
  const openImage = useCallback((src) => setViewer({ images: [src], index: 0 }), []);

  // Asks for photo consent once per browser (shared with the chat). Resolves true when uploading may go ahead.
  const ensureConsent = useCallback(() => {
    if (readConsent()) return Promise.resolve(true);
    setAskConsent(true);
    return new Promise((resolve) => (consentRef.current = resolve));
  }, []);
  const answerConsent = (ok) => {
    if (ok) writeConsent();
    setAskConsent(false);
    consentRef.current?.(ok);
    consentRef.current = null;
  };

  if (!workflow) return null;

  const visible = workflow.fields.filter((f) => !isHidden(workflowId, f, values));
  const imageFields = visible.filter((f) => f.type === 'image');
  const optionFields = visible.filter((f) => f.type !== 'image');
  const missing = imageFields.filter((f) => f.required && !values[f.key]?.src).map((f) => f.label);
  const primary = imageFields[0];
  const cost = workflow.credits?.(values) ?? 1;
  const balance = credits?.unlimited ? null : credits?.total;
  const short = cannotAfford(credits, cost);
  const locked = isOutOfCredits(credits);
  const running = !!run;
  const phase = running ? 'running' : error ? 'error' : result ? 'done' : 'empty';

  async function generate() {
    if (running || missing.length || short) return;
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const before = values[primary?.key]?.src ?? null;
    setError(null);
    setRun({ startedAt: Date.now(), status: 'Starting…', before });
    // phones: the result tile is below the inputs, so bring it into view
    if (window.matchMedia?.('(max-width: 900px)').matches) resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    try {
      const res = await workflow.run(values, { signal: ctrl.signal, onStatus: (status) => setRun((r) => r && { ...r, status }) });
      const image = res.images?.[0];
      if (!image) throw Object.assign(new Error('No image was returned'), { code: 'NoImageGenerated' });
      const done = { id: `${Date.now()}`, image, images: res.images, before };
      setResult(done);
      setHistory((h) => [done, ...h].slice(0, HISTORY_MAX));
    } catch (err) {
      if (!(ctrl.signal.aborted || err?.name === 'AbortError')) {
        const f = friendlyError(err);
        setError({ title: f.title, text: f.detail || 'Generation failed.', code: f.code, outOfCredits: err?.code === 'OutOfCredits' });
      }
    } finally {
      if (abortRef.current === ctrl) abortRef.current = null;
      setRun(null);
      onJobSettled?.();
    }
  }

  async function suggestPrompt(fieldKey) {
    if (suggestingKey || running || locked) return;
    setSuggestingKey(fieldKey);
    try {
      const photoCount = workflow.fields.filter((f) => f.type === 'image' && values[f.key]?.src).length;
      const context = optionFields
        .filter((f) => f.type !== 'text' && values[f.key])
        .map((f) => `${f.label}: ${values[f.key]}`)
        .join(', ');
      const res = await fetch(CHAT_ENHANCE, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: values[fieldKey] || '', photoCount, module: workflow.label, context }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error?.message || data?.message || 'Could not generate prompt.');
      if (data?.text) setField(fieldKey, data.text);
    } catch (err) {
      notify({ severity: 'error', summary: 'Prompt helper', detail: err.message });
    } finally {
      setSuggestingKey(null);
    }
  }

  async function download(src = result?.image) {
    const ok = await downloadImage(src, `${FILE_PREFIX}-${workflow.id}.png`);
    if (!ok) notify({ severity: 'info', summary: 'Opened in a new tab', detail: 'Direct download was blocked. Right-click the image and choose Save image.' });
  }

  function reuseResult() {
    if (!primary || !result) return;
    setField(primary.key, { src: result.image, kind: 'url', name: 'result.png', info: 'From your last result' });
    setResult(null);
    notify({ severity: 'info', summary: `Result set as ${primary.label.toLowerCase()}`, detail: 'Change the other inputs and generate again.', life: 3000 });
  }

  const requestCreditsButton =
    onRequestCredits && !credits?.unlimited ? (
      <Button size="sm" variant="solid" onClick={onRequestCredits}>
        <Coins aria-hidden="true" />
        Request credits
      </Button>
    ) : null;

  return (
    <div
      className="st"
      onKeyDown={(e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
          e.preventDefault();
          generate();
        }
      }}
    >
      <header className="st-head">
        <div className="st-title">
          <h1>{workflow.label}</h1>
          <Pill variant="muted">{workflow.engine}</Pill>
        </div>
        <p>{workflow.blurb}</p>
      </header>

      {locked && onRequestCredits && <OutOfCredits onRequest={onRequestCredits} pendingRequest={credits?.pendingRequest} />}

      {/* inputs + inputs -> result */}
      <section className="st-stage" aria-label="Photos" data-inputs={imageFields.length} style={{ '--inputs': imageFields.length }}>
        {imageFields.map((f, i) => (
          <Fragment key={f.key}>
            {i > 0 && (
              <span className="st-join" aria-hidden="true">
                <Plus />
              </span>
            )}
            <UploadSlot field={f} step={i + 1} value={values[f.key]} onChange={setField} onPreview={openImage} ensureConsent={ensureConsent} disabled={running} />
          </Fragment>
        ))}
        <span className="st-join st-join--to" aria-hidden="true">
          <ArrowRight />
        </span>
        <div ref={resultRef} className="st-result-wrap">
          <ResultTile
            phase={phase}
            image={result?.image}
            before={run?.before ?? result?.before}
            status={run?.status}
            elapsed={elapsed}
            missing={missing}
            error={error?.text}
            errorTitle={error?.title}
            errorHint={
              isAdmin && error?.code === 'UnauthorizedAccess'
                ? 'Admin: add FASHN_API_KEY to the server environment (.env locally, Vercel → Settings → Environment Variables in production), then restart or redeploy.'
                : null
            }
            errorAction={error?.outOfCredits ? requestCreditsButton : null}
            onCancel={() => abortRef.current?.abort()}
            onRetry={generate}
            onOpen={() => result && setViewer({ images: result.images, index: 0 })}
            onDownload={() => download()}
            onUseAsInput={primary ? reuseResult : null}
            useAsLabel={`Use as ${primary?.label.replace(/ photo$/i, '').toLowerCase() ?? 'input'}`}
          />
        </div>
      </section>

      {/* settings + generate */}
      <section className="st-panel ui-glass" aria-label="Settings">
        {optionFields.length > 0 && (
          <div className="st-opts">
            {optionFields.map((f) => (
              <OptionField
                key={f.key}
                field={f}
                value={values[f.key]}
                onChange={setField}
                onSuggest={f.type === 'text' ? suggestPrompt : undefined}
                suggesting={suggestingKey === f.key}
                disabled={running}
              />
            ))}
          </div>
        )}

        <div className="st-go">
          <ul className="st-ready" aria-label="Before you generate">
            {imageFields
              .filter((f) => f.required)
              .map((f) => (
                <li key={f.key} data-done={!!values[f.key]?.src || undefined}>
                  {f.label}
                </li>
              ))}
          </ul>
          <span className="st-cost">
            <Coins aria-hidden="true" />
            <b>{cost}</b> {cost === 1 ? 'credit' : 'credits'}
            {balance != null && <small> · {formatNumber(balance)} left</small>}
          </span>
          {short && !locked && requestCreditsButton}
          {running ? (
            <Button className="st-go-btn" onClick={() => abortRef.current?.abort()}>
              <Square aria-hidden="true" />
              Stop
            </Button>
          ) : (
            <Button className="st-go-btn" variant="solid" onClick={generate} disabled={missing.length > 0 || short} title="Ctrl + Enter">
              {short ? <Lock aria-hidden="true" /> : <Sparkles aria-hidden="true" />}
              {locked ? 'No credits' : short ? 'Not enough credits' : 'Generate'}
            </Button>
          )}
        </div>
      </section>

      {history.length > 1 && (
        <section className="st-history" aria-label="Results from this session">
          <h2>This session</h2>
          <ul>
            {history.map((h) => (
              <li key={h.id}>
                <button
                  type="button"
                  data-on={h.id === result?.id || undefined}
                  onClick={() => {
                    setError(null);
                    setResult(h);
                  }}
                  aria-label="Show this result"
                >
                  <img src={h.image} alt="" loading="lazy" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {viewer && (
        <Lightbox
          images={viewer.images}
          index={viewer.index}
          onIndex={(index) => setViewer((v) => ({ ...v, index }))}
          onClose={() => setViewer(null)}
          onDownload={(src) => download(src)}
        />
      )}

      <Modal open={askConsent} onClose={() => answerConsent(false)} title="Before you add photos" icon={<ShieldCheck />}>
        <p className="st-consent">{CONSENT_TEXT}</p>
        <div className="st-consent-actions">
          <Button onClick={() => answerConsent(false)}>Not now</Button>
          <Button variant="solid" onClick={() => answerConsent(true)}>
            I agree, add photos
          </Button>
        </div>
      </Modal>
    </div>
  );
}

