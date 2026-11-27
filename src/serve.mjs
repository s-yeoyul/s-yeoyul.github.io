// Local preview: rebuilds on every change and reloads the browser.
//
//   node src/serve.mjs            http://localhost:4000
//   PORT=8080 node src/serve.mjs --drafts

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, '_site');
const PORT = Number(process.env.PORT) || 4000;
const ARGS = process.argv.slice(2);

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json', '.xml': 'application/xml; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif',
  '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.pdf': 'application/pdf', '.txt': 'text/plain; charset=utf-8',
};
const RELOAD = '<script>new EventSource("/__reload").onmessage=()=>location.reload()</script>';

function build() {
  // A child process so edits to src/ are picked up too.
  return spawnSync(process.execPath, [path.join(ROOT, 'src/build.mjs'), ...ARGS], { stdio: 'inherit' }).status === 0;
}

const clients = new Set();
let timer = null;
function scheduleBuild() {
  clearTimeout(timer);
  timer = setTimeout(() => {
    if (build()) for (const res of clients) res.write('data: reload\n\n');
  }, 80);
}

for (const target of ['posts', 'static', 'templates', 'src', 'site.json']) {
  const p = path.join(ROOT, target);
  if (fs.existsSync(p)) fs.watch(p, { recursive: true }, scheduleBuild);
}

function send(res, status, file) {
  const ext = path.extname(file);
  let body = fs.readFileSync(file);
  if (ext === '.html') body = body.toString().replace('</body>', `${RELOAD}</body>`);
  res.writeHead(status, { 'Content-Type': TYPES[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  res.end(body);
}

http
  .createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/__reload') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
      res.write(': connected\n\n');
      clients.add(res);
      req.on('close', () => clients.delete(res));
      return;
    }
    let file = path.join(OUT, decodeURIComponent(url.pathname));
    if (!file.startsWith(OUT)) { res.writeHead(403).end(); return; }
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) {
      if (!url.pathname.endsWith('/')) { res.writeHead(301, { Location: `${url.pathname}/` }).end(); return; }
      file = path.join(file, 'index.html');
    }
    if (fs.existsSync(file)) send(res, 200, file);
    else send(res, 404, path.join(OUT, '404.html'));
  })
  .listen(PORT, () => {
    build();
    console.log(`preview on http://localhost:${PORT}  (Ctrl+C to stop)`);
  });
