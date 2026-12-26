// Thử phần nền trong trình duyệt thật: độ nét không tự tụt, ảnh trong trận dưới 150 MB và đủ cho mọi địch, tắt tiếng khi rời game, báo khi lưu hỏng.
// Cần `npm run preview` đang chạy bản vừa build. node tools/thu-nen.mjs [url]
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { open, sleep } from './trinh-duyet.mjs';
const url = process.argv[2] || 'http://localhost:4173/', MAX = 150;
let bad = 0; const check = (t, ok, more = '') => { console.log(`${t}: ${ok ? 'đạt' : 'KHÔNG ĐẠT'} ${more}`); if (!ok) bad++; };
const han = setTimeout(() => { console.log('quá 5 phút, dừng'); process.exit(1); }, 300000);
const S = '__db84.screen.scene', RES = '__db84.app.renderer.resolution';
const play = `(()=>{const s=${S};s.overlay.close();s.intro=false;s.paused=false})()`;
const all20 = "(()=>{const m=__db84.loadMeta();for(let i=1;i<=20;i++)m.levels['level'+i]={stars:3,bestLives:20,wins:1,diff:1};";

async function net(port, name, body) {
  const b = await open(port, { width: 640, height: 300 });
  try { await b.go(url); await b.ev("__db84.startBattle('level1',false)"); await sleep(1200); const r = await body(b); check(name, r === 2, `×${r}`); } finally { await b.close(); }
}
const sharp = async () => { await Promise.all([
  net(9501, 'Tạm dừng 10 giây rồi chơi tiếp, hình vẫn nét', async b => { await b.ev(play); await sleep(2000); await b.ev(`${S}.pauseAndSave()`); await sleep(10000); await b.ev(play); await sleep(2500); return b.ev(RES); }),
  net(9502, 'Đọc thoại 10 giây, hình vẫn nét', async b => { await sleep(10000); return b.ev(RES); }),
  net(9503, 'Bật Tiết kiệm pin, chơi 10 giây, hình vẫn nét', async b => {
    await b.ev("(()=>{const m=__db84.loadMeta();m.settings.eco=true;__db84.saveMeta(m);setTimeout(()=>location.reload(),50)})()"); await sleep(1000); await b.ready();
    await b.ev("__db84.startBattle('level1',false)"); await sleep(1200); await b.ev(play); await sleep(10000); return b.ev(RES);
  }),
]); };

