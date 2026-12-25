// Lõi mô phỏng: 30 nhịp/giây, cùng đầu vào thì ra cùng kết quả.
// Trạng thái World là JSON thuần để lưu/đọc lại giữa trận.

import { Ctx, DamageGroup, makeCtx, Mods, nearestOnPaths, NO_MODS } from './data';

export interface Enemy {
  id: number; type: string; hp: number; maxHp: number; shield: number;
  path: number; dist: number; lane: number; x: number; y: number; px: number; py: number;
  slowUntil: number; slowPct: number; stunUntil: number; blockedBy: number; atkTimer: number; flash: number; reactAt: number;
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
}
export interface Hero {
  id: number; type: string; hp: number; maxHp: number; x: number; y: number; px: number; py: number;
  ax: number; ay: number; moving: boolean; target: number; cooldown: number; respawnAt: number; lastHurt: number; facing: number;
}
export interface Projectile {
  id: number; kind: 'shell' | 'shard'; sx: number; sy: number; tx: number; ty: number;
  t: number; flight: number; target: number; damage: number; group: DamageGroup;
  splash: number; slowPct: number; slowSeconds: number;
}
export interface Spawn { at: number; type: string; path: number }

export type GameEvent =
  | { k: 'shot'; tower: number; x: number; y: number; tx: number; ty: number; target: number }
  | { k: 'heroShot'; hero: number; x: number; y: number; tx: number; ty: number; target: number }
  | { k: 'heroHit'; hero: number; target: number }
  | { k: 'explode'; x: number; y: number; r: number }
  | { k: 'reaction'; kind: 'shatter'; x: number; y: number; r: number }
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
  v: 3;
  levelId: string;
  mods: Mods;
  tick: number; time: number; rng: number; nextId: number;
  gold: number; lives: number;
  wave: { started: number; phase: 'idle' | 'running' | 'countdown' | 'finished'; countdown: number; spawns: Spawn[] };
  enemies: Enemy[]; towers: Tower[]; heroes: Hero[]; projectiles: Projectile[];
  paras: Para[]; drop: { readyAt: number }; barge: number;
  result: null | 'win' | 'lose';
  stats: { kills: number; leaked: number; built: number; earlyCalls: number; reactions: number; drops: number };
  events: GameEvent[];
}

export type Command =
  | { c: 'build'; slot: number; type: string }
  | { c: 'upgrade'; slot: number }
  | { c: 'sell'; slot: number }
  | { c: 'rally'; slot: number; x: number; y: number }
  | { c: 'moveHero'; hero: number; x: number; y: number }
  | { c: 'drop'; x: number; y: number }
  | { c: 'callWave' };

export type CmdResult = { ok: true } | { ok: false; reason: string };

// ---------- khởi tạo ----------

