'use strict';
/* ============================================================
   KASINO JUNA FULLSTACK — server utama (zero-dependency).
   Jalankan:  node server.js          (DB sqlite lokal)
              DB=supabase node server.js   (DB cloud global)
   API:       /api/...   (lihat lib/api.js)
   SSE:       /api/stream (live feed)
   Static:    /  → public/index.html (client)
   ============================================================ */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { makeAdapter } = require('./lib/db');
const { Store, seedIfEmpty } = require('./lib/store');
const { Hub, startBotLoop } = require('./lib/sse');
const { handleApi } = require('./lib/api');

const PORT = parseInt(process.env.PORT || '3000', 10);
const PUB = path.join(__dirname, 'public');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
};

async function main() {
  const adapter = makeAdapter();
  console.log(`[db] adapter: ${adapter.constructor.name}`);
  await adapter.init();
  const store = await new Store(adapter).init();
  const hub = new Hub();
  await seedIfEmpty(store);
  startBotLoop(store, hub);

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://x');
      // CORS: izinkan frontend di domain lain (mis. Netlify) memakai API ini
      if (req.headers.origin) {
        res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Auth-Token');
        res.setHeader('Access-Control-Max-Age', '86400');
      }
      if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
      // SSE live stream
      if (url.pathname === '/api/stream') return hub.add(res);
      // API JSON
      if (url.pathname.startsWith('/api/')) return await handleApi(req, res, store, hub);
      // static dari public/ (SPA: route apapun → index.html)
      let file = path.normalize(path.join(PUB, decodeURIComponent(url.pathname)));
      if (!file.startsWith(PUB)) { res.writeHead(403); return res.end(); }
      if (url.pathname === '/' || !fs.existsSync(file)) file = path.join(PUB, 'index.html');
      const ext = path.extname(file);
      const mt = MIME[ext] || 'application/octet-stream';
      res.writeHead(200, { 'Content-Type': mt, 'Cache-Control': 'no-cache' });
      fs.createReadStream(file).pipe(res);
    } catch (e) {
      console.error('[http]', e);
      try { res.writeHead(500, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ ok: false, error: 'Kesalahan server.' })); } catch {}
    }
  });

  server.listen(PORT, () => {
    console.log('');
    console.log('  🎰 KASINO JUNA FULLSTACK berjalan');
    console.log(`  ➜  http://localhost:${PORT}`);
    console.log(`  ➜  DB: ${adapter.constructor.name}${adapter.constructor.name === 'SupabaseAdapter' ? ' (GLOBAL)' : ' — set SUPABASE_URL+SUPABASE_SERVICE_KEY+DB=supabase untuk DB global'}`);
    console.log('');
  });

  /* simpan saat ctrl-C */
  for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, async () => {
    try { await store.flush(); } catch {}
    process.exit(0);
  });
}
main().catch(e => { console.error('FATAL:', e); process.exit(1); });
