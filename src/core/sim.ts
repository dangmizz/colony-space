// Lõi mô phỏng: 30 nhịp/giây, cùng đầu vào thì ra cùng kết quả.
// Trạng thái World là JSON thuần để lưu/đọc lại giữa trận.

import { Ctx, DamageGroup, groundDist, makeCtx, Mods, nearestOnPaths, NO_MODS } from './data';
import { towerStats, TowerStats } from './stats';

export interface Enemy {
  id: number; type: string; hp: number; maxHp: number; shield: number;
  path: number; dist: number; lane: number; x: number; y: number; px: number; py: number;
  slowUntil: number; slowPct: number; stunUntil: number; blockedBy: number; atkTimer: number; flash: number; reactAt: number;
  /** Nứt Giáp: giáp còn một nửa tới lúc này. */
  crackUntil: number;
  burnUntil: number; burnDps: number;
  /** Đóng băng cứng tới lúc này; `brittle` là phần sát thương chịu thêm trong lúc đó. */
  freezeUntil: number; freezeAt: number; brittle: number;
  /** Boss: giờ gặt và phun muối kế tiếp; `reapAt` > 0 là lưỡi đang quay lấy đà, gặt lúc đó. */
  boss?: { nextReap: number; reapAt: number; nextSalt: number; jammedUntil: number };
}
export interface Soldier {
  id: number; hp: number; maxHp: number; x: number; y: number; px: number; py: number;
  target: number; respawnAt: number; slotIdx: number;
}
/** Lính Thả Dù: không thuộc tháp nào, hết giờ thì rút. */
export interface Para extends Soldier { hx: number; hy: number; activeAt: number; expiresAt: number }
export interface Tower {
  id: number; slot: number; type: string; level: number; cooldown: number; spent: number; activeAt: number;
  rally: { x: number; y: number }; soldiers: Soldier[]; aim: number;
  /** Bị muối che mắt tới lúc này. */
  blindUntil: number;
  /** Dạng cấp 4 ('a' | 'b') và bậc hai kỹ năng; `heat`: độ nóng nòng, bu bám hoặc giờ ném lựu đạn; `last`: mục tiêu vừa bắn. */
  form: string; skills: number[]; heat: number; last: number;
  /** Tháp Drone đang trong chuyến bay: loạt bom thứ mấy, và giờ thả loạt kế. */
  run: { round: number; at: number } | null;
}
export interface Hero {
  id: number; type: string; hp: number; maxHp: number; x: number; y: number; px: number; py: number;
  ax: number; ay: number; moving: boolean; target: number; cooldown: number; respawnAt: number; lastHurt: number; facing: number;
  /** Giờ dùng lại tuyệt chiêu; và nhịp riêng của Bảo. */
  ultAt: number; stillAt: number; grenadeAt: number; burstAt: number;
}
export interface Projectile {
  id: number; kind: 'shell' | 'shard'; sx: number; sy: number; tx: number; ty: number;
  t: number; flight: number; target: number; damage: number; group: DamageGroup;
  splash: number; slowPct: number; slowSeconds: number;
  fire?: number; second?: number; freeze?: number;
}
/** Thứ nằm trên đường một lúc: vách của An, lửa, mưa đạn của Bảo, tia vệ tinh của Vy (quét từ `a` tới `b` trên đường `path`). */
export interface Zone { id: number; kind: 'wall' | 'fire' | 'rain' | 'strike'; x: number; y: number; r: number; dps: number; from: number; until: number; path: number; a: number; b: number; hit: number[] }
export interface Spawn { at: number; type: string; path: number }

export type GameEvent =
  | { k: 'shot'; tower: number; x: number; y: number; tx: number; ty: number; target: number }
  | { k: 'bomb'; tower: number; drone: number; tx: number; ty: number; flight: number; last: boolean }
  | { k: 'dronesHome'; tower: number }
  | { k: 'heroShot'; hero: number; x: number; y: number; tx: number; ty: number; target: number }
  | { k: 'heroHit'; hero: number; target: number }
  | { k: 'explode'; x: number; y: number; r: number }
  | { k: 'beam'; tower: number; pts: { x: number; y: number }[]; targets: number[] }
  | { k: 'turbine' }
  | { k: 'cone'; tower: number; tx: number; ty: number; target: number }
  | { k: 'aura'; tower: number }
  | { k: 'form'; slot: number; form: string }
  | { k: 'skill'; slot: number; i: number }
  | { k: 'ult'; hero: number; kind: 'wall' | 'strike' | 'rain'; x: number; y: number }
  | { k: 'grenade'; hero: number; x: number; y: number; r: number }
  | { k: 'stun'; x: number; y: number; r: number }
  | { k: 'item'; id: string; x: number; y: number }
  | { k: 'heroJoin'; hero: number }
  | { k: 'reapStart'; id: number; seconds: number }
  | { k: 'reap'; id: number; x: number; y: number; r: number }
  | { k: 'jam'; id: number; seconds: number }
  | { k: 'salt'; x: number; y: number; r: number; towers: number[] }
  | { k: 'reaction'; kind: 'shatter' | 'crack'; x: number; y: number; r: number }
  | { k: 'die'; x: number; y: number; type: string; gold: number; id: number }
  | { k: 'leak'; lives: number }
  | { k: 'build'; slot: number; type: string }
  | { k: 'upgrade'; slot: number }
  | { k: 'sell'; slot: number; refund: number }
  | { k: 'waveStart'; wave: number; bonus: number }
  | { k: 'bargeWarn'; slot: number }
  | { k: 'barge'; slot: number }
  | { k: 'drop'; x: number; y: number }
  | { k: 'soldierDie'; x: number; y: number }
  | { k: 'heroDie'; hero: number }
  | { k: 'end'; result: 'win' | 'lose' };

export interface World {
  v: 6;
  levelId: string;
  mods: Mods;
  /** Hai hero người chơi chọn; null = đội có sẵn của màn, kể cả người tới giữa trận. */
  team: string[] | null;
  tick: number; time: number; rng: number; nextId: number;
  gold: number; lives: number;
  wave: { started: number; phase: 'idle' | 'running' | 'countdown' | 'finished'; countdown: number; spawns: Spawn[] };
  enemies: Enemy[]; towers: Tower[]; heroes: Hero[]; projectiles: Projectile[];
  zones: Zone[]; items: string[]; hpMult: number;
  paras: Para[]; drop: { readyAt: number }; barge: number; turbine: { readyAt: number; sweepAt: number };
  result: null | 'win' | 'lose';
  stats: { kills: number; leaked: number; built: number; earlyCalls: number; reactions: number; drops: number };
  events: GameEvent[];
}

export type Command =
  | { c: 'build'; slot: number; type: string }
  | { c: 'upgrade'; slot: number; form?: string }
  | { c: 'skill'; slot: number; i: number }
  | { c: 'ult'; hero: number; x: number; y: number }
  | { c: 'item'; id: string; x?: number; y?: number }
  | { c: 'sell'; slot: number }
  | { c: 'rally'; slot: number; x: number; y: number }
  | { c: 'moveHero'; hero: number; x: number; y: number }
  | { c: 'drop'; x: number; y: number }
  | { c: 'turbine' }
  | { c: 'jam' }
  | { c: 'callWave' };

export type CmdResult = { ok: true } | { ok: false; reason: string };

// ---------- khởi tạo ----------

export function createWorld(ctx: Ctx, seed = 84, o: { items?: string[]; hpMult?: number; team?: string[] | null } = {}): World {
  const w: World = {
    v: 6, levelId: ctx.level.id, mods: { ...ctx.mods }, team: o.team?.length ? [...o.team] : null, tick: 0, time: 0, rng: seed >>> 0, nextId: 1,
    gold: ctx.level.gold + ctx.mods.startGold, lives: ctx.level.lives,
    wave: { started: 0, phase: 'idle', countdown: 0, spawns: [] },
    enemies: [], towers: [], heroes: [], projectiles: [], zones: [], items: [...(o.items ?? [])], hpMult: o.hpMult ?? 1, paras: [], drop: { readyAt: 0 }, barge: 0, turbine: { readyAt: 0, sweepAt: 0 }, result: null,
    stats: { kills: 0, leaked: 0, built: 0, earlyCalls: 0, reactions: 0, drops: 0 }, events: [],
  };
  ctx.level.heroes.forEach((h, i) => { if (!h.joinWave) addHero(w, ctx, i); });
  return w;
}

