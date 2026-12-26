// Kiểm tra chơi khi tắt mạng: mở game trong Edge/Chrome chạy ngầm, chờ service worker giữ tệp,
// rồi ngắt mạng, tải lại và xem game còn lên không. Cần `npm run preview` đang chạy.
// node tools/offline-check.mjs [url] [đường-dẫn-trình-duyệt]
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const url = process.argv[2] || 'http://localhost:4173/';
const exe = process.argv[3] || process.env.TRINH_DUYET || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const prof = mkdtempSync(join(tmpdir(), 'db84-'));
const port = 9333 + (+(process.argv[2]?.match(/:(\d+)/)?.[1] ?? 0) % 100); // mỗi địa chỉ một cổng, để chạy song song không giành nhau trình duyệt
const br = spawn(exe, [...(process.env.CI ? ['--no-sandbox'] : []), '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let targets;
for (let i = 0; i < 40; i++) { try { targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); break; } catch { await sleep(250); } }
const page = targets.find(t => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise(r => ws.onopen = r);
let id = 0; const wait = new Map();
ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); } };
const send = (method, params = {}) => new Promise(r => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async expr => (await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })).result.result.value;

// chờ game lên, tối đa 20 giây: máy chậm không phải là hỏng
const up = async () => { await sleep(500); for (let i = 0; i < 100; i++) { try { if (await ev('!!window.__db84')) return; } catch { /* đang tải */ } await sleep(200); } };
await send('Network.enable');
await send('Page.navigate', { url });
await up();
const sw = await ev(`(async()=>{const r=await Promise.race([navigator.serviceWorker.ready,new Promise(x=>setTimeout(()=>x({active:null}),40000))]); await new Promise(x=>setTimeout(x,1500)); const ks=await caches.keys(); const n=ks.length?(await (await caches.open(ks[0])).keys()).length:0; return {state:r.active&&r.active.state, cache:ks[0], files:n}})()`);
console.log('Lúc có mạng:', JSON.stringify(sw));
await send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
await send('Page.reload', { ignoreCache: false });
await up();
const off = await ev(`({canvas: !!document.querySelector('canvas'), scene: !!(window.__db84 && window.__db84.screen.scene), title: document.title, online: navigator.onLine})`);
console.log('Sau khi ngắt mạng và tải lại:', JSON.stringify(off));
// vào trận khi tắt mạng
const inBattle = await ev(`(async()=>{const s=window.__db84.screen; await window.__db84.startBattle('level1', false); const b=s.scene; for(let i=0;i<60;i++) b.update(33); return {battle: !!b.world, time: b.world.time.toFixed(1)}})()`);
console.log('Vào trận khi tắt mạng:', JSON.stringify(inBattle));
ws.close(); br.kill();
await sleep(500);
try { rmSync(prof, { recursive: true, force: true }); } catch {}
process.exit(off && off.scene && inBattle && inBattle.battle ? 0 : 1);
