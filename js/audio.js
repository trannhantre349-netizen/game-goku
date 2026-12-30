// audio.js — Arcade SFX synthesized with Web Audio API (no external files)
const AudioSys = (() => {
  let ctx = null;
  let master = null;
  let muted = false;

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.32;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function tone(freq, dur, type = 'square', vol = 0.25, slideTo = null, delay = 0) {
    if (!ensure() || muted) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g).connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function noise(dur, vol = 0.3, delay = 0, freq = 1200) {
    if (!ensure() || muted) return;
    const t0 = ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.value = vol;
    src.connect(f).connect(g).connect(master);
    src.start(t0);
  }

  const sfx = {
    punch()   { noise(0.08, 0.35, 0, 900);  tone(180, 0.08, 'square', 0.18, 90); },
    kick()    { noise(0.1, 0.4, 0, 500);    tone(120, 0.12, 'square', 0.22, 60); },
    upper()   { tone(300, 0.18, 'square', 0.2, 700); noise(0.1, 0.3, 0, 1400); },
    hurt()    { tone(400, 0.15, 'sawtooth', 0.18, 120); noise(0.1, 0.25, 0, 700); },
    jump()    { tone(300, 0.12, 'sine', 0.2, 600); },
    kameCharge() { tone(80, 0.5, 'sawtooth', 0.12, 400); },
    kameFire(big) {
      if (big) { tone(200, 0.6, 'sawtooth', 0.3, 900); noise(0.5, 0.35, 0, 600); tone(90, 0.5, 'square', 0.25, 40); }
      else     { tone(500, 0.18, 'sawtooth', 0.22, 200); noise(0.12, 0.25, 0, 1600); }
    },
    ssj() {
      [220, 330, 440, 660, 880].forEach((f, i) => tone(f, 0.22, 'square', 0.18, f * 1.2, i * 0.07));
      noise(0.6, 0.15, 0, 3000);
    },
    enemyDie() { tone(500, 0.25, 'square', 0.2, 60); noise(0.2, 0.3, 0, 800); },
    bossHit()  { tone(140, 0.1, 'sawtooth', 0.2, 80); noise(0.08, 0.3, 0, 400); },
    beamWarn() { tone(880, 0.4, 'sine', 0.15, 880); tone(1100, 0.4, 'sine', 0.1, 1100, 0.05); },
    shockwave(){ noise(0.3, 0.4, 0, 200); tone(80, 0.3, 'sine', 0.3, 40); },
    pickup()   { tone(660, 0.1, 'sine', 0.2, 990); },
    win() {
      [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.3, 'square', 0.2, f, i * 0.12));
      noise(0.5, 0.12, 0.4, 4000);
    },
    lose() {
      [400, 350, 300, 200].forEach((f, i) => tone(f, 0.35, 'sawtooth', 0.2, f * 0.8, i * 0.18));
    },
    click() { tone(800, 0.06, 'square', 0.15); },
  };

  return {
    ensure,
    sfx,
    toggleMute() { muted = !muted; return muted; },
    get muted() { return muted; },
    isMuted() { return muted; },
  };
})();
