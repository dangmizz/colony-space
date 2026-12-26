// Hàng nút dưới màn trận và khung nhìn: số đo gom một chỗ để máy mô phỏng kiểm được "không ô tháp nào nằm dưới nút".
// Không đụng DOM hay PixiJS.

export interface View { LW: number; LH: number; safe: { l: number; t: number; r: number; b: number }; ui: number }

/** Phần bản đồ hiện trên màn hình: cao 487 điểm, rộng ít nhất 860 điểm (lùi máy quay 12% so với bản 1.0.1). */
export const VIEW_H = 487, VIEW_W = 860;
/** Hero, lính và địch thu nhỏ so với ảnh gốc; tháp giữ nguyên. */
export const UNIT_Z = 0.8;

const GAP = 8, BOX = 52, STEP = 58;
/** Chiều cao hàng nút, kể cả thanh máu và mép dưới (đơn vị thiết kế, nhân `ui`). */
export const ROW_H = GAP + 60;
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
    left: v.safe.l + GAP + (slotX(n - 1, groups) + BOX / 2) * v.ui,
    right: items ? v.LW - v.safe.r - GAP + (itemX(items - 1) - BOX / 2) * v.ui : v.LW,
  };
}

/** Hai cụm ở mép trên, tính bằng điểm màn hình: bảng mạng, vàng, đợt (trái) và nút tốc độ, tạm dừng (phải). */
export function topBars(v: View) {
  const k = v.ui, y = v.safe.t + GAP, l = v.safe.l + GAP, r = v.LW - v.safe.r - GAP;
  return [{ x0: l, y0: y, x1: l + 229 * k, y1: y + 41 * k }, { x0: r - 101 * k, y0: y, x1: r, y1: y + 43 * k }];
}
/** Bãi đáp tâm (x, y) điểm màn hình có chạm cụm nào ở mép trên không. */
export const underTop = (v: View, x: number, y: number, sc: number) => topBars(v).some(b => Math.hypot((x - Math.max(b.x0, Math.min(x, b.x1))) / (28 * sc), (y - Math.max(b.y0, Math.min(y, b.y1))) / (19 * sc)) < 1);
