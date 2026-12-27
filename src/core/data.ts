// Kiểu dữ liệu đọc từ các tệp JSON, và bối cảnh (Ctx) suy ra từ chúng.
// Lõi mô phỏng không đụng tới DOM hay PixiJS, chạy được trong Node.

import rules from '../data/rules.json';
import towers from '../data/towers.json';
import enemies from '../data/enemies.json';
import heroes from '../data/heroes.json';
import upgrades from '../data/upgrades.json';
import items from '../data/items.json';
import level1 from '../data/levels/level1.json';
import level2 from '../data/levels/level2.json';
import level3 from '../data/levels/level3.json';
import level4 from '../data/levels/level4.json';
import level5 from '../data/levels/level5.json';
import level6 from '../data/levels/level6.json';
import level7 from '../data/levels/level7.json';
import level8 from '../data/levels/level8.json';
import level9 from '../data/levels/level9.json';
import level10 from '../data/levels/level10.json';
import level11 from '../data/levels/level11.json';
import level12 from '../data/levels/level12.json';
import level13 from '../data/levels/level13.json';
import level14 from '../data/levels/level14.json';
import level15 from '../data/levels/level15.json';
import level16 from '../data/levels/level16.json';
import level17 from '../data/levels/level17.json';
import level18 from '../data/levels/level18.json';
import level19 from '../data/levels/level19.json';
import level20 from '../data/levels/level20.json';
import { Path, Vec } from './path';
import { CA, type CaDef, caLevel, caVariant, Mode, variant } from './modes';
import { Build, buildHero, Perk } from './growth';

export type DamageGroup = 'physical' | 'laser' | 'electric' | 'cold' | 'control';

