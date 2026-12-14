import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'node:path';
import { loginHandler, signupHandler, sessionHandler, logoutHandler, authConfigured } from './api/_auth.js';
import { FASHN_ALLOW, makeProxy } from './api/_proxy.js';
import { chatTurnHandler, chatEnhanceHandler } from './backend/handlers/chat.js';
import { agentJobHandler } from './backend/handlers/job.js';
import { photoAnalyzeHandler } from './backend/handlers/photo.js';
import { scoreLookHandler } from './backend/handlers/score.js';
import { creditsHandler } from './backend/handlers/credits.js';
import { adminHandler } from './backend/handlers/admin.js';

/**
 * Dev/preview version of the Vercel functions: serves the API handlers, and sends /api/render through the
 * same proxy as production (session check, allow-list, credit charge, settlement to the real job cost).
 */
function devApi() {
  const renderProxy = makeProxy({ origin: 'https://api.fashn.ai', keyName: 'FASHN_API_KEY', allow: FASHN_ALLOW });
  const handle = async (req, res, next) => {
    const [url] = req.url.split('?');
    if (url === '/api/login') return loginHandler(req, res);
    if (url === '/api/signup') return signupHandler(req, res);
    if (url === '/api/session') return sessionHandler(req, res);
    if (url === '/api/logout') return logoutHandler(req, res);
    if (url === '/api/credits') return creditsHandler(req, res);
    if (url === '/api/admin') return adminHandler(req, res);
    if (url === '/api/chat/turn') return chatTurnHandler(req, res);
    if (url === '/api/chat/enhance') return chatEnhanceHandler(req, res);
    if (url === '/api/job/agent') return agentJobHandler(req, res);
    if (url === '/api/photo/analyze') return photoAnalyzeHandler(req, res);
    if (url === '/api/quality/score') return scoreLookHandler(req, res);
    if (url.startsWith('/api/render/')) {
      const query = Object.fromEntries(new URLSearchParams(req.url.split('?')[1] ?? ''));
      req.query = { ...query, path: url.slice('/api/render/'.length) };
      return renderProxy(req, res);
    }
    next();
  };
  return { name: 'dev-api', configureServer: (s) => void s.middlewares.use(handle), configurePreviewServer: (s) => void s.middlewares.use(handle) };
}

export default defineConfig(({ mode }) => {
  // Empty prefix => load ALL vars. They are only read here (Node side) and never
  // reach browser code, because only VITE_* variables are exposed to the client.
  const env = loadEnv(mode, process.cwd(), '');
  // All server-side handlers (auth, chat, job) read process.env at request time.
  // Inject every key the handlers need so devApi() works without a separate backend process.
  for (const k of ['APP_USERS', 'SESSION_SECRET', 'FASHN_API_KEY', 'OPENAI_API_KEY', 'SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'AUTO_APPROVE_SIGNUPS']) {
    if (env[k] && !process.env[k]) process.env[k] = env[k];
  }
  if (!authConfigured()) {
    console.warn('[auth] APP_USERS and/or SESSION_SECRET (32+ chars) are not set in .env. Sign-in will be unavailable. See .env.example.\n');
  }

  if (!env.FASHN_API_KEY) {
    console.warn('\n[fashn] FASHN_API_KEY is not set. Copy .env.example to .env and add your key.\n');
  }
  if (!env.OPENAI_API_KEY) {
    console.warn('[openai] OPENAI_API_KEY is not set. Chat, the prompt helper and catalogue listings will be unavailable.\n');
  }

  // When BACKEND_PORT is set, route API calls through the local Express backend
  // (npm run server) which adds timing metrics. Otherwise proxy directly to external APIs.
  const backendPort = env.BACKEND_PORT;
  const backendOrigin = backendPort ? `http://localhost:${backendPort}` : null;

  const proxy = backendOrigin
    ? {
        // All API traffic goes through the Express backend.
        '/api/render': { target: backendOrigin, changeOrigin: false },
        '/cdn': { target: backendOrigin, changeOrigin: false },
        '/media': { target: backendOrigin, changeOrigin: false },
        '/api': { target: backendOrigin, changeOrigin: false },
      }
    : {
        // /api/render is served by devApi() through the production proxy, so no dev proxy holds the key.
        // Result images live on FASHN's CDN, which does not allow direct browser downloads (CORS).
        // These routes serve them from this app's own address so the app can save them.
        '/cdn': {
          target: 'https://cdn.fashn.ai',
          changeOrigin: true,
          secure: true,
          rewrite: (path) => path.replace(/^\/cdn/, ''),
        },
        '/media': {
          target: 'https://media.fashn.ai',
          changeOrigin: true,
          secure: true,
          rewrite: (path) => path.replace(/^\/media/, ''),
        },
      };

  return {
    plugins: [react(), tailwindcss(), ...(backendOrigin ? [] : [devApi()])],
    build: { cssMinify: true },
    resolve: { alias: { '@': path.resolve(process.cwd(), 'src') } },
    test: {
      environment: 'jsdom',
      globals: true,
      setupFiles: './src/__tests__/setup.js',
      css: false,
      // jsdom start-up is heavy: too many parallel workers time out and every file fails to load.
      maxWorkers: 2,
    },
    server: { port: 5173, proxy },
    preview: { port: 4173, proxy },
  };
});
