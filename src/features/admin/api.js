// Admin API client (same-origin JSON; the session is an HttpOnly cookie).
import { ADMIN_API } from '@/api/endpoints.js';

async function request(url, options = {}) {
  const res = await fetch(url, {
    credentials: 'same-origin',
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.message || `Request failed (${res.status})`);
  return data;
}

const post = (body) => request(ADMIN_API, { method: 'POST', body: JSON.stringify(body) });

export const adminApi = {
  overview: () => request(`${ADMIN_API}?action=overview`),
  setStatus: (userId, status) => post({ action: 'set-status', userId, status }),
  allocate: (userId, amount, description = '') => post({ action: 'allocate', userId, amount, description }),
  createClient: (client) => post({ action: 'create-client', ...client }),
  resolveRequest: (requestId, decision, amount) => post({ action: 'resolve-request', requestId, decision, amount }),
};
