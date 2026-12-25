// Màn thử Phase 1A: một Súng Máy, Bọ Gỉ chạy vòng quanh, một góc Đồng Bằng Muối, số khung hình.
// Mở /thu-1a.html. Không đụng lõi mô phỏng của game; chỉ để duyệt hình và đo máy.

import { Application, Container, Sprite, Texture } from 'pixi.js';
import conf from '../data/thu1a.json';
import enemies from '../data/enemies.json';
import towers from '../data/towers.json';
import { Path } from '../core/path';
import { Art } from '../art/registry';
import { loadAtlas, loadTexture } from '../art/sprite/atlas';
import { SpriteBoGi } from '../art/sprite/bogi';
import { Bits, impact, quality, Quality, ring, robotBreak } from '../art/sprite/fx';
import { SpriteMachineGun } from '../art/sprite/tower';
import { Scene, Screen } from './screen';

interface Foe { art: SpriteBoGi; bar: Container; fill: Sprite; hp: number; max: number; d: number; lane: number; x: number; y: number }
interface Trail { s: Sprite; x1: number; y1: number; x2: number; y2: number; t: number; dir: number }

const E = enemies.bogi, T = towers.machinegun, S = conf.states;

class Lab implements Scene {
  readonly root = new Container();
  private world = new Container();
  private mapS = new Sprite();
  private decals = new Container(); private ents = new Container(); private shots = new Container();
  private bits = new Bits();
  private path: Path;
  private tower!: SpriteMachineGun; private towerBox = new Container(); private towerShadow: Sprite;
  private foes: Foe[] = []; private spawnT = 0; private shotT = 0; private kills = 0;
  private trails: Trail[] = []; private trailPool: Sprite[] = [];
  private scorch: { s: Sprite; t: number }[] = [];
  private zoom = 1; private size = 0; private road: 'sang' | 'vua' = 'sang'; private crowd = false; private auto = true; private built = true; private lowT = 0;
  private frames: number[] = []; private infoT = 0; private lastMs = 0;
  private info = document.getElementById('info')!;
  private buttons: { el: HTMLButtonElement; on: () => boolean; text: () => string }[] = [];
  onQuality: () => void = () => {};

  constructor(private screen: Screen, private maps: Record<string, Texture>, private plan: any) {
    this.path = new Path(plan.duong, plan.boGoc);
    this.mapS.texture = maps.sang; this.mapS.width = 800; this.mapS.height = 450;
    this.ents.sortableChildren = true;
    this.towerShadow = Art.sheet('fx').sprite('bong');
    this.world.addChild(this.mapS, this.decals, this.towerShadow, this.ents, this.bits.normal, this.shots, this.bits.add);
    this.root.addChild(this.world);
    const [x, y] = plan.thap;
    this.towerBox.position.set(x, y); this.towerBox.zIndex = y;
    this.ents.addChild(this.towerBox);
    this.build(1);
    this.makeButtons();
    this.layout();
  }

  private build(level: number) {
    this.tower?.root.destroy({ children: true });
    this.tower = Art.tower('machinegun', level) as SpriteMachineGun;
    this.towerBox.addChild(this.tower.root);
    this.tower.drop(); this.built = true;
  }
  private setLevel(l: number) { if (!this.built) this.build(l); else if (l !== this.tower.level) this.tower.upgrade(l); }

  private makeButtons() {
    const box = document.getElementById('nut')!;
    const add = (text: () => string, on: () => boolean, tap: () => void) => {
      const el = document.createElement('button');
      el.addEventListener('click', () => { tap(); this.refresh(); });
      box.appendChild(el); this.buttons.push({ el, on, text });
    };
    for (const l of [1, 2, 3]) add(() => `Cấp ${l}`, () => this.built && this.tower.level === l, () => this.setLevel(l));
    add(() => (this.built ? 'Tháo' : 'Xây lại'), () => false, () => { if (this.built) { this.tower.sell(); this.built = false; } else this.build(1); });
    add(() => 'Tắt điện', () => this.tower.disabled, () => { this.tower.disabled = !this.tower.disabled; });
    add(() => (this.road === 'sang' ? 'Đường sáng' : 'Đường vừa'), () => false, () => { this.road = this.road === 'sang' ? 'vua' : 'sang'; this.mapS.texture = this.maps[this.road]; this.mapS.width = 800; this.mapS.height = 450; });
    add(() => `Tháp ${conf.sizes[this.size]}`, () => false, () => { this.size = (this.size + 1) % conf.sizes.length; this.layout(); });
    add(() => `${conf.crowd} địch`, () => this.crowd, () => { this.crowd = !this.crowd; this.clearFoes(); });
    add(() => 'Phóng 1,6×', () => this.zoom > 1, () => { this.zoom = this.zoom > 1 ? 1 : 1.6; this.layout(); });
    add(() => `Hiệu ứng: ${{ cao: 'cao', vua: 'vừa', thap: 'thấp' }[quality.level]}`, () => false, () => { this.auto = false; const o: Quality[] = ['cao', 'vua', 'thap']; quality.level = o[(o.indexOf(quality.level) + 1) % 3]; this.onQuality(); });
    this.refresh();
  }
  private refresh() { for (const b of this.buttons) { const t = b.text(); if (b.el.textContent !== t) b.el.textContent = t; b.el.classList.toggle('on', b.on()); b.el.setAttribute('aria-pressed', String(b.on())); } }

