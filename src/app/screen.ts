// Màn hình ngang: cầm dọc thì tự xoay khung hình 90°, kể cả khi máy khoá xoay.
// Tự xử lý chạm (không dùng hệ sự kiện của PixiJS) để toạ độ luôn đúng sau khi xoay.

import { Application, Container } from 'pixi.js';

export interface Insets { l: number; t: number; r: number; b: number }

export interface Scene {
  root: Container;
  layout(): void;
  update(dtMs: number): void;
  down(id: number, x: number, y: number): void;
  move(id: number, x: number, y: number): void;
  up(id: number, x: number, y: number): void;
  cancel(id: number): void;
  destroy(): void;
  /** Đang có chuyển động cần vẽ đủ khung hình. */
  readonly busy?: boolean;
}

/** Cài đặt đọc mỗi khung hình. */
export const settings = { eco: false, big: false, calm: false, still: false, marks: false };
/** Rung máy, trừ khi người chơi tắt rung. */
export function buzz(ms: number) { if (!settings.still) try { navigator.vibrate?.(ms); } catch { /* iPhone không rung được từ web */ } }

export class Screen {
  readonly root = new Container();
  rotated = false;
  /** Kích thước khung ngang (điểm CSS). */
  LW = 640; LH = 360;
  safe: Insets = { l: 0, t: 0, r: 0, b: 0 };
  scene: Scene | null = null;
  private touchAt = -1e9;
  /** Vừa chạm trong 2 giây, hoặc cảnh đang chạy. */
  get busy() { return performance.now() - this.touchAt < 2000 || !!this.scene?.busy; }
  private probe: HTMLDivElement;

  constructor(readonly app: Application) {
    app.stage.addChild(this.root);
    this.probe = document.createElement('div');
    this.probe.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;' +
      'padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
    document.body.appendChild(this.probe);

    const canvas = app.canvas;
    const pt = (e: PointerEvent) => this.toLandscape(e.clientX, e.clientY);
    canvas.addEventListener('pointerdown', e => {
      e.preventDefault(); this.touchAt = performance.now();
      try { canvas.setPointerCapture(e.pointerId); } catch { /* bỏ qua */ }
      const p = pt(e); this.scene?.down(e.pointerId, p.x, p.y);
    });
    canvas.addEventListener('pointermove', e => { this.touchAt = performance.now(); const p = pt(e); this.scene?.move(e.pointerId, p.x, p.y); });
    canvas.addEventListener('pointerup', e => { const p = pt(e); this.scene?.up(e.pointerId, p.x, p.y); });
    canvas.addEventListener('pointercancel', e => this.scene?.cancel(e.pointerId));
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    document.addEventListener('gesturestart', e => e.preventDefault());
    // iPhone: trang cao hơn khung nhìn (xem measure) nên vuốt là cuộn cả trang, kéo khung game lệch đi. Chặn cử chỉ cuộn từ gốc,
    // trừ trong hộp thoại dán mã; lỡ vẫn trôi (bàn phím, thanh địa chỉ) thì kéo về ngay.
    const stop = (e: Event) => { if (e.cancelable && !(e.target as Element | null)?.closest?.('.modal, #nap')) e.preventDefault(); };
    for (const t of ['touchstart', 'touchmove']) document.addEventListener(t, stop, { passive: false });
    const home = () => {
      if (document.querySelector('.modal')) return;
      if (window.scrollX || window.scrollY || document.body.scrollTop) { window.scrollTo(0, 0); document.body.scrollTop = 0; }
    };
    window.addEventListener('scroll', home, { passive: true });
    window.visualViewport?.addEventListener('scroll', home);
    for (const t of ['touchend', 'touchcancel', 'focusout', 'pageshow']) window.addEventListener(t, () => { home(); setTimeout(home, 350); }, { passive: true });

    const onResize = () => { this.measure(); this.scene?.layout(); };
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', () => setTimeout(onResize, 120));
    this.measure();
  }

  measure() {
    const cs = getComputedStyle(this.probe);
    const t = parseFloat(cs.paddingTop) || 0, r = parseFloat(cs.paddingRight) || 0;
    const b = parseFloat(cs.paddingBottom) || 0, l = parseFloat(cs.paddingLeft) || 0;
    const W = window.innerWidth;
    // iPhone, game đã cài ra màn hình chính, cầm dọc: innerHeight thiếu đúng phần thanh trạng thái nên cạnh dưới hở một dải đen.
    const lack = (navigator as any).standalone === true && window.innerHeight > W ? Math.max(0, Math.min(t, window.screen.height - window.innerHeight)) : 0;
    const H = window.innerHeight + lack;
    document.documentElement.style.height = lack ? `${H}px` : '';
    this.app.canvas.style.position = lack ? 'absolute' : '';
    (this.app.canvas.parentElement as HTMLElement).style.cssText = lack ? `position:absolute;inset:0 0 auto 0;height:${H}px` : '';
    this.app.renderer.resize(W, H);
    this.rotated = H > W;
    this.root.rotation = this.rotated ? Math.PI / 2 : 0;
    this.root.position.set(this.rotated ? W : 0, 0);
    this.LW = this.rotated ? H : W;
    this.LH = this.rotated ? W : H;
    // Nút không đặt vào phần vừa bù thêm, phòng khi máy cắt mất phần đó.
    // Xoay 90° theo chiều kim đồng hồ: trái(ngang) = trên(dọc), trên(ngang) = phải(dọc)...
    this.safe = this.rotated ? { l: t, t: r, r: Math.max(b, lack), b: l } : { l, t, r, b };
    document.documentElement.classList.toggle('rotated', this.rotated);
  }

  toLandscape(cx: number, cy: number) {
    // tính từ chỗ khung hình đang đứng thật, để có lệch thì chạm vẫn trúng chỗ mắt thấy
    const r = this.app.canvas.getBoundingClientRect(), x = cx - r.left, y = cy - r.top;
    return this.rotated ? { x: y, y: r.width - x } : { x, y };
  }

  /** Tỷ lệ giao diện, thiết kế trên khung 640×360. */
  get ui() { return Math.max(0.75, Math.min((this.LW - this.safe.l - this.safe.r) / 640, (this.LH - this.safe.t - this.safe.b) / 360)); }

  setScene(s: Scene) {
    if (this.scene) { this.root.removeChild(this.scene.root); this.scene.destroy(); }
    this.scene = s;
    this.root.addChild(s.root);
    this.touchAt = performance.now();
    s.layout();
  }
}
