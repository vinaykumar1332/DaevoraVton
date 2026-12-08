// Image jobs are charged an estimate at start and settled to the real cost when they finish.
import { Readable } from 'node:stream';

const deduct = vi.fn(async () => ({ ok: true, balance: 7 }));
const refund = vi.fn(async () => {});
const register = vi.fn(async () => {});
const settle = vi.fn(async () => null);
const owns = vi.fn(async () => true);

vi.mock('../../../api/_auth.js', async (orig) => ({ ...(await orig()), validateSessionFromReq: vi.fn(async () => ({ id: 'u1', role: 'client' })) }));
vi.mock('../../../backend/handlers/credits.js', async (orig) => ({
  ...(await orig()),
  deductClientCredits: (...a) => deduct(...a),
  refundClientCredits: (...a) => refund(...a),
}));
vi.mock('../../../backend/fashnJobs.js', async (orig) => ({
  ...(await orig()),
  registerFashnJob: (...a) => register(...a),
  settleFromStatus: (...a) => settle(...a),
  ownsJob: (...a) => owns(...a),
}));

const { makeProxy, FASHN_ALLOW } = await import('../../../api/_proxy.js');
const { actualCredits, statusJobId, isRunPath } = await vi.importActual('../../../backend/fashnJobs.js');

const proxy = makeProxy({ origin: 'https://api.example', keyName: 'FASHN_API_KEY', allow: FASHN_ALLOW });

function req(method, path, body) {
  const r = Readable.from(body ? [Buffer.from(JSON.stringify(body))] : []);
  Object.assign(r, { method, headers: body ? { 'content-type': 'application/json' } : {}, query: { path } });
  return r;
}
function res() {
  const out = {
    status: 200,
    body: null,
    headers: {},
    setHeader: (k, v) => (out.headers[k] = v),
    end: (b) => (out.body = b ? JSON.parse(b.toString()) : null),
    set statusCode(s) {
      out.status = s;
    },
  };
  return out;
}
const json = (data, headers = {}) => new Response(JSON.stringify(data), { status: 200, headers: { 'content-type': 'application/json', ...headers } });

const realFetch = global.fetch;
beforeEach(() => {
  process.env.FASHN_API_KEY = 'k';
  for (const m of [deduct, refund, register, settle, owns]) m.mockClear();
  owns.mockImplementation(async () => true);
});
afterEach(() => {
  global.fetch = realFetch;
});

describe('actual job cost', () => {
  const h = (v) => new Headers(v == null ? {} : { 'x-fashn-credits-used': String(v) });
  it('is unknown while the job runs', () => {
    expect(actualCredits({ status: 'processing' }, h(3))).toBeNull();
    expect(actualCredits({ status: 'in_queue' }, h())).toBeNull();
  });
  it('reads the header first, then the body', () => {
    expect(actualCredits({ status: 'completed', credits_used: 2 }, h(6))).toBe(6);
    expect(actualCredits({ status: 'completed', credits_used: 4 }, h())).toBe(4);
  });
  it('is free when the job failed or was canceled', () => {
    expect(actualCredits({ status: 'failed', credits_used: 3 }, h(3))).toBe(0);
    expect(actualCredits({ status: 'canceled' }, h())).toBe(0);
  });
  it('keeps the estimate when a finished job reports no cost', () => {
    expect(actualCredits({ status: 'completed' }, h())).toBeNull();
  });
  it('knows which paths start and poll jobs', () => {
    expect(isRunPath('v1/agent/images/run')).toBe(true);
    expect(isRunPath('v1/credits')).toBe(false);
    expect(statusJobId('v1/agent/status/abc-123')).toBe('abc-123');
    expect(statusJobId('v1/status/xyz')).toBe('xyz');
    expect(statusJobId('v1/run')).toBeNull();
  });
});

describe('render proxy settlement', () => {
  it('registers a started job with the estimate it charged', async () => {
    global.fetch = vi.fn(async () => json({ id: 'job1', error: null }));
    const r = res();
    await proxy(req('POST', 'v1/agent/images/run', { prompt: 'x', generation_mode: 'quality', resolution: '2k' }), r);
    expect(deduct).toHaveBeenCalledWith('u1', 3, expect.any(String));
    expect(register).toHaveBeenCalledWith('job1', 'u1', 3, 'v1/agent/images/run');
    expect(refund).not.toHaveBeenCalled();
    expect(r.body.id).toBe('job1');
  });

  it('refunds when the service accepts the call but starts no job', async () => {
    global.fetch = vi.fn(async () => json({ id: null, error: 'Busy' }));
    await proxy(req('POST', 'v1/run', { model_name: 'tryon-max', inputs: { generation_mode: 'fast', resolution: '1k' } }), res());
    expect(register).not.toHaveBeenCalled();
    expect(refund).toHaveBeenCalledWith('u1', 1, expect.stringContaining('not started'));
  });

  it('settles a finished job from its status poll', async () => {
    global.fetch = vi.fn(async () => json({ id: 'job1', status: 'completed', credits_used: 5 }, { 'x-fashn-credits-used': '5' }));
    const r = res();
    await proxy(req('GET', 'v1/agent/status/job1'), r);
    expect(settle).toHaveBeenCalledTimes(1);
    const [id, user, data, headers] = settle.mock.calls[0];
    expect([id, user, data.status]).toEqual(['job1', 'u1', 'completed']);
    expect(actualCredits(data, headers)).toBe(5);
    expect(r.body.status).toBe('completed');
  });

  it("does not answer for another user's job", async () => {
    owns.mockImplementation(async () => false);
    global.fetch = vi.fn(async () => json({ id: 'job9', status: 'completed', output: ['https://secret'] }));
    const r = res();
    await proxy(req('GET', 'v1/status/job9'), r);
    expect(r.status).toBe(404);
    expect(JSON.stringify(r.body)).not.toContain('secret');
    expect(settle).not.toHaveBeenCalled();
  });

  it('does not charge or settle plain reads', async () => {
    global.fetch = vi.fn(async () => json({ total: 10 }));
    await proxy(req('GET', 'v1/credits'), res());
    expect(deduct).not.toHaveBeenCalled();
    expect(settle).not.toHaveBeenCalled();
  });
});