export interface SkillDef { icon: string; name: string; blurb: string; add: Record<string, number[]> }
export interface FormDef { icon: string; name: string; blurb: string; set: Record<string, number | string>; skills: SkillDef[] }
export interface TowerDef {
  name: string; group: DamageGroup; cost: number; blurb?: string;
  damage?: number; interval?: number; range?: number; air?: boolean;
  projectile?: 'hitscan' | 'shell' | 'shard' | 'beam' | 'ray' | 'wave' | 'chain';
  /** Laser Beam: sát thương tăng thêm `ramp` lần gốc sau `rampSeconds` giữ một mục tiêu. Tesla: số con sét nhảy qua. Shockwave: giây choáng. */
  ramp?: number; rampSeconds?: number; jumps?: number; stunSeconds?: number;
  /** Nhắm con khoẻ nhất trong tầm thay vì con gần trạm nhất. */
  target?: 'strong';
  /** Laser Gun: số tia và hệ số sát thương mỗi tia theo cấp; phần sát thương lên con khác trên đường tia. */
  beams?: number[]; beamMult?: number[]; soldierMult?: number[]; pierceLine?: number;
  /** Số drone, số bom mỗi con và hệ số sát thương theo cấp. Cả đội bay ra cùng lúc; `interval` là cả chuyến kể cả nạp bom. */
  drones?: number[]; bombs?: number[]; droneMult?: number[];
  splashRadius?: number; flightSeconds?: number; slowPct?: number; slowSeconds?: number;
  /** Hai dạng cấp 4: `set` thay số, mỗi kỹ năng cộng thêm theo bậc 1–3. */
  forms?: Record<string, FormDef>;
  soldiers?: number; soldierHp?: number; soldierDps?: number; respawnSeconds?: number; rallyRange?: number;
}
export interface EnemyDef {
  name: string; hp: number; speed: number; armor: number; gold: number; lives: number; blurb?: string;
  dps: number; spacing: number; size: number; shield?: number; insulated?: boolean; flying?: boolean;
  /** Dáng đi: đi `on` giây rồi khựng `off` giây còn `k` lần tốc độ. */
  gait?: { on: number; off: number; k: number };
  /** Còn dưới `below` phần máu thì chạy nhanh `k` lần. */
  rage?: { below: number; k: number };
  /** Địch chui ngầm: lộ diện thì còn chừng này lần tốc độ. */
  surface?: number;
  /** Tự hồi máu mỗi giây khi không bị lạnh. */
  regen?: number;
  heal?: { radius: number; perSecond: number; /** Chữa được cả boss (toa sửa chữa). */ boss?: boolean };
  /** Người Máy Băng: không bị chậm, không đóng băng. */
  coldproof?: boolean;
  /** Pháo nhắm người phe ta trong tầm. */
  gun?: { range: number; every: number; damage: number; radius: number; daze: number };
  /** Máy Phá Sóng: tắt tháp gần nhất. */
  blackout?: { radius: number; every: number; seconds: number; /** Báo trước chừng này giây; hero đứng sát hoặc EMP thì hỏng nhịp. Có báo trước thì choáng không ngăn được. */ warn?: number; /** Số tháp tắt mỗi nhịp. */ towers?: number };
  /** Mini-boss: chỉ vào trận qua khối `elite` của màn. */
  elite?: boolean;
  /** Vào trận đã kháng hệ người chơi xây nhiều nhất; mỗi lần mất một nấc máu thì đổi sang kháng hệ sát thương vừa gây đau nhất. */
  adapt?: { steps: number; resist: number };
  /** Đồng bọn quanh nó chịu ít sát thương hơn chừng này. */
  escort?: { radius: number; cut: number };
  /** Phóng to hình. */
  big?: number;
  /** Kẻ Lai: còn dưới `below` phần máu thì đổi kiểu phòng thủ. */
  morph?: { below: number; armor: number; insulated: boolean };
  /** Không ai chặn được, ủi qua là đau. */
  plough?: boolean;
  shieldRegen?: number;
  /** Đoàn tàu: `car` là số toa (đầu tàu 1), `tail` các toa kéo theo, `gap` khoảng cách toa. */
  car?: number; tail?: string[]; gap?: number;
  /** Tổng Quản: mỗi giai đoạn một kiểu phòng thủ, bắt đầu khi máu còn `at`; `call` là quân gọi thêm. */
  phases?: { at: number; name: string; armor: number; insulated?: boolean; shield?: number; shieldRegen?: number; regen?: number; call?: { every: number; groups: { enemy: string; count: number; path: number; interval?: number }[] } }[];
  boss?: boolean;
  /** Dị Thể: chết thì toé bào tử thay vì vỡ vỏ máy. */
  bio?: boolean;
  /** Chết là nổ: đau và choáng phe ta đứng gần. */
  burst?: { radius: number; damage: number; daze: number };
  /** Nhảy qua đầu người chặn. */
  leap?: { dist: number; every: number };
  /** Chui ngầm: tháp không nhắm được tới khi có người đứng gần. */
  burrow?: boolean;
  /** Cấp khiên cho đồng bọn quanh mình. */
  ward?: { radius: number; every: number; amount: number };
  /** Mẹ Nấm: phủ bào tử lên ô tháp, đẻ thêm bầy. Cua Xác Tàu: chui ra khỏi vỏ, quăng container, nện đất. */
  spore?: { every: number; seconds: number; count: number[] };
  brood?: { every: number; enemy: string; count: number };
  husk?: { every: number; open: number };
  toss?: { every: number };
  slam?: { every: number; radius: number; damage: number; daze: number };
  reap?: { every: number; windup: number; radius: number; heroDamage: number; jam: number };
  salt?: { every: number; radius: number; seconds: number };
}
export interface HeroDef {
  name: string; title: string; hp: number; speed: number; attack: 'melee' | 'ranged'; blurb?: string;
  damage: number; interval: number; range: number; group: DamageGroup; respawnSeconds: number; regenPerSecond: number;
  ult?: { /** Không Độ: địch đang đóng băng chịu thêm chừng này sát thương. */ brittle?: number; name: string; blurb: string; cooldown: number; kind: 'wall' | 'strike' | 'rain' | 'zero' | 'storm' | 'pack' | 'line' | 'over'; seconds: number; haste?: number; strikes?: number; dogs?: number; damage?: number; half?: number; dps?: number; radius?: number };
  /** Kỹ năng tự chạy của Bảo: Cắm Chốt, Lựu Đạn, Xả Đạn, Đạn Nóng. */
  skills?: { steady: { after: number; haste: number }; grenade: { every: number; damage: number; radius: number }; burst: { every: number; seconds: number; haste: number }; burn: { dps: number; seconds: number } };
  /** Hiệu ứng từ cấp và trang bị; buildHero điền vào lúc mở trận. */
  perk?: Perk;
  /** Bay: đi nhanh, không chặn đường và không bị đánh. */
  flies?: boolean;
  /** Đòn thường làm lạnh. */
  chill?: { pct: number; seconds: number };
  /** Kỹ năng tự chạy của Hàn, Lôi, Vện. */
  kit?: {
    snow?: { every: number; damage: number; radius: number; seconds: number }; mend?: { every: number; heal: number; radius: number }; frostSkin?: number;
    smite?: { every: number; damage: number; radius: number; stun: number }; charge?: { radius: number; haste: number };
    pounce?: { every: number; damage: number; stun: number }; bark?: { every: number; radius: number; stun: number }; sniff?: number; fetch?: { radius: number; gold: number };
    whirl?: { every: number; damage: number; radius: number }; dash?: { every: number; damage: number; dist: number }; riposte?: number; sear?: { dps: number; seconds: number };
    turret?: { every: number; seconds: number; damage: number; range: number }; fix?: { every: number; radius: number }; hack?: { every: number; seconds: number; radius: number }; magnet?: { radius: number; slow: number };
  };
}
export interface ItemDef { id: string; name: string; desc: string; cost: number; point?: boolean; fromChapter?: number }
export interface WaveGroup { enemy: string; count: number; delay?: number; interval?: number; path?: number }
export interface SlotDef { at?: number; side?: number; path?: number; x?: number; y?: number; barge?: { x: number; y: number; /** Các điểm trên tim kênh giữa hai bến. */ via?: number[][] }; /** Ô khoá: trả chừng này vàng mới dùng được. */ lock?: number; /** Thuộc mặt trận mở thêm thứ mấy (từ 1). */ stage?: number }
export interface TipDef { wave: number; when: 'build' | 'before' | 'start'; id: string }
export interface LevelDef {
  id: string; name: string; world: { width: number; height: number }; map: string;
  paths: { points: [number, number][] }[]; cornerRadius: number; roadWidth: number;
  slotOffset: number; slots: SlotDef[];
  heroes: { id: string; x?: number; y?: number; at?: number; side?: number; path?: number; joinWave?: number }[];
  /** Hero nhập đội sau khi thắng màn này. */
  joined?: string[];
  towers: string[]; maxTowerLevel: number; gold: number; lives: number; waveBonus: number;
  /** Màn boss: tính tái chiếm theo mức boss. */
  boss?: boolean;
  /** Hero dùng được tuyệt chiêu ở màn này (từ màn 3). */
  ults?: boolean;
  /** Ca trực mà màn này được dựng cho. */
  ca?: CaDef;
  /** Màn đang thử từ trình sửa màn: không ghi tiến trình. */
  test?: boolean;
  dropFromWave: number; bargeEvery?: number;
  /** Phản Ứng đã mở ở màn này; không ghi thì chỉ có Vỡ Vụn. */
  reactions?: string[];
  /** Tuabin gãy: chạm để quét một đoạn đường quanh (cx, cy). */
  turbine?: { x: number; y: number; cx: number; cy: number; radius: number; damage: number; push: number; stun: number; cooldown: number };
  /** Chương (vùng) 1–5. */
  chapter?: number;
  /** Dốc: trên đoạn từ `from` tới `to` của đường `path`, tốc độ nhân `mult`. */
  slopes?: { path: number; from: number; to: number; mult: number }[];
  /** Sương: địch trong đám sương thì tháp không nhắm được, trừ khi có hero đứng trong `light` điểm. */
  fog?: { light: number; clouds: { x: number; y: number; r: number }[] };
  /** Cổng: người chơi đóng một ngả, đổi được sau mỗi `every` đợt. */
  gates?: { every: number; at: { x: number; y: number }[] };
  /** Bão cát: cứ `every` đợt thì lối đang mở bị lấp, mở lối kế. */
  shift?: { every: number };
  /** Đêm: tầm tháp nhân `mult` trừ khi nằm trong đèn đã bật. */
  night?: { mult: number };
  lamps?: { x: number; y: number; r: number; cost: number }[];
  /** Gió đổi chiều sau mỗi `every` đợt: đẩy địch bay nhanh hoặc chậm, và lệch bom drone. */
  wind?: { every: number; /** Đợt đầu tiên có gió; trước đó trời lặng để người chơi kịp dựng tháp. Thử thách bỏ qua. */ from?: number; speed: number; drift: number };
  /** Cẩu container: đổi giữa đường 0 (ngắn) và đường 1 (vòng); `fork` là quãng hai đường còn chung. */
  crane?: { x: number; y: number; fork: number; cooldown: number };
  /** Mặt trận mở thêm: từ đợt `wave` thì lối `path` thông; `cover` là vùng còn khuất trước lúc đó. */
  stages?: { wave: number; path: number; name: string; text: string; cover: { x: number; y: number; r: number }[] }[];
  /** Tàu không người lái chạy theo đường thẳng cắt ngang bản đồ. */
  rail?: { from: [number, number]; to: [number, number]; half: number; first: number; every: number; warn: number; damage: number; heroDamage: number };
  /** Hẻm tắt: tới quãng `fork` trên đường 0, không ai đứng quanh (x, y) thì địch rẽ sang đường 1. */
  alley?: { x: number; y: number; r: number; fork: number };
  /** Mưa axit: đổi trạng thái sau mỗi `every` đợt; sét nhảy thêm `jumps`, tầm laser nhân `laser`. */
  rain?: { every: number; jumps: number; laser: number };
  /** Nhịp đi riêng của màn: nhân tốc độ hero và địch (hoạt hình chân chạy theo). */
  pace?: { hero: number; enemy: number };
  /** Đòn bắn kiểu mới: vệt đạn bay thấy được, vỏ đạn, xác nằm lại, chữ kêu. */
  juice?: boolean;
  /** Màn kết truyện. */
  finale?: boolean;
  /** Thử thách hoặc Vô Tận dựng từ màn này (modes.ts): nhân máu địch, máu tăng theo đợt, số tháp tối đa. */
  mode?: Mode; hpMult?: number; /** Nhân thêm máu địch ở Huyền Thoại, dò bằng tools/can-man.ts. */ legend?: number; /** Máu địch nhân dần từ sau đợt `from`; `max` là trần. Có `max` thì boss đứng ngoài, vì máu boss chỉnh riêng. */ hpGrowth?: { from: number; rate: number; max?: number; /** Huyền Thoại: nhân thêm máu ở nửa sau trận, vào đủ sau `from` ba đợt; đầu trận và boss đứng ngoài. */ legend?: number }; maxTowers?: number;
  waves: WaveGroup[][];
  /** Mẫu mini-boss (chế độ thường): thêm mini-boss, bớt quân thường đúng bằng lượng máu ấy, địch nặng lì đòn khống chế. `fast` nhân số địch chạy nhanh; `hp`, `legend` thay hpMult, legend của màn. */
  elite?: { hp?: number; legend?: number; fast: number; add: (WaveGroup & { wave: number })[] };
}
export interface UpgradeDef { id: string; branch: string; tier: number; name: string; desc: string; cost: number; effect: Record<string, number> }
export type Rules = typeof rules;

