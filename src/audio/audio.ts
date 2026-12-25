// Âm thanh tự tổng hợp bằng Web Audio: không dùng tệp tiếng nào của người khác.
// Mỗi nhóm sát thương và mỗi Phản Ứng có tiếng riêng. Nhạc nền soạn ở music.ts, ba lớp: yên (đệm, giai điệu),
// căng (trống, bè trầm, rải hợp âm) lên theo số địch, và cao trào (dây, trống lớn) khi sân thật đông hoặc có boss.
// iPhone chỉ cho phát tiếng sau lần chạm đầu: gọi unlock() trong nút Đổ bộ.

import { Bar, barAt, Lead, Song, SONGS } from './music';

type SfxName =
  | 'mg' | 'drone' | 'boom' | 'frost' | 'laser' | 'bash' | 'robotDie' | 'build' | 'land' | 'tap' | 'wave'
  | 'leak' | 'star' | 'shatter' | 'drop' | 'win' | 'lose' | 'upgrade' | 'sell' | 'barge' | 'coin' | 'card' | 'stamp'
  | 'beam' | 'turbine' | 'reapWarn' | 'reap' | 'jam' | 'salt'
  | 'zap' | 'bolt' | 'wave2' | 'hum' | 'overload' | 'splat' | 'ward' | 'bark' | 'wind' | 'lamp' | 'saber' | 'bell' | 'train';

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
  private song = SONGS[0];
  private bar: Bar | null = null;
  private boss = false;
  private hot!: GainNode;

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
    this.hot = ctx.createGain(); this.hot.gain.value = 0; this.hot.connect(this.musicBus);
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

  /** Vùng đang chơi (chương 1–5). Vào trận mới thì bản nhạc chơi lại từ đoạn mở. */
  setRegion(chapter: number) { this.song = SONGS[Math.min(SONGS.length, Math.max(1, chapter)) - 1]; this.boss = false; this.step = 0; }
  /** Boss trên sân: trống lớn dồn, hạ bản nhạc xuống một quãng, bỏ đoạn nghỉ. */
  setBoss(on: boolean) { this.boss = on; }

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
    this.tense.gain.setTargetAtTime(Math.min(1, tgt * 1.6), this.ctx.currentTime, 1.2);
    // cao trào: chỉ dâng khi sân thật đông hoặc có boss
    this.hot.gain.setTargetAtTime(this.mode === 'battle' ? (this.boss ? 1 : Math.max(0, tgt - 0.55) * 2.2) : 0, this.ctx.currentTime, 1.5);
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
    const ctx = this.ctx!, battle = this.mode === 'battle', S: Song = battle ? this.song : SONGS[0];
    const spb = 60 / (battle ? S.bpm * (this.boss ? 1.08 : 1) : 76) / 4; // một phách 16
    // quay lại sau khi máy ngủ: bỏ phần đã lỡ thay vì dồn hết ra một lúc
    if (this.nextNote < ctx.currentTime - 0.3) this.nextNote = ctx.currentTime + 0.05;
    while (this.nextNote < ctx.currentTime + 0.25) {
      const t = this.nextNote, beat = this.step % 16;
      if (beat === 0 || !this.bar) this.bar = barAt(S, Math.floor(this.step / 16));
      const B = this.bar, low = this.boss ? -2 : 0, root = B.root + low, dense = this.boss ? 3 : B.dense, third = B.minor ? 3 : 4;
      if (beat === 0) {
        for (const iv of [0, third, 7, ...(dense > 1 ? [12] : [])]) this.pad(t, midi(root + iv - 12), spb * 16);
        this.tone(t, 'sine', midi(root - 24), midi(root - 24), spb * 15, 0.12, 0, this.calm);
        if (S.air) this.breath(t, spb * 16, S.air);
      }
      for (const n of B.notes) if (n.at === beat) this.lead(S.lead, t, midi(n.midi + low), spb * n.len, dense);
      if (battle) {
        this.beat(S, t, beat, dense, B.fill);
        // bè trầm chạy theo gốc hợp âm: đoạn càng dày càng chạy nhanh
        if (dense > 0 && (dense > 2 ? beat % 2 === 0 : beat % 4 === 0 || beat === 14)) this.tone(t, 'sawtooth', midi(root - 24 + (beat === 14 ? 7 : beat % 8 === 6 ? 12 : 0)), midi(root - 24), spb * 1.7, 0.09, 420, this.tense);
        const a = S.arp[(beat + B.cycle * 2) % 8], soft = S.lead === 'chuong' || S.lead === 'thuytinh';
        if (dense > 1 || beat % 2 === 0) this.tone(t, soft ? 'triangle' : 'square', midi(root + (a % 12 === 3 || a % 12 === 4 ? a - (a % 12) + third : a)), midi(root + a), spb * 0.9, soft ? 0.05 : 0.022, 1800, this.tense);
        // cao trào: dây nén theo phách và một câu kèn lặp trên quãng tám
        if (beat % 8 === 0) for (const iv of [0, 7, 12]) this.tone(t, 'sawtooth', midi(root + iv), midi(root + iv), spb * 6, 0.035, 1500, this.hot);
        if (beat % 4 === 2) this.tone(t, 'sawtooth', midi(root + 12 + [0, third, 7, third][beat >> 2]), midi(root + 12 + [0, third, 7, third][beat >> 2]), spb * 1.4, 0.03, 2400, this.hot);
        if (beat === 0 || (this.boss && (beat === 6 || beat === 10))) this.drum(t);
      }
      this.nextNote += spb;
      this.step++;
    }
  }

  /** Tiếng giai điệu của từng vùng; đoạn cao trào thêm bè quãng tám. */
  private lead(k: Lead, t: number, f: number, len: number, dense: number) {
    if (k === 'dan') this.monochord(t, f, len);
    else if (k === 'chuong') this.bell(t, f);
    else if (k === 'sao') this.flute(t, f, len);
    else if (k === 'thuytinh') { this.tone(t, 'sine', f, f, 1.1, 0.06, 0, this.calm); this.tone(t + 0.012, 'sine', f * 3.01, f * 3, 0.35, 0.016, 0, this.calm); this.tone(t + 0.24, 'sine', f, f, 0.8, 0.018, 0, this.calm); }
    else { this.monochord(t, f, len); this.tone(t, 'sawtooth', f * 0.97, f, len * 0.8, 0.02, 1500, this.calm); }
    if (dense > 2) this.tone(t, 'triangle', f * 2, f * 2, len * 0.8, 0.03, 3200, this.hot);
  }

  /** Trống theo vùng; ô nhịp cuối mỗi đoạn có câu dồn. */
  private beat(S: Song, t: number, b: number, dense: number, fill: boolean) {
    if (fill && b >= 12 && dense) { this.wood(t, 200 + (b - 12) * 60); if (b % 2) this.snare(t); }
    if (!dense) { if (b === 0) this.kick(t); if (b === 8) this.hat(t); return; }
    const has = (...x: number[]) => x.includes(b);
    if (S.drum === 'thep') { if (dense > 1 ? b % 4 === 0 : has(0, 8)) this.kick(t); if (b % 2) this.hat(t); if (has(4, 12)) this.snare(t); if (dense > 2 && has(7, 15)) this.kick(t); }
    else if (S.drum === 'go') { if (has(0, 6, 10)) this.kick(t); if (has(3, 7, 8, 11, 14)) this.wood(t, b % 2 ? 620 : 880); if (b === 12) this.snare(t); if (dense > 1 && b % 4 === 2) this.hat(t); }
    else if (S.drum === 'tay') { if (has(0, 3, 8)) this.kick(t); if (has(2, 6, 7, 10, 12, 14, 15)) this.wood(t, [250, 330, 210][b % 3]); if (b % 2) this.hat(t); if (has(4, 12) && dense > 1) this.snare(t); }
    else if (S.drum === 'bang') { if (has(0, 10)) this.kick(t); if (b === 8) this.snare(t); if (has(4, 7, 13)) this.wood(t, 1500 + b * 60); if (dense > 1 && b % 2 === 0) this.hat(t); }
    else { if (has(0, 5, 8, 11)) this.kick(t); if (has(4, 12)) this.snare(t); if (b % 4 !== 0) this.hat(t); if (dense > 1 && has(2, 6, 9, 14)) this.wood(t, 480); }
  }
  /** Trống lớn. */
  private drum(t: number) { this.tone(t, 'sine', 92, 38, 0.5, 0.34, 0, this.hot); this.tone(t, 'triangle', 170, 60, 0.12, 0.1, 0, this.hot); }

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

  /** Chuông gỗ ngân lệch: hai sóng không hoà nhau, tắt chậm. */
  private bell(t: number, f: number) { this.tone(t, 'sine', f, f, 1.6, 0.07, 0, this.calm); this.tone(t, 'sine', f * 2.76, f * 2.74, 0.5, 0.025, 0, this.calm); }
  /** Sáo khàn: sóng tam giác vuốt vào nốt, kèm hơi. */
  private flute(t: number, f: number, dur: number) { this.tone(t, 'triangle', f * 0.97, f, dur, 0.06, 2600, this.calm); this.tone(t, 'sine', f * 2, f * 2.01, dur * 0.7, 0.012, 0, this.calm); }
  /** Lớp gió hoặc hơi rừng thở theo ô nhịp. */
  private breath(t: number, dur: number, freq: number) {
    const ctx = this.ctx!, s = ctx.createBufferSource(); s.buffer = this.noise; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.4; f.frequency.setValueAtTime(freq * 0.6, t); f.frequency.linearRampToValueAtTime(freq, t + dur * 0.5); f.frequency.linearRampToValueAtTime(freq * 0.6, t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.035, t + dur * 0.5); g.gain.linearRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.calm); s.start(t); s.stop(t + dur + 0.05);
  }
  private wood(t: number, f: number) { this.tone(t, 'sine', f * 1.3, f, 0.09, 0.13, 0, this.tense); }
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
