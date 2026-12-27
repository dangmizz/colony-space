// Chấm điểm và thưởng Lõi của ca trực.

import { DATA } from '../core/data';
import { CA, caDay, caScore, caToday } from '../core/modes';
import type { World } from '../core/sim';
import type { Meta } from './save';

export interface CaResult { day: number; held: number; total: number; medal: number; lives: number; early: number; best: number; fresh: boolean; cores: number; late: boolean }
/** Chấm ca vừa xong: giữ điểm cao nhất của ngày ấy, đạt mức cao hơn lần trước thì được phần Lõi chênh. Quá bảy ngày thì chỉ tính điểm. */
export function scoreCa(m: Meta, w: World, today = caToday()): CaResult {
  const day = caDay(DATA.levels[w.levelId].ca!.id, today), won = w.result === 'win', early = Math.floor(w.stats.early ?? 0), r = caScore(won, w.wave.started, w.lives, early), old = m.ca[day] ?? 0, had = m.caWon[day] ?? 0, late = day <= today - CA.medal.days, P = CA.medal.cores;
  if (r.total > old) m.ca[day] = r.total;
  let cores = 0;
  if (!late && r.medal > had) { cores = P[r.medal] - P[had]; m.caWon[day] = r.medal; for (let k = had + 1; k <= r.medal; k++) m.stat['ca.' + k] = (m.stat['ca.' + k] ?? 0) + 1; }
  return { day, ...r, lives: won ? w.lives : 0, early, best: old, fresh: r.total > old, cores, late };
}