  layout() {
    const { LW, LH } = this.screen, k = Math.max(LW / 800, LH / 450) * this.zoom;
    this.world.scale.set(k);
    const [fx, fy] = this.plan.thap;
    const at = (f: number, view: number, size: number) => Math.min(0, Math.max(view - size, view / 2 - f * k));
    this.world.position.set(at(this.zoom > 1 ? fx : 400, LW, 800 * k), at(this.zoom > 1 ? fy - 20 : 218, LH, 450 * k));
    const z = conf.sizes[this.size] / conf.heightLevel1; // cỡ ghi trên nút là chiều cao tháp cấp 1
    this.towerBox.scale.set(z);
    this.towerShadow.position.set(fx + 3, fy + 3); this.towerShadow.scale.set(1.35 * z / 3 * 1.05, 0.66 * z / 3 * 1.05);
  }

  private spawn(d: number) {
    const art = Art.actor('enemy.bogi') as SpriteBoGi, bar = new Container(), fill = new Sprite(Texture.WHITE), back = new Sprite(Texture.WHITE);
    art.moving = true;
    back.tint = 0x111214; back.alpha = 0.75; back.width = 22; back.height = 4; back.position.set(-11, -34);
    fill.tint = 0xff6a3d; fill.width = 20; fill.height = 2; fill.position.set(-10, -33);
    bar.addChild(back, fill); bar.visible = false; bar.zIndex = 9999;
    this.ents.addChild(art.root, bar);
    const hp = E.hp * (this.crowd ? conf.crowdHpMult : 1);
    this.foes.push({ art, bar, fill, hp, max: hp, d, lane: (Math.random() - 0.5) * 14, x: 0, y: 0 });
  }
  private remove(i: number) { const [f] = this.foes.splice(i, 1); f.art.root.destroy({ children: true }); f.bar.destroy({ children: true }); }
  private clearFoes() { while (this.foes.length) this.remove(0); this.spawnT = 0; }

  update(ms: number) {
    // số khung hình đo bằng giờ thật, không bị cắt
    const now = performance.now(); if (this.lastMs && now - this.lastMs < 250) this.frames.push(now - this.lastMs); this.lastMs = now; if (this.frames.length > 180) this.frames.shift();
    const dt = Math.min(0.05, ms / 1000);

    this.spawnT -= dt;
    if (this.crowd) { for (let n = 0; n < 4 && this.foes.length < conf.crowd; n++) this.spawn(Math.random() * this.path.length * 0.95); }
    else if (this.spawnT <= 0) { this.spawnT = conf.spawnEvery; this.spawn(0); }

    let target: Foe | null = null;
    const [tx, ty] = this.plan.thap, z = this.towerBox.scale.x;
    for (let i = this.foes.length - 1; i >= 0; i--) {
      const f = this.foes[i];
      f.d += E.speed * dt;
      if (f.d >= this.path.length - 6) { ring(this.bits, f.x, f.y, 26, 0.4, 0xff5a3c, 0.7); this.remove(i); continue; }
      const p = this.path.at(f.d);
      f.x = p.x + p.nx * f.lane; f.y = p.y + p.ny * f.lane + 5;
      f.art.root.position.set(f.x, f.y); f.art.root.zIndex = f.y; f.art.update(dt);
      f.bar.position.set(f.x, f.y);
      if (Math.hypot(f.x - tx, f.y - ty) <= T.range && (!target || f.d > target.d)) target = f;
    }

    const tw = this.tower;
    tw.tracking = !!target;
    this.shotT -= dt;
    if (target && this.built) {
      const a = tw.aimPoint, bx = tx + a.x * z, by = ty + a.y * z, hx = target.x, hy = target.y - 12;
      tw.aim = Math.atan2(hy - by, hx - bx);
      if (tw.canFire && this.shotT <= 0) {
        this.shotT = T.interval;
        const m = tw.fire();
        this.trail(tx + m.x * z, ty + m.y * z, hx + (Math.random() - 0.5) * 7, hy + (Math.random() - 0.5) * 7);
        target.hp -= T.damage * conf.levelMult[tw.level - 1];
        target.art.hit();
        target.bar.visible = true; target.fill.width = 20 * Math.max(0, target.hp / target.max);
        if (target.hp <= 0) this.kill(target);
      }
    }
    tw.update(dt);
    this.towerShadow.alpha = this.built ? 0.85 : Math.max(0, this.towerShadow.alpha - dt * 3);

    for (let i = this.trails.length - 1; i >= 0; i--) {
      const r = this.trails[i]; r.t += dt; const u = Math.min(1, r.t / S.tracer);
      r.s.position.set(r.x1 + (r.x2 - r.x1) * u, r.y1 + (r.y2 - r.y1) * u);
      if (u >= 1) { impact(this.bits, r.x2, r.y2, r.dir); r.s.removeFromParent(); this.trailPool.push(r.s); this.trails.splice(i, 1); }
    }
    for (let i = this.scorch.length - 1; i >= 0; i--) { const c = this.scorch[i]; c.t += dt; c.s.alpha = Math.min(1, (6 - c.t) / 2) * 0.8; if (c.t >= 6) { c.s.destroy(); this.scorch.splice(i, 1); } }
    this.bits.update(dt);
    this.report(dt);
  }

