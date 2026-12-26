import { defineConfig, Plugin } from 'vite';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import pkg from './package.json' with { type: 'json' };

/** Sau khi build: liệt kê mọi tệp trong dist và viết sw.js giữ sẵn chúng để chơi khi tắt mạng. */
function offlineServiceWorker(): Plugin {
  let outDir = 'dist';
  return {
    name: 'db84-offline-sw',
    apply: 'build',
    configResolved(c) { outDir = c.build.outDir; },
    closeBundle() {
      const files: string[] = [];
      const walk = (d: string) => {
        for (const f of readdirSync(d)) {
          const p = join(d, f);
          if (statSync(p).isDirectory()) walk(p);
          else if (f !== 'sw.js' && !/^(thu-1a|trinh-sua-man|suaman|nen[_.])/.test(f)) files.push(relative(outDir, p).split('\\').join('/'));
        }
      };
      walk(outDir);
      const sha = (b: string | Buffer) => createHash('sha256').update(b).digest('hex').slice(0, 12);
      const marks: Record<string, string> = {};
      for (const f of files.sort()) marks['./' + f] = sha(readFileSync(join(outDir, f)));
      const list = JSON.stringify({ './': marks['./index.html'], ...marks }), version = sha(list);
      writeFileSync(join(outDir, 'sw.js'), `// Tự sinh khi build. Phiên bản theo nội dung: ${version}
const CACHE = 'db84-${version}';
const MARKS = ${list}; // tệp: mã nội dung
const FILES = Object.keys(MARKS), INDEX = './__muc-luc';
// Một tệp tải lỗi thì thử lại riêng tệp đó, tối đa 5 lần; tệp đã có thì không tải lại ở lần cài sau.
const wait = ms => new Promise(r => setTimeout(r, ms));
// Bản cũ đã có đúng nội dung đó thì chép sang, chỉ tải tệp đổi.
async function older() {
  const out = [];
  for (const k of await caches.keys()) if (k.startsWith('db84-') && k !== CACHE) { const c = await caches.open(k), r = await c.match(INDEX); if (r) out.push([c, await r.json()]); }
  return out;
}
async function keep(c, f, old) {
  if (await c.match(f)) return;
  for (const [o, marks] of old) if (marks[f] === MARKS[f]) { const r = await o.match(f); if (r) return await c.put(f, r); }
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(f, { cache: 'no-cache' });
      if (r.ok) return await c.put(f, r);
      throw new Error(f + ' ' + r.status);
    } catch (err) { if (i >= 4) throw err; }
    await wait(500 * 2 ** i);
  }
}
async function keepAll() {
  const c = await caches.open(CACHE), old = await older();
  let next = 0, lost;
  await Promise.all(Array.from({ length: 12 }, async () => { while (next < FILES.length) { const f = FILES[next++]; try { await keep(c, f, old); } catch (err) { lost = err; } } }));
  if (lost) throw lost;
  await c.put(INDEX, new Response(JSON.stringify(MARKS)));
}
// Không tự thay bản đang chạy: chờ người chơi bấm Cập nhật, hoặc chờ game đóng hẳn.
self.addEventListener('install', e => { e.waitUntil(keepAll()); });
self.addEventListener('message', e => { if (e.data === 'dung-ban-moi') self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('db84-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async c => {
    const hit = await c.match(req, { ignoreSearch: true });
    if (hit) return hit;
    if (req.mode === 'navigate') { const idx = await c.match('./'); if (idx) return idx; }
    return fetch(req);
  }));
});
`);
      console.log(`sw.js: ${files.length + 1} tệp, bản ${version}`);
    },
  };
}

export default defineConfig({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  build: { target: 'es2020', chunkSizeWarningLimit: 1200, rollupOptions: { input: { main: 'index.html', thu1a: 'thu-1a.html', suaman: 'trinh-sua-man.html' } } },
  server: { host: true },
  preview: { host: true, port: 4173 },
  plugins: [offlineServiceWorker()],
});
