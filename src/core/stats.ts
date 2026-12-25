// Số thật của một tháp sau khi tính cấp, dạng cấp 4, bậc kỹ năng và nâng cấp ngoài trận.

import type { Ctx, DamageGroup } from './data';

export interface TowerStats {
  group: DamageGroup; shot?: 'hitscan' | 'shell' | 'shard' | 'beam' | 'cone' | 'aura' | 'ray' | 'net' | 'wave' | 'chain';
  damage: number; interval: number; range: number; air: boolean;
  splash: number; flight: number; slowPct: number; slowSeconds: number;
  bounces: number; factors: number[];
  soldierHp: number; soldierDps: number; soldierArmor: number; respawn: number; engage: number; blockAir: boolean; stun: number;
  /** Gatling: bắn liền tay thì nhanh thêm tới chừng này. */
  spin: number; pierceArmor: number; airMult: number; preferAir: boolean; shrapnel: number;
  focus: number; fireDps: number; second: number; execute: number; pierceLine: number; burnDps: number;
  ramp: number; rampSeconds: number; keepHeat: number; netDps: number; nets: number;
  push: number; after: number; tremor: number; mute: number; drain: number; hitStun: number;
  jumps: number; storm: number; stunLead: number; charge: number; chargeDmg: number;
  freeze: number; brittle: number; droneCount: number; bombCount: number;
}
const cache = new WeakMap<Ctx, Map<string, TowerStats>>();

export function towerStats(ctx: Ctx, t: { type: string; level: number; form?: string; skills?: number[] }): TowerStats {
  let m = cache.get(ctx);
  if (!m) cache.set(ctx, m = new Map());
  const key = `${t.type}.${t.level}.${t.form ?? ''}.${t.skills?.join('') ?? ''}`;
  const had = m.get(key);
  if (had) return had;
  const def = ctx.towers[t.type], R = ctx.rules, M = ctx.mods, form = t.level > 3 && t.form ? def.forms?.[t.form] : undefined;
  const q: Record<string, any> = { ...form?.set };
  form?.skills.forEach((s, i) => { const g = t.skills?.[i] ?? 0; if (g > 0) for (const [k, v] of Object.entries(s.add)) q[k] = (typeof q[k] === 'number' ? q[k] : k === 'slowPct' ? def.slowPct ?? 0 : 0) + v[g - 1]; });
  const n = (k: string) => (q[k] as number) ?? 0;
  const mult = q.damageMult ?? ((def.droneMult ?? R.levelDamageMult)[Math.min(t.level, 3) - 1] ?? 1);
  const drones = q.droneCount ?? def.drones?.[Math.min(t.level, def.drones.length) - 1] ?? 1;
  const bombs = q.bombCount ?? def.bombs?.[Math.min(t.level, 3) - 1] ?? 1;
  const bounces = q.bounceCount ?? def.bounces?.[Math.min(t.level, 3) - 1] ?? 0;
  const st: TowerStats = {
    group: def.group, shot: q.shot ?? def.projectile,
    damage: (q.damage ?? def.damage ?? 0) * mult * (1 + M.towerDamage),
    interval: (q.interval ?? def.interval ?? 1) / (1 + n('hastePct')) * (1 - M.towerHaste),
    range: (def.range ?? 0) * (1 + n('rangePct') + M.towerRange), air: !!def.air,
    splash: q.splashRadius ?? def.splashRadius ?? 0, flight: def.flightSeconds ?? 0.5,
    slowPct: q.slowPct ?? def.slowPct ?? 0, slowSeconds: (def.slowSeconds ?? 0) + n('slowMore'),
    bounces, factors: [1, 0.6, 0.4, 0.25, 0.25].map((f, i) => (i ? f + n('bounceAdd') : f)),
    soldierHp: (def.soldierHp ?? 0) * (q.soldierHpMult ?? R.levelSoldierHpMult[Math.min(t.level, 3) - 1] ?? 1) + n('soldierExtra'),
    soldierDps: (def.soldierDps ?? 0) * mult * (1 + M.towerDamage), soldierArmor: n('soldierArmor'),
    respawn: (def.respawnSeconds ?? 10) - n('respawnCut'), engage: 1 + n('taunt'), blockAir: !!q.blockAir, stun: n('stun'),
    spin: n('spin'), pierceArmor: n('pierceArmor'), airMult: q.airMult ?? 1, preferAir: !!q.preferAir, shrapnel: n('shrapnel'),
    focus: n('focus'), fireDps: n('fireDps'), second: n('second'), execute: n('execute'), pierceLine: n('pierceLine'), burnDps: n('burnDps'),
    ramp: (q.ramp ?? 0) + (form?.set.ramp === undefined ? def.ramp ?? 0 : 0), rampSeconds: q.rampSeconds ?? def.rampSeconds ?? 3, keepHeat: n('keepHeat'), netDps: n('netDps') * (1 + M.towerDamage), nets: n('nets'),
    push: n('push'), after: n('after'), tremor: n('tremor'), mute: n('mute'), drain: n('drain'), hitStun: def.stunSeconds ?? 0,
    jumps: q.jumps ?? def.jumps ?? 0, storm: n('storm'), stunLead: n('stunLead'), charge: n('charge'), chargeDmg: n('chargeDmg'),
    freeze: n('freeze'), brittle: n('brittle'), droneCount: drones, bombCount: bombs,
  };
  m.set(key, st);
  return st;
}
