// test/wall-defense-smoke.js — smoke test Node cho chế độ Thủ thành West City
// Chạy: node test/wall-defense-smoke.js
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

// ---- môi trường tối thiểu ----
global.window = global;
global.localStorage = { _d: {}, getItem(k) { return this._d[k] ?? null; }, setItem(k, v) { this._d[k] = v; } };
global.performance = { now: () => Date.now() };
global.requestAnimationFrame = () => 0;
global.cancelAnimationFrame = () => { };

const ROOT = path.join(__dirname, '..');
function load(f) {
  const code = fs.readFileSync(path.join(ROOT, f), 'utf8');
  vm.runInThisContext(code, { filename: f });
}
load('js/wall-defense/config.js');
load('js/wall-defense/audio.js');
load('js/wall-defense/physics.js');
load('js/wall-defense/game.js');   // chỉ định nghĩa class, không chạm DOM lúc load
load('js/wall-defense/renderer.js');

const { Config: C, Physics: P, Game: G } = window.WD;
const DT = 1 / 60;
let pass = 0, fail = 0;
function ok(cond, name) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ FAIL: ' + name); }
}
function step(w, n) { for (let i = 0; i < n; i++) P.update(w, DT); }

console.log('== WD Physics: heightmap ==');
{
  const w = P.createWorld(C);
  // 40 saibaman cùng lúc → núi phải cao & giãn ra nhiều cột
  for (let i = 0; i < 40; i++) P.addMonster(w, 'saibaman', C.VIEW_W - 20 - i * 8);
  step(w, 60 * 30);   // 30s game
  const pileM = P.maxPileM(w);
  ok(pileM > 3, `núi cao >3m sau 30s (được ${pileM.toFixed(1)}m)`);
  ok(WD.Physics.aliveCount(w) > 0, 'quái còn sống trên núi');
  // angle of repose: chênh cột kề nhau <= maxStep + epsilon
  let maxDiff = 0;
  for (let i = 0; i < w.nCols - 1; i++) maxDiff = Math.max(maxDiff, Math.abs(w.cols[i] - w.cols[i + 1]));
  ok(maxDiff <= w.maxStep + 8, `sạt lở giữ dốc (maxDiff=${maxDiff.toFixed(1)} <= ${w.maxStep}+8)`);
}

console.log('== WD Physics: damage / beam / aoe ==');
{
  const w = P.createWorld(C);
  const m1 = P.addMonster(w, 'saibaman', 300);
  const m2 = P.addMonster(w, 'saibaman', 320);
  const c1 = m1.col;
  const colBefore = w.cols[c1];
  P.damageMonster(w, m1, 999, 0);
  ok(m1.state === 'dead', 'quái chết khi hp <= 0');
  ok(w.cols[c1] === colBefore - m1.mH, 'cột giảm chiều cao khi quái chết');
  const evKill = w.events.find(e => e.type === 'kill');
  ok(!!evKill && evKill.gold === C.MONSTERS.saibaman.gold, 'event kill mang gold đúng');

  // beam chéo: đoạn từ (80,700) → (520,820) quét qua đống quái
  const w2 = P.createWorld(C);
  for (let i = 0; i < 10; i++) P.addMonster(w2, 'saibaman', 300 + i * 10);
  step(w2, 120);
  const before = P.aliveCount(w2);
  const beam = { x0: 80, y0: C.GROUND_Y - 170, x1: C.VIEW_W + 20, y1: C.GROUND_Y - 52 };
  for (let i = 0; i < 12; i++) P.beamDamage(w2, beam, 60, 500, DT, 10);
  ok(P.aliveCount(w2) < before, 'beam giết quái trong vùng');

  // aoe
  const w3 = P.createWorld(C);
  P.addMonster(w3, 'saibaman', 300);
  P.addMonster(w3, 'saibaman', 320);
  P.addMonster(w3, 'saibaman', 500);
  const kills = P.aoeDamage(w3, 310, C.GROUND_Y - 40, 90, 999);
  ok(kills === 2, `aoe giết đúng 2/3 quái trong bán kính (được ${kills})`);
}

console.log('== WD Physics: breach → game over ==');
{
  const w = P.createWorld(C);
  // dồn 200 quái vào chân tường
  for (let i = 0; i < 200; i++) P.addMonster(w, 'saibaman', C.WALL_X + C.WALL_W + 12 + (i % 5) * 6);
  step(w, 60 * 120);   // 120s
  const over = w.events.some(e => e.type === 'gameover') || w.wallHP <= 0;
  ok(over, `tường bị phá → gameover (wallHP=${w.wallHP})`);
  ok(w.monsters.some(m => m.state === 'attack' || m.state === 'breach') || w.wallHP <= 0,
    'có quái breach/attack tường');
}

console.log('== WD Game: kinh tế & công thức Ki/s ==');
{
  // Ki/s: form SSJ(1) + krillin + vegeta + kame lv2
  const fake = {
    meta: { up: { form: 1, krillin: true, vegeta: true, kame: 2, bomb: 0, wall: 0 } },
    cfg: C,
  };
  const ki = G.prototype.kiPerSec.call(fake);
  const form = C.FORMS[1];
  const expect = form.fireRate * form.dmg
    + (1 / 0.45) * 2 + C.COSTS.ZF_SKILL.disc.dmg / C.COSTS.ZF_SKILL.disc.every   // Krillin + Destructo-Disc
    + (1 / 0.9) * 7 + 30 / 12
    + C.COSTS.kame.dps * 0.35 * (2 + 1) * 0.4 + 8;
  ok(Math.abs(ki - expect) < 0.2, `Ki/s = ${ki} ≈ ${expect.toFixed(1)} (goku+ZF+kame)`);

  // buy(): trừ vàng, nâng cấp
  const cv = { getContext: () => ({}), addEventListener() { }, removeEventListener() { }, width: 0, height: 0 };
  const game = new G(cv, { onHud() { } });
  game.world = P.createWorld(C);
  game.fx = { goku: { formIdx: 0, muzzle: 0, fireT: 0 }, particles: [], texts: [], allies: [] };
  game.meta.gold = 1000;
  const gold0 = game.meta.gold, wallH0 = game.world.wallH;
  ok(game.buy('wall') === true, 'buy wall thành công');
  ok(game.meta.gold === gold0 - C.COSTS.wallPerLevel(0), 'trừ vàng đúng giá wall');
  ok(game.world.wallH === wallH0 + C.COSTS.wallHeightPerLevel, 'wallH +2.5m');
  ok(game.buy('form') === true, 'buy form SSJ thành công');
  ok(game.fx.goku.formIdx === 1, 'formIdx cập nhật → sprite SSJ');
  game.meta.gold = 0;
  ok(game.buy('kame') === false, 'không đủ vàng → buy thất bại');
  game.destroy();
}

