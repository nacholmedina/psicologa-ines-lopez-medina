// Servidor de desarrollo local: sirve el sitio estático y ejecuta las
// funciones de /api igual que Vercel, cargando variables de .env.local.
// Uso: npm run dev  →  http://localhost:8044
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));

// ── cargar .env.local ────────────────────────────────────────────
const envFile = path.join(ROOT, '.env.local');
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2];
  }
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
};

const API_ROUTES = {
  'POST /api/auth/login': './api/auth/login.js',
  'GET /api/content': './api/content/index.js',
  'PUT /api/content': './api/content/index.js',
  'POST /api/content': './api/content/index.js',
};

function wrapRes(res) {
  res.status = (c) => { res.statusCode = c; return res; };
  res.json = (o) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(o)); };
  res.send = (b) => res.end(b);
  return res;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const pathname = url.pathname;

  if (pathname.startsWith('/api/')) {
    const mod = API_ROUTES[`${req.method} ${pathname.replace(/\/$/, '')}`];
    if (!mod) { res.statusCode = 404; return res.end('{"error":"Not found"}'); }
    let body = '';
    for await (const chunk of req) body += chunk;
    try { req.body = body ? JSON.parse(body) : {}; } catch { req.body = {}; }
    req.query = Object.fromEntries(url.searchParams);
    try {
      const { default: handler } = await import(pathToFileURL(path.join(ROOT, mod)).href);
      await handler(req, wrapRes(res));
    } catch (err) {
      console.error(`[api] ${req.method} ${pathname}:`, err);
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end('{"error":"Internal server error"}');
    }
    return;
  }

  // estáticos
  const file = pathname === '/' ? '/index.html'
    : (pathname === '/admin' || pathname === '/admin/') ? '/admin/index.html'
    : pathname;
  const full = path.normalize(path.join(ROOT, decodeURIComponent(file)));
  if (!full.startsWith(ROOT) || !existsSync(full) || statSync(full).isDirectory()) {
    res.statusCode = 404;
    return res.end('Not found');
  }
  res.setHeader('Content-Type', MIME[path.extname(full).toLowerCase()] || 'application/octet-stream');
  res.end(await readFile(full));
});

const PORT = process.env.PORT || 8044;
server.listen(PORT, () => console.log(`Dev server listo: http://localhost:${PORT}  (admin: /admin)`));
