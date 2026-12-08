// Local test server: serves dist/ and runs the api/*.js Vercel Functions in-process.
// Usage: PGLITE_DIR=memory WORKER_SECRET=<24+ chars> node tools/dev-server.mjs [port]
// Also serves files written by the worker's "local" storage under /hd-videos/.
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const dist = join(root, 'dist'), videos = resolve(process.env.HD_LOCAL_DIR || join(root, 'worker', 'local-videos'));
const port = +(process.argv[2] || 3000);
const TYPES = { '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.js': 'text/javascript', '.css': 'text/css', '.mp4': 'video/mp4', '.jpg': 'image/jpeg', '.png': 'image/png', '.ttf': 'font/ttf', '.webp': 'image/webp' };

function sendFile(res, base, p, req) {
  const file = normalize(join(base, p));
  if (!file.startsWith(base + sep) || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404); return res.end('not found'); }
  const size = statSync(file).size, type = TYPES[extname(file)] || 'application/octet-stream';
  const m = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '');
  if (m) { const s = m[1] ? +m[1] : 0, e = m[2] ? Math.min(+m[2], size - 1) : size - 1; res.writeHead(206, { 'content-type': type, 'content-range': `bytes ${s}-${e}/${size}`, 'accept-ranges': 'bytes', 'content-length': e - s + 1 }); return createReadStream(file, { start: s, end: e }).pipe(res); }
  res.writeHead(200, { 'content-type': type, 'content-length': size, 'accept-ranges': 'bytes' }); createReadStream(file).pipe(res);
}

createServer(async (req, res) => {
  const u = new URL(req.url, `http://127.0.0.1:${port}`);
  if (u.pathname.startsWith('/api/')) {
    const name = u.pathname.slice(5).replace(/[^\w-]/g, '');
    const file = join(root, 'api', name + '.js');
    if (!name || !existsSync(file)) { res.writeHead(404); return res.end('{}'); }
    const mod = await import(pathToFileURL(file).href);
    const fn = mod[req.method];
    if (!fn) { res.writeHead(405); return res.end('{}'); }
    const chunks = []; for await (const c of req) chunks.push(c);
    const headers = new Headers(); for (const [k, v] of Object.entries(req.headers)) headers.set(k, Array.isArray(v) ? v.join(',') : v);
    if (!process.env.DEV_TRUST_FORWARDED || !headers.get('x-forwarded-for')) headers.set('x-forwarded-for', req.socket.remoteAddress || ''); // tests may pretend to be other connections
    const r = await fn(new Request(u, { method: req.method, headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks) }));
    res.writeHead(r.status, Object.fromEntries(r.headers)); return res.end(Buffer.from(await r.arrayBuffer()));
  }
  if (u.pathname.startsWith('/hd-videos/')) return sendFile(res, videos, u.pathname.slice('/hd-videos/'.length), req);
  return sendFile(res, dist, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname), req);
}).listen(port, '127.0.0.1', () => console.log(`dev server on http://127.0.0.1:${port}`));