// mỗi màn: mở như người chơi, xây kín tháp trong bộ đang mang, gọi hết đợt, tua một phút; thiếu ảnh là có lỗi trong trang
async function levels(port, jobs) {
  const b = await open(port, { scale: 1 }), out = [];
  try {
    await b.go(url);
    for (const [lv, mode, diff, fresh] of jobs) {
      await b.ev(`${all20}m.difficulty=${diff};m.team=['quang','chap'];m.kit=['machinegun','frozen','laserbeam','lasergun','barrack'];if(${!!fresh}){m.levels={};for(let i=1;i<${lv};i++)m.levels['level'+i]={stars:3,bestLives:20,wins:1,diff:1}}m.seen=[];__db84.saveMeta(m)})()`);
      await b.ev(`__db84.app.ticker.stop();__db84.startBattle('level${lv}',false${mode ? `,'${mode}'` : ''})`); await sleep(1100);
      // đi hết thẻ dạy, rồi mới đánh
      await b.ev(`(async()=>{const s=${S};for(let i=0;i<60&&s.intro;i++){s.overlay.update(.1);if(s.overlay.spec?.k==='card')s.overlay.btns[0].onTap();else if(s.overlay.active)s.overlay.tap(300,300);await new Promise(r=>setTimeout(r,30))}})()`);
      out.push(await b.ev(`(async()=>{const s=${S},w=s.world,L=s.ctx.level,ty=w.kit??L.towers,T=new Set();if(s.intro)return{lv:${lv},err:'kẹt ở thoại'};w.lives=1e9;w.gold=1e9;
        L.slots.forEach((_,i)=>s.cmd({c:'build',slot:i,type:ty[i%ty.length]}));let top=0,f=0;
        for(let k=0;k<1500&&!w.result;k++){if(k%30===0&&w.wave.started<L.waves.length)s.cmd({c:'callWave'});w.lives=1e9;s.freeze=0;s.update(66);for(const e of w.enemies)T.add(e.type);if(s.overlay.active)s.overlay.close();s.paused=false;if(k%200===0){await new Promise(r=>setTimeout(r,1));__db84.app.render()}top=Math.max(top,__db84.art.megabytes)}
        return{lv:${lv},mode:'${mode ?? ''}',mb:Math.round(top),foes:T.size,waves:w.wave.started}})()`));
      const n = b.errs.splice(0); if (n.length) { out.at(-1).err = [...new Set(n)].slice(0, 3).join(' | ').slice(0, 300); }
    }
  } catch (e) { out.push({ err: e.message }); } finally { await b.close(); }
  return out;
}
const L = (from, step) => Array.from({ length: 20 }, (_, i) => i + 1).filter(i => (i - from) % step === 0);
async function memory() {
  const N = 6, res = (await Promise.all(Array.from({ length: N }, (_, k) => levels(9511 + k, [...L(k + 1, N).map(i => [i, null, 3, true]), ...[[[12, 'endless', 1]], [[5, 'red', 1]], [[4, 'endless', 1]], [[20, 'endless', 1]], [[9, 'ration', 1], [20, null, 3]], [[2, null, 3], [3, null, 3], [4, null, 3]]][k]])))).flat();
  const main = res.filter(r => !r.mode && r.mb), rest = res.filter(r => r.mode);
  console.log('MB từng màn, độ khó cao nhất, lần đầu vào:', main.sort((a, b) => a.lv - b.lv).map(r => `${r.lv}:${r.mb}`).join(' '));
  console.log('Chế độ khác:', rest.map(r => `${r.mode} ${r.lv}: ${r.mb} MB, ${r.foes} loại địch`).join(' · '));
  check('Đủ ảnh cho mọi địch, tháp, thẻ dạy; không lỗi trong trang', res.length === 29 && res.every(r => !r.err), res.filter(r => r.err).map(r => `màn ${r.lv}${r.mode ?? ''}: ${r.err}`).join('\n'));
  check(`Ảnh trong trận dưới ${MAX} MB ở cả 20 màn`, main.length === 24 && main.every(r => r.mb < MAX), `cao nhất ${Math.max(...main.map(r => r.mb))} MB`);
}

