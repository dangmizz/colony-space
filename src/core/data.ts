// Kiểu dữ liệu đọc từ các tệp JSON, và bối cảnh (Ctx) suy ra từ chúng.
// Lõi mô phỏng không đụng tới DOM hay PixiJS, chạy được trong Node.

import rules from '../data/rules.json';
import towers from '../data/towers.json';
import enemies from '../data/enemies.json';
import heroes from '../data/heroes.json';
import level1 from '../data/levels/level1.json';
import { Path, Vec } from './path';

export type DamageGroup = 'physical' | 'laser' | 'electric' | 'cold' | 'control';

export interface TowerDef {
  name: string; group: DamageGroup; cost: number;
  damage?: number; interval?: number; range?: number; air?: boolean;
  projectile?: 'hitscan' | 'shell' | 'shard';
  splashRadius?: number; flightSeconds?: number; slowPct?: number; slowSeconds?: number;
  soldiers?: number; soldierHp?: number; soldierDps?: number; respawnSeconds?: number; rallyRange?: number;
}
export interface EnemyDef {
  name: string; hp: number; speed: number; armor: number; gold: number; lives: number;
  dps: number; spacing: number; size: number; shield?: number; insulated?: boolean; flying?: boolean;
}
export interface HeroDef {
  name: string; title: string; hp: number; speed: number; attack: 'melee' | 'ranged';
  damage: number; interval: number; range: number; group: DamageGroup; respawnSeconds: number; regenPerSecond: number;
}
export interface WaveGroup { enemy: string; count: number; delay?: number; interval?: number }
export interface LevelDef {
  id: string; name: string; world: { width: number; height: number };
  path: { points: [number, number][]; cornerRadius: number; roadWidth: number };
  slotOffset: number; slots: { at: number; side: number }[];
  heroes: { id: string; at: number; side: number }[];
  towers: string[]; maxTowerLevel: number; gold: number; lives: number; waveBonus: number;
  waves: WaveGroup[][];
}
export type Rules = typeof rules;

export const DATA = {
  rules: rules as Rules,
  towers: towers as Record<string, TowerDef>,
  enemies: enemies as Record<string, EnemyDef>,
  heroes: heroes as Record<string, HeroDef>,
  levels: { level1: level1 as LevelDef } as Record<string, LevelDef>,
};

export interface Ctx {
  rules: Rules;
  towers: Record<string, TowerDef>;
  enemies: Record<string, EnemyDef>;
  heroes: Record<string, HeroDef>;
  level: LevelDef;
  path: Path;
  slots: Vec[];
  /** Điểm tập kết mặc định của mỗi ô (trên tim đường gần ô nhất). */
  slotRally: Vec[];
  heroStarts: Vec[];
  dt: number;
}

export function makeCtx(levelId: string): Ctx {
  const level = DATA.levels[levelId];
  if (!level) throw new Error('Không có màn ' + levelId);
  const path = new Path(level.path.points, level.path.cornerRadius);
  const slots = level.slots.map(s => {
    const p = path.at(s.at);
    return { x: p.x + p.nx * s.side * level.slotOffset, y: p.y + p.ny * s.side * level.slotOffset };
  });
  const slotRally = level.slots.map(s => { const p = path.at(s.at); return { x: p.x, y: p.y }; });
  const heroStarts = level.heroes.map(h => {
    const p = path.at(h.at);
    return { x: p.x + p.nx * h.side * level.slotOffset, y: p.y + p.ny * h.side * level.slotOffset };
  });
  return {
    rules: DATA.rules, towers: DATA.towers, enemies: DATA.enemies, heroes: DATA.heroes,
    level, path, slots, slotRally, heroStarts, dt: 1 / DATA.rules.tickRate,
  };
}