/** Hero nhập trận; người tới muộn (joinWave) luôn đứng cuối danh sách của màn nên chỉ số vẫn khớp heroStarts. */
function addHero(w: World, ctx: Ctx, i: number) {
  const type = w.team?.[i] ?? ctx.level.heroes[i].id, s = ctx.heroStarts[i];
  const hp = Math.round(ctx.heroes[type].hp * (1 + ctx.mods.heroHp));
  w.heroes.push({
    id: w.nextId++, type, hp, maxHp: hp, x: s.x, y: s.y, px: s.x, py: s.y,
    ax: s.x, ay: s.y, moving: false, target: 0, cooldown: 0, respawnAt: 0, lastHurt: -99, facing: 1,
    ultAt: 0, stillAt: w.time, grenadeAt: w.time + 4, burstAt: w.time + 6,
  });
  return w.heroes[w.heroes.length - 1];
}

/** Đọc bản lưu trận cũ. v1 (Phase 0): thêm trường mới. v2 (Phase 1): Tháp Pháo thành Tháp Drone, đường và ô đã dời nên người đứng lại về chỗ mới. */
export function migrateWorld(raw: any): World {
  const w = raw as World;
  if ((w as any).v === 1) {
    (w as any).v = 2;
    w.mods = { ...NO_MODS };
    w.paras = []; w.drop = { readyAt: 0 }; w.barge = 0;
    w.stats = { ...{ reactions: 0, drops: 0 }, ...w.stats };
    for (const e of w.enemies) { e.path = e.path ?? 0; e.reactAt = e.reactAt ?? -99; }
    for (const s of w.wave.spawns) s.path = s.path ?? 0;
  }
  if ((w as any).v === 2) {
    (w as any).v = 3;
    const ctx = makeCtx(w.levelId, w.mods);
    w.projectiles = []; w.paras = [];
    for (const e of w.enemies) {
      e.blockedBy = 0; e.dist = Math.min(e.dist, ctx.paths[e.path].length - 1);
      const p = ctx.paths[e.path].at(e.dist);
      e.x = e.px = p.x + p.nx * e.lane; e.y = e.py = p.y + p.ny * e.lane;
    }
    for (const t of w.towers) {
      if (t.type === 'cannon') t.type = 'drone';
      t.rally = defaultRally(w, ctx, t.slot);
      for (const s of t.soldiers) { s.target = 0; s.x = s.px = t.rally.x; s.y = s.py = t.rally.y; }
    }
    w.heroes.forEach((h, i) => { const s = ctx.heroStarts[i]; h.x = h.px = h.ax = s.x; h.y = h.py = h.ay = s.y; h.moving = false; h.target = 0; });
  }
  // v3 (Phase 1B): thêm Nứt Giáp, tháp bị che mắt, tuabin.
  if ((w as any).v === 3) {
    (w as any).v = 4;
    w.turbine = { readyAt: 0, sweepAt: 0 };
    for (const e of w.enemies) e.crackUntil = 0;
    for (const t of w.towers) t.blindUntil = 0;
  }
  // v4: cấp 4 hai dạng, tuyệt chiêu, vật phẩm, độ khó.
  if ((w as any).v === 4) {
    (w as any).v = 5;
    w.mods = { ...NO_MODS, ...w.mods };
    w.zones = []; w.items = []; w.hpMult = 1;
    for (const e of w.enemies) { e.burnUntil = 0; e.burnDps = 0; e.freezeUntil = 0; e.freezeAt = -99; e.brittle = 0; }
    for (const t of w.towers) { t.form = ''; t.skills = [0, 0]; t.heat = 0; t.last = 0; }
    for (const h of w.heroes) { h.ultAt = 0; h.stillAt = w.time; h.grenadeAt = w.time + 4; h.burstAt = w.time + 6; }
  }
  // v5: đầu đường kéo dài ra ngoài mép (x -20 thành -110) nên mọi quãng đường cộng thêm; drone bay cả đội.
  if ((w as any).v === 5) {
    w.v = 6; w.team = null;
    const off = makeCtx(w.levelId, w.mods).level.paths.map(({ points: [a, b] }) => Math.hypot(b[0] - a[0], b[1] - a[1]) * 90 / (b[0] - a[0]));
    for (const e of w.enemies) e.dist += off[e.path];
    for (const z of w.zones) if (z.path >= 0) { z.a += off[z.path]; z.b += off[z.path]; }
    for (const t of w.towers) t.run = null;
  }
  return w;
}

