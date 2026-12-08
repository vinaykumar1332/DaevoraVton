// Framework-agnostic request handlers — work with both Express (backend/server.js)
// and the Vite devApi() plugin (vite.config.js), which uses the same raw Node.js
// IncomingMessage / ServerResponse interface.
import { send } from '../../api/_auth.js';
import { chatTurn, enhanceRequest } from '../agents/chat.js';
import { jobStore } from '../metrics.js';
import { requireActiveUser } from '../guard.js';
import { chargeClientTokenUsage, sumUsage } from './credits.js';
import { chatTurnInput } from '../validate.js';

/** Only errors we raised on purpose carry a message the user may see; anything else is generic. */
const safeError = (e, fallback) => ({ name: e?.name === 'ApiError' || e?.code ? e.code ?? 'Error' : 'Error', message: e?.name === 'ApiError' ? e.message : fallback });

const MAX_BODY = 20 * 1024 * 1024; // chat requests carry base64 photos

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

/** POST /api/chat/turn */
export async function chatTurnHandler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' });
  const session = await requireActiveUser(req, res, 'chat', { needCredits: true });
  if (!session) return;
  const openaiKey = process.env.OPENAI_API_KEY;
  if (!openaiKey) return send(res, 500, { error: { name: 'UnauthorizedAccess', message: 'OPENAI_API_KEY is not set on the server.' } });

  let input;
  try {
    input = JSON.parse((await rawBody(req)).toString());
  } catch (e) {
    return send(res, e.status === 413 ? 413 : 400, { error: { name: 'BadRequest', message: 'Invalid request body.' } });
  }

  const checked = chatTurnInput(input);
  if (checked.error) return send(res, 400, { error: { name: 'BadRequest', message: checked.error } });

  const tStart = Date.now();
  // Every OpenAI call in this turn (the reply, and a catalogue listing) adds its tokens; they are billed once at the end.
  const usage = [];
  const bill = () => chargeClientTokenUsage(session.id, sumUsage(usage), { description: 'AI chat' });
  try {
    const turn = await chatTurn({
      ...checked.value,
      openaiKey,
      userId: session.username,
      onUsage: (u) => usage.push(u),
    });
    const billed = await bill();
    const duration = Date.now() - tStart;
    jobStore.logRequest?.({ endpoint: 'openai/chat/turn', method: 'POST', status: 200, duration });
    send(res, 200, { ...turn, billing: { tokens: sumUsage(usage).total_tokens, charged: billed?.charged ?? 0, balance: billed?.balance ?? null } });
  } catch (e) {
    await bill(); // tokens already used before the failure are still billed
    const status = e.status ?? 502;
    if (!e?.status) console.error('[chat] turn failed', e);
    send(res, status, { error: safeError(e, 'The assistant could not answer. Try again.') });
  }
}

/** POST /api/chat/enhance */
export async function chatEnhanceHandler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' });
  const session = await requireActiveUser(req, res, 'chat', { needCredits: true });
  if (!session) return;
  const openaiKey = process.env.OPENAI_API_KEY;
  if (!openaiKey) return send(res, 500, { error: { name: 'UnauthorizedAccess', message: 'OPENAI_API_KEY is not set.' } });

  let input;
  try {
    input = JSON.parse((await rawBody(req)).toString());
  } catch (e) {
    return send(res, e.status === 413 ? 413 : 400, { error: { name: 'BadRequest', message: 'Invalid request.' } });
  }

  const usage = [];
  try {
    const text = await enhanceRequest({
      text: typeof input?.text === 'string' ? input.text : '',
      photoCount: input?.photoCount,
      module: input?.module,
      context: input?.context,
      openaiKey,
      onUsage: (u) => usage.push(u),
    });
    const billed = await chargeClientTokenUsage(session.id, sumUsage(usage), { description: 'Prompt helper' });
    send(res, 200, { text, billing: { charged: billed?.charged ?? 0, balance: billed?.balance ?? null } });
  } catch (e) {
    await chargeClientTokenUsage(session.id, sumUsage(usage), { description: 'Prompt helper' });
    if (!e?.status) console.error('[chat] enhance failed', e);
    send(res, e.status ?? 502, { error: safeError(e, 'Could not improve the text. Try again.') });
  }
}
