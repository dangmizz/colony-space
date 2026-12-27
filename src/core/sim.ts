// Lõi mô phỏng: 30 nhịp/giây, cùng đầu vào thì ra cùng kết quả.
// Trạng thái World là JSON thuần để lưu/đọc lại giữa trận.

import { Ctx, DamageGroup, DATA, EnemyDef, diffOf, lateHp, groundDist, makeCtx, Mods, nearestOnPaths, NO_MODS } from './data';
import { Build, GROWTH, Perk } from './growth';
import { caMark, type Mode } from './modes';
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
  /** Địch nặng: tháp chưa choáng lại được tới lúc này. */ tough?: number;
  /** Giáp Thích Nghi: nấc đã qua, hệ đang kháng, sát thương từng hệ ở nấc này. */ step?: number; resist?: DamageGroup; took?: Partial<Record<DamageGroup, number>>;
  /** Được Xe Hộ Tống che tới lúc này. */ coverUntil?: number;
  /** Kẻ Tắt Tháp: lúc tắt và các ô bị nhắm. */ jamAt?: number; jamSlots?: number[];
  /** Boss: giờ gặt và phun muối kế tiếp; `reapAt` > 0 là lưỡi đang quay lấy đà, gặt lúc đó. */
  boss?: { nextReap: number; reapAt: number; nextSalt: number; jammedUntil: number; /** Cua Xác Tàu: đang chui ra khỏi vỏ tới lúc này. */ openUntil?: number; nextToss?: number; /** Tổng Quản: đang ở giai đoạn mấy (từ 0). */ phase?: number };
  /** Từ bản lưu v7. seen: còn lộ diện tới lúc này; mute: bị tắt kỹ năng; drag: chậm vì đất nứt; next: giờ nhảy hoặc cấp khiên kế tiếp. */
  seenUntil?: number; muteUntil?: number; dragUntil?: number; dragPct?: number; next?: number; maxShield?: number;
  /** Từ bản lưu v8. Bị Chập hack: đánh cho phe ta tới lúc này. */
  hackUntil?: number;
  /** Từ v11. Bị đánh dấu: chịu thêm sát thương tới lúc này. */
  markUntil?: number; markPct?: number;
}
export interface Soldier {
  id: number; hp: number; maxHp: number; x: number; y: number; px: number; py: number;
  target: number; respawnAt: number; slotIdx: number;
  /** Choáng vì Nấm Nổ hoặc boss nện đất. */
  dazeUntil?: number;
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
  /** Vừa đứng dậy: chưa ăn đòn tới giây này. Và chỗ người chơi dặn chạy tới khi đứng dậy. */
  safeUntil?: number; next?: { x: number; y: number };
  /** Giờ dùng lại tuyệt chiêu; và nhịp riêng của Bảo. */
  ultAt: number; stillAt: number; grenadeAt: number; burstAt: number;
  dazeUntil?: number;
  /** Chập: giờ hack kế tiếp. */
  hackAt?: number;
  /** Từ v11: đồng hồ của các hiệu ứng từ cấp và đồ, và khiên đang bật. */
  t?: Record<string, number>; guard?: number;
  /** Số lần đã tung tuyệt chiêu trong trận, để tính thành tựu. */
  casts?: number;
}
export interface Projectile {
  id: number; kind: 'shell' | 'shard'; sx: number; sy: number; tx: number; ty: number;
  t: number; flight: number; target: number; damage: number; group: DamageGroup;
  splash: number; slowPct: number; slowSeconds: number;
  fire?: number; second?: number; freeze?: number;
}
/** Thứ nằm trên đường một lúc: vách của An, lửa, mưa đạn của Bảo, tia vệ tinh của Vy (quét từ `a` tới `b` trên đường `path`). */
export interface Zone { id: number; kind: 'wall' | 'fire' | 'rain' | 'strike' | 'storm' | 'dog' | 'mini' | 'over'; x: number; y: number; r: number; dps: number; from: number; until: number; path: number; a: number; b: number; hit: number[] }
export interface Spawn { at: number; type: string; path: number }

/** Một tia Laser Gun: `reach` là chiều dài tia so với khoảng cách tới con bị nhắm; `through` là các con bị xuyên qua. */
export interface BeamRay { target: number; reach: number; x: number; y: number; through: number[] }

export type GameEvent =
  | { k: 'shot'; tower: number; x: number; y: number; tx: number; ty: number; target: number }
  | { k: 'bomb'; tower: number; drone: number; tx: number; ty: number; flight: number; last: boolean }
  | { k: 'dronesHome'; tower: number }
  | { k: 'heroShot'; hero: number; x: number; y: number; tx: number; ty: number; target: number }
  | { k: 'heroHit'; hero: number; target: number }
  | { k: 'explode'; x: number; y: number; r: number }
  | { k: 'beam'; tower: number; rays: BeamRay[] }
  | { k: 'turbine' }
  | { k: 'cone'; tower: number; tx: number; ty: number; target: number }
  | { k: 'aura'; tower: number }
  | { k: 'form'; slot: number; form: string }
  | { k: 'skill'; slot: number; i: number }
  | { k: 'ult'; hero: number; kind: 'wall' | 'strike' | 'rain' | 'zero' | 'storm' | 'pack' | 'line' | 'over'; x: number; y: number }
  | { k: 'grenade'; hero: number; x: number; y: number; r: number }
  | { k: 'stun'; x: number; y: number; r: number }
  | { k: 'item'; id: string; x: number; y: number }
  | { k: 'heroJoin'; hero: number }
  | { k: 'reapStart'; id: number; seconds: number }
  | { k: 'reap'; id: number; x: number; y: number; r: number }
  | { k: 'jam'; id: number; seconds: number }
  | { k: 'salt'; x: number; y: number; r: number; towers: number[] }
  | { k: 'reaction'; kind: ReactionKind; x: number; y: number; r: number; pts?: { x: number; y: number }[] }
  | { k: 'ray'; tower: number; target: number; heat: number }
  | { k: 'wave'; tower: number; r: number; again: boolean }
  | { k: 'chain'; tower: number; pts: { x: number; y: number }[] }
  | { k: 'bolt'; x: number; y: number; r: number }
  | { k: 'snow'; hero: number; x: number; y: number; r: number }
  | { k: 'mend'; x: number; y: number; r: number }
  | { k: 'pounce'; hero: number; x: number; y: number }
  | { k: 'bark'; x: number; y: number; r: number }
  | { k: 'burst'; x: number; y: number; r: number }
  | { k: 'leap'; id: number }
  | { k: 'ward'; x: number; y: number; r: number }
  | { k: 'spore'; slot: number }
  | { k: 'clean'; slot: number }
  | { k: 'unlock'; slot: number }
  | { k: 'husk'; id: number; open: boolean }
  | { k: 'slam'; x: number; y: number; r: number }
  | { k: 'route'; route: number; by: 'sand' | 'crane' | 'boss' }
  | { k: 'routeWarn'; route: number }
  | { k: 'gate'; path: number }
  | { k: 'lamp'; i: number }
  | { k: 'wind'; dir: number }
  | { k: 'whirl'; hero: number; x: number; y: number; r: number }
  | { k: 'slash'; hero: number; x: number; y: number; tx: number; ty: number; big: boolean }
  | { k: 'mini'; x: number; y: number }
  | { k: 'miniShot'; x: number; y: number; tx: number; ty: number }
  | { k: 'fix'; slot: number }
  | { k: 'hack'; id: number; x: number; y: number; seconds: number }
  | { k: 'blackout'; id: number; slot: number; seconds: number }
  | { k: 'jamWarn'; id: number; slots: number[]; seconds: number }
  | { k: 'jamFail'; id: number }
  | { k: 'adapt'; id: number; group: DamageGroup }
  | { k: 'gun'; id: number; x: number; y: number; tx: number; ty: number; r: number }
  | { k: 'morph'; id: number }
  | { k: 'phase'; id: number; phase: number }
  | { k: 'aid'; chapter: number; x: number; y: number }
  | { k: 'stage'; i: number }
  | { k: 'stageWarn'; i: number }
  | { k: 'railWarn'; seconds: number }
  | { k: 'rail' }
  | { k: 'rain'; on: boolean }
  | { k: 'rainWarn'; on: boolean }
  | { k: 'sneak'; id: number }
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

export type ReactionKind = 'shatter' | 'crack' | 'conduct' | 'overload';
/** Trạng thái cơ chế riêng của từng bản đồ (màn 5 trở đi). */
export interface MapState { unlocked: number[]; spores: { slot: number; until: number }[]; closed: number; gateFrom: number; route: number; lamps: number[]; wind: number; craneAt: number;
  /** Từ v8: số mặt trận đã mở thêm, giờ tàu chạy qua kế tiếp, đang mưa axit, viện binh sắp tới. */
  stage: number; railAt: number; rain: boolean; aid: { at: number; chapter: number }[] }
const newMap = (): MapState => ({ unlocked: [], spores: [], closed: -1, gateFrom: 0, route: 0, lamps: [], wind: 1, craneAt: 0, stage: 0, railAt: 0, rain: false, aid: [] });

