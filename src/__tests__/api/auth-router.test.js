// api/auth.js: the single Vercel function behind /api/login, /api/signup, /api/session and /api/logout.
import authHandler from '../../../api/auth.js';

function mockRes() {
  const res = { statusCode: 200, headers: {}, body: '' };
  res.setHeader = (k, v) => (res.headers[k] = v);
  res.end = (b) => ((res.body = b), res);
  return res;
}
const call = async (url, method = 'GET') => {
  const res = mockRes();
  await authHandler({ url, method, headers: { host: 'app.test' }, socket: { remoteAddress: '1.2.3.4' } }, res);
  return res;
};

beforeEach(() => {
  process.env.SESSION_SECRET = 'z'.repeat(40);
});
afterEach(() => {
  delete process.env.SESSION_SECRET;
});

describe('auth router', () => {
  it('routes the rewritten URL (?route=) to the right handler', async () => {
    const res = await call('/api/auth?route=session');
    // no cookie: the session handler answers { user: null }
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body)).toEqual({ user: null });
  });

  it('also routes the original path when it was not rewritten', async () => {
    const res = await call('/api/session');
    expect(JSON.parse(res.body)).toEqual({ user: null });
  });

  it('runs logout', async () => {
    const res = await call('/api/auth?route=logout', 'POST');
    expect(res.statusCode).toBe(200);
  });

  it('rejects unknown routes, including prototype keys', async () => {
    expect((await call('/api/auth?route=admin')).statusCode).toBe(404);
    expect((await call('/api/auth?route=constructor')).statusCode).toBe(404);
    expect((await call('/api/auth')).statusCode).toBe(404);
  });
});
