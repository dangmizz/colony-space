// Tháp Frozen: bồn lạnh trắng có ô kính xanh, vòng cuộn thép, tinh thể băng lơ lửng trên đỉnh.
// Nghỉ thì toả hơi lạnh chảy xuống; bắn thì tinh thể loé sáng và nảy lên.

import { Container, Graphics } from 'pixi.js';
import { ink, P } from './palette';
import { drawTowerBase } from './parts';
import type { TowerArt } from './types';

export class FrozenArt implements TowerArt {
  readonly root = new Container();
  private crystal = new Container();
  private glow = new Graphics();
  private vapor = new Container();
  private puffs: { g: Graphics; life: number; vx: number; vy: number }[] = [];
  private t = Math.random() * 5;
  private pulse = 0;
  private vaporT = 0;
  private topY: number;
  aim = 0;

  constructor(level = 1) {
    const g = new Graphics();
    drawTowerBase(g, 20);
    const h = level > 1 ? 30 : 26;
    this.topY = -6 - h;
    // bồn chứa
    g.roundRect(-11, -6 - h, 22, h + 2, 8).fill(P.armorShade).stroke(ink(2.5));
    g.roundRect(-6, -2 - h + 4, 12, h - 10, 4).fill(P.brineLo).stroke(ink(1.8));
    g.roundRect(-4.5, -h + 6, 4, h - 14, 2).fill({ color: 0xbff3ff, alpha: 0.85 });
    // vòng cuộn
    for (let i = 0; i < (level > 1 ? 3 : 2); i++) {
      const y = -12 - i * 9;
      g.roundRect(-13, y - 2, 26, 4.5, 2).fill(P.steel).stroke(ink(1.6));
      g.rect(-11, y - 1, 22, 1.2).fill(P.steelHi);
    }
    g.ellipse(0, -6 - h, 11, 4.5).fill(P.armor).stroke(ink(2.2));
    g.rect(-11, -6 - h + 3, 22, 3).fill(P.accent);
    // ba chấu đỡ tinh thể
    for (const x of [-7, 0, 7]) g.moveTo(x, -6 - h).lineTo(x * 0.4, -6 - h - 8).stroke(ink(2));

    const size = level > 1 ? 9 : 7.5;
    this.glow.circle(0, 0, size * 1.35).fill({ color: P.energy, alpha: 0.3 });
    const c = new Graphics();
    c.poly([0, -size * 1.5, size, 0, 0, size * 1.2, -size, 0]).fill(0xbff6ff).stroke(ink(2));
    c.poly([0, -size * 1.5, size, 0, 0, 0]).fill(0xffffff);
    c.poly([0, size * 1.2, -size, 0, 0, 0]).fill(0x7fd8f0);
    this.crystal.addChild(this.glow, c);
    this.crystal.position.set(0, -6 - h - 15);
    this.root.addChild(this.vapor, g, this.crystal);
  }

  fire() { this.pulse = 1; return { x: this.crystal.x, y: this.crystal.y }; }

  update(dt: number) {
    this.t += dt;
    this.pulse = Math.max(0, this.pulse - dt * 4);
    this.crystal.y = this.topY - 15 + Math.sin(this.t * 2.2) * 1.5 - this.pulse * 4;
    this.crystal.rotation = Math.sin(this.t * 1.3) * 0.12;
    this.crystal.scale.set(1 + this.pulse * 0.35);
    this.glow.alpha = Math.min(1, 0.5 + Math.sin(this.t * 3) * 0.25 + this.pulse * 0.5);
    // hơi lạnh chảy xuống quanh chân tháp
    this.vaporT -= dt;
    if (this.vaporT <= 0) {
      this.vaporT = 0.35;
      const p = new Graphics();
      p.ellipse(0, 0, 5, 3).fill({ color: 0xe6fbff, alpha: 0.7 });
      p.position.set((Math.random() - 0.5) * 18, this.topY + 4);
      this.vapor.addChild(p);
      this.puffs.push({ g: p, life: 1, vx: (Math.random() - 0.5) * 14, vy: 14 });
    }
    for (const p of this.puffs) {
      p.life -= dt * 0.8;
      p.g.x += p.vx * dt; p.g.y = Math.min(8, p.g.y + p.vy * dt);
      p.g.alpha = Math.max(0, p.life) * 0.8;
      p.g.scale.set(1 + (1 - p.life) * 2);
    }
    this.puffs = this.puffs.filter(p => { if (p.life > 0) return true; p.g.destroy(); return false; });
  }
}
