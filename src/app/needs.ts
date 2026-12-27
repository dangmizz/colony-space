// Mỗi cảnh cần những tấm ảnh nào. Trận chỉ nạp địch, tháp, hero của chính nó để ảnh giải nén nằm dưới 150 MB (tools/thu-nen.mjs đo).

import { Art } from '../art/registry';
import { DATA, diffOf, makeCtx } from '../core/data';
import { MODES, type Mode } from '../core/modes';
import type { World } from '../core/sim';
import { kitFor, teamFor, type Meta } from '../save/save';

/** Mọi tên địch nằm đâu đó trong một khối dữ liệu (đợt quân, địch đẻ thêm, quân boss gọi, toa tàu). */
export function foesIn(o: unknown, out: Set<string>) {
  if (typeof o === 'string') { if (DATA.enemies[o] && !out.has(o)) { out.add(o); foesIn(DATA.enemies[o], out); } }
  else if (o && typeof o === 'object') for (const v of Object.values(o)) foesIn(v, out);
}

/** Tháp, địch đứng trên thẻ dạy cơ chế và thẻ Phản Ứng. Tháp có thể không nằm trong bộ năm tháp đang mang. */
const CARDS: Record<string, string[]> = {
  slope: ['tower.machinegun'], fog: ['tower.lasergun'], gate: ['tower.machinegun'], spore: ['tower.machinegun', 'enemy.baotu'], sand: ['tower.machinegun'],
  lamp: ['tower.lasergun'], wind: ['tower.lasergun', 'enemy.dronekhien'], crane: ['tower.machinegun'], stage: ['tower.lasergun', 'enemy.soithep'], rail: ['enemy.robotkhien'],
  cars: ['tower.machinegun', 'enemy.tau1'], alley: [], rain: ['tower.lasergun', 'tower.tesla'], banks: ['tower.machinegun'], tower3: ['enemy.tongquan'],
  'reaction.shatter': ['tower.frozen', 'tower.drone'], 'reaction.crack': ['tower.frozen', 'tower.lasergun'], 'reaction.conduct': ['tower.tesla'], 'reaction.overload': ['tower.tesla', 'enemy.robotkhien'],
};
export const cardFiles = (ids: string[]) => Art.sheetsOf(ids.flatMap(id => CARDS[id] ?? []));

// trụ mini của Chập nằm ở tấm 'vatthe4', mang Chập về màn cũ thì cũng cần
export function battleFiles(meta: Meta, levelId: string, mode?: Mode, restored?: World): string[] {
  const L = makeCtx(levelId, undefined, mode).level, diff = restored?.diff ?? (mode ? 1 : meta.difficulty);
  const foes = new Set<string>(); foesIn(L.waves, foes);
  if (mode === 'endless') { foesIn(MODES.endless.themes, foes); foesIn(MODES.endless.bosses, foes); }
  if (diffOf(L, diff).elite) { const up = (DATA.rules.elite as Record<string, Record<string, string>>)[L.chapter ?? 1] ?? {}; for (const e of [...foes]) if (up[e]) foesIn(up[e], foes); }
  const kit = (restored ? restored.kit : kitFor(meta, levelId)) ?? L.towers;
  const heroes = [...((restored ? restored.team : teamFor(meta, levelId)) ?? L.heroes.map(h => h.id)), ...(L.joined ?? []), ...(restored?.heroes.map(h => h.type) ?? [])];
  return [...new Set([Art.mapFile(L.map), ...((L.chapter ?? 1) > 1 ? ['vatthe', 'vatthe4'] : heroes.includes('chap') ? ['vatthe4'] : []), ...(L.turbine ? ['tuabin'] : []), ...(L.bargeEvery ? ['xalan'] : []),
    ...Art.sheetsOf([...[...foes].map(e => 'enemy.' + e), ...kit.map(t => 'tower.' + t), ...heroes.map(h => 'hero.' + h)])])];
}
export const MAP_FILES = ['vietnam.webp'];
