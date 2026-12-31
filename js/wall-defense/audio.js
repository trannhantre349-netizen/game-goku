// wall-defense/audio.js — âm thanh Web Audio tự tổng hợp cho Thủ thành West City
window.WD = window.WD || {};
WD.Audio = {
  ctx: null,
  muted: false,

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  },

  tone(f0, f1, dur, type = 'square', vol = 0.12, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.ctx.destination);
    o.start(t); o.stop(t + dur + 0.02);
  },

  noise(dur, vol = 0.2, freq = 800, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq;
    const g = this.ctx.createGain(); g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.ctx.destination);
    src.start(t);
  },

  blast()     { this.tone(880, 220, 0.09, 'square', 0.05); },
  kill()      { this.noise(0.12, 0.10, 2400); this.tone(520, 140, 0.1, 'triangle', 0.07); },
  bigKill()   { this.noise(0.3, 0.2, 900); this.tone(220, 50, 0.3, 'sawtooth', 0.1); },
  coin()      { this.tone(1320, 1320, 0.06, 'square', 0.06); this.tone(1760, 1760, 0.09, 'square', 0.05, 0.05); },
  kameCharge(){ this.tone(160, 900, 0.5, 'sawtooth', 0.07); },
  kameFire()  { this.noise(0.5, 0.22, 3200); this.tone(1200, 80, 0.55, 'sawtooth', 0.14); },
  bomb()      { this.noise(0.7, 0.3, 500); this.tone(90, 30, 0.7, 'sine', 0.25); },
  upgrade()   { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, f, 0.12, 'square', 0.08, i * 0.07)); },
  transform(){ this.tone(200, 1400, 0.4, 'sawtooth', 0.1); this.tone(400, 1600, 0.4, 'square', 0.05, 0.05); },
  alarm()     { this.tone(700, 500, 0.18, 'square', 0.09); this.tone(700, 500, 0.18, 'square', 0.09, 0.24); },
  breach()    { this.tone(180, 60, 0.4, 'sawtooth', 0.16); this.noise(0.3, 0.18, 400); },
  click()     { this.tone(900, 700, 0.05, 'square', 0.05); },
  gameover()  { [400, 300, 200, 120].forEach((f, i) => this.tone(f, f * 0.7, 0.3, 'sawtooth', 0.12, i * 0.22)); },
  spawn()     { this.tone(300, 500, 0.15, 'triangle', 0.04); },
  kaioken()   { this.tone(120, 1100, 0.4, 'sawtooth', 0.13); this.noise(0.3, 0.16, 1400); this.tone(880, 880, 0.15, 'square', 0.07, 0.35); },
  senzu()     { [660, 880, 1100, 1320].forEach((f, i) => this.tone(f, f, 0.14, 'sine', 0.08, i * 0.07)); },
  redboom()   {
    // cooldown 110ms — nổ dây chuyền không vỡ tiếng
    const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    if (this._rbT && now - this._rbT < 110) return;
    this._rbT = now;
    this.noise(0.4, 0.26, 650); this.tone(320, 55, 0.4, 'square', 0.15);
  },
  clashCharge(){ this.tone(180, 1300, 0.9, 'sawtooth', 0.09); this.tone(90, 650, 0.9, 'triangle', 0.07, 0.1); },
  clashTick() { this.tone(1500, 1500, 0.05, 'square', 0.06); },
  clashWin()  { this.noise(0.55, 0.26, 2200); [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone(f, f, 0.18, 'square', 0.1, i * 0.09)); },
  clashLose() { this.tone(420, 70, 0.7, 'sawtooth', 0.17); this.noise(0.55, 0.22, 320); },
  // Đợt 3
  disc()      { this.tone(900, 300, 0.28, 'sine', 0.12); this.tone(1400, 500, 0.22, 'triangle', 0.07); },
  sbc()       { this.tone(220, 880, 0.4, 'sawtooth', 0.13); this.tone(330, 1320, 0.4, 'square', 0.06); },
  trunks()    { this.noise(0.3, 0.22, 900); this.tone(500, 120, 0.3, 'sine', 0.14); },
  ship()      { this.tone(160, 320, 0.9, 'sine', 0.05); this.tone(240, 480, 0.9, 'triangle', 0.04); },
  fence()     { this.tone(1800, 200, 0.09, 'square', 0.06); },
  shenron()   {
    this.tone(60, 240, 1.4, 'sawtooth', 0.16); this.tone(45, 180, 1.4, 'triangle', 0.14, 0.1);
    [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => this.tone(f, f, 0.5, 'sine', 0.07, 0.5 + i * 0.12));
  },
  win()       { [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => this.tone(f, f, 0.22, 'square', 0.09, i * 0.13)); },
  gift()      { [880, 1100, 1320].forEach((f, i) => this.tone(f, f, 0.15, 'sine', 0.09, i * 0.09)); },
  // v13
  capsule()   { this.noise(0.25, 0.2, 3000); this.tone(400, 1200, 0.3, 'sine', 0.1); },
  freeze()    { this.tone(1400, 300, 0.5, 'sine', 0.12); this.tone(1800, 500, 0.4, 'triangle', 0.07, 0.05); },
  oozaruSlam(){ this.noise(0.45, 0.3, 300); this.tone(80, 35, 0.5, 'sine', 0.28); },
  shard()     { [1046, 1318, 1568, 2093].forEach((f, i) => this.tone(f, f, 0.2, 'sine', 0.09, i * 0.1)); },
  nyoibo()    { this.tone(200, 900, 0.18, 'sawtooth', 0.12); this.noise(0.15, 0.15, 1800, 0.05); },
  buff()      { [523, 784, 1046].forEach((f, i) => this.tone(f, f * 1.01, 0.16, 'square', 0.08, i * 0.08)); },
  // v14
  laser()     { this.tone(2400, 900, 0.07, 'sawtooth', 0.05); },
  slash()     { this.noise(0.18, 0.18, 4200); this.tone(1600, 500, 0.16, 'sawtooth', 0.08); },
  bazookaBoom(){ this.noise(0.5, 0.3, 600); this.tone(140, 40, 0.45, 'square', 0.16); },
  scatter()   { for (let i = 0; i < 4; i++) this.tone(700 + i * 160, 300, 0.06, 'square', 0.04, i * 0.03); },
  shopBuy()   { this.tone(988, 988, 0.07, 'square', 0.07); this.tone(1319, 1319, 0.12, 'square', 0.07, 0.06); },
  powerCrystal(){ [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, f, 0.14, 'sine', 0.08, i * 0.07)); },
  // v17
  wallUp()    { this.noise(0.4, 0.2, 500); this.tone(140, 320, 0.35, 'square', 0.1); this.tone(660, 660, 0.1, 'square', 0.06, 0.3); },
};