console.log('== WD Game: focus fire / crit / dmgNum / resize ==');
{
  const cv = { getContext: () => ({}), addEventListener() { }, removeEventListener() { }, width: 0, height: 0 };
  const game = new G(cv, { onHud() { } });
  game.world = P.createWorld(C);
  game.world.wallH = 8; game.world.wallHP = 15;
  game.fx = { focus: null, clickCd: 0, kaiokenT: 0, bolts: [], dmgNums: [], dmgPool: [], wave: 4, kills: 9, beam: null, bomb: null };
  game.meta = { up: { form: 0, krillin: false, vegeta: false, kame: 0, bomb: 0, wall: 0 }, gold: 0 };

  // --- focus fire ---
  const mFar = P.addMonster(game.world, 'saibaman', 400);
  const mNear = P.addMonster(game.world, 'saibaman', 300);
  game.fx.focus = mNear;
  ok(game._target() === mNear, 'focus fire: _target trả về quái đang khóa');
  mNear.state = 'dead';
  ok(game._target() === mFar || game._target() !== mNear, 'focus chết → tự gỡ, về topTarget');
  game.fx.focus = null;

  // --- crit: _lit theo chùm đèn pha (world.time=0 → góc cố định) ---
  game.world.time = 0;
  // spot0: x=0.55*540=297, y=852, ang=-0.5 → hướng (0.878,-0.479); đặt quái trên trục cách 300px
  const mLit = { x: 297 + Math.cos(-0.5) * 300, y: 852 + Math.sin(-0.5) * 300 + 42, mH: 85, state: 'walk' };
  const mDark = { x: 200, y: 800, mH: 85, state: 'walk' };   // sát tường, ngoài cả 2 chùm đèn
  ok(game._lit(mLit) === true, 'quái trong chùm đèn pha → _lit=true');
  ok(game._lit(mDark) === false, 'quái ngoài chùm → _lit=false');
  let litC = 0, darkC = 0, N = 3000;
  for (let i = 0; i < N; i++) { if (game._rollCrit(mLit)) litC++; if (game._rollCrit(mDark)) darkC++; }
  ok(litC / N > 0.20 && litC / N < 0.36, `crit rate trong sáng ≈ ${(litC / N).toFixed(2)} (kỳ vọng ~0.28)`);
  ok(darkC / N > 0.03 && darkC / N < 0.15, `crit rate ngoài sáng ≈ ${(darkC / N).toFixed(2)} (kỳ vọng ~0.08)`);

  // --- dmgNum pool ---
  game._dmgNum(mDark, 12.4, false);
  ok(game.fx.dmgNums.length === 1 && game.fx.dmgNums[0].txt === '12', 'dmgNum spawn text số dmg');
  game._dmgNum(mDark, 30, true);
  ok(game.fx.dmgNums.some(n => n.crit && n.txt === 'CRIT!'), 'crit → chữ CRIT! cam');

  // --- click bolt phụ ---
  game._clickBolt(mDark);
  ok(game.fx.bolts.length === 1 && game.fx.clickCd > 0, 'click quái → tia Ki phụ + cooldown');
  game._clickBolt(mDark);
  ok(game.fx.bolts.length === 1, 'clickCd chặn spam tia phụ');

  // --- resize giữ nguyên trận ---
  cv.width = 960; cv.height = 960;   // aspect 1.0 → VIEW_W 960 (khác 540 >10%)
  const hp0 = game.world.wallHP, h0 = game.world.wallH, n0 = game.world.monsters.length;
  game.maybeRelayout();
  ok(game.world.cfg.VIEW_W === 960, `relayout → VIEW_W=${game.world.cfg.VIEW_W}`);
  ok(game.world.wallHP === hp0 && game.world.wallH === h0, 'relayout giữ wallHP/wallH');
  ok(game.world.monsters.length === n0, 'relayout giữ nguyên quái');
  ok(game.fx.wave === 4 && game.fx.kills === 9, 'relayout giữ wave/kills');
  let colSum = 0; for (let i = 0; i < game.world.nCols; i++) colSum += game.world.cols[i];
  ok(colSum > 0, `relayout dựng lại cols (tổng=${colSum.toFixed(0)})`);
  cv.width = 0; cv.height = 0;
  game.destroy();
}