  private trail(x1: number, y1: number, x2: number, y2: number) {
    const s = this.trailPool.pop() ?? Art.sheet('fx').sprite('vet'), dir = Math.atan2(y2 - y1, x2 - x1);
    s.blendMode = 'add'; s.anchor.set(0.8, s.anchor.y); s.rotation = dir;
    const len = Math.min(1, Math.hypot(x2 - x1, y2 - y1) / 130);
    s.scale.set(0.42 * len + 0.06, 0.42); s.position.set(x1, y1);
    this.shots.addChild(s); this.trails.push({ s, x1, y1, x2, y2, t: 0, dir });
  }
  private kill(f: Foe) {
    robotBreak(this.bits, f.x, f.y, f.art.flipX);
    const s = Art.sheet('fx').sprite('chay', false, this.decals); s.scale.set(0.42, 0.22); s.position.set(f.x, f.y); s.rotation = Math.random() * 0.4 - 0.2;
    this.scorch.push({ s, t: 0 });
    if (this.scorch.length > 24) { this.scorch[0].s.destroy(); this.scorch.shift(); }
    this.kills++; this.remove(this.foes.indexOf(f));
  }

  stats() {
    const f = [...this.frames].sort((a, b) => a - b), avg = f.reduce((a, b) => a + b, 0) / (f.length || 1);
    return { fps: 1000 / avg, mid: 1000 / (f[f.length >> 1] ?? 1), low: 1000 / (f[Math.floor(f.length * 0.95)] ?? 1000), foes: this.foes.length, bits: this.bits.count, state: this.tower.state, level: this.tower.level, heat: this.tower.heat, kills: this.kills };
  }
  private report(dt: number) {
    this.infoT -= dt; if (this.infoT > 0) return; this.infoT = 0.5;
    const s = this.stats(), r = this.screen.app.canvas;
    this.info.innerHTML = `<b>${Math.round(s.fps)}</b> khung/giây · chậm nhất 5%: ${Math.round(s.low)} · ${s.foes} địch · ${s.bits} hạt · ${r.width}×${r.height}<br>Tháp cấp ${s.level}: ${this.built ? s.state : 'đã tháo'} · đã hạ ${s.kills}`;
    this.refresh();
    // máy yếu: dưới 45 khung/giây liền 3 giây thì tự hạ một mức
    this.lowT = this.auto && this.frames.length >= 120 && s.mid < 45 ? this.lowT + 0.5 : 0;
    if (this.lowT >= 3 && quality.level !== 'thap') { quality.level = quality.level === 'cao' ? 'vua' : 'thap'; this.lowT = 0; this.frames.length = 0; this.onQuality(); }
  }

  down() {} move() {} up() {} cancel() {}
  destroy() { this.root.destroy({ children: true }); }
  /** Cho kiểm tra tự động. */
  test = { level: (l: number) => this.setLevel(l), tower: () => this.tower, foes: () => this.foes, aim: (a: number) => { this.clearFoes(); this.spawnT = 1e9; this.tower.aim = a; this.tower.tracking = true; } };
}

async function boot() {
  const app = new Application();
  await app.init({ background: 0x16171b, antialias: false, autoDensity: true, resolution: Math.min(devicePixelRatio || 1, conf.quality.cao.resolution), width: innerWidth, height: innerHeight, powerPreference: 'high-performance' });
  document.getElementById('app')!.appendChild(app.canvas);
  const screen = new Screen(app);
  const [sang, vua, plan] = await Promise.all([loadTexture('nen_sang.webp'), loadTexture('nen_vua.webp'), fetch(`${import.meta.env.BASE_URL}art/nen.json`).then(r => r.json()), Promise.all(['sungmay', 'bogi', 'fx'].map(loadAtlas))]);
  const lab = new Lab(screen, { sang, vua }, plan);
  lab.onQuality = () => { app.renderer.resolution = Math.min(devicePixelRatio || 1, conf.quality[quality.level].resolution); app.renderer.resize(innerWidth, innerHeight); };
  screen.setScene(lab);
  app.ticker.add(t => lab.update(t.deltaMS));
  (window as any).__lab = lab;
}
boot().catch(e => { console.error(e); document.getElementById('info')!.textContent = 'Không mở được màn thử: ' + (e?.message ?? e); });
