// assets.js — Sprite loading with Canvas-drawn chibi fallback
const Assets = (() => {
  const FILES = {
    'goku-base':   'assets/img/goku-base.png',
    'goku-ssj':    'assets/img/goku-ssj.png',
    'saibaman':    'assets/img/saibaman.png',
    'rr-robot':    'assets/img/rr-robot.png',
    'boss-frieza': 'assets/img/boss-frieza.png',
    'boss-cell':   'assets/img/boss-cell.png',
    'boss-buu':    'assets/img/boss-buu.png',
  };

  const BG_FILES = {
    'bg-stage1': 'assets/bg/bg-stage1.png',
    'bg-stage2': 'assets/bg/bg-stage2.png',
    'bg-stage3': 'assets/bg/bg-stage3.png',
  };

  const cache = {};   // name -> {src, w, h}  src = HTMLImageElement | HTMLCanvasElement
  const bgCache = {}; // bg name -> {src, w, h} | null

  function loadImage(src) {
    return new Promise(res => {
      const img = new Image();
      img.onload = () => res({ src: img, w: img.naturalWidth, h: img.naturalHeight });
      img.onerror = () => res(null);
      img.src = src;
    });
  }

  function load() {
    const jobs = Object.keys(FILES).map(name => new Promise(res => {
      loadImage(FILES[name]).then(entry => {
        cache[name] = entry || { src: makeFallback(name), w: FALLBACK_SIZE[name][0], h: FALLBACK_SIZE[name][1] };
        res();
      });
    }));
    // background images (optional — null if missing)
    for (const name of Object.keys(BG_FILES)) {
      jobs.push(loadImage(BG_FILES[name]).then(entry => { bgCache[name] = entry; }));
    }
    return Promise.all(jobs);
  }

  function getBg(name) { return bgCache[name] || null; }

  // ---------- Fallback chibi art (drawn once into offscreen canvases) ----------
  const FALLBACK_SIZE = {
    'goku-base': [96, 96], 'goku-ssj': [96, 96], 'saibaman': [96, 96],
    'rr-robot': [96, 96], 'boss-frieza': [128, 128],
    'boss-cell': [128, 128], 'boss-buu': [128, 128],
  };

  function makeFallback(name) {
    const [w, h] = FALLBACK_SIZE[name];
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    const specs = {
      'goku-base':   { skin:'#ffcc99', hair:'#20242c', style:'spiky', gi:'#f57c00', undershirt:'#1565c0', boots:'#1565c0', eyes:'#222', extras:null },
      'goku-ssj':    { skin:'#ffcc99', hair:'#ffd54f', style:'spiky', gi:'#f57c00', undershirt:'#1565c0', boots:'#1565c0', eyes:'#222', extras:'aura' },
      'saibaman':    { skin:'#b39ddb', hair:'#b39ddb', style:'none', gi:'#7e57c2', undershirt:'#7e57c2', boots:'#5e35b1', eyes:'#ffeb3b', extras:'ears' },
      'rr-robot':    { skin:'#eceff1', hair:'#eceff1', style:'none', gi:'#90a4ae', undershirt:'#eceff1', boots:'#546e7a', eyes:'#ff5252', extras:'robot' },
      'boss-frieza': { skin:'#f5f5f5', hair:'#f5f5f5', style:'bald', gi:'#ab47bc', undershirt:'#f5f5f5', boots:'#8e24aa', eyes:'#ff5252', extras:'frieza' },
      'boss-cell':   { skin:'#66bb6a', hair:'#66bb6a', style:'spiky', gi:'#388e3c', undershirt:'#1b5e20', boots:'#1b5e20', eyes:'#ffeb3b', extras:'cell' },
      'boss-buu':    { skin:'#f8bbd0', hair:'#f8bbd0', style:'none', gi:'#ec407a', undershirt:'#f8bbd0', boots:'#ad1457', eyes:'#311b92', extras:'buu' },
    };
    drawChibi(g, specs[name] || specs['goku-base'], w, h);
    return c;
  }

  function drawChibi(g, s, w, h) {
    const cx = w / 2;
    const u = h / 96; // unit scale
    g.save();
    g.lineWidth = 2 * u;
    g.strokeStyle = 'rgba(0,0,0,.25)';

    // legs / boots
    g.fillStyle = s.boots;
    roundRect(g, cx - 14 * u, h * 0.78, 12 * u, 16 * u, 4 * u); g.fill(); g.stroke();
    roundRect(g, cx + 2 * u, h * 0.78, 12 * u, 16 * u, 4 * u); g.fill(); g.stroke();

    // body / gi
    g.fillStyle = s.gi;
    roundRect(g, cx - 16 * u, h * 0.5, 32 * u, 30 * u, 8 * u); g.fill(); g.stroke();
    // undershirt V
    g.fillStyle = s.undershirt;
    g.beginPath();
    g.moveTo(cx - 6 * u, h * 0.5); g.lineTo(cx + 6 * u, h * 0.5); g.lineTo(cx, h * 0.72); g.closePath();
    g.fill();
    // belt
    g.fillStyle = '#3e2723';
    g.fillRect(cx - 16 * u, h * 0.68, 32 * u, 4 * u);
    g.fillStyle = '#ffd54f';
    g.fillRect(cx - 4 * u, h * 0.685, 8 * u, 3 * u);

    // arms
    g.fillStyle = s.gi;
    roundRect(g, cx - 24 * u, h * 0.52, 9 * u, 24 * u, 4 * u); g.fill(); g.stroke();
    roundRect(g, cx + 15 * u, h * 0.52, 9 * u, 24 * u, 4 * u); g.fill(); g.stroke();
    g.fillStyle = s.skin;
    g.beginPath(); g.arc(cx - 19.5 * u, h * 0.79, 4.5 * u, 0, 7); g.fill(); g.stroke();
    g.beginPath(); g.arc(cx + 19.5 * u, h * 0.79, 4.5 * u, 0, 7); g.fill(); g.stroke();

    // head (big chibi head)
    const hy = h * 0.32, hr = 17 * u;
    g.fillStyle = s.skin;
    g.beginPath(); g.arc(cx, hy, hr, 0, Math.PI * 2); g.fill(); g.stroke();

    // ears
    if (s.extras === 'ears') {
      g.fillStyle = s.skin;
      g.beginPath(); g.ellipse(cx - hr - 4 * u, hy, 5 * u, 10 * u, 0.3, 0, 7); g.fill(); g.stroke();
      g.beginPath(); g.ellipse(cx + hr + 4 * u, hy, 5 * u, 10 * u, -0.3, 0, 7); g.fill(); g.stroke();
    }

    // eyes
    g.fillStyle = '#fff';
    g.beginPath(); g.arc(cx - 6 * u, hy + 1 * u, 4.4 * u, 0, 7); g.fill();
    g.beginPath(); g.arc(cx + 6 * u, hy + 1 * u, 4.4 * u, 0, 7); g.fill();
    g.fillStyle = s.eyes;
    g.beginPath(); g.arc(cx - 6 * u, hy + 1.5 * u, 2.2 * u, 0, 7); g.fill();
    g.beginPath(); g.arc(cx + 6 * u, hy + 1.5 * u, 2.2 * u, 0, 7); g.fill();
    g.fillStyle = '#000';
    g.beginPath(); g.arc(cx - 6 * u, hy + 1.6 * u, 1.1 * u, 0, 7); g.fill();
    g.beginPath(); g.arc(cx + 6 * u, hy + 1.6 * u, 1.1 * u, 0, 7); g.fill();

    // mouth
    g.strokeStyle = 'rgba(0,0,0,.4)';
    g.lineWidth = 1.6 * u;
    g.beginPath(); g.arc(cx, hy + 6 * u, 4 * u, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();

    // hair / head extras
    switch (s.style) {
      case 'spiky': {
        g.fillStyle = s.hair;
        g.beginPath();
        g.moveTo(cx - hr, hy - 2 * u);
        const spikes = 7;
        for (let i = 0; i <= spikes; i++) {
          const a = Math.PI + (i / spikes) * Math.PI; // top half
          const r = hr * (i % 2 === 0 ? 1.28 : 0.95);
          const px = cx + Math.cos(a) * r;
          const py = hy + Math.sin(a) * r - 2 * u;
          g.lineTo(px, py);
        }
        g.closePath(); g.fill(); g.stroke();
        break;
      }
      case 'bald': break;
      default: { // hair cap
        g.fillStyle = s.hair;
        g.beginPath(); g.arc(cx, hy - 3 * u, hr * 1.02, Math.PI, 0); g.fill();
        if (s.extras === 'robot') {
          g.fillStyle = '#e53935';
          g.fillRect(cx - hr, hy - 3 * u, hr * 2, 3.5 * u); // headband
          g.fillStyle = '#333';
          g.fillRect(cx + 4 * u, hy - 1 * u, 8 * u, 4 * u); // scouter
        }
      }
    }

    if (s.extras === 'frieza') {
      // head fins + brows
      g.fillStyle = s.hair;
      g.beginPath(); g.moveTo(cx - hr * 0.9, hy - hr * 0.5);
      g.quadraticCurveTo(cx - hr * 1.6, hy - hr * 1.5, cx - hr * 0.7, hy - hr * 1.05);
      g.closePath(); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(cx + hr * 0.9, hy - hr * 0.5);
      g.quadraticCurveTo(cx + hr * 1.6, hy - hr * 1.5, cx + hr * 0.7, hy - hr * 1.05);
      g.closePath(); g.fill(); g.stroke();
      g.strokeStyle = '#333'; g.lineWidth = 2 * u;
      g.beginPath(); g.moveTo(cx - 10 * u, hy - 4 * u); g.lineTo(cx - 2 * u, hy - 2 * u); g.stroke();
      g.beginPath(); g.moveTo(cx + 10 * u, hy - 4 * u); g.lineTo(cx + 2 * u, hy - 2 * u); g.stroke();
    }
    if (s.extras === 'cell') {
      // black spots
      g.fillStyle = '#1b5e20';
      g.beginPath(); g.arc(cx - 8 * u, hy - 12 * u, 3 * u, 0, 7); g.fill();
      g.beginPath(); g.arc(cx + 9 * u, hy - 10 * u, 2.4 * u, 0, 7); g.fill();
      g.beginPath(); g.arc(cx + hr * 0.55, hy + 8 * u, 2.6 * u, 0, 7); g.fill();
      // brow ridge
      g.strokeStyle = '#1b5e20'; g.lineWidth = 2.4 * u;
      g.beginPath(); g.moveTo(cx - 11 * u, hy - 5 * u); g.lineTo(cx - 1 * u, hy - 3.4 * u); g.stroke();
      g.beginPath(); g.moveTo(cx + 11 * u, hy - 5 * u); g.lineTo(cx + 1 * u, hy - 3.4 * u); g.stroke();
    }
    if (s.extras === 'buu') {
      // big innocent eyes already drawn; add lips + antennae dots
      g.fillStyle = '#ad1457';
      g.beginPath(); g.ellipse(cx, hy + 9 * u, 4.5 * u, 2.6 * u, 0, 0, 7); g.fill();
      g.fillStyle = '#f8bbd0';
      g.beginPath(); g.ellipse(cx, hy + 8.4 * u, 2 * u, 1.2 * u, 0, 0, 7); g.fill();
      g.fillStyle = s.hair;
      g.beginPath(); g.arc(cx - hr * 0.8, hy - hr * 0.75, 3 * u, 0, 7); g.fill();
      g.beginPath(); g.arc(cx + hr * 0.8, hy - hr * 0.75, 3 * u, 0, 7); g.fill();
    }
    if (s.extras === 'aura') {
      // golden aura spikes around sprite
      g.strokeStyle = 'rgba(255,213,79,.9)';
      g.lineWidth = 3 * u;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        g.beginPath();
        g.moveTo(cx + Math.cos(a) * hr * 1.3, hy + Math.sin(a) * hr * 1.3);
        g.lineTo(cx + Math.cos(a) * (hr * 1.8 + 4 * u), hy + Math.sin(a) * (hr * 1.8 + 4 * u));
        g.stroke();
      }
    }
    g.restore();
  }

  function roundRect(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }

  // Draw sprite aspect-fit inside rect (x,y,w,h); flip mirrors horizontally.
  function draw(ctx, name, x, y, w, h, flip = false) {
    const s = cache[name];
    if (!s) return;
    const scale = Math.min(w / s.w, h / s.h);
    const dw = s.w * scale, dh = s.h * scale;
    const dx = x + (w - dw) / 2, dy = y + (h - dh) / 2;
    ctx.save();
    if (flip) {
      ctx.translate(dx + dw, dy);
      ctx.scale(-1, 1);
      ctx.drawImage(s.src, 0, 0, dw, dh);
    } else {
      ctx.drawImage(s.src, dx, dy, dw, dh);
    }
    ctx.restore();
  }

  return { load, draw, getBg, FILES, BG_FILES };
})();
