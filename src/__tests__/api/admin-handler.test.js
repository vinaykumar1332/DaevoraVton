// Security guards of /api/admin: method, CSRF (origin + JSON), authentication and role.
import { Readable } from 'node:stream';
import { COOKIE, createToken } from '../../../api/_auth.js';
import { adminHandler } from '../../../backend/handlers/admin.js';

const SECRET = 'y'.repeat(40);

function mockRes() {
  const res = { statusCode: 200, headers: {}, body: '' };
  res.setHeader = (k, v) => (res.headers[k] = v);
  res.end = (b) => ((res.body = b), res);
  res.json = () => JSON.parse(res.body);
  return res;
}
const mockReq = (method, { body, headers = {}, url = '/api/admin' } = {}) =>
  Object.assign(Readable.from(body === undefined ? [] : [Buffer.from(body)]), {
    method,
    url,
    headers: { host: 'app.test', ...headers },
    socket: { remoteAddress: '1.2.3.4' },
  });
const cookieFor = (role) => `${COOKIE}=${createToken({ username: role, role, name: role })}`;
const JSON_HEADERS = { 'content-type': 'application/json' };

async function call(req) {
  const res = mockRes();
  await adminHandler(req, res);
  return res;
}

beforeEach(() => {
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  process.env.SESSION_SECRET = SECRET;
});
afterEach(() => {
  delete process.env.SESSION_SECRET;
});

describe('admin API guards', () => {
  it('rejects unsupported methods', async () => {
    const res = await call(mockReq('DELETE'));
    expect(res.statusCode).toBe(405);
    expect(res.headers.Allow).toBe('GET, POST');
  });

  it('rejects cross-origin mutations before checking the session', async () => {
    const res = await call(mockReq('POST', { body: '{}', headers: { ...JSON_HEADERS, origin: 'https://evil.test', cookie: cookieFor('admin') } }));
    expect(res.statusCode).toBe(403);
    expect(res.json().error).toBe('Forbidden');
  });

  it('rejects non-JSON mutations (HTML form / text/plain CSRF)', async () => {
    const res = await call(mockReq('POST', { body: 'action=allocate', headers: { 'content-type': 'text/plain', cookie: cookieFor('admin') } }));
    expect(res.statusCode).toBe(403);
  });

  it('requires a session', async () => {
    const res = await call(mockReq('GET'));
    expect(res.statusCode).toBe(401);
    expect(res.headers['X-Session-Expired']).toBe('1');
  });

  it('requires the admin role', async () => {
    const res = await call(mockReq('GET', { headers: { cookie: cookieFor('client') } }));
    expect(res.statusCode).toBe(403);
  });

  it('lets a same-origin admin through to the data layer', async () => {
    const res = await call(mockReq('POST', { body: '{}', headers: { ...JSON_HEADERS, origin: 'https://app.test', cookie: cookieFor('admin') } }));
    // Supabase is not configured in tests, so an authorised request stops at 503 (not 401/403).
    expect(res.statusCode).toBe(503);
  });

  it('sends hardening headers and never caches', async () => {
    const res = await call(mockReq('GET', { headers: { cookie: cookieFor('admin') } }));
    expect(res.headers['X-Content-Type-Options']).toBe('nosniff');
    expect(res.headers['Cache-Control']).toBe('no-store');
  });
});
