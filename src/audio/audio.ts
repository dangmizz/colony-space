// Âm thanh tự tổng hợp bằng Web Audio: không dùng tệp tiếng nào của người khác.
// Mỗi nhóm sát thương và mỗi Phản Ứng có tiếng riêng. Nhạc nền: lớp yên (đệm + giai điệu kiểu đàn bầu
// trượt cao độ như tín hiệu vô tuyến) và lớp căng (trống, rải hợp âm) bật khi địch đông.
// iPhone chỉ cho phát tiếng sau lần chạm đầu: gọi unlock() trong nút Đổ bộ.

type SfxName =
  | 'mg' | 'drone' | 'boom' | 'frost' | 'laser' | 'bash' | 'robotDie' | 'build' | 'land' | 'tap' | 'wave'
  | 'leak' | 'star' | 'shatter' | 'drop' | 'win' | 'lose' | 'upgrade' | 'sell' | 'barge' | 'coin' | 'card' | 'stamp'
  | 'beam' | 'turbine' | 'reapWarn' | 'reap' | 'jam' | 'salt';

// Ngũ cung (Đô Rê Fa Sol La), dùng cho giai điệu.
const PENTA = [0, 2, 5, 7, 9];
const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

export class GameAudio {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfxBus!: GainNode;
  private musicBus!: GainNode;
  private calm!: GainNode;
  private tense!: GainNode;
  private noise!: AudioBuffer;
  private last = new Map<string, number>();
  private musicOn = true;
  private sfxOn = true;
  private mode: 'off' | 'menu' | 'battle' = 'off';
  private nextNote = 0;
  private step = 0;
  private timer: number | null = null;
  private intensity = 0;

  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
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
    this.calm = ctx.createGain(); this.calm.gain.value = 1; this.calm.connect(this.musicBus);
    this.tense = ctx.createGain(); this.tense.gain.value = 0; this.tense.connect(this.musicBus);
    const len = ctx.sampleRate;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    if (this.mode !== 'off') this.startLoop();
  }

  setMusic(on: boolean) { this.musicOn = on; if (this.ctx) this.musicBus.gain.setTargetAtTime(on ? 0.45 : 0, this.ctx.currentTime, 0.1); }
  setSfx(on: boolean) { this.sfxOn = on; if (this.ctx) this.sfxBus.gain.setTargetAtTime(on ? 0.9 : 0, this.ctx.currentTime, 0.05); }
  /** Tạm tắt hết khi ứng dụng bị ẩn. */
  suspend(on: boolean) { if (!this.ctx) return; if (on) this.ctx.suspend(); else this.ctx.resume(); }

  music(mode: 'off' | 'menu' | 'battle') {
    if (mode === this.mode) return;
    this.mode = mode;
    if (!this.ctx) return;
    if (mode === 'off') this.stopLoop(); else this.startLoop();
  }
  /** 0..1: độ căng của trận (số địch trên bản đồ). */
  setIntensity(k: number) {
    this.intensity = Math.max(0, Math.min(1, k));
    if (!this.ctx) return;
    const tgt = this.mode === 'battle' ? this.intensity : 0;
    this.tense.gain.setTargetAtTime(tgt, this.ctx.currentTime, 1.2);
  }

  play(name: SfxName, vol = 1) {
    const ctx = this.ctx;
    if (!ctx || !this.sfxOn) return;
    // giới hạn số lần mỗi giây cho tiếng lặp dày (súng máy nhiều tháp cùng bắn)
    const minGap: Partial<Record<SfxName, number>> = { mg: 0.06, frost: 0.08, robotDie: 0.05, coin: 0.05, laser: 0.05, bash: 0.06, boom: 0.07 };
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
      case 'win': [0, 5, 7, 12, 14, 19].forEach((s, i) => this.tone(t + i * 0.11, 'triangle', midi(64 + s), midi(64 + s), 0.3, 0.14 * vol)); break;
      case 'lose': [12, 7, 5, 0].forEach((s, i) => this.tone(t + i * 0.2, 'sawtooth', midi(52 + s), midi(51 + s), 0.35, 0.1 * vol, 1200)); break;
    }
  }

  // ---------- khối tạo tiếng ----------

  private tone(t: number, type: OscillatorType, f0: number, f1: number, dur: number, vol: number, lp = 0, bus: AudioNode = this.sfxBus) {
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
    node.connect(g).connect(bus);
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

  // ---------- nhạc ----------

  private startLoop() {
    if (!this.ctx || this.timer !== null) return;
    this.nextNote = this.ctx.currentTime + 0.1;
    this.step = 0;
    this.timer = window.setInterval(() => this.schedule(), 50);
  }
  private stopLoop() { if (this.timer !== null) { clearInterval(this.timer); this.timer = null; } }

  private schedule() {
    const ctx = this.ctx!;
    const spb = 60 / (this.mode === 'battle' ? 100 : 76) / 4; // một phách 16
    // Vòng hợp âm (cung La thứ): Am – F – C – G, mỗi hợp âm 16 phách.
    const roots = [57, 53, 48, 55];
    while (this.nextNote < ctx.currentTime + 0.25) {
      const t = this.nextNote, s = this.step;
      const bar = Math.floor(s / 16) % 4, beat = s % 16;
      const root = roots[bar];
      if (beat === 0) {
        // lớp đệm: ba nốt sóng tam giác, lọc thấp, kéo dài cả ô nhịp
        for (const iv of [0, bar === 0 ? 3 : 4, 7]) this.pad(t, midi(root + iv - 12), spb * 16);
        this.tone(t, 'sine', midi(root - 24), midi(root - 24), spb * 15, 0.12, 0, this.calm);
      }
      // giai điệu kiểu đàn bầu: thưa, trượt cao độ, rung nhẹ
      if (beat % 8 === 0 && Math.random() < (this.mode === 'menu' ? 0.5 : 0.35)) {
        const deg = PENTA[Math.floor(Math.random() * PENTA.length)];
        this.monochord(t, midi(69 + deg - (Math.random() < 0.5 ? 12 : 0)), spb * (4 + Math.floor(Math.random() * 4)));
      }
      if (this.mode === 'battle') {
        // lớp căng: trống và rải hợp âm
        if (beat % 4 === 0) this.kick(t);
        if (beat % 2 === 1) this.hat(t);
        if (beat === 4 || beat === 12) this.snare(t);
        const arp = [0, 7, 12, 7, 3, 7, 12, 15];
        this.tone(t, 'square', midi(root + arp[beat % 8] + (bar === 0 ? 0 : 1)), midi(root + arp[beat % 8]), spb * 0.9, 0.025, 1800, this.tense);
      }
      this.nextNote += spb;
      this.step++;
    }
  }

  private pad(t: number, f: number, dur: number) {
    const ctx = this.ctx!;
    for (const det of [-6, 6]) {
      const o = ctx.createOscillator();
      o.type = 'triangle'; o.frequency.value = f; o.detune.value = det;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.04, t + dur * 0.3);
      g.gain.linearRampToValueAtTime(0.0001, t + dur);
      o.connect(lp).connect(g).connect(this.calm);
      o.start(t); o.stop(t + dur + 0.05);
    }
  }

  /** Tiếng đàn một dây: vào nốt từ dưới trượt lên, giữ, rung, rồi luyến xuống như tín hiệu vô tuyến tắt dần. */
  private monochord(t: number, f: number, dur: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(f * 0.94, t);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.12);
    o.frequency.setValueAtTime(f, t + dur * 0.6);
    o.frequency.exponentialRampToValueAtTime(f * (Math.random() < 0.5 ? 1.06 : 0.94), t + dur);
    const vib = ctx.createOscillator(); vib.frequency.value = 5.5;
    const vg = ctx.createGain(); vg.gain.value = f * 0.012;
    vib.connect(vg).connect(o.frequency);
    const h = ctx.createOscillator(); h.type = 'sine'; h.frequency.value = f * 2;
    const hg = ctx.createGain(); hg.gain.value = 0.25;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.09, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); h.connect(hg).connect(g);
    g.connect(this.calm);
    for (const n of [o, vib, h]) { n.start(t); n.stop(t + dur + 0.05); }
  }

  private kick(t: number) { this.tone(t, 'sine', 130, 40, 0.18, 0.25, 0, this.tense); }
  private hat(t: number) {
    const ctx = this.ctx!;
    const s = ctx.createBufferSource(); s.buffer = this.noise;
    const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7000;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.05, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
    s.connect(f).connect(g).connect(this.tense); s.start(t, Math.random()); s.stop(t + 0.05);
  }
  private snare(t: number) {
    const ctx = this.ctx!;
    const s = ctx.createBufferSource(); s.buffer = this.noise;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1800;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
    s.connect(f).connect(g).connect(this.tense); s.start(t, Math.random()); s.stop(t + 0.16);
  }
}

export const audio = new GameAudio();
