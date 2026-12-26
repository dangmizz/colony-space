// Chạy game trong Edge ngầm ở cỡ điện thoại (844×390, 3×): chụp cả luồng 15 phút đầu, hoặc đo khung hình trong trận.
// Cần `npm run preview` đang chạy. node tools/chup-luong.mjs <thư mục ảnh> [luong|man1|ketqua|man2|man3|man4|cap4|bang|banluu|do|hinh|bando|ket|m5…m20] [url]
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const out = process.argv[2], mode = process.argv[3] || 'luong', url = process.argv[4] || 'http://localhost:4173/';
mkdirSync(out, { recursive: true });
const prof = mkdtempSync(join(tmpdir(), 'db84-')), port = { luong: 9341, man1: 9342, ketqua: 9345, banluu: 9346, man2: 9343, do: 9344, man3: 9347, man4: 9348, bang: 9349, cap4: 9350, drone: 9351, hinh: 9352, bando: 9353, day: 9354, saoluu: 9355, tamdung: 9356, bang5: 9371, tran5: 9372, tran5b: 9373, tro: 9374, ket: 9357 }[mode] ?? 9360 + +mode.slice(1); // m5 … m12: từng màn Phase 3
const br = spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, '--no-first-run', '--enable-gpu', '--disable-features=CalculateNativeWinOcclusion', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', ...(mode !== 'do' ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-angle=d3d11']), 'about:blank'], { stdio: 'ignore' });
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
  await send('Emulation.setFocusEmulationEnabled', { enabled: true }); // màn hình máy tắt thì trang vẫn được coi là đang hiện
  await send('Emulation.setDeviceMetricsOverride', { width: +(process.env.RONG ?? 844), height: +(process.env.CAO ?? 390), deviceScaleFactor: mode === 'do' ? 3 : 1.5, // vẽ bằng CPU cho chắc ảnh; riêng phép đo dùng card đồ hoạ thật
    mobile: true });
  // giả lập tai thỏ: TAITHO=59 là iPhone đời mới
  const tai = +(process.env.TAITHO ?? 0); if (tai) await send('Emulation.setSafeAreaInsetsOverride', { insets: { left: tai, right: tai, leftMax: tai, rightMax: tai } });
  await send('Page.navigate', { url });
  for (let i = 0; i < 80 && !(await ev('!!window.__db84')); i++) await sleep(150);
  const skipTalk = async () => { await sleep(1300); for (let i = 0; i < 12 && await ev(`${S}.intro`); i++) { if (await ev(`${S}.overlay.spec?.k==='card'`)) await ev(`${S}.overlay.btns[0].onTap()`); else await tap(400, 340); } };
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
    await ev(`(()=>{const s=${S};s.overlay.close();s.sheet?.c.destroy({children:true});s.sheet=null;s.meta.levels.level1={stars:3,bestLives:20,wins:1};s.meta.levels.level2={stars:2,bestLives:12,wins:1};s.drawLand();s.layout()})()`); await sleep(1500); await shot('ban_do_thang');
    await ev(`${S}.openUpgrades()`); await sleep(300); await shot('nang_cap');
  } else if (mode === 'bang') {
    // cây nâng cấp, chuẩn bị trận, sổ tay, trên bản lưu đã thắng cả chương
    await ev('__db84.toMap()'); await sleep(600);
    await ev(`(()=>{const s=${S};s.panT=-1;for(const [i,id] of ['level1','level2','level3','level4'].entries())s.meta.levels[id]={stars:3-(i%2),bestLives:19,wins:1,diff:1};s.meta.seen.push('enemy.bogi','enemy.chuotmay','enemy.xeui','enemy.maygat','enemy.saumuoi','enemy.ruoiquet');s.meta.cores=9;s.meta.items={bomlanh:2,phao:1};s.meta.loadout=['bomlanh'];s.meta.upgrades=['ongngam','muasi'];s.region=1;s.drawLand();s.layout()})()`); await sleep(900); await shot('ban_do');
    await ev(`${S}.openUpgrades()`); await sleep(300); await shot('nang_cap');
    const nut = i => ev(`${S}.sheetBtns[${i}].onTap()`);
    await nut(2); await sleep(150); await shot('nang_cap_chon'); await ev(`${S}.sheetBtns.at(-1).onTap()`); await sleep(200);
    await ev(`${S}.openLevel('level4')`); await sleep(300); await shot('chuan_bi'); await nut(3); await nut(6); await nut(5); await sleep(200); await shot('chuan_bi_chon'); await nut(ev && 0); await sleep(100);
    await ev(`${S}.openCodex()`); await sleep(300); await shot('so_tay_thap'); await ev(`${S}.sheetBtns.at(-1).onTap()`); await sleep(200); await shot('so_tay_dang'); await nut(1); await sleep(300); await nut(3 + 6); await sleep(300); await shot('so_tay_dich');
  } else if (mode === 'bang5') {
    // Phase 5: chuẩn bị thử thách, Vô Tận, nhật ký, thành tựu trên bản lưu đã thắng cả 20 màn
    await ev(`(()=>{const m=__db84.loadMeta();m.seen.push('map.pan');for(let i=1;i<=20;i++)m.levels['level'+i]={stars:i%4===3?2:3,bestLives:i%3?20:18,wins:1,diff:i%4};m.trials=['level1.red','level1.ration','level2.red','level20.red'];m.logs=['level1','level2','level5','level14'];m.endless={level4:17,level12:23};m.stat={kills:3120,reactions:77,built:140};m.settings.big=${!!process.env.CHU};__db84.saveMeta(m)})()`); await send('Page.reload'); await sleep(500); for (let i = 0; i < 80 && !(await ev('!!window.__db84')); i++) await sleep(150);
    if (process.env.CHU) { await sleep(2200); await shot('mo_may'); await ev(`${S}.btns.find(b=>b.view.position.x===-80).onTap()`); await sleep(400); await shot('cai_dat'); }
    await ev(`__db84.toMap()`);
    await sleep(900); await shot('nhan_thanh_tuu'); await ev(`${S}.overlay.btns[0].onTap()`); await sleep(300); await shot('ca_nuoc');
    await ev(`${S}.goTo(1)`); await sleep(1300); await shot('vung1'); await ev(`${S}.goTo(5)`); await sleep(1300); await shot('vung5');
    const chon = i => ev(`(()=>{const s=${S},b=s.sheetBtns.filter(q=>q.hit().h/s.screen.ui<34&&q.hit().w/s.screen.ui>136&&q.hit().w/s.screen.ui<140);b[${i}].onTap()})()`), dong = () => ev(`(()=>{const s=${S};s.sheet.c.destroy({children:true});s.sheet=null;s.layout()})()`);
    await ev(`${S}.openLevel('level3')`); await sleep(300); await shot('hai_sao'); await dong(); await ev(`${S}.openLevel('level2')`); await sleep(300); await shot('ba_sao'); await chon(1); await sleep(200); await shot('bao_dong_do'); await dong();
    await ev(`${S}.openLevel('level18')`); await sleep(200); await chon(2); await sleep(200); await shot('khau_phan'); await dong();
    await ev(`${S}.openEndless()`); await sleep(300); await shot('vo_tan'); await dong();
    await ev(`${S}.openCodex()`); for (const [i, t] of [[1, 'dich'], [2, 'nhat_ky'], [3, 'thanh_tuu']]) { await ev(`${S}.sheetBtns[${i}].onTap()`); await sleep(250); await shot(t); }
    await ev(`${S}.sheetBtns.at(-1).onTap()`); await sleep(200); await shot('thanh_tuu2');
  } else if (mode === 'tran5' || mode === 'tran5b') {
    // nhặt nhật ký, thử thách và Vô Tận trong trận; TO=1 là chữ lớn + ký hiệu + giảm chớp
    const to = mode === 'tran5b';
    await ev(`(()=>{const m=__db84.loadMeta();m.seen.push('map.pan');for(let i=1;i<=20;i++)m.levels['level'+i]={stars:3,bestLives:19,wins:1,diff:1};for(const e of ['bogi','chuotmay','xeui','ruoiquet','saumuoi','mayhan','maygat','baotu','namno','doiquang','khigai','rebo','robotkhien','cuathep','rancat','dronekhien','cotkhien','menam','cuaxac','maybang','soithep','xetangco','phasong','casau','vebinh','kelai','tau1','tongquan'])m.seen.push('enemy.'+e);if(${to})Object.assign(m.settings,{big:true,marks:true,calm:true});__db84.saveMeta(m)})()`);
    if (to) { await send('Page.reload'); await sleep(500); for (let i = 0; i < 80 && !(await ev('!!window.__db84')); i++) await sleep(150); }
    await ev(`__db84.startBattle('level5', false)`); await sleep(1200); await skipTalk(); await cards();
    await ev(`${S}.pageT=0.2`); await shot('co_manh'); await ev(`(()=>{const s=${S};s.takePage()})()`); await sleep(500); await shot('doc_manh'); await cards();
    if (await ev(`__db84.loadMeta().logs.length`) !== 1) console.log('LỖI: nhặt mảnh không ghi lại');
    await ev(`${S}.paused=true;${S}.showPause()`); await sleep(400); await shot('tam_dung'); await ev(`${S}.overlay.btns[1].onTap()`); await sleep(400); await shot('cai_dat');
    const chay = async (s) => ev(`(()=>{const q=${S};for(let i=0;i<${s}*30&&!q.world.result;i++)q.update(33.4)})()`);
    for (const [lv, md, slots] of [['level12', 'red', 7], ['level9', 'ration', 7], ['level8', 'endless', 8]]) {
      await ev(`__db84.startBattle('${lv}', false, '${md}')`); await sleep(1900); await shot(md + '_vao'); await skipTalk(); await cards();
      for (const [i, t] of ['machinegun', 'laserbeam', 'tesla', 'frozen', 'barrack', 'machinegun', 'tesla', 'drone'].entries()) if (i < slots) await ev(`(()=>{const s=${S};s.world.gold+=2000;for(let k=0;k<1;k++)s.cmd({c:'build',slot:${i},type:s.world.kit?.includes('${t}')?'${t}':(s.world.kit??s.ctx.level.towers)[${i}%3]});s.cmd({c:'upgrade',slot:${i}})})()`);
      const more = await ev(`(()=>{const s=${S};return [s.world.towers.length,s.ctx.level.maxTowers??0]})()`); console.log(md, 'tháp', more.join('/'));
      await ev(`${S}.cmd({c:'callWave'})`); await chay(md === 'ration' ? 14 : 11); await cards(); for (let k = 0; k < 4; k++) { await chay(1.5); await sleep(80); await cards(); } await sleep(300); await shot(md + '_danh');
      if (md === 'red' && !to) { // bỏ dở rồi mở lại từ màn chính: phải đúng thử thách, đúng số tháp
        const cu = await ev(`${S}.world.towers.length`); await ev(`(()=>{const s=${S};s.keep();__db84.toTitle()})()`); await sleep(2600); await shot('tiep_tuc'); await ev(`${S}.btns[1].onTap()`); await sleep(1500);
        if (await ev(`${S}.world.mode+${S}.world.towers.length+${S}.ctx.level.lives`) !== 'red' + cu + '1') console.log('LỖI: mở lại thử thách sai'); await ev(`${S}.overlay.btns[0].onTap()`); await sleep(200);
      }
      if (md === 'endless') { await ev(`(()=>{const s=${S};s.world.wave.started=18;s.world.lives=0;s.finish('lose')})()`); } else await ev(`(()=>{const s=${S};s.world.enemies.length=0;s.world.wave.spawns.length=0;s.finish('win')})()`);
      await sleep(2300); await shot(md + '_xong');
    }
    console.log('Lưu:', await ev(`(()=>{const m=__db84.loadMeta();return JSON.stringify([m.trials,m.endless,m.done.length,m.cores,m.logs])})()`));
  } else if (mode === 'bando') {
    // bản đồ cả nước: mới chơi, giữa chừng, và từng vùng
    await ev(`(()=>{const m=__db84.loadMeta();m.seen.push('map.pan');__db84.saveMeta(m);__db84.toMap()})()`); await sleep(900); await shot('ca_nuoc_moi');
    await ev(`(()=>{const m=__db84.loadMeta();for(let i=1;i<=9;i++)m.levels['level'+i]={stars:3-(i%3===0?1:0),bestLives:19,wins:1,diff:1};__db84.saveMeta(m);__db84.toMap()})()`); await sleep(900); await shot('ca_nuoc_the'); await cards(); await sleep(200); await shot('ca_nuoc');
    await tap(...await ev(`(()=>{const s=${S},m=s.marks.filter(q=>q.far===1&&q.near===0)[1];return [m.c.x,m.c.y]})()`)); await sleep(350); await shot('bay'); await sleep(900); await shot('vung2');
    if (await ev(`${S}.region`) !== 2) console.log('LỖI: chạm vùng 2 không bay tới');
    for (const r of [1, 3, 4, 5]) { await ev(`${S}.goTo(${r})`); await sleep(1200); await shot(`vung${r}`); }
    await ev(`${S}.goTo(3)`); await sleep(2200); await tap(...await ev(`(()=>{const s=${S},m=s.marks.find(q=>q.level==='level10');return [m.c.x+80,m.c.y-6]})()`)); await sleep(500); await shot('mo_man10');
    if (!await ev(`!!${S}.sheet`)) console.log('LỖI: chạm màn 10 không mở bảng');
    await ev(`__db84.backup.jumpTo(20);__db84.toMap()`); await sleep(900); await cards(); await ev(`${S}.goTo(5)`); await sleep(2200); await ev(`${S}.openLevel('level20')`); await sleep(500); await shot('mo_man20');
  } else if (mode === 'day') {
    // mọi thẻ dạy cơ chế, mỗi thẻ ba thời điểm; tự bước đồng hồ cho khỏi chờ
    const L = JSON.parse(await ev(`JSON.stringify(__db84.lessons)`));
    await ev(`__db84.startBattle('level5', false)`); await sleep(1200); await skipTalk();
    await ev('__db84.art.need(__db84.art.all)'); 
    for (const id of Object.values(L).flat()) { await ev(`__db84.app.ticker.stop();${S}.simpleCard('${id}')`); for (const [i, n] of [[0, 45], [1, 45], [2, 75]]) { await ev(`(()=>{for(let i=0;i<${n};i++)${S}.overlay.update(0.033);__db84.app.render()})()`); await shot(id + i); } }
  } else if (mode === 'saoluu') {
    // sao lưu và nhảy màn: tự chép sau trận, xoá sạch rồi cứu lại, mã, nhảy màn
    await ev(`(()=>{const m=__db84.loadMeta();for(let i=1;i<=6;i++)m.levels['level'+i]={stars:3,bestLives:19,wins:1,diff:1};__db84.saveMeta(m)})()`); await ev(`__db84.backup.autoCopy('thử')`); await sleep(400);
    await ev('__db84.toTitle()'); await sleep(1500); await shot('mo_may');
    await tap(...await ev(`(()=>{const b=${S}.btns.find(b=>b.view.children.some(c=>c.text==='Cài đặt'));const p=b.view.getGlobalPosition();return [p.x,p.y]})()`)); await sleep(700); await shot('cai_dat'); await tap(...await ev(`(()=>{const b=${S}.overlay.btns.find(b=>b.view.children.some(c=>c.text==='Bản lưu'));const p=b.view.getGlobalPosition();return [p.x,p.y]})()`)); await sleep(700); await shot('bang_sao_luu'); await ev(`document.querySelector('.modal button:last-of-type')?.click()`); await sleep(300);
    const ma = await ev(`__db84.save.exportFull(__db84.loadMeta(),null)`); await ev(`localStorage.clear()`); console.log('Xoá sạch rồi nạp mã:', await ev(`__db84.backup.restore(${JSON.stringify(ma)})`), await ev(`Object.keys(__db84.loadMeta().levels).length`), 'màn');
    await ev(`localStorage.clear()`); await send('Page.navigate', { url: url + '?lai' }); await sleep(1500); for (let i = 0; i < 60 && !(await ev('!!window.__db84')); i++) await sleep(200); await sleep(800);
    console.log('Mất bản lưu rồi mở lại, tự cứu:', await ev(`Object.keys(__db84.loadMeta().levels).length`), 'màn'); await shot('tu_cuu');
    await ev(`__db84.backup.jumpTo(12)`); await ev('__db84.toTitle()'); await sleep(900); console.log('Nhảy tới màn 12, số màn đã mở qua:', await ev(`Object.keys(__db84.loadMeta().levels).length`)); await shot('sau_nhay');
    await ev(`${S}.askJump?.()`); await sleep(500); await shot('hoi_nhay');
  } else if (mode === 'tamdung') {
    await ev(`__db84.startBattle('level12', false)`); await sleep(1500); await skipTalk(); await sleep(300); await tap(await ev('innerWidth') - 32 - tai, 31); await sleep(600); await shot('tam_dung');
    await send('Emulation.setDeviceMetricsOverride', { width: 393, height: 852, deviceScaleFactor: 1.5, mobile: true }); await sleep(900); await shot('cam_doc'); await ev(`${S}.lessons(false,()=>{})`); await sleep(1500); await shot('cam_doc_day'); await ev('__db84.toTitle()'); await sleep(1400); await shot('cam_doc_mo_may');
  } else if (mode === 'hinh') {
    // bảng hình: ba tháp mới đủ cấp, mọi địch và hero mới
    await ev(`__db84.startBattle('level9', false)`); await sleep(1500); await skipTalk();
    await ev('__db84.art.need(__db84.art.all)'); 
    await ev(`(()=>{const b=${S},A=__db84.app,Art=__db84.art,C=b.worldC.constructor;A.ticker.stop();b.root.visible=false;const G=window.__g=new C();A.stage.addChild(G);
      const bg=Art.picture('man_9');bg.width=2400;bg.height=1320;bg.position.set(-500,-450);G.addChild(bg);window.__x=[];
      window.__dat=(a,x,y,k)=>{const r=a.root??a;r.scale.set(k);r.position.set(x,y);G.addChild(r);if(a.update)__x.push(a);return a};
      window.__xoa=()=>{while(G.children.length>1)G.removeChildAt(1);__x.length=0};window.__chay=(n,dt=0.03)=>{for(let i=0;i<n;i++)for(const a of __x)a.update(dt);A.render()}})()`);
    await ev(`(()=>{const Art=__db84.art;['laserbeam','shockwave','tesla'].forEach((t,j)=>[[1],[2],[3],[4,'a'],[4,'b']].forEach(([l,f],i)=>{const a=__dat(Art.tower(t,l,f??''),80+i*165,112+j*125,1.25);a.aim=[0.4,1.57,3.14,-1.57,-0.6][i]}));__chay(30)})()`); await sleep(200); await shot('thap');
    await ev(`(()=>{const Art=__db84.art;__xoa();['baotu','namno','doiquang','khigai','rebo','robotkhien','cuathep','rancat','dronekhien','cotkhien'].forEach((t,i)=>[0,1].forEach(h=>{const a=__dat(Art.actor('enemy.'+t),52+(i%5)*168+h*82,(i<5?120:310)+(/doi|dronek/.test(t)?50:0),1.9);a.moving=true;a.lx=a.root.x;a.turn?.(!!h)}));__chay(3);__x.forEach((a,i)=>i%2&&a.turn?.(true));__chay(1,0.001)})()`); await sleep(200); await shot('dich');
    await ev(`(()=>{const Art=__db84.art;__xoa();['han','loi','ven'].forEach((t,j)=>[0,1,2,3,4,5].forEach(i=>{const a=__dat(Art.actor('hero.'+t),70+i*142,128+j*122,2.1);a.moving=i===1||i===2||i===4;if(i>=3)a.look?.(10,-20);else a.look?.(10,10);a.__i=i}));for(let q=0;q<12;q++){__x.forEach(a=>{if(a.__i===2||a.__i===4){a.root.x+=1.6;a.root.y+=a.__i===4?-0.8:0.8}});__chay(1)}__x.forEach(a=>{if(a.__i%3===2&&a.__i!==2||a.__i===0){}if(a.__i===5||a.__i===1)a.attack()});__chay(3);})()`); await sleep(200); await shot('hero');
    await ev(`(()=>{const Art=__db84.art;__xoa();[['menam',0],['menam',1],['cuaxac',0],['cuaxac',1],['cuaxac',2]].forEach(([t,h],i)=>{const a=__dat(Art.actor('enemy.'+t),110+i*165,i%2?330:190,1.35);a.moving=true;if(h===2)a.setBoss(0,true);a.__h=h});__chay(3);__x.forEach(a=>a.__h===1&&a.turn?.(true));__chay(1,0.001)})()`); await sleep(200); await shot('boss');
  } else if (/^m\d+$/.test(mode)) {
    const id = 'level' + mode.slice(1), T9 = ['tesla', 'frozen', 'machinegun', 'shockwave', 'laserbeam', 'drone', 'lasergun', 'barrack'];
    const lv = +mode.slice(1), doi = lv >= 17 ? ['quang', 'chap'] : ['quang', 'an'];
    if (lv >= 14) await ev(`(()=>{__db84.backup.jumpTo(${lv});const m=__db84.loadMeta();m.team=${JSON.stringify(doi)};__db84.saveMeta(m)})()`);
    await ev(`__db84.startBattle('${id}', false)`); await sleep(1600); await shot('thoai'); await skipTalk(); await sleep(500); await shot('dau_tran');
    const nk = await ev(`${S}.ctx.slots.findIndex((_,i)=>${S}.ctx.level.slots[i].lock)`); if (nk >= 0) { const p = await ev(`${S}.ctx.slots[${nk}]`); await world(p.x, p.y); await sleep(250); await shot('o_khoa'); await ev(`${S}.sel={k:'none'}`); }
    await ev('__db84.art.need(__db84.art.all)'); // xây đủ tám tháp, kể cả tháp ngoài bộ đang mang
    await ev(`(()=>{const b=${S};b.world.gold=99999;b.world.kit=null;for(const k of ['enemy.','reaction.'])b.meta.seen.push(...['bogi','chuotmay','xeui','ruoiquet','saumuoi','mayhan','baotu','namno','doiquang','khigai','rebo','robotkhien','cuathep','rancat','dronekhien','cotkhien','menam','cuaxac','maybang','soithep','xetangco','phasong','casau','vebinh','ongnano','kelai','tau1','tongquan','shatter','crack','conduct','overload'].map(x=>k+x));b.ctx.slots.forEach((_,i)=>{if(b.ctx.level.slots[i].lock)b.cmd({c:'unlock',slot:i})})})()`); await sleep(300);
    const cs = await ev(`(()=>{const L=${S}.ctx.level;return {gate:L.gates?.at[0],lamp:L.lamps?.[0],crane:!!L.crane,n:L.slots.length,tw:L.towers,boss:!!L.boss,waves:L.waves.length,st:L.stages?.length??0,rail:!!L.rail,rain:!!L.rain}})()`);
    if (cs.st) { await ev(`${S}.world.map.stage=${cs.st}`); await sleep(500); await cards(); await sleep(900); await shot('mo_mat_tran'); }
    if (cs.gate) { await world(cs.gate.x, cs.gate.y); await sleep(250); await shot('cong'); await ev(`${S}.tapRing('act')`); await sleep(500); }
    if (cs.lamp) { await world(cs.lamp.x, cs.lamp.y - 20); await sleep(250); await shot('den'); await ev(`${S}.tapRing('act')`); await sleep(700); await shot('den_sang'); }
    if (cs.crane) { await ev(`${S}.cmd({c:'crane'})`); await sleep(400); await shot('cau'); }
    const slots = [...Array(cs.n).keys()], ty = slots.map(i => T9.filter(t => cs.tw.includes(t))[i % cs.tw.length]);
    await ev(`${JSON.stringify(ty)}.forEach((t,i)=>${S}.cmd({c:'build',slot:i,type:t}))`); await sleep(900); for (let i = 0; i < 3; i++) await ev(`${JSON.stringify(ty)}.forEach((t,i)=>${S}.cmd({c:'upgrade',slot:i,form:'ab'[(i>>3)%2^${mode === 'm11' || mode === 'm8' ? 1 : 0}]}))`);
    await sleep(900);
    await ev(`(()=>{const b=${S},w=b.world;w.wave.started=${cs.waves - 2};b.cmd({c:'callWave'});w.lives=999;let n=0;const T=[...new Set(b.ctx.level.waves.flat().map(g=>g.enemy))].filter(e=>!b.ctx.enemies[e].boss);w.wave.spawns.length=0;for(let i=0;i<22;i++)w.wave.spawns.push({at:0,type:T[i%T.length],path:i%b.ctx.paths.length})})()`); await sleep(300); await cards();
    await ev(`(()=>{const w=${S}.world;w.enemies.forEach((e,i)=>{e.hp=e.maxHp=5000;e.dist=170+i*24})})()`);
    if (cs.rain) { await ev(`${S}.world.map.rain=true`); await sleep(900); }
    for (let i = 0; i < 3; i++) { await sleep(650); await shot('danh' + i); await cards(); }
    if (cs.rail) { await ev(`${S}.world.map.railAt=${S}.world.time+4.05`); await sleep(1500); await cards(); await sleep(900); await shot('bao_tau'); await until(`${S}.live.carT>=0`, 8); await sleep(200); await shot('tau_qua'); }
    if (lv >= 14) { await ev(`(()=>{const w=${S}.world;w.heroes.forEach(h=>{h.hp=h.maxHp;h.respawnAt=0;h.ultAt=0});const q=w.heroes.find(h=>h.type==='quang'),e=w.enemies[0];${S}.cmd({c:'ult',hero:q.id,x:(e?.x??400),y:(e?.y??200)});const c=w.heroes.find(h=>h.type==='chap');if(c)${S}.cmd({c:'ult',hero:c.id,x:400,y:200})})()`); await sleep(160); await shot('tuyet_chieu'); }
    if (cs.boss) {
      await ev(`(()=>{const b=${S},w=b.world;w.enemies.length=0;w.wave.spawns.length=0;w.wave.started=${cs.waves - 1};w.wave.phase='idle';b.cmd({c:'callWave'})})()`); await sleep(400); await cards(); await until(`${S}.world.enemies.some(e=>e.boss)`, 6);
      await ev(`(()=>{const w=${S}.world;let e=w.enemies.find(e=>e.boss);if(!e){w.wave.spawns.forEach(s=>s.at=0)}})()`); await sleep(500);
      await ev(`(()=>{const w=${S}.world,e=w.enemies.find(e=>e.boss);if(!e)return;e.dist=430;e.boss.nextSalt=0;e.boss.nextReap=w.time+1.2})()`); await sleep(900); await shot('boss'); await cards(); await sleep(1200); await shot('boss2');
      if (mode === 'm20') for (const [i, q] of [[1, 0.6], [2, 0.3]]) { await ev(`(()=>{const w=${S}.world,e=w.enemies.find(e=>e.boss);w.aid=[1,2,3,4];e.shield=0;e.hp=e.maxHp*${q}})()`); await sleep(900); await shot('giai_doan' + i); await sleep(600); for (let n = 0; n < 8 && await ev(`${S}.overlay.active`); n++) { await tap(400, 340); await sleep(350); } await sleep(3200); await shot('giai_doan' + i + 'b'); }
    }
    const h = await ev(`(()=>{const w=${S}.world;return w.heroes.map(h=>h.id)})()`); await ev(`${S}.world.heroes.forEach(h=>h.ultAt=0)`);
    await ev(`${S}.sel={k:'tower',slot:0,armed:null}`); await sleep(200); await shot('vong_thap'); await ev(`${S}.sel={k:'none'}`);
    await ev(`(()=>{const b=${S};b.world.towers.length=0;b.sel={k:'slot',slot:0,armed:null}})()`); await sleep(300); await shot('vong_xay'); await ev(`(()=>{const b=${S};b.world.kit=null;b.finish('win')})()`); await sleep(3800); await shot('thang');
  } else if (mode === 'ket') {
    // hai cái kết: chưa đủ sao, rồi đủ 9 sao mọi vùng
    for (const [ten, sao] of [['do', 1], ['song', 3]]) {
      await ev(`(()=>{const m=__db84.loadMeta();for(let i=1;i<=20;i++)m.levels['level'+i]={stars:${sao},bestLives:20,wins:1,diff:1};__db84.saveMeta(m);__db84.toMap({levelId:'level20',won:true,stars:${sao},firstWin:false,prevStars:3})})()`); await sleep(1500);
      for (let i = 0; i < 4; i++) { await sleep(400); await ev(`${S}.tapEmpty()`); await sleep(400); await shot(ten + i); await ev(`${S}.tapEmpty()`); }
      await sleep(1800); await shot(ten + '_bando');
    }
  } else if (mode === 'banluu') {
    // bản lưu Phase 1 thật: trận dở có Tháp Pháo, mã phiên bản 2
    await ev(`(()=>{const s=${S};__db84.startBattle('level2',false);})()`); await until(`!!${S}.world?.wave`); await sleep(400);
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
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1.5, mobile: true }); await sleep(900); await shot('cam_doc'); await ev(`__db84.startBattle('level2', false)`); await skipTalk(); await sleep(400); await shot('cam_doc_tran');
    await send('Emulation.setDeviceMetricsOverride', { width: 1024, height: 768, deviceScaleFactor: 1, mobile: true }); await sleep(900); await shot('may_bang');
  } else {
    const L = mode === 'man1' || mode === 'ketqua' ? 'level1' : { man3: 'level3', man4: 'level4', cap4: 'level4', do: process.env.MAN ?? 'level4' }[mode] ?? 'level2';
    if (mode === 'do') await ev(`(()=>{const s=${S};})()`);
    await ev(`__db84.startBattle('${L}', false)`);
    await sleep(1600); if (mode !== 'do') await shot('thoai'); await skipTalk(); await sleep(300); if (mode !== 'do') await shot('dau_tran');
    if (mode === 'drone') {
      // dừng đồng hồ của game rồi tự bước từng khung, để bắt đúng lúc cả đội drone đang bay
      await ev(`(()=>{const b=${S};b.meta.seen.push('enemy.bogi');b.tip=null;b.world.gold=9000;b.cmd({c:'build',slot:1,type:'drone'});b.cmd({c:'build',slot:5,type:'drone'})})()`); await sleep(900);
      await ev(`(()=>{const b=${S},w=b.world;for(let i=0;i<2;i++)b.cmd({c:'upgrade',slot:1});b.cmd({c:'callWave'});for(let i=0;i<7;i++)w.wave.spawns.push({at:0,type:'bogi',path:i%2});__db84.screen.app.ticker.stop();for(let i=0;i<8;i++)b.update(33);w.enemies.forEach((e,i)=>{e.hp=e.maxHp=400;e.dist=300+i*28})})()`);
      for (let i = 0; i < 8; i++) { await ev(`(()=>{const b=${S};for(let i=0;i<9;i++)b.update(33);__db84.screen.app.render()})()`); await shot(`bay${i}`); }
      await ev(`(()=>{const b=${S};b.zoom=1.6;b.camX=0;b.camY=999;b.applyCamera();b.update(33);__db84.screen.app.render()})()`); await shot('phong_to_goc');
    } else if (mode === 'man1') {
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
      await ev(`${S}.world.gold=9000;${S}.meta.seen.push('reaction.crack','reaction.shatter')`);
      const MOI = { man3: [[0, 'frozen'], [1, 'lasergun'], [2, 'machinegun'], [3, 'lasergun'], [4, 'frozen'], [5, 'drone'], [8, 'barrack']], man4: [[0, 'lasergun'], [2, 'frozen'], [3, 'machinegun'], [5, 'lasergun'], [6, 'drone'], [7, 'frozen'], [4, 'barrack']] }[mode];
      if (mode === 'cap4') {
        await ev(`${S}.world.gold=99999;${S}.world.items=['bomlanh','phao','khientram']`);
        for (const [s, t] of [[0, 'lasergun'], [1, 'machinegun'], [2, 'frozen'], [3, 'machinegun'], [4, 'barrack'], [5, 'lasergun'], [6, 'drone'], [7, 'frozen'], [8, 'drone']]) await build(s, t); await sleep(900);
        for (let i = 0; i < 2; i++) for (let s = 0; s < 9; s++) await ev(`${S}.cmd({c:'upgrade',slot:${s}})`); await sleep(900); await shot('cap3');
        await ev(`${S}.sel={k:'tower',slot:2,armed:null}`); await sleep(200); await shot('vong_dang'); await ev(`${S}.tapRing('form.a')`); await sleep(200); await shot('chon_dang'); await ev(`${S}.tapRing('form.a')`); await sleep(250); await shot('len_dang');
        for (let s = 0; s < 9; s++) await ev(`${S}.cmd({c:'upgrade',slot:${s},form:'${'abaaababb'[s]}'})`); await ev(`${S}.sel={k:'none'}`); await sleep(900);
        for (const q of [1, 7]) { await ev(`${S}.sel={k:'tower',slot:${q},armed:null}`); await sleep(200); await shot('vong_sat_mep' + q); } await ev(`${S}.sel={k:'tower',slot:4,armed:null}`); await sleep(200); await shot('vong_ky_nang'); await ev(`${S}.tapRing('skill.0')`); await sleep(200); await shot('chon_ky_nang'); await ev(`${S}.tapRing('skill.0')`); await sleep(200); await ev(`${S}.sel={k:'none'}`);
        await ev(`(()=>{const w=${S}.world;w.wave.started=5;${S}.cmd({c:'callWave'});for(let i=0;i<24;i++)w.wave.spawns.push({at:0,type:['bogi','xeui','ruoiquet'][i%3],path:i%2});setTimeout(()=>{for(const e of w.enemies){e.hp=e.maxHp=3000;e.dist=180+Math.random()*600}},250)})()`); await sleep(900); await cards(); await sleep(700); await cards(); await sleep(600); await shot('danh'); await cards();
        await ev(`${S}.world.heroes.forEach(h=>h.ultAt=0);${S}.sel={k:'ult',id:${S}.world.heroes[0].id}`); await sleep(200); await shot('ngam_tuong_lua');
        await ev(`${S}.sel={k:'none'};${S}.cmd({c:'ult',hero:${S}.world.heroes[0].id,x:420,y:316})`); await sleep(500); await shot('tuong_lua');
        await ev(`${S}.cmd({c:'ult',hero:${S}.world.heroes[1].id,x:490,y:209})`); await sleep(500); await shot('ve_tinh'); await sleep(900);
        const bao = await ev(`${S}.world.heroes[2]?.id??0`); if (bao) { await ev(`${S}.cmd({c:'ult',hero:${bao},x:490,y:140})`); await sleep(800); await shot('trut_het'); }
        await ev(`${S}.tapItem('bomlanh')`); await sleep(200); await shot('vat_pham'); await ev(`${S}.tapItem('bomlanh')`); await sleep(500); await shot('bom_lanh'); await ev(`${S}.cmd({c:'item',id:'phao',x:300,y:255})`); await sleep(150); await shot('phao');
      } else if (MOI) {
        await world(...(mode === 'man3' ? [400, 173] : [300, 165])); await sleep(200); await shot('vong_5_thap'); await ev(`${S}.tapRing('lasergun')`); await sleep(200); await shot('chon_laser'); await ev(`${S}.sel={k:'none'}`);
        for (const [s, t] of MOI) await build(s, t); await sleep(900); await shot('du_thap');
        const goi = async () => { await ev(`${S}.world.wave.countdown=0.1;${S}.cmd({c:'callWave'})`); await sleep(400); await cards(); };
        await goi(); await sleep(2500); await shot('dot1');
        await ev(`(()=>{const w=${S}.world;w.enemies.length=0;w.wave.spawns.length=0;w.wave.started=${mode === 'man3' ? 4 : 5};w.lives=20})()`); await sleep(600);
        await goi(); await sleep(mode === 'man3' ? 3500 : 1200); await shot('dot_giua'); await cards(); await sleep(1500); await shot('dot_giua2');
        for (const [s] of MOI) await ev(`${S}.cmd({c:'upgrade',slot:${s}})`); if (mode === 'man4') for (const [s] of MOI) await ev(`${S}.cmd({c:'upgrade',slot:${s}})`);
        await sleep(1200); await shot('nang_cap');
        if (mode === 'man3') { await ev(`(()=>{const w=${S}.world;for(const e of w.enemies)e.dist=430})()`); await sleep(100); await ev(`${S}.cmd({c:'turbine'})`); await sleep(250); await shot('tuabin1'); await sleep(200); await shot('tuabin2'); await ev(`${S}.reactionCard('crack')`); await sleep(1700); await shot('the_nut_giap'); await ev(`${S}.overlay.close()`); }
        else {
          await ev(`(()=>{const w=${S}.world;w.enemies.length=0;w.wave.spawns.length=0;w.wave.started=9})()`); await sleep(600); await goi(); await sleep(500);
          await ev(`(()=>{const e=${S}.world.enemies.find(e=>e.boss);e.dist=401;e.boss.nextReap=${S}.world.time+0.5})()`); await sleep(1500); await shot('boss_lay_da'); await sleep(1100); await shot('boss_lay_da2');
          await ev(`${S}.tapLive(${S}.world.enemies.find(e=>e.boss).x,${S}.world.enemies.find(e=>e.boss).y-20)`); await sleep(250); await shot('ket_luoi'); await ev(`${S}.world.enemies.find(e=>e.boss).boss.nextSalt=0`); await sleep(5200); await shot('phun_muoi');
          await ev(`${S}.world.enemies.find(e=>e.boss).hp=1`); await sleep(500); await shot('boss_no');
        }
      } else {
      for (const [s, t] of [[0, 'machinegun'], [1, 'drone'], [2, 'machinegun'], [3, 'frozen'], [4, 'frozen'], [5, 'drone'], [6, 'barrack'], [7, 'machinegun']]) await build(s, t);
      await sleep(900); if (mode !== 'do') await shot('du_thap'); else { await build(8, 'lasergun'); await ev(`${S}.world.gold=99999`); for (let i = 0; i < 3; i++) for (let s = 0; s < 9; s++) await ev(`${S}.cmd({c:'upgrade',slot:${s},form:'${'ab'[s % 2]}'})`); }
      if (mode === 'man2') {
        await ev(`${S}.cmd({c:'callWave'})`); await sleep(300); await cards();
        for (let i = 0; i < 5; i++) { await sleep(1100); await shot(`danh_${i}`); await cards(); }
        await world(330, 165); await sleep(200); await shot('vong_drone'); await ev(`${S}.sel={k:'none'}`); await ev(`${S}.sel={k:'tower',slot:1,armed:null}`); await sleep(100); await ev(`${S}.tapRing('upgrade')`); await sleep(200); await shot('sap_nang_cap'); await ev(`${S}.sel={k:'none'}`); 
        for (const s of [1, 3, 5, 6]) await ev(`${S}.cmd({c:'upgrade',slot:${s}})`); await ev(`${S}.sel={k:'none'}`); await sleep(1200); await shot('cap2');
        for (let w = 0; w < 4; w++) { await until(`${S}.world.wave.phase!=='running'||${S}.overlay.active`, 25); await cards(); await ev(`${S}.cmd({c:'callWave'})`); await sleep(500); await cards(); await sleep(2500); await shot(`dot${w + 2}`); }
        await ev(`${S}.reactionCard()`); await sleep(1300); await shot('the_phan_ung'); await ev(`${S}.overlay.close()`);
      } else {
        // nhồi 80 địch máu trâu quanh hai đường rồi đo
        await ev(`(()=>{const b=${S};b.cmd({c:'callWave'});b.meta.seen.push(...['bogi','chuotmay','xeui','ruoiquet','saumuoi','mayhan','rancat','cotkhien','robotkhien','cuathep','dronekhien'].map(t=>'enemy.'+t),'reaction.conduct','reaction.overload','reaction.crack','sand','spore','enemy.bogi','enemy.chuotmay','enemy.xeui','reaction.shatter','barge');})()`); await sleep(400); await cards();
        await ev(`(()=>{const w=${S}.world,T=['bogi','chuotmay','xeui'];w.lives=1e6;for(let i=0;i<80;i++)w.wave.spawns.unshift({at:0,type:T[i%3],path:i%2});setTimeout(()=>{for(const e of w.enemies){e.hp=e.maxHp=9000;e.dist=120+Math.random()*700}},300)})()`);
        const gl = await ev(`(()=>{const c=document.createElement('canvas').getContext('webgl2');const e=c&&c.getExtension('WEBGL_debug_renderer_info');return e?c.getParameter(e.UNMASKED_RENDERER_WEBGL):'không rõ'})()`);
        console.log('Card đồ hoạ:', gl, '· canvas', await ev("document.querySelector('canvas').width+'x'+document.querySelector('canvas').height"));
        const fps = async t => { const r = await ev(`new Promise(r=>{const f=[];let l=performance.now();const g=n=>{f.push(n-l);l=n;if(f.length<300&&f.reduce((a,b)=>a+b,0)<6000)requestAnimationFrame(g);else{f.sort((a,b)=>a-b);const s=f.reduce((a,b)=>a+b,0);r({tb:1000*f.length/s,cham:1000/f[Math.floor(f.length*.95)],dich:${S}.world.enemies.length,hat:${S}.bits.count})}};requestAnimationFrame(g);setTimeout(()=>r({tb:f.length/8,cham:0,dich:-1,hat:f.length}),8000)})`); console.log(`${t.padEnd(28)} (cấp ${await ev(`${S}.world.towers.map(t=>t.level).join('')`)}) ${r.tb.toFixed(0)} khung/giây, chậm nhất 5%: ${r.cham.toFixed(0)}, ${r.dich} địch, ${r.hat} hạt`); };
        await sleep(1500);
        // thời gian CPU mỗi khung, ít bị nhiễu hơn đếm khung hình
        console.log('CPU mỗi khung (ms): tính, vẽ =', await ev(`(()=>{const b=${S},A=__db84.screen.app,U=[],V=[];A.ticker.stop();for(let i=0;i<240;i++){const t=performance.now();b.update(16.7);const m=performance.now();A.render();U.push(m-t);V.push(performance.now()-m)}A.ticker.start();const q=a=>a.sort((x,y)=>x-y)[120].toFixed(2);return q(U)+', '+q(V)+' ('+b.world.enemies.length+' địch)'})()`));
        await fps('9 tháp cấp 4, đông địch');
        await send('Emulation.setCPUThrottlingRate', { rate: 4 }); await sleep(500); await fps('CPU chậm 4 lần');
      }
      }
    }
  }
  console.log(errs.length ? 'LỖI:\n' + [...new Set(errs)].join('\n').slice(0, 3000) : `${mode}: không có lỗi trong trang.`);
} catch (e) { console.log('Hỏng:', e.message, errs.slice(0, 5).join('\n')); }
finally { clearTimeout(han); ws?.close(); br.kill(); await sleep(300); try { rmSync(prof, { recursive: true, force: true }); } catch { /* Edge còn giữ tệp */ } }