export function createWorld(ctx: Ctx, seed = 84): World {
  const w: World = {
    v: 3, levelId: ctx.level.id, mods: { ...ctx.mods }, tick: 0, time: 0, rng: seed >>> 0, nextId: 1,
    gold: ctx.level.gold, lives: ctx.level.lives,
    wave: { started: 0, phase: 'idle', countdown: 0, spawns: [] },
    enemies: [], towers: [], heroes: [], projectiles: [], paras: [], drop: { readyAt: 0 }, barge: 0, result: null,
    stats: { kills: 0, leaked: 0, built: 0, earlyCalls: 0, reactions: 0, drops: 0 }, events: [],
  };
  ctx.level.heroes.forEach((h, i) => {
    const def = ctx.heroes[h.id];
    const s = ctx.heroStarts[i];
    const hp = Math.round(def.hp * (1 + ctx.mods.heroHp));
    w.heroes.push({
      id: w.nextId++, type: h.id, hp, maxHp: hp, x: s.x, y: s.y, px: s.x, py: s.y,
      ax: s.x, ay: s.y, moving: false, target: 0, cooldown: 0, respawnAt: 0, lastHurt: -99, facing: 1,
    });
  });
  return w;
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
    w.v = 3;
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
export function sellValue(ctx: Ctx, t: Tower) { return Math.floor(t.spent * ctx.rules.sellRefund); }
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
/** Nhịp bắn của tháp ở một cấp: tháp nhiều drone thì chia đều nhịp cho các con. */
export function towerInterval(def: Ctx['towers'][string], level: number) { return def.interval! / (def.drones?.[level - 1] ?? 1); }
function dmgMult(ctx: Ctx, level: number) { return ctx.rules.levelDamageMult[level - 1] ?? 1; }
function soldierHp(ctx: Ctx, t: Tower) {
  return (ctx.towers[t.type].soldierHp ?? 0) * (ctx.rules.levelSoldierHpMult[t.level - 1] ?? 1);
}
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
      if (w.gold < def.cost) return { ok: false, reason: 'Không đủ vàng' };
      w.gold -= def.cost;
      const s = slotPos(w, ctx, cmd.slot);
      const t: Tower = {
        id: w.nextId++, slot: cmd.slot, type: cmd.type, level: 1, cooldown: 0, spent: def.cost,
        activeAt: w.time + ctx.rules.buildDropSeconds, rally: defaultRally(w, ctx, cmd.slot), soldiers: [], aim: 0,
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
      const cost = upgradeCost(ctx, t);
      if (w.gold < cost) return { ok: false, reason: 'Không đủ vàng' };
      w.gold -= cost; t.spent += cost; t.level++;
      const hp = soldierHp(ctx, t);
      for (const s of t.soldiers) { if (s.respawnAt === 0) { s.hp = Math.min(hp, s.hp + (hp - s.maxHp)); } s.maxHp = hp; }
      w.events.push({ k: 'upgrade', slot: cmd.slot });
      return { ok: true };
    }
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
      if (Math.hypot(cmd.x - s.x, cmd.y - s.y) > (ctx.towers[t.type].rallyRange ?? 0)) return { ok: false, reason: 'Ngoài tầm tập kết' };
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
      h.moving = true; h.target = 0;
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
          id: w.nextId++, hp: D.hp, maxHp: D.hp, x: p.x, y: p.y, px: p.x, py: p.y, target: 0, respawnAt: 0, slotIdx: i,
          hx: p.x, hy: p.y, activeAt: w.time + 0.6, expiresAt: w.time + 0.6 + D.seconds,
        });
      }
      w.drop.readyAt = w.time + D.cooldown;
      w.stats.drops++;
      w.events.push({ k: 'drop', x: cmd.x, y: cmd.y });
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
  updateEnemies(w, ctx, dt);
  updateTowers(w, ctx, dt);
  updateProjectiles(w, ctx, dt);

  w.enemies = w.enemies.filter(e => e.hp > 0 && e.dist < ctx.paths[e.path].length);

  if (w.lives <= 0) { w.lives = 0; w.result = 'lose'; w.events.push({ k: 'end', result: 'lose' }); }
  else if (w.wave.phase === 'finished' && w.enemies.length === 0) { w.result = 'win'; w.events.push({ k: 'end', result: 'win' }); }
}

