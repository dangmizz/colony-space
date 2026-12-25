// Quy ước giữa game và bộ hình. Game chỉ nói chuyện với hình qua các kiểu này,
// nên thay cách vẽ (mã, ảnh sprite, hoạt hình xương) không phải sửa phần game.
//
// Muốn thay một hình: viết một lớp mới theo đúng kiểu ở đây rồi đổi một dòng trong registry.ts.
// Số đo (chiều cao, điểm neo, nhịp đòn) nằm ở src/data/art.json.

import type { Container } from 'pixi.js';

/** Nhân vật có chân: hero, lính, địch. Gốc toạ độ = điểm chạm đất giữa chân. */
export interface ActorArt {
  readonly root: Container;
  /** 1 = quay phải, -1 = quay trái. */
  facing: number;
  /** Đang di chuyển: chạy hoạt hình đi. */
  moving: boolean;
  /** Bắt đầu một đòn đánh hoặc phát bắn. */
  attack(): void;
  /** Nháy khi trúng đòn. */
  hit(): void;
  /** Đang bị làm lạnh. */
  setCold(on: boolean): void;
  update(dt: number): void;
}

/** Tháp. Gốc toạ độ = tâm ô tháp. */
export interface TowerArt {
  readonly root: Container;
  /** Góc nhắm (radian) trên mặt đất. */
  aim: number;
  /** Bắn một phát; trả về điểm đầu nòng trong hệ toạ độ của root. */
  fire(): { x: number; y: number };
  update(dt: number): void;
}

/** Hiệu ứng tự chạy rồi tự hết (mảnh vỡ, nổ...). update trả về false khi xong. */
export interface FxArt {
  readonly root: Container;
  update(dt: number): boolean;
}

/** Nền bản đồ của một màn. */
export interface MapArt {
  readonly root: Container;
  /** Lớp phía trên nhân vật (tán cây, mép cầu...), có thể rỗng. */
  readonly over: Container;
  /** Bật cột tín hiệu ở trạm khi thắng. */
  lightBeacon(): void;
  /** Vị trí xà lan (0 hoặc 1), cho màn có ô tháp di động. */
  setBarge?(state: number, instant?: boolean): void;
  /** Vị trí hiện tại của xà lan (đang trôi), để tháp trên xà lan đi theo. */
  bargePos?(): { x: number; y: number };
  /** Chạm vào chi tiết sống trên bản đồ; true nếu có chi tiết ở đó. */
  tap?(x: number, y: number): boolean;
  update(dt: number): void;
}
