// Danh mục hình: mỗi tên hình trỏ tới cách vẽ của nó. Từ Phase 1B mọi hình là ảnh trong public/art.
// Thay một món: viết lớp mới theo src/art/types.ts rồi sửa đúng một dòng ở đây. Các món khác giữ nguyên.
// Tên nào chưa có hình thì trả về hình tạm (khối màu có chữ), game vẫn chạy.

import { Container, Graphics, Sprite, Text, Texture } from 'pixi.js';
import spec from '../data/art.json';
import type { ActorArt, FxArt, MapArt, TowerArt } from './types';
import { drawIcon, IconId, portraitFrame } from './icons';
import { P } from './palette';
import { Atlas, atlas, loadAtlas, loadTexture } from './sprite/atlas';
import { SpriteFrozen, SpriteLaserGun, SpriteMachineGun } from './sprite/tower';
import { SpriteBarrack, SpriteDroneTower } from './sprite/pads';
import { SpriteBoGi } from './sprite/bogi';
import { SpriteChuotMay, SpriteMayGat, SpriteMayHan, SpriteRuoiQuet, SpriteSauMuoi, SpriteXeUi } from './sprite/robots';
import { SpriteTrooper } from './sprite/trooper';
import { MapInput, PLANS, SpriteMap } from './sprite/maps';
import { RobotBreakFx } from './sprite/fx';

const TOWERS: Record<string, (level: number, form?: string) => TowerArt> = {
  machinegun: (l, f) => new SpriteMachineGun(l, f),
  drone: (l, f) => new SpriteDroneTower(l, f),
  barrack: (l, f) => new SpriteBarrack(l, f),
  frozen: (l, f) => new SpriteFrozen(l, f),
  lasergun: (l, f) => new SpriteLaserGun(l, f),
};

const ACTORS: Record<string, () => ActorArt> = {
  'hero.an': () => new SpriteTrooper('an'),
  'hero.vy': () => new SpriteTrooper('vy'),
  'hero.bao': () => new SpriteTrooper('bao'),
  soldier: () => new SpriteTrooper('linh'),
  para: () => new SpriteTrooper('linh'),
  'enemy.bogi': () => new SpriteBoGi(),
  'enemy.chuotmay': () => new SpriteChuotMay(),
  'enemy.xeui': () => new SpriteXeUi(),
  'enemy.ruoiquet': () => new SpriteRuoiQuet(),
  'enemy.saumuoi': () => new SpriteSauMuoi(),
  'enemy.mayhan': () => new SpriteMayHan(),
  'enemy.maygat': () => new SpriteMayGat(),
};

/** Mảnh vỏ khi nổ: bảng ảnh và cỡ. */
export const BREAK: Record<string, { sheet: string; size: number; lift?: number; bio?: boolean }> = {
  'enemy.bogi': { sheet: 'bogi', size: 1 },
  'enemy.chuotmay': { sheet: 'chuotmay', size: 0.85 },
  'enemy.xeui': { sheet: 'xeui', size: 1.5 },
  'enemy.ruoiquet': { sheet: 'ruoiquet', size: 0.8, lift: 30 },
  'enemy.saumuoi': { sheet: 'saumuoi', size: 0.9, bio: true },
  'enemy.mayhan': { sheet: 'mayhan', size: 1.3 },
  'enemy.maygat': { sheet: 'maygat', size: 3 },
};

const ATLASES = ['sungmay', 'frozen', 'drone', 'barrack', 'bogi', 'chuotmay', 'xeui', 'nguoi', 'chandung', 'tram', 'fx', 'fx2', 'fx3', 'ui', 'laser', 'ruoiquet', 'saumuoi', 'mayhan', 'maygat', 'tuabin'];
const PICTURES = ['man_1.webp', 'man_2.webp', 'man_3.webp', 'man_4.webp', 'momay.webp', 'bandovung.webp', 'truyen0.webp', 'truyen1.webp', 'truyen2.webp', 'truyen3.webp'];
const pictures = new Map<string, Texture>();

export type UnitSpec = { height: number; hpBarY: number; hitRadius?: number; center?: number; attack?: { duration: number; impact: number }; fallSeconds?: number };
export type TowerSpec = { height: number; aimY: number; aimSquash: number };

export const Art = {
  /** Nạp mọi ảnh. Gọi một lần trước khi vào game; onStep nhận phần đã xong (0..1). */
  async load(onStep?: (done: number) => void): Promise<void> {
    let n = 0; const all = ATLASES.length + PICTURES.length;
    const step = <T>(p: Promise<T>) => p.then(v => { onStep?.(++n / all); return v; });
    await Promise.all([...ATLASES.map(a => step(loadAtlas(a))), ...PICTURES.map(f => step(loadTexture(f)).then(t => pictures.set(f, t)))]);
  },
  sheet(name: string): Atlas { return atlas(name); },
  /** Ảnh trọn khổ (màn mở máy, truyện tranh, bản đồ vùng). */
  picture(name: string): Sprite { return new Sprite(pictures.get(`${name}.webp`) ?? Texture.WHITE); },
  tower(type: string, level: number, form = ''): TowerArt { return TOWERS[type]?.(level, form) ?? placeholderTower(type); },
  actor(id: string): ActorArt { return ACTORS[id]?.() ?? placeholderActor(id); },
  death(id: string): FxArt { const b = BREAK[id] ?? BREAK['enemy.bogi']; return new RobotBreakFx(b.sheet, b.size); },
  map(name: string, o: MapInput): MapArt { const p = PLANS[name] ?? PLANS.saltflat; return new SpriteMap(o, p, pictures.get(p.image) ?? Texture.WHITE); },
  icon(id: IconId, size = spec.icons.base, tint?: number): Container { const c = drawIcon(id, tint); c.scale.set(size / spec.icons.base); return c; },
  /** Hình tháp đứng yên cao đúng `size`, gốc ở giữa, làm biểu tượng nút xây. */
  towerIcon(type: string, size: number, level = 1, form = ''): Container {
    const t = Art.tower(type, level, form);
    t.aim = 0.47; t.update(0);
    const h = level > 1 ? Math.max(Art.towerSpec(type).height, t.root.height * 0.92, t.root.width * 0.8) : Art.towerSpec(type).height;
    const c = new Container(), inner = new Container();
    inner.addChild(t.root); if (t.air) inner.addChild(t.air);
    inner.scale.set(size / h); inner.y = size * (h / 2 - 10) / h;
    c.addChild(inner);
    return c;
  },
  /** Chân dung vát góc của hero, cỡ size điểm. */
  portrait(id: string, size = 40, line: number = P.amber): Container {
    const inner = new Container(), s = atlas('chandung').sprite(id.replace('hero.', ''), false, inner);
    s.anchor.set(0.5); s.scale.set(38 / s.texture.width);
    const c = portraitFrame(inner, line);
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
