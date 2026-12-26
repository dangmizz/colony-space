// Tiếng trong trận tự tổng hợp bằng Web Audio; mỗi nhóm sát thương và mỗi Phản Ứng có tiếng riêng.
// Nhạc nền là các bản phối sẵn, phát ở music.ts: tệp này chỉ chọn bản theo cảnh, vùng và boss.
// iPhone chỉ cho phát tiếng sau lần chạm đầu: gọi unlock() trong nút Đổ bộ.

import { Music, REGIONS, Track } from './music';

type SfxName =
  | 'mg' | 'drone' | 'boom' | 'frost' | 'laser' | 'bash' | 'robotDie' | 'build' | 'land' | 'tap' | 'wave'
  | 'leak' | 'star' | 'shatter' | 'drop' | 'win' | 'lose' | 'upgrade' | 'sell' | 'barge' | 'coin' | 'card' | 'stamp'
  | 'beam' | 'turbine' | 'reapWarn' | 'reap' | 'jam' | 'salt'
  | 'zap' | 'bolt' | 'wave2' | 'hum' | 'overload' | 'splat' | 'ward' | 'bark' | 'wind' | 'lamp' | 'saber' | 'bell' | 'train';

const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

export type MusicMode = 'off' | 'menu' | 'map' | 'battle' | 'ending';

export class GameAudio {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfxBus!: GainNode;
  private musicBus!: GainNode;
  private swell!: GainNode;
  private player!: Music;
  private noise!: AudioBuffer;
  private last = new Map<string, number>();
  private musicOn = true;
  private sfxOn = true;
  private mode: MusicMode = 'off';
  private region: Track = REGIONS[0];
  private boss = false;

