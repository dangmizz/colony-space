// Cấp hero và trang bị: mọi thứ gộp thành một HeroDef khác, lõi mô phỏng chạy y như cũ. Số liệu ở src/data/growth.json.

import raw from '../data/growth.json';
import type { HeroDef } from './data';

/** Hiệu ứng thêm vào hero từ nhánh kỹ năng (cấp 4, 7, 10) và từ đồ tím, cam. */
export interface Perk {
  bash?: { every: number; damage: number; stun: number }; rally?: { below: number; heal: number; every: number }; hold?: number; tough?: { radius: number; cut: number };
  mark?: { every: number; seconds: number; bonus: number }; pierce?: number; crit?: { after: number; nth: number; mult: number }; slip?: { every: number; stun: number };
  ultHaste?: number;
  spin?: { every: number; radius: number; damage: number }; cleave?: { every: number; dist: number; damage: number }; cold?: { pct: number; seconds: number };
  spore?: { every: number; radius: number; dps: number; seconds: number }; bore?: { every: number; damage: number }; arc?: { every: number; targets: number; damage: number };
  guard?: { below: number; shield: number; every: number }; bioCut?: number; stillCut?: number; dazeCut?: number; restSooner?: number;
  aura?: { radius: number; haste: number }; respawn?: number; surge?: { every: number };
}
export interface Fx { mul?: Record<string, number>; add?: Record<string, number>; perk?: Perk }
export interface Pick { name: string; desc: string; fx: Fx }
export type GearSlot = 'vukhi' | 'non' | 'giap' | 'giay';
export interface GearDef { level: number; slot: GearSlot; for?: 'melee' | 'ranged'; name: string; desc: string[]; fx: Perk[] }
/** Một món đang mặc: mẫu và bậc (0 xanh lá, 1 xanh dương, 2 tím, 3 cam). */
export interface Worn { m: string; r: number }
/** Hero lúc vào trận: cấp, nhánh đã chọn ở cấp 4, 7, 10 và đồ đang mặc. */
export interface Build { lv: number; pick: number[]; gear: Worn[]; /** Cấp tuyệt chiêu 1–5; bỏ trống là 1. */ ult?: number }

export const GROWTH = raw as unknown as {
  exp: number[]; gain: { first: number; boss: number; again: number; lose: number; bench: number }; power: number; pickAt: number[]; cap: { ultHaste: number; stunRest: number };
  picks: Record<string, Pick[][]>; slots: Record<GearSlot, string>; stat: Record<GearSlot, string>;
  rarity: { name: string; main: number; parts: number; cost?: number }[]; drop: { rate: number[][]; purpleIn: number; orangeIn: number }; /** Chế món chưa có: giá linh kiện và bậc ra lò. */ craft: { cost: number; r: number };
  /** Chơi lại màn: linh kiện mỗi lần thắng màn thường theo độ khó, số lần thắng để có món riêng, thưởng khi lần đầu thắng ở độ khó cao hơn. */
  farm: { parts: number[]; wins: number; stepCores: number[]; stepParts: number[] };
  /** Cấp tuyệt chiêu và Thả Dù, nâng bằng Lõi: giá từng cấp, số nào đổi và giá trị ở mỗi cấp. */
  ult: { cost: number[]; hero: Record<string, { k: string; label: string; unit: string; v: number[] }>; drop: { hp: number[]; dps: number[] } }; gear: Record<string, GearDef>;
};
export const TOP = GROWTH.exp.length;
export const SLOTS = Object.keys(GROWTH.slots) as GearSlot[];
export const levelOf = (exp: number) => GROWTH.exp.reduce((n, e, i) => (exp >= e ? i + 1 : n), 1);
/** Món này hero kia mặc được không: chỉ vũ khí mới chia cận chiến và bắn xa. */
export const fits = (g: GearDef, d: HeroDef) => !g.for || g.for === d.attack;

// Sức kỹ năng nhân vào mấy số này.
const SKILL = ['kit.snow.damage', 'kit.mend.heal', 'kit.smite.damage', 'kit.pounce.damage', 'kit.whirl.damage', 'kit.dash.damage', 'kit.riposte', 'kit.sear.dps', 'kit.turret.damage', 'skills.grenade.damage', 'skills.burn.dps', 'ult.damage', 'ult.dps', 'perk.bash.damage', 'perk.rally.heal'];
const GEAR_HIT = ['perk.spin.damage', 'perk.cleave.damage', 'perk.spore.dps', 'perk.bore.damage', 'perk.arc.damage'];
function at(o: any, path: string, f: (v: number | undefined) => number | undefined) {
  const k = path.split('.'), last = k.pop()!; for (const q of k) { o = o?.[q]; if (!o) return; }
  const v = f(o[last]); if (v !== undefined) o[last] = v;
}

export function buildHero(id: string, base: HeroDef, b: Build): HeroDef {
  const d: HeroDef = structuredClone(base), P: Perk = d.perk = {}, up = 1 + GROWTH.power * (b.lv - 1) / (TOP - 1), main = { vukhi: 1, non: 1, giap: 1, giay: 1 };
  const more = (q: Perk) => { for (const [k, v] of Object.entries(structuredClone(q))) (P as any)[k] = typeof v === 'number' ? ((P as any)[k] ?? 0) + v : v; };
  const U = GROWTH.ult.hero[id]; if (U && d.ult && (b.ult ?? 1) > 1) (d.ult as any)[U.k] = U.v[Math.min(U.v.length, b.ult!) - 1];
  GROWTH.pickAt.forEach((lv, i) => {
    const f = b.lv >= lv ? GROWTH.picks[id]?.[i]?.[b.pick[i] ? 1 : 0]?.fx : undefined; if (!f) return;
    for (const [k, v] of Object.entries(f.add ?? {})) at(d, k, x => (x ?? 0) + v);
    for (const [k, v] of Object.entries(f.mul ?? {})) at(d, k, x => (x === undefined ? undefined : x * v));
    if (f.perk) more(f.perk);
  });
  for (const w of b.gear) { const g = GROWTH.gear[w.m]; if (!g) continue; main[g.slot] += GROWTH.rarity[w.r].main; if (w.r >= 2) more(g.fx[w.r - 2]); }
  d.hp *= up * main.giap; d.damage *= up * main.vukhi; d.speed *= main.giay;
  for (const k of SKILL) at(d, k, x => (x === undefined ? undefined : x * up * main.non));
  for (const k of GEAR_HIT) at(d, k, x => (x === undefined ? undefined : x * up * main.vukhi));
  if (P.respawn) d.respawnSeconds = Math.max(8, d.respawnSeconds - P.respawn);
  return d;
}

/** Cấp một hero ra trận đều đặn khi tới màn thứ `n` (đếm từ 1), chỉ tính các lần thắng đầu. */
export const expectedLevel = (n: number) => levelOf(GROWTH.gain.first * (n - 1) + GROWTH.gain.boss * Math.floor((n - 1) / 4));
/** Thử thách và Vô Tận: ai cũng cấp cao nhất, không mặc đồ. */
export const fixedBuild = (pick: number[]): Build => ({ lv: TOP, pick, gear: [] });
