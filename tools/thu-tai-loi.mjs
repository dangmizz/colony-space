// Máy chủ cố tình trả lỗi 503 để thử phần cài chơi khi tắt mạng. Cần `dist/` đã build.
// node tools/thu-tai-loi.mjs          mỗi tệp game lỗi 2 lần đầu khi service worker tải: phải tự tải lại
// node tools/thu-tai-loi.mjs sw       tệp sw.js lỗi lần đầu: trang phải tự đăng ký lại
// node tools/thu-tai-loi.mjs dai      một tệp lỗi 6 lần: lần cài đầu hỏng, trang phải tự cài lại
// node tools/thu-tai-loi.mjs cu       như bài đầu nhưng dùng cách cài cũ (addAll, không cài lại): phải KHÔNG đạt, để biết bài thử bắt được lỗi
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
const mode = process.argv[2] || 'tep', port = { tep: 4191, sw: 4192, dai: 4193, cu: 4194 }[mode], hit = new Map();
const TYPE = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', webp: 'image/webp', png: 'image/png', svg: 'image/svg+xml', webmanifest: 'application/manifest+json' };
let failed = 0;
const srv = createServer((q, r) => {
  const f = decodeURIComponent(q.url.split('?')[0]).replace(/^\//, '') || 'index.html', isSw = f === 'sw.js';
  // tệp do service worker tải có Referer là sw.js
  if (isSw || (q.headers.referer || '').endsWith('sw.js')) {
    const n = (hit.get(f) || 0) + 1; hit.set(f, n);
    const limit = mode === 'sw' ? (isSw ? 1 : 0) : mode === 'dai' ? (f === 'art/barrack.webp' ? 6 : 0) : isSw ? 0 : 2;
    if (n <= limit) { failed++; r.writeHead(503); return r.end(); }
  }
  try {
    let b = readFileSync('dist/' + f);
    if (isSw && mode === 'cu') b = String(b).replace('waitUntil(keepAll())', 'waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)))');
    if (mode === 'cu' && /main.*js$/.test(f)) b = String(b).replace('[5,20,60]', '[1e6,1e6,1e6]');
    r.writeHead(200, { 'Content-Type': TYPE[f.split('.').pop()] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(b);
  } catch { r.writeHead(404); r.end(); }
}).listen(port, () => {
  const c = spawn(process.execPath, ['tools/offline-check.mjs', `http://localhost:${port}/`], { stdio: 'inherit' });
  c.on('exit', code => { console.log(`${mode}: máy chủ đã trả lỗi ${failed} lần, ${code ? 'KHÔNG ĐẠT' : 'đạt'}`); srv.close(); process.exit(code); });
});