/** Mạng chập chờn lúc vào màn: hụt một lần thì tự qua, hụt mãi thì hiện nút Thử lại và bấm là vào được. */
async function flaky() {
  // máy chủ riêng cố tình trả lỗi cho một tấm ảnh; không có sw.js để ảnh luôn đi qua mạng
  let fail = 0, n = 0; const TYPE = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', webp: 'image/webp' };
  const srv = createServer((q, r) => {
    const f = q.url.split('?')[0].slice(1) || 'index.html';
    if (f === 'sw.js' || (f === 'art/sungmay.webp' && fail > 0)) { if (f !== 'sw.js') { fail--; n++; } r.writeHead(503); return r.end(); }
    try { const d = readFileSync('dist/' + f); r.writeHead(200, { 'Content-Type': TYPE[f.split('.').pop()] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(d); } catch { r.writeHead(404); r.end(); }
  }); await new Promise(r => srv.listen(4197, r));
  const b = await open(9521);
  try {
    await b.go('http://localhost:4197/');
    const there = lv => b.ev(`${S}.world?.levelId==='${lv}'&&__db84.art.ready(['sungmay'])`), card = () => b.ev("!!document.querySelector('.modal .primary')");
    fail = 1; await b.ev("__db84.startBattle('level1',false)"); check('Ảnh tải hụt một lần: tự tải lại, vào được trận', await there('level1') && n === 1);
    await b.ev('__db84.toMap()'); await sleep(500); fail = 99; await b.ev("__db84.startBattle('level1',false)"); const c = await card(), stay = await b.ev(`!${S}.world?.levelId`);
    fail = 0; await b.ev("document.querySelector('.modal .primary').click()"); for (let i = 0; i < 30 && !await there('level1'); i++) await sleep(200);
    check('Tải hụt mãi: ở lại bản đồ, có nút Thử lại, bấm là vào được', c && stay && await there('level1') && !await card() && !b.errs.length, `hụt ${n} lần ` + b.errs.slice(0, 2).join(' | '));
  } catch (e) { check('Mạng chập chờn', false, e.message); } finally { await b.close(); srv.close(); }
}

async function rest() {
  const b = await open(9520);
  try {
    await b.go(url); await b.ev(`${all20}m.seen=['map.pan',...['bogi','xeui','tongquan','menam','tau1'].map(e=>'enemy.'+e)];__db84.saveMeta(m)})();__db84.toMap()`); await sleep(1500);
    await b.ev('__db84.audio.unlock()'); await sleep(400); const st = () => b.ev('__db84.audio.ctx.state'), hide = v => b.ev(`Object.defineProperty(document,'hidden',{value:${v},configurable:true});document.dispatchEvent(new Event('visibilitychange'))`);
    const to = async q => { for (let i = 0; i < 25 && await st() !== q; i++) await sleep(200); return st(); };
    const a = await to('running'); await hide(true); const c = await to('suspended'); await hide(false); const d = await to('running');
    check('Rời game ở bản đồ thì tắt tiếng, quay lại thì có tiếng', a === 'running' && c === 'suspended' && d === 'running', `${a} → ${c} → ${d}`);
    await b.ev("window.__cu=Storage.prototype.setItem;Storage.prototype.setItem=()=>{throw new Error('đầy')};__db84.saveMeta(__db84.loadMeta())"); const vis = "!document.getElementById('loi-luu').hidden", v1 = await b.ev(vis);
    await b.ev('Storage.prototype.setItem=__cu;__db84.saveMeta(__db84.loadMeta())'); check('Lưu hỏng thì báo, lưu lại được thì tắt báo', v1 && !await b.ev(vis));
    // sổ tay: lật Tháp, Địch rồi đóng; ảnh phải nạp đủ rồi trả lại
    const PICS = `(()=>{let n=0;const go=c=>{if(c.texture?.frame&&c.texture.source.pixelWidth>=1000&&c.texture.width<c.texture.source.pixelWidth)n++;c.children.forEach(go)};go(${S}.sheet.c);return n})()`, pics = [];
    const mb = () => b.ev('Math.round(__db84.art.megabytes)'), m0 = await mb(), seen = [];
    for (const f of [`${S}.openCodex()`, `${S}.sheetBtns[1].onTap()`, `${S}.sheetBtns[0].onTap()`]) { await b.ev(f); await sleep(1500); seen.push(await mb()); pics.push(await b.ev(PICS)); }
    await b.ev(`${S}.sheetBtns[4].onTap()`); await sleep(500); check('Sổ tay nạp ảnh theo trang, đóng thì trả lại', await mb() === m0 && seen.every(n => n > m0) && pics.every(n => n >= 5), `${m0} → ${seen.join(' → ')} → ${await mb()} MB, ${pics.join('/')} hình`);
    // rời trận lúc đang chờ bảng kết quả và thoại
    await b.ev("__db84.startBattle('level1',false)"); await b.ev('__db84.toMap()'); await sleep(1500); await b.ev("__db84.startBattle('level1',false)"); await sleep(1300); await b.ev(`(()=>{const s=${S};s.overlay.close();s.intro=false;s.finish('win')})()`); await b.ev('__db84.toMap()'); await sleep(2000);
    check('Rời trận giữa chừng không sinh lỗi', !b.errs.length, b.errs.slice(0, 3).join(' | '));
  } finally { await b.close(); }
}
await Promise.all([sharp(), rest(), flaky()]); // bài đo nhịp vẽ chạy trước, lúc máy còn rảnh
await memory();
clearTimeout(han); console.log(bad ? 'CÓ BÀI KHÔNG ĐẠT' : 'Mọi bài đều đạt.'); process.exit(bad ? 1 : 0);
