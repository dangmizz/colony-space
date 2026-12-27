// Danh mục hình: mỗi tên hình trỏ tới cách vẽ của nó. Từ Phase 1B mọi hình là ảnh trong public/art.
// Thay một món: viết lớp mới theo src/art/types.ts rồi sửa đúng một dòng ở đây. Các món khác giữ nguyên.
// Tên nào chưa có hình thì trả về hình tạm (khối màu có chữ), game vẫn chạy.

import { Container, Graphics, Sprite, Text, Texture } from 'pixi.js';
import spec from '../data/art.json';
import type { ActorArt, FxArt, MapArt, TowerArt } from './types';
import { drawIcon, IconId, portraitFrame } from './icons';
import { P } from './palette';
import { Atlas, atlas, dropAtlas, dropTexture, hasAtlas, loadAtlas, loadTexture, loadedAtlases } from './sprite/atlas';
import { SpriteFrozen, SpriteLaserBeam, SpriteLaserGun, SpriteMachineGun, SpriteShockwave, SpriteTesla } from './sprite/tower';
import { SpriteBarrack, SpriteDroneTower } from './sprite/pads';
import { SpriteBoGi } from './sprite/bogi';
import { SpriteFrames } from './sprite/frames';
import { SpriteBeast, SpriteChuotMay, SpriteCuaXac, SpriteMayGat, SpriteMayHan, SpriteRuoiQuet, SpriteSauMuoi, SpriteTongQuan, SpriteXeUi } from './sprite/robots';
import { SpriteTrooper } from './sprite/trooper';
import { MapInput, PLANS, SpriteMap } from './sprite/maps';
import { RobotBreakFx } from './sprite/fx';

const TOWERS: Record<string, (level: number, form?: string) => TowerArt> = {
  machinegun: (l, f) => new SpriteMachineGun(l, f),
  drone: (l, f) => new SpriteDroneTower(l, f),
  barrack: (l, f) => new SpriteBarrack(l, f),
  frozen: (l, f) => new SpriteFrozen(l, f),
  lasergun: (l, f) => new SpriteLaserGun(l, f),
  laserbeam: (l, f) => new SpriteLaserBeam(l, f),
  shockwave: (l, f) => new SpriteShockwave(l, f),
  tesla: (l, f) => new SpriteTesla(l, f),
};

