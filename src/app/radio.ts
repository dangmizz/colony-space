// Lời bộ đàm trong trận: một dòng nhỏ dưới mép trên, trận vẫn chạy, không nhận chạm.
// Mỗi nhóm lời gắn với một mốc (story.json: levels.<màn>.radio) và chỉ nói một lần; xem battle.ts `say`.

import { Container, Graphics } from 'pixi.js';
import { cut } from '../art/icons';
import { Art } from '../art/registry';
import { audio } from '../audio/audio';
import { C, plain } from './draw';
import type { Line } from './overlay';
import story from '../data/story.json';

const PEOPLE = story.speakers as Record<string, { name: string; portrait?: string }>;
export const speakerName = (who: string) => PEOPLE[who]?.name ?? who;
/** Màu tên người nói. Loa cột điện để màu xám: chưa cho biết đó là ai. */
export const speakerColor = (who: string) => (who === 'vy' ? C.laser : who === 'tq' ? C.red : who === 'loa' ? C.muted : C.gold);
/** Chân dung; ai chưa có hình thì hiện biểu tượng loa hoặc bộ đàm. */
export function speakerFace(who: string, size: number): Container {
  const p = PEOPLE[who]?.portrait, line = who === 'vy' ? C.laser : who === 'tq' ? C.red : C.accent;
  if (p) return Art.portrait('hero.' + p, size, line);
  return Art.badge(who === 'loa' ? 'loa' : 'radio', size, C.line);
}

/** Chờ quá lâu thì bỏ: lời về một chuyện đã qua chỉ làm rối. */
const STALE = 30;

export class Radio {
  readonly root = new Container();
  private queue: { line: Line; at: number; keep: boolean }[] = [];
  private left = 0; private t = 0; private clock = 0;

  /** maxW: bề rộng còn trống, đơn vị thiết kế; tên dài hoặc máy hẹp thì lời xuống dòng sớm hơn. */
  constructor(private maxW: () => number = () => 560) { this.root.visible = false; }

  /** keep: lời cốt truyện, chờ lâu cũng không bỏ. */
  say(lines: Line[], keep = false) { for (const line of lines) this.queue.push({ line, at: this.clock, keep }); }
  clear() { this.queue.length = 0; this.left = 0; this.root.visible = false; }

  /** hold: đang có chữ lớn giữa màn hình thì chờ cho nó tắt. */
  update(dt: number, hold: boolean) {
    this.clock += dt;
    if (this.left > 0) {
      this.left -= dt; this.t += dt;
      this.root.alpha = Math.min(1, this.t * 8, Math.max(0, this.left * 6));
      if (this.left <= 0) this.root.visible = false;
      return;
    }
    if (hold) return;
    let q = this.queue.shift();
    while (q && !q.keep && this.clock - q.at > STALE) q = this.queue.shift();
    if (q) this.show(q.line);
  }

  private show(line: Line) {
    this.root.removeChildren().forEach(c => c.destroy({ children: true }));
    const name = plain(speakerName(line.who), 12, speakerColor(line.who), { fontWeight: '700' }), text = plain(line.text, 13, C.armor, { wordWrap: true, wordWrapWidth: Math.max(160, Math.min(400, this.maxW() - name.width - 74)) }), face = speakerFace(line.who, 24);
    name.anchor.set(0, 0.5); text.anchor.set(0, 0.5);
    const w = 40 + name.width + 8 + text.width + 14, h = Math.max(28, text.height + 8), x = -w / 2;
    face.position.set(x + 19, 0); name.position.set(x + 38, 0); text.position.set(x + 38 + name.width + 8, 0);
    this.root.addChild(new Graphics().poly(cut(w, h, 7)).fill({ color: 0x1c1b1e, alpha: 0.88 }).stroke({ width: 1.5, color: C.line }), face, name, text);
    this.root.visible = true; this.root.alpha = 0; this.t = 0;
    this.left = Math.max(1.8, line.text.length / 15) + 0.3;
    audio.play('tap', 0.4);
  }
}