  unlock() {
    if (this.ctx) { if (this.ctx.state !== 'running') this.ctx.resume(); return; }
    const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!AC) return;
    const ctx: AudioContext = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain(); this.master.gain.value = 0.8;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    this.master.connect(comp).connect(ctx.destination);
    this.sfxBus = ctx.createGain(); this.sfxBus.gain.value = this.sfxOn ? 0.9 : 0; this.sfxBus.connect(this.master);
    this.musicBus = ctx.createGain(); this.musicBus.gain.value = this.musicOn ? 0.45 : 0; this.musicBus.connect(this.master);
    this.swell = ctx.createGain(); this.swell.connect(this.musicBus);
    this.player = new Music(ctx, this.swell);
    const len = ctx.sampleRate;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.sync();
  }

  setMusic(on: boolean) { this.musicOn = on; if (this.ctx) this.musicBus.gain.setTargetAtTime(on ? 0.45 : 0, this.ctx.currentTime, 0.1); this.sync(); }
  setSfx(on: boolean) { this.sfxOn = on; if (this.ctx) this.sfxBus.gain.setTargetAtTime(on ? 0.9 : 0, this.ctx.currentTime, 0.05); }
  /** Tạm tắt hết khi ứng dụng bị ẩn. */
  suspend(on: boolean) { if (!this.ctx) return; if (on) this.ctx.suspend(); else this.ctx.resume(); }

  /** Vùng đang chơi (chương 1–5). */
  setRegion(chapter: number) { this.region = REGIONS[Math.min(REGIONS.length, Math.max(1, chapter)) - 1]; this.boss = false; this.sync(); }
  /** Boss trên sân: chuyển sang bản nhạc boss, hạ xong thì về nhạc của vùng. */
  setBoss(on: boolean) { this.boss = on; this.sync(); }
  music(mode: MusicMode) { this.mode = mode; this.setIntensity(0); this.sync(); }

  /** Chọn bản nhạc hợp với lúc này. Tắt nhạc thì không tải. */
  private sync() {
    if (!this.ctx) return;
    const battle = this.mode === 'battle';
    const name: Track | null = !this.musicOn || this.mode === 'off' ? null : battle ? (this.boss ? 'boss' : this.region) : this.mode === 'menu' ? 'menu' : this.mode === 'map' ? 'bando' : 'ket';
    void this.player.play(name, battle ? this.region : undefined);
  }
  /** 0..1: độ căng của trận (số địch trên bản đồ). Sân vắng thì nhạc nhỏ bớt. */
  setIntensity(k: number) {
    if (!this.ctx) return;
    const v = this.mode !== 'battle' || this.boss ? 1 : 0.72 + 0.28 * Math.min(1, Math.max(0, k) * 1.6);
    this.swell.gain.setTargetAtTime(v, this.ctx.currentTime, 1.2);
  }

  play(name: SfxName, vol = 1) {
    const ctx = this.ctx;
    if (!ctx || !this.sfxOn) return;
    // giới hạn số lần mỗi giây cho tiếng lặp dày (súng máy nhiều tháp cùng bắn)
    const minGap: Partial<Record<SfxName, number>> = { mg: 0.06, frost: 0.08, robotDie: 0.05, coin: 0.05, laser: 0.05, bash: 0.06, boom: 0.07, zap: 0.07, hum: 0.16, wave2: 0.09, splat: 0.05, bolt: 0.08, bark: 0.2, ward: 0.2 };
    const now = ctx.currentTime;
    const gap = minGap[name] ?? 0.02;
    if (now - (this.last.get(name) ?? -1) < gap) return;
    this.last.set(name, now);
    const t = now + 0.005;
    switch (name) {
      case 'mg': this.noiseHit(t, 0.05, 2400, 'bandpass', 0.35 * vol, 1.5); this.tone(t, 'square', 160, 90, 0.04, 0.08 * vol); break;
      case 'drone': this.tone(t, 'sawtooth', 210, 330, 0.3, 0.12 * vol); this.noiseHit(t, 0.25, 1400, 'bandpass', 0.12 * vol); break;
      case 'boom': this.tone(t, 'sine', 90, 30, 0.5, 0.8 * vol); this.noiseHit(t, 0.45, 900, 'lowpass', 0.6 * vol); break;
      case 'frost': this.tone(t, 'triangle', 1800, 2700, 0.12, 0.12 * vol); this.tone(t + 0.03, 'sine', 3200, 3000, 0.15, 0.06 * vol); break;
      case 'laser': this.tone(t, 'sawtooth', 1400, 260, 0.14, 0.12 * vol, 3000); break;
      case 'bash': this.noiseHit(t, 0.08, 500, 'lowpass', 0.6 * vol); this.tone(t, 'triangle', 620, 580, 0.12, 0.1 * vol); break;
      case 'robotDie':
        for (let i = 0; i < 3; i++) this.tone(t + i * 0.035, 'square', 500 + Math.random() * 900, 300, 0.05, 0.07 * vol, 2500);
        this.noiseHit(t, 0.12, 1800, 'bandpass', 0.25 * vol);
        break;
      case 'build': this.noiseSweep(t, 0.42, 300, 3000, 0.25 * vol); break;
      case 'land': this.tone(t, 'sine', 110, 35, 0.35, 0.9 * vol); this.noiseHit(t, 0.25, 600, 'lowpass', 0.5 * vol); this.tone(t + 0.02, 'triangle', 820, 800, 0.2, 0.06 * vol); break;
      case 'tap': this.tone(t, 'sine', 900, 1100, 0.04, 0.12 * vol); break;
      case 'card': this.tone(t, 'sine', 660, 660, 0.08, 0.12 * vol); this.tone(t + 0.08, 'sine', 990, 990, 0.12, 0.1 * vol); break;
      case 'wave':
        this.tone(t, 'sawtooth', midi(45), midi(45), 0.5, 0.18 * vol, 900);
        this.tone(t + 0.25, 'sawtooth', midi(52), midi(52), 0.7, 0.18 * vol, 1100);
        break;
      case 'leak': this.tone(t, 'square', 880, 880, 0.1, 0.12 * vol, 3000); this.tone(t + 0.12, 'square', 660, 660, 0.14, 0.12 * vol, 3000); break;
      case 'star': case 'stamp':
        for (const f of [523, 1347, 2093]) this.tone(t, 'sine', f, f * 0.995, 0.6, (name === 'star' ? 0.1 : 0.07) * vol);
        this.tone(t, 'sine', 120, 50, 0.2, 0.6 * vol);
        break;
      case 'shatter':
        for (let i = 0; i < 7; i++) this.tone(t + Math.random() * 0.08, 'sine', 2000 + Math.random() * 3000, 1800, 0.12, 0.06 * vol);
        this.noiseHit(t, 0.18, 4000, 'highpass', 0.35 * vol);
        this.tone(t, 'sine', 160, 60, 0.2, 0.5 * vol);
        break;
      case 'drop': this.noiseSweep(t, 0.5, 2500, 400, 0.18 * vol); this.tone(t + 0.55, 'sine', 300, 200, 0.08, 0.2 * vol); break;
      case 'upgrade': [0, 4, 7, 12].forEach((s, i) => this.tone(t + i * 0.06, 'triangle', midi(72 + s), midi(72 + s), 0.12, 0.12 * vol)); break;
      case 'sell': this.tone(t, 'triangle', midi(76), midi(64), 0.18, 0.12 * vol); break;
      case 'coin': this.tone(t, 'square', midi(88), midi(88), 0.05, 0.035 * vol, 4000); this.tone(t + 0.05, 'square', midi(93), midi(93), 0.08, 0.035 * vol, 4000); break;
      case 'barge': this.tone(t, 'sawtooth', midi(38), midi(37), 1.2, 0.2 * vol, 500); break;
      case 'beam': this.tone(t, 'sawtooth', 2100, 180, 0.22, 0.13 * vol, 3600); this.tone(t, 'sine', 880, 220, 0.3, 0.12 * vol); break;
      case 'turbine': this.noiseSweep(t, 0.7, 180, 1500, 0.4 * vol); this.tone(t, 'sawtooth', 70, 120, 0.7, 0.18 * vol, 600); break;
      case 'reapWarn': for (let i = 0; i < 3; i++) this.tone(t + i * 0.22, 'square', 440, 330, 0.14, 0.12 * vol, 1800); break;
      case 'reap': this.noiseSweep(t, 0.4, 3000, 200, 0.45 * vol); this.tone(t, 'sine', 80, 30, 0.45, 0.8 * vol); break;
      case 'jam': this.noiseHit(t, 0.3, 3200, 'bandpass', 0.5 * vol, 2); this.tone(t, 'sawtooth', 900, 120, 0.35, 0.2 * vol, 2600); break;
      case 'salt': this.noiseSweep(t, 0.9, 4000, 900, 0.2 * vol); break;
      case 'zap': for (let i = 0; i < 3; i++) this.tone(t + i * 0.022, 'sawtooth', 1500 + Math.random() * 1500, 300 + Math.random() * 300, 0.045, 0.09 * vol, 5200); this.noiseHit(t, 0.09, 5200, 'highpass', 0.2 * vol); break;
      case 'bolt': this.noiseHit(t, 0.07, 6000, 'highpass', 0.45 * vol); this.tone(t, 'sawtooth', 2400, 70, 0.16, 0.2 * vol, 4000); this.noiseHit(t + 0.05, 0.6, 420, 'lowpass', 0.5 * vol); this.tone(t + 0.04, 'sine', 80, 32, 0.5, 0.45 * vol); break;
      case 'wave2': this.tone(t, 'sine', 190, 46, 0.28, 0.5 * vol); this.tone(t, 'square', 340, 110, 0.18, 0.06 * vol, 1500); this.noiseSweep(t, 0.24, 700, 2600, 0.14 * vol); break;
      case 'hum': this.tone(t, 'sawtooth', 320 + 520 * vol, 330 + 540 * vol, 0.2, 0.035 + 0.03 * vol, 1800); break;
      case 'overload': this.noiseHit(t, 0.1, 5000, 'highpass', 0.4 * vol); this.tone(t, 'square', 1200, 60, 0.4, 0.16 * vol, 3000); this.tone(t, 'sine', 100, 34, 0.45, 0.7 * vol); for (let i = 0; i < 4; i++) this.tone(t + 0.05 + i * 0.05, 'sawtooth', 2600 - i * 400, 500, 0.05, 0.06 * vol, 5000); break;
      case 'splat': this.noiseHit(t, 0.14, 700, 'lowpass', 0.5 * vol); this.tone(t, 'sine', 260, 90, 0.13, 0.22 * vol); this.tone(t + 0.05, 'sine', 420, 180, 0.09, 0.1 * vol); break;
      case 'ward': [0, 7, 12].forEach((s, i) => this.tone(t + i * 0.05, 'sine', midi(76 + s), midi(77 + s), 0.3, 0.07 * vol)); break;
      case 'bark': for (const d of [0, 0.15]) { this.tone(t + d, 'sawtooth', 420, 170, 0.09, 0.24 * vol, 1500); this.noiseHit(t + d, 0.06, 1100, 'bandpass', 0.3 * vol); } break;
      case 'wind': this.noiseSweep(t, 1.6, 260, 1100, 0.35 * vol); this.noiseSweep(t + 0.5, 1.3, 500, 1700, 0.18 * vol); break;
      case 'lamp': this.tone(t, 'sawtooth', 48, 118, 0.7, 0.2 * vol, 700); this.tone(t + 0.6, 'triangle', midi(76), midi(76), 0.4, 0.12 * vol); this.tone(t + 0.7, 'triangle', midi(83), midi(83), 0.5, 0.1 * vol); break;
      case 'saber': this.tone(t, 'sawtooth', 240, 900, 0.09, 0.12 * vol, 3400); this.tone(t + 0.05, 'triangle', 1500, 420, 0.16, 0.14 * vol); this.noiseHit(t, 0.1, 3800, 'bandpass', 0.22 * vol, 1.4); break;
      case 'bell': for (let i = 0; i < 6; i++) this.tone(t + i * 0.32, 'triangle', i % 2 ? 740 : 880, i % 2 ? 735 : 875, 0.26, 0.16 * vol); break;
      case 'train': for (const f of [311, 370, 466]) this.tone(t, 'sawtooth', f, f * 0.97, 0.9, 0.07 * vol, 1600); this.noiseSweep(t, 1.1, 200, 1400, 0.5 * vol); for (let i = 0; i < 7; i++) this.noiseHit(t + 0.15 + i * 0.1, 0.05, 500, 'lowpass', 0.4 * vol); break;
      case 'win': [0, 5, 7, 12, 14, 19].forEach((s, i) => this.tone(t + i * 0.11, 'triangle', midi(64 + s), midi(64 + s), 0.3, 0.14 * vol)); break;
      case 'lose': [12, 7, 5, 0].forEach((s, i) => this.tone(t + i * 0.2, 'sawtooth', midi(52 + s), midi(51 + s), 0.35, 0.1 * vol, 1200)); break;
    }
  }

  // ---------- khối tạo tiếng ----------

  private tone(t: number, type: OscillatorType, f0: number, f1: number, dur: number, vol: number, lp = 0) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.01, dur / 4));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node: AudioNode = o;
    if (lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; o.connect(f); node = f; }
    node.connect(g).connect(this.sfxBus);
    o.start(t); o.stop(t + dur + 0.02);
  }

  private noiseHit(t: number, dur: number, freq: number, type: BiquadFilterType, vol: number, q = 0.7) {
    const ctx = this.ctx!;
    const s = ctx.createBufferSource();
    s.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.sfxBus);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  }

  private noiseSweep(t: number, dur: number, f0: number, f1: number, vol: number) {
    const ctx = this.ctx!;
    const s = ctx.createBufferSource();
    s.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass'; f.Q.value = 2;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.sfxBus);
    s.start(t); s.stop(t + dur + 0.02);
  }
}

export const audio = new GameAudio();