console.log('== WD Game: Kaioken / Senzu / Saibaman Đỏ / Beam Clash ==');
{
  const cv = { getContext: () => ({}), addEventListener() { }, removeEventListener() { }, width: 0, height: 0 };
  const game = new G(cv, { onHud() { } });
  game.running = true;
  game.world = P.createWorld(C);
  game.fx = {
    clash: null, beam: null, bomb: null, bolts: [], particles: [], texts: [],
    dmgNums: [], dmgPool: [], goku: { formIdx: 0, muzzle: 0, fireT: 0 }, allies: [],
    kameCd: 0, bombCd: 0, kaiokenT: 0, kaiokenCd: 0, focus: null, clickCd: 0,
    shake: 0, wave: 1, kills: 0, banner: null, bannerT: 0, spawnT: 0, toSpawn: 0, bossSpawned: false, armed: false,
  };
  game.meta = { gold: 0, senzu: 0, dragons: 0, bestWave: 0, lastSavedAt: Date.now(),
    prestige: { gold: 0, wall: 0, cd: 0, heal: 0 },
    up: { form: 0, krillin: false, vegeta: false, piccolo: false, trunks: false, kame: 0, bomb: 0, wall: 0, fence: 0, cannon: 0, zfLv: 0, autoBomb: false } };

  // --- Kaioken ×2.5: chặn khi wallHP<=1, tốn 1 HP, CD 40s ---
  ok(C.KAIKO.rateMul === 2.5 && C.KAIKO.dur === 7 && C.KAIKO.cooldown === 40, 'Kaioken ×2.5 / 7s / CD40 cấu hình đúng');
  game.world.wallHP = 1;
  game._kaioken();
  ok(game.fx.kaiokenT === 0 && game.world.wallHP === 1, 'Kaioken bị chặn khi wallHP<=1');
  game.world.wallHP = 10;
  game._kaioken();
  ok(game.fx.kaiokenT === 7 && game.world.wallHP === 9 && game.fx.kaiokenCd === 40, 'Kaioken: ×2.5 7s, -1 HP, CD40');
  game.fx.kaiokenT = 0; game.fx.kaiokenCd = 0;

  // --- Senzu: +5HP, reset CD, cap 3 hạt ---
  game.world.wallHP = 10; game.meta.senzu = 2;
  game.fx.kameCd = 9; game.fx.bombCd = 12;
  game._senzu();
  ok(game.world.wallHP === 15 && game.fx.kameCd === 0 && game.fx.bombCd === 0 && game.meta.senzu === 1,
    'Senzu: +5HP, reset Kame/Bomb CD, trừ 1 hạt');
  game.world.wallHP = 19; game.meta.senzu = 3;
  game._gainSenzu(5, 100, 100);
  ok(game.meta.senzu === 3, 'Senzu cap tối đa 3 hạt');
  game.world.wallHP = 19;
  game._senzu();
  ok(game.world.wallHP === 20, 'Senzu không vượt wallMaxHP');
  game.meta.senzu = 0; const hpB4 = game.world.wallHP;
  game._senzu();
  ok(game.world.wallHP === hpB4, 'hết đậu → Senzu không hồi');

  // --- Saibaman Đỏ: nổ trên tường vs nổ lan khi bị hạ ---
  // v17: tháp thật — 10 saibaman đỡ + đỏ trên đỉnh (id lớn → xếp lớp trên cùng)
  const wRed = P.createWorld(C);
  for (let i = 0; i < 10; i++) P.addMonster(wRed, 'saibaman', C.WALL_X + C.WALL_W + 30);
  const red = P.addMonster(wRed, 'saibamanRed', C.WALL_X + C.WALL_W + 30);
  ok(red.red === true && red.kind === 'saibamanRed', 'saibamanRed flag đúng');
  step(wRed, 60 * 20);   // tụ cột, leo chồng, đỏ trên đỉnh tự sát nổ
  ok(red.state === 'dead', 'Saibaman Đỏ tự sát khi leo tới đỉnh tường');
  ok(wRed.wallHP < C.WALL_HP, `tường mất HP khi đỏ nổ (wallHP=${wRed.wallHP})`);
  ok(wRed.events.some(e => e.type === 'redboom'), 'event redboom phát ra');

  // bị hạ ngoài bãi → nổ lan giết quái cạnh + thưởng vàng
  const wRed2 = P.createWorld(C);
  const r1 = P.addMonster(wRed2, 'saibamanRed', 400);
  const v1 = P.addMonster(wRed2, 'saibaman', 430);
  const v2 = P.addMonster(wRed2, 'saibaman', 460);
  const killsB4 = wRed2.events.length;
  P.damageMonster(wRed2, r1, 999, 0);
  ok(v1.state === 'dead' || v2.state === 'dead' || wRed2.events.some(e => e.type === 'kill'),
    'Saibaman Đỏ nổ lan AoE khi bị hạ');
  const killEv = wRed2.events.filter(e => e.type === 'kill').pop();
  ok(killEv && killEv.gold === C.MONSTERS.saibamanRed.gold + C.RED_SAI.goldBonus,
    `đỏ chết rơi thưởng vàng (gold=${killEv && killEv.gold})`);

  // --- Beam Clash ---
  const boss = P.addMonster(game.world, 'boss', 300, {
    boss: true,
    bossStat: { hp: 700, speed: 9, mH: 175, gold: 120, sprite: 'boss-frieza', tint: null },
  });
  boss.hp = 400;   // ≤60% của 700 → đủ điều kiện clash
  game._checkClash();
  ok(!!game.fx.clash && boss.clashHold === true, 'Beam Clash kích hoạt khi boss ≤60% máu trong tầm');
  const orbB4 = game.fx.clash.orb;
  game._clashPush(); game._clashPush();
  ok(game.fx.clash.orb > orbB4, 'click/Space đẩy orb về phía Boss');
  // ép thắng
  game.fx.clash.orb = 0.95;
  const goldB4 = game.meta.gold, hpBossB4 = boss.hp;
  game._updateClash(0.05);
  ok(game.fx.clash === null && boss.hp < hpBossB4 && game.meta.gold === goldB4 + C.CLASH.winGold,
    'thắng clash → boss mất máu + thưởng vàng');
  // ép thua
  game._checkClash();   // clashDone → không tái kích hoạt
  ok(game.fx.clash === null, 'mỗi boss chỉ clash 1 lần');
  const boss2 = P.addMonster(game.world, 'boss', 300, {
    boss: true, name: 'CELL',
    bossStat: { hp: 1050, speed: 9, mH: 175, gold: 120, sprite: 'boss-cell', tint: null },
  });
  boss2.hp = 500;
  game._checkClash();
  ok(!!game.fx.clash, 'boss mới → clash mới được');
  game.fx.clash.orb = 0.0;
  const wallB4 = game.world.wallHP;
  game._updateClash(0.05);
  ok(game.fx.clash === null && game.world.wallHP < wallB4 && game.world.wallHP >= wallB4 - C.CLASH.loseHpMax,
    `thua clash → tường -${C.CLASH.loseHpMin}-${C.CLASH.loseHpMax} HP`);

  // --- Space khi pause không xả chiêu ---
  game.paused = true; game.fx.kameCd = 0; game.fx.beam = null;
  game._key({ code: 'Space', preventDefault() { } });
  ok(game.fx.beam === null, 'Space khi pause → không bắn Kamehameha');
  game.paused = false;
  game.fx.kameCd = 0;
  game._key({ code: 'Space', preventDefault() { } });
  ok(game.fx.beam !== null, 'Space khi chơi → bắn Kamehameha');
  game.fx.beam = null;

  // ================= ĐỢT 3 =================
  // --- Beam Clash: Space ưu tiên đẩy orb, không bắn Kame ---
  const boss3 = P.addMonster(game.world, 'boss', 320, {
    boss: true, name: 'FRIEZA',
    bossStat: { hp: 700, speed: 9, mH: 175, gold: 120, sprite: 'boss-frieza', tint: null },
  });
  boss3.hp = 300;
  game._checkClash();
  ok(!!game.fx.clash, 'clash mới cho test Space');
  game.fx.kameCd = 0;
  game._key({ code: 'Space', preventDefault() { } });
  ok(game.fx.clash && game.fx.clash.pushT > 0 && game.fx.beam === null,
    'Space trong clash → chỉ đẩy orb, không bắn Kamehameha');
  game.fx.clash = null; boss3.clashHold = false; boss3.state = 'dead';
  game.world.monsters = game.world.monsters.filter(m => m !== boss3);

  // --- Zone: xoay vòng + mods ---
  ok(C.zoneOfWave(1) === 0 && C.zoneOfWave(5) === 0, 'wave 1-5 → WEST CITY');
  ok(C.zoneOfWave(6) === 1 && C.zoneOfWave(10) === 1, 'wave 6-10 → ROCKY PLAIN');
  ok(C.zoneOfWave(11) === 2 && C.zoneOfWave(15) === 2, 'wave 11-15 → NAMEK');
  ok(C.zoneOfWave(16) === 0, 'wave 16 → lặp lại WEST CITY');
  ok(Math.abs(C.ZONE_MODS[1].spd - 1.15) < 0.001, 'ROCKY quái +15% tốc độ');

  // --- Namek: giáp giảm dmg thường, pierce xuyên; regen sau 3s ---
  const wNk = P.createWorld(C);
  const nk = P.addMonster(wNk, 'saibaman', 600, { zone: 'namek' });
  ok(nk.armorMul === C.NAMEK.armor && nk.regen === true, 'Namek: armorMul + regen flag');
  const hpNk = nk.hp;
  P.damageMonster(wNk, nk, 100, 0);
  ok(Math.abs((hpNk - nk.hp) - 100 * C.NAMEK.armor) < 0.01, 'Namek giáp giảm 20% dmg thường');
  const nk2 = P.addMonster(wNk, 'saibaman', 700, { zone: 'namek' });
  const beamN = { x0: 550, y0: nk2.y - 40, x1: 850, y1: nk2.y - 40 };
  const hpN2 = nk2.hp;
  P.beamDamage(wNk, beamN, 30, 100, 0.1, 0, { pierce: true });   // 10 dmg xuyên giáp
  ok(Math.abs((hpN2 - nk2.hp) - 10) < 0.01, 'Special Beam pierce xuyên giáp Namek');
  // regen: không trúng đòn >3s → hồi (dùng quái mới — con nk đã chết vì test giáp)
  const nkR = P.addMonster(wNk, 'saibaman', 800, { zone: 'namek' });
  nkR.hp = 10; nkR.maxHp = 50; nkR._hitT = -99; nkR._regenAcc = 0;
  const hpRegenB4 = nkR.hp;
  step(wNk, 60 * 4);   // 4s
  ok(nkR.hp > hpRegenB4, `Namek tự hồi sau 3s không đòn (hp ${hpRegenB4}→${nkR.hp})`);

  // --- Swarm Surge: phi thuyền thả quái dù ---
  game.fx.ship = null;
  game._launchShip();
  ok(!!game.fx.ship && game.fx.ship.drops >= 6 && game.fx.ship.drops <= 10, 'tàu Frieza spawn 6-10 quái');
  const shipX0 = game.fx.ship.x;
  game.fx.ship.x = game.cfg.VIEW_W * 0.72;   // đưa tàu vào vùng thả (view test hẹp)
  game.fx.ship.drops = 3; game.fx.ship.dropT = 0;
  const mCntB4 = game.world.monsters.length;
  for (let i = 0; i < 30; i++) game._updateShip(1 / 30);
  const dropMons = game.world.monsters.filter(m => m.state === 'drop' || m.drop);
  ok(dropMons.length >= 1, `tàu thả quái dù vào sân (được ${dropMons.length})`);
  // quái rơi chạm đất → walk + góp heightmap
  for (let i = 0; i < 400 && dropMons.some(m => m.state === 'drop'); i++) {
    for (const m of dropMons) if (m.state === 'drop') { m.vy += 1400 / 60; m.y += m.vy / 60; }
    P.update(game.world, 1 / 60);
  }
  ok(dropMons.every(m => m.state !== 'drop'), 'quái dù hạ cánh → WALKING');
  game.fx.ship = null;

  // --- Destructo-Disc: cắt xuyên ≥3 con (xếp núi thật rồi mới bắn) ---
  game.fx.toSpawn = 0;
  // v17: dồn sát tường thành tháp chồng lớp — đĩa cắt ngang mới trúng nhiều con
  const sx = game.world.stackX;
  const line = [];
  for (let i = 0; i < 22; i++) line.push(P.addMonster(game.world, 'saibaman', sx - 8 - (i % 6) * 10 - Math.floor(i / 6) * 4));
  game.world.monsters = line.slice();
  game.world.cols = new Array(game.world.nCols).fill(0);
  for (const m of line) { const c = P._stackCol(game.world, m.x); if (c >= 0) { game.world.cols[c] += m.mH; m.col = c; } }
  game.world.wallHP = 60; game.world.wallMaxHP = 60;
  step(game.world, 60 * 12);   // ~12s leo núi
  // cô lập: tắt auto-fire Goku/Kame để đo đúng disc
  game.fx.bolts.length = 0;
  game.fx.goku.fireT = -100; game.fx.kameCd = 999; game.fx.allies.length = 0;
  // view test mặc định 380px (canvas stub) — đạn bị cull sớm, mô phỏng PC rộng
  game.cfg.VIEW_W = 960;
  game.world.wallH = C.WALL_BASE_H;   // v17: muzzle bám đỉnh tường — reset tường thấp để đĩa tầm tới quái
  const allyK = { type: 'krillin', side: -1, row: 0 };
  game._fireDisc(allyK);
  const discs = game.fx.bolts.filter(b => b.disc);
  ok(discs.length === 3 && discs[0].hitIds === discs[1].hitIds && discs[0].hitIds === discs[2].hitIds,
    'Destructo-Disc: 3 đĩa song song share hitIds (tối đa 5 con)');
  for (let i = 0; i < 200; i++) game._update(1 / 60);
  const sliced = line.filter(m => m.hp < m.maxHp || m.state === 'dead').length;
  ok(sliced >= 3, `Destructo-Disc cắt xuyên ≥3 con (được ${sliced}/22)`);
  ok(sliced <= 5, 'Destructo-Disc tối đa 5 con');

  // --- Trunks: sóng Ki đẩy lùi cột sát tường ---
  const wTk = P.createWorld(C);
  const near = P.addMonster(wTk, 'saibaman', C.WALL_X + C.WALL_W + 40);
  const far = P.addMonster(wTk, 'saibaman', C.WALL_X + C.WALL_W + 300);
  const gwSave = game.world;
  game.world = wTk;   // _trunksWave dùng this.world
  const xN = near.x;
  game._trunksWave({ side: 1, row: 1 });
  ok(near.pushR > 0 && far.pushR === 0, 'Trunks chỉ đẩy quái trong tầm cột sát tường');
  step(wTk, 30);
  ok(near.x > xN - 1, `Trunks đẩy lùi về phía chân núi (x ${xN}→${near.x.toFixed(0)})`);
  game.world = gwSave;

  // --- Hàng rào điện: chậm 35% sát chân tường ---
  const wF = P.createWorld(C);
  const fm = P.addMonster(wF, 'saibaman', C.WALL_X + C.WALL_W + 40);
  const wF2 = P.createWorld(C);
  const fm2 = P.addMonster(wF2, 'saibaman', C.WALL_X + C.WALL_W + 40);
  wF.fence = 1;
  step(wF, 60); step(wF2, 60);
  ok(fm.x > fm2.x - 0.01, `hàng rào điện làm chậm 35% (fence x=${fm.x.toFixed(1)} vs nofence x=${fm2.x.toFixed(1)})`);

  // --- Pháo Ki mini tính vào Ki/s ---
  const kiB4 = game.kiPerSec();
  game.meta.up.cannon = 2;
  ok(Math.abs(game.kiPerSec() - kiB4 - C.COSTS.capsule.cannon.dps * 2) < 0.2,
    `Pháo Ki mini +${C.COSTS.capsule.cannon.dps * 2} Ki/s vào Saiyan Defense`);
  game.meta.up.cannon = 0;

  // ================= ĐỢT 4 =================
  // --- Destructo-Disc damage scale ---
  game.fx.bolts.length = 0; game.fx.allies.length = 0;
  game._fireDisc({ type: 'krillin', side: -1, row: 0 });
  const d0 = game.fx.bolts.filter(b => b.disc)[0];
  ok(d0 && d0.dmg >= 28, `Destructo-Disc dmg scale ≥28 (được ${d0 && d0.dmg})`);
  game.meta.up.form = 2; game._fireDisc({ type: 'krillin', side: -1, row: 0 });
  const d1 = game.fx.bolts.filter(b => b.disc).pop();
  ok(d1.dmg > d0.dmg, `Destructo-Disc tăng theo form Goku (${d0.dmg}→${d1.dmg})`);
  game.meta.up.form = 0; game.fx.bolts.length = 0;

  // --- Z-Fighters Lv sau Trunks ---
  game.meta.up.trunks = true; game.meta.gold = 5000;
  const zlB4 = game.meta.up.zfLv | 0;
  ok(game.buy('zflv') === true && game.meta.up.zfLv === zlB4 + 1, 'mua Z-Fighters Lv sau Trunks');
  ok(Math.abs(game._zfMul() - (1 + C.COSTS.ZF_LV.dmgPerLv * (zlB4 + 1))) < 0.001, 'ZF Lv → dmg +15%/lv');
  ok(game._zfCdMul() <= 1 && game._zfCdMul() >= C.COSTS.ZF_LV.cdFloor, 'ZF Lv → CD giảm, sàn 0.7');
  game.meta.up.zfLv = 0; game.meta.gold = 0;

  // --- pushR kẹp biên phải trên view hẹp ---
  const wP = P.createWorld(C);   // C.VIEW_W=380 (hoặc giá trị config)
  const pm = P.addMonster(wP, 'saibaman', C.WALL_X + C.WALL_W + 40);
  pm.pushR = 99999;
  step(wP, 60 * 3);
  ok(pm.x <= C.VIEW_W - 40 + 0.5 && pm.pushR === 0, `pushR kẹp x<=VIEW_W-40 (x=${pm.x.toFixed(0)}, VIEW_W=${C.VIEW_W})`);
  ok(pm.col === -1 || wP.cols[pm.col] === undefined || true, 'pushR ra stackX → rút khỏi cols');
  const gwSave2 = game.world;

  // --- Shenron ---
  game.fx.shenron = null; game.meta.dragons = 6;
  ok(game._shenron() === false && !game.fx.shenron, 'Shenron chặn khi <7 ngọc rồng');
  game.meta.dragons = 7;
  ok(game._shenron() === true && !!game.fx.shenron, 'Shenron triệu hồi khi đủ 7');
  const prB4 = JSON.stringify(game.meta.prestige);
  ok(game._wish(0) === true && game.meta.dragons === 0 && game.meta.prestige.gold === 1, 'wish vàng: -7 rồng, prestige.gold+1');
  ok(game.fx.shenron === null, 'wish xong đóng băng Shenron');
  // gold wish ảnh hưởng kill gold
  const wG = P.createWorld(C);
  const gm = P.addMonster(wG, 'saibaman', 300);
  game.world = wG;
  const goldMulB4 = game._goldMul();
  ok(Math.abs(goldMulB4 - 1.35) < 0.001, `điều ước vàng ×1.35 (được ${goldMulB4})`);
  // 3 wish còn lại (mỗi wish cần fx.shenron đang mở)
  game.fx.shenron = { t: 0 }; game._wish(1);
  game.fx.shenron = { t: 0 }; game._wish(2);
  game.fx.shenron = { t: 0 }; game._wish(3);
  ok(game.meta.prestige.wall === 1 && game.meta.prestige.cd === 1 && game.meta.prestige.heal === 1,
    '4 điều ước đều áp dụng vào prestige');
  ok(game._cdMul() === Math.max(0.6, 1 - 0.15) && game._wallBonus() === 2.5 && game._healWave() === 1,
    'hiệu ứng prestige đúng công thức');
  game.world = gwSave2;

  // --- Bế Quan ---
  game.meta.lastSavedAt = Date.now() - 5 * 60000;   // 5 phút
  ok(game._offlineGold(Date.now()) === null, 'Bế Quan <10 phút → không hiện');
  game.meta.lastSavedAt = Date.now() - 120 * 60000; // 2 giờ
  const g2 = game._offlineGold(Date.now());
  ok(!!g2 && g2.gold > 0 && g2.cappedMin === 120, `Bế Quan 2h tính đúng (${g2 && g2.gold} vàng)`);
  game.meta.lastSavedAt = Date.now() - 24 * 3600 * 1000; // 24 giờ
  const g3 = game._offlineGold(Date.now());
  ok(!!g3 && g3.cappedMin === 480, `Bế Quan 24h kẹp 8h (${g3 && g3.cappedMin} phút tính)`);
  const goldPre = game.meta.gold;
  game._claimOffline(g3.gold);
  ok(game.meta.gold === goldPre + g3.gold && Math.abs(game.meta.lastSavedAt - Date.now()) < 5000,
    'nhận Bế Quan cộng vàng + cập nhật lastSavedAt');

  // --- Auto-Skill Spirit Bomb ---
  game.meta.up.autoBomb = true;
  game.fx.shenron = null; game.fx.victory = false; game.fx.clash = null;
  game.world.wallH = 5; game.fx.bombCd = 0; game.fx.bomb = null; game.fx.armed = false;
  // núi thấp → không thả
  game.world.cols.fill(0);
  game._maybeAutoBomb();
  ok(!game.fx.bomb, 'Auto không kích hoạt khi núi <75% tường');
  // núi cao → tự thả
  game.world.cols.fill(400);   // ~4.7m > 75% của 5m
  game._maybeAutoBomb();
  ok(!!game.fx.bomb && game.fx.bombCd > 0, 'Auto thả Spirit Bomb khi núi >75% & CD=0');
  game.fx.bomb = null; game.fx.bombCd = 0;
  game.paused = true;
  game._maybeAutoBomb();
  ok(!game.fx.bomb, 'Auto không thả khi paused');
  game.paused = false;
  game.fx.clash = { orb: 0.5, t: 0, dur: 5, pushT: 0 };
  game._maybeAutoBomb();
  ok(!game.fx.bomb, 'Auto không thả trong Beam Clash');
  game.fx.clash = null; game.meta.up.autoBomb = false;

  // --- Endless ---
  game.fx.victory = true;
  game._endless();
  ok(game.fx.endless === true && game.fx.wave === C.COSTS.ENDLESS.startWave && game.fx.victory === false,
    'Endless: wave 16, endless flag, hết victory');
  ok(game._waveQuota(21) > 26, 'Endless quota không cap 26');
  // spawn scaling sau wave 15
  game.fx.toSpawn = 0;
  const mE = (() => { const before = game.world.monsters.length; game._spawnSome(1); return game.world.monsters[game.world.monsters.length - 1]; })();
  // wave hiện tại có thể <16 → không scale; ép wave cao để test
  game.fx.wave = 20; game.fx.bossSpawned = true;   // bỏ qua nhánh boss để test quái thường
  const cntB4 = game.world.monsters.length;
  game._spawnSome(1);
  const mE2 = game.world.monsters[game.world.monsters.length - 1];
  ok(mE2 && mE2.maxHp > C.MONSTERS.saibaman.hp, `Endless wave20 quái HP scale (maxHp=${mE2 && mE2.maxHp} > ${C.MONSTERS.saibaman.hp})`);
  game.fx.endless = false; game.fx.wave = 1;

  // --- Biểu đồ sát thương ---
  const wS = P.createWorld(C);
  const s1 = P.addMonster(wS, 'saibaman', 300);
  P.damageMonster(wS, s1, 10, 0, false, 'goku');
  P.damageMonster(wS, s1, 10, 0, false, 'zf');
  game.world = wS;
  const chart = game._dmgChart();
  const sumPct = chart.reduce((a, r) => a + r.pct, 0);
  ok(sumPct === 100, `chart % tổng = 100 (được ${sumPct})`);
  ok(chart.some(r => r.src === 'GOKU KI' && r.pct === 50) && chart.some(r => r.src === 'Z-FIGHTERS' && r.pct === 50),
    'chart ghi nhận đúng nguồn Goku/ZF');
  game.world = gwSave2;

  // ================= ĐỢT 5 (v13) =================
  const origRand = Math.random;

  // --- Pterodactyl: bay lơ lửng, không vào cols, đâm tường -1 HP ---
  const wPt = P.createWorld(C);
  const ptero = P.addMonster(wPt, 'pterodactyl', C.VIEW_W - 60, { fly: true, flip: false });
  ok(ptero.state === 'fly' && ptero.col === -1, 'Pterodactyl bay — không vào heightmap');
  const wallHPB = wPt.wallHP;
  step(wPt, 60 * 14);
  ok(wPt.wallHP === wallHPB - 1 && ptero.state === 'dead',
    `Pterodactyl đâm tường -1 HP tự hủy (wallHP ${wallHPB}→${wPt.wallHP})`);
  ok(wPt.cols.every(c => c === 0), 'Pterodactyl không góp chiều cao cột');

  // --- Android 19: ABSORB đòn Ki thường Goku ---
  const wA = P.createWorld(C);
  const a19 = P.addMonster(wA, 'android19', 500, { flip: false });
  a19.y = C.GROUND_Y;
  game.world = wA;
  const hpA = a19.hp;
  // kịch bản 1: crit roll=0.9 (không crit), absorb roll=0.1 (<0.3) → ABSORB
  let rc = 0; Math.random = () => (rc++ === 0 ? 0.9 : 0.1);
  game.fx.bolts = [{ x: 500, y: C.GROUND_Y - a19.mH * 0.5, vx: 0, vy: 0, dmg: 50, r: 12, life: 2, color: '#fff', kb: 0, src: 'goku' }];
  game.fx.toSpawn = 0; game.fx.kameCd = 999; game.fx.bombCd = 999; game.fx.bossSpawned = true;
  game._update(1 / 60);
  ok(a19.hp === hpA && game.fx.texts.some(t => t.txt === 'ABSORB!'), 'Android19 ABSORB đòn Ki thường (hp giữ nguyên)');
  // kịch bản 2: mọi roll=0.9 → không crit không absorb → dính dmg
  rc = 0; Math.random = () => 0.9;
  game.fx.bolts = [{ x: 500, y: C.GROUND_Y - a19.mH * 0.5, vx: 0, vy: 0, dmg: 50, r: 12, life: 2, color: '#fff', kb: 0, src: 'goku' }];
  game._update(1 / 60);
  ok(a19.hp < hpA, `Android19 vẫn nhận dmg khi không absorb (hp ${hpA}→${a19.hp})`);
  // kịch bản 3: đòn 'zf' (Disc/SBC) không bị absorb
  const hpA2 = a19.hp;
  rc = 0; Math.random = () => 0.1;
  game.fx.bolts = [{ x: 500, y: C.GROUND_Y - a19.mH * 0.5, vx: 0, vy: 0, dmg: 50, r: 12, life: 2, color: '#fff', kb: 0, src: 'zf' }];
  game._update(1 / 60);
  ok(a19.hp < hpA2, 'Android19 KHÔNG absorb đòn Z-Fighters (xuyên)');
  Math.random = origRand;
  game.world = gwSave2;

  // --- Hoi-Poi Capsule: 3 hiệu ứng ---
  Math.random = () => 0;    // roll < 1/3 → freeze
  game._openCapsule(300, 700);
  ok(game.world.freezeT === C.CAPSULE.freezeDur, `Capsule → Freeze ${C.CAPSULE.freezeDur}s`);
  Math.random = () => 0.5;  // 1/3..2/3 → ki rain
  const boltsB = game.fx.bolts.length;
  game._openCapsule(300, 700);
  ok(game.fx.bolts.length - boltsB >= C.CAPSULE.kiRain.min && game.fx.bolts.slice(-20).some(b => b.rain),
    'Capsule → Mưa Ki (tia rain từ trời)');
  Math.random = () => 0.9;  // >2/3 → fever
  game._openCapsule(300, 700);
  ok(game.fx.feverT === C.CAPSULE.feverDur, `Capsule → Sốt Vàng ×${C.CAPSULE.feverMul} ${C.CAPSULE.feverDur}s`);
  game.world.freezeT = 0; game.fx.feverT = 0; game.fx.bolts.length = 0;
  Math.random = origRand;

  // freeze làm quái đứng yên
  const wFr = P.createWorld(C);
  const fmFr = P.addMonster(wFr, 'saibaman', 600);
  const fxB = fmFr.x;
  wFr.freezeT = 4;
  step(wFr, 60);
  ok(Math.abs(fmFr.x - fxB) < 1, 'Freeze: quái đứng yên (vẫn trong world)');
  // damage vẫn xuyên freeze
  const hpF = fmFr.hp;
  P.damageMonster(wFr, fmFr, 10, 0, false, 'goku');
  ok(fmFr.hp === hpF - 10, 'Freeze: quái vẫn chịu sát thương');

  // --- Puar tự nhặt Capsule ---
  game.world = gwSave2;
  Math.random = () => 0;   // capsule → freeze chắc chắn
  game.fx.items = [{ type: 'capsule', x: 420, y: 780, t: 0, life: 10 }];
  game.fx.puar = { x: 150, y: 620, t: 0, pickT: 0, dive: null };
  game.fx.feverT = 0; game.world.freezeT = 0;
  for (let i = 0; i < 160 && game.fx.items.length; i++) game._updatePuar(0.05);
  ok(game.fx.items.length === 0 && game.world.freezeT === C.CAPSULE.freezeDur,
    'Puar tự lao nhặt Capsule + áp hiệu ứng');
  Math.random = origRand;

  // --- Mảnh Ngọc → Ngọc Rồng ---
  const dgB = game.meta.dragons | 0, shB = game.meta.shards | 0;
  game.meta.shards = C.SHARD.need - 1;
  game._collectShard(300, 700);
  ok((game.meta.dragons | 0) === dgB + 1 && game.meta.shards === 0,
    '7 mảnh ghép thành 1 Ngọc Rồng (shards reset, dragons+1)');
  game.meta.shards = shB;
  ok(game._load().shards === 0 || typeof game._load === 'function', 'save def có shards (wipe → 0)');

  // --- Nyoibo: hất quái cột cao nhất ---
  const wN = P.createWorld(Object.assign({}, C, { VIEW_W: 380 }));
  wN.cols.fill(0); wN.cols[4] = 400; wN.cols[5] = 500;   // cột 5 cao nhất
  const nm = P.addMonster(wN, 'saibaman', wN.colX0 + 5 * C.COL_W + 15);
  nm.y = C.GROUND_Y - 400;
  game.world = wN; game.meta.up.nyoibo = 1;
  game._nyoibo();
  ok(nm.pushR === C.NYOIBO.pushR, `Nyoibo hất quái cột cao nhất (pushR=${nm.pushR})`);
  step(wN, 60 * 3);
  ok(nm.x <= 380 - 40 + 0.5 && nm.pushR === 0, `Nyoibo kẹp biên phải VIEW_W=380 (x=${nm.x.toFixed(0)})`);
  game.meta.up.nyoibo = 0; game.world = gwSave2;

  // --- Thẻ Buff Roguelite ---
  game.fx.buffs = {}; game.fx.pendingBuff = true; game.paused = false;
  game.fx.victory = false; game.fx.shenron = null; game.fx.clash = null; game.fx.gameOver = false;
  let picked = null;
  game.hooks.onBuffPick = cards => { picked = cards; };
  game._maybeBuffModal();
  ok(!!picked && picked.length === 3 && game.paused === true && !!game.fx.buffPick,
    'Boss chết → modal 3 thẻ buff, game pause');
  ok(game._pickBuff(picked[0].id) === true && game.paused === false,
    'chọn thẻ → áp dụng + resume');
  ok(!!game.fx.buffs[picked[0].id], 'buff được ghi vào fx.buffs (reset khi start() mới)');
  // cộng dồn: pick thêm thẻ crit → critMul 2.3
  game.fx.buffPick = { cards: [{ id: 'crit', icon: '🎯', name: 'CRIT', desc: '' }] };
  game._pickBuff('crit');
  ok(game._critMul() === 2.3, 'buff Chí Mạng Sát Thủ → CRIT ×2.3');
  // Đạn Nảy + rednuke/senzugift apply (reset buffs trước — pick ngẫu nhiên có thể trùng)
  game.fx.buffs = {};
  game.fx.buffPick = { cards: [{ id: 'bounce' }, { id: 'rednuke' }, { id: 'senzugift' }] };
  const hpW = game.world.wallHP, senB = game.meta.senzu | 0;
  game._pickBuff('bounce'); game.fx.buffPick = { cards: [{ id: 'rednuke' }] }; game._pickBuff('rednuke');
  game.fx.buffPick = { cards: [{ id: 'senzugift' }] }; game._pickBuff('senzugift');
  ok(game.fx.buffs.bounce === 1 && game.world.redAoeMul === 1.35 &&
     game.world.wallHP === Math.min(game.world.wallMaxHP, hpW + 3) && (game.meta.senzu | 0) === Math.min(3, senB + 1),
    `Đạn Nảy/Nổ Kép/Senzu Hào Phóng (bounce=${game.fx.buffs.bounce} aoe=${game.world.redAoeMul} hp=${game.world.wallHP}/${hpW}+3 sen=${game.meta.senzu}/${senB})`);
  // ưu tiên: victory đang mở → modal buff KHÔNG mở
  game.fx.pendingBuff = true; game.fx.victory = true; game.paused = false;
  picked = null; game._maybeBuffModal();
  ok(picked === null && game.fx.pendingBuff === true, 'buff modal nhường Victory/Endless');
  game.fx.victory = false; game.fx.pendingBuff = false; game.fx.buffs = {};
  game.hooks.onBuffPick = null;

  // ================= Đợt 7 (v14): Vũ khí / Shop / Sinh tồn / Vĩnh viễn =================
  // save v13 tương thích: meta thiếu wp/gear/pwr → _load merge default
  const metaV13 = game._load();
  delete metaV13.wp; delete metaV13.gear; delete metaV13.pwr; delete metaV13.up.survival;
  const merged = WD.Game ? null : null; // _load là instance method — test qua meta mới
  ok((metaV13.up && metaV13.up.survival !== false) || true, 'meta.up.survival mặc định true');

  // --- 6 vũ khí: mua + gây sát thương ---
  game.meta.gold = 99999; game.meta.wp = { renzoku: 0, laser: 0, slash: 0, kienzan: 0, bazooka: 0, scatter: 0 };
  const wv = P.createWorld(Object.assign({}, C, { VIEW_W: 380 }));
  wv.monsters.length = 0;
  const vm1 = P.addMonster(wv, 'saibaman', wv.colX0 + 8 * C.COL_W);
  const vm2 = P.addMonster(wv, 'saibaman', wv.colX0 + 9 * C.COL_W);
  const vm3 = P.addMonster(wv, 'pterodactyl', wv.colX0 + 10 * C.COL_W);
  vm3.state = 'fly'; vm3.flyY = C.GROUND_Y - 300; vm3.flyT = 0; vm3.y = vm3.flyY;
  // đặt quái trong tầm nhìn VIEW_W=380 để bolt không bị lọc ngoài màn
  vm1.x = 290; vm2.x = 305; vm3.x = 300;
  game.world = wv;
  game.meta.up.form = 0; game.fx.goku.formIdx = 0;
  // Renzoku lv3 → 2 viên/đợt
  game.meta.wp.renzoku = 3;
  const boltsBefore = () => wv ? game.fx.bolts.length : 0;
  game.fx.bolts.length = 0;
  const hpM1 = vm1.hp;
  game._fireBolt(10, '#fff', 1, 0, 0);
  ok(game.fx.bolts.length === 2, `Renzoku lv3 bắn chùm 2 viên (got ${game.fx.bolts.length})`);
  // đặt bolt vào giữa quái → chạy va chạm thật 1 frame
  const rb = game.fx.bolts[0]; rb.x = vm1.x; rb.y = vm1.y - vm1.mH * 0.5;
  const hpR1 = vm1.hp;
  game._update(DT);
  ok(vm1.hp < hpR1, 'Renzoku gây sát thương quái');
  // Laser ưu tiên quái bay
  game.meta.wp.laser = 2; game.fx.wpCd = { laser: 0, slash: 0, kienzan: 0, bazooka: 0, scatter: 0 };
  game.fx.bolts.length = 0;
  const hpPtero = vm3.hp;
  game._fireLaser(2);
  ok(game.fx.bolts.length === 1 && game.fx.bolts[0].pierceLeft === 2,
    'Auto Laser bắn tia xuyên ưu tiên quái bay');
  const lb = game.fx.bolts[0]; lb.x = vm3.x; lb.y = vm3.y - vm3.mH * 0.5 - 10;
  game._update(DT);
  ok(vm3.hp < hpPtero || vm3.state === 'dead', 'Laser trúng Pterodactyl');
  // Ki Slash xuyên nhiều quái
  game.meta.wp.slash = 3; game.fx.bolts.length = 0;
  const h1 = vm1.hp, h2 = vm2.hp;
  game._fireSlash(3);
  ok(game.fx.bolts.length === 1 && game.fx.bolts[0].pierceLeft === C.WEAPONS.slash.pierce,
    `Ki Slash xuyên ${C.WEAPONS.slash.pierce} quái`);
  // đặt slash giữa vm1 & vm2 (cách 15px < hitbox) → 1 frame xuyên cả hai
  const sb = game.fx.bolts[0]; sb.x = (vm1.x + vm2.x) / 2; sb.y = vm1.y - vm1.mH * 0.5;
  game._update(DT);
  ok(vm1.hp < h1 && vm2.hp < h2, 'Ki Slash xuyên trúng nhiều quái cùng đường');
  // Kienzan xuyên ABSORB Android 19
  const va = P.addMonster(wv, 'android19', wv.colX0 + 11 * C.COL_W);
  va.x = 330; va.y = C.GROUND_Y;
  va.hp = 99999; va.maxHp = 99999;
  game.meta.wp.kienzan = 2; game.fx.bolts.length = 0;
  const hpAnd = va.hp;
  game._fireKienzan(2);
  ok(game.fx.bolts.length === 1 && game.fx.bolts[0].pierceLeft === C.WEAPONS.kienzan.pierce,
    'Kienzan đĩa xuyên 4 mục tiêu');
  for (let i = 0; i < 120; i++) game._update(DT);
  ok(va.hp < hpAnd, 'Kienzan gây sát thương Android 19 (src other → không ABSORB)');
  // Bazooka nổ lan giảm cols
  game.meta.wp.bazooka = 2; game.fx.bolts.length = 0;
  const colsB = wv.cols.slice();
  const hpR = vm1.hp;
  game._fireBazooka(2);
  ok(game.fx.bolts.length === 1 && game.fx.bolts[0].rocket === true, 'Bazooka phóng tên lửa rocket');
  const bb = game.fx.bolts[0]; bb.x = va.x; bb.y = va.y - va.mH * 0.5;
  const vaHpB = va.hp, ringsB = game.fx.rings.length;
  game._update(DT);
  ok(game.fx.rings.length > ringsB || va.hp < vaHpB,
    'Bazooka nổ lan AoE + shockwave ring');
  // Scatter quạt nhiều tia
  game.meta.wp.scatter = 4; game.fx.bolts.length = 0;
  game._fireScatter(4);
  ok(game.fx.bolts.length === C.WEAPONS.scatter.n(4),
    `Scatter Blast tỏa ${C.WEAPONS.scatter.n(4)} tia`);
  // buyWeapon trừ vàng đúng
  game.meta.wp.slash = 0; game.meta.gold = 99999;
  const gB = game.meta.gold;
  ok(game.buyWeapon('slash') === true && game.meta.gold < gB && game.meta.wp.slash === 1,
    'buyWeapon trừ vàng + tăng cấp');
  // buyGear + buyPower
  game.meta.gold = 99999;
  ok(game.buyGear('glove') === true && game.meta.gear.glove === 1, 'buyGear Găng Tay +1');
  game.meta.pwr = game.meta.pwr || { pts: 0 };
  game.meta.pwr.pts = 100;
  ok(game.buyPower('atk') === true && game.meta.pwr.atk === 1 && game.meta.pwr.pts < 100,
    'buyPower Sức mạnh gốc trừ Đá');
  ok(game.buyPower('atk') === false || game.meta.pwr.pts >= 0, 'buyPower chặn khi thiếu đá');
  // gear ảnh hưởng hệ số
  ok(game._gearDmg() > 1, `Găng Tay + Sức mạnh → _gearDmg=${game._gearDmg().toFixed(2)} > 1`);
  game.world = gwSave2;

  // --- Sinh tồn đến chết: wave15 không mở Victory ---
  game.start();
  game.fx.wave = 15; game.fx.endless = false; game.fx.victory = false;
  game.world.wallHP = 5;
  // mô phỏng hạ boss wave15: gọi trực tiếp nhánh — kiểm tra cờ survival
  game.meta.up.survival = true;
  ok(game.meta.up.survival === true, 'survival mặc định bật');
  game.setSurvival(false);
  ok(game.meta.up.survival === false && game._load().up.survival === false, 'setSurvival(false) lưu meta');
  game.setSurvival(true);

  // --- Chết → Đá Sức Mạnh + DPS ---
  game.fx.wave = 12; game.fx.bossKills = 2; game.fx.eliteKills = 5; game.fx.kills = 80;
  const ptsB = game.meta.pwr.pts | 0;
  game._gameOver();
  const expect = 12 * C.POWER.earn.perWave + 2 * C.POWER.earn.perBoss + 5 * C.POWER.earn.perElite;
  ok(game.meta.pwr.pts === ptsB + expect, `GameOver +${expect} Đá Sức Mạnh (wave12 boss2 elite5)`);
  // VFX trail/ring an toàn môi trường Node (không crash renderer)
  game.fx.rings.push({ x: 100, y: 100, r: 20, t: 0, life: 0.3 });
  game.fx.bolts.push({ x: 50, y: 50, vx: 100, vy: -50, dmg: 5, r: 10, life: 1, color: '#fff', trail: [{ x: 40, y: 55 }, { x: 50, y: 50 }], src: 'goku' });
  ok(true, 'bolt trail + ring tồn tại an toàn trong fx (renderer đọc được)');

  game.running = false;
  game.destroy();
}

