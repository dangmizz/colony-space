// Đo máy: ghi nhịp khung hình trong trận để biết máy thật có giật hay chậm dần vì nóng không.
// Chỉ nằm trên máy này (khoá `db84.do`), không vào bản lưu, không gửi đi đâu. Tắt thì không tốn gì.

import { UPDATE_PRIORITY, type Application } from 'pixi.js';
import { quality } from '../art/sprite/fx';

declare const __APP_VERSION__: string;
const KEY = 'db84.do';
/** Mốc số địch để gộp nhóm. */
const CROWD = [0, 20, 40, 60];
const LEVELS = { cao: 'cao', vua: 'vừa', thap: 'thấp' } as const;

interface Minute { n: number; ms: number }
interface Run { name: string; at: number; ver: string; view: string; eco: boolean; ms: number; n: number; cpu: number; hist: number[]; jank: number; worst: number; crowd: { n: number; ms: number; cpu: number }[]; peak: number; minutes: Minute[]; res: number; from: string; to: string }

class Perf {
  on = false;
  run: Run | null = null;
  last: Run | null = null;
  /** Số đo một giây gần nhất, cho dòng chữ nhỏ trong trận. */
  live = '';
  private app: Application | null = null;
  private t0 = 0; private prev = 0; private cpu = 0; private fresh = false; private foes = -1;
  private sec = { ms: 0, n: 0, cpu: 0 };

  attach(app: Application) {
    this.app = app;
    try { const o = JSON.parse(localStorage.getItem(KEY) ?? '{}'); this.on = o.on === true; this.last = o.last?.crowd && o.last.minutes ? o.last : null; } catch { /* hỏng thì đo lại */ }
    app.ticker.add(() => this.begin(), undefined, UPDATE_PRIORITY.HIGH);
    app.ticker.add(() => this.end(), undefined, UPDATE_PRIORITY.UTILITY); // sau khi PixiJS vẽ xong
  }
  flip() { this.on = !this.on; this.run = null; this.live = ''; this.write(); }

  private start(name: string, eco: boolean) {
    this.run = { name, at: Date.now(), ver: __APP_VERSION__, view: `${window.innerWidth}×${window.innerHeight} ×${+(window.devicePixelRatio || 1).toFixed(2)}`, eco, ms: 0, n: 0, cpu: 0, hist: new Array(101).fill(0), jank: 0, worst: 0, crowd: CROWD.map(() => ({ n: 0, ms: 0, cpu: 0 })), peak: 0, minutes: [], res: 0, from: quality.level, to: quality.level };
    this.sec = { ms: 0, n: 0, cpu: 0 };
  }
  /** Trận gọi mỗi khung lúc đang chạy thật; tạm dừng hay mở thẻ thì không gọi nên không tính. */
  frame(foes: number, name: string, eco: boolean) { if (!this.on || !this.app) return; if (!this.run) this.start(name, eco); this.foes = foes; }
  /** Giữ kết quả; trận đo dưới 20 giây thì bỏ. */
  save() { if (this.run && this.run.ms >= 20000) { this.run.to = quality.level; this.run.res = this.app!.renderer.resolution; this.last = this.run; this.write(); } }
  stop() { this.save(); this.run = null; this.live = ''; }

  private write() { try { localStorage.setItem(KEY, JSON.stringify({ on: this.on, last: this.last })); } catch { /* hết chỗ thì thôi */ } }
  private begin() { this.t0 = performance.now(); this.foes = -1; }
  private end() {
    const r = this.run, now = performance.now();
    if (!r || this.foes < 0) { this.fresh = false; return; }
    const ms = this.t0 - this.prev, cpu = this.cpu; // khoảng cách tới khung trước, và thời gian máy tính khung trước
    this.prev = this.t0; this.cpu = now - this.t0;
    if (!this.fresh) { this.fresh = true; return; }
    if (ms > 1000) return; // vừa quay lại từ ứng dụng khác
    r.ms += ms; r.n++; r.cpu += cpu; r.hist[Math.min(100, Math.round(ms))]++;
    if (ms > 50) r.jank++;
    r.worst = Math.max(r.worst, ms); r.peak = Math.max(r.peak, this.foes);
    let g = CROWD.length - 1; while (this.foes < CROWD[g]) g--;
    const c = r.crowd[g]; c.n++; c.ms += ms; c.cpu += cpu;
    const m = (r.minutes[Math.floor(r.ms / 60000)] ??= { n: 0, ms: 0 }); m.n++; m.ms += ms;
    const s = this.sec; s.ms += ms; s.n++; s.cpu += cpu;
    if (s.ms >= 1000) { this.live = `${Math.round(1000 * s.n / s.ms)} khung/giây · ${(s.cpu / s.n).toFixed(1)} ms · ${this.foes} địch · hiệu ứng ${LEVELS[quality.level]}`; this.sec = { ms: 0, n: 0, cpu: 0 }; }
  }

  /** Bản đọc được, vừa một ảnh chụp màn hình. */
  report(): string {
    const r = this.last; if (!r) return '';
    const fps = (o: { n: number; ms: number }) => Math.round(1000 * o.n / Math.max(1, o.ms)), d = new Date(r.at), two = (n: number) => `${n}`.padStart(2, '0');
    let left = r.n * 0.05, i = 100; while (i > 1 && (left -= r.hist[i]) > 0) i--;
    const lv = (q: string) => LEVELS[q as keyof typeof LEVELS] ?? q, mins = r.minutes.filter(m => m && m.ms > 10000);
    return [
      `${r.name} · ${d.getDate()}/${d.getMonth() + 1} ${two(d.getHours())}:${two(d.getMinutes())} · bản ${r.ver}`,
      `Màn hình ${r.view}, vẽ ×${+r.res.toFixed(2)} · hiệu ứng ${lv(r.from)}${r.to !== r.from ? ` → ${lv(r.to)}` : ''}${r.eco ? ' · đang bật Tiết kiệm pin' : ''}`,
      `Đo ${Math.floor(r.ms / 60000)}:${two(Math.floor(r.ms / 1000) % 60)} · trung bình ${fps(r)} khung/giây · 5% chậm nhất dưới ${Math.round(1000 / i)}`,
      `Khung giật (trên 50 ms): ${r.jank} · lâu nhất ${Math.round(r.worst)} ms · máy tính ${(r.cpu / Math.max(1, r.n)).toFixed(1)} ms mỗi khung`,
      `Theo số địch (nhiều nhất ${r.peak}): ${r.crowd.map((c, k) => c.n > 30 ? `${CROWD[k]}${CROWD[k + 1] ? `–${CROWD[k + 1] - 1}` : '+'}: ${fps(c)} (${(c.cpu / c.n).toFixed(1)} ms)` : '').filter(Boolean).join(' · ')}`,
      `Từng phút: ${mins.slice(0, 24).map(fps).join(' ') || 'chưa đủ'}`,
    ].join('\n');
  }
}
export const perf = new Perf();
