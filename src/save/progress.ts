// Thành tựu: cộng bộ đếm sau mỗi trận rồi xét các điều kiện trong src/data/achievements.json.

import list from '../data/achievements.json';
import { DATA, LevelDef } from '../core/data';
import type { World } from '../core/sim';
import { heroesOwned, Meta, starsTotal, trueEnding } from './save';

export interface Achievement { id: string; name: string; desc: string; k: string; n: number; cores: number; level?: string; hero?: string }
export const ACHIEVEMENTS = list as Achievement[];

/** Cộng số của trận vừa xong; thắng màn thường thì ghi thêm các kiểu thắng đặc biệt. */
export function addBattle(m: Meta, w: World, level: LevelDef) {
  const s = w.stats, add = (k: string, n: number) => { if (n > 0) m.stat[k] = (m.stat[k] ?? 0) + n; };
  add('kills', s.kills); add('bosses', s.bosses); add('reactions', s.reactions); add('drops', s.drops); add('ults', s.ults); add('early', s.earlyCalls); add('jams', s.jams); add('trains', s.trains); add('built', s.built);
  for (const f of s.forms) if (!m.forms.includes(f)) m.forms.push(f);
  for (const h of w.heroes) if (h.casts) add('chieu.' + h.type, h.casts);
  if (w.result !== 'win' || level.mode) return;
  for (const h of w.heroes) if (heroesOwned(m).includes(h.type)) add('voi.' + h.type, 1);
  const n = DATA.levelOrder.indexOf(level.id) + 1;
  if (n >= 4) { m.stat.few = Math.min(m.stat.few ?? 99, s.most); if (!s.drops) add('nodrop', 1); if (!s.heroDeaths) add('nodeath', 1); }
  if (n >= 9 && !s.sold) add('nosell', 1);
}

/** Đã được bao nhiêu trên tổng cần. */
export function progressOf(m: Meta, a: Achievement): number {
  const L = DATA.levelOrder.map(id => m.levels[id]).filter(Boolean);
  switch (a.k) {
    case 'win': return m.levels[a.level!]?.wins ? 1 : 0;
    case 'true': return trueEnding(m) && m.levels.level20?.wins ? 1 : 0;
    case 'heroes': return heroesOwned(m).length;
    case 'forms': return m.forms.length;
    case 'with': return m.stat['voi.' + a.hero] ? 1 : 0;
    case 'casts': return Object.keys(DATA.heroes).filter(id => m.stat['chieu.' + id]).length;
    case 'perfect': return DATA.levelOrder.filter(id => (m.levels[id]?.bestLives ?? 0) >= DATA.levels[id].lives).length;
    case 'few': return (m.stat.few ?? 99) <= a.n ? a.n : 0;
    case 'stars': return starsTotal(m);
    case 'diff2': return L.filter(p => p.diff >= 2).length;
    case 'diff3': return L.filter(p => p.diff >= 3).length;
    case 'trials': return m.trials.length;
    case 'logs': return m.logs.length;
    case 'endless': return Math.max(0, ...Object.values(m.endless));
    default: return m.stat[a.k] ?? 0;
  }
}

/** Nhận mọi thành tựu vừa đủ điều kiện, cộng Lõi; trả về các món mới để báo. */
export function claim(m: Meta): Achievement[] {
  const got = ACHIEVEMENTS.filter(a => !m.done.includes(a.id) && progressOf(m, a) >= a.n);
  for (const a of got) { m.done.push(a.id); m.cores += a.cores; }
  return got;
}