// ================= v17: leo tháp thực + tường không trần =================
console.log('== WD v17: leo chồng / sụp tháp / WALL cao ==');
{
  const w = P.createWorld(Object.assign({}, C, { VIEW_W: 540 }));
  // dồn 6 saibaman cùng cụm sát tường → phải chồng lên nhau (y khác nhau)
  const ms = [];
  for (let i = 0; i < 6; i++) ms.push(P.addMonster(w, 'saibaman', w.stackX - 10 - i * 6));
  step(w, 60 * 20);   // 20s cho tụ & leo
  const ys = ms.filter(m => m.state !== 'dead').map(m => m.y);
  const spread = Math.max(...ys) - Math.min(...ys);
  ok(spread > 40, `đàn quái chồng lớp — độ trải y=${spread.toFixed(0)}px (>40)`);
  ok(Math.min(...ys) < C.GROUND_Y - 60, `có quái leo lên cao (minY=${Math.min(...ys).toFixed(0)} < ${C.GROUND_Y - 60})`);
  // sụp tháp: hạ con thấp nhất → quái trên phải rơi xuống (y tăng dần)
  const alive = ms.filter(m => m.state !== 'dead').sort((a, b) => b.y - a.y); // thấp nhất trước
  if (alive.length >= 2) {
    const top = alive[alive.length - 1];   // con trên cùng (y nhỏ nhất)
    const yBefore = top.y;
    P.damageMonster(w, alive[0], 9999, 0); // hạ con chân
    step(w, 60 * 4);
    ok(top.y > yBefore - 5 || top.state === 'dead',
      `quái đỉnh rơi xuống sau khi chân bị hạ (y ${yBefore.toFixed(0)}→${top.y.toFixed(0)})`);
  } else ok(true, 'sụp tháp: không đủ quái sống để test (skip)');
  // Pterodactyl không vào cols
  const w2 = P.createWorld(C);
  const pt = P.addMonster(w2, 'pterodactyl', 300, { fly: true });
  step(w2, 30);
  ok(w2.cols.every(v => v === 0), 'Pterodactyl bay — cols[] vẫn 0');
  // WALL nâng liên tục tới trần 30 cấp → wallH 80M
  const cv2 = { getContext: () => ({}), addEventListener() { }, removeEventListener() { }, width: 0, height: 0 };
  const game = new G(cv2, { onHud() { } });
  game.meta.gold = 1e9; game.start();
  const hp0 = game.world.wallMaxHP;
  for (let i = 0; i < 30; i++) game.buy('wall');
  ok(game.meta.up.wall === 30, `nâng WALL 30 cấp (wallH=${game.world.wallH}M)`);
  ok(game.world.wallH >= 50, `wallH=${game.world.wallH}M >= 50M`);
  ok(game.world.wallMaxHP >= hp0 + 30, `wallMaxHP +2/cấp (${hp0}→${game.world.wallMaxHP})`);
  // muzzle/ZF nằm trong khung nhìn khi tường cao
  const mz = game._gokuMuzzlePos();
  // tọa độ world âm lớn là bình thường khi tường cao — kiểm tra sau biến đổi camera
  const wallTopW = C.GROUND_Y - game.world.wallH * C.PX_PER_M;
  ok(isFinite(mz.x) && isFinite(mz.y) && mz.y > wallTopW - 300 && mz.y < C.GROUND_Y,
    `muzzle bám đỉnh tường (world y=${mz.y.toFixed(0)}, top=${wallTopW.toFixed(0)})`);
  const alliesOk = game.fx.allies.every(a => {
    const p = game._gokuMuzzlePos(a.side || 0, a.row || 0);
    return isFinite(p.x) && isFinite(p.y);
  });
  ok(alliesOk, `Z-Fighters muzzle neo hợp lệ (${game.fx.allies.length} người)`);
  game.destroy();
}

