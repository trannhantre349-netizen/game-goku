// wall-defense/assets.js — nạp & xử lý sprite cho West City (khử halo nền tối, tint)
window.WD = window.WD || {};
WD.Assets = {
  ready: false,
  sprites: {},   // name -> canvas đã xử lý
  tints: {},     // 'name|color' -> canvas nhuộm màu

  FILES: {
    'goku-base': 'assets/img/goku-base.png',
    'goku-ssj':  'assets/img/goku-ssj.png',
    'saibaman':  'assets/img/saibaman.png',
    'rr-robot':  'assets/img/rr-robot.png',
    'boss-frieza': 'assets/img/boss-frieza.png',
    'boss-cell': 'assets/img/boss-cell.png',
    'boss-buu':  'assets/img/boss-buu.png',
    // v13 — quái mới & Z-Fighters thật, vật phẩm, linh thú
    'cell-jr':      'assets/img/cell-jr.png',
    'android-19':   'assets/img/android-19.png',
    'pterodactyl':  'assets/img/pterodactyl.png',
    'oozaru':       'assets/img/oozaru.png',
    'puar':         'assets/img/puar.png',
    'capsule':      'assets/img/capsule.png',
    'krillin':      'assets/img/krillin.png',
    'vegeta':       'assets/img/vegeta.png',
    'piccolo':      'assets/img/piccolo.png',
    'trunks':       'assets/img/trunks.png',
  },

  // nền sheet gốc ~(240,244,247) — pixel sáng gần màu này & alpha<255 = halo → xóa
  BG: [240, 244, 247],

  load() {
    const names = Object.keys(this.FILES);
    return Promise.all(names.map(n => this._loadOne(n))).then(() => { this.ready = true; });
  },

  _loadOne(name) {
    return new Promise(res => {
      const img = new Image();
      img.onload = () => {
        try { this.sprites[name] = this._process(img); }
        catch (e) { this.sprites[name] = null; }
        res();
      };
      img.onerror = () => { this.sprites[name] = null; res(); };
      img.src = this.FILES[name];
    });
  },

  _process(img) {
    const w = img.naturalWidth, h = img.naturalHeight;
    if (!w || !h) return null;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const x = c.getContext('2d');
    x.drawImage(img, 0, 0);
    const id = x.getImageData(0, 0, w, h);
    const d = id.data, B = this.BG;
    for (let i = 0; i < d.length; i += 4) {
      const a = d[i + 3];
      if (a === 0) continue;
      const r = d[i], g = d[i + 1], b = d[i + 2];
      // halo: pixel gần màu nền sheet & không hoàn toàn đục → trong suốt hóa
      const dist = Math.sqrt((r - B[0]) ** 2 + (g - B[1]) ** 2 + (b - B[2]) ** 2);
      if (a < 250 && dist < 58) {
        d[i + 3] = a < 120 ? 0 : Math.max(0, a - Math.round((58 - dist) * 4));
      }
    }
    x.putImageData(id, 0, 0);
    return c;
  },

  // canvas nhuộm màu (infected tím, SSJ2 overlay...) — 'source-atop' giữ alpha
  tint(name, color) {
    const key = name + '|' + color;
    if (this.tints[key]) return this.tints[key];
    const src = this.sprites[name];
    if (!src) return null;
    const c = document.createElement('canvas');
    c.width = src.width; c.height = src.height;
    const x = c.getContext('2d');
    x.drawImage(src, 0, 0);
    x.globalCompositeOperation = 'source-atop';
    x.globalAlpha = 0.45;
    x.fillStyle = color;
    x.fillRect(0, 0, c.width, c.height);
    this.tints[key] = c;
    return c;
  },

  // vẽ sprite fit vào hộp w×h, anchor bottom-center tại (cx, by); flip=true lật ngang
  draw(name, tintColor, ctx, cx, by, w, h, flip, glow) {
    let src = this.sprites[name];
    if (tintColor) src = this.tint(name, tintColor) || src;
    if (!src) { this._fallback(ctx, cx, by, w, h, name); return; }
    const s = Math.min(w / src.width, h / src.height);
    const dw = src.width * s, dh = src.height * s;
    const dx = cx - dw / 2, dy = by - dh;
    ctx.save();
    if (flip) {
      ctx.translate(cx, 0); ctx.scale(-1, 1); ctx.translate(-cx, 0);
    }
    if (glow) {
      ctx.shadowColor = glow; ctx.shadowBlur = 18;
    }
    ctx.drawImage(src, dx, dy, dw, dh);
    ctx.restore();
  },

  // fallback chibi blocky nếu thiếu sprite
  _fallback(ctx, cx, by, w, h, name) {
    const r = Math.min(w, h) * 0.32;
    ctx.save();
    ctx.fillStyle = '#fdd835';
    ctx.beginPath(); ctx.arc(cx, by - h + r, r, 0, Math.PI * 2); ctx.fill(); // đầu
    ctx.fillStyle = '#ff7043';
    ctx.fillRect(cx - w * 0.32, by - h * 0.55, w * 0.64, h * 0.5);          // thân
    ctx.fillStyle = '#212121';
    ctx.fillRect(cx - w * 0.22, by - h * 0.32, w * 0.44, h * 0.16);          // mặt
    ctx.restore();
  },
};
