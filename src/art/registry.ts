// Danh mục hình: mỗi tên hình trỏ tới cách vẽ của nó.
// Thay một món: viết lớp mới theo src/art/types.ts rồi sửa đúng một dòng ở đây. Các món khác giữ nguyên.
// Tên nào chưa có hình thì trả về hình tạm (khối màu có chữ), game vẫn chạy.

import { Container, Graphics, Text } from 'pixi.js';
import spec from '../data/art.json';
import type { ActorArt, FxArt, MapArt, TowerArt } from './types';
import { MachineGunArt } from './machinegun';
import { CannonArt } from './cannon';
import { BarrackArt } from './barrack';
import { FrozenArt } from './frozen';
import { makeAn, makePara, makeSoldier, makeVy } from './trooper';
import { BoGiArt, ChuotMayArt, RobotDebris, XeUiArt } from './enemies';
import { CanalMap, MapInput, SaltFlatMap } from './map';
import { drawIcon, IconId, portraitFrame } from './icons';
import { P } from './palette';
import { Atlas, atlas, loadAtlas } from './sprite/atlas';
import { SpriteMachineGun } from './sprite/tower';
import { SpriteBoGi } from './sprite/bogi';
import { RobotBreakFx } from './sprite/fx';

const TOWERS: Record<string, (level: number) => TowerArt> = {
  machinegun: l => new MachineGunArt(l),
  cannon: l => new CannonArt(l),
  barrack: l => new BarrackArt(l),
  frozen: l => new FrozenArt(l),
};

const ACTORS: Record<string, () => ActorArt> = {
  'hero.an': makeAn,
  'hero.vy': makeVy,
  soldier: makeSoldier,
  para: makePara,
  'enemy.bogi': () => new BoGiArt(),
  'enemy.chuotmay': () => new ChuotMayArt(),
  'enemy.xeui': () => new XeUiArt(),
};

const DEATHS: Record<string, () => FxArt> = {
  'enemy.bogi': () => new RobotDebris(1),
  'enemy.chuotmay': () => new RobotDebris(0.8),
  'enemy.xeui': () => new RobotDebris(1.5),
};

const MAPS: Record<string, (o: MapInput) => MapArt> = {
  saltflat: o => new SaltFlatMap(o),
  canal: o => new CanalMap(o),
};

export type UnitSpec = { height: number; hpBarY: number; hitRadius?: number; center?: number; attack?: { duration: number; impact: number }; muzzle?: number[]; fallSeconds?: number };
export type TowerSpec = { height: number; aimY: number; aimSquash: number };

export const Art = {
  /** Phase 1A: nạp ảnh rồi thay Súng Máy và Bọ Gỉ bằng hình mới. Chưa gọi thì game vẫn dùng hình vẽ bằng mã. */
  async useSprites(): Promise<void> {
    await Promise.all(['sungmay', 'bogi', 'fx'].map(loadAtlas));
    TOWERS.machinegun = l => new SpriteMachineGun(l);
    ACTORS['enemy.bogi'] = () => new SpriteBoGi();
    DEATHS['enemy.bogi'] = () => new RobotBreakFx();
  },
  sheet(name: string): Atlas { return atlas(name); },
  tower(type: string, level: number): TowerArt { return TOWERS[type]?.(level) ?? placeholderTower(type); },
  actor(id: string): ActorArt { return ACTORS[id]?.() ?? placeholderActor(id); },
  death(id: string): FxArt { return (DEATHS[id] ?? (() => new RobotDebris(1)))(); },
  map(name: string, o: MapInput): MapArt { return (MAPS[name] ?? MAPS.saltflat)(o); },
  icon(id: IconId, size = spec.icons.base): Container { const c = drawIcon(id); c.scale.set(size / spec.icons.base); return c; },
  /** Hình tháp đứng yên, làm biểu tượng nút xây. */
  towerIcon(type: string, size: number): Container {
    const t = Art.tower(type, 1);
    t.update(0);
    const s = Art.towerSpec(type);
    const c = new Container();
    t.root.scale.set(size / (s.height + 14));
    t.root.y = size * 0.3;
    c.addChild(t.root);
    return c;
  },
  /** Chân dung tròn của hero hoặc địch, cỡ size điểm. */
  portrait(id: string, size = 40, ring: number = P.armor): Container {
    const a = Art.actor(id);
    a.update(0);
    const s = Art.unit(id);
    const isHero = id.startsWith('hero.');
    const c = portraitFrame(a.root, { bg: isHero ? 0x3b4656 : 0x2a2230, ring, scale: isHero ? 1.5 : 30 / s.height, offsetY: isHero ? 30 : s.height * 0.42 * (30 / s.height) });
    c.scale.set(size / 40);
    return c;
  },
  unit(id: string): UnitSpec { return ((spec.units as Record<string, UnitSpec>)[id]) ?? { height: 24, hpBarY: -30 }; },
  towerSpec(type: string): TowerSpec { return ((spec.towers as Record<string, TowerSpec>)[type]) ?? { height: 40, aimY: -20, aimSquash: 1 }; },
  slot: spec.slot,
};

function placeholderLabel(id: string) {
  const t = new Text({ text: id, style: { fontFamily: 'system-ui', fontSize: 8, fill: 0xffffff } });
  t.anchor.set(0.5);
  return t;
}
function placeholderTower(id: string): TowerArt {
  const root = new Container();
  root.addChild(new Graphics().roundRect(-16, -30, 32, 34, 4).fill(0x888888).stroke({ width: 2, color: P.ink }), placeholderLabel(id));
  return { root, aim: 0, fire: () => ({ x: 0, y: -20 }), update() {} };
}
function placeholderActor(id: string): ActorArt {
  const root = new Container();
  root.addChild(new Graphics().roundRect(-10, -24, 20, 24, 4).fill(0xff00ff).stroke({ width: 2, color: P.ink }), placeholderLabel(id));
  return { root, facing: 1, moving: false, attack() {}, hit() {}, setCold() {}, update() {} };
}