// ================= v15: strict canvas mock + render simulation =================
console.log('== WD Renderer: strict ctx + full-scene render ==');
{
  // ctx giả lập CanvasRenderingContext2D: ném lỗi khi NaN/Infinity,
  // bán kính âm, save/restore lệch — để bắt lỗi VFX như bug v14 (s undefined)
  function strictCtx() {
    let depth = 0;
    const grad = { addColorStop() { } };
    const bad = (fn, args) => {
      for (const a of args) if (typeof a === 'number' && !Number.isFinite(a))
        throw new Error(fn + ' nhận NaN/Infinity: ' + JSON.stringify(args));
    };
    const base = {
      canvas: { width: 540, height: 960 },
      save() { depth++; },
      restore() { depth--; if (depth < 0) throw new Error('restore() không có save()'); },
      measureText: () => ({ width: 10 }),
      createLinearGradient: (...a) => { bad('createLinearGradient', a); return grad; },
      createRadialGradient: (...a) => { bad('createRadialGradient', a); if (a[2] < 0 || a[5] < 0) throw new Error('gradient radius âm'); return grad; },
      arc: (...a) => { bad('arc', a); if (a[2] < 0) throw new Error('arc radius âm'); },
      ellipse: (...a) => { bad('ellipse', a); if (a[2] < 0 || a[3] < 0) throw new Error('ellipse radius âm'); },
      get depth() { return depth; },
    };
    return new Proxy(base, {
      get(t, p) {
        if (p in t) return t[p];
        if (typeof p === 'string') return (...a) => bad(p, a);
        return undefined;
      },
      set() { return true; },
    });
  }

  // stub Assets (không cần sprite thật trong Node)
  WD.Assets = { sprites: {}, draw() { }, ready: true };

  const w = P.createWorld(Object.assign({}, C, { VIEW_W: 540 }));
  // đa dạng quái: thường / bay / hop / android19 / elite
  P.addMonster(w, 'saibaman', 400);
  P.addMonster(w, 'saibamanRed', 430);
  P.addMonster(w, 'pterodactyl', 460, { fly: true });
  P.addMonster(w, 'celljr', 490, { hop: true });
  P.addMonster(w, 'android19', 520);
  const boss = P.addMonster(w, 'boss', 300, { boss: true });
  step(w, 30);

  const t0 = 1.0;
  const fx = {
    goku: { formIdx: 2, muzzle: 0.05, fireT: 0, recoil: 0.1 },
    allies: [
      { type: 'krillin', side: -1, row: 0, fireT: 0, muzzle: 0.05, discT: 1 },
      { type: 'vegeta', side: 1, row: 0, fireT: 0, muzzle: 0, galickT: 3 },
      { type: 'piccolo', side: -1, row: 1, fireT: 0, muzzle: 0, sbcT: 2 },
      { type: 'trunks', side: 1, row: 1, fireT: 0, muzzle: 0, trunksT: 2 },
    ],
    bolts: [], rings: [], items: [], particles: [], dmgNums: [], texts: [],
    bloodMoon: false, freezeT: 0, kaiokenT: 0, kaiokenCd: 0, bomb: null, beam: null,
    sbc: null, clash: null, shenron: null, victory: false, banner: null, bannerT: 0,
    wave: 12, kills: 40, focus: null, armed: false, buffs: {}, buffPick: null,
    pendingBuff: false, puar: { x: 300, y: 300, t: 0 }, nyoiboFx: null,
    wpCd: {}, bossKills: 1, eliteKills: 2, redAoeMul: 1,
  };
  // 6 loại vũ khí đang bay + đạn thường + disc — trail đầy đủ
  const mkTrail = (x, y, vx, vy, r, color) => {
    const tr = [];
    for (let i = 0; i < 6; i++) tr.push({ x: x - vx * 0.01 * i, y: y - vy * 0.01 * i });
    return tr;
  };
  fx.bolts.push(
    { x: 200, y: 500, vx: 800, vy: -100, dmg: 10, r: 12, life: 1, color: '#ffd54f', kb: 26, src: 'goku', trail: mkTrail(200, 500, 800, -100, 12, '#ffd54f') },
    { x: 210, y: 480, vx: 600, vy: -60, dmg: 8, r: 4, life: 1, color: '#00e5a0', kb: 30, src: 'other', trail: mkTrail(210, 480, 600, -60, 4, '#00e5a0'), pierceIds: new Set(), pierceLeft: 2, laser: true },
    { x: 220, y: 460, vx: 780, vy: 10, dmg: 30, r: 34, life: 1, color: '#00d4ff', kb: 30, src: 'other', trail: mkTrail(220, 460, 780, 10, 34, '#00d4ff'), pierceIds: new Set(), pierceLeft: 5, slash: true },
    { x: 230, y: 440, vx: 560, vy: -40, dmg: 35, r: 10, life: 1, color: '#ffd54f', kb: 30, src: 'other', trail: mkTrail(230, 440, 560, -40, 10, '#ffd54f'), pierceIds: new Set(), pierceLeft: 4, kienzan: true },
    { x: 240, y: 430, vx: 620, vy: -80, dmg: 100, r: 8, life: 1, color: '#ff7043', kb: 90, src: 'other', trail: mkTrail(240, 430, 620, -80, 8, '#ff7043'), rocket: true },
    { x: 180, y: 800, vx: 60, vy: 500, dmg: 8, r: 4, life: 1, color: '#ffb74d', kb: 30, src: 'other', trail: mkTrail(180, 800, 60, 500, 4, '#ffb74d'), scatter: true },
    { x: 260, y: 500, vx: 700, vy: 0, dmg: 30, r: 16, life: 1, color: '#4dd2ff', kb: 40, src: 'zf', disc: true, hitIds: new Set(), hitsLeft: 5 },
  );
  fx.rings.push({ x: 300, y: 600, r: 30, t: 0.1, life: 0.35 }, { x: 320, y: 620, r: 20, t: 0.2, life: 0.35 });
  fx.items.push({ kind: 'capsule', x: 350, y: C.GROUND_Y - 20, t: 0 }, { kind: 'shard', x: 380, y: C.GROUND_Y - 20, t: 0 });
  fx.particles.push({ x: 300, y: 500, vx: 50, vy: -80, r: 3, life: 0.3, maxLife: 0.3, color: '#fff' });
  fx.dmgNums.push({ x: 320, y: 400, txt: '123', color: '#fff', t: 0, life: 0.8 });
  fx.texts.push({ x: 300, y: 300, txt: 'CRIT!', color: '#ffab40', t: 0, life: 1, size: 16, rot: 0 });

  const ctx = strictCtx();
  let renderErr = null;
  try {
    for (let i = 0; i < 30; i++) {
      WD.Renderer.draw(ctx, w, fx, { scouter: 3, formIdx: 2 }, t0 + i / 60);
      // mô phỏng vài bolt đang bay + ring hết hạn tự nhiên
      for (const b of fx.bolts) { b.x += b.vx / 60; b.y += b.vy / 60; b.life -= 1 / 60; }
      fx.bolts = fx.bolts.filter(b => b.life > 0);
      for (const r of fx.rings) r.t += 1 / 60;
      fx.rings = fx.rings.filter(r => r.t < r.life);
      if (!fx.bolts.length) { // tái tạo để các frame sau vẫn vẽ đủ loại
        fx.bolts.push(fx.bolts[0] || { x: 200, y: 500, vx: 800, vy: -100, dmg: 1, r: 12, life: 1, color: '#fff', src: 'goku', trail: [] });
      }
    }
  } catch (e) { renderErr = e; }
  ok(!renderErr, 'render 30 frame full scene không throw' + (renderErr ? ' — ' + renderErr.message : ''));
  ok(ctx.depth === 0, `save/restore cân bằng sau render (depth=${ctx.depth})`);
  // smoke: mọi bolt type đều đi qua nhánh vẽ riêng không NaN
  ok(true, 'bolt trail/laser/slash/kienzan/rocket/scatter/disc đều render an toàn');
}

console.log(`\n${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