export const DATA = {
  rules: rules as Rules,
  towers: towers as unknown as Record<string, TowerDef>,
  enemies: enemies as Record<string, EnemyDef>,
  heroes: heroes as Record<string, HeroDef>,
  upgrades: upgrades as unknown as UpgradeDef[],
  items: items as ItemDef[],
  levels: { level1: level1 as unknown as LevelDef, level2: level2 as unknown as LevelDef, level3: level3 as unknown as LevelDef, level4: level4 as unknown as LevelDef, level5: level5 as unknown as LevelDef, level6: level6 as unknown as LevelDef, level7: level7 as unknown as LevelDef, level8: level8 as unknown as LevelDef, level9: level9 as unknown as LevelDef, level10: level10 as unknown as LevelDef, level11: level11 as unknown as LevelDef, level12: level12 as unknown as LevelDef, level13: level13 as unknown as LevelDef, level14: level14 as unknown as LevelDef, level15: level15 as unknown as LevelDef, level16: level16 as unknown as LevelDef, level17: level17 as unknown as LevelDef, level18: level18 as unknown as LevelDef, level19: level19 as unknown as LevelDef, level20: level20 as unknown as LevelDef } as Record<string, LevelDef>,
  levelOrder: ['level1', 'level2', 'level3', 'level4', 'level5', 'level6', 'level7', 'level8', 'level9', 'level10', 'level11', 'level12', 'level13', 'level14', 'level15', 'level16', 'level17', 'level18', 'level19', 'level20'],
};

