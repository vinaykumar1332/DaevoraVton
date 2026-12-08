// Chat tokens are billed as credits: one charge per request, also when the request fails half-way.
import { Readable } from 'node:stream';

const charge = vi.fn(async () => ({ charged: 1, balance: 9 }));
vi.mock('../../../backend/guard.js', () => ({ requireActiveUser: vi.fn(async () => ({ id: 'u1', username: 'bala', role: 'client', credits: 10 })) }));
vi.mock('../../../backend/handlers/credits.js', async (orig) => ({ ...(await orig()), chargeClientTokenUsage: (...a) => charge(...a) }));

const { chatTurnHandler, chatEnhanceHandler } = await import('../../../backend/handlers/chat.js');
const { sumUsage, tokensPerCredit } = await import('../../../backend/handlers/credits.js');

const turn = { reply: 'Hi', action: 'reply', prompt: '', use_photos: [], use_previous: false, resolution: null, target_photo: null, photo_notes: [], output_view: 'front', styling: {} };

function req(body) {
  const r = Readable.from([Buffer.from(JSON.stringify(body))]);
  r.method = 'POST';
  r.headers = {};
  return r;
}
function res() {
  const out = { status: 0, body: null, headers: {} };
  return Object.assign(out, {
    setHeader: (k, v) => (out.headers[k] = v),
    writeHead: (s, h) => Object.assign(out, { status: s, headers: { ...out.headers, ...h } }),
    end: (b) => (out.body = b ? JSON.parse(b) : null),
    set statusCode(s) {
      out.status = s;
    },
  });
}
const openai = (content, usage = { prompt_tokens: 900, completion_tokens: 100, total_tokens: 1000 }, status = 200) =>
  new Response(JSON.stringify(status === 200 ? { choices: [{ message: { content: JSON.stringify(content) } }], usage } : { error: {} }), { status, headers: { 'content-type': 'application/json' } });

const realFetch = global.fetch;
beforeEach(() => {
  process.env.OPENAI_API_KEY = 'k';
  charge.mockClear();
});
afterEach(() => {
  global.fetch = realFetch;
  delete process.env.TOKENS_PER_CREDIT;
});

describe('token math', () => {
  it('adds usage and reads the rate from the environment', () => {
    expect(sumUsage([{ prompt_tokens: 1, completion_tokens: 2, total_tokens: 3 }, null, { prompt_tokens: 4, completion_tokens: 5 }])).toEqual({ prompt_tokens: 5, completion_tokens: 7, total_tokens: 12 });
    expect(tokensPerCredit()).toBe(20000);
    process.env.TOKENS_PER_CREDIT = '50000';
    expect(tokensPerCredit()).toBe(50000);
    process.env.TOKENS_PER_CREDIT = '10'; // too low: ignored
    expect(tokensPerCredit()).toBe(20000);
  });
});

describe('chat turn billing', () => {
  it('bills the tokens of the turn once and returns the new balance', async () => {
    global.fetch = vi.fn(async () => openai(turn));
    const r = res();
    await chatTurnHandler(req({ userText: 'hi', photos: [] }), r);
    expect(charge).toHaveBeenCalledTimes(1);
    expect(charge.mock.calls[0][0]).toBe('u1');
    expect(charge.mock.calls[0][1].total_tokens).toBe(1000);
    expect(r.body.billing).toEqual({ tokens: 1000, charged: 1, balance: 9 });
  });

  it('still bills tokens used before a failure', async () => {
    global.fetch = vi.fn().mockResolvedValueOnce(openai({ bad: true })).mockResolvedValueOnce(openai({}, undefined, 500));
    const r = res();
    await chatTurnHandler(req({ userText: 'hi', photos: [] }), r);
    expect(r.body.error).toBeTruthy();
    expect(charge).toHaveBeenCalledTimes(1);
    expect(charge.mock.calls[0][1].total_tokens).toBe(1000);
  });

  it('bills the prompt helper', async () => {
    global.fetch = vi.fn(async () => openai({ text: 'tucked in' }, { prompt_tokens: 200, completion_tokens: 20, total_tokens: 220 }));
    const r = res();
    await chatEnhanceHandler(req({ text: 'tuck', module: 'vton' }), r);
    expect(r.body.text).toBe('tucked in');
    expect(charge.mock.calls[0][1].total_tokens).toBe(220);
  });
});
