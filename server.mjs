// Servidor de producción/desarrollo: sirve el sitio estático y ejecuta
// las funciones de /api, cargando variables de .env.local (o .env).
// Uso: npm start  →  http://localhost:8044
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const MAX_BODY = 2 * 1024 * 1024; // 2 MB

// ── cargar .env.local / .env ─────────────────────────────────────
for (const name of ['.env.local', '.env']) {
  const envFile = path.join(ROOT, name);
  if (!existsSync(envFile)) continue;
  for (const line of readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*"?(.*?)"?\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2];
  }
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
};

// Cache: estáticos con cache largo; HTML/admin/API siempre frescos.
const LONG_CACHE = new Set(['.png', '.jpg', '.webp', '.svg', '.ico']);

const API_ROUTES = {
  'POST /api/auth/login': './api/auth/login.js',
  'GET /api/content': './api/content/index.js',
  'PUT /api/content': './api/content/index.js',
  'POST /api/content': './api/content/index.js',
  'GET /api/agenda/slots': './api/agenda/slots.js',
  'GET /api/agenda/dias': './api/agenda/dias.js',
  'POST /api/agenda/reservar': './api/agenda/reservar.js',
  'GET /api/agenda/settings': './api/agenda/settings.js',
  'PUT /api/agenda/settings': './api/agenda/settings.js',
  'GET /api/agenda/turnos': './api/agenda/turnos.js',
  'POST /api/agenda/turnos': './api/agenda/turnos.js',
  'DELETE /api/agenda/turnos': './api/agenda/turnos.js',
};

function wrapRes(res) {
  res.status = (c) => { res.statusCode = c; return res; };
  res.json = (o) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(o)); };
  res.send = (b) => res.end(b);
  return res;
}

const server = http.createServer(async (req, res) => {
  let url;
  try { url = new URL(req.url, 'http://localhost'); } catch { res.statusCode = 400; return res.end(); }
  const pathname = url.pathname;

  if (pathname === '/health') { res.setHeader('Content-Type', 'text/plain'); return res.end('ok'); }

  if (pathname.startsWith('/api/')) {
    res.setHeader('Cache-Control', 'no-store');
    const mod = API_ROUTES[`${req.method} ${pathname.replace(/\/$/, '')}`];
    if (!mod) { res.statusCode = 404; return res.end('{"error":"Not found"}'); }
    let body = '';
    for await (const chunk of req) {
      body += chunk;
      if (body.length > MAX_BODY) { res.statusCode = 413; return res.end('{"error":"Payload too large"}'); }
    }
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
  let file;
  try {
    file = decodeURIComponent(
      pathname === '/' ? '/index.html'
      : (pathname === '/admin' || pathname === '/admin/') ? '/admin/index.html'
      : (pathname === '/turnos' || pathname === '/turnos/') ? '/turnos.html'
      : pathname
    );
  } catch { res.statusCode = 400; return res.end(); }

  const full = path.normalize(path.join(ROOT, file));
  if (!full.startsWith(ROOT) || !existsSync(full) || statSync(full).isDirectory()) {
    res.statusCode = 404;
    return res.end('Not found');
  }
  const ext = path.extname(full).toLowerCase();
  res.setHeader('Content-Type', MIME[ext] || 'application/octet-stream');
  const noStore = full.includes(`${path.sep}admin${path.sep}`) || ext === '.html';
  res.setHeader('Cache-Control', noStore ? 'no-store' : LONG_CACHE.has(ext) ? 'public, max-age=86400' : 'no-cache');
  res.end(await readFile(full));
});

const PORT = Number(process.env.PORT) || 8044;
const HOST = process.env.HOST || '0.0.0.0';
server.listen(PORT, HOST, () => console.log(`Servidor listo: http://${HOST}:${PORT}  (admin: /admin)`));
