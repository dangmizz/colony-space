// Bảng Cài đặt dùng chung cho màn mở máy và lúc tạm dừng: tiếng ở ngoài, hiển thị (trợ năng, pin, đo máy) nằm trong một mục.
// Màn mở máy thêm mục Bản lưu và Mời bạn chơi qua `more`.

import { audio } from '../audio/audio';
import { Meta, saveMeta } from '../save/save';
import { C } from './draw';
import type { CardButton, Overlay } from './overlay';
import { perf } from './perf';
import { settings } from './screen';

/** Chép phần cài đặt mà cảnh vẽ cần đọc từ bản lưu ra. */
export function applySettings(m: Meta) { const s = m.settings; Object.assign(settings, { eco: s.eco, big: s.big, calm: s.calm, still: s.still, marks: s.marks }); }

type Row = [keyof Meta['settings'], string];
const SOUND: Row[] = [['music', 'Nhạc'], ['sfx', 'Tiếng']], VIEW: Row[] = [['big', 'Chữ lớn'], ['marks', 'Ký hiệu thay màu'], ['calm', 'Giảm chớp sáng'], ['still', 'Tắt rung'], ['eco', 'Tiết kiệm pin']];

function toggles(rows: Row[], m: Meta, again: () => void): CardButton[] {
  const s = m.settings as unknown as Record<string, boolean>;
  return rows.map(([k, n]) => ({ label: `${n}: ${s[k] ? 'bật' : 'tắt'}`, color: s[k] ? 0x4a3210 : C.panelHi, onTap: () => { s[k] = !s[k]; saveMeta(m); useSettings(m); again(); } }));
}
/** Áp mọi cài đặt trong bản lưu vào cảnh vẽ và âm thanh. */
export function useSettings(m: Meta) { applySettings(m); audio.setMusic(m.settings.music); audio.setSfx(m.settings.sfx); }

export function settingsCard(overlay: Overlay, m: Meta, done: () => void, more: CardButton[] = []) {
  const again = () => settingsCard(overlay, m, done, more);
  overlay.card({
    title: 'Cài đặt', text: '', cols: 2,
    buttons: [...toggles(SOUND, m, again), { label: 'Hiển thị', color: C.panelHi, onTap: () => viewCard(overlay, m, again) }, ...more, { label: 'Xong', onTap: done }],
  });
}
function viewCard(overlay: Overlay, m: Meta, back: () => void) {
  const again = () => viewCard(overlay, m, back);
  overlay.card({
    title: 'Hiển thị', width: 540, cols: 3, text: 'Ký hiệu thay màu: trên đầu địch hiện hình cho giáp (vuông), khiên (tròn), cách điện (lục giác), lạnh, cháy, nứt giáp.',
    buttons: [...toggles(VIEW, m, again), { label: `Đo máy: ${perf.on ? 'bật' : 'tắt'}`, color: perf.on ? 0x4a3210 : C.panelHi, onTap: () => perfCard(overlay, again) }, { label: 'Xong', onTap: back }],
  });
}

/** Đo máy: bật, chơi một trận, rồi chụp màn hình bảng kết quả. */
function perfCard(overlay: Overlay, back: () => void) {
  const has = perf.last;
  overlay.card({
    title: has ? 'Kết quả đo máy' : 'Đo máy', width: has ? 580 : 440,
    text: has ? perf.report() : 'Bật lên rồi chơi một trận đông địch. Xong trận, quay lại đây chụp màn hình bảng kết quả. Số đo chỉ nằm trên máy này.',
    buttons: [{ label: perf.on ? 'Tắt đo' : 'Bật đo', color: perf.on ? C.panelHi : C.accent, onTap: () => { perf.flip(); perfCard(overlay, back); } }, { label: 'Xong', color: perf.on ? C.accent : C.panelHi, onTap: back }], cols: 2,
  });
}