for (const c of CA.list) DATA.levels[caLevel(c.id)] = caVariant(DATA.levels[c.level], c);

/** Tác động gộp của các nâng cấp ngoài trận đã mua. */
export interface Mods {
  towerRange: number; buildDiscount: number; sellRefund: number; towerDamage: number; towerHaste: number; skillDiscount: number; upgradeDiscount: number;
  heroHp: number; heroSpeed: number; heroRespawn: number; heroSkill: number; ultHaste: number; ultHeal: number; heroRegen: number;
  dropSoldiers: number; dropHp: number; dropCooldown: number; dropAir: number; dropExplode: number; dropStay: number; dropArmor: number; dropDps: number;
  reactionPower: number; startGold: number; reactionQuick: number; reactionGold: number; reactionSpread: number; reactionHero: number;
}
export const NO_MODS: Mods = {
  towerRange: 0, buildDiscount: 0, sellRefund: 0, towerDamage: 0, towerHaste: 0, skillDiscount: 0, upgradeDiscount: 0,
  heroHp: 0, heroSpeed: 0, heroRespawn: 0, heroSkill: 0, ultHaste: 0, ultHeal: 0, heroRegen: 0,
  dropSoldiers: 0, dropHp: 0, dropCooldown: 0, dropAir: 0, dropExplode: 0, dropStay: 0, dropArmor: 0, dropDps: 0,
  reactionPower: 0, startGold: 0, reactionQuick: 0, reactionGold: 0, reactionSpread: 0, reactionHero: 0,
};

