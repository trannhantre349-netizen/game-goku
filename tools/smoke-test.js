#!/usr/bin/env node
// tools/smoke-test.js — Headless smoke test: stub DOM/canvas, load game scripts,
// simulate frames & input, fail on any uncaught exception.
// Run: node tools/smoke-test.js

const fs = require('fs');
const path = require('path');
const vm = require('vm');

// ---------- 2D context stub ----------
function makeCtx() {
  const grad = { addColorStop() {} };
  return new Proxy({}, {
    get(t, p) {
      if (p === 'canvas') return {};
      if (p === 'createLinearGradient' || p === 'createRadialGradient' || p === 'createPattern') return () => grad;
      if (p === 'measureText') return () => ({ width: 0 });
      if (p === 'getImageData') return () => ({ data: new Uint8ClampedArray(4) });
      if (p === 'createImageData') return () => ({ data: new Uint8ClampedArray(4) });
      return typeof p === 'string' ? (() => {}) : undefined;
    },
    set() { return true; },
  });
}

// ---------- DOM stub ----------
const elements = {};
function makeEl(id) {
  return {
    id,
    style: {},
    textContent: '',
    classList: { _s: new Set(), add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); }, contains(c) { return this._s.has(c); } },
    listeners: {},
    addEventListener(ev, fn) { (this.listeners[ev] = this.listeners[ev] || []).push(fn); },
    click() { (this.listeners.click || []).forEach(f => f({ preventDefault() {} })); },
    getContext() { return makeCtx(); },
    width: 960, height: 540,
    offsetWidth: 0,
  };
}

const winHandlers = {};
const rafQueue = [];

const sandbox = {
  console,
  setTimeout, clearTimeout, setInterval, clearInterval,
  performance,
  requestAnimationFrame(cb) { rafQueue.push(cb); return rafQueue.length; },
  Image: class {
    set src(v) { setTimeout(() => { if (this.onerror) this.onerror(); }, 0); }
  },
  document: {
    getElementById(id) { return elements[id] || (elements[id] = makeEl(id)); },
    createElement(tag) { return makeEl(tag); },
    addEventListener() {},
  },
  window: null,
  navigator: {},
  location: { protocol: 'http:' },
  innerWidth: parseInt(process.env.SW || '1280'),
  innerHeight: parseInt(process.env.SH || '720'),
  devicePixelRatio: 1,
};
sandbox.window = sandbox;
sandbox.window.addEventListener = (ev, fn) => { (winHandlers[ev] = winHandlers[ev] || []).push(fn); };
sandbox.window.matchMedia = () => ({ matches: false });
sandbox.globalThis = sandbox;
vm.createContext(sandbox);

const root = path.join(__dirname, '..');
for (const f of ['js/audio.js', 'js/assets.js', 'js/entities.js', 'js/game.js']) {
  const code = fs.readFileSync(path.join(root, f), 'utf8');
  vm.runInContext(code, sandbox, { filename: f });
}

function key(code, down = true) {
  (winHandlers[down ? 'keydown' : 'keyup'] || []).forEach(f =>
    f({ code, repeat: false, preventDefault() {} }));
}

async function main() {
  // wait for Assets.load() promise chain (Image onerror → fallback)
  await new Promise(r => setTimeout(r, 50));

  // press Enter to start
  key('Enter');

  let now = 0;
  const FRAME = 1000 / 60;
  const TOTAL = 60 * 90; // ~90s simulated
  let pumped = 0;

  for (let i = 0; i < TOTAL; i++) {
    now += FRAME;
    // mash inputs periodically to exercise combat/ki/ssj
    if (i % 20 === 0) key('KeyD');
    if (i % 45 === 0) { key('KeyJ'); setTimeout(() => key('KeyJ', false), 60); }
    if (i % 120 === 0) { key('KeyK'); }
    if (i % 300 === 0) { key('KeyK', false); key('Space'); setTimeout(() => key('Space', false), 400); }
    if (i % 600 === 0) key('KeyL');
    if (i % 900 === 0) key('KeyA');
    if (i % 1000 === 0) key('KeyD', false);

    const q = rafQueue.splice(0);
    for (const cb of q) cb(now);
    pumped++;
    if (pumped % 600 === 0) await new Promise(r => setTimeout(r, 0));
  }

  // exercise UI buttons
  elements['btnMute'] && elements['btnMute'].click();
  elements['btnRestart'] && elements['btnRestart'].click();
  for (let i = 0; i < 120; i++) { now += FRAME; const q = rafQueue.splice(0); for (const cb of q) cb(now); }

  // ---- Stage/boss coverage: force-skip waves, teleport to boss, brawl ----
  const G = sandbox.window.__GOKU;
  if (!G) throw new Error('__GOKU handle missing');

  function pump(frames) {
    for (let i = 0; i < frames; i++) {
      now += FRAME;
      if (i % 12 === 0) key('KeyJ');
      if (i % 90 === 0) key('KeyK');
      if (i % 240 === 0) { key('KeyK', false); key('Space'); setTimeout(() => key('Space', false), 300); }
      if (i % 400 === 0) key('KeyL');
      const q = rafQueue.splice(0);
      for (const cb of q) cb(now);
    }
  }

  key('Enter'); // ensure started (restart may have reset to title? restart keeps play)
  // restart puts us in play already; if state is 'over'/'win', press again path:
  if (G.state !== 'play') { elements['btnAgain'] && elements['btnAgain'].click(); }

  for (let stage = 0; stage < 3; stage++) {
    // skip remaining waves & leftovers, force boss spawn
    G.waves = []; G.waveIdx = 99; G.waveTimer = 0;
    G.enemies.length = 0;
    G.player.hp = G.player.maxHp = 10000; // survive boss patterns
    pump(30); // let boss spawn
    if (!G.boss) throw new Error(`stage ${stage}: boss did not spawn`);
    // stand next to boss and attack for a while (boss AI + projectiles + particles)
    G.player.x = Math.max(50, G.boss.x - 140);
    G.player.y = 300; G.player.vy = 0;
    const bossKind = G.boss.kind;
    let guard = 0;
    while (!G.boss.dead && guard++ < 3000) {
      // keep player glued to boss torso, mash attack & special
      G.player.x = Math.max(50, G.boss.x - 80);
      G.player.y = G.boss.y + G.boss.h * 0.45 - G.player.h;
      G.player.vy = 0;
      G.player.vx = 0;
      G.player.facing = 1;
      G.player.hp = G.player.maxHp;
      pump(10);
      if (guard % 100 === 0) key('KeyK');
    }
    console.log(`stage ${stage}: boss=${bossKind} dead=${G.boss && G.boss.dead} score=${G.score}`);
    if (!G.boss || !G.boss.dead) throw new Error(`stage ${stage}: boss never died`);
    pump(200); // stage-clear timer → next stage / victory
  }
  console.log('final state:', G.state, 'score:', G.score);
  if (G.state !== 'win') throw new Error('did not reach victory');

  console.log('SMOKE OK — frames pumped:', pumped + '(+boss runs)');
}

main().catch(e => { console.error('SMOKE FAIL:', e); process.exit(1); });
