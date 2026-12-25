// Kiểu dữ liệu đọc từ các tệp JSON, và bối cảnh (Ctx) suy ra từ chúng.
// Lõi mô phỏng không đụng tới DOM hay PixiJS, chạy được trong Node.

import rules from '../data/rules.json';
import towers from '../data/towers.json';
import enemies from '../data/enemies.json';
import heroes from '../data/heroes.json';
import upgrades from '../data/upgrades.json';
import level1 from '../data/levels/level1.json';
import level2 from '../data/levels/level2.json';
import { Path, Vec } from './path';

export type DamageGroup = 'physical' | 'laser' | 'electric' | 'cold' | 'control';

export interface TowerDef {
  name: string; group: DamageGroup; cost: number; blurb?: string;
  damage?: number; interval?: number; range?: number; air?: boolean;
  projectile?: 'hitscan' | 'shell' | 'shard';
  /** Số drone theo cấp; `interval` là nhịp của một con, thêm drone thì bom rơi dày hơn chứ không nặng hơn. */
  drones?: number[];
  splashRadius?: number; flightSeconds?: number; slowPct?: number; slowSeconds?: number;
  soldiers?: number; soldierHp?: number; soldierDps?: number; respawnSeconds?: number; rallyRange?: number;
}
export interface EnemyDef {
  name: string; hp: number; speed: number; armor: number; gold: number; lives: number; blurb?: string;
  dps: number; spacing: number; size: number; shield?: number; insulated?: boolean; flying?: boolean;
}
export interface HeroDef {
  name: string; title: string; hp: number; speed: number; attack: 'melee' | 'ranged'; blurb?: string;
  damage: number; interval: number; range: number; group: DamageGroup; respawnSeconds: number; regenPerSecond: number;
}
export interface WaveGroup { enemy: string; count: number; delay?: number; interval?: number; path?: number }
export interface SlotDef { at?: number; side?: number; path?: number; x?: number; y?: number; barge?: { x: number; y: number } }
export interface TipDef { wave: number; when: 'build' | 'before' | 'start'; id: string }
export interface LevelDef {
  id: string; name: string; world: { width: number; height: number }; map: string;
  paths: { points: [number, number][] }[]; cornerRadius: number; roadWidth: number;
  slotOffset: number; slots: SlotDef[];
  heroes: { id: string; x?: number; y?: number; at?: number; side?: number; path?: number }[];
  towers: string[]; maxTowerLevel: number; gold: number; lives: number; waveBonus: number;
  dropFromWave: number; bargeEvery?: number;
  waves: WaveGroup[][];
}
export interface UpgradeDef { id: string; branch: string; name: string; desc: string; cost: number; effect: Record<string, number> }
export type Rules = typeof rules;

export const DATA = {
  rules: rules as Rules,
  towers: towers as Record<string, TowerDef>,
  enemies: enemies as Record<string, EnemyDef>,
  heroes: heroes as Record<string, HeroDef>,
  upgrades: upgrades as unknown as UpgradeDef[],
  levels: { level1: level1 as unknown as LevelDef, level2: level2 as unknown as LevelDef } as Record<string, LevelDef>,
  levelOrder: ['level1', 'level2'],
};

/** Tác động gộp của các nâng cấp ngoài trận đã mua. */
export interface Mods {
  towerRange: number; heroHp: number; dropSoldiers: number; reactionPower: number;
}
export const NO_MODS: Mods = { towerRange: 0, heroHp: 0, dropSoldiers: 0, reactionPower: 0 };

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