function rand(w: World): number {
  // mulberry32
  let t = (w.rng = (w.rng + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

// ---------- tiện ích ----------

export function towerAt(w: World, slot: number) { return w.towers.find(t => t.slot === slot); }
export function upgradeCost(ctx: Ctx, t: Tower) { return Math.round(ctx.towers[t.type].cost * ctx.rules.upgradeCostMult[t.level - 1]); }
export function sellValue(ctx: Ctx, t: Tower) { return Math.floor(t.spent * (ctx.rules.sellRefund + ctx.mods.sellRefund) + 1e-6); }
export function buildCost(ctx: Ctx, type: string) { return Math.round(ctx.towers[type].cost * (1 - ctx.mods.buildDiscount)); }
/** Giá bậc kế của một kỹ năng cấp 4; hết bậc thì trả về 0. */
export function skillCost(ctx: Ctx, t: Tower, i: number) { const m = ctx.rules.skillCostMult[t.skills[i]]; return m ? Math.round(ctx.towers[t.type].cost * m * (1 - ctx.mods.skillDiscount)) : 0; }
export function dropCooldown(ctx: Ctx) { return ctx.rules.drop.cooldown - ctx.mods.dropCooldown; }
export function ultCooldown(ctx: Ctx, type: string) { return (ctx.heroes[type].ult?.cooldown ?? 0) * (1 - ctx.mods.ultHaste); }
export function canCallWave(w: World) { return !w.result && (w.wave.phase === 'idle' || w.wave.phase === 'countdown'); }
export function earlyBonus(ctx: Ctx, w: World) {
  return w.wave.phase === 'countdown' ? Math.floor(w.wave.countdown * ctx.rules.earlyCallGoldPerSecond) : 0;
}
export function towerRange(ctx: Ctx, type: string) { return (ctx.towers[type].range ?? 0) * (1 + ctx.mods.towerRange); }
export function slotPos(w: World, ctx: Ctx, slot: number) {
  const alt = ctx.slotAlt[slot];
  return alt && w.barge ? alt : ctx.slots[slot];
}
export function dropUnlocked(w: World, ctx: Ctx) { return w.wave.started >= ctx.level.dropFromWave - 1; }
export function dropReady(w: World, ctx: Ctx) { return dropUnlocked(w, ctx) && w.time >= w.drop.readyAt && !w.result; }
export function dropSoldierCount(ctx: Ctx) { return ctx.rules.drop.soldiers + ctx.mods.dropSoldiers; }
function formation(ctx: Ctx, cx: number, cy: number, n: number, i: number) {
  const a = (i / n) * Math.PI * 2 - Math.PI / 2;
  const r = ctx.rules.melee.formationRadius;
  return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r };
}
function defaultRally(w: World, ctx: Ctx, slot: number) {
  const s = slotPos(w, ctx, slot);
  const n = nearestOnPaths(ctx, s.x, s.y);
  return { x: n.x, y: n.y };
}

// ---------- lệnh của người chơi ----------

export function applyCommand(w: World, ctx: Ctx, cmd: Command): CmdResult {
  if (w.result) return { ok: false, reason: 'Trận đã kết thúc' };
  switch (cmd.c) {
    case 'build': {
      const def = ctx.towers[cmd.type];
      if (!def || !ctx.level.towers.includes(cmd.type)) return { ok: false, reason: 'Tháp chưa mở' };
      if (cmd.slot < 0 || cmd.slot >= ctx.slots.length) return { ok: false, reason: 'Ô không hợp lệ' };
      if (towerAt(w, cmd.slot)) return { ok: false, reason: 'Ô đã có tháp' };
      const cost = buildCost(ctx, cmd.type);
      if (w.gold < cost) return { ok: false, reason: 'Không đủ vàng' };
      w.gold -= cost;
      const s = slotPos(w, ctx, cmd.slot);
      const t: Tower = {
        id: w.nextId++, slot: cmd.slot, type: cmd.type, level: 1, cooldown: 0, spent: cost,
        activeAt: w.time + ctx.rules.buildDropSeconds, rally: defaultRally(w, ctx, cmd.slot), soldiers: [], aim: 0, blindUntil: 0, form: '', skills: [0, 0], heat: 0, last: 0, run: null,
      };
      for (let i = 0; i < (def.soldiers ?? 0); i++) {
        t.soldiers.push({ id: w.nextId++, hp: 0, maxHp: 0, x: s.x, y: s.y, px: s.x, py: s.y, target: 0, respawnAt: t.activeAt, slotIdx: i });
      }
      w.towers.push(t);
      w.stats.built++;
      w.events.push({ k: 'build', slot: cmd.slot, type: cmd.type });
      return { ok: true };
    }
    case 'upgrade': {
      const t = towerAt(w, cmd.slot);
      if (!t) return { ok: false, reason: 'Không có tháp' };
      if (t.level >= ctx.level.maxTowerLevel) return { ok: false, reason: 'Đã tối đa ở màn này' };
      if (t.level === 3 && !(cmd.form && ctx.towers[t.type].forms?.[cmd.form])) return { ok: false, reason: 'Chọn một trong hai dạng' };
      const cost = upgradeCost(ctx, t);
      if (w.gold < cost) return { ok: false, reason: 'Không đủ vàng' };
      w.gold -= cost; t.spent += cost; t.level++; t.heat = 0; t.run = null;
      if (t.level === 4) { t.form = cmd.form!; w.events.push({ k: 'form', slot: cmd.slot, form: t.form }); }
      refitSoldiers(ctx, t);
      w.events.push({ k: 'upgrade', slot: cmd.slot });
      return { ok: true };
    }
    case 'skill': {
      const t = towerAt(w, cmd.slot);
      if (!t || t.level < 4) return { ok: false, reason: 'Kỹ năng mở ở cấp 4' };
      const cost = skillCost(ctx, t, cmd.i);
      if (!cost) return { ok: false, reason: 'Kỹ năng đã tối đa' };
      if (w.gold < cost) return { ok: false, reason: 'Không đủ vàng' };
      w.gold -= cost; t.spent += cost; t.skills[cmd.i]++;
      refitSoldiers(ctx, t);
      w.events.push({ k: 'skill', slot: cmd.slot, i: cmd.i });
      return { ok: true };
    }
    case 'ult': return castUlt(w, ctx, cmd.hero, cmd.x, cmd.y);
    case 'item': return useItem(w, ctx, cmd.id, cmd.x ?? 0, cmd.y ?? 0);
    case 'sell': {
      const t = towerAt(w, cmd.slot);
      if (!t) return { ok: false, reason: 'Không có tháp' };
      const refund = sellValue(ctx, t);
      w.gold += refund;
      for (const s of t.soldiers) releaseBlocked(w, s.id);
      w.towers = w.towers.filter(x => x !== t);
      w.events.push({ k: 'sell', slot: cmd.slot, refund });
      return { ok: true };
    }
    case 'rally': {
      const t = towerAt(w, cmd.slot);
      if (!t || !ctx.towers[t.type].soldiers) return { ok: false, reason: 'Không phải Barrack' };
      const s = slotPos(w, ctx, cmd.slot);
      if (groundDist(ctx, cmd.x - s.x, cmd.y - s.y) > (ctx.towers[t.type].rallyRange ?? 0)) return { ok: false, reason: 'Ngoài tầm tập kết' };
      if (nearestOnPaths(ctx, cmd.x, cmd.y).dist > ctx.level.roadWidth * 0.75) return { ok: false, reason: 'Điểm tập kết phải nằm trên đường' };
      t.rally = { x: cmd.x, y: cmd.y };
      for (const so of t.soldiers) { releaseBlocked(w, so.id); so.target = 0; }
      return { ok: true };
    }
    case 'moveHero': {
      const h = w.heroes.find(x => x.id === cmd.hero);
      if (!h) return { ok: false, reason: 'Không có hero' };
      if (h.respawnAt > 0) return { ok: false, reason: 'Hero đang hồi sức' };
      const W = ctx.level.world;
      h.ax = clamp(cmd.x, 10, W.width - 10); h.ay = clamp(cmd.y, 10, W.height - 10);
      h.moving = true; h.target = 0; h.stillAt = Infinity;
      releaseBlocked(w, h.id);
      return { ok: true };
    }
    case 'drop': {
      if (!dropUnlocked(w, ctx)) return { ok: false, reason: 'Thả Dù chưa mở' };
      if (w.time < w.drop.readyAt) return { ok: false, reason: `Thả Dù còn ${Math.ceil(w.drop.readyAt - w.time)} giây` };
      const n = nearestOnPaths(ctx, cmd.x, cmd.y);
      if (n.dist > ctx.level.roadWidth * 0.9) return { ok: false, reason: 'Thả Dù phải xuống đường' };
      const D = ctx.rules.drop;
      const count = dropSoldierCount(ctx);
      for (let i = 0; i < count; i++) {
        const p = formation(ctx, cmd.x, cmd.y, count, i);
        w.paras.push({
          id: w.nextId++, hp: D.hp * (1 + ctx.mods.dropHp), maxHp: D.hp * (1 + ctx.mods.dropHp), x: p.x, y: p.y, px: p.x, py: p.y, target: 0, respawnAt: 0, slotIdx: i,
          hx: p.x, hy: p.y, activeAt: w.time + 0.6, expiresAt: ctx.mods.dropStay ? 1e9 : w.time + 0.6 + D.seconds,
        });
      }
      w.drop.readyAt = w.time + dropCooldown(ctx);
      w.stats.drops++;
      w.events.push({ k: 'drop', x: cmd.x, y: cmd.y });
      return { ok: true };
    }
    case 'turbine': {
      const T = ctx.level.turbine;
      if (!T) return { ok: false, reason: 'Màn này không có tuabin' };
      if (w.time < w.turbine.readyAt) return { ok: false, reason: `Tuabin còn ${Math.ceil(w.turbine.readyAt - w.time)} giây` };
      w.turbine.readyAt = w.time + T.cooldown; w.turbine.sweepAt = w.time + 0.45;
      w.events.push({ k: 'turbine' });
      return { ok: true };
    }
    case 'jam': {
      const e = w.enemies.find(e => e.boss && e.boss.reapAt > 0 && e.hp > 0);
      if (!e) return { ok: false, reason: 'Lưỡi gặt chưa quay' };
      const R = ctx.enemies[e.type].reap!;
      e.boss!.reapAt = 0; e.boss!.nextReap = w.time + R.every; e.boss!.jammedUntil = w.time + R.jam; e.stunUntil = w.time + R.jam;
      w.events.push({ k: 'jam', id: e.id, seconds: R.jam });
      return { ok: true };
    }
    case 'callWave': {
      if (!canCallWave(w)) return { ok: false, reason: 'Chưa gọi được' };
      const bonus = earlyBonus(ctx, w);
      if (bonus > 0) w.stats.earlyCalls++;
      w.gold += bonus;
      startWave(w, ctx, bonus);
      return { ok: true };
    }
  }
}

function clamp(v: number, a: number, b: number) { return Math.max(a, Math.min(b, v)); }

function releaseBlocked(w: World, blockerId: number) {
  for (const e of w.enemies) if (e.blockedBy === blockerId) e.blockedBy = 0;
}

function startWave(w: World, ctx: Ctx, bonus: number) {
  const idx = w.wave.started;
  const every = ctx.level.bargeEvery ?? 0;
  if (every > 0) {
    const bargeSlot = ctx.slotAlt.findIndex(a => a);
    if (bargeSlot >= 0 && idx > 0 && idx % every === 0) moveBarge(w, ctx, bargeSlot);
    if (bargeSlot >= 0 && (idx + 1) % every === 0 && idx + 1 < ctx.level.waves.length) w.events.push({ k: 'bargeWarn', slot: bargeSlot });
  }
  const groups = ctx.level.waves[idx];
  for (const g of groups) {
    const def = ctx.enemies[g.enemy];
    const gap = g.interval ?? def.spacing;
    for (let i = 0; i < g.count; i++) w.wave.spawns.push({ at: w.time + (g.delay ?? 0) + i * gap, type: g.enemy, path: g.path ?? 0 });
  }
  w.wave.spawns.sort((a, b) => a.at - b.at);
  w.wave.started++;
  w.wave.phase = 'running';
  if (!w.team) ctx.level.heroes.forEach((h, i) => { if (h.joinWave === w.wave.started) w.events.push({ k: 'heroJoin', hero: addHero(w, ctx, i).id }); });
  w.events.push({ k: 'waveStart', wave: w.wave.started, bonus });
}

/** Xà lan đổi chỗ: tháp trên xà lan đi theo, lính Barrack tập kết lại ở đoạn đường gần nhất. */
function moveBarge(w: World, ctx: Ctx, slot: number) {
  w.barge = w.barge ? 0 : 1;
  const t = towerAt(w, slot);
  if (t) {
    t.rally = defaultRally(w, ctx, slot);
    for (const s of t.soldiers) { releaseBlocked(w, s.id); s.target = 0; }
  }
  w.events.push({ k: 'barge', slot });
}

// ---------- một nhịp ----------

export function step(w: World, ctx: Ctx) {
  if (w.result) return;
  const dt = ctx.dt;
  w.tick++;
  w.time = w.tick * dt;

  for (const e of w.enemies) { e.px = e.x; e.py = e.y; if (e.flash > 0) e.flash -= dt; }
  for (const h of w.heroes) { h.px = h.x; h.py = h.y; }
  for (const t of w.towers) for (const s of t.soldiers) { s.px = s.x; s.py = s.y; }
  for (const p of w.paras) { p.px = p.x; p.py = p.y; }

  updateWaves(w, ctx);
  updateHeroes(w, ctx, dt);
  updateSoldiers(w, ctx, dt);
  updateParas(w, ctx, dt);
  updateTurbine(w, ctx);
  updateEnemies(w, ctx, dt);
  updateTowers(w, ctx, dt);
  updateProjectiles(w, ctx, dt);
  updateZones(w, ctx, dt);

  w.enemies = w.enemies.filter(e => e.hp > 0 && e.dist < ctx.paths[e.path].length);

  if (w.lives <= 0) { w.lives = 0; w.result = 'lose'; w.events.push({ k: 'end', result: 'lose' }); }
  else if (w.wave.phase === 'finished' && w.enemies.length === 0) { w.result = 'win'; w.events.push({ k: 'end', result: 'win' }); }
}

function updateWaves(w: World, ctx: Ctx) {
  const wv = w.wave;
  while (wv.spawns.length && wv.spawns[0].at <= w.time + 1e-9) {
    const s = wv.spawns.shift()!;
    const def = ctx.enemies[s.type];
    const hp = def.hp * w.hpMult;
    const lane = (rand(w) * 2 - 1) * ctx.rules.enemyLaneSpread;
    const path = Math.min(s.path ?? 0, ctx.paths.length - 1);
    const p = ctx.paths[path].at(0);
    w.enemies.push({
      id: w.nextId++, type: s.type, hp, maxHp: hp, shield: def.shield ?? 0, path, dist: 0, lane,
      x: p.x + p.nx * lane, y: p.y + p.ny * lane, px: p.x, py: p.y,
      slowUntil: 0, slowPct: 0, stunUntil: 0, blockedBy: 0, atkTimer: 0, flash: 0, reactAt: -99, crackUntil: 0, burnUntil: 0, burnDps: 0, freezeUntil: 0, freezeAt: -99, brittle: 0,
      ...(def.reap ? { boss: { nextReap: w.time + 8, reapAt: 0, nextSalt: w.time + 12, jammedUntil: 0 } } : {}),
    });
  }
  if (wv.phase === 'running' && wv.spawns.length === 0) {
    w.gold += ctx.level.waveBonus;
    if (wv.started >= ctx.level.waves.length) wv.phase = 'finished';
    else { wv.phase = 'countdown'; wv.countdown = ctx.rules.nextWaveDelay; }
  } else if (wv.phase === 'countdown') {
    wv.countdown -= ctx.dt;
    if (wv.countdown <= 0) { wv.countdown = 0; startWave(w, ctx, 0); }
  }
}

/** Tìm địch bộ để chặn quanh điểm (cx, cy). Ưu tiên địch chưa bị ai chặn. */
function findMeleeTarget(w: World, ctx: Ctx, cx: number, cy: number, radius: number, selfId: number, air = false): Enemy | undefined {
  let free: Enemy | undefined, freeD = Infinity, busy: Enemy | undefined, busyD = Infinity;
  for (const e of w.enemies) {
    if (e.hp <= 0 || (ctx.enemies[e.type].flying && !air)) continue;
    const d = Math.hypot(e.x - cx, e.y - cy);
    if (d > radius) continue;
    if (e.blockedBy === 0 || e.blockedBy === selfId) { if (d < freeD) { free = e; freeD = d; } }
    else if (d < busyD) { busy = e; busyD = d; }
  }
  return free ?? busy;
}

function moveToward(o: { x: number; y: number }, tx: number, ty: number, dist: number): boolean {
  const dx = tx - o.x, dy = ty - o.y, d = Math.hypot(dx, dy);
  if (d <= dist) { o.x = tx; o.y = ty; return true; }
  o.x += (dx / d) * dist; o.y += (dy / d) * dist;
  return false;
}

/** Một lính bộ: tìm địch quanh điểm đứng, chặn và đánh; không có địch thì về chỗ và hồi máu. */
function meleeUnit(w: World, ctx: Ctx, s: Soldier, home: { x: number; y: number }, dps: number, group: DamageGroup, dt: number, reachK = 1, air = false) {
  const m = ctx.rules.melee, engage = m.engageRadius * reachK;
  let tgt = s.target ? w.enemies.find(e => e.id === s.target && e.hp > 0) : undefined;
  if (tgt && Math.hypot(tgt.x - home.x, tgt.y - home.y) > engage * 1.6) { if (tgt.blockedBy === s.id) tgt.blockedBy = 0; tgt = undefined; }
  if (!tgt) {
    tgt = findMeleeTarget(w, ctx, home.x, home.y, engage, s.id, air);
    if (tgt && tgt.blockedBy === 0) tgt.blockedBy = s.id;
  }
  s.target = tgt ? tgt.id : 0;
  if (tgt) {
    const side = s.x <= tgt.x ? -1 : 1;
    const reached = moveToward(s, tgt.x + side * m.reach, tgt.y, m.soldierSpeed * dt);
    if (reached || Math.hypot(s.x - tgt.x, s.y - tgt.y) <= m.reach + 4) hurtEnemy(w, ctx, tgt, dps * dt, group, false, false);
  } else {
    const atHome = moveToward(s, home.x, home.y, m.soldierSpeed * dt);
    if (atHome) s.hp = Math.min(s.maxHp, s.hp + m.soldierRegenPerSecond * dt);
  }
}

function updateSoldiers(w: World, ctx: Ctx, dt: number) {
  for (const t of w.towers) {
    const def = ctx.towers[t.type];
    if (!def.soldiers) continue;
    const base = slotPos(w, ctx, t.slot), st = towerStats(ctx, t);
    if (st.stun && w.time >= t.heat) {
      const s = t.soldiers.find(s => s.respawnAt === 0 && s.target), e = s && w.enemies.find(e => e.id === s.target);
      if (e) {
        t.heat = w.time + 8;
        for (const o of w.enemies) if (o.hp > 0 && !o.boss && Math.hypot(o.x - e.x, o.y - e.y) <= 48) o.stunUntil = Math.max(o.stunUntil, w.time + st.stun);
        w.events.push({ k: 'stun', x: e.x, y: e.y, r: 48 });
      }
    }
    for (const s of t.soldiers) {
      if (s.respawnAt > 0) {
        if (w.time >= s.respawnAt) { s.respawnAt = 0; s.maxHp = st.soldierHp; s.hp = s.maxHp; s.x = base.x; s.y = base.y; s.target = 0; }
        else continue;
      }
      const home = formation(ctx, t.rally.x, t.rally.y, def.soldiers, s.slotIdx);
      meleeUnit(w, ctx, s, home, st.soldierDps, def.group, dt, st.engage, st.blockAir);
    }
  }
}

function updateParas(w: World, ctx: Ctx, dt: number) {
  const D = ctx.rules.drop;
  for (const p of w.paras) {
    if (w.time < p.activeAt || p.hp <= 0) continue;
    meleeUnit(w, ctx, p, { x: p.hx, y: p.hy }, D.dps, 'control', dt);
    if (ctx.mods.dropAir && !p.target) { const e = w.enemies.find(e => e.hp > 0 && ctx.enemies[e.type].flying && Math.hypot(e.x - p.x, e.y - p.y) <= 110); if (e) hurtEnemy(w, ctx, e, 6 * dt, 'physical', false, false); }
  }
  const keep: Para[] = [];
  for (const p of w.paras) {
    if (p.hp > 0 && w.time < p.expiresAt) { keep.push(p); continue; }
    releaseBlocked(w, p.id);
    if (p.hp > 0 && ctx.mods.dropExplode) blast(w, ctx, p.x, p.y, 45, 30);
  }
  w.paras = keep;
}

function updateHeroes(w: World, ctx: Ctx, dt: number) {
  const m = ctx.rules.melee;
  w.heroes.forEach((h, i) => {
    const def = ctx.heroes[h.type];
    if (h.respawnAt > 0) {
      if (w.time >= h.respawnAt) {
        const s = ctx.heroStarts[i];
        h.respawnAt = 0; h.hp = h.maxHp; h.x = s.x; h.y = s.y; h.px = s.x; h.py = s.y; h.ax = s.x; h.ay = s.y; h.moving = false; h.target = 0;
      }
      return;
    }
    h.cooldown -= dt;
    if (h.moving) {
      const dx = h.ax - h.x; if (Math.abs(dx) > 1) h.facing = dx > 0 ? 1 : -1;
      if (moveToward(h, h.ax, h.ay, def.speed * (1 + ctx.mods.heroSpeed) * dt)) { h.moving = false; h.stillAt = w.time; }
      return;
    }
    let tgt = h.target ? w.enemies.find(e => e.id === h.target && e.hp > 0) : undefined;
    if (tgt && Math.hypot(tgt.x - h.ax, tgt.y - h.ay) > m.engageRadius * 1.6 && def.attack === 'melee') { if (tgt.blockedBy === h.id) tgt.blockedBy = 0; tgt = undefined; }
    if (!tgt) {
      tgt = findMeleeTarget(w, ctx, h.ax, h.ay, m.engageRadius + 4, h.id);
      if (tgt && tgt.blockedBy === 0) tgt.blockedBy = h.id;
    }
    if (def.attack === 'ranged') {
      // Ưu tiên địch đang đánh mình, nếu không thì địch đi xa nhất trong tầm.
      let shoot = tgt;
      if (!shoot) {
        let best = -1;
        for (const e of w.enemies) {
          if (e.hp <= 0) continue;
          if (groundDist(ctx, e.x - h.x, e.y - h.y) <= def.range && e.dist > best) { best = e.dist; shoot = e; }
        }
      }
      h.target = tgt ? tgt.id : 0;
      if (!tgt) moveToward(h, h.ax, h.ay, def.speed * dt);
      if (shoot && h.cooldown <= 0) {
        const K = def.skills;
        // Cắm Chốt và Xả Đạn cộng nhịp
        const burst = K && w.time >= h.burstAt; if (K && w.time >= h.burstAt + K.burst.seconds) h.burstAt = w.time + K.burst.every;
        h.cooldown = def.interval / (1 + (K && w.time - h.stillAt >= K.steady.after ? K.steady.haste : 0) + (burst ? K!.burst.haste : 0));
        h.facing = shoot.x >= h.x ? 1 : -1;
        w.events.push({ k: 'heroShot', hero: h.id, x: h.x, y: h.y, tx: shoot.x, ty: shoot.y, target: shoot.id });
        hurtEnemy(w, ctx, shoot, def.damage, def.group, false, false);
        if (K) {
          burn(w, shoot, K.burn.dps * (1 + ctx.mods.heroSkill), K.burn.seconds);
          if (w.time >= h.grenadeAt) {
            h.grenadeAt = w.time + K.grenade.every;
            w.events.push({ k: 'grenade', hero: h.id, x: shoot.x, y: shoot.y, r: K.grenade.radius });
            blast(w, ctx, shoot.x, shoot.y, K.grenade.radius, K.grenade.damage * (1 + ctx.mods.heroSkill));
          }
        }
      }
    } else {
      h.target = tgt ? tgt.id : 0;
      if (tgt) {
        const side = h.x <= tgt.x ? -1 : 1;
        h.facing = -side;
        const close = moveToward(h, tgt.x + side * m.reach, tgt.y, def.speed * dt) || Math.hypot(h.x - tgt.x, h.y - tgt.y) <= m.reach + 4;
        if (close && h.cooldown <= 0) {
          h.cooldown = def.interval;
          w.events.push({ k: 'heroHit', hero: h.id, target: tgt.id });
          hurtEnemy(w, ctx, tgt, def.damage, def.group, false, false);
        }
      } else moveToward(h, h.ax, h.ay, def.speed * dt);
    }
    const fighting = w.enemies.some(e => e.blockedBy === h.id);
    if (!fighting && w.time - h.lastHurt > ctx.rules.heroIdleRegenDelay) h.hp = Math.min(h.maxHp, h.hp + def.regenPerSecond * dt);
  });
}

type BlockerRef = { obj: Soldier | Hero; kind: 'hero' | 'soldier' | 'para'; owner?: Tower };
function findBlocker(w: World, id: number): BlockerRef | undefined {
  for (const h of w.heroes) if (h.id === id) return h.respawnAt > 0 ? undefined : { obj: h, kind: 'hero' };
  for (const t of w.towers) for (const s of t.soldiers) if (s.id === id) return s.respawnAt > 0 ? undefined : { obj: s, kind: 'soldier', owner: t };
  for (const p of w.paras) if (p.id === id) return p.hp > 0 ? { obj: p, kind: 'para' } : undefined;
  return undefined;
}

/** Cánh tuabin quét qua: đau, choáng và bị hất ngược lại một đoạn. */
function updateTurbine(w: World, ctx: Ctx) {
  const T = ctx.level.turbine;
  if (!T || !w.turbine.sweepAt || w.time < w.turbine.sweepAt) return;
  w.turbine.sweepAt = 0;
  for (const e of w.enemies) {
    if (e.hp <= 0 || Math.hypot(e.x - T.cx, e.y - T.cy) > T.radius) continue;
    hurtEnemy(w, ctx, e, T.damage, 'physical', true, false);
    if (e.hp <= 0 || ctx.enemies[e.type].boss) continue;
    e.stunUntil = Math.max(e.stunUntil, w.time + T.stun);
    e.dist = Math.max(0, e.dist - T.push);
    if (e.blockedBy) { const id = e.blockedBy; e.blockedBy = 0; for (const h of w.heroes) if (h.id === id) h.target = 0; }
    const p = ctx.paths[e.path].at(e.dist);
    e.x = p.x + p.nx * e.lane; e.y = p.y + p.ny * e.lane;
  }
}

/** Máy Gặt Muối: lấy đà rồi gặt sạch lính quanh mình (chạm kịp thì kẹt lưỡi), thỉnh thoảng phun muối che mắt tháp. */
function updateBoss(w: World, ctx: Ctx, e: Enemy) {
  const def = ctx.enemies[e.type], b = e.boss!, R = def.reap!, S = def.salt!;
  if (b.reapAt > 0 && w.time >= b.reapAt) {
    b.reapAt = 0; b.nextReap = w.time + R.every;
    w.events.push({ k: 'reap', id: e.id, x: e.x, y: e.y, r: R.radius });
    const near = (o: { x: number; y: number }) => Math.hypot(o.x - e.x, o.y - e.y) <= R.radius;
    for (const t of w.towers) for (const s of t.soldiers) if (s.respawnAt === 0 && near(s)) hurtAlly(w, ctx, { obj: s, kind: 'soldier', owner: t }, 9999);
    for (const p of w.paras) if (p.hp > 0 && near(p)) hurtAlly(w, ctx, { obj: p, kind: 'para' }, 9999);
    for (const h of w.heroes) if (h.respawnAt === 0 && near(h)) hurtAlly(w, ctx, { obj: h, kind: 'hero' }, R.heroDamage);
  } else if (b.reapAt === 0 && w.time >= b.nextReap && w.time >= b.jammedUntil) {
    b.reapAt = w.time + R.windup;
    w.events.push({ k: 'reapStart', id: e.id, seconds: R.windup });
  }
  if (w.time >= b.nextSalt && w.time >= b.jammedUntil) {
    b.nextSalt = w.time + S.every;
    const hit = w.towers.filter(t => { const s = slotPos(w, ctx, t.slot); return Math.hypot(s.x - e.x, s.y - e.y) <= S.radius; });
    for (const t of hit) t.blindUntil = w.time + S.seconds;
    w.events.push({ k: 'salt', x: e.x, y: e.y, r: S.radius, towers: hit.map(t => t.id) });
  }
}

/** Trừ máu phe ta; gục thì hẹn giờ quay lại và thả con địch đang bị chặn. */
function hurtAlly(w: World, ctx: Ctx, b: BlockerRef, amount: number) {
  if (b.kind === 'soldier') amount *= 1 - towerStats(ctx, b.owner!).soldierArmor;
  b.obj.hp -= amount;
  if (b.kind === 'hero') (b.obj as Hero).lastHurt = w.time;
  if (b.obj.hp > 0) return;
  b.obj.hp = 0;
  if (b.kind === 'hero') {
    const h = b.obj as Hero;
    h.respawnAt = w.time + ctx.heroes[h.type].respawnSeconds - ctx.mods.heroRespawn;
    w.events.push({ k: 'heroDie', hero: h.id });
  } else if (b.kind === 'soldier') {
    const s = b.obj as Soldier;
    s.respawnAt = w.time + towerStats(ctx, b.owner!).respawn;
    w.events.push({ k: 'soldierDie', x: s.x, y: s.y });
  } else w.events.push({ k: 'soldierDie', x: b.obj.x, y: b.obj.y });
  releaseBlocked(w, b.obj.id);
}

function updateEnemies(w: World, ctx: Ctx, dt: number) {
  for (const e of w.enemies) {
    if (e.hp <= 0) continue;
    const def = ctx.enemies[e.type];
    if (def.regen && w.time >= e.slowUntil) e.hp = Math.min(e.maxHp, e.hp + def.regen * (e.blockedBy ? 0.5 : 1) * dt);
    if (def.heal) for (const o of w.enemies) if (o !== e && o.hp > 0 && o.hp < o.maxHp && !ctx.enemies[o.type].boss && Math.hypot(o.x - e.x, o.y - e.y) <= def.heal.radius) o.hp = Math.min(o.maxHp, o.hp + def.heal.perSecond * dt);
    if (e.boss) updateBoss(w, ctx, e);
    if (w.time < e.burnUntil) { hurtEnemy(w, ctx, e, e.burnDps * dt, 'control', false, false); if (e.hp <= 0) continue; }
    const path = ctx.paths[e.path];
    if (e.blockedBy) {
      const b = findBlocker(w, e.blockedBy);
      if (!b) { e.blockedBy = 0; }
      else {
        // Đứng lại và đánh khi kẻ chặn đã tới sát.
        if (Math.hypot(b.obj.x - e.x, b.obj.y - e.y) <= ctx.rules.melee.reach + 6) {
          if (w.time >= e.stunUntil) hurtAlly(w, ctx, b, def.dps * dt);
        }
        continue;
      }
    }
    if (w.time < e.stunUntil) continue;
    const slow = w.time < e.slowUntil ? 1 - e.slowPct : 1;
    // vách năng lượng của An: địch bộ đứng khựng trước vách, boss thì ì ạch đẩy qua
    const wall = !def.flying && w.zones.find(z => z.kind === 'wall' && z.path === e.path && e.dist < z.a && e.dist > z.a - 20 - def.size * 0.6);
    if (wall && !e.boss) continue;
    e.dist += def.speed * slow * (wall ? 0.3 : 1) * dt;
    if (e.dist >= path.length) {
      w.lives -= def.lives;
      w.stats.leaked++;
      w.events.push({ k: 'leak', lives: def.lives });
      e.dist = path.length;
      e.hp = 0;
      continue;
    }
    const p = path.at(e.dist);
    e.x = p.x + p.nx * e.lane; e.y = p.y + p.ny * e.lane;
  }
}

function inRange(ctx: Ctx, e: Enemy, x: number, y: number, r: number, air: boolean) {
  if (e.hp <= 0) return false;
  if (ctx.enemies[e.type].flying && !air) return false;
  return Math.hypot(e.x - x, e.y - y) <= r;
}

/** Trong tầm tháp: hình elip nằm trên mặt đất, đúng bằng vòng vẽ trên màn hình. */
function inTowerRange(ctx: Ctx, e: Enemy, x: number, y: number, r: number, air: boolean) {
  if (e.hp <= 0) return false;
  if (ctx.enemies[e.type].flying && !air) return false;
  return groundDist(ctx, e.x - x, e.y - y) <= r;
}

/** Quãng còn lại tới trạm, để tháp nhắm con gần trạm nhất kể cả khi hai đường dài khác nhau. */
function remaining(ctx: Ctx, e: Enemy) { return ctx.paths[e.path].length - e.dist; }

function updateTowers(w: World, ctx: Ctx, dt: number) {
  for (const t of w.towers) {
    const def = ctx.towers[t.type];
    if (!def.projectile || w.time < t.activeAt || w.time < t.blindUntil) continue;
    const st = towerStats(ctx, t);
    t.cooldown -= dt;
    if (t.run && w.time >= t.run.at) bombRound(w, ctx, st, t);
    if (st.spin && t.cooldown < -0.3) t.heat = Math.max(0, t.heat - dt * 0.4);
    if (t.cooldown > 0) continue;
    const s = slotPos(w, ctx, t.slot);
    if (def.drones) { launchDrones(w, ctx, st, t, s); continue; }
    let tgt: Enemy | undefined, best = Infinity;
    for (const e of w.enemies) {
      if (!inTowerRange(ctx, e, s.x, s.y, st.range, st.air)) continue;
      const score = (def.target === 'strong' ? -(e.hp + e.shield) : remaining(ctx, e)) - (st.preferAir && ctx.enemies[e.type].flying ? 1e5 : 0);
      if (score < best) { best = score; tgt = e; }
    }
    if (!tgt) { t.cooldown = Math.max(t.cooldown, -1); continue; }
    t.cooldown = Math.max(0, t.cooldown + dt) - dt + st.interval / (1 + st.spin * t.heat);
    if (st.spin) t.heat = Math.min(1, t.heat + st.interval / 3);
    if (st.focus) t.heat = t.last === tgt.id ? Math.min(1, t.heat + 0.2) : 0;
    t.last = tgt.id;
    t.aim = Math.atan2(tgt.y - s.y, tgt.x - s.x);
    const dmg = st.damage * (st.focus ? 1 + st.focus * t.heat : 1);
    if (st.shot === 'beam') fireBeam(w, ctx, st, t, s, tgt, dmg);
    else if (st.shot === 'aura') {
      w.events.push({ k: 'aura', tower: t.id });
      for (const e of w.enemies) if (inTowerRange(ctx, e, s.x, s.y, st.range, true)) { chill(w, e, st.slowPct, st.interval + 0.25); hurtEnemy(w, ctx, e, dmg, st.group, false, false); }
    } else if (st.shot === 'cone') {
      w.events.push({ k: 'cone', tower: t.id, tx: tgt.x, ty: tgt.y, target: tgt.id });
      for (const e of w.enemies) {
        if (!inTowerRange(ctx, e, s.x, s.y, st.range, true)) continue;
        const d = Math.atan2(e.y - s.y, e.x - s.x) - t.aim;
        if (e !== tgt && Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) > 0.42) continue;
        chill(w, e, st.slowPct, st.slowSeconds);
        if (!e.boss && w.time - e.freezeAt >= 8) freeze(w, e, st.freeze, st.brittle);
        hurtEnemy(w, ctx, e, dmg, st.group, true, false);
      }
    } else if (st.shot === 'hitscan') {
      const k = ctx.enemies[tgt.type].flying ? st.airMult : 1;
      w.events.push({ k: 'shot', tower: t.id, x: s.x, y: s.y, tx: tgt.x, ty: tgt.y, target: tgt.id });
      if (st.shrapnel) for (const o of w.enemies) if (o !== tgt && inRange(ctx, o, tgt.x, tgt.y, 30, true)) hurtEnemy(w, ctx, o, dmg * k * st.shrapnel, st.group, false, false);
      hurtEnemy(w, ctx, tgt, dmg * k, st.group, false, false, st.pierceArmor);
    } else {
      const tx = tgt.x, ty = tgt.y;
      w.projectiles.push({
        id: w.nextId++, kind: 'shard', sx: s.x, sy: s.y - 10, tx, ty, t: 0, flight: st.flight, target: tgt.id,
        damage: dmg, group: st.group, splash: st.splash, slowPct: st.slowPct, slowSeconds: st.slowSeconds,
      });
      w.events.push({ k: 'shot', tower: t.id, x: s.x, y: s.y, tx, ty, target: tgt.id });
    }
  }
}

/** Loạt bom sau cách loạt trước chừng này giây; mỗi con lệch nhau một chút cho ra dáng cả đàn. */
const BOMB_GAP = 0.55, BOMB_STAGGER = 0.05;

/** Có địch trong tầm thì cả đội cất cánh; xong chuyến mới tính giờ bay chuyến sau. */
function launchDrones(w: World, ctx: Ctx, st: TowerStats, t: Tower, s: { x: number; y: number }) {
  if (t.run) return;
  if (!w.enemies.some(e => inTowerRange(ctx, e, s.x, s.y, st.range, st.air))) { t.cooldown = Math.max(t.cooldown, -1); return; }
  t.cooldown = st.interval;
  t.run = { round: 0, at: w.time };
  bombRound(w, ctx, st, t);
}

/** Một loạt: mỗi drone chọn một cụm địch khác nhau, hết cụm mới dồn chung. Không còn địch thì cả đội về sớm. */
function bombRound(w: World, ctx: Ctx, st: TowerStats, t: Tower) {
  const s = slotPos(w, ctx, t.slot), run = t.run!, flight = run.round ? BOMB_GAP : st.flight, last = run.round + 1 >= st.bombCount;
  const foes = w.enemies.filter(e => inTowerRange(ctx, e, s.x, s.y, st.range * (run.round ? 1.15 : 1), st.air)).sort((a, b) => remaining(ctx, a) - remaining(ctx, b) || a.id - b.id);
  if (!foes.length) { t.run = null; w.events.push({ k: 'dronesHome', tower: t.id }); return; }
  // điểm rơi tính trước theo tốc độ địch
  const spots = foes.map(e => {
    if (e.blockedBy || w.time < e.stunUntil) return { e, x: e.x, y: e.y, n: 0 };
    const slow = w.time < e.slowUntil ? 1 - e.slowPct : 1, p = ctx.paths[e.path].at(e.dist + ctx.enemies[e.type].speed * slow * flight);
    return { e, x: p.x + p.nx * e.lane, y: p.y + p.ny * e.lane, n: 0 };
  });
  for (let i = 0; i < st.droneCount; i++) {
    let pick = spots[0];
    for (const q of spots) if (q.n < pick.n) pick = q;
    for (const q of spots) if (Math.hypot(q.x - pick.x, q.y - pick.y) <= st.splash * 0.6) q.n++;
    // bu bám: càng nhiều bom rơi vào một con thì càng đau
    if (st.focus) { t.heat = t.last === pick.e.id ? Math.min(1, t.heat + 0.2) : 0; t.last = pick.e.id; }
    const a = i * 2.4, r = pick.n > 1 ? 7 : 0, tx = pick.x + Math.cos(a) * r, ty = pick.y + Math.sin(a) * r * 0.6, f = flight + (i % 4) * BOMB_STAGGER;
    w.projectiles.push({
      id: w.nextId++, kind: 'shell', sx: s.x, sy: s.y - 10, tx, ty, t: 0, flight: f, target: pick.e.id,
      damage: st.damage * (1 + st.focus * t.heat), group: st.group, splash: st.splash, slowPct: 0, slowSeconds: 0,
      ...(st.fireDps ? { fire: st.fireDps } : {}), ...(st.second ? { second: st.second } : {}),
    });
    w.events.push({ k: 'bomb', tower: t.id, drone: i, tx, ty, flight: f, last });
  }
  t.run = last ? null : { round: run.round + 1, at: w.time + (run.round ? BOMB_GAP : st.flight * 0.75) };
}

function chill(w: World, e: Enemy, pct: number, seconds: number) {
  e.slowPct = Math.max(w.time < e.slowUntil ? e.slowPct : 0, pct); e.slowUntil = Math.max(e.slowUntil, w.time + seconds);
}
function freeze(w: World, e: Enemy, seconds: number, brittle: number) {
  e.freezeAt = w.time; e.freezeUntil = w.time + seconds; e.brittle = brittle;
  e.stunUntil = Math.max(e.stunUntil, w.time + seconds); chill(w, e, 0.35, seconds);
}
function burn(w: World, e: Enemy, dps: number, seconds: number) {
  e.burnDps = Math.max(w.time < e.burnUntil ? e.burnDps : 0, dps); e.burnUntil = w.time + seconds;
}
/** Vụ nổ không từ tháp: lựu đạn của Bảo, lính dù nổ, Pháo Quỹ Đạo. Cũng kích Vỡ Vụn. */
function blast(w: World, ctx: Ctx, x: number, y: number, r: number, dmg: number) {
  w.events.push({ k: 'explode', x, y, r });
  for (const e of [...w.enemies]) if (inRange(ctx, e, x, y, r, true)) hurtEnemy(w, ctx, e, dmg, 'physical', true, true);
}
function refitSoldiers(ctx: Ctx, t: Tower) {
  const hp = towerStats(ctx, t).soldierHp;
  for (const s of t.soldiers) { if (s.respawnAt === 0) s.hp = Math.min(hp, s.hp + (hp - s.maxHp)); s.maxHp = hp; }
}
const zone = (w: World, z: Partial<Zone> & Pick<Zone, 'kind' | 'x' | 'y' | 'until'>) => { w.zones.push({ id: w.nextId++, r: 0, dps: 0, from: w.time, path: -1, a: 0, b: 0, hit: [], ...z }); };

function castUlt(w: World, ctx: Ctx, id: number, x: number, y: number): CmdResult {
  const h = w.heroes.find(h => h.id === id), U = h && ctx.heroes[h.type].ult;
  if (!h || !U || !ctx.level.ults) return { ok: false, reason: 'Hero này chưa có tuyệt chiêu' };
  if (w.time < h.ultAt) return { ok: false, reason: `${U.name} còn ${Math.ceil(h.ultAt - w.time)} giây` };
  const n = nearestOnPaths(ctx, x, y), k = 1 + ctx.mods.heroSkill;
  if (U.kind !== 'rain' && n.dist > ctx.level.roadWidth) return { ok: false, reason: `${U.name} phải đặt trên đường` };
  // mọi đường đi qua chỗ này đều dính, vì nhiều màn có hai lối chập vào nhau
  if (U.kind !== 'rain') ctx.paths.forEach((p, i) => {
    const q = p.nearest(n.x, n.y);
    if (q.dist > 12) return;
    if (U.kind === 'wall') zone(w, { kind: 'wall', x: n.x, y: n.y, until: w.time + U.seconds, path: i, a: q.along });
    else zone(w, { kind: 'strike', x: n.x, y: n.y, r: 34, dps: U.damage! * k, until: w.time + U.seconds, path: i, a: Math.min(p.length, q.along + U.half!), b: Math.max(0, q.along - U.half!) });
  });
  else zone(w, { kind: 'rain', x, y, r: U.radius!, dps: U.dps! * k, until: w.time + U.seconds });
  h.ultAt = w.time + ultCooldown(ctx, h.type);
  if (ctx.mods.ultHeal && h.respawnAt === 0) h.hp = h.maxHp;
  w.events.push({ k: 'ult', hero: h.id, kind: U.kind, x: U.kind === 'rain' ? x : n.x, y: U.kind === 'rain' ? y : n.y });
  return { ok: true };
}

function useItem(w: World, ctx: Ctx, id: string, x: number, y: number): CmdResult {
  const i = w.items.indexOf(id), I = ctx.rules.items;
  if (i < 0) return { ok: false, reason: 'Không mang vật phẩm này' };
  if (id === 'bomlanh') for (const e of w.enemies) { if (e.boss) chill(w, e, 0.5, I.freezeSeconds); else freeze(w, e, I.freezeSeconds, 0); }
  else if (id === 'cuuthuong') w.heroes.forEach((h, k) => {
    if (h.respawnAt > 0) { const s = ctx.heroStarts[k]; h.respawnAt = 0; h.x = h.px = h.ax = s.x; h.y = h.py = h.ay = s.y; h.moving = false; h.target = 0; }
    h.hp = h.maxHp;
  });
  else if (id === 'tiepte') w.gold += I.gold;
  else if (id === 'khientram') w.lives += I.lives;
  else if (id === 'emp') for (const e of w.enemies) e.shield = 0;
  w.items.splice(i, 1);
  w.events.push({ k: 'item', id, x, y });
  if (id === 'phao') blast(w, ctx, x, y, I.orbitalRadius, I.orbitalDamage);
  return { ok: true };
}

function updateZones(w: World, ctx: Ctx, dt: number) {
  if (!w.zones.length) return;
  for (const z of w.zones) {
    if (z.kind === 'fire') { for (const e of w.enemies) if (e.hp > 0 && inRange(ctx, e, z.x, z.y, z.r, false)) burn(w, e, z.dps, 0.3); }
    else if (z.kind === 'rain') { for (const e of w.enemies) if (inRange(ctx, e, z.x, z.y, z.r, true)) hurtEnemy(w, ctx, e, z.dps * dt, 'physical', false, false); }
    else if (z.kind === 'strike') {
      const p = strikeAt(w, ctx, z);
      for (const e of w.enemies) if (!z.hit.includes(e.id) && inRange(ctx, e, p.x, p.y, z.r, true)) { z.hit.push(e.id); hurtEnemy(w, ctx, e, z.dps, 'laser', true, false); }
    }
  }
  w.zones = w.zones.filter(z => w.time < z.until);
}
/** Chỗ tia vệ tinh đang rọi. */
export function strikeAt(w: World, ctx: Ctx, z: Zone) { const u = Math.min(1, (w.time - z.from) / (z.until - z.from)); return ctx.paths[z.path].at(z.a + (z.b - z.a) * u); }

/** Laser Gun: tia qua mục tiêu rồi đi tới mép bản đồ, dội lại và tự lệch tối đa 15° về con địch dễ trúng nhất. */
function fireBeam(w: World, ctx: Ctx, st: TowerStats, t: Tower, s: { x: number; y: number }, tgt: Enemy, dmg: number) {
  const W = ctx.level.world, n = st.bounces;
  const pts = [{ x: s.x, y: s.y }], targets = [tgt.id];
  let x = s.x, y = s.y, a = Math.atan2(tgt.y - y, tgt.x - x);
  const hits: [Enemy, number][] = [[tgt, 1]];
  if (st.pierceLine) {
    // Xuyên Hàng: tia đi hết tầm, trúng mọi địch dọc đường
    const dx = Math.cos(a), dy = Math.sin(a), len = st.range * 1.15;
    pts.push({ x: x + dx * len, y: y + dy * len });
    for (const e of w.enemies) { const u = (e.x - x) * dx + (e.y - y) * dy; if (e !== tgt && e.hp > 0 && u > 0 && u < len && Math.abs((e.x - x) * dy - (e.y - y) * dx) <= 14) { hits.push([e, st.pierceLine]); targets.push(e.id); } }
  } else if (!n) pts.push({ x: tgt.x, y: tgt.y });
  else for (let leg = 0; leg <= n; leg++) {
    const dx = Math.cos(a), dy = Math.sin(a);
    const lx = dx > 1e-6 ? (W.width - x) / dx : dx < -1e-6 ? -x / dx : Infinity, ly = dy > 1e-6 ? (W.height - y) / dy : dy < -1e-6 ? -y / dy : Infinity;
    const len = Math.max(0, Math.min(lx, ly));
    if (leg > 0) {
      let hit: Enemy | undefined, near = Infinity;
      for (const e of w.enemies) {
        if (e.hp <= 0) continue;
        const along = (e.x - x) * dx + (e.y - y) * dy;
        if (along > 0 && along < Math.min(len, near) && Math.abs((e.x - x) * dy - (e.y - y) * dx) <= 14) { near = along; hit = e; }
      }
      if (hit) { hits.push([hit, st.factors[leg]]); targets.push(hit.id); }
    }
    x += dx * len; y += dy * len; pts.push({ x, y });
    if (leg === n) break;
    a = lx < ly ? Math.PI - a : -a;
    // lệch về con địch gần hướng tia nhất
    let off = 0, best = Math.PI / 12;
    for (const e of w.enemies) {
      if (e.hp <= 0) continue;
      let d = Math.atan2(e.y - y, e.x - x) - a;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      if (Math.abs(d) < best) { best = Math.abs(d); off = d; }
    }
    a += off;
  }
  w.events.push({ k: 'beam', tower: t.id, pts, targets });
  for (const [e, k] of hits) {
    hurtEnemy(w, ctx, e, dmg * k, st.group, true, false);
    if (st.burnDps && e.hp > 0) burn(w, e, st.burnDps, 3);
    if (st.execute && e.hp > 0 && !e.boss && e.hp <= e.maxHp * st.execute) hurtEnemy(w, ctx, e, 1e6, st.group, true, false);
  }
}

function updateProjectiles(w: World, ctx: Ctx, dt: number) {
  const keep: Projectile[] = [];
  for (const p of w.projectiles) {
    p.t += dt;
    if (p.kind === 'shard') {
      const e = w.enemies.find(x => x.id === p.target && x.hp > 0);
      if (e) { p.tx = e.x; p.ty = e.y; }
    }
    if (p.t < p.flight - 1e-9) { keep.push(p); continue; }
    if (p.kind === 'shell') {
      w.events.push({ k: 'explode', x: p.tx, y: p.ty, r: p.splash });
      for (const e of w.enemies) if (inRange(ctx, e, p.tx, p.ty, p.splash, true)) hurtEnemy(w, ctx, e, p.damage, p.group, true, true);
      if (p.fire) zone(w, { kind: 'fire', x: p.tx, y: p.ty, r: p.splash * 0.7, dps: p.fire, until: w.time + 3 });
      if (p.second) keep.push({ ...p, id: w.nextId++, tx: p.tx + 10, ty: p.ty - 6, sx: p.tx, sy: p.ty, t: 0, flight: 0.3, damage: p.damage * p.second, second: undefined, fire: undefined });
    } else {
      const e = w.enemies.find(x => x.id === p.target && x.hp > 0);
      if (e) {
        if (p.slowPct > 0) { chill(w, e, p.slowPct, p.slowSeconds); }
        hurtEnemy(w, ctx, e, p.damage, p.group, true, false);
      }
    }
  }
  w.projectiles = keep;
}

/** Công thức sát thương theo Phụ lục A. */
export function computeDamage(ctx: Ctx, armor: number, insulated: boolean, shield: number, amount: number, group: DamageGroup) {
  const D = ctx.rules.damage;
  let d = amount;
  if (group === 'physical') d *= 1 - armor;
  else if (group === 'electric') { d *= 1 - armor * D.electricArmorFactor; if (insulated) d *= D.insulatedElectricMult; }
  let shieldLeft = shield;
  if (shieldLeft > 0) {
    const f = D.shieldFactor[group];
    const s = d * f;
    if (s >= shieldLeft) { d = (s - shieldLeft) / f; shieldLeft = 0; }
    else { shieldLeft -= s; d = 0; }
  }
  return { hp: d, shield: shieldLeft };
}

function hurtEnemy(w: World, ctx: Ctx, e: Enemy, amount: number, group: DamageGroup, flash: boolean, explosive: boolean, pierce = 0) {
  if (e.hp <= 0) return;
  if (w.time < e.freezeUntil) amount *= 1 + e.brittle;
  let react = false;
  const rest = ctx.rules.reactions.cooldown - ctx.mods.reactionQuick;
  // Phản Ứng Vỡ Vụn: địch đang lạnh trúng đạn nổ.
  const R = ctx.rules.reactions;
  if (explosive && w.time < e.slowUntil && w.time - e.reactAt >= rest) {
    e.reactAt = w.time; react = true;
    const power = 1 + ctx.mods.reactionPower;
    amount *= 1 + R.shatter.bonus * power;
    w.stats.reactions++;
    w.events.push({ k: 'reaction', kind: 'shatter', x: e.x, y: e.y, r: R.shatter.shrapnelRadius });
    const shard = amount * R.shatter.shrapnelFraction * power;
    for (const o of w.enemies) {
      if (o === e || o.hp <= 0 || ctx.enemies[o.type].flying) continue;
      if (Math.hypot(o.x - e.x, o.y - e.y) <= R.shatter.shrapnelRadius) hurtEnemy(w, ctx, o, shard, 'physical', true, false);
    }
  }
  const def = ctx.enemies[e.type];
  // Nứt Giáp: địch đang lạnh trúng laser thì giáp còn một nửa 4 giây, nhưng tan băng.
  if (group === 'laser' && def.armor > 0 && ctx.level.reactions?.includes('crack') && w.time < e.slowUntil && w.time - e.reactAt >= rest) {
    react = true;
    e.reactAt = w.time; e.slowUntil = w.time;
    e.crackUntil = w.time + R.crack.seconds * (1 + ctx.mods.reactionPower);
    w.stats.reactions++;
    w.events.push({ k: 'reaction', kind: 'crack', x: e.x, y: e.y, r: 24 });
  }
  if (react) {
    if (ctx.mods.reactionHero) for (const h of w.heroes) h.ultAt -= ctx.mods.reactionHero;
    if (ctx.mods.reactionSpread) {
      let near: Enemy | undefined, nd = 70;
      for (const o of w.enemies) { const d = Math.hypot(o.x - e.x, o.y - e.y); if (o !== e && o.hp > 0 && d < nd) { nd = d; near = o; } }
      if (near) { if (explosive) chill(w, near, 0.35, 1.5); else near.crackUntil = Math.max(near.crackUntil, w.time + R.crack.seconds); }
    }
  }
  const armor = def.armor * (1 - pierce) * (w.time < e.crackUntil ? R.crack.armorMult : 1);
  const r = computeDamage(ctx, armor, !!def.insulated, e.shield, amount, group);
  e.shield = r.shield;
  e.hp -= r.hp;
  if (flash) e.flash = 0.08;
  if (e.hp <= 0) {
    e.hp = 0;
    const gold = def.gold + (react ? ctx.mods.reactionGold : 0);
    w.gold += gold;
    w.stats.kills++;
    w.events.push({ k: 'die', x: e.x, y: e.y, type: e.type, gold, id: e.id });
    releaseBlockedBy(w, e);
  }
}

function releaseBlockedBy(w: World, e: Enemy) {
  for (const h of w.heroes) if (h.target === e.id) h.target = 0;
  for (const t of w.towers) for (const s of t.soldiers) if (s.target === e.id) s.target = 0;
  for (const p of w.paras) if (p.target === e.id) p.target = 0;
}

/** Bỏ phần sự kiện tạm khi lưu. */
export function snapshot(w: World): string {
  return JSON.stringify({ ...w, events: [] });
}
