// Mảnh dùng chung cho các hình vẽ bằng mã: bệ tháp, nháy trúng đòn, lớp băng.

import { Container, Graphics } from 'pixi.js';
import { ink, P } from './palette';

/** Bệ bê tông bát giác có vạch cảnh báo cam, dùng chung cho tháp có nòng. */
export function drawTowerBase(g: Graphics, wide = 22) {
  g.ellipse(0, 9, wide + 3, 9).fill({ color: P.ink, alpha: 0.28 });
  const w = wide;
  g.poly([-w, -4, -w, 5, -w * 0.41, 12, w * 0.41, 12, w, 5, w, -4]).fill(P.concreteLo);
  for (let x = -w + 4; x <= w - 10; x += 8) g.poly([x, 9.5, x + 4, 9.5, x + 7, 3, x + 3, 3]).fill(P.accent);
  g.poly([-w, -4, -w, 5, -w * 0.41, 12, w * 0.41, 12, w, 5, w, -4]).stroke(ink(2.5));
  const oct = (cy: number, rx: number, ry: number) => {
    const k = 0.42;
    return [-rx, cy - ry * k, -rx * k, cy - ry, rx * k, cy - ry, rx, cy - ry * k, rx, cy + ry * k, rx * k, cy + ry, -rx * k, cy + ry, -rx, cy + ry * k];
  };
  g.poly(oct(-5, w, 10)).fill(P.concrete).stroke(ink(2.5));
  g.poly(oct(-6, w - 6, 6.5)).fill(P.concreteHi);
  for (const [x, y] of [[-w + 6, -6], [w - 6, -6], [-7, -12], [7, -12], [-7, 0], [7, 0]]) g.circle(x, y, 1.3).fill(P.concreteLo);
}

/** Bản sao cộng sáng của một mảnh hình, để nháy trắng khi trúng đòn mà không cần bộ lọc. */
export function flashCopy(parent: Container, g: Graphics): Graphics {
  const f = new Graphics(g.context);
  f.blendMode = 'add';
  f.alpha = 0;
  f.position.copyFrom(g.position);
  parent.addChildAt(f, parent.getChildIndex(g) + 1);
  return f;
}

/** Bộ đếm nháy trúng đòn và màu lạnh dùng chung cho nhân vật. */
export class HitCold {
  private flashes: Graphics[] = [];
  private life = 0;
  private cold = false;
  constructor(private tintTargets: Container[]) {}
  track(parent: Container, g: Graphics) { this.flashes.push(flashCopy(parent, g)); }
  hit() { this.life = 0.08; }
  setCold(on: boolean) {
    if (on === this.cold) return;
    this.cold = on;
    for (const t of this.tintTargets) t.tint = on ? 0xa9e8ff : 0xffffff;
  }
  get isCold() { return this.cold; }
  update(dt: number) {
    this.life = Math.max(0, this.life - dt);
    const a = this.life > 0 ? 0.75 : 0;
    for (const f of this.flashes) f.alpha = a;
  }
}

/** Vài tinh thể băng bám quanh nhân vật đang lạnh. */
export function iceCrust(width: number, height: number): Graphics {
  const g = new Graphics();
  const pts = [[-0.45, -0.15], [0.4, -0.3], [0, -0.85], [-0.2, -0.55], [0.3, -0.7]];
  for (const [fx, fy] of pts) {
    const x = fx * width, y = fy * height, s = 3 + Math.abs(fx) * 3;
    g.poly([x, y - s, x + s * 0.55, y, x, y + s * 0.6, x - s * 0.55, y]).fill({ color: 0xdff7ff, alpha: 0.95 }).stroke({ width: 1.3, color: 0x3a8fb8, join: 'round' });
  }
  g.visible = false;
  return g;
}