/** Mua được nút này chưa: đủ nút dưới nó trong nhánh, và bậc nào có hai nút thì chỉ chọn một. */
export function upgradeOpen(owned: string[], u: UpgradeDef) {
  const mates = DATA.upgrades.filter(o => o.branch === u.branch);
  if (u.tier > 0 && !mates.some(o => o.tier === u.tier - 1 && owned.includes(o.id))) return false;
  return !mates.some(o => o.tier === u.tier && o.id !== u.id && owned.includes(o.id));
}

export function modsFrom(ids: string[]): Mods {
  const m = { ...NO_MODS };
  for (const id of ids) {
    const u = DATA.upgrades.find(u => u.id === id);
    if (!u) continue;
    for (const [k, v] of Object.entries(u.effect)) if (k in m) (m as any)[k] += v;
  }
  return m;
}

export interface Ctx {
  rules: Rules;
  towers: Record<string, TowerDef>;
  enemies: Record<string, EnemyDef>;
  heroes: Record<string, HeroDef>;
  level: LevelDef;
  mods: Mods;
  /** Địch nặng lì đòn khống chế của tháp (màn mẫu mini-boss). */
  heavy: boolean;
  /** Cấp, nhánh và đồ của hero trong trận này; rỗng là hero cấp 1. */
  builds: Record<string, Build>;
  paths: Path[];
  /** Đường chính (đường số 0), giữ để mã cũ dùng. */
  path: Path;
  /** Vị trí gốc của mỗi ô; ô xà lan có thêm vị trí thứ hai. */
  slots: Vec[];
  slotAlt: (Vec | null)[];
  /** Đường trôi của xà lan, từ bến đầu tới bến cuối. */
  bargeWay: Vec[];
  heroStarts: Vec[];
  dt: number;
}

const bulk = (g: WaveGroup) => g.count * (DATA.enemies[g.enemy].hp + (DATA.enemies[g.enemy].shield ?? 0));
/** Màn mẫu mini-boss: trộn khối `elite` vào các đợt. Thử thách, Vô Tận, Ca trực dùng nguyên màn gốc. */
export function withElites(L: LevelDef): LevelDef {
  const E = L.elite; if (!E) return L;
  const waves = L.waves.map((w, i) => {
    const add = E.add.filter(a => a.wave === i + 1).map(({ wave: _, ...g }) => g), slim = w.map(g => (g.count > 2 && DATA.enemies[g.enemy].speed >= 100 ? { ...g, count: Math.max(2, Math.round(g.count * E.fast)) } : g));
    if (!add.length) return slim;
    const total = slim.reduce((a, g) => a + bulk(g), 0), k = Math.max(0.35, 1 - add.reduce((a, g) => a + bulk(g), 0) / total);
    return [...slim.map(g => (DATA.enemies[g.enemy].boss ? g : { ...g, count: Math.max(1, Math.round(g.count * k)) })), ...add];
  });
  return { ...L, waves, hpMult: E.hp ?? L.hpMult, legend: E.legend ?? L.legend };
}

