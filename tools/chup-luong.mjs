// Chạy game trong Edge ngầm ở cỡ điện thoại (844×390, 3×): chụp cả luồng 15 phút đầu, hoặc đo khung hình trong trận.
// Cần `npm run preview` đang chạy. node tools/chup-luong.mjs <thư mục ảnh> [luong|man1|ketqua|man2|banluu|do] [url]
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const out = process.argv[2], mode = process.argv[3] || 'luong', url = process.argv[4] || 'http://localhost:4173/';
mkdirSync(out, { recursive: true });
const prof = mkdtempSync(join(tmpdir(), 'db84-')), port = { luong: 9341, man1: 9342, ketqua: 9345, banluu: 9346, man2: 9343, do: 9344 }[mode];
const br = spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, '--no-first-run', '--enable-gpu', ...(mode !== 'do' ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-angle=d3d11']), 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ws; const errs = [];
const han = setTimeout(() => { console.log(mode, 'quá 100 giây, dừng.', errs.slice(0, 5).join('\n')); br.kill(); process.exit(1); }, 100000);
try {
  let targets;
  for (let i = 0; i < 60; i++) { try { targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); break; } catch { await sleep(200); } }
  ws = new WebSocket(targets.find(t => t.type === 'page').webSocketDebuggerUrl);
  await new Promise(r => ws.onopen = r);
  let id = 0; const wait = new Map();
  ws.onmessage = m => {
    const d = JSON.parse(m.data);
    if (d.id && wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); }
    if (d.method === 'Runtime.exceptionThrown') errs.push(d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text);
    if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errs.push(d.params.args.map(a => a.value ?? a.description).join(' '));
  };
  const send = (method, params = {}) => new Promise(r => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async e => { const r = (await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true })).result; if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result.value; };
  let n = 0;
  // Edge ngầm đôi khi không trả ảnh: chờ 6 giây rồi chụp lại
  const shot = async t => {
    for (let i = 0; i < 3; i++) {
      const r = await Promise.race([send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true }), sleep(6000)]);
      if (r?.result?.data) { writeFileSync(join(out, `${mode}_${String(++n).padStart(2, '0')}_${t}.png`), Buffer.from(r.result.data, 'base64')); return; }
      console.log('chụp lại', t, await Promise.race([ev('__db84.screen.scene.time'), sleep(3000).then(() => 'trang không trả lời')]));
    }
  };
  const tap = async (x, y) => { for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 }); await sleep(120); };
  const S = '__db84.screen.scene';
  const world = async (x, y) => { const p = await ev(`(()=>{const c=${S}.worldC;return {x:c.x+${x}*c.scale.x,y:c.y+${y}*c.scale.x}})()`); await tap(p.x, p.y); };
  const nhanh = process.env.TU === 'bando';
  await send('Runtime.enable'); await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: mode === 'do' ? 3 : 1.5, // vẽ bằng CPU cho chắc ảnh; riêng phép đo dùng card đồ hoạ thật
    mobile: true });
  await send('Page.navigate', { url });
  for (let i = 0; i < 80 && !(await ev('!!window.__db84')); i++) await sleep(150);
  const skipTalk = async () => { await sleep(1300); for (let i = 0; i < 12 && await ev(`${S}.intro`); i++) await tap(400, 340); };
  const until = async (cond, max = 30) => { for (let i = 0; i < max * 5; i++) { if (await ev(cond)) return true; await sleep(200); } return false; };
  const cards = async () => { for (let i = 0; i < 5 && await ev(`${S}.overlay.active`); i++) { await tap(420, 330); await sleep(150); } };
  const build = (slot, type) => ev(`${S}.cmd({c:'build',slot:${slot},type:'${type}'})`);
  if (mode === 'luong') {
    await sleep(2500);
    if (nhanh) await ev('__db84.toMap()'); else {
    await shot('mo_may');
    await tap(222, 238); await sleep(400);
    for (let i = 0; i < 4; i++) { await tap(300, 200); await sleep(1500); await shot(`truyen${i}`); await tap(300, 200); await sleep(150); }
    }
    await sleep(700); await shot('ban_do_bac'); for (let i = 0; i < 40 && await ev(`${S}.panT>=0`); i++) await sleep(250); await sleep(900); await shot('ban_do_nam');
    await ev(`${S}.openLevel('level1')`); await sleep(500); await shot('the_vao_tran');
    await ev(`(()=>{const m={v:0};const k=Object.keys(localStorage);return k.join()})()`).then(k => console.log('Khoá lưu:', k));
    await ev(`(()=>{const s=${S};s.overlay.close();s.meta.levels.level1={stars:3,bestLives:20,wins:1};s.meta.levels.level2={stars:2,bestLives:12,wins:1};s.drawLand();s.revealTo=520;s.layout()})()`); await sleep(1500); await shot('ban_do_thang');
    await ev(`${S}.openUpgrades()`); await sleep(300); await shot('nang_cap');
  } else if (mode === 'banluu') {
    // bản lưu Phase 1 thật: trận dở có Tháp Pháo, mã phiên bản 2
    await ev(`(()=>{const s=${S};__db84.startBattle('level2',false);})()`); await sleep(600);
    await ev(`(()=>{const b=${S};b.world.gold=900;b.cmd({c:'build',slot:1,type:'drone'});b.cmd({c:'build',slot:3,type:'machinegun'});})()`); await sleep(300);
    await ev(`(()=>{const w=JSON.parse(JSON.stringify(${S}.world));w.v=2;w.events=[];for(const t of w.towers)if(t.type==='drone')t.type='cannon';w.wave.started=2;
      const sum=s=>{let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return(h>>>0).toString(36)};
      const put=(k,d)=>{const j=JSON.stringify(d);window.__cu=window.__cu||[];window.__cu.push([k,'{"seq":999,"sum":"'+sum(j)+'","data":'+j+'}'])};
      put('db84.battle.A',{v:2,savedAt:1,world:w});put('db84.meta.A',{v:2,plays:3,wins:1,bestLives:18,settings:{speed:1,music:true,sfx:true},seenIntro:true,levels:{level1:{stars:3,bestLives:18,wins:1}},upgrades:['ongngam'],seen:['enemy.bogi','tower.cannon']});
      __db84.toTitle();setTimeout(()=>{localStorage.clear();for(const [k,v] of window.__cu)localStorage.setItem(k,v);},300)})()`); await sleep(900);
    const giu = await ev('JSON.stringify(window.__cu)');
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `if(!sessionStorage.x){sessionStorage.x=1;localStorage.clear();for(const [k,v] of ${giu})localStorage.setItem(k,v)}` });
    await send('Page.navigate', { url: url + '?cu' }); await sleep(1500); for (let i = 0; i < 40 && !(await ev('!!window.__db84')); i++) await sleep(200);
    await sleep(1500); await shot('mo_may_co_tran_do');
    await ev(`__db84.startBattle('level2', true)`); await sleep(1500); await shot('tran_cu');
    console.log('Trận Phase 1 mở lại:', await ev(`JSON.stringify({v:${S}.world.v,thap:${S}.world.towers.map(t=>t.type),dot:${S}.world.wave.started,sao:${S}.meta.levels.level1.stars,nangcap:${S}.meta.upgrades})`));
    await tap(810, 32); await sleep(500); await shot('tam_dung');
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1.5, mobile: true }); await sleep(900); await shot('cam_doc');
    await send('Emulation.setDeviceMetricsOverride', { width: 1024, height: 768, deviceScaleFactor: 1, mobile: true }); await sleep(900); await shot('may_bang');
  } else {
    const L = mode === 'man1' || mode === 'ketqua' ? 'level1' : 'level2';
    if (mode === 'do') await ev(`(()=>{const s=${S};})()`);
    await ev(`__db84.startBattle('${L}', false)`);
    await sleep(1600); if (mode !== 'do') await shot('thoai'); await skipTalk(); await sleep(300); if (mode !== 'do') await shot('dau_tran');
    if (mode === 'man1') {
      await world(439, 214); await sleep(200); await shot('vong_xay'); await ev(`${S}.tapRing('machinegun')`); await sleep(200); await shot('vong_xac_nhan');
      await ev(`${S}.tapRing('machinegun')`); await sleep(170); await shot('dang_roi');
      await ev(`${S}.world.gold=2000`); await build(4, 'barrack'); await build(1, 'machinegun'); await sleep(900);
      await ev(`${S}.sel={k:'wave'}`); await sleep(200); await shot('goi_dot');
      await ev(`${S}.sel={k:'none'}; ${S}.cmd({c:'callWave'})`); await sleep(400); await shot('the_dich'); await cards();
      await ev(`${S}.speed=2`); await sleep(4500); await shot('danh_1');
      await ev(`${S}.cmd({c:'moveHero',hero:1,x:470,y:290})`); await sleep(600); await shot('an_di'); await sleep(1500);
      await world(439, 214); await sleep(200); await shot('vong_thap'); await ev(`${S}.sel={k:'none'};${S}.cmd({c:'upgrade',slot:3})`); await sleep(230); await shot('nang_cap');
      for (let w = 0; w < 5; w++) { await until(`${S}.world.wave.phase!=='running'||${S}.overlay.active`, 30); await cards(); if (await ev(`!!${S}.world.result`)) break; if (w === 2) { await ev(`${S}.cmd({c:'drop',x:350,y:234})`); await sleep(120); await shot('tha_du'); } await ev(`${S}.cmd({c:'callWave'})`); await sleep(400); if (w === 4) await shot('the_xe_ui'); await cards(); await sleep(2200); await shot(`dot${w + 2}`); }
    } else if (mode === 'ketqua') {
      await ev(`(()=>{const w=${S}.world;w.wave.phase='finished';w.wave.started=7;w.enemies.length=0;w.wave.spawns.length=0})()`);
      await until(`${S}.world.result`, 25); await sleep(4200); await shot('ket_qua');
      await ev(`${S}.resultTap(0)`); await sleep(400); await ev(`${S}.overlay.btns[0].onTap()`); await sleep(2000); await shot('mo_khoa_drone'); await tap(420, 330); await sleep(1700); await shot('mo_khoa_frozen'); await tap(420, 330); await sleep(700); await shot('mo_khoa_vy');
    } else {
      await ev(`${S}.world.gold=5000`);
      for (const [s, t] of [[0, 'machinegun'], [1, 'drone'], [2, 'machinegun'], [3, 'frozen'], [4, 'frozen'], [5, 'drone'], [6, 'barrack'], [7, 'machinegun']]) await build(s, t);
      await sleep(900); if (mode !== 'do') await shot('du_thap');
      if (mode === 'man2') {
        await ev(`${S}.cmd({c:'callWave'})`); await sleep(300); await cards();
        for (let i = 0; i < 5; i++) { await sleep(1100); await shot(`danh_${i}`); await cards(); }
        await world(330, 165); await sleep(200); await shot('vong_drone'); await ev(`${S}.sel={k:'slot',slot:0,armed:null}`); 
        for (const s of [1, 3, 5, 6]) await ev(`${S}.cmd({c:'upgrade',slot:${s}})`); await ev(`${S}.sel={k:'none'}`); await sleep(1200); await shot('cap2');
        for (let w = 0; w < 4; w++) { await until(`${S}.world.wave.phase!=='running'||${S}.overlay.active`, 25); await cards(); await ev(`${S}.cmd({c:'callWave'})`); await sleep(500); await cards(); await sleep(2500); await shot(`dot${w + 2}`); }
        await ev(`${S}.reactionCard()`); await sleep(1300); await shot('the_phan_ung'); await ev(`${S}.overlay.close()`);
      } else {
        // nhồi 80 địch máu trâu quanh hai đường rồi đo
        await ev(`(()=>{const b=${S};b.cmd({c:'callWave'});b.meta.seen.push('enemy.bogi','enemy.chuotmay','enemy.xeui','reaction.shatter','barge');})()`); await sleep(400); await cards();
        await ev(`(()=>{const w=${S}.world,T=['bogi','chuotmay','xeui'];w.lives=1e6;for(let i=0;i<80;i++)w.wave.spawns.unshift({at:0,type:T[i%3],path:i%2});setTimeout(()=>{for(const e of w.enemies){e.hp=e.maxHp=9000;e.dist=20+Math.random()*700}},300)})()`);
        const gl = await ev(`(()=>{const c=document.createElement('canvas').getContext('webgl2');const e=c&&c.getExtension('WEBGL_debug_renderer_info');return e?c.getParameter(e.UNMASKED_RENDERER_WEBGL):'không rõ'})()`);
        console.log('Card đồ hoạ:', gl, '· canvas', await ev("document.querySelector('canvas').width+'x'+document.querySelector('canvas').height"));
        const fps = async t => { const r = await ev(`new Promise(r=>{const f=[];let l=performance.now();const g=n=>{f.push(n-l);l=n;if(f.length<300&&f.reduce((a,b)=>a+b,0)<6000)requestAnimationFrame(g);else{f.sort((a,b)=>a-b);const s=f.reduce((a,b)=>a+b,0);r({tb:1000*f.length/s,cham:1000/f[Math.floor(f.length*.95)],dich:${S}.world.enemies.length,hat:${S}.bits.count})}};requestAnimationFrame(g)})`); console.log(`${t.padEnd(28)} ${r.tb.toFixed(0)} khung/giây, chậm nhất 5%: ${r.cham.toFixed(0)}, ${r.dich} địch, ${r.hat} hạt`); };
        await sleep(1500); await fps('8 tháp, đông địch');
        await send('Emulation.setCPUThrottlingRate', { rate: 4 }); await sleep(500); await fps('CPU chậm 4 lần');
      }
    }
  }
  console.log(errs.length ? 'LỖI:\n' + [...new Set(errs)].join('\n').slice(0, 3000) : `${mode}: không có lỗi trong trang.`);
} catch (e) { console.log('Hỏng:', e.message, errs.slice(0, 5).join('\n')); }
finally { clearTimeout(han); ws?.close(); br.kill(); await sleep(300); try { rmSync(prof, { recursive: true, force: true }); } catch { /* Edge còn giữ tệp */ } }
