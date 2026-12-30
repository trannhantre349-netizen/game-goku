// game.js — Game loop, stage manager, HUD, input
(() => {
  const W = 960;                 // logical width (fixed)
  const view = { w: 960, h: 540 }; // logical height — dynamic theo aspect ratio
  let groundBase = 468;          // ~= view.h - 72
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const WORLD_W = 2600;

  // ---------- Responsive fullscreen canvas (DPR-aware) ----------
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = window.innerWidth || W, ch = window.innerHeight || 540;
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
    view.h = Math.round(W * ch / cw);   // giữ nguyên tỉ lệ, không letterbox
    groundBase = view.h - 72;
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 60));
  resize();

  // ---------- DOM ----------
  const $ = id => document.getElementById(id);
  const hud = $('hud'), hpFill = $('hpFill'), hpText = $('hpText'),
        kiFill = $('kiFill'), kiText = $('kiText'),
        stageLabel = $('stageLabel'), scoreLabel = $('scoreLabel'),
        bossBar = $('bossBar'), bossFill = $('bossFill'), bossName = $('bossName'),
        bannerEl = $('banner'), titleScreen = $('titleScreen'),
        endScreen = $('endScreen'), endTitle = $('endTitle'),
        endScore = $('endScore'), endMsg = $('endMsg'), touchUI = $('touchUI');

  // ---------- Stages ----------
  const STAGES = [
    {
      name: 'ẢI 1 — ĐẢO QUY LÃO',
      sky: ['#6ec1ff', '#cfeeff'], sun: '#fff3b0',
      far: '#5aa2c9', mid: '#4e9e5f', ground: '#d9c48f', groundDark: '#b89b62',
      deco: 'palm',
      waves: [
        [{ type: 'saibaman', x: 1500 }, { type: 'saibaman', x: 1750 }, { type: 'saibaman', x: 2000 }],
        [{ type: 'saibaman', x: 1700 }, { type: 'saibaman', x: 1950 }, { type: 'saibaman', x: 2200 }],
      ],
      boss: 'boss-frieza', bossName: 'FRIEZA',
    },
    {
      name: 'ẢI 2 — ĐỒNG BẰNG ĐÁ',
      sky: ['#ffb27a', '#ffe8c2'], sun: '#ff7043',
      far: '#b0703c', mid: '#8d6e63', ground: '#9e9e9e', groundDark: '#757575',
      deco: 'rock',
      waves: [
        [{ type: 'rr', x: 1500 }, { type: 'saibaman', x: 1850 }],
        [{ type: 'rr', x: 1600 }, { type: 'rr', x: 2100 }, { type: 'saibaman', x: 2350 }],
        [{ type: 'saibaman', x: 1600 }, { type: 'saibaman', x: 1900 }, { type: 'rr', x: 2200 }],
      ],
      boss: 'boss-cell', bossName: 'CELL',
    },
    {
      name: 'ẢI 3 — HÀNH TINH NAMEK',
      sky: ['#7a5cff', '#e3c6ff'], sun: '#e1bee7',
      far: '#5e35b1', mid: '#7b1fa2', ground: '#8d6e63', groundDark: '#5d4037',
      deco: 'plant',
      waves: [
        [{ type: 'saibaman', x: 1500 }, { type: 'rr', x: 1850 }, { type: 'saibaman', x: 2150 }],
        [{ type: 'rr', x: 1550 }, { type: 'rr', x: 2000 }, { type: 'saibaman', x: 2300 }, { type: 'saibaman', x: 2450 }],
        [{ type: 'saibaman', x: 1600 }, { type: 'saibaman', x: 1850 }, { type: 'rr', x: 2100 }, { type: 'rr', x: 2350 }],
      ],
      boss: 'boss-buu', bossName: 'MAJIN BUU',
    },
  ];

  // ---------- Game state ----------
  const G = {
    state: 'title', // title | play | over | win
    paused: false,  // tạm dừng khi mở bảng hướng dẫn / chọn ải
    stageIdx: 0,
    score: 0,
    player: new Player(),
    enemies: [],
    boss: null,
    projectiles: [],
    particles: [],
    dmgNums: [],
    camera: 0,
    shake: 0,
    hitstop: 0,
    time: 0,
    waves: [], waveIdx: 0, waveTimer: 0,
    bossSpawned: false,
    stageClearT: 0,
    clouds: [],
  };

  const sfx = AudioSys.sfx;

  function groundAt(x) {
    return groundBase - 14 * Math.sin(x * 0.004) - 8 * Math.sin(x * 0.013 + 2);
  }

  // ---------- Input ----------
  const input = {
    left: false, right: false,
    jumpHeld: false, jumpPressed: false,
    attackPressed: false,
    specialHeld: false,
    ssjPressed: false,
  };
  let lastAttackHit = null, hitId = 0;

  const KEYMAP = {
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    ArrowUp: 'jump', KeyW: 'jump', Space: 'jump',
    KeyJ: 'attack', KeyZ: 'attack',
    KeyK: 'special', KeyX: 'special',
    KeyL: 'ssj', KeyC: 'ssj',
  };

  window.addEventListener('keydown', e => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    // chế độ Thủ thành đang mở → bỏ qua toàn bộ phím của chế độ Đi ải (trừ Esc đóng help)
    const wdRoot = $('wdRoot');
    if (wdRoot && wdRoot.classList.contains('wd-active')) {
      if (e.code === 'Escape' && window.__HELP) window.__HELP.close();
      return;
    }
    AudioSys.ensure();
    const k = KEYMAP[e.code];
    if (k === 'left') input.left = true;
    else if (k === 'right') input.right = true;
    else if (k === 'jump') { input.jumpHeld = true; input.jumpPressed = true; }
    else if (k === 'attack') input.attackPressed = true;
    else if (k === 'special') input.specialHeld = true;
    else if (k === 'ssj') input.ssjPressed = true;
    else if (e.code === 'KeyM') toggleMute();
    else if (e.code === 'KeyR' && G.state !== 'title') restart();
    else if (e.code === 'Enter' && G.state === 'title') startGame();
    else if (e.code === 'Escape' && window.__HELP) window.__HELP.close();
  });
  window.addEventListener('keyup', e => {
    const k = KEYMAP[e.code];
    if (k === 'left') input.left = false;
    if (k === 'right') input.right = false;
    if (k === 'jump') input.jumpHeld = false;
    if (k === 'special') input.specialHeld = false;
  });

  // ---------- Touch controls ----------
  function bindTouch(id, down, up) {
    const el = $(id);
    const d = e => { e.preventDefault(); AudioSys.ensure(); el.classList.add('held'); down(); };
    const u = e => { e.preventDefault(); el.classList.remove('held'); if (up) up(); };
    el.addEventListener('pointerdown', d);
    el.addEventListener('pointerup', u);
    el.addEventListener('pointercancel', u);
    el.addEventListener('pointerleave', u);
  }
  bindTouch('tLeft',  () => input.left = true,  () => input.left = false);
  bindTouch('tRight', () => input.right = true, () => input.right = false);
  bindTouch('tJump',  () => { input.jumpHeld = true; input.jumpPressed = true; }, () => input.jumpHeld = false);
  bindTouch('tAtk',   () => input.attackPressed = true);
  bindTouch('tSp',    () => input.specialHeld = true, () => input.specialHeld = false);
  bindTouch('tSSJ',   () => input.ssjPressed = true);

  if (window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window) {
    touchUI.classList.add('force');
  }

  // ---------- UI helpers ----------
  function toggleMute() {
    const m = AudioSys.toggleMute();
    $('btnMute').textContent = m ? '🔇' : '🔊';
  }
  $('btnMute').addEventListener('click', () => { AudioSys.ensure(); toggleMute(); });
  $('btnRestart').addEventListener('click', () => { AudioSys.ensure(); sfx.click(); restart(); });
  $('btnStage').addEventListener('click', () => { AudioSys.ensure(); sfx.click(); startGame(); });
  $('btnAgain').addEventListener('click', () => { AudioSys.ensure(); sfx.click(); restart(); });

  // ---------- Menu / chọn ải / hướng dẫn ----------
  const stagePicker = $('stagePicker');
  $('btnMenu').addEventListener('click', () => { AudioSys.ensure(); sfx.click(); toMenu(); });
  $('btnStagePick').addEventListener('click', () => {
    AudioSys.ensure(); sfx.click();
    stagePicker.classList.remove('hidden');
    if (G.state === 'play') G.paused = true;
  });
  $('btnPickClose').addEventListener('click', () => {
    stagePicker.classList.add('hidden');
    if (G.state === 'play') G.paused = false;
  });
  (document.querySelectorAll ? document.querySelectorAll('[data-pick]') : []).forEach(b =>
    b.addEventListener('click', () => {
      AudioSys.ensure(); sfx.click();
      stagePicker.classList.add('hidden');
      startGameAt(+b.dataset.pick);
    }));
  (document.querySelectorAll ? document.querySelectorAll('[data-stage]') : []).forEach(b =>
    b.addEventListener('click', () => { AudioSys.ensure(); sfx.click(); startGameAt(+b.dataset.stage); }));

  const helpOv = $('helpOv'), helpStage = $('helpStage'), helpWD = $('helpWD');
  let _helpResume = null;
  function openHelp(which, resume) {
    helpStage.classList.toggle('hidden', which !== 'stage');
    helpWD.classList.toggle('hidden', which !== 'wd');
    helpOv.classList.remove('hidden');
    _helpResume = resume || null;
    if (which === 'stage' && G.state === 'play') G.paused = true;
  }
  window.__HELP = {
    open: openHelp,
    close() {
      helpOv.classList.add('hidden');
      G.paused = false;
      const r = _helpResume; _helpResume = null;
      if (r) r();
    },
  };
  $('btnHelpClose').addEventListener('click', () => { AudioSys.ensure(); sfx.click(); window.__HELP.close(); });
  $('btnHelp').addEventListener('click', () => { AudioSys.ensure(); sfx.click(); openHelp('stage'); });
  $('btnHelpTitle').addEventListener('click', () => { AudioSys.ensure(); sfx.click(); openHelp('stage'); });

  function banner(text, color = '#ffd54f') {
    bannerEl.textContent = text;
    bannerEl.style.color = color;
    bannerEl.classList.remove('hidden');
    bannerEl.style.animation = 'none';
    void bannerEl.offsetWidth;
    bannerEl.style.animation = '';
    clearTimeout(bannerEl._t);
    bannerEl._t = setTimeout(() => bannerEl.classList.add('hidden'), 1800);
  }

  // ---------- Flow ----------
  function showTouchUI(on) { touchUI.style.display = on ? '' : 'none'; }

  function startGameAt(idx) {
    if (window.__HELP) window.__HELP.close();
    stagePicker.classList.add('hidden');
    titleScreen.classList.add('hidden');
    endScreen.classList.add('hidden');
    hud.classList.remove('hidden');
    showTouchUI(true);
    G.paused = false;
    G.state = 'play';
    G.score = 0;
    loadStage(idx);
  }

  function startGame() { startGameAt(0); }

  function restart() { startGameAt(0); }

  function toMenu() {
    if (window.__HELP) window.__HELP.close();
    stagePicker.classList.add('hidden');
    G.state = 'title';
    G.paused = false;
    titleScreen.classList.remove('hidden');
    endScreen.classList.add('hidden');
    hud.classList.add('hidden');
    showTouchUI(false);
  }

  function loadStage(idx) {
    G.stageIdx = idx;
    const st = STAGES[idx];
    G.player.reset(120, groundAt(120));
    G.enemies = []; G.boss = null; G.projectiles = []; G.dmgNums = [];
    G.particles = [];
    G.camera = 0; G.shake = 0; G.hitstop = 0;
    G.waves = st.waves.map(w => w.slice());
    G.waveIdx = 0; G.waveTimer = 1.2;
    G.bossSpawned = false; G.stageClearT = 0;
    bossBar.classList.add('hidden');
    stageLabel.textContent = st.name;
    banner(st.name, '#fff');
  }

  function onPlayerDeath() {
    G.state = 'over';
    sfx.lose();
    setTimeout(() => {
      endTitle.textContent = 'GAME OVER';
      endTitle.className = '';
      endScore.textContent = 'ĐIỂM: ' + G.score;
      endMsg.textContent = `Bạn đã gục ngã tại ${STAGES[G.stageIdx].name}`;
      endScreen.classList.remove('hidden');
    }, 900);
  }

  function onBossDefeated() {
    const st = STAGES[G.stageIdx];
    banner('CHIẾN THẮNG!', '#69f0ae');
    G.bossSpawned = 'dead';
    G.stageClearT = 2.6;
    // keep boss corpse briefly: mark dead already
    bossBar.classList.add('hidden');
  }

  // ---------- Spawning / FX helpers (used by entities) ----------
  function burst(x, y, color, n = 10, spread = false) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (spread ? 60 : 40) + Math.random() * (spread ? 260 : 160);
      G.particles.push(new Particle(x, y,
        Math.cos(a) * sp, Math.sin(a) * sp - 60,
        0.4 + Math.random() * 0.5, 2 + Math.random() * 4, color, 700));
    }
  }
  function shake(m) { G.shake = Math.max(G.shake, m); }
  function addDamageNumber(x, y, text, color) { G.dmgNums.push(new DamageNumber(x, y, text, color)); }
  function spawnCloudPuff(p) {
    G.particles.push(new Particle(p.x + p.w / 2 + (Math.random() - 0.5) * 30, p.y + p.h,
      (Math.random() - 0.5) * 40, 20 + Math.random() * 40, 0.6, 6 + Math.random() * 8, 'rgba(255,255,255,.8)', -50));
  }
  function spawnKiSpark(p) {
    G.particles.push(new Particle(p.x + p.w / 2 + p.facing * 34, p.y + 20,
      p.facing * (80 + Math.random() * 120), (Math.random() - 0.5) * 160,
      0.35, 3 + Math.random() * 4, '#4dd2ff', 0));
  }
  function spawnSsjSpark(p) {
    const a = Math.random() * Math.PI * 2;
    G.particles.push(new Particle(p.x + p.w / 2 + Math.cos(a) * 30, p.y + p.h / 2 + Math.sin(a) * 30,
      Math.cos(a) * 260, Math.sin(a) * 260 - 80, 0.7, 3 + Math.random() * 4, '#ffd54f', 300));
  }
  function landPuff(p) {
    for (let i = 0; i < 6; i++)
      G.particles.push(new Particle(p.x + p.w / 2 + (Math.random() - 0.5) * 30, p.y + p.h,
        (Math.random() - 0.5) * 120, -40 - Math.random() * 60, 0.4, 3 + Math.random() * 4, 'rgba(255,255,255,.7)', 400));
  }
  function fireKamehameha(p, big, dmg) {
    const mx = p.x + p.w / 2 + p.facing * 40;
    const my = p.y + p.h * 0.42;
    const spd = big ? 780 : 640;
    G.projectiles.push(new Projectile(mx, my, p.facing * spd, 0, big ? 24 : 14, dmg, true, 'orb', '#4dd2ff'));
    // muzzle burst
    burst(mx, my, '#4dd2ff', big ? 16 : 8);
    burst(mx, my, '#fff', big ? 10 : 5);
  }

  // expose helpers on a game-like object for entities
  const gameApi = {
    get player() { return G.player; },
    get enemies() { return G.enemies; },
    get boss() { return G.boss; },
    get projectiles() { return G.projectiles; },
    get worldW() { return WORLD_W; },
    groundAt, shake, addDamageNumber, burst,
    spawnCloudPuff, spawnKiSpark, spawnSsjSpark, landPuff,
    fireKamehameha, banner,
    sfx,
    get hitstop() { return G.hitstop; },
    set hitstop(v) { G.hitstop = v; },
    get score() { return G.score; },
    set score(v) { G.score = v; },
    onPlayerDeath, onBossDefeated,
  };

  // ---------- Background rendering ----------
  function drawBackground(st, camX, t) {
    // --- optional painted background (assets/bg/bg-stageN.png), cover + slight parallax ---
    const bg = Assets.getBg('bg-stage' + (G.stageIdx + 1));
    if (bg) {
      const s = Math.max(view.w / bg.w, view.h / bg.h);
      const dw = bg.w * s, dh = bg.h * s;
      const maxShift = Math.max(0, (dw - view.w) / 2);
      const ox = (view.w - dw) / 2 - Math.min(camX * 0.08, maxShift);
      const oy = (view.h - dh) / 2;
      ctx.drawImage(bg.src, ox, oy, dw, dh);
      // gentle bottom shade so characters pop
      const vg = ctx.createLinearGradient(0, view.h - 140, 0, view.h);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(0,0,0,.22)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, view.h - 140, view.w, 140);
      return;
    }

    if (st.deco === 'palm') { drawStage1Scene(st, camX, t); return; }

    const vh = view.h, ys = vh / 540;
    // sky
    const gr = ctx.createLinearGradient(0, 0, 0, vh);
    gr.addColorStop(0, st.sky[0]);
    gr.addColorStop(1, st.sky[1]);
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, view.w, vh);
    // sun
    ctx.fillStyle = st.sun;
    ctx.beginPath(); ctx.arc(view.w - 140 - camX * 0.02, 90 * ys, 42 * ys, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.35)';
    ctx.beginPath(); ctx.arc(view.w - 140 - camX * 0.02, 90 * ys, 58 * ys, 0, 7); ctx.fill();
    drawClouds(camX, ys);
    // far mountains
    drawHills(st.far, camX * 0.15, 300 * ys, 90 * ys, 0.9);
    // mid hills
    drawHills(st.mid, camX * 0.35, 380 * ys, 110 * ys, 0.55);
    // near bushes
    drawHills(shade(st.mid, -30), camX * 0.6, 430 * ys, 60 * ys, 0.3);
    drawGroundAndDeco(st, camX);
  }

  // --- Stage 1: Dao Quy Lao — sunset beach, sea, sand, Kame house, palms ---
  function drawStage1Scene(st, camX, t) {
    const vh = view.h, ys = vh / 540;
    // sky
    const gr = ctx.createLinearGradient(0, 0, 0, vh * 0.75);
    gr.addColorStop(0, '#5db9ff');
    gr.addColorStop(0.55, '#aee2ff');
    gr.addColorStop(1, '#ffe9c4'); // warm haze near horizon
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, view.w, vh);
    // sun low over sea
    const sunX = view.w * 0.68 - camX * 0.02, sunY = vh * 0.52;
    ctx.fillStyle = 'rgba(255,236,170,.55)';
    ctx.beginPath(); ctx.arc(sunX, sunY, 74 * ys, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff3b0';
    ctx.beginPath(); ctx.arc(sunX, sunY, 44 * ys, 0, 7); ctx.fill();
    drawClouds(camX, ys);

    const horizon = vh * 0.60;

    // distant islands silhouette
    ctx.fillStyle = '#4e7d5f';
    for (const isl of [{ x: 200, w: 190 }, { x: 950, w: 260 }, { x: 1900, w: 150 }]) {
      const sx = isl.x - camX * 0.12;
      if (sx < -300 || sx > view.w + 300) continue;
      ctx.beginPath();
      ctx.ellipse(sx, horizon + 6 * ys, isl.w * ys, 26 * ys, 0, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#3d6649';
      ctx.beginPath();
      ctx.ellipse(sx + isl.w * 0.3 * ys, horizon + 4 * ys, isl.w * 0.4 * ys, 18 * ys, 0, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#4e7d5f';
    }

    // Kame house (nha hong nho) — dat lech khoi mat troi, khong bi che khuat
    const hx = 1120 - camX * 0.1;
    if (hx > -180 && hx < view.w + 180) {
      const s = ys;
      ctx.save();
      ctx.translate(hx, horizon + 3 * ys);
      // bong nha tren mat nuoc
      ctx.fillStyle = 'rgba(20,60,90,.25)';
      ctx.beginPath(); ctx.ellipse(0, 4 * s, 52 * s, 7 * s, 0, 0, 7); ctx.fill();
      // hang rao trang mini
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5 * s;
      for (let i = -3; i <= 3; i++) {
        ctx.beginPath(); ctx.moveTo(i * 15 * s, -2 * s); ctx.lineTo(i * 15 * s, -13 * s); ctx.stroke();
      }
      ctx.beginPath(); ctx.moveTo(-48 * s, -8 * s); ctx.lineTo(48 * s, -8 * s); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-48 * s, -4 * s); ctx.lineTo(48 * s, -4 * s); ctx.stroke();
      // tuong nha
      ctx.fillStyle = '#f06292';
      ctx.fillRect(-36 * s, -36 * s, 72 * s, 36 * s);
      ctx.fillStyle = 'rgba(0,0,0,.08)';
      ctx.fillRect(18 * s, -36 * s, 18 * s, 36 * s); // mat ben phai hoi toi
      // mai nha do cam
      ctx.fillStyle = '#d84315';
      ctx.beginPath();
      ctx.moveTo(-48 * s, -36 * s);
      ctx.quadraticCurveTo(0, -70 * s, 48 * s, -36 * s);
      ctx.quadraticCurveTo(30 * s, -40 * s, 0, -42 * s);
      ctx.quadraticCurveTo(-30 * s, -40 * s, -48 * s, -36 * s);
      ctx.closePath(); ctx.fill();
      // cua so kinh 2 o
      for (const wx of [-20, 14]) {
        ctx.fillStyle = '#b3e5fc';
        ctx.fillRect((wx - 7) * s, -28 * s, 14 * s, 12 * s);
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6 * s;
        ctx.strokeRect((wx - 7) * s, -28 * s, 14 * s, 12 * s);
        ctx.beginPath();
        ctx.moveTo(wx * s, -28 * s); ctx.lineTo(wx * s, -16 * s);
        ctx.moveTo((wx - 7) * s, -22 * s); ctx.lineTo((wx + 7) * s, -22 * s);
        ctx.stroke();
      }
      // cua chinh go
      ctx.fillStyle = '#6d4c41';
      ctx.fillRect(-8 * s, -20 * s, 16 * s, 20 * s);
      ctx.fillStyle = '#4e342e';
      ctx.fillRect(-8 * s, -20 * s, 16 * s, 3 * s);
      ctx.fillStyle = '#ffd54f';
      ctx.beginPath(); ctx.arc(5 * s, -10 * s, 1.8 * s, 0, 7); ctx.fill();
      ctx.fillStyle = '#8d6e63';
      ctx.fillRect(-12 * s, -2 * s, 24 * s, 3 * s); // bac thang
      // bien hieu KAME tren cot
      ctx.strokeStyle = '#6d4c41'; ctx.lineWidth = 3 * s;
      ctx.beginPath(); ctx.moveTo(-52 * s, -13 * s); ctx.lineTo(-52 * s, -58 * s); ctx.stroke();
      ctx.fillStyle = '#fff59d';
      ctx.fillRect(-66 * s, -62 * s, 30 * s, 14 * s);
      ctx.strokeStyle = '#ad1457'; ctx.lineWidth = 1.5 * s;
      ctx.strokeRect(-66 * s, -62 * s, 30 * s, 14 * s);
      ctx.fillStyle = '#ad1457';
      ctx.font = `bold ${9 * s}px sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('KAME', -51 * s, -54.5 * s);
      ctx.restore();
    }

    // sea with sparkles
    const sea = ctx.createLinearGradient(0, horizon, 0, vh);
    sea.addColorStop(0, '#5ec8f2');
    sea.addColorStop(0.5, '#1e9fd8');
    sea.addColorStop(1, '#0b6fa8');
    ctx.fillStyle = sea;
    ctx.fillRect(0, horizon, view.w, vh - horizon);
    // sun reflection path
    ctx.fillStyle = 'rgba(255,240,170,.35)';
    for (let i = 0; i < 14; i++) {
      const ry = horizon + (i + 0.5) * (vh - horizon) / 14;
      const wob = Math.sin(t * 2 + i * 1.7) * 18 * ys;
      const rw = (60 - i * 3) * ys + Math.abs(wob) * 0.4;
      ctx.fillRect(sunX - rw / 2 + wob, ry, rw, 3 * ys);
    }
    // wave sparkles
    ctx.fillStyle = 'rgba(255,255,255,.7)';
    for (let i = 0; i < 40; i++) {
      const wx = (i * 173 + camX * 0.3) % (view.w + 60) - 30;
      const wy = horizon + 12 * ys + ((i * 97) % Math.max(20, (vh - horizon - 30 * ys)));
      const tw = 0.4 + 0.6 * Math.abs(Math.sin(t * 3 + i));
      ctx.globalAlpha = tw * 0.8;
      ctx.fillRect(wx, wy, 14 * ys, 2.5 * ys);
    }
    ctx.globalAlpha = 1;
    // gentle wave lines on horizon
    ctx.strokeStyle = 'rgba(255,255,255,.5)';
    ctx.lineWidth = 2 * ys;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      for (let sx = 0; sx <= view.w; sx += 30) {
        const wy = horizon + (6 + i * 7) * ys + Math.sin(sx * 0.02 + t * 1.5 + i) * 3 * ys;
        sx === 0 ? ctx.moveTo(sx, wy) : ctx.lineTo(sx, wy);
      }
      ctx.stroke();
    }

    drawGroundAndDeco(st, camX);
    drawShorelineFoam(camX, t);
  }

  // --- bot song bien bot trang uon luon men cat ---
  function drawShorelineFoam(camX, t) {
    const ys = Math.min(view.h / 540, 1.6);
    // 3 lop song soi dan len tren mat cat
    for (let l = 0; l < 3; l++) {
      ctx.strokeStyle = `rgba(255,255,255,${0.6 - l * 0.16})`;
      ctx.lineWidth = (5.5 - l * 1.6) * ys;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let sx = 0; sx <= view.w; sx += 18) {
        const wx = sx + camX;
        const y = groundAt(wx) - 4 - l * 9 + Math.sin(wx * 0.045 + t * (1.3 + l * 0.55) + l * 2.2) * 4.5 * ys;
        sx === 0 ? ctx.moveTo(sx, y) : ctx.lineTo(sx, y);
      }
      ctx.stroke();
    }
    // bong bot nho tan ra tren cat
    ctx.fillStyle = 'rgba(255,255,255,.55)';
    for (let i = 0; i < 30; i++) {
      const wx = (i * 269 + Math.floor(t * 14 + i * 7)) % WORLD_W;
      const sx = wx - camX * 0.96;
      if (sx < -10 || sx > view.w + 10) continue;
      const by = groundAt(wx) - 10 - (i % 3) * 9 + Math.sin(t * 2.4 + i * 1.9) * 3;
      const r = (2 + (i % 3)) * ys;
      ctx.globalAlpha = 0.35 + 0.3 * Math.sin(t * 3 + i);
      ctx.beginPath(); ctx.arc(sx, by, r, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawClouds(camX, ys) {
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    for (const c of G.clouds) {
      const span = view.w + 300;
      const cx = ((c.x - camX * c.f) % span + span) % span - 150;
      const cy = c.y * ys, s = c.s * ys;
      ctx.beginPath();
      ctx.ellipse(cx, cy, s, s * 0.45, 0, 0, 7);
      ctx.ellipse(cx + s * 0.7, cy + 6 * ys, s * 0.6, s * 0.35, 0, 0, 7);
      ctx.ellipse(cx - s * 0.6, cy + 7 * ys, s * 0.55, s * 0.32, 0, 0, 7);
      ctx.fill();
      // soft shade under cloud
      ctx.fillStyle = 'rgba(160,190,220,.35)';
      ctx.beginPath();
      ctx.ellipse(cx, cy + s * 0.42, s * 0.9, s * 0.22, 0, 0, 7);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.85)';
    }
  }

  function drawGroundAndDeco(st, camX) {
    const vh = view.h;
    // ground
    ctx.fillStyle = st.ground;
    ctx.beginPath();
    ctx.moveTo(0, vh);
    for (let sx = 0; sx <= view.w; sx += 20) {
      const wx = sx + camX;
      ctx.lineTo(sx, groundAt(wx));
    }
    ctx.lineTo(view.w, vh);
    ctx.closePath();
    ctx.fill();
    // wet-sand / top edge highlight
    ctx.strokeStyle = 'rgba(255,255,255,.28)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let sx = 0; sx <= view.w; sx += 20) {
      const wx = sx + camX;
      const gy = groundAt(wx);
      sx === 0 ? ctx.moveTo(sx, gy) : ctx.lineTo(sx, gy);
    }
    ctx.stroke();
    // ground dark under-edge
    ctx.fillStyle = st.groundDark;
    ctx.globalAlpha = 0.5;
    ctx.fillRect(0, groundBase + 40, view.w, vh - groundBase - 40 + 60);
    ctx.globalAlpha = 1;
    // decorations (world-space)
    drawDeco(st.deco, camX, st);
  }

  function drawHills(color, off, baseY, amp, freq) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, view.h);
    for (let sx = 0; sx <= view.w; sx += 24) {
      const wx = sx + off;
      ctx.lineTo(sx, baseY - Math.abs(Math.sin(wx * 0.004 * freq * 10)) * amp - Math.sin(wx * 0.002) * amp * 0.5);
    }
    ctx.lineTo(view.w, view.h);
    ctx.closePath();
    ctx.fill();
  }

  function drawDeco(kind, camX, st) {
    const spacing = 170;
    const start = Math.floor(camX / spacing) - 1;
    const end = Math.ceil((camX + view.w) / spacing) + 1;
    for (let i = start; i <= end; i++) {
      const wx = i * spacing + ((i * 37) % 60);
      const sx = wx - camX;
      const gy = groundAt(wx);
      ctx.save();
      ctx.translate(sx, gy);
      if (kind === 'palm') drawPalm();
      else if (kind === 'rock') drawRock(st);
      else drawPlant(st);
      ctx.restore();
    }
  }

  function drawPalm() {
    const ys = Math.min(view.h / 540, 1.6);
    const s = ys;
    const crownX = 4 * s, crownY = -86 * s;
    // thân cong nhẹ, to ở gốc
    ctx.strokeStyle = '#8d6e63'; ctx.lineCap = 'round';
    ctx.lineWidth = 10 * s;
    ctx.beginPath(); ctx.moveTo(-3 * s, 0); ctx.quadraticCurveTo(12 * s, -46 * s, crownX, crownY + 8 * s); ctx.stroke();
    ctx.strokeStyle = '#795548'; ctx.lineWidth = 7 * s;
    ctx.beginPath(); ctx.moveTo(-2 * s, -2 * s); ctx.quadraticCurveTo(11 * s, -44 * s, crownX - 1 * s, crownY + 9 * s); ctx.stroke();
    // các đốt thân
    ctx.strokeStyle = 'rgba(50,35,25,.4)'; ctx.lineWidth = 2 * s;
    for (let i = 1; i <= 5; i++) {
      const t = i / 6;
      const yy = 2 * (1 - t) * t * (-46 * s) + t * t * (crownY + 8 * s);
      const xx = (1 - t) * (1 - t) * (-3 * s) + 2 * (1 - t) * t * (12 * s) + t * t * crownX;
      ctx.beginPath();
      ctx.moveTo(xx - 6 * s, yy); ctx.lineTo(xx + 6 * s, yy - 3 * s);
      ctx.stroke();
    }
    // quả dừa
    ctx.fillStyle = '#5d4037';
    ctx.beginPath(); ctx.arc(crownX - 5 * s, crownY + 10 * s, 6 * s, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(crownX + 6 * s, crownY + 12 * s, 6 * s, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(crownX + 1 * s, crownY + 15 * s, 5.5 * s, 0, 7); ctx.fill();

    // tán lá: 2 lớp lá cọ nhọn xòe
    const frondCols = ['#2e7d32', '#388e3c', '#43a047', '#66bb6a'];
    for (let layer = 0; layer < 2; layer++) {
      const n = layer === 0 ? 9 : 7;
      const baseA = -Math.PI * (0.94 - layer * 0.06);
      const spread = Math.PI * (0.88 - layer * 0.1);
      for (let i = 0; i < n; i++) {
        const a = baseA + (i / (n - 1)) * spread;
        const len = (layer === 0 ? 58 : 44) * s * (0.85 + 0.3 * Math.sin(i * 2.7));
        const wid = 10 * s;
        const droop = len * (0.42 + layer * 0.1);
        ctx.save();
        ctx.translate(crownX, crownY);
        ctx.rotate(a);
        // lá nhọn: 2 cạnh cong gặp ở đầu
        ctx.fillStyle = frondCols[(i + layer) % frondCols.length];
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(len * 0.45, -wid, len * 0.98, droop);
        ctx.quadraticCurveTo(len * 0.62, droop + wid * 1.15, 0, wid * 0.4);
        ctx.closePath();
        ctx.fill();
        // gân lá
        ctx.strokeStyle = 'rgba(0,0,0,.18)'; ctx.lineWidth = 1.4 * s;
        ctx.beginPath(); ctx.moveTo(2 * s, 0);
        ctx.quadraticCurveTo(len * 0.5, droop * 0.4, len * 0.9, droop * 0.85);
        ctx.stroke();
        ctx.restore();
      }
    }
  }
  function drawRock(st) {
    ctx.fillStyle = shade(st.ground, 25);
    ctx.beginPath();
    ctx.moveTo(-22, 0); ctx.lineTo(-14, -34); ctx.lineTo(4, -46); ctx.lineTo(20, -22); ctx.lineTo(24, 0);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = shade(st.ground, 45);
    ctx.beginPath(); ctx.moveTo(18, 0); ctx.lineTo(30, -18); ctx.lineTo(42, 0); ctx.closePath(); ctx.fill();
    // crystal
    ctx.fillStyle = 'rgba(179,136,255,.8)';
    ctx.beginPath(); ctx.moveTo(6, -46); ctx.lineTo(12, -66); ctx.lineTo(18, -46); ctx.closePath(); ctx.fill();
  }
  function drawPlant(st) {
    ctx.strokeStyle = '#6a1b9a'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-6, -30, 0, -52); ctx.stroke();
    ctx.fillStyle = '#ba68c8';
    ctx.beginPath(); ctx.ellipse(-12, -50, 13, 7, -0.5, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(12, -54, 13, 7, 0.5, 0, 7); ctx.fill();
    ctx.fillStyle = '#f48fb1';
    ctx.beginPath(); ctx.arc(0, -58, 7, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(-2, -60, 2.4, 0, 7); ctx.fill();
  }
  function shade(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    const r = Math.min(255, Math.max(0, (n >> 16) + amt));
    const g = Math.min(255, Math.max(0, ((n >> 8) & 255) + amt));
    const b = Math.min(255, Math.max(0, (n & 255) + amt));
    return `rgb(${r},${g},${b})`;
  }

  // ---------- Update ----------
  function update(dt) {
    G.time += dt;
    const st = STAGES[G.stageIdx];

    // player
    G.player.update(dt, input, gameApi);

    // melee hit registration
    const ah = G.player.attackHit;
    if (ah && ah !== lastAttackHit) { ah.id = ++hitId; lastAttackHit = ah; }
    if (ah && ah.id) {
      for (const e of G.enemies) {
        if (!e.dead && e.lastHitId !== ah.id && overlap(ah, e)) {
          e.lastHitId = ah.id;
          e.takeDamage(ah.dmg, ah.kb, gameApi);
          gameApi.hitstop = Math.max(G.hitstop, 0.05);
        }
      }
      const b = G.boss;
      if (b && !b.dead && b.lastHitId !== ah.id && overlap(ah, b)) {
        b.lastHitId = ah.id;
        b.takeDamage(ah.dmg, ah.kb, gameApi);
        gameApi.hitstop = Math.max(G.hitstop, 0.07);
      }
    }

    // waves → boss flow
    if (!G.bossSpawned) {
      if (G.waveIdx < G.waves.length) {
        G.waveTimer -= dt;
        if (G.waveTimer <= 0 && G.enemies.length === 0) {
          for (const w of G.waves[G.waveIdx]) {
            G.enemies.push(new Minion(w.type, w.x, groundAt(w.x), gameApi));
          }
          G.waveIdx++;
          G.waveTimer = 0.8;
          banner(`ĐỢT ${G.waveIdx}/${G.waves.length}`, '#fff');
        }
      } else if (G.enemies.length === 0) {
        // spawn boss
        const bx = WORLD_W - 300;
        G.boss = new Boss(st.boss, bx, groundAt(bx));
        G.bossSpawned = true;
        bossBar.classList.remove('hidden');
        bossName.textContent = '⚠ ' + st.bossName + ' ⚠';
        banner('BOSS: ' + st.bossName, '#ff5252');
        sfx.beamWarn();
      }
    } else if (G.bossSpawned === 'dead') {
      G.stageClearT -= dt;
      if (G.stageClearT <= 0) {
        if (G.stageIdx + 1 < STAGES.length) loadStage(G.stageIdx + 1);
        else {
          G.state = 'win';
          sfx.win();
          endTitle.textContent = 'CHIẾN THẮNG!';
          endTitle.className = 'win';
          endScore.textContent = 'ĐIỂM CUỐI: ' + G.score;
          endMsg.textContent = 'Goku đã cứu vũ trụ khỏi nỗi ám ảnh!';
          endScreen.classList.remove('hidden');
        }
      }
    }

    // entities
    for (const e of G.enemies) e.update(dt, gameApi);
    G.enemies = G.enemies.filter(e => !e.dead);
    if (G.boss && !G.boss.dead) G.boss.update(dt, gameApi);
    if (G.boss && G.boss.dead && !G.boss._removed) { /* corpse stays until stage clear */ }

    for (const pr of G.projectiles) pr.update(dt, gameApi);
    G.projectiles = G.projectiles.filter(p => !p.dead);

    for (const pa of G.particles) pa.update(dt);
    G.particles = G.particles.filter(p => p.life > 0);
    for (const d of G.dmgNums) d.update(dt);
    G.dmgNums = G.dmgNums.filter(d => d.life > 0);

    // camera
    const pcx = G.player.x + G.player.w / 2;
    const target = Math.max(0, Math.min(WORLD_W - W, pcx - W * 0.42));
    G.camera += (target - G.camera) * Math.min(1, dt * 6);

    // clouds drift
    for (const c of G.clouds) {
      c.x += c.v * dt;
      if (c.x > WORLD_W + 200) c.x = -200;
    }

    // clear edge-triggered inputs
    input.jumpPressed = false;
    input.attackPressed = false;
    input.ssjPressed = false;
  }

  // ---------- Render ----------
  function render(t) {
    // map logical coords (view.w x view.h) -> device pixels
    const scale = canvas.width / view.w;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.save();
    // screen shake
    if (G.shake > 0.3) {
      ctx.translate((Math.random() - 0.5) * G.shake, (Math.random() - 0.5) * G.shake);
      G.shake *= 0.88;
    } else G.shake = 0;

    const st = STAGES[G.stageIdx];
    drawBackground(st, G.camera, t);

    ctx.save();
    ctx.translate(-Math.round(G.camera), 0);

    for (const e of G.enemies) e.draw(ctx, t, gameApi);
    if (G.boss) {
      if (G.boss.dead) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, G.stageClearT / 2.6);
        G.boss.draw(ctx, t, gameApi);
        ctx.restore();
      } else {
        G.boss.draw(ctx, t, gameApi);
      }
    }
    for (const pr of G.projectiles) pr.draw(ctx);
    G.player.draw(ctx, t, gameApi);
    for (const pa of G.particles) pa.draw(ctx);
    for (const d of G.dmgNums) d.draw(ctx);

    ctx.restore();
    ctx.restore();
  }

  // ---------- HUD ----------
  function updateHUD() {
    const p = G.player;
    hpFill.style.width = (p.hp / p.maxHp * 100) + '%';
    hpText.textContent = `${Math.ceil(p.hp)}/${p.maxHp}`;
    kiFill.style.width = (p.ki / p.maxKi * 100) + '%';
    kiText.textContent = p.ssJ ? 'Ki ★ SSJ' : 'Ki';
    kiFill.style.background = p.ssJ
      ? 'linear-gradient(#ffd54f,#ff8f00)' : '';
    scoreLabel.textContent = 'ĐIỂM: ' + G.score;
    const b = G.boss;
    if (b && !b.dead) {
      bossFill.style.width = (b.hp / b.maxHp * 100) + '%';
    }
  }

  // ---------- Main loop ----------
  let last = performance.now();
  function loop(now) {
    requestAnimationFrame(loop);
    // canvas bị ẩn (chế độ Wall Defense) → ngủ đông hoàn toàn
    if (canvas.offsetParent === null) { last = now; return; }
    let dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (G.hitstop > 0) { G.hitstop -= dt; dt *= 0.15; }
    if (G.state === 'play' && !G.paused) update(dt);
    else if (G.state !== 'play') {
      // idle anim on title/end screens
      G.time += dt;
      for (const pa of G.particles) pa.update(dt);
      G.particles = G.particles.filter(p => p.life > 0);
    }
    render(G.time);
    updateHUD();
  }

  // ---------- Boot ----------
  function initClouds() {
    G.clouds = [];
    for (let i = 0; i < 10; i++) {
      G.clouds.push({
        x: Math.random() * (WORLD_W + 400),
        y: 40 + Math.random() * 140,
        s: 24 + Math.random() * 30,
        f: 0.1 + Math.random() * 0.25,
        v: 6 + Math.random() * 14,
      });
    }
  }

  Assets.load().then(() => {
    initClouds();
    // draw a preview frame behind title
    G.player.reset(120, groundAt(120));
    requestAnimationFrame(loop);
  });

  // debug/testing handle
  window.__GOKU = G;
  window.__STAGE = { start: startGame, startAt: startGameAt, toMenu, state: () => G.state, paused: () => G.paused };
})();