const ACTORS: Record<string, () => ActorArt> = {
  'hero.an': () => new SpriteTrooper('an'),
  'hero.vy': () => new SpriteTrooper('vy'),
  'hero.bao': () => new SpriteTrooper('bao'),
  'hero.han': () => new SpriteTrooper('han'),
  'hero.loi': () => new SpriteFrames('loi'),
  'hero.ven': () => new SpriteFrames('ven'),
  'hero.quang': () => new SpriteFrames('quang'),
  'hero.chap': () => new SpriteFrames('chap'),
  soldier: () => new SpriteTrooper('linh'),
  para: () => new SpriteTrooper('linh'),
  'enemy.bogi': () => new SpriteBoGi(),
  'enemy.chuotmay': () => new SpriteChuotMay(),
  'enemy.xeui': () => new SpriteXeUi(),
  'enemy.ruoiquet': () => new SpriteRuoiQuet(),
  'enemy.saumuoi': () => new SpriteSauMuoi(),
  'enemy.mayhan': () => new SpriteMayHan(),
  'enemy.maygat': () => new SpriteMayGat(),
  'enemy.baotu': () => new SpriteBeast('dich_nam', 'baotu', 22, 'nhun'),
  'enemy.namno': () => new SpriteBeast('dich_nam', 'namno', 40, 'lach'),
  'enemy.doiquang': () => new SpriteBeast('dich_nam', 'doiquang', 28, 'bay'),
  'enemy.khigai': () => new SpriteBeast('dich_nam', 'khigai', 46, 'nhun'),
  'enemy.rebo': () => new SpriteBeast('dich_nam', 'rebo', 56, 'truon'),
  'enemy.robotkhien': () => new SpriteBeast('dich_cat', 'robotkhien', 42, 'lach', 0),
  'enemy.cuathep': () => new SpriteBeast('dich_cat', 'cuathep', 52, 'cua', 0),
  'enemy.rancat': () => new SpriteBeast('dich_cat', 'rancat', 44, 'truon', 0),
  'enemy.dronekhien': () => new SpriteBeast('dich_cat', 'dronekhien', 28, 'bay', 0),
  'enemy.cotkhien': () => new SpriteBeast('dich_cat', 'cotkhien', 50, 'xich', 0),
  'enemy.menam': () => new SpriteBeast('menam', 'menam', 118, 'nang'),
  'enemy.cuaxac': () => new SpriteCuaXac(),
  'enemy.maybang': () => new SpriteBeast('dich_bac', 'maybang', 48, 'nang', 0),
  'enemy.soithep': () => new SpriteBeast('dich_bac', 'soithep', 44, 'nhun', 0),
  'enemy.xetangco': () => new SpriteBeast('dich_bac', 'xetangco', 60, 'xich', 0),
  'enemy.phasong': () => new SpriteBeast('dich_bac', 'phasong', 54, 'xich', 0),
  // ba mini-boss mượn hình có sẵn, phóng to theo `big` trong enemies.json; chờ hình riêng
  'enemy.thichnghi': () => new SpriteBeast('dich_sg', 'vebinh', 46, 'nang', 0),
  'enemy.tatthap': () => new SpriteBeast('dich_bac', 'phasong', 54, 'xich', 0),
  'enemy.hotong': () => new SpriteBeast('dich_bac', 'xetangco', 60, 'xich', 0),
  'enemy.casau': () => new SpriteBeast('dich_sg', 'casau', 60, 'truon'),
  'enemy.vebinh': () => new SpriteBeast('dich_sg', 'vebinh', 46, 'lach', 0),
  'enemy.ongnano': () => new SpriteBeast('dich_sg', 'ongnano', 26, 'bay', 0),
  'enemy.kelai': () => new SpriteBeast('dich_sg', 'kelai', 60, 'cua'),
  'enemy.tau1': () => new SpriteBeast('tau', 'tau1', 70, 'xich', 0),
  'enemy.tau2': () => new SpriteBeast('tau', 'tau2', 70, 'xich', 0),
  'enemy.tau3': () => new SpriteBeast('tau', 'tau3', 70, 'xich', 0),
  'enemy.tau4': () => new SpriteBeast('tau', 'tau4', 70, 'xich', 0),
  'enemy.tau5': () => new SpriteBeast('tau', 'tau5', 70, 'xich', 0),
  'enemy.tongquan': () => new SpriteTongQuan(),
};

/** Mảnh vỏ khi nổ: bảng ảnh và cỡ. */
export const BREAK: Record<string, { sheet: string; pre?: string; size: number; lift?: number; bio?: boolean }> = {
  'enemy.bogi': { sheet: 'bogi', size: 1 },
  'enemy.chuotmay': { sheet: 'chuotmay', size: 0.85 },
  'enemy.xeui': { sheet: 'xeui', size: 1.5 },
  'enemy.ruoiquet': { sheet: 'ruoiquet', size: 0.8, lift: 30 },
  'enemy.saumuoi': { sheet: 'saumuoi', size: 0.9, bio: true },
  'enemy.mayhan': { sheet: 'mayhan', size: 1.3 },
  'enemy.maygat': { sheet: 'maygat', size: 3 },
  'enemy.baotu': { sheet: 'dich_nam', pre: 'baotu', size: 0.6, bio: true },
  'enemy.namno': { sheet: 'dich_nam', pre: 'namno', size: 1.2, bio: true },
  'enemy.doiquang': { sheet: 'dich_nam', pre: 'doiquang', size: 0.8, lift: 30, bio: true },
  'enemy.khigai': { sheet: 'dich_nam', pre: 'khigai', size: 1.3, bio: true },
  'enemy.rebo': { sheet: 'dich_nam', pre: 'rebo', size: 1.5, bio: true },
  'enemy.robotkhien': { sheet: 'dich_cat', pre: 'robotkhien', size: 1.3 },
  'enemy.cuathep': { sheet: 'dich_cat', pre: 'cuathep', size: 1.4 },
  'enemy.rancat': { sheet: 'dich_cat', pre: 'rancat', size: 1.1 },
  'enemy.dronekhien': { sheet: 'dich_cat', pre: 'dronekhien', size: 0.8, lift: 30 },
  'enemy.cotkhien': { sheet: 'dich_cat', pre: 'cotkhien', size: 1.4 },
  'enemy.menam': { sheet: 'menam', pre: 'menam', size: 3, bio: true },
  'enemy.cuaxac': { sheet: 'cuaxac', pre: 'cuaxac', size: 3.4 },
  'enemy.maybang': { sheet: 'dich_bac', pre: 'maybang', size: 1.4 },
  'enemy.soithep': { sheet: 'dich_bac', pre: 'soithep', size: 1.1 },
  'enemy.xetangco': { sheet: 'dich_bac', pre: 'xetangco', size: 1.6 },
  'enemy.phasong': { sheet: 'dich_bac', pre: 'phasong', size: 1.5 },
  'enemy.thichnghi': { sheet: 'dich_sg', pre: 'vebinh', size: 2 },
  'enemy.tatthap': { sheet: 'dich_bac', pre: 'phasong', size: 2 },
  'enemy.hotong': { sheet: 'dich_bac', pre: 'xetangco', size: 2.1 },
  'enemy.casau': { sheet: 'dich_sg', pre: 'casau', size: 1.5, bio: true },
  'enemy.vebinh': { sheet: 'dich_sg', pre: 'vebinh', size: 1.4 },
  'enemy.ongnano': { sheet: 'dich_sg', pre: 'ongnano', size: 0.5, lift: 30 },
  'enemy.kelai': { sheet: 'dich_sg', pre: 'kelai', size: 1.7 },
  'enemy.tau1': { sheet: 'tau', pre: 'tau1', size: 2.2 },
  'enemy.tau2': { sheet: 'tau', pre: 'tau2', size: 2.2 },
  'enemy.tau3': { sheet: 'tau', pre: 'tau3', size: 2.2 },
  'enemy.tau4': { sheet: 'tau', pre: 'tau4', size: 2.2 },
  'enemy.tau5': { sheet: 'tau', pre: 'tau5', size: 2.2 },
  'enemy.tongquan': { sheet: 'tongquan', pre: 'tongquan', size: 5 },
};

