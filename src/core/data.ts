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
import { Path, Vec } from './path';

export type DamageGroup = 'physical' | 'laser' | 'electric' | 'cold' | 'control';

export interface SkillDef { icon: string; name: string; blurb: string; add: Record<string, number[]> }
export interface FormDef { icon: string; name: string; blurb: string; set: Record<string, number | string>; skills: SkillDef[] }
export interface TowerDef {
  name: string; group: DamageGroup; cost: number; blurb?: string;
  damage?: number; interval?: number; range?: number; air?: boolean;
  projectile?: 'hitscan' | 'shell' | 'shard' | 'beam';
  /** Nhắm con khoẻ nhất trong tầm thay vì con gần trạm nhất. */
  target?: 'strong';
  /** Laser Gun: số lần tia dội ở mép bản đồ theo cấp, và phần sát thương còn lại ở từng chặng. */
  bounces?: number[]; bounceFactor?: number[];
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
  /** Tự hồi máu mỗi giây khi không bị lạnh. */
  regen?: number;
  heal?: { radius: number; perSecond: number };
  boss?: boolean;
  reap?: { every: number; windup: number; radius: number; heroDamage: number; jam: number };
  salt?: { every: number; radius: number; seconds: number };
}
export interface HeroDef {
  name: string; title: string; hp: number; speed: number; attack: 'melee' | 'ranged'; blurb?: string;
  damage: number; interval: number; range: number; group: DamageGroup; respawnSeconds: number; regenPerSecond: number;
  ult?: { name: string; blurb: string; cooldown: number; kind: 'wall' | 'strike' | 'rain'; seconds: number; damage?: number; half?: number; dps?: number; radius?: number };
  /** Kỹ năng tự chạy của Bảo: Cắm Chốt, Lựu Đạn, Xả Đạn, Đạn Nóng. */
  skills?: { steady: { after: number; haste: number }; grenade: { every: number; damage: number; radius: number }; burst: { every: number; seconds: number; haste: number }; burn: { dps: number; seconds: number } };
}
export interface ItemDef { id: string; name: string; desc: string; cost: number; point?: boolean; fromChapter?: number }
export interface WaveGroup { enemy: string; count: number; delay?: number; interval?: number; path?: number }
export interface SlotDef { at?: number; side?: number; path?: number; x?: number; y?: number; barge?: { x: number; y: number } }
export interface TipDef { wave: number; when: 'build' | 'before' | 'start'; id: string }
export interface LevelDef {
  id: string; name: string; world: { width: number; height: number }; map: string;
  paths: { points: [number, number][] }[]; cornerRadius: number; roadWidth: number;
  slotOffset: number; slots: SlotDef[];
  heroes: { id: string; x?: number; y?: number; at?: number; side?: number; path?: number; joinWave?: number }[];
  towers: string[]; maxTowerLevel: number; gold: number; lives: number; waveBonus: number;
  /** Màn boss: tính tái chiếm theo mức boss. */
  boss?: boolean;
  /** Hero dùng được tuyệt chiêu ở màn này (từ màn 3). */
  ults?: boolean;
  /** Màn đang thử từ trình sửa màn: không ghi tiến trình. */
  test?: boolean;
  dropFromWave: number; bargeEvery?: number;
  /** Phản Ứng đã mở ở màn này; không ghi thì chỉ có Vỡ Vụn. */
  reactions?: string[];
  /** Tuabin gãy: chạm để quét một đoạn đường quanh (cx, cy). */
  turbine?: { x: number; y: number; cx: number; cy: number; radius: number; damage: number; push: number; stun: number; cooldown: number };
  waves: WaveGroup[][];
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
  levels: { level1: level1 as unknown as LevelDef, level2: level2 as unknown as LevelDef, level3: level3 as unknown as LevelDef, level4: level4 as unknown as LevelDef } as Record<string, LevelDef>,
  levelOrder: ['level1', 'level2', 'level3', 'level4'],
};

/** Tác động gộp của các nâng cấp ngoài trận đã mua. */
export interface Mods {
  towerRange: number; buildDiscount: number; sellRefund: number; towerDamage: number; towerHaste: number; skillDiscount: number;
  heroHp: number; heroSpeed: number; heroRespawn: number; heroSkill: number; ultHaste: number; ultHeal: number;
  dropSoldiers: number; dropHp: number; dropCooldown: number; dropAir: number; dropExplode: number; dropStay: number;
  reactionPower: number; startGold: number; reactionQuick: number; reactionGold: number; reactionSpread: number; reactionHero: number;
}
export const NO_MODS: Mods = {
  towerRange: 0, buildDiscount: 0, sellRefund: 0, towerDamage: 0, towerHaste: 0, skillDiscount: 0,
  heroHp: 0, heroSpeed: 0, heroRespawn: 0, heroSkill: 0, ultHaste: 0, ultHeal: 0,
  dropSoldiers: 0, dropHp: 0, dropCooldown: 0, dropAir: 0, dropExplode: 0, dropStay: 0,
  reactionPower: 0, startGold: 0, reactionQuick: 0, reactionGold: 0, reactionSpread: 0, reactionHero: 0,
};

/** Mua được nút này chưa: đủ nút dưới nó trong nhánh, và nút cuối chỉ chọn một trong hai. */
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
  paths: Path[];
  /** Đường chính (đường số 0), giữ để mã cũ dùng. */
  path: Path;
  /** Vị trí gốc của mỗi ô; ô xà lan có thêm vị trí thứ hai. */
  slots: Vec[];
  slotAlt: (Vec | null)[];
  heroStarts: Vec[];
  dt: number;
}

export function makeCtx(levelId: string, mods: Mods = NO_MODS): Ctx {
  const level = DATA.levels[levelId];
  if (!level) throw new Error('Không có màn ' + levelId);
  const paths = level.paths.map(p => new Path(p.points, level.cornerRadius));
  const place = (s: { x?: number; y?: number; at?: number; side?: number; path?: number }) => {
    if (s.x !== undefined && s.y !== undefined) return { x: s.x, y: s.y };
    const p = paths[s.path ?? 0].at(s.at ?? 0);
    const side = s.side ?? 0;
    return { x: p.x + p.nx * side * level.slotOffset, y: p.y + p.ny * side * level.slotOffset };
  };
  const slots = level.slots.map(place);
  const slotAlt = level.slots.map(s => (s.barge ? { ...s.barge } : null));
  const heroStarts = level.heroes.map(place);
  return {
    rules: DATA.rules, towers: DATA.towers, enemies: DATA.enemies, heroes: DATA.heroes,
    level, mods, paths, path: paths[0], slots, slotAlt, heroStarts, dt: 1 / DATA.rules.tickRate,
  };
}

/** Khoảng cách trên mặt đất nhìn nghiêng: tầm bắn là hình elip, dọc chỉ bằng 0,7 ngang. */
export function groundDist(ctx: Ctx, dx: number, dy: number) { return Math.hypot(dx, dy / ctx.rules.groundSquash); }

/** Điểm gần nhất trên mọi đường. */
export function nearestOnPaths(ctx: Ctx, x: number, y: number): { dist: number; along: number; path: number; x: number; y: number } {
  let best = { dist: Infinity, along: 0, path: 0, x, y };
  ctx.paths.forEach((p, i) => {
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
