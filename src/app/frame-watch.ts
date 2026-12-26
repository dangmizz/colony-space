// Theo dõi nhịp vẽ để hạ hoặc nâng mức hình. Không phụ thuộc màn hình nên kiểm được bằng tools/simulate-6.ts.
// Máy yếu: khung giữa chậm hơn 45 khung/giây liền 3 giây thì hạ một mức. Chạy êm 20 giây thì thử nâng lại;
// nâng rồi lại phải hạ thì lần sau chờ lâu gấp ba, cho hình khỏi nhấp nháy giữa hai mức.

export class FrameWatch {
  private frames: number[] = []; private slow = 0; private fast = 0; private wait = 20000; private raised = false;

  /** Gọi mỗi khung. `on` = đang đánh thật; tạm dừng, đọc thẻ thì game cố ý vẽ chậm nên không đo. */
  feed(ms: number, on: boolean, eco: boolean): -1 | 0 | 1 {
    if (!on || ms > 250) { this.frames.length = 0; this.slow = 0; return 0; }
    this.frames.push(ms); if (this.frames.length > 60) this.frames.shift();
    if (this.frames.length < 60) return 0;
    const mid = [...this.frames].sort((a, b) => a - b)[30];
    // Tiết kiệm pin chủ ý vẽ khoảng 30 khung/giây: chỉ coi là yếu khi dưới 24, và không nâng
    this.slow = mid > 1000 / (eco ? 24 : 45) ? this.slow + ms : 0;
    this.fast = !eco && mid < 1000 / 55 ? this.fast + ms : 0;
    if (this.slow >= 3000) { if (this.raised) this.wait *= 3; this.raised = false; this.clear(); return -1; }
    if (this.fast >= this.wait) { this.clear(); return 1; }
    return 0;
  }
  /** Báo là đã nâng thật (đang ở mức cao nhất thì không tính). */
  didRaise() { this.raised = true; }
  private clear() { this.frames.length = 0; this.slow = 0; this.fast = 0; }
}
