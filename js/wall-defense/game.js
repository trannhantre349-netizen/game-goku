// wall-defense/game.js — WDGame: vòng lặp, wave, kinh tế, chiêu thức, save/load
window.WD = window.WD || {};

WD.Game = class {
  constructor(canvas, hooks = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.hooks = hooks;               // {onHud, onGameOver, onExit}
    this.cfg = WD.Config;
    this.world = null;
    this.fx = null;
    this.meta = this._load();
    this.running = false;
    this.paused = false;
    this.speed = 1;
    this.raf = 0;
    this.last = 0;
    this._hudT = 0;
    this.alarmT = 0;

    // pointer → cast spirit bomb / reticle / focus fire
    this._onPointer = e => this._pointer(e);
    canvas.addEventListener('pointerdown', this._onPointer);
    // phím tắt riêng cho Thủ thành (stage mode đã gate bằng .wd-active)
    this._onKey = e => this._key(e);
    if (window.addEventListener) window.addEventListener('keydown', this._onKey);
    // autosave khi ẩn tab/đóng trang → mốc Bế Quan chính xác
    if (typeof document !== 'undefined' && document.addEventListener) {
      document.addEventListener('visibilitychange', () => { if (document.hidden) this._save(); });
      window.addEventListener && window.addEventListener('pagehide', () => this._save());
      window.addEventListener && window.addEventListener('beforeunload', () => this._save());
    }
  }

  // ---------- save ----------
  _load() {
    const def = {
      gold: 0, dragons: 0, kills: 0, bestWave: 0, senzu: 0, lastSavedAt: 0, shards: 0,
      prestige: { gold: 0, wall: 0, cd: 0, heal: 0 },   // điều ước Shenron (vĩnh viễn)
      up: { wall: 0, form: 0, kame: 0, bomb: 0, krillin: false, vegeta: false,
            piccolo: false, trunks: false, fence: 0, cannon: 0, zfLv: 0, autoBomb: false,
            survival: true, nyoibo: 0 },
      // v14: kho vũ khí / trang bị trong ván / nâng cấp vĩnh viễn
      wp: { renzoku: 0, laser: 0, slash: 0, kienzan: 0, bazooka: 0, scatter: 0 },
      gear: { glove: 0, scouter: 0, armor: 0, core: 0, radar: 0 },
      pwr: { pts: 0, atk: 0, gold: 0, wall: 0, wep: 0, luck: 0 },
    };
    try {
      const s = JSON.parse(localStorage.getItem(this.cfg.SAVE_KEY) || 'null');
      if (s && s.up) {
        const m = Object.assign(def, s, { up: Object.assign(def.up, s.up) });
        m.prestige = Object.assign(def.prestige, s.prestige || {});
        m.shards = s.shards | 0;
        // v14: merge an toàn save cũ — wp/gear/pwr/survival thiếu thì lấy default
        m.wp = Object.assign({}, def.wp, s.wp || {});
        m.gear = Object.assign({}, def.gear, s.gear || {});
        m.pwr = Object.assign({}, def.pwr, s.pwr || {});
        if (s.up) { m.up.survival = s.up.survival !== false; m.up.nyoibo = s.up.nyoibo | 0; }
        return m;
      }
    } catch (e) { /* ignore */ }
    return def;
  }
  _save() {
    this.meta.lastSavedAt = Date.now();
    try { localStorage.setItem(this.cfg.SAVE_KEY, JSON.stringify(this.meta)); } catch (e) { }
  }

  // ---------- prestige Shenron ----------
  _goldMul()   { const g = this.meta.gear || {}, p = this.meta.pwr || {};
    return (1 + 0.35 * ((this.meta.prestige && this.meta.prestige.gold) || 0))
      * (1 + 0.08 * (g.radar | 0)) * (1 + 0.10 * (p.gold | 0)); }
  _cdMul()     { return Math.max(0.6, 1 - 0.15 * ((this.meta.prestige && this.meta.prestige.cd) || 0)); }
  _wallBonus() { return 2.5 * ((this.meta.prestige && this.meta.prestige.wall) || 0); }
  _healWave()  { return (this.meta.prestige && this.meta.prestige.heal) || 0; }
  _zfMul()     { return 1 + this.cfg.COSTS.ZF_LV.dmgPerLv * (this.meta.up.zfLv | 0); }
  _zfCdMul()   { return Math.max(this.cfg.COSTS.ZF_LV.cdFloor,
    1 - this.cfg.COSTS.ZF_LV.cdPerLv * (this.meta.up.zfLv | 0)); }

  // ---------- v14: hệ số vũ khí / trang bị / vĩnh viễn ----------
  // cấp hiệu dụng của vũ khí (Vĩnh viễn +wep cộng thêm cho renzoku/laser)
  _wpLv(kind) {
    const base = this.meta.wp ? (this.meta.wp[kind] | 0) : 0;
    const bonus = (kind === 'renzoku' || kind === 'laser')
      ? Math.min(this.cfg.POWER.items.wep.max, (this.meta.pwr && this.meta.pwr.wep) | 0) : 0;
    return Math.min(this.cfg.WEAPONS[kind].max, base + bonus);
  }
  _gearDmg()  { const g = this.meta.gear || {}, p = this.meta.pwr || {};
    return (1 + 0.12 * (g.glove | 0)) * (1 + 0.08 * (p.atk | 0)); }
  _boltSpd()  { return 1 + 0.06 * ((this.meta.gear && this.meta.gear.glove) | 0); }
  _critBonus(){ return 0.04 * ((this.meta.gear && this.meta.gear.scouter) | 0); }
  _gearCd()   { return Math.max(0.65, 1 - 0.03 * ((this.meta.gear && this.meta.gear.core) | 0)); }
  _wallMaxHP(){ const g = this.meta.gear || {}, p = this.meta.pwr || {};
    return this.cfg.WALL_HP + 4 * (g.armor | 0) + 5 * (p.wall | 0) + (this.meta.up.wall | 0); }
  _armorHeal(){ return 0.4 * ((this.meta.gear && this.meta.gear.armor) | 0); }

  // ---------- lifecycle ----------
  // chiều rộng logic theo tỉ lệ canvas: cao cố định 960, rộng = 960 × aspect (khớp khít, không viền)
  _viewW(aspect) {
    return Math.max(380, Math.min(3400, Math.round(960 * aspect)));
  }

  // ---------- relayout: đổi VIEW_W mà GIỮ NGUYÊN trận ----------
  maybeRelayout() {
    if (!this.world || !this.canvas.width) return;
    const vw = this._viewW(this.canvas.width / this.canvas.height);
    if (Math.abs(vw - this.cfg.VIEW_W) / this.cfg.VIEW_W <= 0.1) return;
    const cfg = Object.assign({}, WD.Config, { VIEW_W: vw });
    const w = WD.Physics.createWorld(cfg);
    // bảo toàn tiến trình trận
    w.wallH = this.world.wallH;
    w.wallHP = this.world.wallHP;
    w.wallMaxHP = this.world.wallMaxHP;
    w.time = this.world.time;
    w.fence = this.world.fence;
    w.cannon = this.world.cannon;
    w.zone = this.world.zone;
    w.freezeT = this.world.freezeT;
    w.fenceChain = this.world.fenceChain;
    w.redAoeMul = this.world.redAoeMul;
    w.dmgStats = this.world.dmgStats;   // giữ thống kê sát thương qua resize
    for (const m of this.world.monsters) {
      // kẹp x vào biên mới, dựng lại đóng góp heightmap theo stackX mới
      m.x = Math.max(cfg.WALL_X + cfg.WALL_W + 10, Math.min(cfg.VIEW_W - 6, m.x));
      m.col = -1;
      if (m.state === 'walk') {
        const c = WD.Physics._stackCol(w, m.x);
        if (c >= 0) { w.cols[c] += m.mH; m.col = c; }
      }
      w.monsters.push(m);
    }
    const keepZone = this.world.zone;
    this.cfg = cfg;
    this.world = w;
    w.zone = keepZone;
    // dọn fx tức thời lệch tọa độ cũ + trạng thái đọ chưởng
    if (this.fx) {
      this.fx.bolts.length = 0; this.fx.beam = null; this.fx.bomb = null;
      this.fx.focus = null; this.fx.clash = null;
      if (this.fx.ship) this.fx.ship.x = Math.min(this.fx.ship.x, cfg.VIEW_W + 200);
      if (this.fx.sbc) this.fx.sbc = null;
    }
    for (const m of this.world.monsters) m.clashHold = false;
  }

  async start() {
    const aspect = this.canvas.width / Math.max(1, this.canvas.height);
    this.cfg = Object.assign({}, WD.Config, { VIEW_W: this._viewW(aspect) });
    this.world = WD.Physics.createWorld(this.cfg);
    this.world.zone = this.cfg.zoneOfWave(1);
    this.world.wallH = Math.min(this.cfg.WALL_MAX_H,
      this.cfg.WALL_BASE_H + this.meta.up.wall * this.cfg.COSTS.wallHeightPerLevel + this._wallBonus());
    this.world.fence = this.meta.up.fence | 0;
    this.world.cannon = this.meta.up.cannon | 0;
    // v14: Max HP tường gồm Giáp Gia Cố + HP Tường Gốc vĩnh viễn
    this.world.wallMaxHP = this._wallMaxHP();
    this.world.wallHP = this.world.wallMaxHP;
    this.fx = {
      bolts: [], beam: null, bomb: null, clash: null,
      particles: [], texts: [], shake: 0,
      goku: { formIdx: this.meta.up.form, muzzle: 0, fireT: 0 },
      allies: [],
      armed: false, pointer: null,
      kameCd: 0, bombCd: 0,
      wave: 1, waveT: 0, spawnT: 1.2, toSpawn: 0, bossSpawned: false, saveT: 0,
      interT: 0, score: 0, kills: 0,
      banner: null, bannerT: 0,
      focus: null, clickCd: 0, kaiokenT: 0, kaiokenCd: 0, clash: null,
      dmgNums: [], dmgPool: [],
      ship: null, sbc: null, cannonT: 0,
      endless: false, victory: false, shenron: null, gift: null,
      // v13
      items: [], puar: null, feverT: 0, buffs: {}, buffPick: null, pendingBuff: false,
      bloodMoon: false, oozaruSlamT: 0, nyoiboT: 0, nyoiboFx: null,
      // v14
      wpCd: { laser: 0, slash: 0, kienzan: 0, bazooka: 0, scatter: 0 },
      rings: [], bossKills: 0, eliteKills: 0,
    };
    this.fx.allies = this._buildAllies();
    this.fx.toSpawn = this._waveQuota(1);
    this._banner(`WEST CITY — WAVE 1`, '#7fd4ff');
    this.running = true;
    this.paused = false;
    this.last = performance.now();
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(t => this._loop(t));
  }

  pause() { this.paused = true; }
  resume() { this.paused = false; this.last = performance.now(); }

  destroy() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    this.canvas.removeEventListener('pointerdown', this._onPointer);
    if (window.removeEventListener) window.removeEventListener('keydown', this._onKey);
    this._save();
  }

  setSpeed(s) { this.speed = s; }

  // ---------- input ----------
  _pointer(e) {
    const r = this.canvas.getBoundingClientRect();
    const cw = this.canvas.width, ch = this.canvas.height;
    // client → device px → logical (letterbox)
    const dx = (e.clientX - r.left) / r.width * cw;
    const dy = (e.clientY - r.top) / r.height * ch;
    const s = Math.min(cw / this.cfg.VIEW_W, ch / this.cfg.VIEW_H);
    const ox = (cw - this.cfg.VIEW_W * s) / 2, oy = (ch - this.cfg.VIEW_H * s) / 2;
    const p = {
      x: (dx - ox) / s,
      y: (dy - oy) / s,
    };
    this.fx.pointer = p;
    if (!this.fx || this.paused || this.fx.shenron || this.fx.victory) return;
    // đang đọ chưởng → mọi click trái = nhấn đẩy điểm giao
    if (this.fx.clash) { this._clashPush(); return; }
    if (this.fx.armed) {
      this._castBombAt(p.x, p.y);
      this.fx.armed = false;
      this.hooks.onHud && this.hooks.onHud(this._hudState());
      return;
    }
    // nhặt vật phẩm rơi (Capsule / Mảnh Ngọc) trước khi khóa quái
    const it = this._itemAt(p.x, p.y);
    if (it) { this._collectItem(it); return; }
    // focus fire: chạm vào quái → khóa mục tiêu + bắn phụ
    const m = this._monsterAt(p.x, p.y);
    if (m) {
      if (this.fx.focus === m) this.fx.focus = null;   // chạm lại → bỏ khóa
      else this.fx.focus = m;
      this._clickBolt(m);
    } else {
      this.fx.focus = null;
    }
    this.hooks.onHud && this.hooks.onHud(this._hudState());
  }

  // ---------- vật phẩm rơi: Hoi-Poi Capsule & Mảnh Ngọc Rồng ----------
  _itemAt(x, y) {
    let best = null, bd = 1e9;
    for (const it of (this.fx.items || [])) {
      const d = Math.hypot(it.x - x, (it.y - 20) - y);
      if (d < 46 && d < bd) { best = it; bd = d; }
    }
    return best;
  }

  _dropItem(type, x, y, n = 1) {
    if (!this.fx.items) this.fx.items = [];
    for (let i = 0; i < n; i++) {
      this.fx.items.push({
        type, x: x + (Math.random() - 0.5) * 60, y: y - 8 - Math.random() * 30,
        t: 0, life: this.cfg.CAPSULE.life,
      });
    }
  }

  // tỉ lệ rơi capsule/shard — buff Kho Báu Capsule +10%
  _dropChance(base) {
    const buffs = (this.fx && this.fx.buffs) || {};
    const g = this.meta.gear || {}, p = this.meta.pwr || {};
    return base * (1 + (buffs.capsluck ? this.cfg.CAPSULE.luckBonus : 0))
      * (1 + 0.04 * (g.radar | 0)) * (1 + 0.06 * (p.luck | 0));
  }

  _collectItem(it) {
    const i = this.fx.items.indexOf(it);
    if (i < 0) return;
    this.fx.items.splice(i, 1);
    if (it.type === 'capsule') this._openCapsule(it.x, it.y);
    else this._collectShard(it.x, it.y);
    this.hooks.onHud && this.hooks.onHud(this._hudState());
  }

  _collectShard(x, y) {
    this.meta.shards = (this.meta.shards | 0) + 1;
    this._text(x, y - 40, `MẢNH NGỌC ${this.meta.shards}/${this.cfg.SHARD.need}`, '#4dd2ff', 15);
    WD.Audio.coin();
    if (this.meta.shards >= this.cfg.SHARD.need) {
      this.meta.shards -= this.cfg.SHARD.need;
      this.meta.dragons = (this.meta.dragons | 0) + 1;
      this._text(this.cfg.VIEW_W / 2, 190, '✦ 7 MẢNH GHÉP THÀNH NGỌC RỒNG! ✦', '#69f0ae', 24);
      this._burst(this.cfg.VIEW_W / 2, 240, '#69f0ae', 30);
      WD.Audio.shard();
      this.fx.shake = Math.max(this.fx.shake, 0.3);
    }
    this._save();
  }

  // Hoi-Poi Capsule: 1 trong 3 hiệu ứng ngẫu nhiên
  _openCapsule(x, y) {
    const C = this.cfg.CAPSULE;
    const roll = Math.random();
    const kind = roll < 1 / 3 ? 'freeze' : roll < 2 / 3 ? 'kirain' : 'fever';
    this._burst(x, y, '#ffffff', 18);
    this._text(x, y - 50, 'HOI-POI CAPSULE!', '#ffffff', 18);
    WD.Audio.capsule();
    if (kind === 'freeze') {
      this.world.freezeT = C.freezeDur;
      this._text(x, y - 80, `ĐÓNG BĂNG ${C.freezeDur}s!`, '#80d8ff', 20);
      WD.Audio.freeze();
    } else if (kind === 'kirain') {
      this._kiRain();
      this._text(x, y - 80, 'MƯA KI!', '#ffd54f', 20);
    } else {
      this.fx.feverT = C.feverDur;
      this._text(x, y - 80, `SỐT VÀNG ×${C.feverMul} — ${C.feverDur}s!`, '#ffd54f', 20);
      WD.Audio.coin();
    }
    this.fx.shake = Math.max(this.fx.shake, 0.3);
  }

  // Mưa Ki: 12-16 tia từ trời dội vào vùng đông quái nhất
  _kiRain() {
    const C = this.cfg.CAPSULE.kiRain, w = this.world, fx = this.fx;
    // tìm cụm đông nhất: tâm x trung bình của 8 quái đầu
    const alive = w.monsters.filter(m => m.state !== 'dead');
    if (!alive.length) return;
    const cx = alive.reduce((a, m) => a + m.x, 0) / alive.length;
    const n = C.min + Math.floor(Math.random() * (C.max - C.min + 1));
    for (let i = 0; i < n; i++) {
      const tx = Math.max(w.colX0, Math.min(this.cfg.VIEW_W - 10, cx + (Math.random() - 0.5) * 380));
      fx.bolts.push({
        x: tx + (Math.random() - 0.5) * 60, y: -20 - Math.random() * 80,
        vx: (Math.random() - 0.5) * 60, vy: 900 + Math.random() * 300,
        dmg: C.dmg, r: 10, life: 2, color: '#ffe082', kb: 20, src: 'other', rain: true,
      });
    }
  }

  // Linh thú Puar: bay lượn, cứ ~2.5s lao nhặt vật phẩm gần nhất
  _updatePuar(dt) {
    const fx = this.fx, cfg = this.cfg;
    if (!fx.puar) fx.puar = { x: cfg.VIEW_W * 0.5, y: cfg.GROUND_Y - 300, t: 0, pickT: 0, dive: null };
    const p = fx.puar;
    p.t += dt;
    if (p.dive) {
      const it = p.dive;
      p.x += (it.x - p.x) * Math.min(1, dt * 6);
      p.y += (it.y - 46 - p.y) * Math.min(1, dt * 6);
      if (Math.hypot(it.x - p.x, it.y - 46 - p.y) < 30) {
        this._collectItem(it);
        p.dive = null; p.pickT = 0;
      }
      return;
    }
    p.pickT -= dt;
    p.y = cfg.GROUND_Y - 300 + Math.sin(p.t * 1.8) * 26;
    p.x += Math.sin(p.t * 0.7) * 40 * dt;
    if (p.pickT <= 0 && fx.items && fx.items.length) {
      p.pickT = cfg.PUAR.pickEvery;
      let best = null, bd = 1e9;
      for (const it of fx.items) {
        const d = Math.hypot(it.x - p.x, it.y - p.y);
        if (d < bd) { best = it; bd = d; }
      }
      if (best) p.dive = best;
    }
  }

  // quái chứa điểm (x,y) — ưu tiên con cao nhất
  _monsterAt(x, y) {
    let best = null;
    for (const m of this.world.monsters) {
      if (m.state === 'dead') continue;
      if (Math.abs(x - m.x) < m.mH * 0.5 && y > m.y - m.mH - 14 && y < m.y + 14) {
        if (!best || m.y < best.y) best = m;
      }
    }
    return best;
  }

  // mục tiêu ưu tiên: focus còn sống → topTarget
  _target() {
    const f = this.fx && this.fx.focus;
    if (f && f.state !== 'dead' && this.world.monsters.includes(f)) return f;
    return WD.Physics.topTarget(this.world);
  }

  // quái có đang nằm trong chùm đèn pha quét không (đồng bộ với renderer._searchlights)
  _lit(m) {
    const cfg = this.cfg, t = this.world.time;
    const sl = cfg.SEARCHLIGHT || { len: 640, halfWidth: 95 };
    for (const s of cfg.SEARCHLIGHTS) {
      const sx = s.fx * cfg.VIEW_W, sy = cfg.GROUND_Y + s.yOff;
      const ang = -0.5 + Math.sin(t * 0.5 + s.ph) * 0.55;
      const dx = m.x - sx, dy = (m.y - m.mH * 0.5) - sy;
      const proj = dx * Math.cos(ang) + dy * Math.sin(ang);
      if (proj < 0 || proj > sl.len) continue;
      const perp = Math.abs(-dx * Math.sin(ang) + dy * Math.cos(ang));
      if (perp < sl.halfWidth) return true;
    }
    return false;
  }

  // tung xúc xắc crit: trong đèn pha +20%, ngoài +8%
  _rollCrit(m) {
    const c = this.cfg.CRIT;
    const p = c.base + (this._lit(m) ? c.litBonus : 0) + this._critBonus();
    return Math.random() < p;
  }

  // số sát thương nổi — object pool, throttle 0.12s/con
  _dmgNum(m, dmg, crit) {
    const fx = this.fx;
    const now = this.world.time;
    if (m._dmgT && now - m._dmgT < 0.12) return;
    m._dmgT = now;
    let n = fx.dmgPool.find(o => o.t >= o.life);
    if (!n) {
      if (fx.dmgPool.length > 48) return;
      n = { x: 0, y: 0, v: 0, t: 0, life: 0.8, size: 13, crit: false, txt: '' };
      fx.dmgPool.push(n);
    }
    n.x = m.x + (Math.random() - 0.5) * 20;
    n.y = m.y - m.mH - 8;
    n.v = 0; n.t = 0; n.life = crit ? 1.0 : 0.8;
    n.crit = crit; n.size = crit ? 20 : 13;
    n.txt = crit ? 'CRIT!' : String(Math.round(dmg));
    fx.dmgNums.push(n);
    if (fx.dmgNums.length > 40) fx.dmgNums.splice(0, fx.dmgNums.length - 40);
  }

  // tia Ki phụ khi click/chạm quái — cooldown ngắn chống spam
  _clickBolt(m) {
    const fx = this.fx, cfg = this.cfg;
    if (fx.clickCd > 0 || !m) return;
    fx.clickCd = cfg.CLICK_BOLT.cd;
    const p = this._gokuHand();
    const ty = m.y - m.mH * 0.5;
    const dx = m.x - p.x, dy = ty - p.y, d = Math.hypot(dx, dy) || 1;
    const cb = cfg.CLICK_BOLT;
    fx.bolts.push({
      x: p.x, y: p.y,
      vx: dx / d * cb.speed, vy: dy / d * cb.speed,
      dmg: (cfg.FORMS[this.meta.up.form] || cfg.FORMS[0]).dmg * cb.dmgMul,
      r: cb.r, life: 1.2, color: cb.color, kb: 8, click: true, src: 'goku',
    });
    WD.Audio.blast();
  }

  // hook Đợt 2 — Kaioken ×2.5 trong 7s, tốn 1 HP tường, CD 40s
  _kaioken() {
    const fx = this.fx, cfg = this.cfg, k = cfg.KAIKO;
    if (fx.kaiokenT > 0 || fx.kaiokenCd > 0) return;
    if (this.world.wallHP <= k.wallCost) {
      this._text(cfg.VIEW_W / 2, cfg.GROUND_Y - this.world.wallH * cfg.PX_PER_M - 160,
        'KHÔNG ĐỦ HP TƯỜNG!', '#ff8a80', 20);
      WD.Audio.alarm();
      return;
    }
    this.world.wallHP -= k.wallCost;
    fx.kaiokenT = k.dur;
    fx.kaiokenCd = Math.max(25, k.cooldown * this._cdMul());
    this._text(this._gokuHand().x, this._gokuHand().y - 120, 'KAIOKEN ×2.5!', '#ff5252', 26);
    fx.shake = Math.max(fx.shake, 0.3);
    WD.Audio.kaioken();
  }

  // Đậu Thần Senzu: +5 HP tường, reset CD Kame/Bomb — tối đa 3 hạt, rơi từ RR Robot/Boss
  _senzu() {
    if ((this.meta.senzu | 0) <= 0) {
      this._text(this.cfg.VIEW_W / 2, 140, 'HẾT ĐẬU SENZU!', '#ff8a80', 18);
      return;
    }
    this.meta.senzu--;
    const w = this.world;
    w.wallHP = Math.min(w.wallMaxHP, w.wallHP + this.cfg.SENZU.heal);
    this.fx.kameCd = 0;
    this.fx.bombCd = 0;
    this._text(this.cfg.VIEW_W / 2, this.cfg.GROUND_Y - this.world.wallH * this.cfg.PX_PER_M - 170,
      'SENZU +5 HP!', '#69f0ae', 22);
    this._burst(this.cfg.VIEW_W / 2, 200, '#69f0ae', 16);
    WD.Audio.senzu();
    this._save();
  }

  // nhặt đậu Senzu (gọi từ event kill/bossdie)
  _gainSenzu(n, x, y) {
    this.meta.senzu = Math.min(this.cfg.SENZU.max, (this.meta.senzu | 0) + n);
    this._text(x, y - 30, '🫘 SENZU +1', '#69f0ae', 16);
    WD.Audio.coin();
    this._save();
  }

  // ---------- phím tắt PC ----------
  _key(e) {
    const c = e.code;
    if (c === 'Space') e.preventDefault();   // tránh bấm nhầm nút UI khi canvas mất focus
    const hov = (typeof document !== 'undefined' && document.getElementById)
      ? document.getElementById('helpOv') : null;
    if (hov && !hov.classList.contains('hidden')) return;   // đang mở hướng dẫn
    if (c === 'KeyP') { if (window.WD.UI) WD.UI._togglePause(); return; }
    if (!this.running || this.paused || !this.world) return;
    if (this.fx.shenron || this.fx.victory) return;   // Shenron/chiến thắng: chỉ DOM xử lý
    // đang đọ chưởng → Space = nhấn đẩy
    if (this.fx.clash && (c === 'Space' || c === 'Enter')) { this._clashPush(); return; }
    if (c === 'KeyF') {
      const s = this.speed === 1 ? 2 : this.speed === 2 ? 3 : 1;
      this.setSpeed(s);
      this.hooks.onHud && this.hooks.onHud(this._hudState());
      return;
    }
    if (c === 'Space' || c === 'Digit1') {
      if (this.fx.kameCd <= 0 && !this.fx.beam && !this.fx.clash && WD.Physics.aliveCount(this.world) > 0) this._fireKame();
      return;
    }
    if (c === 'Digit2') {
      if (this.fx.bombCd <= 0) this.castAtTop();
      return;
    }
    if (c === 'Digit3') { this._kaioken(); return; }
    if (c === 'Digit4') { this._senzu(); return; }
    const map = { KeyQ: 'wall', KeyW: 'form', KeyE: 'kame', KeyR: null, KeyT: 'bomb' };
    if (map[c]) {
      e.preventDefault();
      if (c === 'KeyR') this._buyZF(); else this.buy(map[c]);
    }
  }

  _buyZF() {
    const u = this.meta.up;
    if (!u.krillin) this.buy('krillin');
    else if (!u.vegeta) this.buy('vegeta');
    else if (!u.piccolo) this.buy('piccolo');
    else if (!u.trunks) this.buy('trunks');
    else this.buy('zflv');   // sau Trunks: nâng cấp chung Lv.1+
  }

  // đội hình Z-Fighters theo thứ tự mở khóa — hàng trên: Krillin(-1)/Vegeta(+1),
  // ban công dưới: Piccolo(-1)/Trunks(+1)
  _buildAllies() {
    const u = this.meta.up, list = [];
    const S = this.cfg.COSTS.ZF_SKILL;
    if (u.krillin) list.push({ type: 'krillin', side: -1, row: 0, fireT: 0, muzzle: 0, discT: S.disc.every * 0.6 });
    if (u.vegeta) list.push({ type: 'vegeta', side: 1, row: 0, fireT: 0, muzzle: 0, galickT: 8 });
    if (u.piccolo) list.push({ type: 'piccolo', side: -1, row: 1, fireT: 0, muzzle: 0, sbcT: S.sbc.every * 0.5 });
    if (u.trunks) list.push({ type: 'trunks', side: 1, row: 1, fireT: 0, muzzle: 0, trunksT: S.trunks.every * 0.7 });
    return list;
  }

  // mua phòng tuyến Capsule Corp: 'fence' | 'cannon' | 'nyoibo'
  buyCapsule(kind) {
    if (!this.world) return false;
    const u = this.meta.up;
    if (kind === 'nyoibo') {
      const N = this.cfg.NYOIBO, lv = u.nyoibo | 0;
      if (lv >= N.max || this.meta.gold < N.perLevel(lv)) return false;
      this.meta.gold -= N.perLevel(lv); u.nyoibo = lv + 1;
      this.world.nyoibo = u.nyoibo;
      WD.Audio.upgrade(); this._save();
      this.hooks.onHud && this.hooks.onHud(this._hudState());
      return true;
    }
    const cc = this.cfg.COSTS.capsule[kind];
    const lv = u[kind] | 0;
    if (lv >= cc.max) return false;
    const cost = cc.perLevel(lv);
    if (this.meta.gold < cost) return false;
    this.meta.gold -= cost; u[kind] = lv + 1;
    if (kind === 'fence') this.world.fence = u.fence;
    if (kind === 'cannon') { this.world.cannon = u.cannon; this.fx && (this.fx.cannonT = 0.2); }
    WD.Audio.upgrade(); this._save();
    this.hooks.onHud && this.hooks.onHud(this._hudState());
    return true;
  }

  // Gậy Như Ý: mỗi 12s thọc ngang từ ban công hất văng 1-2 quái ở cột cao nhất
  _nyoibo() {
    const cfg = this.cfg, w = this.world, N = cfg.NYOIBO;
    // tìm đỉnh cột cao nhất
    let best = -1, bh = 0;
    for (let i = 0; i < w.nCols; i++) if (w.cols[i] > bh) { bh = w.cols[i]; best = i; }
    if (best < 0) return;
    const cx = w.colX0 + best * cfg.COL_W + cfg.COL_W / 2;
    const wallTopY = cfg.GROUND_Y - w.wallH * cfg.PX_PER_M;
    const py = wallTopY + 76;   // ban công
    const px = cfg.WALL_X + cfg.WALL_W - 10;
    let hit = 0;
    const cands = w.monsters
      .filter(m => m.state === 'walk' && Math.abs(m.x - cx) < cfg.COL_W * 2.2)
      .sort((a, b) => a.y - b.y);   // con cao nhất trước
    for (const m of cands.slice(0, 2)) {
      m.pushR = N.pushR; m.kbx = 0;
      WD.Physics.damageMonster(w, m, Math.round(N.dmg * this._zfMul()), 20, false, 'other');
      hit++;
    }
    this.fx.nyoiboFx = { x: px, y: py, tx: cx, t: 0 };
    this._text(cx, py - 90, 'NYOIBO!', '#ff5252', 20);
    if (hit) { WD.Audio.nyoibo(); this.fx.shake = Math.max(this.fx.shake, 0.25); }
  }

  // ---------- Beam Clash: đọ chưởng với Boss ----------
  // Kích hoạt khi boss vào tầm giữa & máu ≤60% (mỗi boss 1 lần)
  _checkClash() {
    const cfg = this.cfg, cl = cfg.CLASH;
    for (const m of this.world.monsters) {
      if (!m.boss || m.clashDone || m.state === 'dead') continue;
      if (m.x < cfg.VIEW_W * cl.rangeX && m.hp <= m.maxHp * cl.hpTrigger) {
        this._startClash(m);
        return;
      }
    }
  }

  _startClash(m) {
    m.clashDone = true;
    m.clashHold = true;
    this.fx.clash = {
      boss: m, t: 0, dur: this.cfg.CLASH.dur + Math.random() * 1.5,
      orb: 0.5, pushT: 0, beamColor: this._bossBeamColor(m),
    };
    this.fx.beam = null; this.fx.bomb = null;
    this._banner('BEAM CLASH!', '#ffd54f');
    WD.Audio.clashCharge();
    this.hooks.onHud && this.hooks.onHud(this._hudState());
  }

  _bossBeamColor(m) {
    const b = this.cfg.BOSSES.find(bb => bb.sprite === m.sprite);
    return (b && b.beamColor) || '#ff5252';
  }

  // mỗi click trái / Space = đẩy điểm giao về phía Boss
  _clashPush() {
    const c = this.fx.clash;
    if (!c) return;
    c.orb = Math.min(1, c.orb + this.cfg.CLASH.push * (1 + this.meta.up.form * 0.12 + this.meta.up.kame * 0.06));
    c.pushT = 0.6;
    WD.Audio.click();
  }

  _updateClash(dt) {
    const c = this.fx.clash, cfg = this.cfg, cl = cfg.CLASH;
    c.t += dt;
    if (c.pushT > 0) c.pushT -= dt;
    // boss dồn lực: orb trôi về phía Goku (giảm dần)
    c.orb -= cl.drift * dt * (1 + c.t * 0.15);
    c.orb = Math.max(0, Math.min(1, c.orb));
    if (c.orb >= cl.winOrb) { this._endClash(true); return; }
    if (c.orb <= cl.loseOrb || c.t >= c.dur) { this._endClash(false); return; }
  }

  _endClash(win) {
    const c = this.fx.clash, cfg = this.cfg, cl = cfg.CLASH, w = this.world, fx = this.fx;
    const m = c.boss;
    fx.clash = null;
    if (m) m.clashHold = false;
    if (win) {
      // Goku thắng: nổ lớn sát thương boss + dọn quái gần + thưởng vàng
      const form = cfg.FORMS[this.meta.up.form] || cfg.FORMS[0];
      const dmg = cl.winDmg * (1 + this.meta.up.form * 0.3 + this.meta.up.kame * 0.15);
      WD.Physics.damageMonster(w, m, dmg, 200, false, 'other');
      for (const j of w.monsters) {
        if (j !== m && j.state !== 'dead' && Math.abs(j.x - m.x) < 320) {
          WD.Physics.damageMonster(w, j, cl.winAoe, 80, false, 'other');
        }
      }
      this.meta.gold += cl.winGold;
      this._burst(m.x, m.y - m.mH * 0.5, '#ffd54f', 40);
      this._ring(m.x, m.y - m.mH * 0.5, 260);
      this._text(m.x, m.y - m.mH - 60, 'CLASH WIN!', '#ffd54f', 30);
      fx.shake = Math.max(fx.shake, 0.5);
      WD.Audio.clashWin();
    } else {
      // thua: tường mất 3-4 HP
      const hp = cl.loseHpMin + Math.floor(Math.random() * (cl.loseHpMax - cl.loseHpMin + 1));
      w.wallHP = Math.max(0, w.wallHP - hp);
      w.events.push({ type: 'wallhit', x: m ? m.x : cfg.VIEW_W * 0.6, y: cfg.GROUND_Y - 100 });
      if (w.wallHP <= 0) w.events.push({ type: 'gameover' });
      this._text(cfg.VIEW_W / 2, 160, `CLASH THUA! -${hp} HP`, '#ff5252', 26);
      fx.shake = Math.max(fx.shake, 0.7);
      WD.Audio.clashLose();
    }
    this.hooks.onHud && this.hooks.onHud(this._hudState());
  }

  castAtTop() {
    if (!this.fx) return;
    const tgt = WD.Physics.topTarget(this.world);
    if (tgt) this._castBombAt(tgt.x, tgt.y - tgt.mH * 0.5);
    else this._castBombAt(this.cfg.VIEW_W * 0.7, this.cfg.GROUND_Y - 200);
    this.fx.armed = false;
    this.hooks.onHud && this.hooks.onHud(this._hudState());
  }

  armBomb() {
    if (!this.fx || this.fx.bombCd > 0) return;
    this.fx.armed = !this.fx.armed;
    WD.Audio.click();
    this.hooks.onHud && this.hooks.onHud(this._hudState());
  }

  // ---------- kinh tế ----------
  _costWall() { return this.cfg.COSTS.wallPerLevel(this.meta.up.wall); }
  _costKame() { return this.cfg.COSTS.kame.perLevel(this.meta.up.kame); }
  _costBomb() { return this.cfg.COSTS.bomb.perLevel(this.meta.up.bomb); }
  _costForm() {
    const f = this.cfg.FORMS[this.meta.up.form + 1];
    return f ? f.cost : Infinity;
  }

  buy(kind) {
    if (!this.world) return false;
    const u = this.meta.up, M = this.meta;
    let cost = 0, ok = false;
    switch (kind) {
      case 'wall': {
        cost = this._costWall();
        const wMax = this.cfg.WALL_MAX_LV || 30;
        if (u.wall < wMax && M.gold >= cost) {
          M.gold -= cost; u.wall++;
          this.world.wallH = Math.min(this.cfg.WALL_MAX_H,
            this.cfg.WALL_BASE_H + u.wall * this.cfg.COSTS.wallHeightPerLevel + this._wallBonus());
          // v17: đôn tường → +2 Max HP & giữ HP, hiệu ứng bụi xi măng + âm xây
          this.world.wallMaxHP += 2; this.world.wallHP = Math.min(this.world.wallMaxHP, this.world.wallHP + 2);
          this.fx.wallUpFx = { t: 0 };
          WD.Audio.wallUp && WD.Audio.wallUp();
          ok = true;
        }
        break;
      }
      case 'form': {
        const f = this.cfg.FORMS[u.form + 1];
        if (f && M.gold >= f.cost) {
          M.gold -= f.cost; u.form++;
          this.fx.goku.formIdx = u.form;
          this._burst(this._gokuHand().x, this._gokuHand().y, '#ffd54f', 20);
          this._text(this._gokuHand().x, this._gokuHand().y - 60, f.name + '!', '#ffd54f', 22);
          WD.Audio.transform();
          ok = true;
        }
        break;
      }
      case 'kame':
        cost = this._costKame();
        if (M.gold >= cost) { M.gold -= cost; u.kame++; ok = true; }
        break;
      case 'bomb':
        cost = this._costBomb();
        if (M.gold >= cost) { M.gold -= cost; u.bomb++; ok = true; }
        break;
      case 'krillin':
        if (!u.krillin && M.gold >= this.cfg.COSTS.zfighters.krillin.cost) {
          M.gold -= this.cfg.COSTS.zfighters.krillin.cost; u.krillin = true;
          this.fx.allies.push({ type: 'krillin', side: -1, fireT: 0, muzzle: 0 });
          ok = true;
        }
        break;
      case 'vegeta':
        if (!u.vegeta && M.gold >= this.cfg.COSTS.zfighters.vegeta.cost) {
          M.gold -= this.cfg.COSTS.zfighters.vegeta.cost; u.vegeta = true;
          this.fx.allies.push({ type: 'vegeta', side: 1, row: 0, fireT: 0, muzzle: 0, galickT: 6 });
          ok = true;
        }
        break;
      case 'piccolo':
        if (!u.piccolo && M.gold >= this.cfg.COSTS.zfighters.piccolo.cost) {
          M.gold -= this.cfg.COSTS.zfighters.piccolo.cost; u.piccolo = true;
          this.fx.allies.push({ type: 'piccolo', side: -1, row: 1, fireT: 0, muzzle: 0, sbcT: 4 });
          ok = true;
        }
        break;
      case 'trunks':
        if (!u.trunks && M.gold >= this.cfg.COSTS.zfighters.trunks.cost) {
          M.gold -= this.cfg.COSTS.zfighters.trunks.cost; u.trunks = true;
          this.fx.allies.push({ type: 'trunks', side: 1, row: 1, fireT: 0, muzzle: 0, trunksT: 6 });
          ok = true;
        }
        break;
      case 'zflv': {
        const Z = this.cfg.COSTS.ZF_LV;
        const lv = u.zfLv | 0;
        if (u.trunks && lv < Z.max) {
          const cost = Z.costLv(lv);
          if (M.gold >= cost) { M.gold -= cost; u.zfLv = lv + 1; ok = true; }
        }
        break;
      }
    }
    if (ok) { WD.Audio.upgrade(); this._save(); }
    this.hooks.onHud && this.hooks.onHud(this._hudState());
    return ok;
  }

  // ---------- v14: mua vũ khí / trang bị / vĩnh viễn ----------
  buyWeapon(kind) {
    const W = this.cfg.WEAPONS[kind];
    if (!W) return false;
    this.meta.wp = this.meta.wp || {};
    const lv = this.meta.wp[kind] | 0;
    if (lv >= W.max) return false;
    const cost = W.perLevel(lv);
    if (this.meta.gold < cost) return false;
    this.meta.gold -= cost;
    this.meta.wp[kind] = lv + 1;
    WD.Audio.shopBuy && WD.Audio.shopBuy();
    this._save();
    this.hooks.onHud && this.hooks.onHud(this._hudState());
    return true;
  }
  buyGear(kind) {
    const G = this.cfg.GEAR[kind];
    if (!G) return false;
    this.meta.gear = this.meta.gear || {};
    const lv = this.meta.gear[kind] | 0;
    if (lv >= G.max) return false;
    const cost = G.perLevel(lv);
    if (this.meta.gold < cost) return false;
    this.meta.gold -= cost;
    this.meta.gear[kind] = lv + 1;
    // Giáp Gia Cố: cập nhật Max HP tường ngay trong ván
    if (kind === 'armor') {
      const nh = this._wallMaxHP();
      this.world.wallHP += nh - this.world.wallMaxHP;
      this.world.wallMaxHP = nh;
    }
    WD.Audio.shopBuy && WD.Audio.shopBuy();
    this._save();
    this.hooks.onHud && this.hooks.onHud(this._hudState());
    return true;
  }
  buyPower(kind) {
    const P = this.cfg.POWER.items[kind];
    if (!P) return false;
    this.meta.pwr = this.meta.pwr || { pts: 0 };
    const lv = this.meta.pwr[kind] | 0;
    const max = P.max || 99;
    if (lv >= max) return false;
    const cost = P.cost(lv);
    if ((this.meta.pwr.pts | 0) < cost) return false;
    this.meta.pwr.pts -= cost;
    this.meta.pwr[kind] = lv + 1;
    WD.Audio.powerCrystal && WD.Audio.powerCrystal();
    this._save();
    this.hooks.onHud && this.hooks.onHud(this._hudState());
    return true;
  }
  setSurvival(on) {
    this.meta.up.survival = !!on;
    this._save();
    this.hooks.onHud && this.hooks.onHud(this._hudState());
  }

  // ---------- HUD state ----------
  _gokuHand() {
    const cfg = this.cfg;
    const wallTopY = cfg.GROUND_Y - this.world.wallH * cfg.PX_PER_M;
    return { x: cfg.WALL_X + cfg.WALL_W / 2 + 56, y: wallTopY - 10 - 80 };
  }

  kiPerSec() {
    const u = this.meta.up, c = this.cfg;
    const form = c.FORMS[u.form] || c.FORMS[0];
    let v = form.fireRate * form.dmg;
    if (u.krillin) v += (1 / 0.45) * 2 + this.cfg.COSTS.ZF_SKILL.disc.dmg / this.cfg.COSTS.ZF_SKILL.disc.every;
    if (u.vegeta) v += (1 / 0.9) * 7 + 30 / 12;
    if (u.piccolo) v += this.cfg.COSTS.ZF_SKILL.sbc.dps * 0.35 / this.cfg.COSTS.ZF_SKILL.sbc.every;
    if (u.trunks) v += this.cfg.COSTS.ZF_SKILL.trunks.dmg / this.cfg.COSTS.ZF_SKILL.trunks.every;
    v += (u.cannon | 0) * this.cfg.COSTS.capsule.cannon.dps;   // Pháo Ki mini Capsule
    v += c.COSTS.kame.dps * 0.35 * (u.kame + 1) * 0.4 + 8;
    v += 10 * (((this.meta.gear && this.meta.gear.core) | 0));   // Lõi Ki Nén
    return Math.round(v * 10) / 10;
  }

  _hudState() {
    const u = this.meta.up, c = this.cfg;
    const form = c.FORMS[u.form] || c.FORMS[0];
    const nextForm = c.FORMS[u.form + 1];
    return {
      gold: this.meta.gold, dragons: this.meta.dragons, kills: this.fx.kills, shards: this.meta.shards | 0,
      wave: this.fx.wave, zone: c.ZONES[Math.floor((this.fx.wave - 1) / c.SPAWN.bossEvery) % c.ZONES.length],
      wallHP: this.world.wallHP, wallMaxHP: this.world.wallMaxHP,
      wallH: this.world.wallH, wallMaxH: c.WALL_MAX_H,
      kiPerSec: this.kiPerSec(),
      form: { name: form.name, idx: u.form, next: nextForm ? nextForm.name : 'MAX', nextCost: this._costForm() },
      kame: { lv: u.kame, width: c.COSTS.kame.width(u.kame), cd: Math.max(0, this.fx.kameCd), cdMax: c.COSTS.kame.cooldown(u.kame), cost: this._costKame() },
      bomb: { lv: u.bomb, cd: Math.max(0, this.fx.bombCd), cdMax: c.COSTS.bomb.cooldown(u.bomb), cost: this._costBomb(), armed: this.fx.armed, ready: this.fx.bombCd <= 0 },
      zf: { krillin: u.krillin, vegeta: u.vegeta, piccolo: u.piccolo, trunks: u.trunks },
      capsule: {
        fence: { lv: u.fence | 0, max: c.COSTS.capsule.fence.max, cost: (u.fence | 0) < c.COSTS.capsule.fence.max ? c.COSTS.capsule.fence.perLevel(u.fence | 0) : null },
        cannon: { lv: u.cannon | 0, max: c.COSTS.capsule.cannon.max, cost: (u.cannon | 0) < c.COSTS.capsule.cannon.max ? c.COSTS.capsule.cannon.perLevel(u.cannon | 0) : null },
        nyoibo: { lv: u.nyoibo | 0, max: c.NYOIBO.max, cost: (u.nyoibo | 0) < c.NYOIBO.max ? c.NYOIBO.perLevel(u.nyoibo | 0) : null },
      },
      up: u,
      survival: this.meta.up.survival !== false,
      wp: Object.keys(this.cfg.WEAPONS).map(k => {
        const W = this.cfg.WEAPONS[k];
        const owned = (this.meta.wp && this.meta.wp[k]) | 0;
        const lv = this._wpLv(k);
        return { kind: k, name: W.name, lv, max: W.max,
          cost: owned < W.max ? W.perLevel(owned) : null,
          ready: lv > 0 };
      }),
      gear: Object.keys(this.cfg.GEAR).map(k => {
        const G = this.cfg.GEAR[k];
        const lv = (this.meta.gear && this.meta.gear[k]) | 0;
        return { kind: k, name: G.name, desc: G.desc, lv, max: G.max,
          cost: lv < G.max ? G.perLevel(lv) : null };
      }),
      pwr: { pts: (this.meta.pwr && this.meta.pwr.pts) | 0,
        items: Object.keys(this.cfg.POWER.items).map(k => {
          const P = this.cfg.POWER.items[k];
          const lv = (this.meta.pwr && this.meta.pwr[k]) | 0;
          return { kind: k, name: P.name, desc: P.desc, lv, max: P.max || 99,
            cost: lv < P.max ? P.cost(lv) : null };
        }) },
      speed: this.speed, muted: WD.Audio.muted,
      kaioken: { t: Math.max(0, this.fx.kaiokenT), cd: Math.max(0, this.fx.kaiokenCd), cdMax: c.KAIKO.cooldown, active: this.fx.kaiokenT > 0 },
      senzu: this.meta.senzu | 0,
      shenron: { can: (this.meta.dragons | 0) >= this.cfg.COSTS.SHENRON.need, dragons: this.meta.dragons | 0 },
      zfLv: this.meta.up.zfLv | 0,
      autoBomb: !!this.meta.up.autoBomb,
      endless: !!this.fx.endless,
      prestige: this.meta.prestige || { gold: 0, wall: 0, cd: 0, heal: 0 },
      clash: this.fx.clash ? { orb: this.fx.clash.orb, t: this.fx.clash.t, dur: this.fx.clash.dur, color: this.fx.clash.beamColor, pushT: this.fx.clash.pushT } : null,
      gameOver: this.world.wallHP <= 0,
    };
  }

  _banner(txt, color = '#fff') {
    this.fx.banner = { txt, color, t: 0 };
    this.fx.bannerT = 2.2;
  }

  // ---------- vòng lặp ----------
  _loop(now) {
    if (!this.running) return;
    this.raf = requestAnimationFrame(t => this._loop(t));
    if (this.paused) { this.last = now; return; }
    let dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    dt *= this.speed;
    this._update(dt);
    this._render(now / 1000);
    this._hudT += dt;
    if (this._hudT > 0.25) { this._hudT = 0; this.hooks.onHud && this.hooks.onHud(this._hudState()); }
  }

  _update(dt) {
    const w = this.world, fx = this.fx, cfg = this.cfg;
    if (!fx.buffs) fx.buffs = {};   // tương thích fx stub trong test
    // Shenron / Victory: đóng băng mô phỏng, chỉ render (rồng + overlay)
    if (fx.shenron || fx.victory) { fx.shenron && (fx.shenron.t += dt); return; }
    WD.Physics.update(w, dt);

    // ----- spawn wave (quota-based) -----
    fx.spawnT -= dt;
    fx.waveT += dt;
    if (fx.toSpawn > 0 && fx.spawnT <= 0) {
      const n = Math.min(fx.toSpawn, 1 + (Math.random() < 0.45 ? 1 : 0));
      this._spawnSome(n);
      fx.toSpawn -= n;
      const decay = Math.pow(cfg.SPAWN.intervalDecay, fx.wave - 1);
      fx.spawnT = Math.max(cfg.SPAWN.minInterval,
        cfg.SPAWN.baseInterval * decay * (0.7 + Math.random() * 0.6));
    }
    // hết quota & dọn sạch → wave tiếp
    if (fx.toSpawn === 0 && WD.Physics.aliveCount(w) === 0) {
      fx.wave++;
      fx.toSpawn = this._waveQuota(fx.wave);
      fx.bossSpawned = false;
      w.zone = cfg.zoneOfWave(fx.wave);
      const zone = cfg.ZONES[w.zone];
      this._banner(`WAVE ${fx.wave} — ${zone}`, '#ffd54f');
      // điều ước Shenron: hồi HP sau mỗi wave (+ Giáp Gia Cố)
      const hpw = this._healWave() + this._armorHeal();
      if (hpw > 0) {
        w.wallHP = Math.min(w.wallMaxHP, w.wallHP + hpw);
        this._text(cfg.VIEW_W / 2, 170, `+${hpw} HP WALL`, '#69f0ae', 18);
      }
      if (fx.wave > this.meta.bestWave) { this.meta.bestWave = fx.wave; this._save(); }
      // Trăng Đỏ (Blood Moon): mỗi 10 wave từ wave 10 — quái nhanh +20%, vàng ×2, thả Oozaru
      fx.bloodMoon = fx.wave >= cfg.BLOODMOON.fromWave && fx.wave % cfg.BLOODMOON.every === 0;
      fx.oozaruSpawned = false;
      if (fx.bloodMoon) {
        this._banner('TRĂNG ĐỎ — BLOOD MOON!', '#ff5252');
        WD.Audio.alarm();
      }
      if (fx.wave % 4 === 0) {
        fx.texts.push({ x: cfg.VIEW_W / 2, y: 200, txt: 'THEY KEEP CLIMBING!', color: '#ff8a80', t: 0, life: 2.4, size: 26, rot: -0.06 });
        this._launchShip();   // tàu Frieza thả lính giữa bãi
      }
    }

    // ----- Goku bắn (Kaioken ×2.5 nếu đang bật) -----
    const form = cfg.FORMS[this.meta.up.form] || cfg.FORMS[0];
    fx.goku.fireT += dt * (fx.kaiokenT > 0 ? cfg.KAIKO.rateMul : 1);
    const interval = 1 / form.fireRate;
    while (fx.goku.fireT >= interval) {
      fx.goku.fireT -= interval;
      this._fireBolt(form.dmg, '#ffd54f', 1);
      fx.goku.muzzle = 0.08;
    }
    if (fx.goku.muzzle > 0) fx.goku.muzzle -= dt;
    if (fx.clickCd > 0) fx.clickCd -= dt;
    if (fx.kaiokenT > 0) fx.kaiokenT -= dt;
    if (fx.kaiokenCd > 0) fx.kaiokenCd -= dt;

    // ----- Beam Clash với Boss -----
    if (fx.clash) this._updateClash(dt);
    else this._checkClash();

    // ----- phi thuyền Frieza thả lính -----
    if (fx.ship) this._updateShip(dt);

    // ----- Z-Fighters (kỹ năng riêng từng người) -----
    const ZS = cfg.COSTS.ZF_SKILL;
    for (const a of fx.allies) {
      a.fireT -= dt;
      if (a.type === 'vegeta') {
        a.galickT -= dt;
        if (a.galickT <= 0) { a.galickT = 12 * this._zfCdMul(); this._fireGalick(); }
      }
      if (a.type === 'krillin') {
        a.discT -= dt;
        if (a.discT <= 0) { a.discT = ZS.disc.every * this._zfCdMul(); this._fireDisc(a); }
      }
      if (a.type === 'piccolo') {
        a.sbcT -= dt;
        if (a.sbcT <= 0) { a.sbcT = ZS.sbc.every * this._zfCdMul(); this._fireSbc(a); }
      }
      if (a.type === 'trunks') {
        a.trunksT -= dt;
        if (a.trunksT <= 0) { a.trunksT = ZS.trunks.every * this._zfCdMul(); this._trunksWave(a); }
      }
      if (a.fireT <= 0) {
        const zfInt = a.type === 'krillin' ? 0.45 : (a.type === 'piccolo' || a.type === 'trunks' ? 1.0 : 0.9);
        a.fireT = zfInt * this._zfCdMul();   // nâng cấp Z-Fighters: giảm nhẹ CD
        a.muzzle = 0.08;
        const dmg = (a.type === 'krillin' ? 2 : (a.type === 'vegeta' ? 7 : 4)) * this._zfMul();
        const col = a.type === 'krillin' ? '#ffab91' : (a.type === 'vegeta' ? '#4dd2ff' : '#c8ff4d');
        this._fireBolt(dmg, col, 0.8, a.side, a.row || 0);
      }
      if (a.muzzle > 0) a.muzzle -= dt;
    }

    // ----- Special Beam Cannon của Piccolo (xuyên giáp, ưu tiên Boss/RR) -----
    if (fx.sbc) {
      const s = fx.sbc;
      s.t -= dt;
      const z = cfg.COSTS.ZF_SKILL.sbc;
      const beam = { x0: s.x0, y0: s.y0, x1: s.x1, y1: s.y1, halfW: z.halfW };
      WD.Physics.beamDamage(w, beam, z.halfW, z.dps * 5, dt, 10, { pierce: true, src: 'zf' });
      if (s.t <= 0) fx.sbc = null;
    }

    // ----- Pháo Ki mini Capsule Corp -----
    const cannLv = this.meta.up.cannon | 0;
    if (cannLv > 0) {
      fx.cannonT -= dt;
      if (fx.cannonT <= 0) { fx.cannonT = cfg.COSTS.capsule.cannon.interval; this._fireCannon(); }
    }

    // ----- v13: vật phẩm, Puar, Fever, Nyoibo, Oozaru slam -----
    if (fx.feverT > 0) fx.feverT -= dt;
    if (!fx.items) fx.items = [];
    if (fx.items.length) {
      for (const it of fx.items) { it.t += dt; it.life -= dt; }
      fx.items = fx.items.filter(it => it.life > 0);
    }
    this._updatePuar(dt);
    // Nyoibo: mỗi 12s thọc gậy hất quái cột cao nhất
    if ((this.meta.up.nyoibo | 0) > 0) {
      fx.nyoiboT -= dt;
      if (fx.nyoiboT <= 0) { fx.nyoiboT = cfg.NYOIBO.every; this._nyoibo(); }
    }
    if (fx.nyoiboFx) { fx.nyoiboFx.t += dt; if (fx.nyoiboFx.t > 0.5) fx.nyoiboFx = null; }
    // Oozaru: dậm đất định kỳ — quái gần bị hất
    fx.oozaruSlamT -= dt;
    if (fx.oozaruSlamT <= 0) {
      const oz = w.monsters.find(m => m.kind === 'oozaru' && m.state !== 'dead');
      fx.oozaruSlamT = cfg.OOZARU.slamEvery;
      if (oz) {
        const R = cfg.OOZARU.radius;
        for (const m of w.monsters) {
          if (m.state !== 'walk' || Math.abs(m.x - oz.x) > R || Math.abs(m.y - oz.y) > R * 1.4) continue;
          m.pushR = Math.max(m.pushR || 0, cfg.OOZARU.pushR); m.kbx = 0;
        }
        fx.shake = Math.max(fx.shake, 0.5);
        WD.Audio.oozaruSlam();
      }
    }

    // ----- Hàng rào điện: giật điện nhẹ quái sát chân tường (+Sét Lan) -----
    if (w.fence > 0) {
      const fd = cfg.COSTS.capsule.fence;
      const chainN = fx.buffs.fencechain ? 2 : 0;
      for (const m of w.monsters) {
        if (m.state !== 'walk' || m.x > cfg.WALL_X + cfg.WALL_W + 70) continue;
        m._shock = (m._shock || 0) + fd.shockDps * w.fence * dt;
        if (m._shock >= 1) {
          m._shock -= 1;
          WD.Physics.damageMonster(w, m, fd.shockDps * w.fence, 0, false, 'other');
          // Sét Lan: giật thêm 2 quái lân cận
          if (chainN) {
            const near = w.monsters
              .filter(j => j !== m && j.state !== 'dead' && Math.abs(j.x - m.x) < 130 && Math.abs(j.y - m.y) < 130)
              .slice(0, chainN);
            for (const j of near) WD.Physics.damageMonster(w, j, fd.shockDps * w.fence * 0.6, 0, false, 'other');
          }
          this._spark(m.x, m.y - m.mH * 0.4, '#40c4ff');
        }
      }
    }

    // ----- Kamehameha (tự động theo hồi chiêu) -----
    fx.kameCd -= dt;
    const kLv = this.meta.up.kame;
    if (fx.kameCd <= 0 && !fx.beam && !fx.clash && WD.Physics.aliveCount(w) > 0) {
      this._fireKame();
    }
    if (fx.beam) {
      fx.beam.t -= dt;
      const halfW = fx.beam.halfW;
      WD.Physics.beamDamage(w, fx.beam, halfW,
        (fx.beam.galick ? 40 : cfg.COSTS.kame.dps * (1 + kLv * 0.15)), dt, 30,
        { getCrit: m => this._rollCrit(m), critMul: this._critMul(), src: fx.beam.galick ? 'zf' : 'kame',
          onTick: (m, dmg, crit) => this._dmgNum(m, dmg, crit) });
      if (fx.beam.t <= 0) fx.beam = null;
    }

    // ----- Spirit Bomb (auto nếu bật) -----
    fx.bombCd -= dt;
    if (fx.bomb) this._updateBomb(dt);
    this._maybeAutoBomb();

    // ----- bolts (Destructo-Disc xuyên 5 con) -----
    for (const bl of fx.bolts) {
      bl.x += bl.vx * dt; bl.y += bl.vy * dt; bl.life -= dt;
      // v14: vệt đuôi chổi + rocket chạm đất nổ
      if (!bl.trail) bl.trail = [];
      bl.trail.push({ x: bl.x, y: bl.y });
      if (bl.trail.length > 6) bl.trail.shift();
      if (bl.rocket && bl.y > cfg.GROUND_Y - 14) { this._rocketBoom(bl, null); continue; }
      if (bl.disc) {
        let sliced = false;
        for (const m of w.monsters) {
          if (m.state === 'dead' || bl.hitIds.has(m.id)) continue;
          if (bl.hitIds.size >= 5) { bl.life = 0; break; }   // 3 đĩa share hitIds → tối đa 5 con duy nhất
          const dx = m.x - bl.x, dy = (m.y - m.mH * 0.5) - bl.y;
          if (dx * dx + dy * dy < (bl.r * 1.5 + m.mH * 0.4) ** 2) {
            bl.hitIds.add(m.id); bl.hitsLeft--;
            const died = WD.Physics.damageMonster(w, m, bl.dmg, 40, false, 'zf');
            if (!died) this._dmgNum(m, bl.dmg, false);
            this._spark(bl.x, bl.y, '#4dd2ff');
            sliced = true;
            if (bl.hitsLeft <= 0) { bl.life = 0; break; }
          }
        }
        if (sliced && bl.hitsLeft > 0) bl.life = Math.max(bl.life, 0.4);
        continue;
      }
      for (const m of w.monsters) {
        if (m.state === 'dead') continue;
        if (bl.pierceIds && bl.pierceIds.has(m.id)) continue;
        const dx = m.x - bl.x, dy = (m.y - m.mH * 0.5) - bl.y;
        if (dx * dx + dy * dy < (bl.r + m.mH * 0.38) ** 2) {
          // Tên lửa Hoi-Poi: nổ lan AoE thay vì sát thương đơn
          if (bl.rocket) { this._rocketBoom(bl, m); break; }
          const crit = this._rollCrit(m);
          // Android 19: hấp thụ ~30% đòn Ki thường của Goku — crit/xuyên/đòn khác bỏ qua
          if (m.kind === 'android19' && bl.src === 'goku' && !crit &&
              Math.random() < cfg.ANDROID.absorb) {
            m._hitT = w.time; m.flash = 0.12;
            this._text(m.x, m.y - m.mH - 16, 'ABSORB!', '#ffffff', 15);
            WD.Audio.click();
            if (bl.pierceIds) { bl.pierceIds.add(m.id); bl.pierceLeft--; if (bl.pierceLeft <= 0) { bl.life = 0; } }
            continue;
          }
          const dmg = bl.dmg * (crit ? this._critMul() : 1);
          const died = WD.Physics.damageMonster(w, m, dmg, bl.kb, false, bl.src || 'goku');
          if (!died) this._dmgNum(m, dmg, crit);
          // v14: đạn xuyên (Ki Slash/Kienzan/Laser) — ghi id đã trúng, không chết
          if (bl.pierceIds) {
            bl.pierceIds.add(m.id);
            bl.pierceLeft--;
            this._spark(bl.x, bl.y, crit ? '#ffab40' : bl.color);
            if (bl.pierceLeft <= 0) bl.life = 0;
            continue;
          }
          bl.life = 0;
          // buff Đạn Nảy: nảy sang quái gần nhất (50% dmg, 1 lần/viên)
          if (!died && bl.src === 'goku' && fx.buffs.bounce && !bl.bounced) {
            bl.bounced = true;
            let near = null, nd = 1e9;
            for (const j of w.monsters) {
              if (j === m || j.state === 'dead') continue;
              const d = Math.hypot(j.x - m.x, j.y - m.y);
              if (d < nd) { nd = d; near = j; }
            }
            if (near && nd < 150) {
              WD.Physics.damageMonster(w, near, dmg * 0.5, 0, false, 'goku');
              this._spark(near.x, near.y - near.mH * 0.5, '#8ecbff');
            }
          }
          this._spark(bl.x, bl.y, crit ? '#ffab40' : bl.color);
          this._ring(bl.x, bl.y, 26);
          break;
        }
      }
    }
    fx.bolts = fx.bolts.filter(b => b.life > 0 && b.x < cfg.VIEW_W + 40);

    // ----- fx timers -----
    for (const n of fx.dmgNums) n.t += dt;
    if (fx.dmgNums.length && fx.dmgNums[0].t >= fx.dmgNums[0].life) {
      fx.dmgNums = fx.dmgNums.filter(n => n.t < n.life);
    }
    for (const p of fx.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 300 * dt; p.life -= dt; }
    fx.particles = fx.particles.filter(p => p.life > 0);
    for (const tx of fx.texts) tx.t += dt;
    fx.texts = fx.texts.filter(tx => tx.t < tx.life);
    // v17: wallUpFx timer
    if (fx.wallUpFx) { fx.wallUpFx.t += dt * 1.4; if (fx.wallUpFx.t > 1) fx.wallUpFx = null; }
    // v14: shockwave rings
    if (!fx.rings) fx.rings = [];
    for (const r of fx.rings) r.t += dt;
    fx.rings = fx.rings.filter(r => r.t < r.life);
    for (const g of fx.gokuList || []) if (g.recoil) g.recoil = Math.max(0, g.recoil - dt * 2);
    if (fx.goku && fx.goku.recoil) fx.goku.recoil = Math.max(0, fx.goku.recoil - dt * 2);

    // ----- v14: Kho Vũ Khí — tự động theo cooldown -----
    if (!fx.wpCd) fx.wpCd = { laser: 0, slash: 0, kienzan: 0, bazooka: 0, scatter: 0 };
    const wcd = fx.wpCd;
    for (const k of Object.keys(wcd)) {
      const lv = this._wpLv(k);
      if (lv <= 0) { wcd[k] = 0; continue; }
      wcd[k] -= dt;
      if (wcd[k] <= 0) {
        const W = cfg.WEAPONS[k];
        wcd[k] = W.every * this._gearCd() / (1 + lv * 0.04);
        this['_fire' + k[0].toUpperCase() + k.slice(1)](lv);
      }
    }
    if (fx.shake > 0) fx.shake = Math.max(0, fx.shake - dt * 3);
    if (fx.bannerT > 0) { fx.bannerT -= dt; if (fx.bannerT <= 0) fx.banner = null; }

    // ----- cảnh báo sát đỉnh -----
    const pileM = WD.Physics.maxPileM(w);
    const danger = pileM > world_wallH(this) * 0.8;
    if (danger) {
      this.alarmT -= dt;
      if (this.alarmT <= 0) { this.alarmT = 2.2; WD.Audio.alarm(); }
    }

    // focus tự gỡ khi quái chết/bị lọc khỏi world
    if (fx.focus && (fx.focus.state === 'dead' || !w.monsters.includes(fx.focus))) fx.focus = null;

    // ----- consume events -----
    for (const ev of w.events) {
      if (ev.type === 'kill' || ev.type === 'bossdie') {
        // vàng: prestige × Sốt Vàng ×2 × Trăng Đỏ ×2
        const gm = this._goldMul() * (fx.feverT > 0 ? cfg.CAPSULE.feverMul : 1) * (fx.bloodMoon ? cfg.BLOODMOON.goldMul : 1);
        this.meta.gold += Math.round(ev.gold * gm);
        this.meta.kills += ev.type === 'bossdie' ? 1 : 0;
        fx.kills++;
        this._burst(ev.x, ev.y, ev.boss ? '#ff5252' : '#9be15d', ev.boss ? 26 : 10);
        this._text(ev.x, ev.y - 20, '+' + Math.round(ev.gold * gm), '#ffd54f', ev.boss ? 20 : 13);
        // v13: vật phẩm rơi — Capsule / Mảnh Ngọc (tỉ lệ đã roll lúc spawn)
        if (ev.capsule) this._dropItem('capsule', ev.x, cfg.GROUND_Y - 10);
        if (ev.shard > 0) this._dropItem('shard', ev.x, cfg.GROUND_Y - 10, ev.shard);
        if (ev.boss) {
          this.meta.dragons++;
          fx.bossKills = (fx.bossKills | 0) + 1;
          this._text(ev.x, ev.y - 50, 'NGỌC RỒNG +1', '#69f0ae', 18);
          this._gainSenzu(1, ev.x, ev.y - 70);          // boss rơi chắc chắn 1 đậu
          WD.Audio.bigKill();
          fx.shake = Math.max(fx.shake, 0.4);
          // hạ Buu ở Wave 15 → Sinh tồn: thẳng Endless; Thường: màn Chiến thắng
          if (fx.wave === 15 && !fx.endless && !fx.victory) {
            if (this.meta.up.survival !== false) this._endless();
            else this._victory();
          }
          fx.pendingBuff = true;   // sau mỗi Boss → chọn 1 trong 3 Thẻ Buff
        } else {
          if (['pterodactyl', 'celljr', 'android19', 'oozaru'].includes(ev.kind)) {
            fx.eliteKills = (fx.eliteKills | 0) + 1;
          }
          if (ev.kind === 'rr' && Math.random() < cfg.SENZU.dropChanceRR) {
            this._gainSenzu(1, ev.x, ev.y - 30);        // RR Robot ~15% rơi đậu
          }
          WD.Audio.kill();
        }
      } else if (ev.type === 'redboom') {
        // Saibaman Đỏ tự sát trên tường
        fx.shake = Math.max(fx.shake, 0.4);
        this._burst(ev.x, ev.y, '#ff5252', 22);
        this._ring(ev.x, ev.y, 120);
        this._text(ev.x, ev.y - 40, `-${ev.dmg} HP!`, '#ff8a80', 20);
        WD.Audio.redboom();
      } else if (ev.type === 'redchain') {
        this._burst(ev.x, ev.y, '#ff7043', 14);
        WD.Audio.redboom();
      } else if (ev.type === 'pterohit') {
        this._text(ev.x, ev.y - 30, 'PTERODACTYL ĐÂM TƯỜNG!', '#ffab91', 14);
      } else if (ev.type === 'wallhit') {
        fx.shake = Math.max(fx.shake, 0.18);
        this._spark(ev.x - 10, ev.y, '#ffab91');
        WD.Audio.breach();
      } else if (ev.type === 'gameover') {
        this._gameOver();
      }
    }
    w.events.length = 0;
    this._maybeBuffModal();
    fx.saveT += dt;
    if (fx.saveT >= 10) { fx.saveT = 0; this._save(); }   // autosave định kỳ → mốc Bế Quan
  }

  _waveQuota(w) {
    if (w % this.cfg.SPAWN.bossEvery === 0) return 4;   // 1 boss + 3 adds
    const base = 6 + Math.floor(w * 2.5);
    return this.fx && this.fx.endless ? base : Math.min(base, 26);   // Endless không giới hạn
  }

  _spawnSome(n) {
    const w = this.world, fx = this.fx, cfg = this.cfg;
    const wave = fx.wave;
    if (wave % cfg.SPAWN.bossEvery === 0 && !fx.bossSpawned) {
      fx.bossSpawned = true;
      const bi = Math.floor(wave / cfg.SPAWN.bossEvery - 1) % cfg.BOSSES.length;
      const b = cfg.BOSSES[bi];
      const bossStat = { hp: b.hp * (1 + wave * 0.04), speed: 9, mH: 175, gold: b.gold, sprite: b.sprite, tint: null };
      WD.Physics.addMonster(w, 'boss', cfg.VIEW_W - 30, { boss: true, bossStat, name: b.name });
      this._banner(`${b.name} XUẤT HIỆN!`, '#ff5252');
      WD.Audio.breach();
      n = Math.max(0, n - 1);
      if (n === 0) return;
    }
    const zm = cfg.ZONE_MODS[w.zone || 0] || cfg.ZONE_MODS[0];
    // Endless: HP/vàng quái tăng dần sau wave 15
    const em = (this.fx.endless && wave > 15) ? this.cfg.COSTS.ENDLESS : null;
    let hpMul = em ? 1 + (wave - 15) * em.hpGrowth : 1;
    let goldMul = em ? 1 + (wave - 15) * em.goldGrowth : 1;
    // Blood Moon: +20% tốc độ, ×2 vàng
    if (fx.bloodMoon) { goldMul *= cfg.BLOODMOON.goldMul; }
    const zopts = { speedMul: zm.spd * (fx.bloodMoon ? cfg.BLOODMOON.spdMul : 1), zone: zm.id, hpMul, goldMul };
    // Blood Moon: thả 1 Oozaru khổng lồ đầu wave
    if (fx.bloodMoon && !fx.oozaruSpawned) {
      fx.oozaruSpawned = true;
      const oo = cfg.MONSTERS.oozaru;
      WD.Physics.addMonster(w, 'oozaru', cfg.VIEW_W - 20, {
        elite: true, hpMul: hpMul * 1.6, goldMul,
        speedMul: zm.spd * cfg.BLOODMOON.spdMul, zone: zm.id,
        shardDrop: cfg.SHARD.oozaruMin + Math.floor(Math.random() * (cfg.SHARD.oozaruMax - cfg.SHARD.oozaruMin + 1)),
        capsuleDrop: Math.random() < this._dropChance(cfg.CAPSULE.dropPtero),
      });
      this._banner('OOZARU XUẤT HIỆN!', '#ffab40');
      WD.Audio.breach();
    }
    for (let i = 0; i < n; i++) {
      const r = Math.random();
      let type = 'saibaman', zopt = zopts;
      // quái mới v13 — roll riêng để không phá tỉ lệ pool cũ
      if (wave >= cfg.ANDROID.fromWave && Math.random() < cfg.ANDROID.chance) {
        type = 'android19';   // mặt quay trái, không lật
        zopt = Object.assign({}, zopts, { flip: false });
      } else if (wave >= cfg.CELLJR.fromWave && Math.random() < cfg.CELLJR.chance) {
        type = 'celljr';
        zopt = Object.assign({}, zopts, { hop: true, atkRate: cfg.CELLJR.atkRate, flip: false,
          shardDrop: Math.random() < cfg.SHARD.celljr ? 1 : 0 });
      } else if (wave >= cfg.PTERO.fromWave && Math.random() < cfg.PTERO.chance) {
        type = 'pterodactyl';
        zopt = Object.assign({}, zopts, { fly: true, flip: false, flyY: cfg.GROUND_Y - cfg.PTERO.flyY,
          capsuleDrop: Math.random() < this._dropChance(cfg.CAPSULE.dropPtero) });
      } else if (wave >= cfg.SPAWN.rrFromWave && r < 0.16) {
        type = 'rr';
        zopt = Object.assign({}, zopts, { capsuleDrop: Math.random() < this._dropChance(cfg.CAPSULE.dropRR) });
      } else if (wave >= cfg.SPAWN.redFromWave && r < 0.40) type = 'saibamanRed';
      else if (wave >= cfg.SPAWN.infectedFromWave && r < 0.46) type = 'infected';
      WD.Physics.addMonster(w, type, cfg.VIEW_W + 10 + i * (18 + Math.random() * 26), zopt);
    }
    WD.Audio.spawn();
  }

  // ---------- Zone & Swarm Surge ----------
  _zoneIdx() { return this.world ? (this.world.zone || 0) : 0; }

  // tàu phi thuyền Frieza xuất hiện sau mỗi wave %4 — bay ngang, thả dù 6-10 quái
  _launchShip() {
    const cfg = this.cfg;
    this.fx.ship = {
      x: cfg.VIEW_W + 180, y: 130 + Math.random() * 90,
      vx: -(130 + Math.random() * 90), t: 0,
      drops: 6 + Math.floor(Math.random() * 5), dropT: 0.9,
    };
    WD.Audio.ship();
  }

  _updateShip(dt) {
    const cfg = this.cfg, w = this.world, fx = this.fx, s = fx.ship;
    s.t += dt; s.x += s.vx * dt;
    // chỉ thả khi phi thuyền đã qua vùng tường — chừa ~18% view cho phản ứng (scale theo màn hẹp)
    const minDropX = w.colX0 + Math.min(260, cfg.VIEW_W * 0.18);
    const canDrop = s.x < cfg.VIEW_W * 0.78 && s.x > minDropX;
    if (canDrop && s.drops > 0) {
      s.dropT -= dt;
      if (s.dropT <= 0) {
        s.dropT = 0.45 + Math.random() * 0.3;
        s.drops--;
        // phi thuyền đôi khi thả thẳng Hoi-Poi Capsule xuống sân
        if (Math.random() < this._dropChance(cfg.CAPSULE.dropShip)) {
          this._dropItem('capsule', s.x, cfg.GROUND_Y - 10);
        } else {
        const wave = fx.wave;
        const r = Math.random();
        let type = 'saibaman';
        if (wave >= cfg.SPAWN.rrFromWave && r < 0.14) type = 'rr';
        else if (wave >= cfg.SPAWN.redFromWave && r < 0.38) type = 'saibamanRed';
        else if (wave >= cfg.SPAWN.infectedFromWave && r < 0.44) type = 'infected';
        const zm = cfg.ZONE_MODS[w.zone || 0] || cfg.ZONE_MODS[0];
        WD.Physics.addMonster(w, type, s.x + (Math.random() - 0.5) * 120, {
          drop: true, dropY: s.y + 36,
          speedMul: zm.spd, zone: zm.id,
        });
        this._burst(s.x, s.y + 40, '#ff8a80', 4);
        }
      }
    }
    if (s.x < -240) fx.ship = null;
  }

  // ---------- kỹ năng Z-Fighters ----------
  _allyMuzzle(a) {
    // dùng chung _gokuMuzzlePos: row0 = đỉnh tường, row1 = ban công dưới
    return this._gokuMuzzlePos(a.side || 0, a.row || 0);
  }

  // Krillin: Destructo-Disc — 3 đĩa song song (quạt ±45px) cắt ngang sườn núi,
  // chia sẻ hitIds → tối đa 5 con duy nhất
  _fireDisc(a) {
    const fx = this.fx, cfg = this.cfg, z = cfg.COSTS.ZF_SKILL.disc;
    const p = this._allyMuzzle(a);
    // ngắm vào ĐỘ CAO TRUNG BÌNH của cụm quái phía trước — đĩa là lưỡi cắt ngang sườn núi
    let sumY = 0, cnt = 0, farX = p.x + 500;
    for (const m of this.world.monsters) {
      if (m.state === 'dead' || m.x < p.x - 60) continue;
      sumY += m.y - m.mH * 0.5; cnt++;
      if (m.x > farX) farX = m.x;
    }
    const ty = cnt ? sumY / cnt : p.y + 260;
    const run = Math.max(200, farX - p.x);
    // giới hạn độ dốc ±0.35 — đĩa bay gần ngang, cắt ngang thân núi thay vì bổ xuống
    let vy = (ty - p.y) / run * z.speed;
    vy = Math.max(-z.speed * 0.35, Math.min(z.speed * 0.35, vy));
    const hitIds = new Set();
    for (const off of [-60, 0, 60]) {
      fx.bolts.push({
        x: p.x, y: p.y + off, vx: z.speed, vy,
        dmg: Math.round(z.dmg * this._zfMul() * (1 + this.meta.up.form * 0.15)), r: z.r, life: 2.4, color: '#4dd2ff', kb: 0,
        disc: true, hitIds, hitsLeft: z.pierce, spin: 0,
      });
    }
    WD.Audio.disc();
  }

  // Piccolo: Special Beam Cannon — tia xoắn vàng-tím xuyên giáp, ưu tiên Boss/RR
  _priorityTarget() {
    let boss = null, rr = null, top = null;
    for (const m of this.world.monsters) {
      if (m.state === 'dead') continue;
      if (m.boss && (!boss || m.y < boss.y)) boss = m;
      else if (m.kind === 'rr' && (!rr || m.y < rr.y)) rr = m;
      if (!top || m.y < top.y) top = m;
    }
    return boss || rr || top || WD.Physics.topTarget(this.world);
  }

  _fireSbc(a) {
    const fx = this.fx, cfg = this.cfg, z = cfg.COSTS.ZF_SKILL.sbc;
    const p = this._allyMuzzle(a);
    const tgt = this._priorityTarget();
    const tx = tgt ? tgt.x + 60 : cfg.VIEW_W * 0.75;
    const ty = tgt ? tgt.y - tgt.mH * 0.5 : cfg.GROUND_Y - 260;
    fx.sbc = { x0: p.x, y0: p.y, x1: Math.max(p.x + 60, tx), y1: Math.max(p.y - 60, Math.min(cfg.GROUND_Y - 40, ty)), t: z.dur, dur: z.dur, spin: 0 };
    this._text(p.x - 20, p.y - 50, 'SPECIAL BEAM!', '#ffab40', 18);
    WD.Audio.sbc();
    fx.shake = Math.max(fx.shake, 0.2);
  }

  // Trunks: sóng Ki đẩy lùi mạnh 1-2 cột quái sát tường
  _trunksWave(a) {
    const cfg = this.cfg, w = this.world, z = cfg.COSTS.ZF_SKILL.trunks;
    const wallRight = cfg.WALL_X + cfg.WALL_W;
    const range = z.range * cfg.COL_W;
    let hit = 0;
    for (const m of w.monsters) {
      if (m.state !== 'walk' || m.x > wallRight + range) continue;
      m.pushR = z.pushR; m.kbx = 0;
      WD.Physics.damageMonster(w, m, Math.round(z.dmg * this._zfMul()), 30, false, 'zf');
      hit++;
    }
    const p = this._allyMuzzle(a);
    this._ring(wallRight + 40, cfg.GROUND_Y - 60, 160);
    this._text(p.x, p.y - 60, 'TRUNKS WAVE!', '#c8ff4d', 20);
    if (hit > 0) WD.Audio.trunks();
  }

  // Pháo Ki mini Capsule: xoay quét chân núi, bắn quái thấp nhất gần tường
  _fireCannon() {
    const cfg = this.cfg, fx = this.fx;
    const cannLv = this.meta.up.cannon | 0;
    if (cannLv <= 0) return;
    const wallTopY = cfg.GROUND_Y - this.world.wallH * cfg.PX_PER_M;
    const px = cfg.WALL_X + cfg.WALL_W - 20, py = wallTopY + 58;
    const wallRight = cfg.WALL_X + cfg.WALL_W;
    let tgt = null;
    for (const m of this.world.monsters) {
      if (m.state !== 'walk' || m.x > wallRight + 420) continue;
      if (!tgt || m.y > tgt.y) tgt = m;   // chân núi = quái thấp nhất (y lớn nhất)
    }
    let vx = -cfg.BOLT.speed * 0.8, vy = 0;
    if (tgt) {
      const dx = tgt.x - px, dy = (tgt.y - tgt.mH * 0.5) - py, d = Math.hypot(dx, dy) || 1;
      vx = dx / d * cfg.BOLT.speed * 0.9; vy = dy / d * cfg.BOLT.speed * 0.9;
    }
    fx.bolts.push({ x: px, y: py, vx, vy, dmg: cfg.COSTS.capsule.cannon.dps * cannLv * cfg.COSTS.capsule.cannon.interval, r: 9, life: 1.6, color: '#00e5ff', kb: 15, cannon: true });
  }

  _gokuMuzzlePos(side = 0, row = 0) {
    const cfg = this.cfg;
    const wallTopY = cfg.GROUND_Y - this.world.wallH * cfg.PX_PER_M;
    const bx = cfg.WALL_X + cfg.WALL_W / 2;
    // row 0 = đỉnh tường (Krillin/Vegeta ±42px), row 1 = ban công tầng dưới (Piccolo/Trunks ±58px)
    if (row === 1) return { x: bx + side * 52, y: wallTopY + 76 };
    // v16: đạn Goku xuất phát ngang ngực/tay (trước đây sát gầm ban công)
    return { x: bx + (side === 0 ? 56 : side * 42 + 44), y: wallTopY - 92 };
  }

  _fireBolt(dmg, color, rMul = 1, side = 0, row = 0) {
    const fx = this.fx, cfg = this.cfg;
    const p = this._gokuMuzzlePos(side, row);
    // Goku (side 0) ưu tiên mục tiêu focus-fire; Z-Fighters giữ topTarget
    const tgt = side === 0 ? this._target() : WD.Physics.topTarget(this.world);
    let vx = cfg.BOLT.speed, vy = 0;
    if (tgt) {
      const ty = tgt.y - tgt.mH * 0.5;
      const dx = tgt.x - p.x, dy = ty - p.y;
      const d = Math.hypot(dx, dy) || 1;
      vx = dx / d * cfg.BOLT.speed; vy = dy / d * cfg.BOLT.speed;
    } else { vy = -30; }
    // v14: Renzoku — Goku bắn chùm 1→4 viên, tốc độ tăng theo cấp + Găng Tay
    const isGoku = side === 0;
    const rlv = isGoku ? this._wpLv('renzoku') : 0;
    const W = cfg.WEAPONS.renzoku;
    const n = isGoku && rlv > 0 ? W.bolts(rlv) : 1;
    const spdMul = this._boltSpd() * (isGoku && rlv > 0 ? W.spdMul(rlv) : 1);
    const dd = dmg * this._gearDmg();
    for (let i = 0; i < n; i++) {
      const spread = n > 1 ? (i - (n - 1) / 2) * 0.09 : 0;
      const cs = Math.cos(spread), sn = Math.sin(spread);
      fx.bolts.push({
        x: p.x, y: p.y,
        vx: (vx * cs - vy * sn) * spdMul, vy: (vx * sn + vy * cs) * spdMul,
        dmg: dd, r: cfg.BOLT.r * rMul, life: 2, color, kb: 26,
        src: isGoku ? 'goku' : 'zf', trail: [],
      });
    }
    if (isGoku) { fx.goku.muzzle = 0.08; fx.goku.recoil = 0.14; }
    WD.Audio.blast();
  }

  // ---------- v14: 5 vũ khí phụ (tự động theo cooldown) ----------
  _wpFireBase() {
    const w = this.world;
    // v16: ụ súng vũ khí gắn mép trên tường — không còn nòng dưới gầm ban công
    const wallTopY = this.cfg.GROUND_Y - w.wallH * this.cfg.PX_PER_M;
    const p = { x: this.cfg.WALL_X + this.cfg.WALL_W + 12, y: wallTopY - 40 };
    const W = this.cfg.WEAPONS;
    const dmgMul = this._gearDmg();
    return { w, p, W, dmgMul };
  }
  _boltMk(x, y, vx, vy, dmg, r, color, extra) {
    return Object.assign({
      x, y, vx, vy, dmg, r, life: 1.6, color, kb: 30,
      src: 'other', trail: [],
    }, extra || {});
  }
  _fireLaser(lv) {
    const { w, p, W } = this._wpFireBase();
    // ưu tiên quái bay, sau đó quái cao nhất
    let t = null, best = -1e9;
    for (const m of w.monsters) {
      if (m.state === 'dead') continue;
      const score = (m.state === 'fly' ? 1e6 : 0) + (m.y - m.mH);
      if (score > best) { best = score; t = m; }
    }
    if (!t) return;
    const ty = t.y - t.mH * 0.5;
    const dx = t.x - p.x, dy = ty - p.y, d = Math.hypot(dx, dy) || 1;
    const spd = 640;
    this.fx.bolts.push(this._boltMk(p.x, p.y, dx / d * spd, dy / d * spd,
      W.laser.dmg(lv) * this._gearDmg(), 4, '#00e5a0',
      { pierceIds: new Set(), pierceLeft: 2, laser: true }));
    WD.Audio.laser();
  }
  _fireSlash(lv) {
    const { w, p, W } = this._wpFireBase();
    const t = WD.Physics.topTarget(w);
    if (!t) return;
    const ty = t.y - t.mH * 0.5;
    const spd = W.slash.speed;
    this.fx.bolts.push(this._boltMk(p.x, p.y - 10, spd, (ty - (p.y - 10)) / 400 * 0.4,
      W.slash.dmg(lv) * this._gearDmg(), W.slash.r, '#00d4ff',
      { pierceIds: new Set(), pierceLeft: W.slash.pierce, slash: true }));
    WD.Audio.slash();
  }
  _fireKienzan(lv) {
    const { w, p, W } = this._wpFireBase();
    const t = WD.Physics.topTarget(w);
    if (!t) return;
    const ty = t.y - t.mH * 0.5;
    const dx = t.x - p.x, dy = ty - p.y, d = Math.hypot(dx, dy) || 1;
    const spd = W.kienzan.speed;
    this.fx.bolts.push(this._boltMk(p.x, p.y, dx / d * spd, dy / d * spd,
      W.kienzan.dmg(lv) * this._gearDmg(), 10, '#ffd54f',
      { pierceIds: new Set(), pierceLeft: W.kienzan.pierce, disc: false, kienzan: true, spin: 0 }));
    WD.Audio.disc();
  }
  _fireBazooka(lv) {
    const { w, p, W } = this._wpFireBase();
    const t = WD.Physics.topTarget(w);
    if (!t) return;
    const ty = t.y - t.mH * 0.5;
    const dx = t.x - p.x, dy = ty - p.y, d = Math.hypot(dx, dy) || 1;
    const spd = W.bazooka.speed;
    this.fx.bolts.push(this._boltMk(p.x, p.y - 6, dx / d * spd, dy / d * spd,
      W.bazooka.dmg(lv) * this._gearDmg(), 8, '#ff7043',
      { rocket: true, kb: 90 }));
    WD.Audio.bazookaBoom();
  }
  _fireScatter(lv) {
    const { w, p, W } = this._wpFireBase();
    // chùm quạt xuống chân núi — phủ vùng đông quái nhất
    let cx = 0, cn = 0;
    for (const m of w.monsters) {
      if (m.state === 'dead' || m.state === 'fly') continue;
      cx += m.x; cn++;
    }
    if (!cn) return;
    cx /= cn;
    const n = W.scatter.n(lv), spread = 1.9;
    for (let i = 0; i < n; i++) {
      const ang = Math.PI / 2 + (i - (n - 1) / 2) * spread / Math.max(1, n - 1) * 2;
      const spd = 720;
      this.fx.bolts.push(this._boltMk(p.x, p.y, Math.cos(ang) * spd, Math.sin(ang) * spd,
        W.scatter.dmg(lv) * this._gearDmg(), 4, '#ffb74d',
        { scatter: true, life: 1.2 }));
    }
    WD.Audio.scatter();
  }
  _rocketBoom(bl, m) {
    const w = this.world, fx = this.fx;
    const cx = m ? m.x : bl.x, cy = m ? (m.y - m.mH * 0.5) : Math.min(bl.y, this.cfg.GROUND_Y - 30);
    WD.Physics.aoeDamage(w, cx, cy, this.cfg.WEAPONS.bazooka.aoe(this._wpLv('bazooka')), bl.dmg * 0.6, { src: 'other', pierce: true });
    // đẩy lùi cụm quái
    for (const j of w.monsters) {
      if (j.state === 'dead') continue;
      if (Math.hypot(j.x - cx, j.y - cy) < 130 + this._wpLv('bazooka') * 10) {
        j.pushR = 30; j.kbx = 0;
      }
    }
    this._ring(cx, cy, 60); this._ring(cx, cy, 40);
    WD.Audio.bazookaBoom();
    bl.life = 0;
  }

  // hệ số CRIT — buff Chí Mạng Sát Thủ nâng ×1.8 → ×2.3
  _critMul() { return this.fx && this.fx.buffs && this.fx.buffs.crit ? 2.3 : this.cfg.CRIT.mul; }

  // điểm nhắm: quái focus/topTarget hoặc giữa bãi quái
  _aimPoint() {
    const cfg = this.cfg;
    const wallTopY = cfg.GROUND_Y - this.world.wallH * cfg.PX_PER_M;
    const tgt = this._target();
    if (tgt) {
      return {
        x: Math.min(cfg.VIEW_W + 20, tgt.x + 90),
        y: Math.max(wallTopY + 50, Math.min(cfg.GROUND_Y - 60, tgt.y - tgt.mH * 0.5)),
      };
    }
    return { x: cfg.VIEW_W * 0.8, y: cfg.GROUND_Y - 200 };
  }

  _fireGalick() {
    const fx = this.fx, cfg = this.cfg;
    const p = this._gokuMuzzlePos(1);
    const a = this._aimPoint();
    fx.beam = { x0: p.x, y0: p.y, x1: a.x, y1: a.y, halfW: 20, t: 0.55, dur: 0.55, galick: true };
    fx.texts.push({ x: p.x - 30, y: p.y - 40, txt: 'GALICK GUN!', color: '#4dd2ff', t: 0, life: 1, size: 20, rot: -0.1 });
    WD.Audio.kameFire();
    fx.shake = Math.max(fx.shake, 0.25);
  }

  _fireKame() {
    const fx = this.fx, cfg = this.cfg;
    const kLv = this.meta.up.kame;
    const p = this._gokuHand();
    const a = this._aimPoint();
    // buff Kamehameha Siêu Đại: tia rộng +35%, CD -10%
    const buffs = fx.buffs || {};
    const wide = buffs.kamewide ? 1.35 : 1;
    const cdMul = buffs.kamewide ? 0.9 : 1;
    fx.kameCd = Math.max(4, cfg.COSTS.kame.cooldown(kLv) * this._cdMul() * cdMul);
    fx.beam = { x0: p.x + 4, y0: p.y, x1: a.x, y1: a.y, halfW: cfg.COSTS.kame.width(kLv) / 2 * wide, t: 0.9, dur: 0.9 };
    fx.shake = Math.max(fx.shake, 0.35);
    WD.Audio.kameCharge();
    setTimeout(() => WD.Audio.kameFire(), 350);
  }

  _castBombAt(x, y) {
    const fx = this.fx, cfg = this.cfg;
    const ty = Math.max(cfg.GROUND_Y - this.world.wallH * cfg.PX_PER_M - 20,
      Math.min(cfg.GROUND_Y - 10, y));
    const tx = Math.max(this.world.colX0, Math.min(cfg.VIEW_W - 10, x));
    fx.bomb = { state: 'fall', x: tx, y: -40, tx, ty, t: 0, dur: 0.55, r: this.cfg.COSTS.bomb.radius(this.meta.up.bomb) };
    fx.bombCd = Math.max(8, this.cfg.COSTS.bomb.cooldown(this.meta.up.bomb) * this._cdMul());
    WD.Audio.bomb();
  }

  _updateBomb(dt) {
    const fx = this.fx, b = fx.bomb;
    if (b.state === 'fall') {
      b.y += 1600 * dt;
      if (b.y >= b.ty) {
        b.state = 'boom'; b.t = 0;
        const kills = WD.Physics.aoeDamage(this.world, b.tx, b.ty, b.r,
          this.cfg.COSTS.bomb.dmg + this.meta.up.bomb * 40,
          { getCrit: m => this._rollCrit(m), critMul: this._critMul(), src: 'bomb',
            onHit: (m, dd, crit) => this._dmgNum(m, dd, crit) });
        this._burst(b.tx, b.ty, '#ff9be0', 34);
        this._ring(b.tx, b.ty, b.r);
        this._text(b.tx, b.ty - 30, 'SPIRIT BOMB!', '#ff9be0', 26);
        fx.shake = Math.max(fx.shake, 0.5);
        WD.Audio.bomb();
      }
    } else {
      b.t += dt;
      if (b.t >= b.dur) fx.bomb = null;
    }
  }

  // ---------- Auto-Skill Spirit Bomb ----------
  _maybeAutoBomb() {
    const fx = this.fx;
    if (!this.meta.up.autoBomb || fx.bombCd > 0 || fx.bomb || fx.armed) return;
    if (fx.shenron || fx.victory || this.paused) return;
    const hov = (typeof document !== 'undefined' && document.getElementById)
      ? document.getElementById('helpOv') : null;
    if (hov && !hov.classList.contains('hidden')) return;
    if (fx.clash) return;
    const pileM = WD.Physics.maxPileM(this.world);
    if (pileM > this.world.wallH * this.cfg.COSTS.AUTO_BOMB.pilePct) this.castAtTop();
  }

  // ---------- Shenron: 7 Ngọc Rồng → điều ước vĩnh viễn ----------
  _shenron() {
    if (!this.fx || (this.meta.dragons | 0) < this.cfg.COSTS.SHENRON.need) return false;
    this.fx.shenron = { t: 0 };
    WD.Audio.shenron();
    this.hooks.onHud && this.hooks.onHud(this._hudState());
    return true;
  }

  // i: 0 vàng +35% · 1 tường +2.5M · 2 CD -15% · 3 hồi +1HP/wave
  _wish(i) {
    const keys = ['gold', 'wall', 'cd', 'heal'];
    if (!this.fx.shenron || i < 0 || i > 3) return false;
    this.meta.prestige[keys[i]] = (this.meta.prestige[keys[i]] || 0) + 1;
    this.meta.dragons = Math.max(0, (this.meta.dragons | 0) - this.cfg.COSTS.SHENRON.need);
    this.fx.shenron = null;
    this._save();
    WD.Audio.senzu();
    this.hooks.onHud && this.hooks.onHud(this._hudState());
    this._maybeBuffModal();   // Shenron xong → nếu đang chờ Thẻ Buff thì mở
    return true;
  }

  // ---------- Thẻ Buff Roguelite sau mỗi Boss ----------
  // mở modal khi: có boss vừa chết + không victory/shenron/clash/pause
  _maybeBuffModal() {
    const fx = this.fx;
    if (!fx || !fx.pendingBuff || fx.buffPick || this.paused) return;
    if (fx.victory || fx.shenron || fx.clash || fx.gameOver) return;   // đợi hết overlay ưu tiên cao
    fx.pendingBuff = false;
    // chọn 3 lá ngẫu nhiên chưa sở hữu (hết thì cho phép trùng)
    const pool = this.cfg.BUFFS.filter(b => !fx.buffs[b.id]);
    const src = pool.length >= 3 ? pool : this.cfg.BUFFS;
    const cards = [];
    const bag = src.slice();
    while (cards.length < 3 && bag.length) {
      cards.push(bag.splice(Math.floor(Math.random() * bag.length), 1)[0]);
    }
    fx.buffPick = { cards };
    this.paused = true;   // đóng băng mô phỏng chờ chọn
    this.hooks.onBuffPick && this.hooks.onBuffPick(cards);
  }

  _pickBuff(id) {
    const fx = this.fx;
    if (!fx || !fx.buffPick) return false;
    const card = fx.buffPick.cards.find(c => c.id === id);
    fx.buffPick = null;
    if (card) {
      fx.buffs[card.id] = (fx.buffs[card.id] | 0) + 1;
      this._applyBuff(card.id);
      this._text(this.cfg.VIEW_W / 2, 210, `${card.icon} ${card.name}!`, '#ffd54f', 22);
      WD.Audio.buff();
    }
    this.paused = false;
    this.hooks.onHud && this.hooks.onHud(this._hudState());
    return true;
  }

  _applyBuff(id) {
    const w = this.world, fx = this.fx;
    if (id === 'senzugift') {
      w.wallHP = Math.min(w.wallMaxHP, w.wallHP + 3);
      this.meta.senzu = Math.min(this.cfg.SENZU.max, (this.meta.senzu | 0) + 1);
      this._text(this.cfg.VIEW_W / 2, 200, 'SENZU +3 HP!', '#69f0ae', 18);
    }
    if (id === 'rednuke') w.redAoeMul = 1.35;
    if (id === 'fencechain') w.fenceChain = 2;
    // bounce/kamewide/crit/capsluck đọc động từ fx.buffs — không cần set thêm
    this._save();
  }

  // ---------- Endless sau Wave 15 ----------
  _victory() {
    if (!this.fx || this.fx.victory) return;
    this.fx.victory = true;
    WD.Audio.win();
    this.hooks.onVictory && this.hooks.onVictory({
      wave: this.fx.wave, kills: this.fx.kills, gold: this.meta.gold,
      bestWave: this.meta.bestWave, stats: this._dmgChart(),
    });
  }

  _endless() {
    const fx = this.fx;
    if (!fx || !fx.victory) return;
    fx.victory = false;
    fx.endless = true;
    fx.wave = this.cfg.COSTS.ENDLESS.startWave;   // 16
    fx.toSpawn = this._waveQuota(fx.wave);
    fx.bossSpawned = false;
    this._banner(`ENDLESS — WAVE ${fx.wave}`, '#ff9be0');
    WD.Audio.win();
    this.hooks.onHud && this.hooks.onHud(this._hudState());
    this._maybeBuffModal();   // nếu vừa hạ Boss ở wave 15 → mở Thẻ Buff sau màn Thắng
  }

  // ---------- Thưởng Bế Quan (offline gold) ----------
  // trả {gold, mins} hoặc null nếu <10 phút; KHÔNG tự cập nhật lastSavedAt (chờ nhận)
  _offlineGold(now = Date.now()) {
    const off = this.cfg.COSTS.OFFLINE;
    const last = this.meta.lastSavedAt || 0;
    if (!last) { this.meta.lastSavedAt = now; return null; }
    const mins = (now - last) / 60000;
    if (mins < off.minMinutes) return null;
    const cappedMin = Math.min(mins, off.maxHours * 60);
    const gold = Math.max(10, Math.round(
      cappedMin * this.kiPerSec() * off.goldPerMinKi * (1 + (this.meta.bestWave | 0) * off.waveBonus) * this._goldMul()
    ));
    return { gold, mins: Math.round(mins), cappedMin: Math.round(cappedMin) };
  }

  _claimOffline(gold) {
    this.meta.gold += gold | 0;
    this.meta.lastSavedAt = Date.now();
    this._save();
    this.hooks.onHud && this.hooks.onHud(this._hudState());
  }

  // ---------- biểu đồ % sát thương theo nguồn ----------
  _dmgChart() {
    const s = this.world ? this.world.dmgStats : null;
    const names = { goku: 'GOKU KI', kame: 'KAMEHAMEHA', bomb: 'SPIRIT BOMB', zf: 'Z-FIGHTERS', other: 'KHÁC/CAPSULE' };
    const cols = { goku: '#ffd54f', kame: '#4dd2ff', bomb: '#ff9be0', zf: '#76ff03', other: '#b388ff' };
    const rows = [];
    let total = 0;
    if (s) for (const k of Object.keys(names)) { const v = s[k] | 0; if (v > 0) { total += v; rows.push({ src: names[k], key: k, v, color: cols[k] }); } }
    if (!total) return [];
    // làm tròn % và chỉnh phần dư vào nguồn lớn nhất để tổng = 100
    let acc = 0;
    rows.forEach((r, i) => { r.pct = i === rows.length - 1 ? 100 - acc : Math.floor(r.v / total * 100); acc += r.pct; });
    return rows;
  }

  _burst(x, y, color, n) {
    const fx = this.fx;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = 60 + Math.random() * 220;
      fx.particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 80,
        r: 2 + Math.random() * 4, life: 0.5 + Math.random() * 0.5, maxLife: 1,
        color,
      });
    }
  }
  _ring(x, y, r) { this.fx.rings.push({ x, y, r: r || 24, t: 0, life: 0.35 }); }
  _spark(x, y, color) {
    const fx = this.fx;
    for (let i = 0; i < 4; i++) {
      fx.particles.push({ x, y, vx: (Math.random() - 0.5) * 160, vy: -Math.random() * 120, r: 2, life: 0.25, maxLife: 0.25, color: color || '#fff' });
    }
  }
  _ring(x, y, r) {
    const fx = this.fx;
    for (let i = 0; i < 26; i++) {
      const a = i / 26 * Math.PI * 2;
      fx.particles.push({ x, y, vx: Math.cos(a) * r * 2.4, vy: Math.sin(a) * r * 2.4, r: 3, life: 0.4, maxLife: 0.4, color: '#ffd6f4' });
    }
  }
  _text(x, y, txt, color, size = 14) {
    this.fx.texts.push({ x, y, txt, color, t: 0, life: 1, size, rot: (Math.random() - 0.5) * 0.15 });
  }

  _gameOver() {
    if (this.fx.gameOver) return;
    this.fx.gameOver = true;
    this._save();
    // v14: quy đổi Đá Sức Mạnh theo wave / boss / tinh anh đã diệt
    const earn = this.cfg.POWER.earn;
    const pts = (this.fx.wave | 0) * earn.perWave
      + (this.fx.bossKills | 0) * earn.perBoss
      + (this.fx.eliteKills | 0) * earn.perElite;
    this.meta.pwr = this.meta.pwr || { pts: 0 };
    this.meta.pwr.pts = (this.meta.pwr.pts | 0) + pts;
    this._save();
    WD.Audio.gameover();
    const ds = this._dmgChart(), dps = ds.total > 0 ? ds.total / Math.max(1, this.world.time) : 0;
    this.hooks.onGameOver && this.hooks.onGameOver({
      wave: this.fx.wave, kills: this.fx.kills, gold: this.meta.gold,
      bestWave: this.meta.bestWave, endless: !!this.fx.endless, stats: this._dmgChart(),
      pwrPts: pts, dps: Math.round(dps),
    });
  }

  _render(t) {
    const ctx = this.ctx, cfg = this.cfg;
    const cw = this.canvas.width, ch = this.canvas.height;
    // letterbox: giữ tỉ lệ logic 540x960, căn giữa
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#05070f';
    ctx.fillRect(0, 0, cw, ch);
    const s = Math.min(cw / cfg.VIEW_W, ch / cfg.VIEW_H);
    const ox = (cw - cfg.VIEW_W * s) / 2, oy = (ch - cfg.VIEW_H * s) / 2;
    ctx.setTransform(s, 0, 0, s, ox, oy);
    // screen shake
    if (this.fx.shake > 0) {
      const sh = this.fx.shake * 8;
      ctx.translate((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh);
    }
    // v15: guard — 1 lỗi render không được giết cả vòng lặp / làm mất entity
    try {
      WD.Renderer.draw(ctx, this.world, this.fx, this._hudStateLite(), t);
    } catch (err) {
      if (!this._renderErr) { this._renderErr = true; console.error('[WD render]', err); }
    }
  }

  _hudStateLite() {
    return {
      scouter: (this.meta.gear && this.meta.gear.scouter) | 0,
      formIdx: this.meta.up ? this.meta.up.form : 0,
    };
  }
};

// helper nhỏ dùng trong _update
function world_wallH(g) { return g.world.wallH; }
