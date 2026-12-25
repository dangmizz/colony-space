// Nền chung cho các cảnh giao diện (mở đầu, truyện tranh, bản đồ vùng): nút bấm, lớp phủ, kéo.

import { Container } from 'pixi.js';
import { audio } from '../audio/audio';
import { Btn, hitRect, inRect, makeButton } from './draw';
import { Overlay } from './overlay';
import type { Scene, Screen } from './screen';

export abstract class UiScene implements Scene {
  readonly root = new Container();
  protected btns: Btn[] = [];
  protected overlay: Overlay;
  protected ptr: { x: number; y: number; sx: number; sy: number; moved: boolean } | null = null;

  constructor(protected screen: Screen) {
    this.overlay = new Overlay(screen);
  }

  abstract layout(): void;
  abstract update(dtMs: number): void;

  /** Gắn lớp phủ lên trên cùng (gọi cuối constructor). */
  protected mountOverlay() { this.root.addChild(this.overlay.root); }

  protected button(parent: Container, label: string, x: number, y: number, w: number, h: number, color: number, size: number, onTap: () => void, enabled?: () => boolean) {
    const b = makeButton(label, w, h, color, size);
    b.view.position.set(x, y);
    parent.addChild(b.view);
    this.btns.push({ view: b.view, hit: () => hitRect(this.screen, b.view, w, h, Math.hypot(b.view.worldTransform.a, b.view.worldTransform.b)), onTap, enabled });
    return b;
  }

  /** Chạm không trúng nút. Trả về true nếu đã xử lý. */
  protected tapEmpty(_x: number, _y: number): boolean { return false; }
  protected drag(_dx: number, _dy: number) { /* cảnh có thể kéo thì ghi đè */ }

  down(_id: number, x: number, y: number) { this.ptr = { x, y, sx: x, sy: y, moved: false }; }
  move(_id: number, x: number, y: number) {
    const p = this.ptr;
    if (!p) return;
    if (Math.hypot(x - p.sx, y - p.sy) > 10) p.moved = true;
    if (p.moved && !this.overlay.active) this.drag(x - p.x, y - p.y);
    p.x = x; p.y = y;
  }
  up(_id: number, x: number, y: number) {
    const p = this.ptr;
    this.ptr = null;
    if (!p || p.moved) return;
    audio.unlock();
    if (this.overlay.active) { this.overlay.tap(x, y); return; }
    const b = this.btns.find(b => b.view.visible && b.view.parent?.visible !== false && !b.view.destroyed && (!b.enabled || b.enabled()) && inRect(x, y, b.hit()));
    if (b) { audio.play('tap'); b.onTap(); return; }
    this.tapEmpty(x, y);
  }
  cancel() { this.ptr = null; }
  destroy() { this.root.destroy({ children: true }); }
}
