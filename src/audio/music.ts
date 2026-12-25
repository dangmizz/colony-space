// Soạn nhạc tất định: mỗi vùng là một bản có chủ đề (mô típ) và nhiều đoạn nối nhau, thay vì bốn ô nhịp lặp mãi.
// Một vòng dài 40 ô nhịp trở lên (hơn một phút rưỡi), vòng sau đổi biến tấu nên phải vài phút mới nghe lại y hệt.
// Tệp này chỉ tính nốt, không đụng Web Audio, nên đo và kiểm được trong Node.

export type Drum = 'thep' | 'go' | 'tay' | 'bang' | 'mua';
export type Lead = 'dan' | 'chuong' | 'sao' | 'thuytinh' | 'dien';
/** Một đoạn: hợp âm từng ô nhịp [bậc gốc tính nửa cung so với `key`, thứ?], mức dày 0–3, có giai điệu không. */
interface Part { chords: [number, boolean][]; dense: number; lead: 0 | 1 | 2; lift?: number }
export interface Song {
  bpm: number; key: number; scale: number[]; lead: Lead; drum: Drum; top: number; air: number; arp: number[];
  /** Mô típ: [phách 16, bậc trong thang âm, dài]; A và B là hai câu hỏi đáp. */
  a: [number, number, number][]; b: [number, number, number][];
  parts: Record<string, Part>; form: string[];
}
const m = true, M = false;
const FORM = ['mo', 'A', 'A', 'B', 'nghi', 'A', 'B', 'dinh', 'dinh', 'nghi'];

/** Muối, Nấm, Cát, Băng, Ngập. */
export const SONGS: Song[] = [
  { bpm: 100, key: 57, scale: [0, 3, 5, 7, 10], lead: 'dan', drum: 'thep', top: 69, air: 0, arp: [0, 7, 12, 7, 15, 12, 7, 3], form: FORM,
    a: [[0, 0, 5], [6, 2, 2], [8, 3, 6], [16, 4, 4], [20, 3, 3], [24, 2, 7]], b: [[0, 5, 4], [4, 4, 3], [8, 3, 5], [16, 2, 3], [20, 1, 3], [24, 0, 8]],
    parts: { mo: { chords: [[0, m], [0, m], [-4, M], [-2, M]], dense: 0, lead: 0 }, A: { chords: [[0, m], [-4, M], [3, M], [-2, M]], dense: 1, lead: 1 }, B: { chords: [[5, m], [0, m], [-4, M], [-5, m]], dense: 2, lead: 2 }, nghi: { chords: [[-4, M], [-4, M], [-2, M], [-2, M]], dense: 0, lead: 1 }, dinh: { chords: [[0, m], [3, M], [-2, M], [5, M]], dense: 3, lead: 2, lift: 12 } } },
  { bpm: 88, key: 50, scale: [0, 2, 3, 5, 7, 9, 10], lead: 'chuong', drum: 'go', top: 74, air: 700, arp: [0, 7, 10, 14, 12, 10, 7, 3], form: FORM,
    a: [[0, 4, 3], [3, 2, 3], [10, 5, 4], [16, 4, 3], [22, 1, 4]], b: [[0, 6, 3], [4, 5, 3], [8, 3, 4], [18, 2, 3], [24, 0, 6]],
    parts: { mo: { chords: [[0, m], [0, m], [5, M], [0, m]], dense: 0, lead: 1 }, A: { chords: [[0, m], [3, M], [5, M], [-2, M]], dense: 1, lead: 1 }, B: { chords: [[7, m], [5, M], [3, M], [2, m]], dense: 2, lead: 2 }, nghi: { chords: [[-4, M], [-2, M], [0, m], [0, m]], dense: 0, lead: 0 }, dinh: { chords: [[0, m], [5, M], [-2, M], [3, M]], dense: 3, lead: 2, lift: 12 } } },
  { bpm: 112, key: 52, scale: [0, 1, 4, 5, 7, 8, 10], lead: 'sao', drum: 'tay', top: 76, air: 1600, arp: [0, 7, 12, 13, 12, 7, 4, 7], form: FORM,
    a: [[0, 4, 6], [6, 5, 2], [8, 4, 4], [14, 2, 2], [16, 1, 4], [22, 2, 2], [24, 0, 8]], b: [[0, 7, 4], [4, 6, 2], [6, 5, 2], [8, 4, 7], [18, 5, 3], [24, 4, 7]],
    parts: { mo: { chords: [[0, M], [0, M], [1, M], [0, M]], dense: 0, lead: 1 }, A: { chords: [[0, M], [1, M], [-2, m], [0, M]], dense: 1, lead: 1 }, B: { chords: [[5, m], [3, M], [1, M], [0, M]], dense: 2, lead: 2 }, nghi: { chords: [[-4, M], [-2, m], [1, M], [0, M]], dense: 0, lead: 1 }, dinh: { chords: [[0, M], [5, m], [1, M], [0, M]], dense: 3, lead: 2, lift: 12 } } },
  // Băng: thưa, lạnh, chuông thuỷ tinh cao; trống như tiếng băng nứt
  { bpm: 94, key: 54, scale: [0, 2, 3, 7, 8], lead: 'thuytinh', drum: 'bang', top: 78, air: 2300, arp: [0, 12, 7, 15, 12, 19, 15, 7], form: FORM,
    a: [[0, 0, 6], [8, 3, 4], [12, 4, 4], [16, 3, 8], [26, 2, 5]], b: [[0, 5, 6], [8, 4, 4], [16, 3, 4], [20, 1, 4], [24, 2, 8]],
    parts: { mo: { chords: [[0, m], [-4, M], [0, m], [-4, M]], dense: 0, lead: 1 }, A: { chords: [[0, m], [-4, M], [-7, m], [-5, m]], dense: 1, lead: 1 }, B: { chords: [[3, M], [-2, M], [-4, M], [0, m]], dense: 2, lead: 2 }, nghi: { chords: [[-7, m], [-7, m], [-4, M], [-5, m]], dense: 0, lead: 0 }, dinh: { chords: [[0, m], [3, M], [-4, M], [-2, M]], dense: 3, lead: 2, lift: 12 } } },
  // Sài Gòn Ngập: đàn bầu trở lại nhưng chạy qua điện, nhịp dồn, mưa rơi
  { bpm: 106, key: 55, scale: [0, 2, 5, 7, 9], lead: 'dien', drum: 'mua', top: 67, air: 1100, arp: [0, 7, 12, 14, 19, 14, 12, 7], form: FORM,
    a: [[0, 0, 4], [4, 1, 2], [6, 2, 6], [16, 3, 4], [20, 2, 2], [22, 1, 7]], b: [[0, 4, 4], [4, 5, 3], [8, 4, 4], [12, 3, 3], [16, 2, 5], [24, 0, 8]],
    parts: { mo: { chords: [[0, M], [-3, m], [0, M], [-3, m]], dense: 0, lead: 1 }, A: { chords: [[0, M], [-3, m], [5, M], [-5, M]], dense: 1, lead: 1 }, B: { chords: [[-3, m], [5, M], [0, M], [7, M]], dense: 2, lead: 2 }, nghi: { chords: [[5, M], [5, M], [2, m], [-5, M]], dense: 0, lead: 1 }, dinh: { chords: [[-3, m], [5, M], [0, M], [7, M]], dense: 3, lead: 2, lift: 12 } } },
];

