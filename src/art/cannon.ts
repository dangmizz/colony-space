// Tháp Pháo: thân giáp trắng vành cam, nòng cối thép to, ngóc lên trời. Bắn thì giật mạnh, phụt khói, ánh lửa cam.

import { Container, Graphics } from 'pixi.js';
import { ink, P } from './palette';
import { drawTowerBase } from './parts';
import { SteamPuffs } from './machinegun';
import type { TowerArt } from './types';

export class CannonArt implements TowerArt {
  readonly root = new Container();
  private yaw = new Container();
  private turret = new Container();
  private barrel = new Container();
  private flash = new Graphics();
  private smoke = new SteamPuffs();
  private recoil = 0;
  private flashLife = 0;
  private len: number;
  aim = 0;

  constructor(level = 1) {
    const base = new Graphics();
    drawTowerBase(base, 23);
    // thân trụ tròn thấp
    const h = level > 1 ? 21 : 18;
    base.roundRect(-16, -6 - h, 32, h + 2, 7).fill(P.armorShade).stroke(ink(2.5));
    base.rect(-16, -12, 32, 4).fill(P.accent);
    base.moveTo(-16, -12).lineTo(16, -12).moveTo(-16, -8).lineTo(16, -8).stroke(ink(1.4));
    if (level > 1) {
      // cấp 2: giá đạn pháo hai bên
      for (const sx of [-1, 1]) {
        base.roundRect(sx * 20 - 4, -20, 8, 13, 2).fill(P.steel).stroke(ink(1.8));
        for (let i = 0; i < 2; i++) base.roundRect(sx * 20 - 2.5, -18 + i * 6, 5, 4, 2).fill(P.accent).stroke(ink(1));
      }
    }
    base.ellipse(0, -6 - h, 16, 6).fill(P.armor).stroke(ink(2.5));

    this.yaw.position.set(0, -6 - h - 4);
    this.yaw.scale.set(1, 0.8);
    this.yaw.addChild(this.turret);
    this.len = level > 1 ? 24 : 21;
    const bw = level > 1 ? 15 : 13;

    const bg = new Graphics();
    bg.roundRect(0, -bw / 2, this.len, bw, 4).fill(P.steel).stroke(ink(2.2));
    bg.roundRect(this.len - 5, -bw / 2 - 2, 7, bw + 4, 2.5).fill(P.steelLo).stroke(ink(2));
    bg.rect(4, -bw / 2 + 1.5, this.len - 10, 2.2).fill(P.steelHi);
    this.barrel.addChild(bg);
    this.flash.position.set(this.len + 3, 0);
    this.flash.poly([0, -7, 9, -3, 15, 0, 9, 3, 0, 7, 4, 0]).fill(P.flash).stroke({ width: 1.6, color: P.tracer });
    this.flash.visible = false;
    this.barrel.addChild(this.flash);

    const cap = new Graphics();
    cap.roundRect(-13, -9, 18, 18, 6).fill(P.armorShade).stroke(ink(2.5));
    cap.roundRect(-11, -9, 14, 7, 3).fill(P.armor);
    cap.rect(-13, -1.5, 18, 3).fill(P.accent);
    cap.circle(-4, 0, 3).fill(P.steel).stroke(ink(1.4));
    this.turret.addChild(cap, this.barrel);
    this.barrel.y = -3;
    this.root.addChild(base, this.yaw, this.smoke.root);
  }

  fire() {
    this.recoil = 1;
    this.flashLife = 0.08;
    const c = Math.cos(this.aim), s = Math.sin(this.aim);
    const mx = c * (this.len + 6), my = this.yaw.y + s * (this.len + 6) * 0.8;
    for (let i = 0; i < 4; i++) this.smoke.emit(mx + (Math.random() - 0.5) * 6, my + (Math.random() - 0.5) * 4, 0xd8d2c4);
    return { x: mx, y: my };
  }

  update(dt: number) {
    this.turret.rotation = this.aim;
    this.recoil = Math.max(0, this.recoil - dt * 5);
    this.barrel.x = -this.recoil * 6;
    this.root.scale.y = 1 - this.recoil * 0.06;
    this.flashLife -= dt;
    this.flash.visible = this.flashLife > 0;
    this.smoke.update(dt);
  }
}
