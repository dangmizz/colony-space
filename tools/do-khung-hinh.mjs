// Đo số khung hình và chụp các trạng thái của màn thử 1A ở cỡ điện thoại, bằng Edge chạy ngầm.
// Cần `npm run preview` đang chạy. node tools/do-khung-hinh.mjs [thư mục ảnh] [url] [do|chup]
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const out = process.argv[2] || join(tmpdir(), 'db84-anh');
const url = process.argv[3] || 'http://localhost:5173/thu-1a.html';
const mode = process.argv[4] || 'tat-ca';
mkdirSync(out, { recursive: true });
const exe = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const prof = mkdtempSync(join(tmpdir(), 'db84-'));
const port = mode === 'do' ? 9334 : 9335;
const br = spawn(exe, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, '--no-first-run', '--enable-gpu', '--use-angle=d3d11', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ws;
try {
  let targets;
  for (let i = 0; i < 40; i++) { try { targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); break; } catch { await sleep(250); } }
  ws = new WebSocket(targets.find(t => t.type === 'page').webSocketDebuggerUrl);
  await new Promise(r => ws.onopen = r);
  let id = 0; const wait = new Map(), errs = [];
  ws.onmessage = m => {
    const d = JSON.parse(m.data);
    if (d.id && wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); }
    if (d.method === 'Runtime.exceptionThrown') errs.push(d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text);
    if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errs.push(d.params.args.map(a => a.value ?? a.description).join(' '));
  };
  const send = (method, params = {}) => new Promise(r => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async expr => { const r = (await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })).result; if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result.value; };
  const shot = async (n, clip) => writeFileSync(join(out, `${n}.png`), Buffer.from((await send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip: { scale: 1, ...clip } } : {}) })).result.data, 'base64'));
  await send('Runtime.enable'); await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 3, mobile: true });
  await send('Page.navigate', { url });
  for (let i = 0; i < 40 && !(await ev('!!window.__lab')); i++) await sleep(250);
  const gl = await ev(`(()=>{const c=document.createElement('canvas').getContext('webgl2');const e=c&&c.getExtension('WEBGL_debug_renderer_info');return e?c.getParameter(e.UNMASKED_RENDERER_WEBGL):'không rõ'})()`);
  const tap = t => ev(`[...document.querySelectorAll('#nut button')].find(b=>b.textContent.startsWith(${JSON.stringify(t)})).click()`);
  const stat = () => ev('__lab.stats()');
  const line = (n, s) => console.log(`${n.padEnd(34)} ${s.fps.toFixed(0)} khung/giây, chậm nhất 5%: ${s.low.toFixed(0)}, ${s.foes} địch, ${s.bits} hạt`);
  if (mode !== 'chup') {
    console.log('Card đồ hoạ:', gl, '· canvas', await ev("document.querySelector('canvas').width+'x'+document.querySelector('canvas').height"));
    await tap('Hiệu ứng'); await tap('Hiệu ứng'); await tap('Hiệu ứng'); // về "cao", tắt tự hạ mức
    await tap('Cấp 3'); await sleep(6000); line('Cấp 3, địch thường', await stat());
    await tap('80 địch'); await sleep(7000); line('Cấp 3, 80 địch', await stat());
    await send('Emulation.setCPUThrottlingRate', { rate: 4 }); await sleep(6000); line('80 địch, CPU chậm 4 lần', await stat());
    await send('Emulation.setCPUThrottlingRate', { rate: 1 });
  }
  if (mode !== 'do') {
    await send('Page.navigate', { url }); await sleep(400); for (let i = 0; i < 40 && !(await ev('!!window.__lab')); i++) await sleep(100);
    const box = { x: 322, y: 80, width: 200, height: 180 };
    await sleep(130); await shot('1_roi', box);
    await sleep(6500); await shot('2_toan_canh_c1');
    await tap('Cấp 2'); await sleep(140); await shot('3_nang_cap', box); await sleep(3500); await shot('4_c2', box);
    await tap('Cấp 3'); await sleep(8000); await shot('5_c3_nong', box); await shot('5_toan_canh_c3');
    await tap('Đường sáng'); await sleep(300); await shot('6_duong_vua'); await tap('Đường vừa');
    await tap('Tắt điện'); await sleep(900); await shot('7_tat', box); await tap('Tắt điện');
    await tap('Tháo'); await sleep(200); await shot('8_thao', box);
    if (mode === 'chup') { // cầm dọc, và trận thật với hình mới
      await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 3, mobile: true }); await sleep(500); await shot('9_cam_doc');
      await send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 3, mobile: true });
    }
    // ngắm đủ vòng, từng cấp
    for (const l of [1, 3]) {
      await sleep(700); await ev(`__lab.test.level(${l})`); await sleep(l === 1 ? 900 : 900);
      for (let a = 0; a < 360; a += 30) { await ev(`__lab.test.aim(${a} * Math.PI / 180)`); await sleep(a ? 230 : 600); await shot(`ngam_c${l}_${String(a).padStart(3, '0')}`, { x: 352, y: 95, width: 140, height: 130 }); }
    }
  }
  console.log(errs.length ? 'Lỗi:\n' + errs.join('\n') : 'Không có lỗi trong trang.');
} finally { ws?.close(); br.kill(); await sleep(400); try { rmSync(prof, { recursive: true, force: true }); } catch { /* Edge còn giữ tệp */ } }