export interface Bar { part: string; root: number; minor: boolean; dense: number; lift: number; notes: { at: number; midi: number; len: number }[]; fill: boolean; cycle: number }

/** Ô nhịp thứ `n` của một bản: đoạn nào, hợp âm gì, nốt giai điệu nào. Hai ô nhịp một câu, vòng lẻ biến tấu. */
export function barAt(S: Song, n: number): Bar {
  const len = S.form.length * 4, cycle = Math.floor(n / len), i = n % len, name = S.form[i >> 2], P = S.parts[name], [d, minor] = P.chords[i % 4];
  const notes: Bar['notes'] = [];
  if (P.lead) {
    const half = i % 2, phrase = (P.lead === 2) !== ((i >> 1) % 2 === 1) ? S.b : S.a, k = S.scale.length;
    // biến tấu: vòng 2 đảo câu lên cao, vòng 3 dịch một bậc, vòng 4 thưa bớt
    const v = (cycle + (i >> 3)) % 4;
    for (const [at, deg, l] of phrase) {
      if (at >> 4 !== half || (v === 3 && at % 8 === 4)) continue;
      const q = deg + (v === 2 ? 1 : 0) + (v === 1 && at % 16 >= 8 ? 2 : 0), o = Math.floor(q / k);
      notes.push({ at: at % 16, midi: S.top + S.scale[((q % k) + k) % k] + 12 * o - (S.top - S.key - 12 * Math.round((S.top - S.key) / 12)), len: l });
    }
  }
  return { part: name, root: S.key + d, minor, dense: P.dense, lift: P.lift ?? 0, notes, fill: i % 4 === 3, cycle };
}
