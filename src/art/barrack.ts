// Barrack: nhà trại đúc sẵn thả từ quỹ đạo, cửa cam, bao cát phía trước, cờ hiệu bay.
// Không có nòng; fire() dùng để mở cửa khi có lính mới ra.

import { Container, Graphics } from 'pixi.js';
import { ink, P } from './palette';
import type { TowerArt } from './types';

export class BarrackArt implements TowerArt {
  readonly root = new Container();
  private flag = new Graphics();
  private doorLight = new Graphics();
  private dish = new Container();
  private t = Math.random() * 5;
  private doorT = 0;
  aim = 0;

  constructor(level = 1) {
    const g = new Graphics();
    g.ellipse(0, 8, 27, 9).fill({ color: P.ink, alpha: 0.28 });
    // nền bê tông
    g.roundRect(-25, -4, 50, 14, 5).fill(P.concreteLo).stroke(ink(2.5));
    g.roundRect(-25, -8, 50, 10, 5).fill(P.concrete).stroke(ink(2.5));
    // nhà trại: mặt trước + mái tròn
    const top = level > 1 ? -40 : -34;
    g.roundRect(-19, top + 6, 38, -top - 6, 6).fill(P.armorShade).stroke(ink(2.5));
    g.roundRect(-19, top, 38, 13, 6.5).fill(P.armor).stroke(ink(2.5));
    g.rect(-19, top + 12, 38, 3.5).fill(P.accent);
    g.moveTo(-19, top + 12).lineTo(19, top + 12).moveTo(-19, top + 15.5).lineTo(19, top + 15.5).stroke(ink(1.4));
    // cửa
    g.roundRect(-6.5, -21, 13, 17, 3).fill(P.steelLo).stroke(ink(2.2));
    g.roundRect(-4.5, -19, 9, 13, 2).fill(P.accent);
    g.moveTo(0, -19).lineTo(0, -6).stroke(ink(1.4));
    // cửa sổ
    for (const x of [-15, 10]) { g.roundRect(x, -21, 5, 6, 1.5).fill(P.visor).stroke(ink(1.4)); g.rect(x + 1, -20, 1.5, 2).fill(P.visorHi); }
    if (level > 1) {
      // cấp 2: ốp giáp hai bên
      g.roundRect(-23, -26, 6, 20, 2).fill(P.armor).stroke(ink(2));
      g.roundRect(17, -26, 6, 20, 2).fill(P.armor).stroke(ink(2));
    }
    // bao cát
    for (const [x, y] of [[-20, -1], [-13, 1], [13, 1], [20, -1]]) {
      g.roundRect(x - 5, y - 3, 10, 6, 3).fill(P.sandLo).stroke(ink(1.6));
      g.moveTo(x - 3, y).lineTo(x + 3, y).stroke({ width: 1, color: P.sandDeep });
    }
    this.doorLight.roundRect(-4.5, -19, 9, 13, 2).fill(0xffe4b0);
    this.doorLight.alpha = 0;

    // cột cờ
    const mast = new Graphics();
    mast.moveTo(14, top + 2).lineTo(14, top - 18).stroke({ width: 3.5, color: P.ink, cap: 'round' });
    mast.moveTo(14, top + 2).lineTo(14, top - 18).stroke({ width: 1.6, color: P.steelHi, cap: 'round' });
    this.flag.position.set(14, top - 18);

    this.root.addChild(g, this.doorLight, mast, this.flag);
    if (level > 1) {
      const d = new Graphics();
      d.ellipse(0, 0, 7, 3.5).fill(P.armor).stroke(ink(1.8));
      d.moveTo(0, 0).lineTo(0, -4).stroke(ink(1.4));
      d.circle(0, -4.5, 1.4).fill(P.accent);
      this.dish.addChild(d);
      this.dish.position.set(-10, top - 2);
      this.root.addChild(this.dish);
    }
  }

  fire() { this.doorT = 0.5; return { x: 0, y: -10 }; }

  update(dt: number) {
    this.t += dt;
    this.doorT = Math.max(0, this.doorT - dt);
    this.doorLight.alpha = this.doorT > 0 ? Math.min(1, this.doorT * 4) : 0;
    const f = this.flag, w = Math.sin(this.t * 5);
    f.clear();
    f.poly([0, 0, 12, 1 + w * 1.5, 11, 4 + w, 13, 7 + w * 1.5, 0, 7]).fill(P.accent).stroke(ink(1.6));
    this.dish.rotation = Math.sin(this.t * 0.8) * 0.4;
  }
}
