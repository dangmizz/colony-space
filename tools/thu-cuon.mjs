// Giả lập game đã cài trên iPhone, cầm dọc: trang có bị cuộn khi vuốt không, trôi rồi có tự về không, chạm có còn đúng chỗ không.
// Cần `npm run preview` đang chạy. node tools/thu-cuon.mjs [url]
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const url = process.argv[2] || 'http://localhost:4173/', port = 9390, sleep = ms => new Promise(r => setTimeout(r, ms));
const br = spawn(process.env.TRINH_DUYET || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', [...(process.env.CI ? ['--no-sandbox'] : []), '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), 'db84-'))}`, '--no-first-run', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--disable-background-timer-throttling', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', 'about:blank'], { stdio: 'ignore' });
const han = setTimeout(() => { console.log('quá 60 giây, dừng'); br.kill(); process.exit(1); }, 60000);
let bad = 0, ngu = false; const check = (t, ok, more = '') => { console.log(`${t}: ${ok ? 'đạt' : 'KHÔNG ĐẠT'} ${more}`); if (!ok) bad++; };
try {
  let tg; for (let i = 0; i < 60 && !tg; i++) { try { tg = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page'); } catch { /* chờ */ } if (!tg) await sleep(200); }
  const ws = new WebSocket(tg.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
  let id = 0, n0 = 0; const wait = new Map(); ws.onmessage = m => { const d = JSON.parse(m.data); if (d.method === 'Page.screencastFrame') ws.send(JSON.stringify({ id: 1e6 + n0++, method: 'Page.screencastFrameAck', params: { sessionId: d.params.sessionId } })); wait.get(d.id)?.(d); wait.delete(d.id); };
  const send = (method, params = {}) => new Promise(r => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async e => { const r = (await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true })).result; if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result.value; };
  await send('Page.enable');
  // có người "xem" thì Edge ngầm mới vẽ khung đều, không ngủ giữa chừng
  await send('Page.startScreencast', { format: 'jpeg', quality: 10, maxWidth: 200, maxHeight: 400, everyNthFrame: 1 });
  await send('Emulation.setDeviceMetricsOverride', { width: 393, height: 793, screenWidth: 393, screenHeight: 852, deviceScaleFactor: 1, mobile: true });
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 59, topMax: 59, bottom: 34, bottomMax: 34 } });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: "Object.defineProperty(navigator,'standalone',{value:true})" });
  await send('Page.navigate', { url }); for (let i = 0; i < 100 && !(await ev('!!window.__db84')); i++) await sleep(150);
  await ev("__db84.startBattle('level1',false)"); await sleep(1500);
  const skip = async () => { for (let i = 0; i < 25 && await ev('!!__db84.screen.scene.intro'); i++) { await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 60, y: 420 }] }); await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(200); } };
  await skip(); check('Bỏ qua thoại bằng chạm thật', !await ev('!!__db84.screen.scene.intro')); await sleep(400);
  const top = () => ev("Math.round(document.querySelector('canvas').getBoundingClientRect().top)");
  check('Đúng tình huống iPhone: trang cao hơn khung nhìn', await ev('document.documentElement.scrollHeight>innerHeight'));
  // máy chặn được cử chỉ cuộn ngay từ lúc chạm
  const block = await ev(`(()=>{const c=document.querySelector('canvas'),f=t=>{const e=new Event(t,{bubbles:true,cancelable:true});c.dispatchEvent(e);return e.defaultPrevented};return [f('touchstart'),f('touchmove')]})()`);
  check('Vuốt trên khung game thì trang không nhận cử chỉ cuộn', block.every(Boolean), JSON.stringify(block));
  // iPhone vẫn đẩy trang trôi: phải tự về
  await ev('document.documentElement.style.overflow="visible";document.body.style.overflow="visible";window.scrollTo(0,59)'); await sleep(700);
  check('Trang bị trôi thì tự kéo về', await top() === 0, `lệch ${await top()} điểm`);
  const nhip = () => ev('new Promise(r=>{let n=0;const g=()=>{n++;requestAnimationFrame(g)};requestAnimationFrame(g);setTimeout(()=>r(n),1000)})');
  console.log('Nhịp vẽ trước khi vuốt:', await nhip(), 'khung/giây');
  // ngón tay thật: vuốt dài rồi chạm, game vẫn nhận đủ và trang đứng yên
  // Edge ngầm chỉ trả lời cử chỉ khi vẽ khung kế, có lúc bỏ khung: chờ tối đa 0,25 giây
  const T = (type, x, y) => Promise.race([send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] }), sleep(250)]);
  await ev("(()=>{const g=__db84.screen.scene;window.__n={down:0,move:0,up:0,cancel:0};for(const k of ['down','move','up','cancel']){const o=g[k];g[k]=function(...a){__n[k]++;return o.apply(this,a)}}})()");
  for (let q = 0; q < 3; q++) { await T('touchStart', 200, 600); for (let i = 1; i <= 12; i++) { await T('touchMove', 200, 600 - i * 35); await sleep(12); } await T('touchEnd'); await sleep(120); }
  const n = await ev('__n'); check('Vuốt ba lần: game nhận đủ, không bị ngắt, trang đứng yên', n.down === 3 && n.up === 3 && n.move > 8 && !n.cancel && await top() === 0 && !(await ev('scrollY')), JSON.stringify(n));
  const sau = await nhip(); ngu = sau === 0; console.log('Nhịp vẽ sau khi vuốt:', sau, 'khung/giây');
  await ev("(()=>{const s=__db84.screen.scene;s.sel={k:'none'};s.zoom=1;s.applyCamera?.()})()"); await sleep(200);
  const p = await ev("(()=>{const s=__db84.screen.scene,q=s.worldC.toGlobal({x:s.ctx.slots[3].x,y:s.ctx.slots[3].y});return [q.x,q.y]})()");
  await T('touchStart', ...p); await sleep(40); await T('touchEnd'); await sleep(250); const sel = await ev('__db84.screen.scene.sel.k');
  check('Chạm ô tháp sau khi vuốt thì mở vòng xây', sel !== 'none', sel);
  // khung bị đẩy lệch mà chưa kịp về: chạm phải trúng chỗ mắt thấy
  await ev("document.body.style.transform='translateY(-120px)'");
  const hit = await ev(`(()=>{const S=__db84.screen,c=document.querySelector('canvas'),r=c.getBoundingClientRect(),g=S.scene,o=g.down,q=[];g.down=(i,x,y)=>q.push(x,y);c.dispatchEvent(new PointerEvent('pointerdown',{pointerId:7,clientX:r.left+100,clientY:r.top+400,bubbles:true,cancelable:true}));g.down=o;return q.map(Math.round)})()`);
  check('Khung bị lệch thì chạm vẫn đúng chỗ', hit[0] === 400 && hit[1] === 293, JSON.stringify(hit));
  await ev("document.body.style.transform=''");
} catch (e) { console.log('LỖI', e.message); bad++; }
clearTimeout(han); br.kill();
// Edge ngầm đôi khi ngừng vẽ hẳn (trang trắng cũng bị): lượt đó không tính, chạy lại tối đa 4 lần
const lan = +(process.env.LAN ?? 1);
if (bad && ngu && lan < 4) { console.log('Trình duyệt ngầm ngừng vẽ, chạy lại\n'); const c = spawn(process.execPath, process.argv.slice(1), { stdio: 'inherit', env: { ...process.env, LAN: lan + 1 } }); c.on('exit', q => process.exit(q)); } else process.exit(bad ? 1 : 0);