/** Tấm dùng ở mọi cảnh, nạp lúc mở game và giữ luôn. */
const CORE = ['ui', 'fx', 'fx2', 'fx3', 'fx4', 'chandung', 'nguoi', 'tram', 'bogi', 'chuotmay', 'xeui'];
const TOWER_SHEET: Record<string, string> = { machinegun: 'sungmay', drone: 'drone', barrack: 'barrack', frozen: 'frozen', lasergun: 'laser', laserbeam: 'laserbeam', shockwave: 'shockwave', tesla: 'tesla' };
/** Hero vẽ theo khung nằm ở tấm riêng; người còn lại nằm trong tấm 'nguoi'. */
const FRAMED = ['hero.loi', 'hero.ven', 'hero.quang', 'hero.chap'];
/** Tấm ảnh của một tên hình ('tower.tesla', 'enemy.menam', 'hero.ven'); 'menu:x' là gọi thẳng tấm hay ảnh trọn khổ x. */
const sheetOf = (id: string) => (id.startsWith('menu:') ? id.slice(5) : id.startsWith('tower.') ? TOWER_SHEET[id.slice(6)] : FRAMED.includes(id) ? 'khung' : BREAK[id]?.sheet) ?? 'nguoi';
const isPicture = (f: string) => f.endsWith('.webp');
const dropping = new Map<string, Promise<unknown>>(), loading = new Map<string, Promise<unknown>>();
/** Ảnh trọn khổ mỗi tấm 20–40 MB khi giải nén, nên chỉ giữ tấm của cảnh đang mở (xem Art.scene). */
const pictures = new Map<string, Texture>();

export type UnitSpec = { height: number; hpBarY: number; hitRadius?: number; center?: number; attack?: { duration: number; impact: number }; fallSeconds?: number };
export type TowerSpec = { height: number; aimY: number; aimSquash: number };

