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
  /** Quay về phía (dx, dy) để đánh hoặc bắn; hình nào không có thì chỉ theo facing. */
  look?(dx: number, dy: number): void;
  /** Boss: phần đã lấy đà của cú gặt (0..1) và có đang kẹt lưỡi không. */
  setBoss?(windup: number, jammed: boolean): void;
  /** Đầu nòng, so với chân. */
  muzzle?(): { x: number; y: number };
  /** 1 hoặc -1: ảnh đang vẽ có lật gương không. */
  readonly flipX?: 1 | -1;
  update(dt: number): void;
}

/** Tháp. Gốc toạ độ = tâm ô tháp. */
export interface TowerArt {
  readonly root: Container;
  /** Góc nhắm (radian) trên mặt đất. */
  aim: number;
  /** Bắn một phát; trả về điểm đầu nòng trong hệ toạ độ của root. at: đích so với root, sau `flight` giây thì trúng. */
  fire(at?: { x: number; y: number }, flight?: number): { x: number; y: number };
  /** Đầu nòng, so với root (tháp chiếu tia liên tục). */
  muzzle?(i?: number): { x: number; y: number };
  /** Dạng cấp 4 của Tháp Drone: số drone (kỹ năng có thể thêm). */
  setForm?(drones: number): void;
  /** Tháp Drone: con thứ `i` thả một quả vào `at`, trúng sau `flight` giây; quả cuối thì về. */
  bomb?(i: number, at: { x: number; y: number }, flight: number, last: boolean): void;
  /** Cả đội drone về sớm. */
  home?(): void;
  /** Có địch trong tầm. */
  tracking?: boolean;
  /** Phần bay phía trên mọi thứ (drone); cảnh trận đặt vào lớp trên, cùng gốc với root. */
  readonly air?: Container;
  /** Chạy cảnh rơi xuống trong `seconds` giây. */
  drop?(seconds: number): void;
  /** form: dạng cấp 4 ('a' hoặc 'b'). */
  upgrade?(level: number, form?: string): void;
  sell?(): void;
  /** Đã tháo xong, bỏ được. */
  readonly gone?: boolean;
  /** Mở cửa cho lính ra. */
  open?(): void;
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
  /** Vật đứng trên sân, xếp trước sau với nhân vật theo y. */
  readonly standing?: { view: Container; y: number }[];
  /** Bật cột tín hiệu ở trạm khi thắng. */
  lightBeacon(): void;
  /** Đặt xà lan theo luật chơi mỗi khung hình (màn có ô tháp di động): vị trí, hướng dòng kênh, đang trôi về đâu. */
  setBarge?(at: { x: number; y: number; dir: number; go: number }, instant?: boolean): void;
  /** Vị trí hiện tại của xà lan (đang trôi), để tháp trên xà lan đi theo. */
  bargePos?(): { x: number; y: number };
  /** Tuabin gãy: quay và quét. ready: phần đã hồi (1 = dùng được). */
  spinTurbine?(): void;
  setTurbine?(ready: number): void;
  /** Chạm vào chi tiết sống trên bản đồ; true nếu có chi tiết ở đó. */
  tap?(x: number, y: number): boolean;
  update(dt: number): void;
}
