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
}

export class Screen {
  readonly root = new Container();
  rotated = false;
  /** Kích thước khung ngang (điểm CSS). */
  LW = 640; LH = 360;
  safe: Insets = { l: 0, t: 0, r: 0, b: 0 };
  scene: Scene | null = null;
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
      e.preventDefault();
      try { canvas.setPointerCapture(e.pointerId); } catch { /* bỏ qua */ }
      const p = pt(e); this.scene?.down(e.pointerId, p.x, p.y);
    });
    canvas.addEventListener('pointermove', e => { const p = pt(e); this.scene?.move(e.pointerId, p.x, p.y); });
    canvas.addEventListener('pointerup', e => { const p = pt(e); this.scene?.up(e.pointerId, p.x, p.y); });
    canvas.addEventListener('pointercancel', e => this.scene?.cancel(e.pointerId));
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    document.addEventListener('gesturestart', e => e.preventDefault());

    const onResize = () => { this.measure(); this.scene?.layout(); };
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', () => setTimeout(onResize, 120));
    this.measure();
  }

  measure() {
    const W = window.innerWidth, H = window.innerHeight;
    this.app.renderer.resize(W, H);
    this.rotated = H > W;
    this.root.rotation = this.rotated ? Math.PI / 2 : 0;
    this.root.position.set(this.rotated ? W : 0, 0);
    this.LW = this.rotated ? H : W;
    this.LH = this.rotated ? W : H;
    const cs = getComputedStyle(this.probe);
    const t = parseFloat(cs.paddingTop) || 0, r = parseFloat(cs.paddingRight) || 0;
    const b = parseFloat(cs.paddingBottom) || 0, l = parseFloat(cs.paddingLeft) || 0;
    // Xoay 90° theo chiều kim đồng hồ: trái(ngang) = trên(dọc), trên(ngang) = phải(dọc)...
    this.safe = this.rotated ? { l: t, t: r, r: b, b: l } : { l, t, r, b };
    document.documentElement.classList.toggle('rotated', this.rotated);
  }

  toLandscape(cx: number, cy: number) {
    return this.rotated ? { x: cy, y: window.innerWidth - cx } : { x: cx, y: cy };
  }

  /** Tỷ lệ giao diện, thiết kế trên khung 640×360. */
  get ui() { return Math.max(0.75, Math.min((this.LW - this.safe.l - this.safe.r) / 640, (this.LH - this.safe.t - this.safe.b) / 360)); }

  setScene(s: Scene) {
    if (this.scene) { this.root.removeChild(this.scene.root); this.scene.destroy(); }
    this.scene = s;
    this.root.addChild(s.root);
    s.layout();
  }
}
