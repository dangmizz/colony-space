// Bảng Cài đặt dùng chung cho màn mở máy và lúc tạm dừng: tiếng, máy, và bốn mục trợ năng.

import { audio } from '../audio/audio';
import { Meta, saveMeta } from '../save/save';
import { C } from './draw';
import type { Overlay } from './overlay';
import { perf } from './perf';
import { settings } from './screen';

/** Chép phần cài đặt mà cảnh vẽ cần đọc từ bản lưu ra. */
export function applySettings(m: Meta) { const s = m.settings; Object.assign(settings, { eco: s.eco, big: s.big, calm: s.calm, still: s.still, marks: s.marks }); }

const ROWS: [keyof Meta['settings'], string][] = [['music', 'Nhạc'], ['sfx', 'Tiếng'], ['big', 'Chữ lớn'], ['marks', 'Ký hiệu thay màu'], ['calm', 'Giảm chớp sáng'], ['still', 'Tắt rung'], ['eco', 'Tiết kiệm pin']];

export function settingsCard(overlay: Overlay, m: Meta, done: () => void) {
  const s = m.settings as unknown as Record<string, boolean>;
  const flip = (k: string) => { s[k] = !s[k]; saveMeta(m); applySettings(m); audio.setMusic(m.settings.music); audio.setSfx(m.settings.sfx); settingsCard(overlay, m, done); };
  overlay.card({
    title: 'Cài đặt', width: 540, cols: 3, text: 'Ký hiệu thay màu: trên đầu địch hiện hình cho giáp (vuông), khiên (tròn), cách điện (lục giác), lạnh, cháy, nứt giáp.',
    buttons: [...ROWS.map(([k, n]) => ({ label: `${n}: ${s[k] ? 'bật' : 'tắt'}`, color: s[k] ? 0x4a3210 : C.panelHi, onTap: () => flip(k) })), { label: `Đo máy: ${perf.on ? 'bật' : 'tắt'}`, color: perf.on ? 0x4a3210 : C.panelHi, onTap: () => perfCard(overlay, () => settingsCard(overlay, m, done)) }, { label: 'Xong', onTap: done }],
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
