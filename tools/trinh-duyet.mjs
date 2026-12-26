// Mở một trình duyệt chạy ngầm và điều khiển nó, dùng chung cho các bài thử. Đổi trình duyệt bằng biến TRINH_DUYET.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const sleep = ms => new Promise(r => setTimeout(r, ms));
/** nhip: mili giây giữa hai khung vẽ giả, để trình duyệt ngầm không tự ngủ. */
export async function open(port, { width = 852, height = 393, scale = 2, nhip = 12 } = {}) {
  const prof = mkdtempSync(join(tmpdir(), 'db84-'));
  const br = spawn(process.env.TRINH_DUYET || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', ['--headless=new', ...(process.env.CI ? ['--no-sandbox'] : []), `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, '--no-first-run', '--autoplay-policy=no-user-gesture-required', '--mute-audio', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', 'about:blank'], { stdio: 'ignore' });
  let tg; for (let i = 0; i < 100 && !tg; i++) { try { tg = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page'); } catch { /* chờ */ } if (!tg) await sleep(200); }
  const ws = new WebSocket(tg.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
  const errs = [], wait = new Map(); let id = 0;
  ws.onmessage = m => {
    const d = JSON.parse(m.data);
    if (d.id) { wait.get(d.id)?.(d); wait.delete(d.id); }
    if (d.method === 'Runtime.exceptionThrown') errs.push(d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text);
    if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errs.push(d.params.args.map(a => a.value ?? a.description).join(' '));
  };
  const send = (method, params = {}) => new Promise(r => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async e => { const r = (await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true })).result; if (!r || r.exceptionDetails) throw new Error(r?.exceptionDetails.exception?.description ?? 'trang đã đổi'); return r.result.value; };
  await send('Runtime.enable'); await send('Page.enable'); await send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: true });
  if (nhip) await send('Page.addScriptToEvaluateOnNewDocument', { source: `window.requestAnimationFrame=cb=>setTimeout(()=>cb(performance.now()),${nhip});window.cancelAnimationFrame=clearTimeout` });
  const ready = async () => { for (let i = 0; i < 200; i++) { try { if (await ev('!!window.__db84')) return; } catch { /* đang tải */ } await sleep(150); } throw new Error('game không mở được'); };
  return { send, ev, errs, ready, go: async url => { await send('Page.navigate', { url }); await ready(); }, close: async () => { ws.close(); br.kill(); await sleep(400); try { rmSync(prof, { recursive: true, force: true }); } catch { /* còn khoá thì thôi */ } } };
}
