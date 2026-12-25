// Tháp Súng Máy: bệ bê tông có vạch cảnh báo, thân giáp trắng sọc cam, tháp pháo hai nòng xoay theo mục tiêu.
// Chuyển động: giật lùi khi bắn, chớp nòng, nòng nóng đỏ khi bắn lâu, xả hơi khi nghỉ.

import { Container, Graphics } from 'pixi.js';
import { ink, P } from './palette';
import { drawTowerBase } from './parts';
import type { TowerArt } from './types';

export class SteamPuffs {
  readonly root = new Container();
  private puffs: { g: Graphics; life: number; vx: number; vy: number }[] = [];
  emit(x: number, y: number, color = 0xffffff) {
    const g = new Graphics();
    g.circle(0, 0, 3 + Math.random() * 2).fill({ color, alpha: 0.85 }).stroke({ width: 1.2, color: P.armorLo, alpha: 0.6 });
    g.position.set(x, y);
    this.root.addChild(g);
    this.puffs.push({ g, life: 1, vx: (Math.random() - 0.5) * 8, vy: -16 - Math.random() * 8 });
  }
  update(dt: number) {
    for (const p of this.puffs) {
      p.life -= dt * 1.4;
      p.g.x += p.vx * dt; p.g.y += p.vy * dt;
      p.g.alpha = Math.max(0, p.life);
      p.g.scale.set(1 + (1 - p.life) * 1.2);
    }
    this.puffs = this.puffs.filter(p => { if (p.life > 0) return true; p.g.destroy(); return false; });
  }
}

export class MachineGunArt implements TowerArt {
  readonly root = new Container();
  private turretPivot = new Container(); // ép dẹt trục y cho góc nhìn 3/4
  private turret = new Container();
  private barrels = new Container();
  private heatG = new Graphics();
  private flash = new Graphics();
  private steam = new SteamPuffs();
  private recoil = 0;
  private flashLife = 0;
  private heat = 0;
  private sinceShot = 99;
  private steamT = 0;
  private barrelSide = 1;
  aim = 0;

  constructor(level = 1) {
    const base = new Graphics();
    drawTowerBase(base);
    drawBody(base, level);
    this.turretPivot.position.set(0, -27);
    this.turretPivot.scale.set(1, 0.8);
    this.turretPivot.addChild(this.turret);
    this.turret.addChild(this.barrels);
    drawTurret(this.turret, this.barrels, this.heatG, level);
    this.barrels.addChild(this.heatG);
    this.flash.position.set(level > 1 ? 27 : 25, 0);
    this.flash.visible = false;
    this.barrels.addChild(this.flash);
    this.root.addChild(base, this.turretPivot, this.steam.root);
  }

  fire(): { x: number; y: number } {
    this.recoil = 1;
    this.flashLife = 0.05;
    this.heat = Math.min(1, this.heat + 0.025);
    this.sinceShot = 0;
    this.barrelSide = -this.barrelSide;
    this.flash.clear();
    const y = this.barrelSide * 3.2;
    this.flash.poly([0, y - 5, 6, y - 2, 12, y, 6, y + 2, 0, y + 5, 3, y]).fill(P.flash).stroke({ width: 1.5, color: P.tracer });
    this.flash.circle(2, y, 3).fill(0xffffff);
    const len = 27;
    const c = Math.cos(this.aim), s = Math.sin(this.aim);
    return { x: c * len - s * y, y: -27 + (s * len + c * y) * 0.8 };
  }

  update(dt: number) {
    this.turret.rotation = this.aim;
    this.recoil = Math.max(0, this.recoil - dt * 18);
    this.barrels.x = -this.recoil * 3;
    this.flashLife -= dt;
    this.flash.visible = this.flashLife > 0;
    this.sinceShot += dt;
    if (this.sinceShot > 0.4) this.heat = Math.max(0, this.heat - dt * 0.35);
    this.heatG.alpha = this.heat * 0.85;
    // Xả hơi: nghỉ bắn mà nòng còn nóng.
    this.steamT -= dt;
    if (this.sinceShot > 0.4 && this.heat > 0.15 && this.steamT <= 0) {
      this.steamT = 0.12;
      const c = Math.cos(this.aim), s = Math.sin(this.aim);
      this.steam.emit(c * 14, -27 + s * 14 * 0.8 - 2);
    }
    this.steam.update(dt);
  }
}

function drawBody(g: Graphics, level: number) {
  const bodyH = level > 1 ? 21 : 18;
  g.roundRect(-13, -7 - bodyH, 26, bodyH + 2, 5).fill(P.armorShade).stroke(ink(2.5));
  g.rect(-13, -17, 26, 4.5).fill(P.accent);
  g.moveTo(-13, -17).lineTo(13, -17).moveTo(-13, -12.5).lineTo(13, -12.5).stroke(ink(1.5));
  for (let x = -8; x <= 6; x += 4.5) g.roundRect(x, -10.5, 2.4, 3.5, 1).fill(P.armorLo);
  if (level > 1) {
    g.roundRect(-17, -22, 6, 15, 2).fill(P.armor).stroke(ink(2));
    g.roundRect(11, -22, 6, 15, 2).fill(P.armor).stroke(ink(2));
    g.rect(-13, -24, 26, 2.5).fill(P.accent);
  }
  g.ellipse(0, -7 - bodyH, 13, 5).fill(P.armor).stroke(ink(2.5));
}

function drawTurret(turret: Container, barrels: Container, heat: Graphics, level: number) {
  const back = new Graphics();
  back.roundRect(-15, -7, 9, 14, 2.5).fill(P.steelHi).stroke(ink(2));
  back.rect(-15, -2, 9, 3).fill(P.accent);
  if (level > 1) back.roundRect(-14, 7, 7, 5, 2).fill(P.steel).stroke(ink(1.6));

  const b = new Graphics();
  const len = level > 1 ? 24 : 22;
  for (const y of [-3.2, 3.2]) {
    b.roundRect(2, y - 2, len - 2, 4, 1.5).fill(P.steel).stroke(ink(1.8));
    b.roundRect(len - 3, y - 2.6, 4, 5.2, 1).fill(P.steelLo).stroke(ink(1.6));
  }
  b.rect(6, -1, 8, 2).fill(P.steelLo);
  if (level > 1) b.roundRect(5, -6.5, 6, 13, 2).fill(P.armorShade).stroke(ink(1.6));
  for (const y of [-3.2, 3.2]) heat.roundRect(8, y - 1.6, len - 9, 3.2, 1.5).fill(P.heat);
  barrels.addChildAt(b, 0);

  const cap = new Graphics();
  cap.circle(0, 0, 9.5).fill(P.armor).stroke(ink(2.5));
  cap.circle(-1.5, -1.5, 5.5).fill(0xffffff);
  cap.roundRect(-3, -9.5, 6, 19, 2).fill(P.accent).stroke(ink(1.6));
  cap.circle(3.5, 0, 2.6).fill(P.visor).stroke(ink(1.4));
  cap.circle(3, -0.6, 0.9).fill(P.visorHi);

  turret.addChildAt(back, 0);
  turret.addChild(cap);
}
