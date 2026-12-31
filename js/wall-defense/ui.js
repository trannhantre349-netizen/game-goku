// wall-defense/ui.js — DOM UI: topbar, status, thẻ nâng cấp, spirit bomb, overlays, mode select
window.WD = window.WD || {};

WD.UI = {
  game: null,
  root: null,
  els: {},
  active: false,

  ICONS: {
    gold: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#ffd54f" stroke="#b8860b" stroke-width="2"/></svg>',
    dragon: '<svg viewBox="0 0 24 24"><path d="M12 2l2.4 6.2L21 9l-5 4.4L17.5 21 12 17.3 6.5 21 8 13.4 3 9l6.6-.8z" fill="#69f0ae" stroke="#1b5e20" stroke-width="1.5"/></svg>',
  },

  boot() {
    const root = document.getElementById('wdRoot');
    if (!root) return;
    this.root = root;
    root.innerHTML = this._template();
    this._grab();
    this._wire();

    // nút chọn chế độ
    const btnWD = document.getElementById('btnWD');
    if (btnWD) btnWD.addEventListener('click', () => { WD.Audio.ensure(); WD.Audio.click(); this.enter(); });
    // nút "về menu" trong gameover/pause xử lý qua _wire
  },

  _template() {
    return `
    <div class="wd-frame">
      <div class="wd-topbar">
        <span class="wd-zone" id="wdZone">WEST CITY 1-1</span>
        <span class="wd-pill">${this.ICONS.gold}<b id="wdGold">0</b></span>
        <span class="wd-pill">${this.ICONS.dragon}<b id="wdDragons">0</b></span>
        <span class="wd-pill" id="wdShards" title="Mảnh Ngọc Rồng — đủ 7 ghép thành 1 Ngọc Rồng">💠<b>0</b></span>
        <span class="wd-pill" id="wdPwr" title="Đá Sức Mạnh — nâng cấp vĩnh viễn trong Cửa hàng">🔮<b>0</b></span>
        <span class="wd-pill" id="wdKills">☠ 0</span>
        <button class="wd-shenron hidden" id="wdShenron" title="Triệu hồi Rồng Thần — 7 Ngọc Rồng">🐉</button>
        <span class="wd-spacer"></span>
        <button class="wd-iconbtn" id="wdMenu" title="Menu">←</button>
        <button class="wd-iconbtn" id="wdHelp" title="Hướng dẫn">?</button>
        <button class="wd-iconbtn" id="wdMute" title="Âm thanh">🔊</button>
        <button class="wd-iconbtn" id="wdSpeed" title="Tốc độ">1x</button>
        <button class="wd-iconbtn" id="wdPause" title="Pause">⏸</button>
      </div>
      <div class="wd-stage"><canvas id="wdCanvas"></canvas>
        <div class="wd-banner" id="wdBanner"></div>
      </div>
      <div class="wd-status">
        <div class="wd-hpbar"><div class="wd-hpfill" id="wdHpFill"></div><span id="wdHpText">HP: 20 / 20</span></div>
        <div class="wd-kils" id="wdKi">Saiyan Defense: 0 Ki/s</div>
        <button class="wd-abil" id="wdKai" title="Kaioken ×2.5 — phím 3, tốn 1 HP tường">🔥<i id="wdKaiT"></i></button>
        <button class="wd-abil" id="wdSenzu" title="Đậu Thần Senzu — phím 4, +5 HP & reset chiêu">🫘<b id="wdSenzuN">×0</b></button>
        <button class="wd-abil wd-capsbtn" id="wdCaps" title="Phòng tuyến Capsule Corp — hàng rào điện & Pháo Ki mini">🛡</button>
        <button class="wd-abil wd-weapbtn" id="wdWeap" title="Kho Vũ Khí — 6 loại vũ khí tự động">⚔</button>
        <button class="wd-abil wd-shopbtn" id="wdShop" title="Cửa hàng — trang bị trong ván & nâng cấp vĩnh viễn">🛒</button>
        <span class="wd-caps" id="wdWeapBox" hidden></span>
        <span class="wd-caps wd-shopbox" id="wdShopBox" hidden>
          <span class="wd-shoptabs">
            <button class="wd-shoptab on" id="wdTabGear" data-tab="gear">🎒 TRANG BỊ</button>
            <button class="wd-shoptab" id="wdTabPwr" data-tab="pwr">🔮 VĨNH VIỄN</button>
          </span>
          <label class="wd-surv"><input type="checkbox" id="wdSurvival" checked> ⚔ Sinh tồn đến chết</label>
          <span class="wd-shoplist" id="wdShopList"></span>
        </span>
        <span class="wd-caps" id="wdCapsBox" hidden>
          <button class="wd-cap" id="wdFence" title="Hàng rào điện: quái sát chân tường chậm 35% + giật điện">⚡<i id="wdFenceT"></i></button>
          <button class="wd-cap" id="wdCannon" title="Pháo Ki mini: tự xoay quét chân núi quái">🔫<i id="wdCannonT"></i></button>
          <button class="wd-cap" id="wdNyoibo" title="Gậy Như Ý: mỗi 12s hất văng quái ở cột cao nhất">🥢<i id="wdNyoiboT"></i></button>
        </span>
      </div>
      <div class="wd-cards">
        <div class="wd-cardrow wd-all">
          <button class="wd-card" id="wdCardWall"><div class="wd-ct">🧱 WALL</div><div class="wd-cv" id="wdWallV">12M → 14.5M</div><div class="wd-cs">Cao thêm 2.5m</div><div class="wd-cc" id="wdWallC">—</div></button>
          <button class="wd-card" id="wdCardGoku"><div class="wd-ct">🥊 GOKU</div><div class="wd-cv" id="wdGokuV">GOKU · Lv.0</div><div class="wd-cs" id="wdGokuS">1.6 blasts/s</div><div class="wd-cc" id="wdGokuC">—</div></button>
          <button class="wd-card" id="wdCardKame"><div class="wd-ct">💙 KAMEHAMEHA</div><div class="wd-cv" id="wdKameV">Lv.0</div><div class="wd-cs" id="wdKameS">Rộng 46px · CD 20s</div><div class="wd-cc" id="wdKameC">—</div></button>
          <button class="wd-card" id="wdCardZF"><div class="wd-ct">👥 Z-FIGHTERS</div><div class="wd-cv" id="wdZFV">Chưa có</div><div class="wd-cs" id="wdZFS">Krillin · Vegeta</div></button>
          <button class="wd-card" id="wdCardBomb"><div class="wd-ct">✨ SPIRIT BOMB</div><div class="wd-cv" id="wdBombV">Lv.0</div><div class="wd-cs" id="wdBombS">AoE 120px · CD 26s</div><div class="wd-cc" id="wdBombC">—</div></button>
        </div>
        <button class="wd-bombbtn" id="wdBombBtn"><span id="wdBombTxt">TAP TO CAST SPIRIT BOMB</span><span class="wd-autotog" id="wdAuto" title="Auto: tự thả bom khi núi >75% tường">AUTO</span><div class="wd-bombcd" id="wdBombCd"></div></button>
      </div>
    </div>
    <div class="wd-overlay hidden" id="wdPauseOv"><div class="wd-panel">
      <h2>TẠM DỪNG</h2><p>Trận thủ thành đang chờ bạn…</p>
      <div class="wd-btnrow">
        <button class="wd-btn primary" id="wdResume">TIẾP TỤC</button>
        <button class="wd-btn ghost" id="wdQuitP">← MENU</button>
      </div></div></div>
    <div class="wd-overlay hidden" id="wdShenronOv"><div class="wd-panel">
      <h2 style="color:#a5ffb0">🐉 RỒNG THẦN XUẤT HIỆN!</h2>
      <p>Chọn <b>1 điều ước vĩnh viễn</b> (cộng dồn qua các lần triệu hồi):</p>
      <div class="wd-btncol" id="wdWishList"></div>
    </div></div>
    <div class="wd-overlay hidden" id="wdGiftOv"><div class="wd-panel">
      <h2>🎁 THƯỞNG BẾ QUAN</h2>
      <p id="wdGiftInfo"></p>
      <div class="wd-btnrow">
        <button class="wd-btn primary" id="wdGiftClaim">NHẬN VÀNG</button>
      </div></div></div>
    <div class="wd-overlay hidden" id="wdWinOv"><div class="wd-panel">
      <h2 style="color:#ffd54f">🏆 CHIẾN THẮNG!</h2>
      <p id="wdWinStats"></p>
      <div id="wdWinChart" class="wd-chart"></div>
      <div class="wd-btnrow">
        <button class="wd-btn primary" id="wdEndless">TIẾP TỤC VÔ TẬN</button>
        <button class="wd-btn ghost" id="wdRestart">CHƠI LẠI</button>
      </div></div></div>
    <div class="wd-overlay hidden" id="wdBuffOv"><div class="wd-panel">
      <h2 style="color:#ffd54f">🏆 THẺ BÙN SAU BOSS!</h2>
      <p>Chọn <b>1 trong 3</b> lá bài — hiệu lực đến hết ván:</p>
      <div class="wd-buffrow" id="wdBuffRow"></div>
    </div></div>
    <div class="wd-overlay hidden" id="wdOverOv"><div class="wd-panel">
      <h2 id="wdOverTitle">THÀNH BỊ THỦNG!</h2>
      <p id="wdOverStats"></p>
      <div id="wdOverChart" class="wd-chart"></div>
      <div class="wd-btnrow">
        <button class="wd-btn primary" id="wdRetry">CHƠI LẠI</button>
        <button class="wd-btn ghost" id="wdQuitO">← MENU</button>
      </div></div></div>`;
  },

  _grab() {
    const $ = id => document.getElementById(id);
    this.els = {
      zone: $('wdZone'), gold: $('wdGold'), dragons: $('wdDragons'), kills: $('wdKills'),
      hpFill: $('wdHpFill'), hpText: $('wdHpText'), ki: $('wdKi'),
      wallV: $('wdWallV'), wallC: $('wdWallC'), cardWall: $('wdCardWall'),
      gokuV: $('wdGokuV'), gokuS: $('wdGokuS'), gokuC: $('wdGokuC'), cardGoku: $('wdCardGoku'),
      kameV: $('wdKameV'), kameS: $('wdKameS'), kameC: $('wdKameC'), cardKame: $('wdCardKame'),
      zfV: $('wdZFV'), zfS: $('wdZFS'), cardZF: $('wdCardZF'),
      bombV: $('wdBombV'), bombS: $('wdBombS'), bombC: $('wdBombC'), cardBomb: $('wdCardBomb'),
      bombBtn: $('wdBombBtn'), bombTxt: $('wdBombTxt'), bombCd: $('wdBombCd'),
      banner: $('wdBanner'),
      menu: $('wdMenu'), help: $('wdHelp'), mute: $('wdMute'), speed: $('wdSpeed'), pause: $('wdPause'),
      pauseOv: $('wdPauseOv'), overOv: $('wdOverOv'),
      resume: $('wdResume'), quitP: $('wdQuitP'), retry: $('wdRetry'), quitO: $('wdQuitO'),
      kai: $('wdKai'), kaiT: $('wdKaiT'), senzu: $('wdSenzu'), senzuN: $('wdSenzuN'),
      caps: $('wdCaps'), capsBox: $('wdCapsBox'), fence: $('wdFence'), fenceT: $('wdFenceT'),
      cannon: $('wdCannon'), cannonT: $('wdCannonT'),
      nyoibo: $('wdNyoibo'), nyoiboT: $('wdNyoiboT'),
      weap: $('wdWeap'), weapBox: $('wdWeapBox'),
      shop: $('wdShop'), shopBox: $('wdShopBox'), shopList: $('wdShopList'),
      tabGear: $('wdTabGear'), tabPwr: $('wdTabPwr'), survival: $('wdSurvival'),
      pwr: $('wdPwr'),
      shards: $('wdShards'),
      buffOv: $('wdBuffOv'), buffRow: $('wdBuffRow'),
      shenron: $('wdShenron'), auto: $('wdAuto'),
      shenronOv: $('wdShenronOv'), wishList: $('wdWishList'),
      giftOv: $('wdGiftOv'), giftInfo: $('wdGiftInfo'), giftClaim: $('wdGiftClaim'),
      winOv: $('wdWinOv'), winStats: $('wdWinStats'), winChart: $('wdWinChart'),
      endless: $('wdEndless'), restart: $('wdRestart'), overChart: $('wdOverChart'),
      canvas: $('wdCanvas'),
    };
  },

  _wire() {
    const e = this.els, g = () => this.game;
    e.cardWall.onclick = () => g() && g().buy('wall');
    e.cardGoku.onclick = () => g() && g().buy('form');
    e.cardKame.onclick = () => g() && g().buy('kame');
    e.cardBomb.onclick = () => g() && g().buy('bomb');
    e.cardZF.onclick = () => { if (g()) g()._buyZF(); };
    e.caps.onclick = () => {
      const box = e.capsBox;
      box.hidden = !box.hidden;
      e.caps.classList.toggle('on', !box.hidden);
      WD.Audio.click();
    };
    e.fence.onclick = () => { if (g() && g().buyCapsule('fence')) WD.Audio.click(); };
    e.cannon.onclick = () => { if (g() && g().buyCapsule('cannon')) WD.Audio.click(); };
    e.nyoibo.onclick = () => { if (g() && g().buyCapsule('nyoibo')) WD.Audio.click(); };
    const closeAll = () => {
      [e.capsBox, e.weapBox, e.shopBox].forEach(b => b.hidden = true);
      [e.caps, e.weap, e.shop].forEach(b => b.classList.remove('on'));
    };
    e.weap.onclick = () => {
      const box = e.weapBox;
      const open = box.hidden;
      closeAll();
      box.hidden = !open;
      e.weap.classList.toggle('on', open);
      WD.Audio.click();
    };
    e.shop.onclick = () => {
      const box = e.shopBox;
      const open = box.hidden;
      closeAll();
      box.hidden = !open;
      e.shop.classList.toggle('on', open);
      WD.Audio.click();
      if (open) this._renderShop(g());
    };
    e.tabGear.onclick = () => { this._shopTab('gear'); WD.Audio.click(); };
    e.tabPwr.onclick = () => { this._shopTab('pwr'); WD.Audio.click(); };
    e.survival.onchange = () => { if (g()) g().setSurvival(e.survival.checked); };
    e.auto.onclick = (ev) => {
      ev.stopPropagation();
      if (!g()) return;
      g().meta.up.autoBomb = !g().meta.up.autoBomb;
      g()._save();
      WD.Audio.click();
      g().hooks.onHud && g().hooks.onHud(g()._hudState());
    };
    e.shenron.onclick = () => { if (g() && g()._shenron()) this._openWishes(); };
    e.giftClaim.onclick = () => this._claimGift();
    e.endless.onclick = () => {
      e.winOv.classList.add('hidden');
      if (g()) g()._endless();
      WD.Audio.click();
    };
    e.restart.onclick = () => {
      e.winOv.classList.add('hidden');
      WD.Audio.click();
      if (g()) g().start();
    };
    e.kai.onclick = () => { if (g()) { g()._kaioken(); g().hooks.onHud && g().hooks.onHud(g()._hudState()); } };
    e.senzu.onclick = () => { if (g()) { g()._senzu(); g().hooks.onHud && g().hooks.onHud(g()._hudState()); } };
    e.bombBtn.onclick = () => {
      if (!g()) return;
      const fx = g().fx;
      if (fx && fx.armed) g().castAtTop();       // chạm lần 2 → thả đỉnh núi
      else g().armBomb();
    };
    e.help.onclick = () => this._help();
    e.menu.onclick = () => this.exit();
    e.mute.onclick = () => {
      WD.Audio.ensure();
      WD.Audio.muted = !WD.Audio.muted;
      e.mute.textContent = WD.Audio.muted ? '🔇' : '🔊';
      e.mute.classList.toggle('on', WD.Audio.muted);
    };
    e.speed.onclick = () => {
      if (!g()) return;
      const s = g().speed === 1 ? 2 : g().speed === 2 ? 3 : 1;
      g().setSpeed(s);
      e.speed.textContent = s + 'x';
      WD.Audio.click();
    };
    e.pause.onclick = () => this._togglePause();
    e.resume.onclick = () => this._togglePause();
    e.quitP.onclick = () => this.exit();
    e.retry.onclick = () => {
      e.overOv.classList.add('hidden');
      WD.Audio.click();
      g().start();
    };
    e.quitO.onclick = () => this.exit();
  },

  // nút "Xóa tiến trình" trong bảng ? — 2 bước xác nhận, không cần overlay riêng
  _wireWipe() {
    const btn = document.getElementById('btnWipeWD');
    if (!btn) return;
    let arm = 0;
    btn.addEventListener('click', () => {
      const now = Date.now();
      if (now - arm > 3000) {
        arm = now;
        btn.textContent = '⚠ BẤM LẦN NỮA ĐỂ XÓA HẾT!';
        setTimeout(() => { if (Date.now() - arm > 2900) { btn.textContent = 'XÓA TIẾN TRÌNH WD'; arm = 0; } }, 3100);
        return;
      }
      arm = 0;
      btn.textContent = 'XÓA TIẾN TRÌNH WD';
      try { localStorage.removeItem(WD.Config.SAVE_KEY); } catch (e) { }
      WD.Audio.gameover();
      if (this.game) { this.game.meta = this.game._load(); this.game.start(); }
      if (window.__HELP) window.__HELP.close();
    });
  },

  _help() {
    if (!this.game) return;
    this.game.pause();
    if (window.__HELP) {
      window.__HELP.open('wd', () => { if (this.game) this.game.resume(); });
    } else {
      this.game.resume();
    }
    WD.Audio.click();
  },

  _togglePause() {
    if (!this.game) return;
    if (this.game.paused) {
      this.game.resume();
      this.els.pauseOv.classList.add('hidden');
      this.els.pause.textContent = '⏸';
    } else {
      this.game.pause();
      this.els.pauseOv.classList.remove('hidden');
      this.els.pause.textContent = '▶';
    }
    WD.Audio.click();
  },

  // ---------- mode switching ----------
  async enter() {
    if (this.active) return;
    this.active = true;
    WD.Audio.ensure();
    // ẩn stage mode
    ['game', 'hud', 'touchUI', 'titleScreen', 'endScreen'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.classList.add('hidden');
    });
    this.root.classList.remove('hidden');
    this.root.classList.add('wd-active');
    this.els.pauseOv.classList.add('hidden');
    this.els.overOv.classList.add('hidden');
    this.els.pause.textContent = '⏸';
    this.els.speed.textContent = '1x';
    this.els.mute.textContent = WD.Audio.muted ? '🔇' : '🔊';
    this._wireWipe();

    // resize canvas theo stage box (DPR)
    const cv = this.els.canvas;
    const fit = () => {
      const r = cv.parentElement.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.round(r.width * dpr);
      cv.height = Math.round(r.height * dpr);
    };
    fit();
    window.addEventListener('resize', fit);
    this._fitResize = fit;
    // ResizeObserver: canvas sắc nét theo mọi thay đổi layout + relayout world khi đổi tỉ lệ lớn
    if (window.ResizeObserver) {
      this._ro = new ResizeObserver(() => {
        fit();
        if (this.game) this.game.maybeRelayout();
      });
      this._ro.observe(cv.parentElement);
    }

    await WD.Assets.load();
    if (!this.active) return;
    this.game = new WD.Game(cv, {
      onHud: s => this._hud(s),
      onGameOver: r => this._gameOver(r),
      onVictory: r => this._victory(r),
      onBuffPick: cards => this._buffPick(cards),
    });
    this.game.start();
    // Thưởng Bế Quan nếu rời game ≥10 phút
    const gift = this.game._offlineGold(Date.now());
    if (gift) {
      this._gift = gift;
      const h = Math.floor(gift.mins / 60), m = gift.mins % 60;
      e.giftInfo.innerHTML =
        `Bạn đã rời game <b>${h > 0 ? h + ' giờ ' : ''}${m} phút</b> (tối đa tính 8 giờ).<br>` +
        `Công thức: phút vắng × Ki/s (${this.game.kiPerSec()}) × 0.12 × (1 + bestWave×0.02) × hệ số vàng.<br>` +
        `<b style="font-size:20px;color:#ffd54f">+${gift.gold} vàng</b>`;
      e.giftOv.classList.remove('hidden');
    }
  },

  _claimGift() {
    if (this._gift && this.game) {
      this.game._claimOffline(this._gift.gold);
      this._gift = null;
    }
    this.els.giftOv.classList.add('hidden');
    WD.Audio.coin && WD.Audio.coin();
  },

  // bảng điều ước Shenron
  _openWishes() {
    const g = this.game, e = this.els;
    const P = g.meta.prestige;
    const WISHES = [
      { icon: '💰', name: '+35% VÀNG RƠI', desc: `Nhân ${1 + 0.35 * (P.gold || 0)}× vàng quái & Boss (đã cộng ${P.gold || 0} lần)`, key: 'gold' },
      { icon: '🧱', name: 'TƯỜNG +2.5M', desc: `Tường khởi đầu cao thêm 2.5m mỗi lần (đã ${P.wall || 0} lần, trần ${WD.Config.WALL_MAX_H}M)`, key: 'wall' },
      { icon: '⚡', name: 'GIẢM 15% COOLDOWN', desc: `Kamehameha / Spirit Bomb / Kaioken / kỹ năng ZF nhanh hơn (đã ${P.cd || 0} lần, sàn 60%)`, key: 'cd' },
      { icon: '❤️', name: 'HỒI +1 HP / WAVE', desc: `Tường tự hồi 1 HP sau mỗi wave qua màn (đã ${P.heal || 0} lần)`, key: 'heal' },
    ];
    e.wishList.innerHTML = '';
    WISHES.forEach((w, i) => {
      const b = document.createElement('button');
      b.className = 'wd-wish';
      b.innerHTML = `<b>${w.icon} ${w.name}</b><span>${w.desc}</span>`;
      b.onclick = () => {
        if (g && g._wish(i)) {
          e.shenronOv.classList.add('hidden');
          WD.Audio.senzu();
        }
      };
      e.wishList.appendChild(b);
    });
    e.shenronOv.classList.remove('hidden');
  },

  // modal chọn 1 trong 3 Thẻ Buff sau Boss
  _buffPick(cards) {
    const e = this.els;
    e.buffRow.innerHTML = '';
    cards.forEach(c => {
      const b = document.createElement('button');
      b.className = 'wd-buff';
      b.innerHTML = `<b>${c.icon} ${c.name}</b><span>${c.desc}</span>`;
      b.onclick = () => {
        if (this.game && this.game._pickBuff(c.id)) {
          e.buffOv.classList.add('hidden');
          WD.Audio.click();
        }
      };
      e.buffRow.appendChild(b);
    });
    e.buffOv.classList.remove('hidden');
  },

  // ---------- v14: Kho Vũ Khí & Cửa hàng ----------
  _shopTab(tab) {
    this._shopCur = tab;
    this.els.tabGear.classList.toggle('on', tab === 'gear');
    this.els.tabPwr.classList.toggle('on', tab === 'pwr');
    this._renderShop(this.game);
  },
  _renderShop(g) {
    const e = this.els;
    if (!g || !e.shopList) return;
    if (this._shopCur !== 'pwr') this._shopCur = 'gear';
    if (e.survival) e.survival.checked = g.meta.up.survival !== false;
    e.shopList.innerHTML = '';
    const mk = (icon, name, lvTxt, desc, costTxt, afford, maxed, onclick) => {
      const b = document.createElement('button');
      b.className = 'wd-shopitem' + (maxed ? ' maxed' : afford ? ' afford' : '');
      b.innerHTML = `<b>${icon} ${name}</b><i>${lvTxt}</i><span>${desc}</span><em>${costTxt}</em>`;
      b.onclick = () => { if (onclick()) WD.Audio.click(); };
      e.shopList.appendChild(b);
    };
    const s = g._hudState();
    if (this._shopCur === 'gear') {
      for (const it of s.gear) {
        mk(it.kind === 'glove' ? '🧤' : it.kind === 'scouter' ? '👓' : it.kind === 'armor' ? '🛡️' : it.kind === 'core' ? '🔋' : '📡',
          it.name, `Lv.${it.lv}/${it.max}`, it.desc,
          it.cost == null ? 'MAX' : '🪙' + it.cost,
          it.cost != null && s.gold >= it.cost, it.cost == null,
          () => g.buyGear(it.kind));
      }
    } else {
      for (const it of s.pwr.items) {
        mk(it.kind === 'atk' ? '⚔️' : it.kind === 'gold' ? '💰' : it.kind === 'wall' ? '🧱' : it.kind === 'wep' ? '🔫' : '🍀',
          it.name, `Lv.${it.lv}/${it.max}`, it.desc,
          it.cost == null ? 'MAX' : '🔮' + it.cost,
          it.cost != null && s.pwr.pts >= it.cost, it.cost == null,
          () => g.buyPower(it.kind));
      }
    }
  },
  // render danh sách vũ khí trong popover ⚔
  _renderWeap(s) {
    const e = this.els;
    if (!e.weapBox) return;
    let html = '';
    for (const w of s.wp) {
      const off = w.lv <= 0;
      html += `<button class="wd-weapitem${off ? '' : ' on'}" data-wp="${w.kind}">` +
        `<b>${w.name}</b><i>Lv.${w.lv}/${w.max}</i>` +
        `<em>${w.cost == null ? 'MAX' : '🪙' + w.cost}</em></button>`;
    }
    e.weapBox.innerHTML = html;
    e.weapBox.querySelectorAll('.wd-weapitem').forEach(b => {
      b.onclick = () => {
        if (this.game && this.game.buyWeapon(b.dataset.wp)) WD.Audio.click();
      };
    });
  },

  _chartHTML(rows) {
    if (!rows || !rows.length) return '<div class="wd-chart-empty">Chưa có dữ liệu sát thương</div>';
    return rows.map(r =>
      `<div class="wd-crow"><span class="wd-cname">${r.src}</span>` +
      `<div class="wd-cbar"><i style="width:${r.pct}%;background:${r.color}"></i></div>` +
      `<b class="wd-cpct">${r.pct}%</b></div>`
    ).join('');
  },

  _victory(r) {
    const e = this.els;
    e.winStats.innerHTML =
      `Wave <b>${r.wave}</b> · Hạ <b>${r.kills}</b> quái · Vàng <b>${r.gold}</b><br>` +
      `Kỷ lục: Wave ${r.bestWave}` + (r.endless ? ' · <b style="color:#ff9be0">ENDLESS</b>' : '');
    e.winChart.innerHTML = this._chartHTML(r.stats);
    e.winOv.classList.remove('hidden');
    // không pause() — game tự đóng băng qua fx.victory, rồng/win vẫn render
  },

  exit() {
    if (!this.active) return;
    this.active = false;
    if (this.game) { this.game.destroy(); this.game = null; }
    if (this._fitResize) { window.removeEventListener('resize', this._fitResize); this._fitResize = null; }
    if (this._ro) { this._ro.disconnect(); this._ro = null; }
    this.root.classList.add('hidden');
    this.root.classList.remove('wd-active');
    ['game', 'hud'].forEach(id => document.getElementById(id)?.classList.remove('hidden'));
    document.getElementById('titleScreen')?.classList.remove('hidden');
  },

  // ---------- HUD refresh ----------
  _hud(s) {
    const e = this.els;
    e.zone.textContent = `${s.zone} ${s.wave}-1`;
    e.gold.textContent = s.gold;
    e.dragons.textContent = s.dragons;
    if (e.shards) e.shards.innerHTML = '💠<b>' + (s.shards || 0) + '</b>';
    e.kills.textContent = '☠ ' + s.kills;
    e.hpFill.style.width = Math.max(0, s.wallHP / s.wallMaxHP * 100) + '%';
    e.hpText.textContent = `HP: ${s.wallHP} / ${s.wallMaxHP}`;
    e.ki.textContent = `Saiyan Defense: ${s.kiPerSec} Ki/s`;

    // cards
    const wallMaxLv = WD.Config.WALL_MAX_LV || 30;
    e.wallV.textContent = `${Math.round(s.wallH)}M → ${Math.round(s.wallH + 2.5)}M · +2HP`;
    e.wallC.textContent = this._costTxt(s.up.wall < wallMaxLv ? WD.Config.COSTS.wallPerLevel(s.up.wall) : null);
    e.cardWall.classList.toggle('afford', s.gold >= WD.Config.COSTS.wallPerLevel(s.up.wall) && s.up.wall < wallMaxLv);

    e.gokuV.textContent = `${s.form.name} · Lv.${s.up.form}`;
    e.gokuS.textContent = s.form.next === 'MAX' ? 'Dạng tối thượng' : `Next: ${s.form.next}`;
    e.gokuC.textContent = s.form.next === 'MAX' ? 'MAX' : this._costTxt(s.form.nextCost);
    e.cardGoku.classList.toggle('locked', s.form.next === 'MAX');
    e.cardGoku.classList.toggle('afford', s.form.next !== 'MAX' && s.gold >= s.form.nextCost);

    e.kameV.textContent = `Lv.${s.up.kame}`;
    e.kameS.textContent = `Rộng ${s.kame.width}px · CD ${Math.ceil(s.kame.cdMax)}s`;
    e.kameC.textContent = this._costTxt(s.up.kame < 10 ? s.kame.cost : null);
    e.cardKame.classList.toggle('afford', s.gold >= s.kame.cost && s.up.kame < 10);

    const zf = s.zf;
    // shenron button: sáng khi đủ 7 ngọc rồng
    if (e.shenron) {
      e.shenron.classList.toggle('hidden', !s.shenron || !s.shenron.can);
      e.shenron.classList.toggle('ready', !!(s.shenron && s.shenron.can));
    }
    // auto bomb toggle
    if (e.auto) e.auto.classList.toggle('on', !!s.autoBomb);

    const ZF_ORDER = ['krillin', 'vegeta', 'piccolo', 'trunks'];
    const zfNext = ZF_ORDER.find(k => !zf[k]) || (zf.trunks ? 'zflv' : null);
    const zfNames = { krillin: 'KRILLIN', vegeta: 'VEGETA', piccolo: 'PICCOLO', trunks: 'TRUNKS', zflv: 'Z-FIGHTERS +' };
    const ZF_COSTS = { krillin: 260, vegeta: 620, piccolo: 950, trunks: 1400 };
    const zfLv = s.zfLv | 0;
    const zfCost = zfNext === 'zflv'
      ? (zfLv < WD.Config.COSTS.ZF_LV.max ? WD.Config.COSTS.ZF_LV.costLv(zfLv) : null)
      : (zfNext ? WD.Config.COSTS.zfighters[zfNext].cost : null);
    e.zfV.textContent = ZF_ORDER.filter(k => zf[k]).map(k => zfNames[k]).join(' + ') + (zfLv ? ` · Lv.${zfLv}` : '');
    e.zfS.textContent = zfNext
      ? (zfNext === 'zflv' ? `Nâng cấp: +15% dmg · -5% CD mỗi Lv (tối đa ${WD.Config.COSTS.ZF_LV.max}) · ${this._costTxt(zfCost)}` : `Tiếp: ${zfNames[zfNext]} · ${this._costTxt(zfCost)}`)
      : 'Đội hình tối đa';
    e.cardZF.classList.toggle('locked', !zfNext || zfCost == null);
    e.cardZF.classList.toggle('afford', !!zfNext && zfCost != null && s.gold >= zfCost);

    e.bombV.textContent = `Lv.${s.up.bomb}`;
    e.bombS.textContent = `AoE ${WD.Config.COSTS.bomb.radius(s.up.bomb)}px · CD ${Math.ceil(s.bomb.cdMax)}s`;
    e.bombC.textContent = this._costTxt(s.bomb.cost);
    e.cardBomb.classList.toggle('afford', s.gold >= s.bomb.cost);

    // spirit bomb button
    const bb = e.bombBtn;
    bb.classList.toggle('ready', s.bomb.ready && !s.bomb.armed);
    bb.classList.toggle('armed', s.bomb.armed);
    e.bombTxt.textContent = s.bomb.armed ? 'CHẠM ĐỂ CHỌN ĐIỂM!' : 'TAP TO CAST SPIRIT BOMB';
    if (s.bomb.ready) {
      e.bombCd.style.display = 'none';
    } else {
      e.bombCd.style.display = 'flex';
      e.bombCd.textContent = Math.ceil(s.bomb.cd) + 's';
    }
    e.speed.textContent = s.speed + 'x';

    // Kaioken / Senzu
    if (s.kaioken) {
      e.kai.classList.toggle('on', s.kaioken.active);
      e.kai.classList.toggle('cd', !s.kaioken.active && s.kaioken.cd > 0);
      e.kaiT.textContent = s.kaioken.active ? '×2.5!' : (s.kaioken.cd > 0 ? Math.ceil(s.kaioken.cd) + 's' : '3');
    }
    if (e.senzuN) e.senzuN.textContent = '×' + (s.senzu || 0);

    // Capsule Corp: hàng rào điện + Pháo Ki mini
    if (s.capsule) {
      const setCap = (btn, info, el) => {
        btn.classList.toggle('maxed', info.lv >= info.max);
        btn.classList.toggle('afford', info.cost != null && s.gold >= info.cost);
        el.textContent = info.lv >= info.max ? 'MAX' : (info.cost != null ? '🪙' + info.cost : '');
      };
      setCap(e.fence, s.capsule.fence, e.fenceT);
      setCap(e.cannon, s.capsule.cannon, e.cannonT);
      setCap(e.nyoibo, s.capsule.nyoibo, e.nyoiboT);
      e.fence.classList.toggle('on', s.capsule.fence.lv > 0);
      e.cannon.classList.toggle('on', s.capsule.cannon.lv > 0);
      e.nyoibo.classList.toggle('on', s.capsule.nyoibo.lv > 0);
    }

    // v14: pill Đá Sức Mạnh + popover vũ khí + shop (chỉ re-render khi mở)
    if (e.pwr && s.pwr) e.pwr.innerHTML = '🔮<b>' + s.pwr.pts + '</b>';
    if (!e.weapBox.hidden) this._renderWeap(s);
    if (!e.shopBox.hidden) this._renderShop(this.game);

    // banner wave chỉ vẽ trên canvas (renderer) — không nhân đôi DOM
  },

  _costTxt(cost) {
    return cost == null || cost === Infinity ? 'MAX' : `🪙${cost}`;
  },

  _gameOver(r) {
    const e = this.els;
    document.getElementById('wdOverTitle').textContent = 'THÀNH BỊ THỦNG!';
    document.getElementById('wdOverStats').innerHTML =
      `Wave <b>${r.wave}</b> · Hạ <b>${r.kills}</b> quái · Vàng <b>${r.gold}</b><br>` +
      `Kỷ lục: Wave ${r.bestWave}` + (r.endless ? ' · <b style="color:#ff9be0">ENDLESS</b>' : '') +
      (r.pwrPts ? `<br>🔮 Đá Sức Mạnh: <b>+${r.pwrPts}</b> · DPS TB: <b>${r.dps}</b>` : '');
    if (this.els.overChart) this.els.overChart.innerHTML = this._chartHTML(r.stats);
    e.overOv.classList.remove('hidden');
    this.game.pause();
  },
};

// auto boot sau khi DOM sẵn sàng
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => WD.UI.boot());
} else {
  WD.UI.boot();
}
