// Đọc các tấm ảnh do `npm run anh` đóng gói: public/art/<tên>.webp + <tên>.json.
// Khung ghi [x, y, rộng, cao, neo x, neo y] theo điểm ảnh; đổi sang điểm bản đồ bằng `px`.

import { Assets, Container, Rectangle, Sprite, Texture } from 'pixi.js';

type Frame = [number, number, number, number, number, number];
export interface HeadMeta { goc: number; nong: [number, number][] }
export interface TowerMeta { pivot: [number, number]; dau: Record<string, HeadMeta> }

export class Atlas {
  private cache = new Map<string, Texture>();
  constructor(private sheet: Texture, readonly meta: any) {}
  get image() { return this.sheet; }
  tex(name: string): Texture {
    let t = this.cache.get(name);
    if (!t) {
      const f = this.meta.frames[name] as Frame | undefined;
      if (!f) throw new Error(`Thiếu khung hình "${name}"`);
      t = new Texture({ source: this.sheet.source, frame: new Rectangle(f[0], f[1], f[2], f[3]) });
      this.cache.set(name, t);
    }
    return t;
  }
  /** Gắn khung vào sprite, đúng neo và đúng cỡ điểm bản đồ. half = khung xuất nửa cỡ. */
  set(s: Sprite, name: string, half = false) {
    const f = this.meta.frames[name] as Frame;
    s.texture = this.tex(name);
    s.anchor.set(f[4] / f[2], f[5] / f[3]);
    s.scale.set((half ? 2 : 1) / this.meta.px);
  }
  sprite(name: string, half = false, parent?: Container): Sprite {
    const s = new Sprite();
    this.set(s, name, half);
    parent?.addChild(s);
    return s;
  }
}

const atlases = new Map<string, Atlas>();
const url = (f: string) => `${import.meta.env.BASE_URL}art/${f}`;

/** Mạng chập chờn: tải hụt thì thử lại hai lần rồi mới chịu thua. */
async function again<T>(f: () => Promise<T>): Promise<T> {
  for (const ms of [400, 1500]) { try { return await f(); } catch { await new Promise(r => setTimeout(r, ms)); } }
  return f();
}

/** Ảnh có mipmap: thu nhỏ trên điện thoại không bị răng cưa. */
export const loadTexture = (f: string): Promise<Texture> => again(() => Assets.load({ src: url(f), data: { autoGenerateMipmaps: true, scaleMode: 'linear' } }));

/** Trả lại bộ nhớ của một ảnh trọn khổ (cả bản giải nén lẫn bản trên card đồ hoạ). */
export const dropTexture = (f: string) => Assets.unload(url(f)).catch(() => {});

export async function loadAtlas(name: string): Promise<Atlas> {
  const have = atlases.get(name);
  if (have) return have;
  const [t, meta] = await Promise.all([loadTexture(`${name}.webp`), again(async () => { const r = await fetch(url(`${name}.json`)); if (!r.ok) throw new Error(`Không tải được ${name}.json (${r.status})`); return r.json(); })]);
  const a = new Atlas(t, meta);
  atlases.set(name, a);
  return a;
}

export function atlas(name: string): Atlas {
  const a = atlases.get(name);
  if (!a) throw new Error(`Chưa nạp ảnh "${name}"`);
  return a;
}
/** Trả lại bộ nhớ của một tấm ghép. Chỉ gọi khi không còn hình nào của nó trên sân. */
export function dropAtlas(name: string) { atlases.delete(name); return dropTexture(`${name}.webp`); }
export const loadedAtlases = () => [...atlases.keys()];
export const hasAtlas = (name: string) => atlases.has(name);
