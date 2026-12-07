// Vercel Function: one entry point for sign-in, so the four auth routes count as a single function
// (the Hobby plan allows 12 per deployment).
// vercel.json rewrites /api/login | /api/signup | /api/session | /api/logout to /api/auth?route=<name>,
// so the browser keeps calling the same URLs. Local dev (vite.config.js, backend/server.js) calls the handlers directly.
import { loginHandler, logoutHandler, send, sessionHandler, signupHandler } from './_auth.js';

const ROUTES = { login: loginHandler, signup: signupHandler, session: sessionHandler, logout: logoutHandler };

/** The route name: from the rewrite's ?route=, or the last path segment if the URL was not rewritten. */
function routeOf(req) {
  const url = new URL(req.url || '/', 'http://local');
  const name = url.searchParams.get('route') || url.pathname.split('/').filter(Boolean).pop();
  return Object.hasOwn(ROUTES, name) ? name : null;
}

export default function authHandler(req, res) {
  const name = routeOf(req);
  if (!name) return send(res, 404, { error: 'NotFound' });
  return ROUTES[name](req, res);
}