export interface World {
  v: 11;
  levelId: string;
  /** Thử thách hoặc Vô Tận; không có là màn thường. */
  mode?: Mode;
  /** Dấu nhận đề của ca trực. */
  ca?: string;
  mods: Mods;
  /** Cấp, nhánh và đồ của hero lúc vào trận. */
  builds: Record<string, Build>;
  /** Hai hero người chơi chọn; null = đội có sẵn của màn, kể cả người tới giữa trận. */
  team: string[] | null;
  /** Năm tháp mang vào trận; null = mọi tháp màn cho phép. Độ khó 0–3. */
  kit: string[] | null; diff: number;
  map: MapState;
  /** Các vùng đủ 9 sao, gửi viện binh trong trận cuối. */
  aid: number[];
  tick: number; time: number; rng: number; nextId: number;
  gold: number; lives: number;
  wave: { started: number; phase: 'idle' | 'running' | 'countdown' | 'finished'; countdown: number; spawns: Spawn[] };
  enemies: Enemy[]; towers: Tower[]; heroes: Hero[]; projectiles: Projectile[];
  zones: Zone[]; items: string[]; hpMult: number;
  paras: Para[]; drop: { readyAt: number }; barge: number; /** Lúc xà lan rời bến lần gần nhất. */ bargeAt?: number; turbine: { readyAt: number; sweepAt: number };
  result: null | 'win' | 'lose';
  stats: { kills: number; leaked: number; built: number; earlyCalls: number; /** Tổng số giây gọi đợt sớm, để tính điểm ca trực. */ early?: number; reactions: number; drops: number; /** Từ v9, để tính thành tựu. */ ults: number; sold: number; bosses: number; heroDeaths: number; jams: number; trains: number; most: number; forms: string[] };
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
  | { c: 'unlock'; slot: number }
  | { c: 'clean'; slot: number }
  | { c: 'gate'; path: number }
  | { c: 'lamp'; i: number }
  | { c: 'crane' }
  | { c: 'callWave' };

export type CmdResult = { ok: true } | { ok: false; reason: string };

// ---------- khởi tạo ----------

const MORE_STATS = { ults: 0, sold: 0, bosses: 0, heroDeaths: 0, jams: 0, trains: 0, most: 0 };

export function createWorld(ctx: Ctx, seed = 84, o: { items?: string[]; hpMult?: number; team?: string[] | null; kit?: string[] | null; diff?: number; aid?: number[] } = {}): World {
  const diff = o.diff ?? 1, D = diffOf(ctx.level, diff);
  const w: World = {
    v: 11, levelId: ctx.level.id, ...(ctx.level.mode ? { mode: ctx.level.mode } : {}), ...(ctx.level.ca ? { ca: caMark(ctx.level.ca) } : {}), mods: { ...ctx.mods }, builds: ctx.builds, team: o.team?.length ? [...o.team] : null, kit: o.kit?.length ? [...o.kit] : null, diff, map: newMap(), aid: [...(o.aid ?? [])], tick: 0, time: 0, rng: seed >>> 0, nextId: 1,
    gold: Math.round(ctx.level.gold * D.gold) + ctx.mods.startGold, lives: ctx.level.lives,
    wave: { started: 0, phase: 'idle', countdown: 0, spawns: [] },
    enemies: [], towers: [], heroes: [], projectiles: [], zones: [], items: [...(o.items ?? [])], hpMult: (o.hpMult ?? D.hp) * (ctx.level.hpMult ?? 1) * (ctx.level.pace ? 1 : ctx.rules.pace.hp), paras: [], drop: { readyAt: 0 }, barge: 0, turbine: { readyAt: 0, sweepAt: 0 }, result: null,
    stats: { kills: 0, leaked: 0, built: 0, earlyCalls: 0, reactions: 0, drops: 0, ...MORE_STATS, forms: [] }, events: [],
  };
  // thử thách: mặt trận nào tính mở từ đợt 1 thì xây được ngay từ đầu
  if (ctx.level.mode) w.map.stage = ctx.level.stages?.filter(s => s.wave <= 1).length ?? 0;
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
    (w as any).v = 6; w.team = null;
    const off = makeCtx(w.levelId, w.mods).level.paths.map(({ points: [a, b] }) => Math.hypot(b[0] - a[0], b[1] - a[1]) * 90 / (b[0] - a[0]));
    for (const e of w.enemies) e.dist += off[e.path];
    for (const z of w.zones) if (z.path >= 0) { z.a += off[z.path]; z.b += off[z.path]; }
    for (const t of w.towers) t.run = null;
  }
  // v6: cơ chế bản đồ, chọn năm tháp, độ khó đổi thành phần địch.
  if ((w as any).v === 6) {
    (w as any).v = 7; w.kit = null; w.map = newMap(); w.mods = { ...NO_MODS, ...w.mods };
    w.diff = DATA.rules.difficulty.reduce((b, d, i) => Math.abs(d.hp - w.hpMult) < Math.abs(DATA.rules.difficulty[b].hp - w.hpMult) ? i : b, 1);
  }
  // v7: bản đồ mở thêm mặt trận, tàu chạy qua, mưa axit, viện binh.
  if ((w as any).v === 7) { (w as any).v = 8; w.map = { ...newMap(), ...w.map }; w.aid = []; }
  // v8: thử thách, Vô Tận và bộ đếm cho thành tựu.
  if ((w as any).v === 8) { (w as any).v = 9; w.stats = { ...MORE_STATS, ...w.stats, most: w.towers.length, forms: w.towers.filter(t => t.form).map(t => `${t.type}.${t.form}`) }; }
  // v9: màn 5–20 đổi sang đường cong, ô tháp dời theo. Ai đang đứng trên đường cũ thì về đường mới.
  if ((w as any).v === 9) {
    (w as any).v = 10;
    const ctx = makeCtx(w.levelId, w.mods, w.mode);
    if ((ctx.level.chapter ?? 1) > 1) {
      w.projectiles = []; w.paras = []; w.zones = [];
      for (const e of w.enemies) {
        e.blockedBy = 0; e.dist = Math.min(e.dist, ctx.paths[e.path].length - 80);
        const p = ctx.paths[e.path].at(e.dist);
        e.x = e.px = p.x + p.nx * e.lane; e.y = e.py = p.y + p.ny * e.lane;
      }
      for (const t of w.towers) {
        t.run = null; t.rally = defaultRally(w, ctx, t.slot);
        for (const s of t.soldiers) { s.target = 0; s.x = s.px = t.rally.x; s.y = s.py = t.rally.y; }
      }
      w.heroes.forEach((h, i) => { const s = ctx.heroStarts[i] ?? ctx.heroStarts[0]; h.x = h.px = h.ax = s.x; h.y = h.py = h.ay = s.y; h.moving = false; h.target = 0; });
    }
  }
  // v10: cấp hero và trang bị. Trận đang dở đánh nốt với hero như lúc vào.
  if ((w as any).v === 10) { w.v = 11; w.builds = {}; }
  // Màn được thêm đợt: trận lưu lúc boss đã ra sân ở đợt chót cũ thì coi như đợt chót mới, để boss không ra lần hai.
  if (!w.mode && !w.result && w.enemies.some(e => e.hp > 0 && DATA.enemies[e.type]?.boss)) {
    const L = DATA.levels[w.levelId], n = L?.waves.length ?? 0;
    if (L?.boss && w.wave.started < n) { w.wave.started = n; if (w.wave.phase === 'countdown') w.wave.phase = 'finished'; }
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
export function upgradeCost(ctx: Ctx, t: Tower) { return Math.round(ctx.towers[t.type].cost * ctx.rules.upgradeCostMult[t.level - 1] * (1 - ctx.mods.upgradeDiscount)); }
export function sellValue(ctx: Ctx, t: Tower) { return Math.floor(t.spent * (ctx.rules.sellRefund + ctx.mods.sellRefund) + 1e-6); }
export function buildCost(ctx: Ctx, type: string) { return Math.round(ctx.towers[type].cost * (1 - ctx.mods.buildDiscount)); }
/** Giá bậc kế của một kỹ năng cấp 4; hết bậc thì trả về 0. */
export function skillCost(ctx: Ctx, t: Tower, i: number) { const m = ctx.rules.skillCostMult[t.skills[i]]; return m ? Math.round(ctx.towers[t.type].cost * m * (1 - ctx.mods.skillDiscount)) : 0; }
export function dropCooldown(ctx: Ctx) { return ctx.rules.drop.cooldown - ctx.mods.dropCooldown; }
export function ultCooldown(ctx: Ctx, type: string) { return (ctx.heroes[type].ult?.cooldown ?? 0) * (1 - Math.min(GROWTH.cap.ultHaste, ctx.mods.ultHaste + (ctx.heroes[type].perk?.ultHaste ?? 0))); }
export function canCallWave(w: World) { return !w.result && (w.wave.phase === 'idle' || w.wave.phase === 'countdown'); }
export function earlyBonus(ctx: Ctx, w: World) {
  return w.wave.phase === 'countdown' ? Math.floor(w.wave.countdown * ctx.rules.earlyCallGoldPerSecond) : 0;
}
export function towerRange(ctx: Ctx, type: string) { return (ctx.towers[type].range ?? 0) * (1 + ctx.mods.towerRange); }
/** Màn đêm: ô ngoài vùng đèn thì tầm ngắn lại. */
export function nightMult(w: World, ctx: Ctx, slot: number) {
  const N = ctx.level.night;
  if (!N) return 1;
  const s = slotPos(w, ctx, slot);
  return w.map.lamps.some(i => { const l = ctx.level.lamps![i]; return groundDist(ctx, s.x - l.x, s.y - l.y) <= l.r; }) ? 1 : N.mult;
}
/** Hệ số tầm bắn của một ô: đêm, và mưa axit làm laser ngắn tầm. */
export function rangeMult(w: World, ctx: Ctx, slot: number, type: string) { return nightMult(w, ctx, slot) * (w.map.rain && ctx.towers[type].group === 'laser' ? ctx.level.rain!.laser : 1); }
export const slotLock = (w: World, ctx: Ctx, slot: number) => (w.map.unlocked.includes(slot) ? 0 : ctx.level.slots[slot]?.lock ?? 0);
/** Ô thuộc mặt trận chưa mở: trả về số thứ tự mặt trận (từ 1), 0 là dùng được. */
export const slotStage = (w: World, ctx: Ctx, slot: number) => { const n = ctx.level.slots[slot]?.stage ?? 0; return n > w.map.stage ? n : 0; };
/** Lối này đã mở chưa (màn mở thêm mặt trận giữa trận). */
export const pathOpen = (w: World, ctx: Ctx, path: number) => !ctx.level.stages?.some((s, i) => i >= w.map.stage && s.path === path);
export const spored = (w: World, slot: number) => w.map.spores.some(s => s.slot === slot);
export const towerKit = (w: World, ctx: Ctx) => w.kit ?? ctx.level.towers;
/** Đợt kế (đếm từ 0) còn đổi cổng được không. */
export const gateReady = (w: World) => w.wave.started >= w.map.gateFrom;
/** Các điểm lưới laser giăng ngang đường, gần tháp nhất trước. */
export function netPoints(w: World, ctx: Ctx, slot: number, n: number) {
  const s = slotPos(w, ctx, slot), q = nearestOnPaths(ctx, s.x, s.y), p = ctx.paths[q.path];
  return [0, 46, -46, 92].slice(0, n).map(d => p.at(q.along + d));
}
/** Điện nạp từ Cột Thu Lôi và Lôi đứng gần. */
export function chargeOf(w: World, ctx: Ctx, t: Tower) {
  let haste = 0, dmg = 0;
  const s = slotPos(w, ctx, t.slot);
  for (const o of w.towers) {
    if (o === t || o.type !== 'tesla' || o.form !== 'b' || w.time < o.blindUntil) continue;
    const st = towerStats(ctx, o), p = slotPos(w, ctx, o.slot);
    if (groundDist(ctx, p.x - s.x, p.y - s.y) <= st.range * nightMult(w, ctx, o.slot)) { haste = Math.max(haste, st.charge); dmg = Math.max(dmg, st.chargeDmg); }
  }
  for (const h of w.heroes) { const c = ctx.heroes[h.type].kit?.charge; if (c && h.respawnAt === 0 && groundDist(ctx, h.x - s.x, h.y - s.y) <= c.radius) haste += c.haste; }
  let lead = 0; for (const h of w.heroes) { const a = ctx.heroes[h.type].perk?.aura; if (a && h.respawnAt === 0 && groundDist(ctx, h.x - s.x, h.y - s.y) <= a.radius) lead = Math.max(lead, a.haste); }
  haste += lead;
  for (const z of w.zones) if (z.kind === 'over') haste += z.dps;
  return { haste, dmg };
}
export const hacked = (w: World, e: Enemy) => w.time < (e.hackUntil ?? 0);
/** Kẻ Lai còn nửa máu thì lộ lõi máy; Tổng Quản mỗi giai đoạn một kiểu phòng thủ. */
export function defenceOf(ctx: Ctx, e: Enemy) {
  const def = ctx.enemies[e.type], P = def.phases?.[e.boss?.phase ?? 0], M = def.morph && e.hp < e.maxHp * def.morph.below ? def.morph : undefined;
  return { armor: P?.armor ?? M?.armor ?? def.armor, insulated: P ? !!P.insulated : M ? !!M.insulated : !!def.insulated, regen: P?.regen ?? def.regen ?? 0, shieldRegen: P?.shieldRegen ?? def.shieldRegen ?? 0 };
}
/** Địch đang khuất (chui cát, trong sương): tháp và súng không nhắm được, đòn vùng vẫn trúng. */
export function hidden(w: World, ctx: Ctx, e: Enemy) {
  if (hacked(w, e)) return true;
  if (w.time < (e.seenUntil ?? 0) || e.blockedBy) return false;
  if (ctx.enemies[e.type].burrow && w.time >= (e.muteUntil ?? 0)) return true;
  return !!ctx.level.fog?.clouds.some(c => groundDist(ctx, e.x - c.x, e.y - c.y) <= c.r);
}
export function slotPos(w: World, ctx: Ctx, slot: number) {
  return ctx.slotAlt[slot] ? bargePose(w, ctx) : ctx.slots[slot];
}
/** Xà lan trôi từ bến này sang bến kia trong chừng này giây. */
export const BARGE_SECONDS = 6;
/** Xà lan đang ở đâu trên kênh. dir: hướng dòng kênh tại đó (radian, tính theo chiều bến đầu sang bến cuối); go: 1 hoặc -1 khi đang trôi, 0 khi đậu. */
export function bargePose(w: World, ctx: Ctx): { x: number; y: number; dir: number; go: number } {
  const u = w.bargeAt === undefined ? 1 : Math.max(0, Math.min(1, (w.time - w.bargeAt) / BARGE_SECONDS)), e = u * u * (3 - 2 * u), W = ctx.bargeWay;
  const len = W.slice(1).map((p, i) => Math.hypot(p.x - W[i].x, p.y - W[i].y)), all = len.reduce((a, b) => a + b, 0);
  const at = (d: number) => { let i = 0; while (i < len.length - 1 && d > len[i]) d -= len[i++]; const k = Math.max(0, Math.min(1, d / len[i])); return { x: W[i].x + (W[i + 1].x - W[i].x) * k, y: W[i].y + (W[i + 1].y - W[i].y) * k }; };
  const d = (w.barge ? e : 1 - e) * all, p = at(d), a = at(Math.max(0, d - 30)), b = at(Math.min(all, d + 30));
  return { ...p, dir: Math.atan2(b.y - a.y, b.x - a.x), go: u < 1 ? (w.barge ? 1 : -1) : 0 };
}
export function dropUnlocked(w: World, ctx: Ctx) { return w.wave.started >= ctx.level.dropFromWave - 1; }
export function dropReady(w: World, ctx: Ctx) { return dropUnlocked(w, ctx) && w.time >= w.drop.readyAt && !w.result; }
export function dropSoldierCount(ctx: Ctx) { return ctx.rules.drop.soldiers + ctx.mods.dropSoldiers; }
function formation(ctx: Ctx, cx: number, cy: number, n: number, i: number) {
  const a = (i / n) * Math.PI * 2 - Math.PI / 2;
  const r = ctx.rules.melee.formationRadius;
  return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r };
}
function defaultRally(w: World, ctx: Ctx, slot: number, s = slotPos(w, ctx, slot)) {
  const n = nearestOnPaths(ctx, s.x, s.y, ctx.level.stages ? i => pathOpen(w, ctx, i) : undefined);
  return { x: n.x, y: n.y };
}

// ---------- lệnh của người chơi ----------

export function applyCommand(w: World, ctx: Ctx, cmd: Command): CmdResult {
  if (w.result) return { ok: false, reason: 'Trận đã kết thúc' };
  switch (cmd.c) {
    case 'build': {
      const def = ctx.towers[cmd.type];
      if (!def || !towerKit(w, ctx).includes(cmd.type)) return { ok: false, reason: 'Tháp chưa mở' };
      if (cmd.slot < 0 || cmd.slot >= ctx.slots.length) return { ok: false, reason: 'Ô không hợp lệ' };
      if (towerAt(w, cmd.slot)) return { ok: false, reason: 'Ô đã có tháp' };
      if (slotStage(w, ctx, cmd.slot)) return { ok: false, reason: 'Khu này chưa mở' };
      if (slotLock(w, ctx, cmd.slot)) return { ok: false, reason: 'Ô đang khoá' };
      if (spored(w, cmd.slot)) return { ok: false, reason: 'Bào tử phủ ô này, chạm để dọn' };
      if (ctx.level.maxTowers && w.towers.length >= ctx.level.maxTowers) return { ok: false, reason: `Chỉ được ${ctx.level.maxTowers} tháp` };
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
      w.stats.built++; w.stats.most = Math.max(w.stats.most, w.towers.length);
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
      if (t.level === 4) { t.form = cmd.form!; w.stats.forms.push(`${t.type}.${t.form}`); w.events.push({ k: 'form', slot: cmd.slot, form: t.form }); }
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
    case 'ult': { tally.on = true; const r = castUlt(w, ctx, cmd.hero, cmd.x, cmd.y); tally.on = false; const h = r.ok && w.heroes.find(q => q.id === cmd.hero); if (h) h.casts = (h.casts ?? 0) + 1; return r; }
    case 'item': return useItem(w, ctx, cmd.id, cmd.x ?? 0, cmd.y ?? 0);
    case 'sell': {
      const t = towerAt(w, cmd.slot);
      if (!t) return { ok: false, reason: 'Không có tháp' };
      const refund = sellValue(ctx, t);
      w.gold += refund;
      for (const s of t.soldiers) releaseBlocked(w, s.id);
      w.towers = w.towers.filter(x => x !== t);
      w.stats.sold++; w.events.push({ k: 'sell', slot: cmd.slot, refund });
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
      const W = ctx.level.world;
      if (h.respawnAt > 0) { h.next = { x: clamp(cmd.x, 10, W.width - 10), y: clamp(cmd.y, 10, W.height - 10) }; return { ok: true }; }
      h.ax = clamp(cmd.x, 10, W.width - 10); h.ay = clamp(cmd.y, 10, W.height - 10);
      h.moving = true; h.target = 0; h.stillAt = Infinity;
      const surge = ctx.heroes[h.type].perk?.surge; if (surge && Math.hypot(h.ax - h.x, h.ay - h.y) > 150 && due(w, h, 'surge', surge.every)) h.t!.dash = w.time + 0.45;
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
      w.stats.jams++; w.events.push({ k: 'jam', id: e.id, seconds: R.jam });
      return { ok: true };
    }
    case 'unlock': {
      const cost = slotLock(w, ctx, cmd.slot);
      if (!cost) return { ok: false, reason: 'Ô này không khoá' };
      if (slotStage(w, ctx, cmd.slot)) return { ok: false, reason: 'Khu này chưa mở' };
      if (w.gold < cost) return { ok: false, reason: 'Không đủ vàng' };
      w.gold -= cost; w.map.unlocked.push(cmd.slot);
      w.events.push({ k: 'unlock', slot: cmd.slot });
      return { ok: true };
    }
    case 'clean': {
      if (!spored(w, cmd.slot)) return { ok: false, reason: 'Ô này sạch' };
      w.map.spores = w.map.spores.filter(s => s.slot !== cmd.slot);
      w.events.push({ k: 'clean', slot: cmd.slot });
      return { ok: true };
    }
    case 'gate': {
      const G = ctx.level.gates;
      if (!G || !ctx.paths[cmd.path]) return { ok: false, reason: 'Màn này không có cổng' };
      if (!gateReady(w)) return { ok: false, reason: `Cổng kẹt tới đợt ${w.map.gateFrom + 1}` };
      if (w.map.closed === cmd.path) return { ok: false, reason: 'Cổng này đang đóng' };
      w.map.closed = cmd.path; w.map.gateFrom = w.wave.started + G.every;
      w.events.push({ k: 'gate', path: cmd.path });
      return { ok: true };
    }
    case 'lamp': {
      const L = ctx.level.lamps?.[cmd.i];
      if (!L || w.map.lamps.includes(cmd.i)) return { ok: false, reason: 'Đèn này đã sáng' };
      if (w.gold < L.cost) return { ok: false, reason: 'Không đủ vàng' };
      w.gold -= L.cost; w.map.lamps.push(cmd.i);
      w.events.push({ k: 'lamp', i: cmd.i });
      return { ok: true };
    }
    case 'crane': {
      const K = ctx.level.crane;
      if (!K) return { ok: false, reason: 'Màn này không có cẩu' };
      if (w.time < w.map.craneAt) return { ok: false, reason: `Cẩu còn ${Math.ceil(w.map.craneAt - w.time)} giây` };
      w.map.craneAt = w.time + K.cooldown;
      setRoute(w, ctx, w.map.route ? 0 : 1, 'crane');
      return { ok: true };
    }
    case 'callWave': {
      if (!canCallWave(w)) return { ok: false, reason: 'Chưa gọi được' };
      const bonus = earlyBonus(ctx, w);
      if (bonus > 0) { w.stats.earlyCalls++; w.stats.early = (w.stats.early ?? 0) + Math.floor(w.wave.countdown); }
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

/** Đổi lối đang mở. Con nào chưa tới ngã rẽ thì đi theo lối mới. */
function setRoute(w: World, ctx: Ctx, route: number, by: 'sand' | 'crane' | 'boss') {
  if (w.map.route === route) return;
  w.map.route = route;
  const fork = ctx.level.crane?.fork ?? 0;
  if (fork) for (const e of w.enemies) if (e.path < 2 && e.dist < fork) e.path = route;
  w.events.push({ k: 'route', route, by });
}

function startWave(w: World, ctx: Ctx, bonus: number) {
  const idx = w.wave.started;
  const S = ctx.level.shift, G = ctx.level.wind, D = diffOf(ctx.level, w.diff), up = (ctx.rules.elite as Record<string, Record<string, string>>)[ctx.level.chapter ?? 1] ?? {};
  if (S) {
    const n = ctx.paths.length, r = Math.floor(idx / S.every) % n;
    if (idx > 0) setRoute(w, ctx, r, 'sand');
    const nx = Math.floor((idx + 1) / S.every) % n;
    if (nx !== r && idx + 1 < ctx.level.waves.length) w.events.push({ k: 'routeWarn', route: nx });
  }
  if (G && !ctx.level.mode && idx + 1 < (G.from ?? 1)) w.map.wind = 0;
  else if (G) { const d = Math.floor(idx / G.every) % 2 ? -1 : 1; if (d !== w.map.wind || idx === 0) { w.map.wind = d; w.events.push({ k: 'wind', dir: d }); } }
  const T = ctx.level.stages, RN = ctx.level.rain, RL = ctx.level.rail;
  if (T) {
    while (T[w.map.stage] && idx + 1 >= T[w.map.stage].wave) { w.map.stage++; w.events.push({ k: 'stage', i: w.map.stage - 1 }); }
    if (T[w.map.stage] && idx + 2 >= T[w.map.stage].wave) w.events.push({ k: 'stageWarn', i: w.map.stage });
  }
  if (RN) {
    const on = Math.floor(idx / RN.every) % 2 === 1, next = Math.floor((idx + 1) / RN.every) % 2 === 1;
    if (on !== w.map.rain) { w.map.rain = on; w.events.push({ k: 'rain', on }); }
    if (next !== on && idx + 1 < ctx.level.waves.length) w.events.push({ k: 'rainWarn', on: next });
  }
  if (RL && idx === 0) w.map.railAt = w.time + RL.first;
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
    for (let i = 0; i < g.count; i++) {
      // độ khó cao: cứ vài con lại có một con được thay bằng loại khó hơn
      const type = D.elite && i % D.elite === D.elite - 1 && up[g.enemy] ? up[g.enemy] : g.enemy;
      w.wave.spawns.push({ at: w.time + (g.delay ?? 0) + i * gap, type, path: g.path ?? (S || ctx.level.crane ? -1 : 0) });
    }
  }
  w.wave.spawns.sort((a, b) => a.at - b.at);
  w.wave.started++;
  w.wave.phase = 'running';
  if (!w.team) ctx.level.heroes.forEach((h, i) => { if (h.joinWave === w.wave.started) w.events.push({ k: 'heroJoin', hero: addHero(w, ctx, i).id }); });
  w.events.push({ k: 'waveStart', wave: w.wave.started, bonus });
}

/** Xà lan đổi chỗ: tháp trên xà lan vừa trôi vừa bắn, lính Barrack tập kết lại ở đoạn đường gần bến tới. */
function moveBarge(w: World, ctx: Ctx, slot: number) {
  w.barge = w.barge ? 0 : 1; w.bargeAt = w.time;
  const t = towerAt(w, slot);
  if (t) {
    t.rally = defaultRally(w, ctx, slot, w.barge ? ctx.slotAlt[slot]! : ctx.slots[slot]);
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
  tally.on = true; updateHeroes(w, ctx, dt); tally.on = false;
  updateSoldiers(w, ctx, dt);
  updateParas(w, ctx, dt);
  updateTurbine(w, ctx);
  updateRail(w, ctx);
  updateAid(w, ctx);
  if (w.map.spores.length) w.map.spores = w.map.spores.filter(s => s.until > w.time);
  updateSight(w, ctx);
  updateEnemies(w, ctx, dt);
  updateTowers(w, ctx, dt);
  updateProjectiles(w, ctx, dt);
  tally.on = true; updateZones(w, ctx, dt); tally.on = false; // vùng nào gây đau trực tiếp cũng là của hero

  w.enemies = w.enemies.filter(e => e.hp > 0 && e.dist < ctx.paths[e.path].length);

  if (w.lives <= 0) { w.lives = 0; w.result = 'lose'; w.events.push({ k: 'end', result: 'lose' }); }
  else if (w.wave.phase === 'finished' && w.enemies.length === 0) { w.result = 'win'; w.events.push({ k: 'end', result: 'win' }); }
}

function updateWaves(w: World, ctx: Ctx) {
  const wv = w.wave;
  while (wv.spawns.length && wv.spawns[0].at <= w.time + 1e-9) {
    const s = wv.spawns.shift()!;
    const def = ctx.enemies[s.type];
    const G = ctx.level.hpGrowth, hp = def.hp * w.hpMult * (G && !(G.max && def.boss) ? Math.min(G.max ?? Infinity, Math.pow(1 + G.rate, Math.max(0, wv.started - G.from))) * lateHp(ctx.level, w.diff, wv.started) : 1);
    const lane = (rand(w) * 2 - 1) * ctx.rules.enemyLaneSpread;
    let path = Math.min(s.path < 0 ? w.map.route : s.path ?? 0, ctx.paths.length - 1);
    if (path === w.map.closed) path = (path + 1 + (w.nextId % (ctx.paths.length - 1))) % ctx.paths.length;
    spawn(w, ctx, s.type, path, 0, lane, hp);
  }
  if (wv.phase === 'running' && wv.spawns.length === 0) {
    w.gold += Math.round(ctx.level.waveBonus * diffOf(ctx.level, w.diff).gold);
    if (wv.started >= ctx.level.waves.length) wv.phase = 'finished';
    else { wv.phase = 'countdown'; wv.countdown = ctx.rules.nextWaveDelay; }
  } else if (wv.phase === 'countdown') {
    wv.countdown -= ctx.dt;
    if (wv.countdown <= 0) { wv.countdown = 0; startWave(w, ctx, 0); }
  }
}

/** Hệ sát thương người chơi dồn vàng nhiều nhất (giá tháp nhân cấp, bỏ qua tháp khống chế). Phải hơn nửa mới coi là dồn một hệ. */
function mainGroup(w: World, ctx: Ctx): DamageGroup | undefined {
  const sum: Partial<Record<DamageGroup, number>> = {}; let all = 0;
  for (const t of w.towers) { const d = ctx.towers[t.type], v = d.cost * t.level; if (d.group === 'control' || d.group === 'cold') continue; sum[d.group] = (sum[d.group] ?? 0) + v; all += v; }
  const top = (Object.entries(sum) as [DamageGroup, number][]).sort((a, b) => b[1] - a[1])[0];
  return top && top[1] > all / 2 ? top[0] : undefined;
}

function spawn(w: World, ctx: Ctx, type: string, path: number, dist: number, lane: number, hp: number) {
  // Đoàn tàu: đầu tàu kéo theo các toa, mỗi toa là một con riêng
  if (ctx.enemies[type].tail) { lane = 0; ctx.enemies[type].tail!.forEach((c, i) => spawn(w, ctx, c, path, dist - (i + 1) * ctx.enemies[type].gap!, 0, ctx.enemies[c].hp * hp / ctx.enemies[type].hp)); }
  const def = ctx.enemies[type], p = ctx.paths[path].at(dist), resist = def.adapt && mainGroup(w, ctx);
  w.enemies.push({
    ...(resist ? { resist } : {}),
    id: w.nextId++, type, hp, maxHp: hp, shield: def.shield ?? 0, maxShield: def.shield ?? 0, path, dist, lane,
    x: p.x + p.nx * lane, y: p.y + p.ny * lane, px: p.x, py: p.y,
    slowUntil: 0, slowPct: 0, stunUntil: 0, blockedBy: 0, atkTimer: 0, flash: 0, reactAt: -99, crackUntil: 0, burnUntil: 0, burnDps: 0, freezeUntil: 0, freezeAt: -99, brittle: 0, next: w.time + 2,
    ...(def.boss ? { boss: { nextReap: w.time + 8, reapAt: 0, nextSalt: w.time + 12, jammedUntil: 0, openUntil: 0, nextToss: w.time + 16, phase: 0 } } : {}),
  });
}

/** Ai soi ra được địch đang khuất: hero, lính đứng gần, và mũi của Vện. */
function updateSight(w: World, ctx: Ctx) {
  const fog = ctx.level.fog;
  if (!fog && !w.enemies.some(e => ctx.enemies[e.type].burrow)) return;
  const eyes: { x: number; y: number; r: number }[] = [];
  for (const h of w.heroes) if (h.respawnAt === 0) eyes.push({ x: h.x, y: h.y, r: Math.max(fog?.light ?? 72, ctx.heroes[h.type].kit?.sniff ?? 0) });
  for (const t of w.towers) for (const s of t.soldiers) if (s.respawnAt === 0) eyes.push({ x: s.x, y: s.y, r: 58 });
  for (const p of w.paras) if (p.hp > 0 && w.time >= p.activeAt) eyes.push({ x: p.x, y: p.y, r: 58 });
  for (const e of w.enemies) if (e.hp > 0 && eyes.some(o => groundDist(ctx, e.x - o.x, e.y - o.y) <= o.r)) e.seenUntil = w.time + 0.8;
}

/** Tìm địch bộ để chặn quanh điểm (cx, cy). Ưu tiên địch chưa bị ai chặn. */
function findMeleeTarget(w: World, ctx: Ctx, cx: number, cy: number, radius: number, selfId: number, air = false): Enemy | undefined {
  let free: Enemy | undefined, freeD = Infinity, busy: Enemy | undefined, busyD = Infinity;
  for (const e of w.enemies) {
    if (e.hp <= 0 || hacked(w, e) || (ctx.enemies[e.type].flying && !air)) continue;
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
  if (w.time < (s.dazeUntil ?? 0)) return;
  const m = ctx.rules.melee, engage = m.engageRadius * reachK;
  let tgt = s.target ? w.enemies.find(e => e.id === s.target && e.hp > 0) : undefined;
  if (tgt && Math.hypot(tgt.x - home.x, tgt.y - home.y) > engage * 1.6) { if (tgt.blockedBy === s.id) tgt.blockedBy = 0; tgt = undefined; }
  if (!tgt) {
    tgt = findMeleeTarget(w, ctx, home.x, home.y, engage, s.id, air);
    if (tgt && tgt.blockedBy === 0 && !ctx.enemies[tgt.type].plough) tgt.blockedBy = s.id;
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
        for (const o of w.enemies) if (o.hp > 0 && !o.boss && Math.hypot(o.x - e.x, o.y - e.y) <= 48) towerStun(w, ctx, o, st.stun);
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
    meleeUnit(w, ctx, p, { x: p.hx, y: p.hy }, D.dps * (1 + (ctx.mods.dropDps ?? 0)), 'control', dt);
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

/** Hero đứng dậy ngay chỗ gục, đầy máu, 2 giây đầu không ăn đòn; có chỗ dặn sẵn thì chạy tới đó. */
function revive(w: World, ctx: Ctx, h: Hero) {
  h.respawnAt = 0; h.hp = h.maxHp; h.px = h.x; h.py = h.y; h.target = 0; h.safeUntil = w.time + ctx.rules.heroSafeSeconds;
  h.ax = h.next?.x ?? h.x; h.ay = h.next?.y ?? h.y; h.moving = !!h.next; h.stillAt = h.next ? Infinity : w.time; delete h.next;
}

/** Đồng hồ riêng của một hiệu ứng: tới giờ thì hẹn lần sau và trả về true. */
function due(w: World, h: Hero, k: string, every: number) { const t = (h.t ??= {}); if (w.time < (t[k] ?? 0)) return false; t[k] = w.time + every; return true; }
/** Choáng từ nhánh kỹ năng: boss miễn, và địch vừa hết choáng thì được yên một lúc. */
function perkStun(w: World, e: Enemy, seconds: number) { if (!e.boss && (!e.stunUntil || w.time >= e.stunUntil + GROWTH.cap.stunRest)) e.stunUntil = w.time + seconds; }
/** Hiệu ứng nổ ra cùng một đòn đánh trúng. */
function perkHit(w: World, ctx: Ctx, h: Hero, e: Enemy, P: Perk) {
  const foes = (x: number, y: number, r: number, air: boolean) => w.enemies.filter(o => o.hp > 0 && !hidden(w, ctx, o) && inRange(ctx, o, x, y, r, air));
  if (P.cold) chill(w, ctx, e, e.boss ? P.cold.pct / 2 : P.cold.pct, P.cold.seconds);
  if (P.bash && due(w, h, 'bash', P.bash.every)) { perkStun(w, e, P.bash.stun); w.events.push({ k: 'pounce', hero: h.id, x: e.x, y: e.y }); hurtEnemy(w, ctx, e, P.bash.damage, 'physical', true, false); }
  if (P.spin && due(w, h, 'gear', P.spin.every)) { w.events.push({ k: 'whirl', hero: h.id, x: h.x, y: h.y, r: P.spin.radius }); for (const o of foes(h.x, h.y, P.spin.radius, false)) hurtEnemy(w, ctx, o, P.spin.damage, 'physical', true, false); }
  if (P.cleave && due(w, h, 'gear', P.cleave.every)) { const tx = h.x + P.cleave.dist * h.facing; w.events.push({ k: 'slash', hero: h.id, x: h.x, y: h.y, tx, ty: h.y, big: false }); slashLine(w, ctx, h.x, h.y, tx, h.y, 20, P.cleave.damage); }
  if (P.spore && due(w, h, 'gear', P.spore.every)) { w.events.push({ k: 'explode', x: e.x, y: e.y, r: P.spore.radius }); for (const o of foes(e.x, e.y, P.spore.radius, true)) burn(w, o, P.spore.dps, P.spore.seconds); }
  if (P.bore && due(w, h, 'gear', P.bore.every)) { w.events.push({ k: 'stun', x: e.x, y: e.y, r: 12 }); hurtEnemy(w, ctx, e, P.bore.damage, 'physical', true, false, 1); }
  if (P.arc && due(w, h, 'gear', P.arc.every)) {
    const near = foes(e.x, e.y, 95, true).filter(o => o !== e).sort((a, b) => Math.hypot(a.x - e.x, a.y - e.y) - Math.hypot(b.x - e.x, b.y - e.y) || a.id - b.id).slice(0, P.arc.targets), { x, y } = e;
    for (const o of near) { w.events.push({ k: 'miniShot', x, y, tx: o.x, ty: o.y }); hurtEnemy(w, ctx, o, P.arc.damage, 'electric', true, false); }
  }
}

function updateHeroes(w: World, ctx: Ctx, dt: number) {
  const m = ctx.rules.melee;
  w.heroes.forEach(h => {
    const def = ctx.heroes[h.type];
    if (h.respawnAt > 0) {
      if (w.time >= h.respawnAt) {
        revive(w, ctx, h);
      }
      return;
    }
    h.cooldown -= dt;
    if (w.time < (h.dazeUntil ?? 0)) return;
    if (def.kit) heroKit(w, ctx, h);
    const P = def.perk, slipping = w.time < (h.t?.slipping ?? 0);
    if (h.moving) {
      const dx = h.ax - h.x; if (Math.abs(dx) > 1) h.facing = dx > 0 ? 1 : -1;
      if (moveToward(h, h.ax, h.ay, def.speed * (1 + ctx.mods.heroSpeed) * (w.time < (h.t?.dash ?? 0) ? 3 : 1) * dt)) { h.moving = false; h.stillAt = w.time; }
      return;
    }
    let tgt = h.target ? w.enemies.find(e => e.id === h.target && e.hp > 0) : undefined;
    if (tgt && Math.hypot(tgt.x - h.ax, tgt.y - h.ay) > m.engageRadius * 1.6 && def.attack === 'melee') { if (tgt.blockedBy === h.id) tgt.blockedBy = 0; tgt = undefined; }
    if (P?.hold && def.attack === 'melee') {
      let n = w.enemies.filter(e => e.blockedBy === h.id && e.id !== h.target).length;
      for (const e of w.enemies) if (n < P.hold && e.id !== h.target && e.hp > 0 && !e.blockedBy && !hacked(w, e) && !ctx.enemies[e.type].flying && !ctx.enemies[e.type].plough && Math.hypot(e.x - h.ax, e.y - h.ay) <= m.engageRadius) { e.blockedBy = h.id; n++; }
    }
    if (!tgt && !def.flies && !slipping) {
      tgt = findMeleeTarget(w, ctx, h.ax, h.ay, m.engageRadius + 4, h.id);
      if (tgt && tgt.blockedBy === 0 && !ctx.enemies[tgt.type].plough) tgt.blockedBy = h.id;
    }
    if (def.attack === 'ranged') {
      // Ưu tiên địch đang đánh mình, nếu không thì địch đi xa nhất trong tầm.
      let shoot = tgt;
      if (!shoot) {
        let best = -1;
        for (const e of w.enemies) {
          if (e.hp <= 0 || hidden(w, ctx, e)) continue;
          if (groundDist(ctx, e.x - h.x, e.y - h.y) <= def.range && e.dist > best) { best = e.dist; shoot = e; }
        }
      }
      h.target = tgt ? tgt.id : 0;
      if (!tgt && !slipping) moveToward(h, h.ax, h.ay, def.speed * dt);
      if (shoot && h.cooldown <= 0) {
        const K = def.skills;
        // Cắm Chốt và Xả Đạn cộng nhịp
        const burst = K && w.time >= h.burstAt; if (K && w.time >= h.burstAt + K.burst.seconds) h.burstAt = w.time + K.burst.every;
        h.cooldown = def.interval / (1 + (K && w.time - h.stillAt >= K.steady.after ? K.steady.haste : 0) + (burst ? K!.burst.haste : 0));
        h.facing = shoot.x >= h.x ? 1 : -1;
        w.events.push({ k: 'heroShot', hero: h.id, x: h.x, y: h.y, tx: shoot.x, ty: shoot.y, target: shoot.id });
        if (def.chill) chill(w, ctx, shoot, def.chill.pct, def.chill.seconds);
        let dmg = def.damage;
        if (P?.crit && w.time - h.stillAt >= P.crit.after) { const t = (h.t ??= {}); t.shot = (t.shot ?? 0) + 1; if (t.shot % P.crit.nth === 0) { dmg *= P.crit.mult; w.events.push({ k: 'stun', x: shoot.x, y: shoot.y, r: 12 }); } }
        if (P?.pierce) {
          const L = Math.hypot(shoot.x - h.x, shoot.y - h.y) || 1, dx = (shoot.x - h.x) / L, dy = (shoot.y - h.y) / L;
          for (const e of [...w.enemies]) { const u = (e.x - h.x) * dx + (e.y - h.y) * dy; if (e !== shoot && e.hp > 0 && u > 0 && !hidden(w, ctx, e) && groundDist(ctx, e.x - h.x, e.y - h.y) <= def.range * 1.1 && Math.abs((e.x - h.x) * dy - (e.y - h.y) * dx) <= 13) hurtEnemy(w, ctx, e, dmg * P.pierce, def.group, true, false, 0, true); }
        }
        if (P?.mark && w.time >= (h.t?.mark ?? 0)) {
          let big: Enemy | undefined; for (const e of w.enemies) if (e.hp > (big?.hp ?? 0) && !hidden(w, ctx, e) && groundDist(ctx, e.x - h.x, e.y - h.y) <= def.range) big = e;
          if (big) { due(w, h, 'mark', P.mark.every); big.markUntil = w.time + P.mark.seconds; big.markPct = P.mark.bonus; }
        }
        hurtEnemy(w, ctx, shoot, dmg, def.group, false, false);
        if (P) perkHit(w, ctx, h, shoot, P);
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
          if (P) perkHit(w, ctx, h, tgt, P);
          if (def.kit?.sear) burn(w, tgt, def.kit.sear.dps * (1 + ctx.mods.heroSkill), def.kit.sear.seconds);
        }
      } else moveToward(h, h.ax, h.ay, def.speed * dt);
    }
    const fighting = w.enemies.some(e => e.blockedBy === h.id);
    if (!fighting && w.time - h.lastHurt > ctx.rules.heroIdleRegenDelay - (P?.restSooner ?? 0)) h.hp = Math.min(h.maxHp, h.hp + def.regenPerSecond * (1 + ctx.mods.heroRegen) * dt);
  });
}

/** Kỹ năng tự chạy của Hàn, Lôi, Vện. Dùng chung hai đồng hồ với Bảo: grenadeAt là đòn chính, burstAt là đòn phụ. */
function heroKit(w: World, ctx: Ctx, h: Hero) {
  const def = ctx.heroes[h.type], K = def.kit!, k = 1 + ctx.mods.heroSkill;
  const near = (r: number, pick: (e: Enemy) => number) => {
    let hit: Enemy | undefined, best = -Infinity;
    for (const e of w.enemies) if (e.hp > 0 && !hidden(w, ctx, e) && groundDist(ctx, e.x - h.x, e.y - h.y) <= r && pick(e) > best) { best = pick(e); hit = e; }
    return hit;
  };
  if (K.frostSkin) for (const e of w.enemies) if (e.blockedBy === h.id) chill(w, ctx, e, K.frostSkin, 0.5);
  if (K.snow && w.time >= h.grenadeAt) {
    const t = near(def.range + 20, e => w.enemies.reduce((n, o) => n + (Math.hypot(o.x - e.x, o.y - e.y) <= K.snow!.radius ? 1 : 0), 0));
    if (t) {
      const { x, y } = t; h.grenadeAt = w.time + K.snow.every;
      w.events.push({ k: 'snow', hero: h.id, x, y, r: K.snow.radius });
      for (const e of [...w.enemies]) if (inRange(ctx, e, x, y, K.snow.radius, true)) { chill(w, ctx, e, 0.45, K.snow.seconds); hurtEnemy(w, ctx, e, K.snow.damage * k, 'cold', true, false); }
    }
  }
  if (K.mend && w.time >= h.burstAt) {
    const hurt = [...w.heroes.filter(o => o.respawnAt === 0), ...w.towers.flatMap(t => t.soldiers.filter(s => s.respawnAt === 0)), ...w.paras].filter(o => o.hp > 0 && o.hp < o.maxHp && groundDist(ctx, o.x - h.x, o.y - h.y) <= K.mend!.radius);
    if (hurt.length) { h.burstAt = w.time + K.mend.every; for (const o of hurt) o.hp = Math.min(o.maxHp, o.hp + K.mend.heal * k); w.events.push({ k: 'mend', x: h.x, y: h.y, r: K.mend.radius }); }
  }
  if (K.smite && w.time >= h.grenadeAt) {
    const t = near(def.range + 30, e => e.shield * 2 + e.hp);
    if (t) {
      const { x, y } = t; h.grenadeAt = w.time + K.smite.every;
      w.events.push({ k: 'bolt', x, y, r: K.smite.radius });
      for (const e of [...w.enemies]) if (inRange(ctx, e, x, y, K.smite.radius, true)) { if (!e.boss) e.stunUntil = Math.max(e.stunUntil, w.time + K.smite.stun); hurtEnemy(w, ctx, e, K.smite.damage * k, 'electric', true, false); }
    }
  }
  if (K.pounce && !h.moving && w.time >= h.grenadeAt) {
    const t = near(95, e => (ctx.enemies[e.type].flying ? -1e6 : 0) + e.hp);
    if (t && !ctx.enemies[t.type].flying) {
      h.grenadeAt = w.time + K.pounce.every;
      h.x = t.x - 10 * h.facing; h.y = t.y;
      w.events.push({ k: 'pounce', hero: h.id, x: t.x, y: t.y });
      if (!t.boss) t.stunUntil = Math.max(t.stunUntil, w.time + K.pounce.stun);
      hurtEnemy(w, ctx, t, K.pounce.damage * k, 'physical', true, false);
    }
  }
  if (K.bark && w.time >= h.burstAt) {
    const list = w.enemies.filter(e => e.hp > 0 && !e.boss && groundDist(ctx, e.x - h.x, e.y - h.y) <= K.bark!.radius);
    if (list.length > 1) { h.burstAt = w.time + K.bark.every; for (const e of list) e.stunUntil = Math.max(e.stunUntil, w.time + K.bark.stun); w.events.push({ k: 'bark', x: h.x, y: h.y, r: K.bark.radius }); }
  }
  // Quang: Chém Vòng, Lướt Chém
  if (K.whirl && w.time >= h.grenadeAt) {
    const list = w.enemies.filter(e => e.hp > 0 && !ctx.enemies[e.type].flying && !hacked(w, e) && Math.hypot(e.x - h.x, e.y - h.y) <= K.whirl!.radius);
    if (list.length > 1 || list.some(e => e.boss)) { h.grenadeAt = w.time + K.whirl.every; w.events.push({ k: 'whirl', hero: h.id, x: h.x, y: h.y, r: K.whirl.radius }); for (const e of list) hurtEnemy(w, ctx, e, K.whirl.damage * k, def.group, true, false); }
  }
  if (K.dash && !h.moving && w.time >= h.burstAt) {
    const t = near(K.dash.dist, e => (ctx.enemies[e.type].flying ? -1e6 : 0) + Math.hypot(e.x - h.x, e.y - h.y));
    if (t && !ctx.enemies[t.type].flying) {
      h.burstAt = w.time + K.dash.every;
      const { x, y } = h, tx = t.x, ty = t.y; h.facing = tx >= x ? 1 : -1;
      w.events.push({ k: 'slash', hero: h.id, x, y, tx, ty, big: false });
      slashLine(w, ctx, x, y, tx, ty, 20, K.dash.damage * k);
      h.x = tx - 10 * h.facing; h.y = ty;
    }
  }
  // Chập: Trụ Mini, Sửa Nóng, Hack, Nam Châm
  if (K.turret && w.time >= h.grenadeAt && w.enemies.some(e => e.hp > 0 && !hacked(w, e) && groundDist(ctx, e.x - h.x, e.y - h.y) <= K.turret!.range + 30)) {
    h.grenadeAt = w.time + K.turret.every; const x = h.x + 24 * h.facing, y = h.y + 6;
    zone(w, { kind: 'mini', x, y, r: K.turret.range, dps: K.turret.damage * k, until: w.time + K.turret.seconds, a: w.time + 0.4 });
    w.events.push({ k: 'mini', x, y });
  }
  if (K.fix && w.time >= h.burstAt) {
    const t = w.towers.find(t => (w.time < t.blindUntil || spored(w, t.slot)) && groundDist(ctx, slotPos(w, ctx, t.slot).x - h.x, slotPos(w, ctx, t.slot).y - h.y) <= K.fix!.radius);
    if (t) { h.burstAt = w.time + K.fix.every; t.blindUntil = 0; w.map.spores = w.map.spores.filter(s => s.slot !== t.slot); w.events.push({ k: 'fix', slot: t.slot }); }
  }
  if (K.hack && w.time >= (h.hackAt ?? 0)) {
    const t = near(K.hack.radius, e => (e.boss || ctx.enemies[e.type].bio || ctx.enemies[e.type].flying ? -1e6 : 0) + e.hp);
    if (t && !t.boss && !ctx.enemies[t.type].bio && !ctx.enemies[t.type].flying) {
      h.hackAt = w.time + K.hack.every; t.hackUntil = w.time + K.hack.seconds;
      releaseBlockedBy(w, t); t.blockedBy = 0;
      w.events.push({ k: 'hack', id: t.id, x: t.x, y: t.y, seconds: K.hack.seconds });
    }
  }
  if (K.magnet) for (const e of w.enemies) if (e.hp > 0 && !e.boss && !ctx.enemies[e.type].bio && groundDist(ctx, e.x - h.x, e.y - h.y) <= K.magnet.radius) { e.dragPct = w.time < (e.dragUntil ?? 0) ? Math.max(e.dragPct ?? 0, K.magnet.slow) : K.magnet.slow; e.dragUntil = Math.max(e.dragUntil ?? 0, w.time + 0.2); }
}
/** Một nhát chém thẳng: đau mọi địch bộ và địch bay nằm sát đoạn thẳng. */
function slashLine(w: World, ctx: Ctx, x: number, y: number, tx: number, ty: number, half: number, dmg: number) {
  const L = Math.hypot(tx - x, ty - y) || 1, dx = (tx - x) / L, dy = (ty - y) / L;
  for (const e of [...w.enemies]) {
    if (e.hp <= 0 || hacked(w, e)) continue;
    const u = (e.x - x) * dx + (e.y - y) * dy;
    if (u > -half && u < L + half && Math.abs((e.x - x) * dy - (e.y - y) * dx) <= half) hurtEnemy(w, ctx, e, dmg, 'laser', true, false);
  }
}

/** Choáng và đau mọi người phe ta quanh một điểm. */
function dazeAllies(w: World, ctx: Ctx, x: number, y: number, r: number, damage: number, daze: number, src?: Enemy) {
  const until = w.time + daze;
  const near = (o: { x: number; y: number }) => groundDist(ctx, o.x - x, o.y - y) <= r;
  for (const t of w.towers) for (const s of t.soldiers) if (s.respawnAt === 0 && near(s)) { s.dazeUntil = until; releaseBlocked(w, s.id); s.target = 0; hurtAlly(w, ctx, { obj: s, kind: 'soldier', owner: t }, damage); }
  for (const p of w.paras) if (p.hp > 0 && near(p)) { p.dazeUntil = until; releaseBlocked(w, p.id); p.target = 0; hurtAlly(w, ctx, { obj: p, kind: 'para' }, damage); }
  for (const h of w.heroes) if (h.respawnAt === 0 && !ctx.heroes[h.type].flies && near(h)) { h.dazeUntil = w.time + daze * (1 - (ctx.heroes[h.type].perk?.dazeCut ?? 0)); releaseBlocked(w, h.id); h.target = 0; hurtAlly(w, ctx, { obj: h, kind: 'hero' }, damage, src); }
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

/** Tàu không người lái chạy ngang đường: ai đứng trên ray đều dính, ta lẫn địch. */
function updateRail(w: World, ctx: Ctx) {
  const R = ctx.level.rail, at = w.map.railAt;
  if (!R || !at) return;
  const now = (t: number) => w.time >= t - ctx.dt / 2 && w.time < t + ctx.dt / 2; // nửa nhịp hai bên: sai số cộng dồn không làm báo hai lần
  if (now(at - R.warn)) w.events.push({ k: 'railWarn', seconds: R.warn });
  if (now(at)) { w.stats.trains++; w.events.push({ k: 'rail' }); }
  if (w.time < at + 0.4) return;
  w.map.railAt = at + R.every;
  const [x, y] = R.from, [tx, ty] = R.to, L = Math.hypot(tx - x, ty - y), dx = (tx - x) / L, dy = (ty - y) / L;
  const on = (o: { x: number; y: number }) => Math.abs((o.x - x) * dy - (o.y - y) * dx) <= R.half;
  for (const e of [...w.enemies]) if (e.hp > 0 && !ctx.enemies[e.type].flying && on(e)) hurtEnemy(w, ctx, e, R.damage, 'physical', true, false);
  for (const t of w.towers) for (const s of t.soldiers) if (s.respawnAt === 0 && on(s)) hurtAlly(w, ctx, { obj: s, kind: 'soldier', owner: t }, 9999);
  for (const p of w.paras) if (p.hp > 0 && w.time >= p.activeAt && on(p)) hurtAlly(w, ctx, { obj: p, kind: 'para' }, 9999);
  for (const h of w.heroes) if (h.respawnAt === 0 && !ctx.heroes[h.type].flies && on(h)) hurtAlly(w, ctx, { obj: h, kind: 'hero' }, R.heroDamage);
}

/** Viện binh của các vùng đã giữ được, tới lần lượt khi Tổng Quản vào giai đoạn cuối. */
function updateAid(w: World, ctx: Ctx) {
  while (w.map.aid.length && w.time >= w.map.aid[0].at) {
    const { chapter } = w.map.aid.shift()!, A = ctx.rules.aid, b = w.enemies.find(e => e.boss && e.hp > 0);
    const x = b?.x ?? ctx.level.world.width / 2, y = b?.y ?? ctx.level.world.height / 2;
    w.events.push({ k: 'aid', chapter, x, y });
    if (chapter === 1 && b) for (let i = 0; i < A.soldiers; i++) {
      const p = ctx.paths[b.path].at(b.dist + 46 + Math.floor(i / 2) * 26), side = i % 2 ? 9 : -9, hx = p.x + p.nx * side, hy = p.y + p.ny * side;
      w.paras.push({ id: w.nextId++, hp: A.soldierHp, maxHp: A.soldierHp, x: hx, y: hy, px: hx, py: hy, target: 0, respawnAt: 0, slotIdx: i, hx, hy, activeAt: w.time + 0.6, expiresAt: w.time + A.soldierSeconds });
    } else if (chapter === 2) {
      w.heroes.forEach(h => { if (h.respawnAt > 0) revive(w, ctx, h); h.hp = h.maxHp; h.ultAt = Math.min(h.ultAt, w.time); });
      for (const t of w.towers) for (const s of t.soldiers) if (s.respawnAt === 0) s.hp = s.maxHp;
    } else if (chapter === 3) blast(w, ctx, x, y, A.shellRadius, A.shellDamage);
    else if (chapter === 4) for (const e of w.enemies) { if (e.boss) chill(w, ctx, e, 0.5, A.freeze + 1); else freeze(w, ctx, e, A.freeze, 0); }
  }
}

/** Tổng Quản: tụt mốc máu thì đổi giai đoạn, mỗi giai đoạn gọi một kiểu quân. */
function updatePhases(w: World, ctx: Ctx, e: Enemy) {
  const P = ctx.enemies[e.type].phases!, b = e.boss!, cur = b.phase ?? 0, nx = P[cur + 1];
  if (nx && e.hp <= e.maxHp * nx.at) {
    b.phase = cur + 1; b.nextToss = w.time + 3; e.stunUntil = Math.max(e.stunUntil, w.time + 2.5);
    e.shield = e.maxShield = nx.shield ?? 0;
    w.events.push({ k: 'phase', id: e.id, phase: b.phase });
    if (!P[cur + 2]) w.map.aid = [...w.aid].sort((a, b) => a - b).map((chapter, i) => ({ at: w.time + 3 + i * ctx.rules.aid.gap, chapter }));
    return;
  }
  const C = P[cur].call;
  if (C && w.time >= (b.nextToss ?? 0)) {
    b.nextToss = w.time + C.every;
    for (const g of C.groups) for (let i = 0; i < g.count; i++) w.wave.spawns.push({ at: w.time + i * (g.interval ?? ctx.enemies[g.enemy].spacing), type: g.enemy, path: g.path });
    w.wave.spawns.sort((a, b) => a.at - b.at);
  }
}

/** Máy Gặt Muối: lấy đà rồi gặt sạch lính quanh mình (chạm kịp thì kẹt lưỡi), thỉnh thoảng phun muối che mắt tháp. */
function updateBoss(w: World, ctx: Ctx, e: Enemy) {
  const def = ctx.enemies[e.type], b = e.boss!;
  if (def.phases) updatePhases(w, ctx, e);
  if (def.reap) return updateReaper(w, ctx, e);
  if (def.spore && w.time >= b.nextSalt) {
    // Mẹ Nấm: càng yếu càng phủ nhiều ô
    b.nextSalt = w.time + def.spore.every;
    const f = e.hp / e.maxHp, n = def.spore.count[f > 0.66 ? 0 : f > 0.33 ? 1 : 2];
    for (let i = 0; i < n; i++) {
      const free = ctx.slots.map((_, s) => s).filter(s => !spored(w, s) && !slotLock(w, ctx, s)), busy = free.filter(s => towerAt(w, s)), from = busy.length ? busy : free;
      if (!from.length) break;
      const slot = from[Math.floor(rand(w) * from.length)];
      w.map.spores.push({ slot, until: w.time + def.spore.seconds });
      w.events.push({ k: 'spore', slot });
    }
  }
  if (def.brood && w.time >= (b.nextToss ?? 0)) {
    b.nextToss = w.time + def.brood.every;
    for (let i = 0; i < def.brood.count; i++) spawn(w, ctx, def.brood.enemy, e.path, Math.max(0, e.dist + 26 - i * 9), (rand(w) * 2 - 1) * ctx.rules.enemyLaneSpread, ctx.enemies[def.brood.enemy].hp * w.hpMult);
  }
  if (def.husk) {
    if (b.reapAt && w.time >= b.reapAt) { b.reapAt = 0; b.nextReap = w.time + def.husk.every - def.husk.open; w.events.push({ k: 'husk', id: e.id, open: false }); }
    else if (!b.reapAt && w.time >= b.nextReap) { b.reapAt = b.openUntil = w.time + def.husk.open; w.events.push({ k: 'husk', id: e.id, open: true }); }
  }
  if (def.toss && ctx.level.crane && w.time >= (b.nextToss ?? 0)) {
    b.nextToss = w.time + def.toss.every;
    setRoute(w, ctx, w.map.route ? 0 : 1, 'boss');
  }
  if (def.slam && !b.reapAt && w.time >= b.nextSalt) {
    b.nextSalt = w.time + def.slam.every;
    w.events.push({ k: 'slam', x: e.x, y: e.y, r: def.slam.radius });
    dazeAllies(w, ctx, e.x, e.y, def.slam.radius, def.slam.damage, def.slam.daze, e);
  }
}
function updateReaper(w: World, ctx: Ctx, e: Enemy) {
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
function hurtAlly(w: World, ctx: Ctx, b: BlockerRef, amount: number, src?: Enemy) {
  if (b.kind === 'hero' && w.time < ((b.obj as Hero).safeUntil ?? 0)) return;
  if (b.kind === 'soldier') amount *= 1 - towerStats(ctx, b.owner!).soldierArmor;
  else if (b.kind === 'para') amount *= 1 - ctx.mods.dropArmor;
  if (b.kind === 'soldier') { let cut = 0; for (const h of w.heroes) { const T = ctx.heroes[h.type].perk?.tough; if (T && h.respawnAt === 0 && groundDist(ctx, h.x - b.obj.x, h.y - b.obj.y) <= T.radius) cut = Math.max(cut, T.cut); } amount *= 1 - cut; }
  const P = b.kind === 'hero' ? ctx.heroes[(b.obj as Hero).type].perk : undefined;
  if (P) {
    const h = b.obj as Hero;
    if (P.bioCut && src && ctx.enemies[src.type].bio) amount *= 1 - P.bioCut;
    if (P.stillCut && w.time - h.stillAt >= 1) amount *= 1 - P.stillCut;
    if (h.guard) { const a = Math.min(h.guard, amount); h.guard -= a; amount -= a; }
  }
  b.obj.hp -= amount;
  if (b.kind === 'hero') (b.obj as Hero).lastHurt = w.time;
  if (P && b.obj.hp > 0) {
    const h = b.obj as Hero, low = h.hp / h.maxHp;
    if (P.guard && low < P.guard.below && due(w, h, 'guard', P.guard.every)) { h.guard = P.guard.shield * h.maxHp; w.events.push({ k: 'ward', x: h.x, y: h.y, r: 24 }); }
    if (P.rally && low < P.rally.below && due(w, h, 'rally', P.rally.every)) { h.hp = Math.min(h.maxHp, h.hp + P.rally.heal * h.maxHp); w.events.push({ k: 'mend', x: h.x, y: h.y, r: 20 }); }
    if (P.slip && src && !src.boss && due(w, h, 'slip', P.slip.every)) {
      const d = Math.hypot(h.x - src.x, h.y - src.y) || 1, W = ctx.level.world; perkStun(w, src, P.slip.stun); releaseBlocked(w, h.id); h.target = 0; h.t!.slipping = w.time + 2;
      h.x = clamp(h.x + (h.x - src.x) / d * 40, 10, W.width - 10); h.y = clamp(h.y + (h.y - src.y) / d * 28, 10, W.height - 10);
    }
  }
  if (b.obj.hp > 0) return;
  b.obj.hp = 0;
  if (b.kind === 'hero') {
    const h = b.obj as Hero;
    h.moving = false; delete h.next; h.guard = 0;
    h.respawnAt = w.time + ctx.heroes[h.type].respawnSeconds - ctx.mods.heroRespawn;
    w.stats.heroDeaths++; w.events.push({ k: 'heroDie', hero: h.id });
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
    const D = defenceOf(ctx, e);
    if (D.regen && w.time >= e.slowUntil) e.hp = Math.min(e.maxHp, e.hp + D.regen * (e.blockedBy ? 0.5 : 1) * dt);
    const mute = w.time < (e.muteUntil ?? 0);
    if (D.shieldRegen && e.shield > 0 && !mute) e.shield = Math.min(e.maxShield ?? 0, e.shield + D.shieldRegen * dt);
    if (hacked(w, e)) { hackedMove(w, ctx, e, dt); continue; }
    if (def.ward && !mute && w.time >= (e.next ?? 0)) {
      e.next = w.time + def.ward.every;
      w.events.push({ k: 'ward', x: e.x, y: e.y, r: def.ward.radius });
      for (const o of w.enemies) if (o !== e && o.hp > 0 && !o.boss && !ctx.enemies[o.type].ward && groundDist(ctx, o.x - e.x, o.y - e.y) <= def.ward.radius) { const cap = Math.max(ctx.enemies[o.type].shield ?? 0, def.ward.amount); o.shield = Math.max(o.shield, Math.min(cap, o.shield + def.ward.amount)); o.maxShield = Math.max(o.maxShield ?? 0, cap); }
    }
    if (def.leap && e.blockedBy && w.time >= (e.next ?? 0) && w.time >= e.stunUntil) {
      e.next = w.time + def.leap.every;
      releaseBlockedBy(w, e); e.blockedBy = 0;
      e.dist = Math.min(ctx.paths[e.path].length - 1, e.dist + def.leap.dist);
      w.events.push({ k: 'leap', id: e.id });
    }
    if (def.heal && !mute) for (const o of w.enemies) if (o !== e && o.hp > 0 && o.hp < o.maxHp && (def.heal.boss || !ctx.enemies[o.type].boss) && Math.hypot(o.x - e.x, o.y - e.y) <= def.heal.radius) o.hp = Math.min(o.maxHp, o.hp + def.heal.perSecond * dt);
    if (def.escort) for (const o of w.enemies) if (o !== e && !o.boss && !ctx.enemies[o.type].escort && groundDist(ctx, o.x - e.x, o.y - e.y) <= def.escort.radius) o.coverUntil = w.time + 0.1;
    if (def.blackout?.warn) jamTowers(w, ctx, e, def.blackout, mute);
    else if (def.blackout && !mute && w.time >= (e.next ?? 0) && w.time >= e.stunUntil) {
      const B = def.blackout; let hit: Tower | undefined, best = Infinity;
      for (const t of w.towers) if (w.time >= t.blindUntil && w.time >= t.activeAt) { const s = slotPos(w, ctx, t.slot), d = groundDist(ctx, s.x - e.x, s.y - e.y); if (d <= B.radius && d < best) { best = d; hit = t; } }
      if (hit) { e.next = w.time + B.every; hit.blindUntil = w.time + B.seconds; w.events.push({ k: 'blackout', id: e.id, slot: hit.slot, seconds: B.seconds }); }
    }
    if (def.gun && !mute && w.time >= e.atkTimer && w.time >= e.stunUntil) {
      // pháo của xe tăng và toa pháo: bắn vào người phe ta gần nhất
      const G = def.gun; let hit: { x: number; y: number } | undefined, best = G.range;
      const see = (o: { x: number; y: number }) => { const d = groundDist(ctx, o.x - e.x, o.y - e.y); if (d <= best) { best = d; hit = o; } };
      for (const t of w.towers) for (const s of t.soldiers) if (s.respawnAt === 0) see(s);
      for (const p of w.paras) if (p.hp > 0 && w.time >= p.activeAt) see(p);
      for (const h of w.heroes) if (h.respawnAt === 0 && !ctx.heroes[h.type].flies) see(h);
      if (hit) { e.atkTimer = w.time + G.every; const { x, y } = hit as { x: number; y: number }; w.events.push({ k: 'gun', id: e.id, x: e.x, y: e.y, tx: x, ty: y, r: G.radius }); dazeAllies(w, ctx, x, y, G.radius, G.damage, G.daze); }
    }
    if (def.plough) for (const t of w.towers) for (const s of t.soldiers) if (s.respawnAt === 0 && Math.hypot(s.x - e.x, s.y - e.y) < 26) hurtAlly(w, ctx, { obj: s, kind: 'soldier', owner: t }, def.dps * dt);
    if (def.plough) { for (const p of w.paras) if (p.hp > 0 && Math.hypot(p.x - e.x, p.y - e.y) < 26) hurtAlly(w, ctx, { obj: p, kind: 'para' }, def.dps * dt); for (const h of w.heroes) if (h.respawnAt === 0 && !ctx.heroes[h.type].flies && Math.hypot(h.x - e.x, h.y - e.y) < 26) hurtAlly(w, ctx, { obj: h, kind: 'hero' }, def.dps * dt); }
    if (e.boss) updateBoss(w, ctx, e);
    if (w.time < e.burnUntil) { hurtEnemy(w, ctx, e, e.burnDps * dt, 'control', false, false); if (e.hp <= 0) continue; }
    const path = ctx.paths[e.path];
    if (e.blockedBy) {
      const b = findBlocker(w, e.blockedBy);
      if (!b) { e.blockedBy = 0; }
      else {
        // Đứng lại và đánh khi kẻ chặn đã tới sát.
        if (Math.hypot(b.obj.x - e.x, b.obj.y - e.y) <= ctx.rules.melee.reach + 6) {
          if (w.time >= e.stunUntil) {
            hurtAlly(w, ctx, b, def.dps * dt, e);
            const back = b.kind === 'hero' ? ctx.heroes[(b.obj as Hero).type].kit?.riposte : 0;
            if (back) { hurtEnemy(w, ctx, e, back * dt * (1 + ctx.mods.heroSkill), 'laser', false, false); if (e.hp <= 0) continue; }
          }
        }
        continue;
      }
    }
    if (w.time < e.stunUntil || w.time < (e.boss?.openUntil ?? 0)) continue;
    // toa tàu bám theo toa sống ngay trước nó
    const ahead = def.car ? w.enemies.reduce<Enemy | undefined>((a, o) => { const c = ctx.enemies[o.type].car; return o.hp > 0 && c && c < def.car! && (!a || c > ctx.enemies[a.type].car!) ? o : a; }, undefined) : undefined;
    const slow = ahead ? Math.min(3, Math.max(0, ahead.dist - def.gap! - e.dist) / (def.speed * dt)) : paceOf(w, ctx, e);
    // vách năng lượng của An: địch bộ đứng khựng trước vách, boss thì ì ạch đẩy qua
    const wall = !def.flying && w.zones.find(z => z.kind === 'wall' && z.path === e.path && e.dist < z.a && e.dist > z.a - 20 - def.size * 0.6);
    if (wall && !e.boss) continue;
    const was = e.dist;
    e.dist += def.speed * slow * (wall ? 0.3 : 1) * dt;
    // hẻm tắt: không ai đứng ở miệng hẻm thì địch bộ chui vào
    const A = ctx.level.alley;
    if (A && e.path === 0 && !def.flying && !e.boss && was < A.fork && e.dist >= A.fork && !alleyHeld(w, ctx)) { e.path = 1; w.events.push({ k: 'sneak', id: e.id }); }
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

/** Kẻ Tắt Tháp: nhắm hai tháp gần nhất, báo trước rồi mới tắt. Hero đứng sát hoặc EMP thì hỏng nhịp. */
function jamTowers(w: World, ctx: Ctx, e: Enemy, B: NonNullable<EnemyDef['blackout']>, mute: boolean) {
  const stop = mute || w.heroes.some(h => h.respawnAt === 0 && groundDist(ctx, h.x - e.x, h.y - e.y) <= 48);
  if (e.jamAt) {
    if (stop) { e.jamAt = 0; e.jamSlots = undefined; e.next = w.time + B.every; w.events.push({ k: 'jamFail', id: e.id }); return; }
    if (w.time < e.jamAt) return;
    for (const slot of e.jamSlots ?? []) { const t = towerAt(w, slot); if (t) { t.blindUntil = Math.max(t.blindUntil, w.time + B.seconds); w.events.push({ k: 'blackout', id: e.id, slot, seconds: B.seconds }); } }
    e.jamAt = 0; e.jamSlots = undefined; e.next = w.time + B.every; return;
  }
  if (stop || w.time < (e.next ?? 0)) return;
  const near = w.towers.filter(t => w.time >= t.blindUntil && w.time >= t.activeAt).map(t => { const s = slotPos(w, ctx, t.slot); return { slot: t.slot, d: groundDist(ctx, s.x - e.x, s.y - e.y) }; }).filter(o => o.d <= B.radius).sort((a, b) => a.d - b.d || a.slot - b.slot).slice(0, B.towers ?? 1);
  if (!near.length) return;
  e.jamAt = w.time + B.warn!; e.jamSlots = near.map(o => o.slot); w.events.push({ k: 'jamWarn', id: e.id, slots: e.jamSlots, seconds: B.warn! });
}

/** Có người của mình đứng bịt miệng hẻm không. */
export function alleyHeld(w: World, ctx: Ctx) {
  const A = ctx.level.alley; if (!A) return false;
  const near = (o: { x: number; y: number }) => groundDist(ctx, o.x - A.x, o.y - A.y) <= A.r;
  return w.towers.some(t => t.soldiers.some(s => s.respawnAt === 0 && near(s))) || w.paras.some(p => p.hp > 0 && w.time >= p.activeAt && near(p)) || w.heroes.some(h => h.respawnAt === 0 && !ctx.heroes[h.type].flies && near(h));
}
/** Robot bị Chập hack: quay ngược đường, gặp đồng bọn thì đánh. */
function hackedMove(w: World, ctx: Ctx, e: Enemy, dt: number) {
  const def = ctx.enemies[e.type]; let foe: Enemy | undefined, best = 34;
  for (const o of w.enemies) if (o !== e && o.hp > 0 && !hacked(w, o) && !ctx.enemies[o.type].flying) { const d = Math.hypot(o.x - e.x, o.y - e.y); if (d < best) { best = d; foe = o; } }
  if (foe) { hurtEnemy(w, ctx, foe, (def.dps * 1.5 + e.maxHp * 0.06) * dt, 'physical', false, false); if (!foe.boss) { foe.dragUntil = w.time + 0.3; foe.dragPct = Math.max(foe.dragPct ?? 0, 0.6); } return; }
  e.dist = Math.max(70, e.dist - Math.max(26, def.speed * 0.8) * dt);
  const p = ctx.paths[e.path].at(e.dist); e.x = p.x + p.nx * e.lane; e.y = p.y + p.ny * e.lane;
}

/** Hệ số tốc độ lúc này: lạnh, đất nứt, dốc, gió, dáng đi riêng của loài. */
function paceOf(w: World, ctx: Ctx, e: Enemy) {
  let k = w.time < e.slowUntil ? 1 - e.slowPct : 1;
  if (w.time < (e.dragUntil ?? 0)) k *= 1 - (e.dragPct ?? 0);
  const def = ctx.enemies[e.type];
  if (def.gait) { const G = def.gait; if ((w.time + e.id * 0.61) % (G.on + G.off) >= G.on) k *= G.k; }
  if (def.rage && e.hp < e.maxHp * def.rage.below) k *= def.rage.k;
  if (def.surface && !hidden(w, ctx, e)) k *= def.surface;
  if (def.flying) { if (ctx.level.wind) k *= 1 + ctx.level.wind.speed * w.map.wind; }
  else for (const s of ctx.level.slopes ?? []) if (s.path === e.path && e.dist >= s.from && e.dist < s.to) k *= s.mult;
  return k;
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
/** Sắp tới trạm: mọi tháp bỏ sở thích riêng, bắn con này trước. */
const LAST_STRETCH = 180;
function urgent(ctx: Ctx, e: Enemy) { return remaining(ctx, e) < LAST_STRETCH; }

function updateTowers(w: World, ctx: Ctx, dt: number) {
  for (const t of w.towers) {
    const def = ctx.towers[t.type];
    if (!def.projectile || w.time < t.activeAt || w.time < t.blindUntil || spored(w, t.slot)) continue;
    const base = towerStats(ctx, t), night = rangeMult(w, ctx, t.slot, t.type), ch = chargeOf(w, ctx, t);
    const st = night === 1 && !ch.dmg ? base : { ...base, range: base.range * night, damage: base.damage * (1 + ch.dmg), netDps: base.netDps * (1 + ch.dmg) };
    t.cooldown -= dt * (1 + ch.haste);
    if (st.shot === 'net') {
      for (const p of netPoints(w, ctx, t.slot, st.nets)) for (const e of w.enemies) if (e.hp > 0 && Math.hypot(e.x - p.x, e.y - p.y) <= 24) hurtEnemy(w, ctx, e, st.netDps * dt, st.group, false, false);
      continue;
    }
    if (t.run && w.time >= t.run.at) bombRound(w, ctx, st, t);
    if (st.spin && t.cooldown < -0.3) t.heat = Math.max(0, t.heat - dt * 0.4);
    if (t.cooldown > 0) continue;
    const s = slotPos(w, ctx, t.slot);
    if (def.drones) { launchDrones(w, ctx, st, t, s); continue; }
    let tgt: Enemy | undefined, best = Infinity;
    for (const e of w.enemies) {
      if (!inTowerRange(ctx, e, s.x, s.y, st.range, st.air) || (st.shot !== 'wave' && hidden(w, ctx, e))) continue;
      const score = urgent(ctx, e) ? remaining(ctx, e) - 1e6 : (def.target === 'strong' ? -(e.hp + e.shield) : remaining(ctx, e)) - (st.preferAir && ctx.enemies[e.type].flying ? 1e5 : 0);
      if (score < best) { best = score; tgt = e; }
    }
    // Laser Beam bám con đang chiếu tới khi nó ra khỏi tầm
    if (st.shot === 'ray' && t.last) { const old = w.enemies.find(e => e.id === t.last); if (old && (old.boss || urgent(ctx, old) || !tgt || !urgent(ctx, tgt)) && !hidden(w, ctx, old) && inTowerRange(ctx, old, s.x, s.y, st.range * 1.05, st.air)) tgt = old; }
    if (!tgt) { t.cooldown = Math.max(t.cooldown, -1); continue; }
    t.cooldown = Math.max(0, t.cooldown + dt) - dt + st.interval / (1 + st.spin * t.heat);
    if (st.spin) t.heat = Math.min(1, t.heat + st.interval / 3);
    if (st.focus) t.heat = t.last === tgt.id ? Math.min(1, t.heat + 0.2) : 0;
    if (st.shot === 'ray') t.heat = t.last === tgt.id ? Math.min(1, t.heat + st.interval / st.rampSeconds) : t.heat * st.keepHeat;
    t.last = tgt.id;
    t.aim = Math.atan2(tgt.y - s.y, tgt.x - s.x);
    const dmg = st.damage * (st.focus ? 1 + st.focus * t.heat : 1);
    if (st.shot === 'beam') {
      const foes = w.enemies.filter(e => e !== tgt && e.hp > 0 && inTowerRange(ctx, e, s.x, s.y, st.range, st.air) && !hidden(w, ctx, e)).sort((a, b) => b.hp + b.shield - a.hp - a.shield || a.id - b.id);
      fireBeams(w, ctx, st, t, s, [tgt, ...foes], dmg);
    }
    else if (st.shot === 'ray') { w.events.push({ k: 'ray', tower: t.id, target: tgt.id, heat: t.heat }); hurtEnemy(w, ctx, tgt, dmg * (1 + st.ramp * t.heat), st.group, false, false); }
    else if (st.shot === 'wave') fireWave(w, ctx, st, t, s, dmg);
    else if (st.shot === 'chain') fireChain(w, ctx, st, t, s, tgt, dmg);
    else if (st.shot === 'aura') {
      w.events.push({ k: 'aura', tower: t.id });
      for (const e of w.enemies) if (inTowerRange(ctx, e, s.x, s.y, st.range, true)) { chill(w, ctx, e, st.slowPct * slowK(ctx, e), st.interval + 0.25); hurtEnemy(w, ctx, e, dmg, st.group, false, false); }
    } else if (st.shot === 'cone') {
      w.events.push({ k: 'cone', tower: t.id, tx: tgt.x, ty: tgt.y, target: tgt.id });
      for (const e of w.enemies) {
        if (!inTowerRange(ctx, e, s.x, s.y, st.range, true)) continue;
        const d = Math.atan2(e.y - s.y, e.x - s.x) - t.aim;
        if (e !== tgt && Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) > 0.42) continue;
        chill(w, ctx, e, st.slowPct * slowK(ctx, e), st.slowSeconds);
        if (!e.boss && w.time - e.freezeAt >= 8 && canStun(w, ctx, e, st.freeze)) freeze(w, ctx, e, st.freeze, st.brittle);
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

/** Shockwave: sóng trúng mọi địch bộ trong vòng, kể cả con đang khuất. */
function fireWave(w: World, ctx: Ctx, st: TowerStats, t: Tower, s: { x: number; y: number }, dmg: number) {
  w.events.push({ k: 'wave', tower: t.id, r: st.range, again: st.after > 0 });
  for (const e of [...w.enemies]) {
    if (!inTowerRange(ctx, e, s.x, s.y, st.range, false)) continue;
    if (st.drain && e.shield > 0) e.shield = Math.max(0.01, e.shield - (e.maxShield ?? 0) * st.drain);
    if (st.mute && !e.boss) e.muteUntil = w.time + st.mute;
    if (!e.boss) {
      towerStun(w, ctx, e, st.hitStun);
      if (st.tremor) { e.dragUntil = w.time + 2; e.dragPct = st.tremor * slowK(ctx, e); }
      if (st.push && !e.blockedBy && !isHeavy(ctx, e)) { e.dist = Math.max(0, e.dist - st.push); const p = ctx.paths[e.path].at(e.dist); e.x = p.x + p.nx * e.lane; e.y = p.y + p.ny * e.lane; }
    }
    hurtEnemy(w, ctx, e, dmg * (1 + st.after), st.group, true, false);
  }
}
/** Tesla: sét nhảy từ con này sang con gần nhất chưa bị đánh. */
function fireChain(w: World, ctx: Ctx, st: TowerStats, t: Tower, s: { x: number; y: number }, tgt: Enemy, dmg: number) {
  const list = [tgt], K = [1, 0.7, 0.5];
  while (list.length < st.jumps + (w.map.rain ? ctx.level.rain!.jumps : 0)) {
    const a = list[list.length - 1]; let next: Enemy | undefined, nd = 90;
    for (const e of w.enemies) { if (e.hp <= 0 || list.includes(e) || hacked(w, e)) continue; const d = Math.hypot(e.x - a.x, e.y - a.y); if (d < nd) { nd = d; next = e; } }
    if (!next) break;
    list.push(next);
  }
  w.events.push({ k: 'chain', tower: t.id, pts: [{ x: s.x, y: s.y }, ...list.map(e => ({ x: e.x, y: e.y }))] });
  if (st.stunLead && !tgt.boss) towerStun(w, ctx, tgt, st.stunLead);
  list.forEach((e, i) => hurtEnemy(w, ctx, e, dmg * (K[i] ?? 0.45), st.group, true, false));
  for (let i = 0; i < st.storm; i++) {
    const all = w.enemies.filter(e => inTowerRange(ctx, e, s.x, s.y, st.range, true));
    if (!all.length) break;
    const e = all[Math.floor(rand(w) * all.length)];
    w.events.push({ k: 'bolt', x: e.x, y: e.y, r: 14 });
    hurtEnemy(w, ctx, e, dmg * 0.55, st.group, true, false);
  }
}

/** Loạt bom sau cách loạt trước chừng này giây; mỗi con lệch nhau một chút cho ra dáng cả đàn. */
const BOMB_GAP = 0.55, BOMB_STAGGER = 0.05;

/** Có địch trong tầm thì cả đội cất cánh; xong chuyến mới tính giờ bay chuyến sau. */
function launchDrones(w: World, ctx: Ctx, st: TowerStats, t: Tower, s: { x: number; y: number }) {
  if (t.run) return;
  if (!w.enemies.some(e => inTowerRange(ctx, e, s.x, s.y, st.range, st.air) && !hidden(w, ctx, e))) { t.cooldown = Math.max(t.cooldown, -1); return; }
  t.cooldown = st.interval;
  t.run = { round: 0, at: w.time };
  bombRound(w, ctx, st, t);
}

/** Một loạt: mỗi drone chọn một cụm địch khác nhau, hết cụm mới dồn chung. Không còn địch thì cả đội về sớm. */
function bombRound(w: World, ctx: Ctx, st: TowerStats, t: Tower) {
  const s = slotPos(w, ctx, t.slot), run = t.run!, flight = run.round ? BOMB_GAP : st.flight, last = run.round + 1 >= st.bombCount;
  const foes = w.enemies.filter(e => inTowerRange(ctx, e, s.x, s.y, st.range * (run.round ? 1.15 : 1), st.air) && !hidden(w, ctx, e)).sort((a, b) => remaining(ctx, a) - remaining(ctx, b) || a.id - b.id);
  if (!foes.length) { t.run = null; w.events.push({ k: 'dronesHome', tower: t.id }); return; }
  // điểm rơi tính trước theo tốc độ địch
  const spots = foes.map(e => {
    if (e.blockedBy || w.time < e.stunUntil) return { e, x: e.x, y: e.y, n: 0 };
    const slow = paceOf(w, ctx, e), p = ctx.paths[e.path].at(e.dist + ctx.enemies[e.type].speed * slow * flight);
    return { e, x: p.x + p.nx * e.lane, y: p.y + p.ny * e.lane, n: 0 };
  });
  const drift = ctx.level.wind ? ctx.level.wind.drift * w.map.wind : 0;
  for (let i = 0; i < st.droneCount; i++) {
    let pick = spots[0];
    for (const q of spots) if (q.n < pick.n) pick = q;
    for (const q of spots) if (Math.hypot(q.x - pick.x, q.y - pick.y) <= st.splash * 0.6) q.n++;
    // bu bám: càng nhiều bom rơi vào một con thì càng đau
    if (st.focus) { t.heat = t.last === pick.e.id ? Math.min(1, t.heat + 0.2) : 0; t.last = pick.e.id; }
    const a = i * 2.4, r = pick.n > 1 ? 7 : 0, tx = pick.x + drift + Math.cos(a) * r, ty = pick.y + Math.sin(a) * r * 0.6, f = flight + (i % 4) * BOMB_STAGGER;
    w.projectiles.push({
      id: w.nextId++, kind: 'shell', sx: s.x, sy: s.y - 10, tx, ty, t: 0, flight: f, target: pick.e.id,
      damage: st.damage * (1 + st.focus * t.heat), group: st.group, splash: st.splash, slowPct: 0, slowSeconds: 0,
      ...(st.fireDps ? { fire: st.fireDps } : {}), ...(st.second ? { second: st.second } : {}),
    });
    w.events.push({ k: 'bomb', tower: t.id, drone: i, tx, ty, flight: f, last });
  }
  t.run = last ? null : { round: run.round + 1, at: w.time + (run.round ? BOMB_GAP : st.flight * 0.75) };
}

/** Màn mẫu mini-boss: địch to xác không bị tháp đẩy lùi, chậm còn một nửa, choáng xong thì lì một lúc. Chiêu hero và vật phẩm vẫn ăn đủ. */
export const isHeavy = (ctx: Ctx, e: Enemy) => ctx.heavy && !e.boss && !ctx.enemies[e.type].flying && ctx.enemies[e.type].size >= ctx.rules.heavy.size;
const slowK = (ctx: Ctx, e: Enemy) => (isHeavy(ctx, e) ? ctx.rules.heavy.slow : 1);
function canStun(w: World, ctx: Ctx, e: Enemy, seconds: number) {
  if (!isHeavy(ctx, e)) return true;
  if (w.time < (e.tough ?? 0)) return false;
  e.tough = w.time + seconds + ctx.rules.heavy.stunRest; return true;
}
function towerStun(w: World, ctx: Ctx, e: Enemy, seconds: number) { if (seconds > 0 && canStun(w, ctx, e, seconds)) e.stunUntil = Math.max(e.stunUntil, w.time + seconds); }
function chill(w: World, ctx: Ctx, e: Enemy, pct: number, seconds: number) {
  if (ctx.enemies[e.type].coldproof || hacked(w, e)) return;
  e.slowPct = Math.max(w.time < e.slowUntil ? e.slowPct : 0, pct); e.slowUntil = Math.max(e.slowUntil, w.time + seconds);
}
function freeze(w: World, ctx: Ctx, e: Enemy, seconds: number, brittle: number) {
  if (ctx.enemies[e.type].coldproof || hacked(w, e)) return;
  e.freezeAt = w.time; e.freezeUntil = w.time + seconds; e.brittle = brittle;
  e.stunUntil = Math.max(e.stunUntil, w.time + seconds); chill(w, ctx, e, 0.35, seconds);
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

/** Đếm sát thương để máy chơi thử biết hero gánh bao nhiêu phần; không thuộc trạng thái trận. */
export const tally = { on: false, hero: 0, all: 0 };

function castUlt(w: World, ctx: Ctx, id: number, x: number, y: number): CmdResult {
  const h = w.heroes.find(h => h.id === id), U = h && ctx.heroes[h.type].ult;
  if (!h || !U || !ctx.level.ults) return { ok: false, reason: 'Hero này chưa có tuyệt chiêu' };
  if (w.time < h.ultAt) return { ok: false, reason: `${U.name} còn ${Math.ceil(h.ultAt - w.time)} giây` };
  if (U.kind === 'line') {
    if (h.respawnAt > 0) return { ok: false, reason: 'Hero đang hồi sức' };
    const d = Math.hypot(x - h.x, y - h.y); if (d < 12) return { ok: false, reason: 'Chọn hướng chém' };
    const tx = h.x + (x - h.x) / d * U.half!, ty = h.y + (y - h.y) / d * U.half!;
    h.facing = tx >= h.x ? 1 : -1; h.ultAt = w.time + ultCooldown(ctx, h.type); if (ctx.mods.ultHeal) h.hp = h.maxHp;
    w.stats.ults++; w.events.push({ k: 'ult', hero: h.id, kind: 'line', x: h.x, y: h.y }, { k: 'slash', hero: h.id, x: h.x, y: h.y, tx, ty, big: true });
    slashLine(w, ctx, h.x, h.y, tx, ty, U.radius!, U.damage! * (1 + ctx.mods.heroSkill));
    return { ok: true };
  }
  const n = nearestOnPaths(ctx, x, y), k = 1 + ctx.mods.heroSkill, free = U.kind === 'zero' || U.kind === 'storm' || U.kind === 'pack' || U.kind === 'over';
  if (free) {
    if (U.kind === 'zero') for (const e of w.enemies) { if (e.boss) chill(w, ctx, e, 0.5, U.seconds + 1); else freeze(w, ctx, e, U.seconds, U.brittle ?? 0); }
    else if (U.kind === 'over') zone(w, { kind: 'over', x: h.x, y: h.y, dps: U.haste!, until: w.time + U.seconds });
    else if (U.kind === 'storm') zone(w, { kind: 'storm', x: h.x, y: h.y, dps: U.damage! * k, b: U.strikes!, until: w.time + U.seconds });
    else for (let i = 0; i < U.dogs!; i++) {
      const pi = i % ctx.paths.length, p = ctx.paths[pi], from = w.time + i * 0.35;
      zone(w, { kind: 'dog', x: p.at(p.length).x, y: p.at(p.length).y, r: 26, dps: U.damage! * k, from, until: from + U.seconds, path: pi, a: p.length - 4, b: Math.max(0, p.length - 1050) });
    }
    h.ultAt = w.time + ultCooldown(ctx, h.type);
    if (ctx.mods.ultHeal && h.respawnAt === 0) h.hp = h.maxHp;
    w.stats.ults++; w.events.push({ k: 'ult', hero: h.id, kind: U.kind, x: h.x, y: h.y });
    return { ok: true };
  }
  if (U.kind !== 'rain' && n.dist > ctx.level.roadWidth) return { ok: false, reason: `${U.name} phải đặt trên đường` };
  // mọi đường đi qua chỗ này đều dính, vì nhiều màn có hai lối chập vào nhau
  if (U.kind !== 'rain') ctx.paths.forEach((p, i) => {
    const q = p.nearest(n.x, n.y);
    if (q.dist > 12) return;
    if (U.kind === 'wall') zone(w, { kind: 'wall', x: n.x, y: n.y, r: U.dps ? 44 : 0, dps: (U.dps ?? 0) * k, until: w.time + U.seconds, path: i, a: q.along });
    else zone(w, { kind: 'strike', x: n.x, y: n.y, r: U.radius ?? 34, dps: U.damage! * k, until: w.time + U.seconds, path: i, a: Math.min(p.length, q.along + U.half!), b: Math.max(0, q.along - U.half!) });
  });
  else zone(w, { kind: 'rain', x, y, r: U.radius!, dps: U.dps! * k, until: w.time + U.seconds });
  h.ultAt = w.time + ultCooldown(ctx, h.type);
  if (ctx.mods.ultHeal && h.respawnAt === 0) h.hp = h.maxHp;
  w.stats.ults++; w.events.push({ k: 'ult', hero: h.id, kind: U.kind, x: U.kind === 'rain' ? x : n.x, y: U.kind === 'rain' ? y : n.y });
  return { ok: true };
}

function useItem(w: World, ctx: Ctx, id: string, x: number, y: number): CmdResult {
  const i = w.items.indexOf(id), I = ctx.rules.items;
  if (i < 0) return { ok: false, reason: 'Không mang vật phẩm này' };
  if (id === 'bomlanh') for (const e of w.enemies) { if (e.boss) chill(w, ctx, e, 0.5, I.freezeSeconds); else freeze(w, ctx, e, I.freezeSeconds, 0); }
  else if (id === 'cuuthuong') w.heroes.forEach((h, k) => {
    if (h.respawnAt > 0) revive(w, ctx, h);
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
    if (z.kind === 'wall') { if (z.dps) for (const e of w.enemies) if (e.hp > 0 && inRange(ctx, e, z.x, z.y, z.r, false)) burn(w, e, z.dps, 0.3); }
    else if (z.kind === 'fire') { for (const e of w.enemies) if (e.hp > 0 && inRange(ctx, e, z.x, z.y, z.r, false)) burn(w, e, z.dps, 0.3); }
    else if (z.kind === 'rain') { for (const e of w.enemies) if (inRange(ctx, e, z.x, z.y, z.r, true)) hurtEnemy(w, ctx, e, z.dps * dt, 'physical', false, false); }
    else if (z.kind === 'storm') {
      // z.a: số tia đã đánh, z.b: tổng số tia
      while (z.a < z.b && w.time >= z.from + (z.until - z.from) * z.a / z.b) {
        z.a++;
        const live = w.enemies.filter(e => e.hp > 0), sh = live.filter(e => e.shield > 0), from = sh.length && rand(w) < 0.7 ? sh : live;
        if (!from.length) continue;
        const e = from[Math.floor(rand(w) * from.length)];
        w.events.push({ k: 'bolt', x: e.x, y: e.y, r: 24 });
        hurtEnemy(w, ctx, e, z.dps, 'electric', true, false);
      }
    }
    else if (z.kind === 'mini') {
      if (w.time < z.a) continue;
      let t: Enemy | undefined, best = Infinity;
      for (const e of w.enemies) if (!hidden(w, ctx, e) && inTowerRange(ctx, e, z.x, z.y, z.r, true) && remaining(ctx, e) < best) { best = remaining(ctx, e); t = e; }
      z.a = w.time + (t ? 0.5 : 0.15);
      if (t) { w.events.push({ k: 'miniShot', x: z.x, y: z.y, tx: t.x, ty: t.y }); hurtEnemy(w, ctx, t, z.dps, 'electric', true, false); }
    }
    else if (z.kind === 'dog') {
      if (w.time < z.from) continue;
      const p = strikeAt(w, ctx, z);
      for (const e of w.enemies) if (!z.hit.includes(e.id) && inRange(ctx, e, p.x, p.y, z.r, false)) { z.hit.push(e.id); if (!e.boss) e.stunUntil = Math.max(e.stunUntil, w.time + 0.4); hurtEnemy(w, ctx, e, z.dps, 'physical', true, false); }
    }
    else if (z.kind === 'strike') {
      const p = strikeAt(w, ctx, z);
      for (const e of w.enemies) if (!z.hit.includes(e.id) && inRange(ctx, e, p.x, p.y, z.r, true)) { z.hit.push(e.id); hurtEnemy(w, ctx, e, z.dps, 'laser', true, false); }
    }
  }
  w.zones = w.zones.filter(z => w.time < z.until);
}
/** Chỗ tia vệ tinh đang rọi. */
export function strikeAt(w: World, ctx: Ctx, z: Zone) { const u = Math.min(1, Math.max(0, w.time - z.from) / (z.until - z.from)); return ctx.paths[z.path].at(z.a + (z.b - z.a) * u); }

/** Laser Gun: mỗi tia một con, nhiều máu trước; thiếu địch thì tia thừa dồn vào con đầu. Tia đi hết tầm, con khác trên đường chịu `pierceLine` phần. */
function fireBeams(w: World, ctx: Ctx, st: TowerStats, t: Tower, s: { x: number; y: number }, foes: Enemy[], dmg: number) {
  const rays: BeamRay[] = [], hits: [Enemy, number][] = [], sq = ctx.rules.groundSquash;
  for (let i = 0; i < st.beams; i++) {
    const tgt = foes[i] ?? foes[0], d = Math.hypot(tgt.x - s.x, tgt.y - s.y) || 1, dx = (tgt.x - s.x) / d, dy = (tgt.y - s.y) / d;
    const len = st.pierceLine ? Math.max(d + 12, st.range * 1.1 / Math.hypot(dx, dy / sq)) : d, ray: BeamRay = { target: tgt.id, reach: len / d, x: s.x + dx * len, y: s.y + dy * len, through: [] };
    hits.push([tgt, 1]); rays.push(ray);
    if (st.pierceLine) for (const e of w.enemies) {
      const u = (e.x - s.x) * dx + (e.y - s.y) * dy;
      if (e !== tgt && e.hp > 0 && u > 0 && u < len && Math.abs((e.x - s.x) * dy - (e.y - s.y) * dx) <= 14 && !hidden(w, ctx, e)) { hits.push([e, st.pierceLine]); ray.through.push(e.id); }
    }
  }
  w.events.push({ k: 'beam', tower: t.id, rays });
  for (const [e, k] of hits) {
    // con bị xuyên qua (k < 1) không Nứt Giáp, nên không tan băng
    hurtEnemy(w, ctx, e, dmg * k, st.group, true, false, 0, k < 1);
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
        if (p.slowPct > 0) { chill(w, ctx, e, p.slowPct * slowK(ctx, e), p.slowSeconds); }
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

/** Nâng cấp ăn theo mỗi Phản Ứng: Nhịp Tim giảm hồi tuyệt chiêu, Lan Rộng làm lạnh (Vỡ Vụn) hoặc nứt giáp con gần nhất. */
function reactionPerks(w: World, ctx: Ctx, e: Enemy, cold: boolean) {
  if (ctx.mods.reactionHero) for (const h of w.heroes) h.ultAt -= ctx.mods.reactionHero;
  if (!ctx.mods.reactionSpread) return;
  let near: Enemy | undefined, nd = 70;
  for (const o of w.enemies) { const d = Math.hypot(o.x - e.x, o.y - e.y); if (o !== e && o.hp > 0 && d < nd) { nd = d; near = o; } }
  if (!near) return;
  if (cold) chill(w, ctx, near, 0.35, 1.5); else near.crackUntil = Math.max(near.crackUntil, w.time + ctx.rules.reactions.crack.seconds);
}

let cover: number | undefined;
function hurtEnemy(w: World, ctx: Ctx, e: Enemy, amount: number, group: DamageGroup, flash: boolean, explosive: boolean, pierce = 0, plain = false) {
  if (e.hp <= 0 || hacked(w, e)) return;
  if (w.time < e.freezeUntil) amount *= 1 + e.brittle;
  if (w.time < (e.markUntil ?? 0)) amount *= 1 + (e.markPct ?? 0);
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
  const def = ctx.enemies[e.type], D0 = defenceOf(ctx, e);
  // Nứt Giáp: địch đang lạnh trúng laser thì giáp còn một nửa 4 giây, nhưng tan băng.
  if (group === 'laser' && !plain && D0.armor > 0 && ctx.level.reactions?.includes('crack') && w.time < e.slowUntil && w.time - e.reactAt >= rest) {
    react = true;
    e.reactAt = w.time; e.slowUntil = w.time;
    e.crackUntil = w.time + R.crack.seconds * (1 + ctx.mods.reactionPower);
    w.stats.reactions++;
    w.events.push({ k: 'reaction', kind: 'crack', x: e.x, y: e.y, r: 24 });
  }
  // Dẫn Sét: địch đang lạnh trúng điện thì sét nhảy thêm sang hai con gần nhất.
  if (group === 'electric' && !plain && amount >= 3 && ctx.level.reactions?.includes('conduct') && w.time < e.slowUntil && w.time - e.reactAt >= rest) {
    const near = w.enemies.filter(o => o !== e && o.hp > 0 && Math.hypot(o.x - e.x, o.y - e.y) <= R.conduct.radius).sort((a, b) => Math.hypot(a.x - e.x, a.y - e.y) - Math.hypot(b.x - e.x, b.y - e.y) || a.id - b.id).slice(0, R.conduct.targets);
    if (near.length) {
      e.reactAt = w.time; react = true; w.stats.reactions++;
      w.events.push({ k: 'reaction', kind: 'conduct', x: e.x, y: e.y, r: 30, pts: near.map(o => ({ x: o.x, y: o.y })) });
      for (const o of near) hurtEnemy(w, ctx, o, amount * R.conduct.factor * (1 + ctx.mods.reactionPower), 'electric', true, false, 0, true);
    }
  }
  if (react) reactionPerks(w, ctx, e, explosive);
  const armor = (w.time < (e.boss?.openUntil ?? 0) ? 0 : D0.armor) * (1 - pierce) * (w.time < e.crackUntil ? R.crack.armorMult : 1);
  if (w.time < (e.coverUntil ?? 0)) amount *= 1 - (cover ??= Math.max(...Object.values(ctx.enemies).map(d => d.escort?.cut ?? 0)));
  if (def.adapt && e.resist === group) amount *= 1 - def.adapt.resist;
  const r = computeDamage(ctx, armor, D0.insulated, e.shield, amount, group);
  // Quá Tải: điện phá vỡ khiên thì khiên nổ, đau mọi con đứng gần.
  if (group === 'electric' && e.shield > 0 && r.shield <= 0 && ctx.level.reactions?.includes('overload') && w.time - e.reactAt >= rest) {
    e.reactAt = w.time; react = true; w.stats.reactions++;
    w.events.push({ k: 'reaction', kind: 'overload', x: e.x, y: e.y, r: R.overload.radius });
    const boom = Math.max(40, e.maxShield ?? 0) * R.overload.factor * (1 + ctx.mods.reactionPower);
    e.shield = 0;
    for (const o of [...w.enemies]) if (o !== e && o.hp > 0 && Math.hypot(o.x - e.x, o.y - e.y) <= R.overload.radius) hurtEnemy(w, ctx, o, boom, 'electric', true, false, 0, true);
    reactionPerks(w, ctx, e, false);
  }
  const took = Math.min(e.hp, r.hp) + Math.max(0, e.shield - r.shield); tally.all += took; if (tally.on) tally.hero += took;
  e.shield = r.shield;
  const above = !!def.morph && e.hp >= e.maxHp * def.morph.below;
  e.hp -= r.hp;
  if (def.adapt && e.hp > 0) {
    const T = (e.took ??= {}); T[group] = (T[group] ?? 0) + r.hp;
    const n = Math.floor((1 - e.hp / e.maxHp) * def.adapt.steps + 1e-9);
    if (n > (e.step ?? 0)) { e.step = n; e.resist = (Object.entries(T) as [DamageGroup, number][]).sort((a, b) => b[1] - a[1])[0][0]; e.took = {}; w.events.push({ k: 'adapt', id: e.id, group: e.resist }); }
  }
  if (above && e.hp > 0 && e.hp < e.maxHp * def.morph!.below) w.events.push({ k: 'morph', id: e.id });
  if (flash) e.flash = 0.08;
  if (e.hp <= 0) {
    e.hp = 0;
    const bonus = w.heroes.reduce((n, h) => { const F = ctx.heroes[h.type].kit?.fetch; return n + (F && h.respawnAt === 0 && groundDist(ctx, h.x - e.x, h.y - e.y) <= F.radius ? F.gold : 0); }, 0);
    const gold = Math.max(1, Math.round(def.gold * diffOf(ctx.level, w.diff).bounty)) + (react ? ctx.mods.reactionGold : 0) + bonus;
    w.gold += gold;
    w.stats.kills++; if (def.boss) w.stats.bosses++;
    w.events.push({ k: 'die', x: e.x, y: e.y, type: e.type, gold, id: e.id });
    releaseBlockedBy(w, e);
    if (def.burst) { w.events.push({ k: 'burst', x: e.x, y: e.y, r: def.burst.radius }); dazeAllies(w, ctx, e.x, e.y, def.burst.radius, def.burst.damage, def.burst.daze, e); }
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
