// Bảng màu Phase 1. Màu gốc theo Master Plan; mỗi màu thêm một sắc sáng (Hi) và một sắc tối (Lo) để tạo khối 3/4.
// Luật: phe ta trắng + cam; địch không bao giờ dùng hai màu đó.

export const P = {
  ink: 0x1b2430,

  sand: 0xe9c083, sandHi: 0xf5dcaa, sandLo: 0xd3a466, sandDeep: 0xb4864f,
  salt: 0xffffff, saltShade: 0xd9e6ec, saltLo: 0xb7c9d2,
  brine: 0x2fa7a0, brineHi: 0x86ddd2, brineLo: 0x1f7f7b,

  armor: 0xf3f6f4, armorShade: 0xcdd7da, armorLo: 0x9eadb3,
  accent: 0xf0562b, accentHi: 0xff8c5e, accentLo: 0xc23d18,
  visor: 0x2fa7a0, visorHi: 0xb4f3ea, energy: 0x5fe3d6,

  steel: 0x3a4350, steelHi: 0x5d6878, steelLo: 0x252c35,

  robot: 0x7d3a63, robotHi: 0xa4588a, robotLo: 0x592548, rust: 0x6a3340, eye: 0xff3344, eyeHi: 0xffc2c8,
  bio: 0x9ccc2e,
  leaf: 0x58b93a, leafHi: 0x9ee35b, leafLo: 0x3a8a2a,

  asphalt: 0x77707a, asphaltHi: 0x8d8690, asphaltLo: 0x5d5760, paint: 0xf4d36e,
  concrete: 0xc2bcaf, concreteHi: 0xdfd9cc, concreteLo: 0x9a9385,

  heat: 0xff4a1a, flash: 0xfff1a8, tracer: 0xffa23a,
};

export type Stroke = { width: number; color: number; join: 'round'; cap: 'round'; alpha?: number };
export const ink = (width = 2.5, alpha = 1): Stroke => ({ width, color: P.ink, join: 'round', cap: 'round', alpha });

/** Số ngẫu nhiên có hạt giống, để trang trí bản đồ lần nào cũng giống nhau. */
export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