function updateWaves(w: World, ctx: Ctx) {
  const wv = w.wave;
  while (wv.spawns.length && wv.spawns[0].at <= w.time + 1e-9) {
    const s = wv.spawns.shift()!;
    const def = ctx.enemies[s.type];
    const hp = def.hp * ctx.rules.difficultyHpMult;
    const lane = (rand(w) * 2 - 1) * ctx.rules.enemyLaneSpread;
    const path = Math.min(s.path ?? 0, ctx.paths.length - 1);
    const p = ctx.paths[path].at(0);
    w.enemies.push({
      id: w.nextId++, type: s.type, hp, maxHp: hp, shield: def.shield ?? 0, path, dist: 0, lane,
      x: p.x + p.nx * lane, y: p.y + p.ny * lane, px: p.x, py: p.y,
      slowUntil: 0, slowPct: 0, stunUntil: 0, blockedBy: 0, atkTimer: 0, flash: 0, reactAt: -99,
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
function findMeleeTarget(w: World, ctx: Ctx, cx: number, cy: number, radius: number, selfId: number): Enemy | undefined {
  let free: Enemy | undefined, freeD = Infinity, busy: Enemy | undefined, busyD = Infinity;
  for (const e of w.enemies) {
    if (e.hp <= 0 || ctx.enemies[e.type].flying) continue;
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
function meleeUnit(w: World, ctx: Ctx, s: Soldier, home: { x: number; y: number }, dps: number, group: DamageGroup, dt: number) {
  const m = ctx.rules.melee;
  let tgt = s.target ? w.enemies.find(e => e.id === s.target && e.hp > 0) : undefined;
  if (tgt && Math.hypot(tgt.x - home.x, tgt.y - home.y) > m.engageRadius * 1.6) { if (tgt.blockedBy === s.id) tgt.blockedBy = 0; tgt = undefined; }
  if (!tgt) {
    tgt = findMeleeTarget(w, ctx, home.x, home.y, m.engageRadius, s.id);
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
    const base = slotPos(w, ctx, t.slot);
    for (const s of t.soldiers) {
      if (s.respawnAt > 0) {
        if (w.time >= s.respawnAt) { s.respawnAt = 0; s.maxHp = soldierHp(ctx, t); s.hp = s.maxHp; s.x = base.x; s.y = base.y; s.target = 0; }
        else continue;
      }
      const home = formation(ctx, t.rally.x, t.rally.y, def.soldiers, s.slotIdx);
      meleeUnit(w, ctx, s, home, (def.soldierDps ?? 0) * dmgMult(ctx, t.level), def.group, dt);
    }
  }
}

function updateParas(w: World, ctx: Ctx, dt: number) {
  const D = ctx.rules.drop;
  for (const p of w.paras) {
    if (w.time < p.activeAt || p.hp <= 0) continue;
    meleeUnit(w, ctx, p, { x: p.hx, y: p.hy }, D.dps, 'control', dt);
  }
  const keep: Para[] = [];
  for (const p of w.paras) {
    if (p.hp > 0 && w.time < p.expiresAt) { keep.push(p); continue; }
    releaseBlocked(w, p.id);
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
      if (moveToward(h, h.ax, h.ay, def.speed * dt)) h.moving = false;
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
          if (Math.hypot(e.x - h.x, e.y - h.y) <= def.range && e.dist > best) { best = e.dist; shoot = e; }
        }
      }
      h.target = tgt ? tgt.id : 0;
      if (!tgt) moveToward(h, h.ax, h.ay, def.speed * dt);
      if (shoot && h.cooldown <= 0) {
        h.cooldown = def.interval;
        h.facing = shoot.x >= h.x ? 1 : -1;
        w.events.push({ k: 'heroShot', hero: h.id, x: h.x, y: h.y, tx: shoot.x, ty: shoot.y, target: shoot.id });
        hurtEnemy(w, ctx, shoot, def.damage, def.group, false, false);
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

function updateEnemies(w: World, ctx: Ctx, dt: number) {
  for (const e of w.enemies) {
    if (e.hp <= 0) continue;
    const def = ctx.enemies[e.type];
    const path = ctx.paths[e.path];
    if (e.blockedBy) {
      const b = findBlocker(w, e.blockedBy);
      if (!b) { e.blockedBy = 0; }
      else {
        // Đứng lại và đánh khi kẻ chặn đã tới sát.
        if (Math.hypot(b.obj.x - e.x, b.obj.y - e.y) <= ctx.rules.melee.reach + 6) {
          b.obj.hp -= def.dps * dt;
          if (b.kind === 'hero') (b.obj as Hero).lastHurt = w.time;
          if (b.obj.hp <= 0) {
            b.obj.hp = 0;
            if (b.kind === 'hero') {
              const h = b.obj as Hero;
              h.respawnAt = w.time + ctx.heroes[h.type].respawnSeconds;
              w.events.push({ k: 'heroDie', hero: h.id });
            } else if (b.kind === 'soldier') {
              const s = b.obj as Soldier;
              s.respawnAt = w.time + (ctx.towers[b.owner!.type].respawnSeconds ?? 10);
              w.events.push({ k: 'soldierDie', x: s.x, y: s.y });
            } else w.events.push({ k: 'soldierDie', x: b.obj.x, y: b.obj.y });
            releaseBlocked(w, b.obj.id);
          }
        }
        continue;
      }
    }
    if (w.time < e.stunUntil) continue;
    const slow = w.time < e.slowUntil ? 1 - e.slowPct : 1;
    e.dist += def.speed * slow * dt;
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

/** Quãng còn lại tới trạm, để tháp nhắm con gần trạm nhất kể cả khi hai đường dài khác nhau. */
function remaining(ctx: Ctx, e: Enemy) { return ctx.paths[e.path].length - e.dist; }

function updateTowers(w: World, ctx: Ctx, dt: number) {
  for (const t of w.towers) {
    const def = ctx.towers[t.type];
    if (!def.projectile || w.time < t.activeAt) continue;
    t.cooldown -= dt;
    if (t.cooldown > 0) continue;
    const s = slotPos(w, ctx, t.slot);
    const range = towerRange(ctx, t.type);
    let tgt: Enemy | undefined, best = Infinity;
    for (const e of w.enemies) if (inRange(ctx, e, s.x, s.y, range, !!def.air) && remaining(ctx, e) < best) { best = remaining(ctx, e); tgt = e; }
    if (!tgt) { t.cooldown = 0; continue; }
    t.cooldown += towerInterval(def, t.level);
    t.aim = Math.atan2(tgt.y - s.y, tgt.x - s.x);
    const dmg = def.damage! * (def.drones ? 1 : dmgMult(ctx, t.level));
    if (def.projectile === 'hitscan') {
      w.events.push({ k: 'shot', tower: t.id, x: s.x, y: s.y, tx: tgt.x, ty: tgt.y, target: tgt.id });
      hurtEnemy(w, ctx, tgt, dmg, def.group, false, false);
    } else {
      const flight = def.flightSeconds ?? 0.5;
      let tx = tgt.x, ty = tgt.y;
      if (def.projectile === 'shell' && !tgt.blockedBy && w.time >= tgt.stunUntil) {
        const ed = ctx.enemies[tgt.type];
        const slow = w.time < tgt.slowUntil ? 1 - tgt.slowPct : 1;
        const p = ctx.paths[tgt.path].at(tgt.dist + ed.speed * slow * flight);
        tx = p.x + p.nx * tgt.lane; ty = p.y + p.ny * tgt.lane;
      }
      w.projectiles.push({
        id: w.nextId++, kind: def.projectile, sx: s.x, sy: s.y - 10, tx, ty, t: 0, flight, target: tgt.id,
        damage: dmg, group: def.group, splash: def.splashRadius ?? 0, slowPct: def.slowPct ?? 0, slowSeconds: def.slowSeconds ?? 0,
      });
      w.events.push({ k: 'shot', tower: t.id, x: s.x, y: s.y, tx, ty, target: tgt.id });
    }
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
    } else {
      const e = w.enemies.find(x => x.id === p.target && x.hp > 0);
      if (e) {
        if (p.slowPct > 0) { e.slowPct = Math.max(w.time < e.slowUntil ? e.slowPct : 0, p.slowPct); e.slowUntil = w.time + p.slowSeconds; }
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

function hurtEnemy(w: World, ctx: Ctx, e: Enemy, amount: number, group: DamageGroup, flash: boolean, explosive: boolean) {
  if (e.hp <= 0) return;
  // Phản Ứng Vỡ Vụn: địch đang lạnh trúng đạn nổ.
  const R = ctx.rules.reactions;
  if (explosive && w.time < e.slowUntil && w.time - e.reactAt >= R.cooldown) {
    e.reactAt = w.time;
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
  const r = computeDamage(ctx, def.armor, !!def.insulated, e.shield, amount, group);
  e.shield = r.shield;
  e.hp -= r.hp;
  if (flash) e.flash = 0.08;
  if (e.hp <= 0) {
    e.hp = 0;
    w.gold += def.gold;
    w.stats.kills++;
    w.events.push({ k: 'die', x: e.x, y: e.y, type: e.type, gold: def.gold, id: e.id });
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
