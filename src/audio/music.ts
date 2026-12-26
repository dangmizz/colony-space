// Nhạc nền: chín bản phối sẵn ở public/nhac, đã cân âm lượng và nối sẵn chỗ lặp.
// Chỉ giữ bản đang phát (và bản của vùng khi boss ra) trong bộ nhớ: mỗi bản giải nén khoảng 25 MB.

export type Track = 'menu' | 'bando' | 'muoi' | 'nam' | 'cat' | 'bang' | 'ngap' | 'boss' | 'ket';
/** Đoạn lặp của từng bản, tính bằng giây: phát tới mốc sau thì quay về mốc trước. */
const LOOP: Record<Track, [number, number]> = {
  menu: [0.0, 71.0],
  bando: [8.2347, 60.4092],
  muoi: [3.968, 73.3508],
  nam: [6.528, 51.7455],
  cat: [8.064, 54.0899],
  bang: [6.2293, 53.5532],
  ngap: [10.0693, 58.718],
  boss: [3.456, 58.1397],
  ket: [0.0, 61.0],
};
/** Muối, Nấm, Cát, Băng, Ngập. */
export const REGIONS: Track[] = ['muoi', 'nam', 'cat', 'bang', 'ngap'];

export class Music {
  private bufs = new Map<Track, Promise<AudioBuffer>>();
  private want: Track | null = null;
  private now: { name: Track; src: AudioBufferSourceNode; g: GainNode } | null = null;
  constructor(private ctx: AudioContext, private out: AudioNode) {}

  private load(name: Track) {
    let p = this.bufs.get(name);
    if (!p) {
      p = fetch(`${import.meta.env.BASE_URL}nhac/${name}.m4a`).then(r => { if (!r.ok) throw new Error(`nhạc ${name}: ${r.status}`); return r.arrayBuffer(); }).then(b => this.ctx.decodeAudioData(b));
      this.bufs.set(name, p);
      p.catch(() => this.bufs.delete(name)); // tải hụt thì lần sau thử lại
    }
    return p;
  }

  /** Chuyển sang bản `name` (null: im). Đang phát đúng bản đó thì để yên; `keep` là bản sắp cần lại, chưa bỏ khỏi bộ nhớ. */
  async play(name: Track | null, keep?: Track) {
    if (name === this.want) return;
    this.want = name;
    if (!name) { this.fade(0.8); this.trim(keep); return; }
    let buf: AudioBuffer;
    try { buf = await this.load(name); } catch (e) { console.warn(e); if (this.want === name) { this.fade(0.8); this.want = null; } return; }
    if (this.want !== name || this.now?.name === name) { this.trim(keep); return; } // đã đổi ý trong lúc tải, hoặc lượt gọi khác đã phát rồi
    this.fade(1.4);
    const t = this.ctx.currentTime, src = this.ctx.createBufferSource(), g = this.ctx.createGain();
    src.buffer = buf; src.loop = true; [src.loopStart, src.loopEnd] = LOOP[name];
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 0.9);
    src.connect(g).connect(this.out); src.start(t);
    this.now = { name, src, g };
    this.trim(keep);
  }

  private fade(sec: number) {
    const n = this.now; if (!n) return;
    this.now = null;
    const t = this.ctx.currentTime;
    n.g.gain.cancelScheduledValues(t); n.g.gain.setTargetAtTime(0, t, sec / 4);
    n.src.stop(t + sec * 1.5); n.src.onended = () => n.g.disconnect();
  }
  private trim(keep?: Track) { for (const k of this.bufs.keys()) if (k !== this.want && k !== keep) this.bufs.delete(k); }
}
