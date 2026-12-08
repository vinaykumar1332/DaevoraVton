
import 'dotenv/config';
import express from 'express';
import { loginHandler, signupHandler, sessionHandler, logoutHandler, validateSessionFromReq, send } from '../api/_auth.js';
import { FASHN_ALLOW } from '../api/_proxy.js';
import { jobStore, logRequest } from './metrics.js';
import { chatTurnHandler, chatEnhanceHandler } from './handlers/chat.js';
import { agentJobHandler } from './handlers/job.js';
import { photoAnalyzeHandler } from './handlers/photo.js';
import { scoreLookHandler } from './handlers/score.js';
import { creditsHandler, computeAgentCost, computeTryonCost, deductClientCredits, refundClientCredits } from './handlers/credits.js';
import { adminHandler } from './handlers/admin.js';
import { isRunPath, ownsJob, registerFashnJob, settleFromStatus, statusJobId } from './fashnJobs.js';

const PORT = Number(process.env.BACKEND_PORT ?? 3001);
const MAX_BODY = 4.5 * 1024 * 1024;

async function rawBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw Object.assign(new Error('Too large'), { status: 413 });
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function makeCdnProxy(origin, strip) {
  return async (req, res) => {
    const path = req.path.startsWith(strip) ? req.path.slice(strip.length) : req.path;
    try {
      const upstream = await fetch(origin + path);
      const type = upstream.headers.get('content-type');
      const buf = Buffer.from(await upstream.arrayBuffer());
      res.status(upstream.status);
      if (type) res.setHeader('Content-Type', type);
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.end(buf);
    } catch {
      res.status(502).end();
    }
  };
}

const app = express();

// --- Auth ---
app.post('/api/login', loginHandler);
app.post('/api/signup', signupHandler);
app.get('/api/session', sessionHandler);
app.post('/api/logout', logoutHandler);

// --- Credits & Admin ---
app.all('/api/credits', creditsHandler);
app.all('/api/admin', adminHandler);

// --- AI chat and prompt (backend owns all OpenAI logic) ---
app.post('/api/chat/turn', chatTurnHandler);
app.post('/api/chat/enhance', chatEnhanceHandler);

// --- Job management (backend starts FASHN jobs, client polls for real-time progress) ---
app.post('/api/job/agent', agentJobHandler);

// --- Photo analysis (GPT-4o Vision on upload, non-blocking) ---
app.post('/api/photo/analyze', photoAnalyzeHandler);
app.post('/api/quality/score', scoreLookHandler);

// --- Performance metrics ---
app.get('/api/metrics', (_req, res) => {
  res.json(jobStore.summary());
});

// --- FASHN proxy with timing ---
app.all('/api/render/*', async (req, res) => {
  const session = await validateSessionFromReq(req);
  if (!session) {
    return send(res, 401, { error: { name: 'SessionExpired', message: 'Please sign in again.' } }, { 'X-Session-Expired': '1' });
  }
  const key = process.env.FASHN_API_KEY;
  if (!key) return send(res, 500, { error: { name: 'UnauthorizedAccess', message: 'FASHN_API_KEY is not set.' } });

  const subPath = req.path.startsWith('/api/render/') ? req.path.slice('/api/render/'.length) : '';
  if (!FASHN_ALLOW.some((a) => a.method === req.method && a.re.test(subPath))) {
    return send(res, 403, { error: { name: 'Forbidden', message: 'This endpoint is not available.' } });
  }

  const headers = { Authorization: `Bearer ${key}` };
  if (req.headers['content-type']) headers['Content-Type'] = req.headers['content-type'];

  let body;
  const tStart = Date.now();
  try {
    if (!['GET', 'HEAD'].includes(req.method)) body = await rawBody(req);
  } catch (e) {
    return e.status === 413
      ? send(res, 413, { error: { name: 'PayloadTooLarge', message: 'Photos too large.' } })
      : send(res, 400, { error: { name: 'BadRequest', message: 'Could not read request.' } });
  }

  let chargedCost = 0;
  if (req.method === 'POST' && /^v1\/(run|agent\/images\/run)$/.test(subPath)) {
    let parsed = {};
    try {
      parsed = JSON.parse(body?.toString() || '{}');
    } catch {}
    const inp = parsed.inputs || parsed;
    const mode = inp.generation_mode || inp.mode || 'balanced';
    const resolution = inp.resolution || '1k';
    const n = inp.num_samples || 1;
    chargedCost = subPath === 'v1/run' ? computeTryonCost(mode, resolution, n) : computeAgentCost(mode, resolution);
    const charge = await deductClientCredits(session.id, chargedCost, `Render (${subPath})`);
    if (!charge.ok) {
      return send(res, 429, { error: { name: 'OutOfCredits', message: charge.message || 'Insufficient credits.' } });
    }
  }

  try {
    const pollId = statusJobId(subPath);
    const [upstream, owner] = await Promise.all([
      fetch(`https://api.fashn.ai/${subPath}`, { method: req.method, headers, body }),
      pollId ? ownsJob(pollId, session.id) : true,
    ]);
    if (!owner) return send(res, 404, { error: { name: 'NotFound', message: 'This job was not found.' } });
    const duration = Date.now() - tStart;
    const type = upstream.headers.get('content-type');
    const buf = Buffer.from(await upstream.arrayBuffer());
    if (!upstream.ok && chargedCost > 0) {
      await refundClientCredits(session.id, chargedCost, `Refund: ${subPath} failed`);
    }
    let data = null;
    try {
      data = JSON.parse(buf.toString());
    } catch {}

    // Track job start; remember the charge so the job is settled to its real cost when it finishes
    if (upstream.ok && isRunPath(subPath)) {
      if (data?.id) {
        jobStore.start(data.id, subPath, tStart);
        if (chargedCost > 0) await registerFashnJob(String(data.id), session.id, chargedCost, subPath);
      } else if (chargedCost > 0) {
        await refundClientCredits(session.id, chargedCost, `Refund: ${subPath} not started`);
      }
    }
    // Track poll results (status updates let us see queue vs generation time), and settle finished jobs
    if (pollId && data) {
      jobStore.poll(pollId, data.status, duration);
      if (upstream.ok) await settleFromStatus(pollId, session.id, data, upstream.headers);
    }
    logRequest({ endpoint: subPath, method: req.method, status: upstream.status, duration });

    res.status(upstream.status);
    if (type) res.setHeader('Content-Type', type);
    res.setHeader('Cache-Control', 'no-store');
    res.end(buf);
  } catch {
    if (chargedCost > 0) await refundClientCredits(session.id, chargedCost, `Refund: ${subPath} error`);
    send(res, 502, { error: { name: 'UnavailableError', message: 'FASHN service could not be reached.' } });
  }
});

// --- FASHN CDN passthrough (no auth; images are not sensitive) ---
app.get('/cdn/*', makeCdnProxy('https://cdn.fashn.ai', '/cdn'));
app.get('/media/*', makeCdnProxy('https://media.fashn.ai', '/media'));

app.listen(PORT, () => {
  console.log(`[backend] Running at http://localhost:${PORT}`);
  console.log(`[backend] Metrics at http://localhost:${PORT}/api/metrics`);
  if (!process.env.FASHN_API_KEY) console.warn('[backend] Warning: FASHN_API_KEY is not set');
  if (!process.env.OPENAI_API_KEY) console.warn('[backend] Warning: OPENAI_API_KEY is not set');
});