export const Art = {
  /** Mọi tấm ghép, cho bảng xem hình và bài kiểm. */
  get all(): string[] { return [...new Set([...CORE, ...Object.values(TOWER_SHEET), ...Object.values(BREAK).map(b => b.sheet), 'khung', 'do', 'menu', 'kynang', 'heroto', 'vatthe', 'vatthe4', 'tuabin', 'xalan'])]; },
  /** Các tấm ghép cần cho một danh sách tên hình. */
  sheetsOf(ids: string[]): string[] { return [...new Set(ids.map(sheetOf))]; },
  /** Bộ nhớ ảnh đang giữ, MB, gồm cả các bản thu nhỏ (mipmap). */
  get megabytes() { let n = 0; for (const s of [...pictures.values(), ...loadedAtlases().map(a => atlas(a).image)]) n += s.source.pixelWidth * s.source.pixelHeight; return n * 16 / 3 / 1048576; },
  ready(files: string[]) { return files.every(f => (isPicture(f) ? pictures.has(f) : hasAtlas(f))); },
  /** Nạp ảnh cho cảnh sắp mở: 'x.webp' là ảnh trọn khổ, còn lại là tên tấm ghép. */
  async need(files: string[]): Promise<void> {
    await Promise.all(files.map(async f => {
      await dropping.get(f);
      if (Art.ready([f])) return;
      // hai nơi cùng gọi một tấm thì chung một lượt nạp; tách riêng thì lượt về sau có thể giữ phải ảnh vừa bị bỏ
      let p = loading.get(f);
      if (!p) { p = (isPicture(f) ? loadTexture(f).then(t => pictures.set(f, t)) : loadAtlas(f)).finally(() => loading.delete(f)); loading.set(f, p); }
      await p;
    }));
  },
  /** Bỏ mọi ảnh không thuộc cảnh đang mở (trừ tấm dùng chung). Gọi sau khi cảnh cũ đã huỷ. */
  keep(files: string[]) {
    const drop = (f: string, p: Promise<unknown>) => { dropping.set(f, p); void p.finally(() => dropping.delete(f)); };
    for (const f of [...pictures.keys()]) if (!files.includes(f)) { pictures.delete(f); drop(f, dropTexture(f)); }
    for (const a of loadedAtlases()) if (!files.includes(a) && !CORE.includes(a)) drop(a, dropAtlas(a));
  },
  /** Ảnh nền của một màn. */
  mapFile(name: string) { return (PLANS[name] ?? PLANS.saltflat).image; },
  /** Nạp các tấm dùng chung. Gọi một lần trước khi vào game; onStep nhận phần đã xong (0..1). */
  async load(onStep?: (done: number) => void): Promise<void> {
    let n = 0; const all = CORE.length;
    const step = <T>(p: Promise<T>) => p.then(v => { onStep?.(++n / all); return v; });
    await Promise.all(CORE.map(a => step(loadAtlas(a))));
  },
  sheet(name: string): Atlas { return atlas(name); },
  /** Ảnh trọn khổ (màn mở máy, truyện tranh, bản đồ vùng). */
  picture(name: string): Sprite { return new Sprite(pictures.get(`${name}.webp`) ?? Texture.WHITE); },
  tower(type: string, level: number, form = ''): TowerArt { return (has('tower.' + type) && TOWERS[type]?.(level, form)) || placeholderTower(type); },
  actor(id: string): ActorArt { return (has(id) && ACTORS[id]?.()) || placeholderActor(id); },
  /** Cỡ thân của một con địch theo điểm bản đồ, không tính bóng và quầng sáng. Tấm ảnh phải nạp rồi. */
  body(id: string): { w: number; h: number } { const b = BREAK[id], m = atlas(b.sheet).meta, f = m.frames[(b.pre ? b.pre + '.' : '') + 'F.than']; return f ? { w: f[2] / m.px, h: f[3] / m.px } : { w: 40, h: Art.unit(id).height }; },
  death(id: string): FxArt { const b = BREAK[id] ?? BREAK['enemy.bogi']; return new RobotBreakFx(b.sheet, b.size, b.pre, b.bio); },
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
  /** Ô vuông cùng khung chân dung nhưng chỉ có biểu tượng, cho người nói qua bộ đàm. */
  badge(id: IconId, size = 40, line: number = P.amber): Container {
    const c = portraitFrame(Art.icon(id, 26), line);
    c.scale.set(size / 40);
    return c;
  },
  unit(id: string): UnitSpec { return ((spec.units as Record<string, UnitSpec>)[id]) ?? { height: 24, hpBarY: -30 }; },
  towerSpec(type: string): TowerSpec { return ((spec.towers as Record<string, TowerSpec>)[type]) ?? { height: 40, aimY: -20, aimSquash: 1 }; },
  slot: spec.slot,
};

/** Tấm chưa nạp thì vẽ hình tạm và báo lỗi, không để trận dừng. Bài kiểm coi dòng này là hỏng. */
function has(id: string) { const ok = hasAtlas(sheetOf(id)); if (!ok) console.error(`Chưa nạp tấm "${sheetOf(id)}" cho ${id}`); return ok; }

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
