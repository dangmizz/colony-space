// Bản mới tải xong thì nằm chờ, không thay kho ảnh khi trận đang mở. Về màn mở máy hoặc bản đồ mới hỏi người chơi.
// Bỏ qua cũng được: đóng hẳn game rồi mở lại là trình duyệt tự dùng bản mới.

import { C } from './draw';
import type { Overlay } from './overlay';

class Updates {
  private reg: ServiceWorkerRegistration | null = null;
  private asked = false; private at = Date.now();

  watch(reg: ServiceWorkerRegistration) {
    if (this.reg) return;
    this.reg = reg;
    // lần cài đầu tiên cũng đổi người điều khiển, nhưng lúc đó trang đang chạy đúng bản rồi
    let had = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) location.reload(); had = true; });
  }
  /** Game để mở nhiều ngày thì trình duyệt không tự xem có bản mới: hỏi lại, thưa nhất nửa giờ một lần. */
  check() { if (this.reg && Date.now() - this.at > 1800000) { this.at = Date.now(); this.reg.update().catch(() => {}); } }

  offer(overlay: Overlay) {
    const w = this.reg?.waiting;
    if (!w || this.asked || overlay.active) return;
    this.asked = true;
    overlay.card({
      title: 'Có bản mới', text: 'Đã tải xong. Cập nhật mất vài giây, tiến trình giữ nguyên.',
      buttons: [{ label: 'Cập nhật', onTap: () => { overlay.close(); w.postMessage('dung-ban-moi'); } }, { label: 'Để sau', color: C.panelHi, onTap: () => overlay.close() }], cols: 2,
    });
  }
}
export const updates = new Updates();