/** Tốc độ địch ở một màn: màn có `pace` riêng thì theo màn, không thì theo mức chung. */
export const enemyPace = (level: LevelDef) => level.pace?.enemy ?? DATA.rules.pace.enemy;
export function makeCtx(levelId: string, mods: Mods = NO_MODS, mode?: Mode, builds: Record<string, Build> = {}): Ctx {
  if (!DATA.levels[levelId]) throw new Error('Không có màn ' + levelId);
  const src = DATA.levels[levelId], pilot = !!src.elite && !mode && !src.mode, level = pilot ? withElites(src) : variant(src, mode);
  const paths = level.paths.map(p => new Path(p.points, level.cornerRadius));
  const place = (s: { x?: number; y?: number; at?: number; side?: number; path?: number }) => {
    if (s.x !== undefined && s.y !== undefined) return { x: s.x, y: s.y };
    const p = paths[s.path ?? 0].at(s.at ?? 0);
    const side = s.side ?? 0;
    return { x: p.x + p.nx * side * level.slotOffset, y: p.y + p.ny * side * level.slotOffset };
  };
  const slots = level.slots.map(place);
  const slotAlt = level.slots.map(s => (s.barge ? { x: s.barge.x, y: s.barge.y } : null));
  const bi = level.slots.findIndex(s => s.barge), bargeWay = bi < 0 ? [] : [{ x: slots[bi].x, y: slots[bi].y }, ...(level.slots[bi].barge!.via ?? []).map(([x, y]) => ({ x, y })), slotAlt[bi]!];
  const heroStarts = level.heroes.map(place);
  const pace = <T extends { speed: number }>(all: Record<string, T>, k?: number) => (k ? Object.fromEntries(Object.entries(all).map(([id, d]) => [id, { ...d, speed: d.speed * k }])) : all);
  const grown = Object.fromEntries(Object.entries(DATA.heroes).map(([id, d]) => [id, builds[id] ? buildHero(id, d, builds[id]) : d]));
  return {
    rules: DATA.rules, towers: DATA.towers, enemies: pace(DATA.enemies, enemyPace(level)), heroes: pace(grown, level.pace?.hero ?? DATA.rules.pace.hero),
    level, mods, heavy: pilot, builds, paths, path: paths[0], slots, slotAlt, bargeWay, heroStarts, dt: 1 / DATA.rules.tickRate,
  };
}

export interface Diff { name: string; hp: number; gold: number; bounty: number; elite: number }
/** Độ khó ở một màn: từ chương 2, mức nào có `late` thì lấy số riêng đó. */
export function diffOf(level: LevelDef, i: number): Diff {
  const D = DATA.rules.difficulty[i] as Diff & { late?: Partial<Diff> };
  const d = (level.chapter ?? 1) > 1 && D.late ? { ...D, ...D.late } : D, k = level.legend ?? 1;
  // màn nào Huyền Thoại lệch quá so với Lính Dù thì chỉnh riêng; mức Tinh Nhuệ đi nửa đường
  return i < 2 || k === 1 ? d : { ...d, hp: Math.round(d.hp * (i === 3 ? k : Math.sqrt(k)) * 100) / 100 };
}

/** Máu địch thường nhân thêm ở nửa sau trận: chỉ hai mốc khó nhất, Cựu Binh đi nửa đường. */
export function lateHp(level: LevelDef, diff: number, wave: number): number {
  const G = level.hpGrowth, k = diff < 2 ? 1 : diff === 3 ? G?.legend ?? 1 : Math.sqrt(G?.legend ?? 1);
  return G ? 1 + (k - 1) * Math.min(1, Math.max(0, wave - G.from) / 3) : 1;
}

/** Khoảng cách trên mặt đất nhìn nghiêng: tầm bắn là hình elip, dọc chỉ bằng 0,7 ngang. */
export function groundDist(ctx: Ctx, dx: number, dy: number) { return Math.hypot(dx, dy / ctx.rules.groundSquash); }

/** Điểm gần nhất trên mọi đường. */
export function nearestOnPaths(ctx: Ctx, x: number, y: number, open?: (path: number) => boolean): { dist: number; along: number; path: number; x: number; y: number } {
  let best = { dist: Infinity, along: 0, path: 0, x, y };
  ctx.paths.forEach((p, i) => {
    if (open && !open(i)) return;
    const n = p.nearest(x, y);
    if (n.dist < best.dist) { const q = p.at(n.along); best = { dist: n.dist, along: n.along, path: i, x: q.x, y: q.y }; }
  });
  return best;
}

/** Số sao theo mạng còn lại. */
export function starsFor(rules: Rules, lives: number): number {
  const s = rules.stars;
  return lives >= s.three ? 3 : lives >= s.two ? 2 : lives >= 1 ? 1 : 0;
}
