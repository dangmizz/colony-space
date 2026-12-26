// Hàng nút dưới màn trận và khung nhìn: số đo gom một chỗ để máy mô phỏng kiểm được "không ô tháp nào nằm dưới nút".
// Không đụng DOM hay PixiJS.

export interface View { LW: number; LH: number; safe: { l: number; t: number; r: number; b: number }; ui: number }

/** Phần bản đồ hiện trên màn hình: cao 487 điểm, rộng ít nhất 860 điểm (lùi máy quay 12% so với bản 1.0.1). */
export const VIEW_H = 487, VIEW_W = 860;
/** Hero, lính và địch thu nhỏ so với ảnh gốc; tháp thu nhỏ kém hơn một chút. */
export const UNIT_Z = 0.8, TOWER_K = 0.85;
/** Cụm nút trong trận nhỏ hơn giao diện chung, cho bản đồ thoáng. */
export const HUD_Z = 0.8;

const GAP = 8, BOX = 52, STEP = 58;
/** Chiều cao hàng nút, kể cả thanh máu và mép dưới (đơn vị thiết kế, nhân `ui`). */
export const ROW_H = (GAP + 60) * HUD_Z;
/** Tâm nút thứ i từ mép trái; `group` là số khe cách đã qua (hero | tuyệt chiêu | Thả Dù). */
export const slotX = (i: number, group = 0) => BOX / 2 + 2 + i * STEP + group * 6;
export const ROW_Y = -34;
export const itemX = (i: number) => -BOX / 2 - i * STEP;

/** Vạch Home của iPhone cầm ngang chỉ mảnh và nằm giữa: hàng nút nhích lên một phần, không chừa cả lề. */
export const rowLift = (b: number) => b * 0.25;

export function baseScale(v: { LW: number; LH: number }, world: { width: number }) {
  return Math.min(v.LW / (world.width * VIEW_W / 800), v.LH / VIEW_H);
}

/** Hai vùng nút đáy màn hình, tính bằng điểm màn hình: trái (hero, tuyệt chiêu, Thả Dù) và phải (vật phẩm). */
export function strips(v: View, heroes: number, ults: boolean, items: number) {
  const n = heroes * (ults ? 2 : 1) + 1, groups = ults ? 2 : 1, top = v.LH - rowLift(v.safe.b) - ROW_H * v.ui;
  return {
    top,
    left: v.safe.l + GAP + (slotX(n - 1, groups) + BOX / 2) * v.ui * HUD_Z,
    right: items ? v.LW - v.safe.r - GAP + (itemX(items - 1) - BOX / 2) * v.ui * HUD_Z : v.LW,
  };
}

/** Hai cụm ở mép trên, tính bằng điểm màn hình: bảng mạng, vàng, đợt (trái) và nút tốc độ, tạm dừng (phải). */
export function topBars(v: View) {
  const k = v.ui * HUD_Z, y = v.safe.t + GAP, l = v.safe.l + GAP, r = v.LW - v.safe.r - GAP;
  return [{ x0: l, y0: y, x1: l + 229 * k, y1: y + 41 * k }, { x0: r - 101 * k, y0: y, x1: r, y1: y + 43 * k }];
}
/** Bãi đáp tâm (x, y) điểm màn hình có chạm cụm nào ở mép trên không. */
export const underTop = (v: View, x: number, y: number, sc: number) => topBars(v).some(b => Math.hypot((x - Math.max(b.x0, Math.min(x, b.x1))) / (28 * sc), (y - Math.max(b.y0, Math.min(y, b.y1))) / (19 * sc)) < 1);

/** Nút cờ gọi đợt: nửa bề rộng kể cả vòng đếm giờ, điểm màn hình. */
export const FLAG_R = 22;
type P2 = { x: number; y: number };
/**
 * Chỗ đặt nút cờ của từng lối, toạ độ bản đồ, máy quay chưa phóng: sát mép màn hình nơi địch bước vào,
 * nhích ít nhất có thể để không đè cụm nút, bãi đáp (kể cả thân tháp) và cờ khác. Các lối chung cửa vào thì chung cờ.
 */
export function flagSpots(v: View, world: { width: number; height: number }, paths: { length: number; at(d: number): P2 }[], pads: P2[], heroes: number, ults: boolean, items: number, guest = false): P2[] {
  const sc = baseScale(v, world), ox = v.LW / 2 - world.width / 2 * sc, oy = v.LH / 2 - world.height / 2 * sc, R = FLAG_R + 2;
  const st = strips(v, heroes, ults, items), [a, b] = topBars(v), l = v.safe.l + R + 2, r = v.LW - v.safe.r - R - 2, t = v.safe.t + R + 2, d = v.LH - rowLift(v.safe.b) - R - 2;
  const boxes = [a, b, { x0: a.x1, y0: a.y0, x1: b.x0, y1: a.y0 + 26 * v.ui }, { x0: 0, y0: st.top, x1: st.left, y1: v.LH }];
  if (items) boxes.push({ x0: st.right, y0: st.top, x1: v.LW, y1: v.LH });
  if (guest) boxes.push({ x0: a.x0, y0: a.y0, x1: a.x0 + 116 * v.ui * HUD_Z, y1: a.y0 + 108 * v.ui * HUD_Z });
  for (const p of pads) { const x = ox + p.x * sc, y = oy + p.y * sc; boxes.push({ x0: x - 17 * sc, y0: y - 58 * sc, x1: x + 17 * sc, y1: y }); }
  const free = (x: number, y: number, other: P2[]) => x >= l && x <= r && y >= t && y <= d
    && boxes.every(o => Math.hypot(x - Math.max(o.x0, Math.min(x, o.x1)), y - Math.max(o.y0, Math.min(y, o.y1))) >= R)
    && pads.every(p => Math.hypot((ox + p.x * sc - x) / (28 * sc + R), (oy + p.y * sc - y) / (19 * sc + R)) >= 1)
    && other.every(o => Math.hypot(o.x - x, o.y - y) >= R * 2);
  const doors: P2[] = [], out: P2[] = [];
  for (const p of paths) {
    let e = { x: 0, y: 0 };
    for (let s = 0; s < p.length; s += 4) { const q = p.at(s); e = { x: ox + q.x * sc, y: oy + q.y * sc }; if (e.x >= l && e.x <= r && e.y >= v.safe.t + 6 && e.y <= v.LH - 6) break; }
    const same = doors.findIndex(o => Math.hypot(o.x - e.x, o.y - e.y) < 30); doors.push(e);
    if (same >= 0) { out.push(out[same]); continue; }
    let at = { x: Math.max(l, Math.min(r, e.x)), y: Math.max(t, Math.min(d, e.y)) };
    find: for (let far = 0; far <= 260; far += 4) for (let i = 0; i < (far ? 24 : 1); i++) { const x = e.x + Math.cos(i * Math.PI / 12) * far, y = e.y + Math.sin(i * Math.PI / 12) * far; if (free(x, y, out)) { at = { x, y }; break find; } }
    out.push(at);
  }
  return out.map(p => ({ x: (p.x - ox) / sc, y: (p.y - oy) / sc }));
}
