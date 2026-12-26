// Thử ra bản mới khi người chơi đang mở bản cũ: chỉ tải tệp đổi, không thay kho ảnh giữa chừng, bấm Cập nhật mới đổi bản.
// Cần `dist/` đã build. node tools/thu-cap-nhat.mjs
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { open, sleep } from './trinh-duyet.mjs';
const TYPE = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', webp: 'image/webp', png: 'image/png', svg: 'image/svg+xml', webmanifest: 'application/manifest+json' };
let v2 = false, got = [];
const srv = createServer((q, r) => {
  const f = decodeURIComponent(q.url.split('?')[0]).replace(/^\//, '') || 'index.html';
  try {
    let b = readFileSync('dist/' + f);
    if (v2 && f === 'sw.js') b = String(b).replace(/db84-[0-9a-f]{12}/, 'db84-ban2ban2ban2').replace(/("\.\/art\/ui\.json":")[^"]+/, '$1khac');
    if (v2 && f === 'art/ui.json') b = b + '\n';
    if (f !== 'sw.js' && (q.headers.referer || '').endsWith('sw.js')) got.push(f);
    r.writeHead(200, { 'Content-Type': TYPE[f.split('.').pop()] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(b);
  } catch { r.writeHead(404); r.end(); }
});
await new Promise(r => srv.listen(4196, r));
let bad = 0; const check = (t, ok, more = '') => { console.log(`${t}: ${ok ? 'đạt' : 'KHÔNG ĐẠT'} ${more}`); if (!ok) bad++; };
const b = await open(9530), S = '__db84.screen.scene';
const until = async e => { for (let i = 0; i < 100; i++) { try { if (await b.ev(e)) return true; } catch { /* đang tải lại */ } await sleep(200); } return false; };
try {
  await b.go('http://localhost:4196/');
  check('Cài lần đầu, trang được giữ sẵn ngay', await until('!!navigator.serviceWorker.controller'), `${got.length} tệp`);
  const cu = await b.ev('caches.keys()'), full = got.length; got = []; v2 = true;
  await b.ev("__db84.startBattle('level1',false)"); await b.ev('window.__dau=1;navigator.serviceWorker.getRegistration().then(r=>r.update()).then(()=>1)');
  check('Bản mới tải xong thì nằm chờ', await until('navigator.serviceWorker.getRegistration().then(r=>!!r.waiting)'));
  check('Chỉ tải tệp đổi', got.length === 1 && got[0] === 'art/ui.json', `${got.length}/${full} tệp: ${got.slice(0, 4)}`);
  await sleep(1500); check('Đang trong trận: kho cũ còn nguyên, không hỏi, không tải lại trang', await b.ev(`caches.keys().then(k=>k.includes('${cu[0]}')&&window.__dau===1&&${S}.overlay.spec?.card?.title!=='Có bản mới')`));
  await b.ev('__db84.toTitle()'); check('Về màn mở máy thì hỏi cập nhật', await until(`${S}.overlay.spec?.card?.title==='Có bản mới'`));
  await b.ev(`setTimeout(()=>${S}.overlay.btns[0].onTap(),50),1`);
  check('Bấm Cập nhật: tải lại trang, chỉ còn kho mới', await until("!window.__dau&&!!window.__db84&&caches.keys().then(k=>k.length===1&&k[0]==='db84-ban2ban2ban2')"));
  check('Không lỗi trong trang', !b.errs.length, b.errs.slice(0, 3).join(' | '));
} catch (e) { console.log('LỖI', e.message); bad++; }
await b.close(); srv.close(); process.exit(bad ? 1 : 0);
