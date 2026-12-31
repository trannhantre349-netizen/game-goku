// wall-defense/config.js — cấu hình chế độ Thủ thành West City
window.WD = window.WD || {};
WD.Config = {
  VIEW_W: 540,
  VIEW_H: 960,

  COL_W: 30,              // độ rộng 1 cột heightmap (px logic)
  PX_PER_M: 85,           // 85px = 1 mét — tường 5m ≈ 44% chiều cao view
  GROUND_Y: 872,          // mặt đất logic
  WALL_X: 0,               // tường áp sát mép trái màn hình
  WALL_W: 170,             // mặt cắt tường dày
  WALL_BASE_H: 5,          // mét — tường khởi đầu (game mới)
  WALL_MAX_H: 80,          // mét tối đa (v17: không trần thấp trong Sinh tồn)
  WALL_MAX_LV: 30,         // cấp nâng tối đa (5m + 2.5m × 30 = 80m)
  WALL_HP: 20,
  WALL_DMG_PER_HIT: 1,

  // quái — mH = chiều cao logic (px), đồng thời là lượng cộng vào heightmap
  MONSTERS: {
    saibaman:    { hp: 26,  speed: 36, mH: 85,  gold: 6,  sprite: 'saibaman', tint: null },
    saibamanRed: { hp: 34,  speed: 50, mH: 85,  gold: 12, sprite: 'saibaman', tint: '#ff1744' },
    infected:   { hp: 44,  speed: 27, mH: 90,  gold: 9,  sprite: 'saibaman', tint: '#7e57c2' },
    rr:         { hp: 95,  speed: 17, mH: 115, gold: 18, sprite: 'rr-robot',  tint: null },
    pterodactyl:{ hp: 42,  speed: 55, mH: 68,  gold: 14, sprite: 'pterodactyl', tint: null },
    celljr:     { hp: 30,  speed: 58, mH: 52,  gold: 10, sprite: 'cell-jr',    tint: null },
    android19:  { hp: 130, speed: 19, mH: 112, gold: 30, sprite: 'android-19', tint: null },
    oozaru:     { hp: 2400, speed: 6,  mH: 250, gold: 400, sprite: 'oozaru',   tint: null },
    boss:       { hp: 700, speed: 9,  mH: 175, gold: 120, sprite: 'boss-frieza', tint: null },
  },

  // Saibaman Đỏ: leo tới đỉnh tường → tự sát trừ HP; bị bắn hạ → nổ lan AoE + thưởng vàng
  RED_SAI: {
    wallDmgMin: 2, wallDmgMax: 3,     // HP tường mất khi phát nổ trên tường
    aoeRadius: 150, aoeDmg: 55,       // nổ lan khi bị hạ ngoài bãi
    goldBonus: 10,                    // vàng thưởng thêm khi tự sát thành công
    blinkDist: 170,                   // px — nhấp cảnh báo khi gần tường
  },

  BOSSES: [
    { name: 'FRIEZA',     sprite: 'boss-frieza', hp: 700,  gold: 250, beamColor: '#e040fb' },
    { name: 'CELL',       sprite: 'boss-cell',   hp: 1050, gold: 400, beamColor: '#76ff03' },
    { name: 'MAJIN BUU',  sprite: 'boss-buu',    hp: 1500, gold: 650, beamColor: '#ff4081' },
  ],

  KAIKO: { rateMul: 2.5, dur: 7, cooldown: 40, wallCost: 1 },
  SENZU: { heal: 5, max: 3, dropChanceRR: 0.15 },

  // Đợt 5 (v13) — quái mới, vật phẩm, linh thú, Nyoibo, Thẻ Buff
  PTERO:   { fromWave: 3,  chance: 0.10, flyY: 300 },          // bay lơ lửng, không vào heightmap
  CELLJR:  { fromWave: 7,  chance: 0.14, hopH: 52, atkRate: 0.4 },
  ANDROID: { fromWave: 9,  chance: 0.08, absorb: 0.30 },       // hấp thụ đòn Ki thường Goku
  BLOODMOON: { fromWave: 10, every: 10, spdMul: 1.2, goldMul: 2 },
  CAPSULE: {
    dropRR: 0.12, dropPtero: 0.12, dropShip: 0.12,
    luckBonus: 0.10,          // buff Kho Báu Capsule: +10% tỉ lệ
    life: 10, blinkLast: 2,
    freezeDur: 4, kiRain: { min: 12, max: 16, dmg: 22 }, feverDur: 10, feverMul: 2,
  },
  SHARD: { need: 7, oozaruMin: 2, oozaruMax: 3, celljr: 0.04 },
  PUAR:  { pickEvery: 2.5 },

  // Đợt 6 (v14) — Kho Vũ Khí 6 món, Shop 2 tầng, Sinh tồn đến chết
  WEAPONS: {
    renzoku: { name: 'KI BLAST LIÊN HOÀN', icon: '🔫', desc: 'Đạn Goku: +số viên/chùm & tốc độ',
      base: 120, max: 10, perLevel: l => Math.round(120 * Math.pow(l + 1, 1.35)),
      bolts: l => 1 + Math.min(3, Math.floor(l / 3)), spdMul: l => 1 + l * 0.08 },
    laser:   { name: 'SÚNG LASER', icon: '🩵', desc: 'Tia laser siêu tốc — ưu tiên quái bay',
      base: 150, max: 10, perLevel: l => Math.round(150 * Math.pow(l + 1, 1.4)),
      every: 0.7, dmg: l => 5 + l * 1.6, speed: 1700, r: 7 },
    slash:   { name: 'TRĂNG KHUYẾT KI', icon: '🌙', desc: 'Lưỡi kiếm năng lượng xuyên 3-5 quái',
      base: 220, max: 10, perLevel: l => Math.round(220 * Math.pow(l + 1, 1.45)),
      every: 5.0, dmg: l => 26 + l * 9, pierce: 5, speed: 780, r: 34 },
    kienzan: { name: 'ĐĨA CƯA NĂNG LƯỢNG', icon: '🌀', desc: 'Đĩa xoay xuyên giáp, bỏ qua ABSORB',
      base: 260, max: 10, perLevel: l => Math.round(260 * Math.pow(l + 1, 1.45)),
      every: 4.5, dmg: l => 30 + l * 10, pierce: 4, speed: 560, r: 22 },
    bazooka: { name: 'TÊN LỬA HOI-POI', icon: '🚀', desc: 'Nổ lan AoE đẩy lùi cụm quái',
      base: 300, max: 10, perLevel: l => Math.round(300 * Math.pow(l + 1, 1.5)),
      every: 6.0, dmg: l => 60 + l * 22, aoe: l => 110 + l * 12, speed: 620 },
    scatter: { name: 'CHƯỞNG QUẠT', icon: '✨', desc: 'Tỏa 3-7 tia nhỏ phủ chân tường',
      base: 200, max: 10, perLevel: l => Math.round(200 * Math.pow(l + 1, 1.4)),
      every: 3.5, dmg: l => 7 + l * 2.4, n: l => 3 + Math.min(4, Math.floor(l / 3)) },
  },

  // Tab 1 shop trong ván — trang bị (vàng), Lv 0→20
  GEAR: {
    glove:   { name: 'GĂNG TAY TỤ LỰC', icon: '🧤', desc: '+12% ATK mọi vũ khí & +6% tốc đạn / cấp',
      base: 100, max: 20, perLevel: l => Math.round(100 * Math.pow(l + 1, 1.3)) },
    scouter: { name: 'KÍNH SCOUTER', icon: '👓', desc: '+4% tỉ lệ CRIT & hiện điểm yếu / cấp',
      base: 120, max: 20, perLevel: l => Math.round(120 * Math.pow(l + 1, 1.3)) },
    armor:   { name: 'GIÁP GIA CỐ TƯỜNG', icon: '🛡️', desc: '+4 Max HP tường & +0.4 HP hồi sau wave / cấp',
      base: 110, max: 20, perLevel: l => Math.round(110 * Math.pow(l + 1, 1.3)) },
    core:    { name: 'LÕI KI NÉN', icon: '🔋', desc: '+10 Ki/s & -3% cooldown vũ khí / cấp',
      base: 130, max: 20, perLevel: l => Math.round(130 * Math.pow(l + 1, 1.35)) },
    radar:   { name: 'RAĐA SĂN ĐỒ', icon: '📡', desc: '+8% vàng rơi & +4% tỉ lệ rơi đồ / cấp',
      base: 140, max: 20, perLevel: l => Math.round(140 * Math.pow(l + 1, 1.35)) },
  },

  // Tab 2 — nâng cấp vĩnh viễn bằng Đá Sức Mạnh (meta.pwr)
  POWER: {
    earn: { perWave: 2, perBoss: 6, perElite: 1 },   // công thức quy đổi khi chết
    items: {
      atk:    { name: 'SỨC MẠNH GỐC', icon: '⚔️', desc: '+8% sát thương mọi nguồn / cấp', cost: l => 3 + l * 2 },
      gold:   { name: 'VÀNG GỐC', icon: '💰', desc: '+10% vàng rơi / cấp', cost: l => 3 + l * 2 },
      wall:   { name: 'HP TƯỜNG GỐC', icon: '🧱', desc: '+5 Max HP tường / cấp', cost: l => 2 + l * 2 },
      wep:    { name: 'VŨ KHÍ KHỞI ĐẦU', icon: '🔫', desc: '+1 Lv Renzoku & Laser khi vào trận / cấp (tối đa 5)', cost: l => 8 + l * 4, max: 5 },
      luck:   { name: 'MAY MẮN RƠI ĐỒ', icon: '🍀', desc: '+6% tỉ lệ Capsule/Mảnh Ngọc / cấp', cost: l => 4 + l * 2 },
    },
  },
  NYOIBO: { every: 12, max: 3, pushR: 620, dmg: 10, base: 450, perLevel: l => Math.round(450 * Math.pow(l + 1, 1.5)) },
  OOZARU: { slamEvery: 4.5, radius: 280, pushR: 320 },
  // Thẻ Buff Roguelite sau mỗi Boss — áp dụng trong ván, reset khi chơi lại
  BUFFS: [
    { id: 'bounce',     icon: '🪃', name: 'ĐẠN NẢY',            desc: 'Ki Blast Goku nảy +1 quái cạnh (50% dmg)' },
    { id: 'kamewide',   icon: '💙', name: 'KAMEHAMEHA SIÊU ĐẠI', desc: 'Tia Kamehameha rộng +35%, CD -10%' },
    { id: 'crit',       icon: '🎯', name: 'CHÍ MẠNG SÁT THỦ',   desc: 'Hệ số CRIT ×1.8 → ×2.3' },
    { id: 'fencechain', icon: '⚡', name: 'SÉT LAN',             desc: 'Hàng rào điện giật lan thêm 2 quái lân cận' },
    { id: 'rednuke',    icon: '💥', name: 'NỔ KÉP',              desc: 'Saibaman Đỏ nổ lan bán kính +35%' },
    { id: 'capsluck',   icon: '🎰', name: 'KHO BÁU CAPSULE',     desc: '+10% tỉ lệ rơi Capsule & Mảnh Ngọc' },
    { id: 'senzugift',  icon: '🫘', name: 'SENZU HÀO PHÓNG',     desc: 'Hồi ngay +3 HP tường & +1 đậu Senzu' },
  ],

  // Beam Clash — đọ chưởng với Boss
  CLASH: {
    hpTrigger: 0.6,        // boss máu ≤60% mới kích hoạt
    rangeX: 0.62,          // boss phải tiến vào x < VIEW_W*rangeX
    dur: 5.5,              // giây
    winOrb: 0.88, loseOrb: 0.06,
    drift: 0.055,          // orb trôi về phía Goku mỗi giây
    push: 0.14,            // mỗi click/Space
    winDmg: 300, winAoe: 140, winGold: 80,
    loseHpMin: 3, loseHpMax: 4,
  },

  ZONES: ['WEST CITY', 'ROCKY PLAIN', 'NAMEK'],

  // zone theo wave: 1-5 Tây, 6-10 Rocky, 11-15 Namek, rồi lặp
  zoneOfWave(w) { return Math.floor((w - 1) / 5) % 3; },
  ZONE_MODS: [
    { id: 'westcity', spd: 1.0,  name: 'WEST CITY' },
    { id: 'rocky',     spd: 1.15, name: 'ROCKY PLAIN' },   // quái nhanh hơn 15%
    { id: 'namek',     spd: 1.0,  name: 'NAMEK' },         // giáp 20% + tự hồi
  ],
  NAMEK: { armor: 0.8, regenDelay: 3, regenRate: 4 },   // dmg ×0.8, hồi 4hp/s sau 3s không trúng

  // Goku forms — fireRate = phát/giây, dmg = sát thương mỗi phát (đơn vị "Ki")
  FORMS: [
    { id: 0, name: 'GOKU',            sprite: 'goku-base', sprite2: null,        fireRate: 1.6, dmg: 1.0, cost: 0,    desc: 'Dạng thường' },
    { id: 1, name: 'SUPER SAIYAN',    sprite: 'goku-ssj',  sprite2: null,        fireRate: 2.2, dmg: 1.6, cost: 400,  desc: 'Vàng, nhanh hơn' },
    { id: 2, name: 'SSJ 2',           sprite: 'goku-ssj',  sprite2: '#ff7043',   fireRate: 3.0, dmg: 2.4, cost: 1200, desc: 'Tốc độ + sét' },
    { id: 3, name: 'SSJ 3',           sprite: 'goku-ssj',  sprite2: '#ff5252',   fireRate: 3.8, dmg: 3.4, cost: 3000, desc: 'Long tóc' },
    { id: 4, name: 'SSJ GOD',         sprite: 'goku-ssj',  sprite2: '#40c4ff',   fireRate: 5.0, dmg: 5.0, cost: 8000, desc: 'Aura lam' },
  ],

  // kinh tế nâng cấp (giá theo cấp hiện tại)
  COSTS: {
    wallPerLevel: l => Math.round(140 * Math.pow(l + 1, 1.45)),   // +2.5m / cấp
    wallHeightPerLevel: 2.5,
    goku: [400, 1200, 3000, 8000],                                  // giá form kế tiếp
    kame: {
      base: 180,
      perLevel: l => Math.round(180 * Math.pow(l + 1, 1.35)),
      // mỗi cấp: +bề rộng tia & -cooldown
      width: l => 95 + l * 30,
      cooldown: l => Math.max(7, 20 - l * 2.2),
      dps: 26,
    },
    zfighters: {
      krillin: { cost: 260,  name: 'KRILLIN',  desc: 'Ki nhanh + Destructo-Disc' },
      vegeta:  { cost: 620,  name: 'VEGETA',   desc: 'Mạnh + GALICK' },
      piccolo: { cost: 950,  name: 'PICCOLO',  desc: 'Special Beam xuyên giáp' },
      trunks:  { cost: 1400, name: 'TRUNKS',   desc: 'Sóng Ki đẩy lùi' },
    },
    capsule: {
      fence:  { base: 320, perLevel: l => Math.round(320 * Math.pow(l + 1, 1.5)), max: 3,
                slow: 0.65, shockDps: 5,  desc: 'Hàng rào điện: chậm 35% + giật điện' },
      cannon: { base: 380, perLevel: l => Math.round(380 * Math.pow(l + 1, 1.5)), max: 3,
                dps: 8, interval: 0.55, desc: 'Pháo Ki mini quét chân núi' },
    },
    // kỹ năng Z-Fighters
    ZF_SKILL: {
      disc:    { every: 4.2, dmg: 30, pierce: 5, speed: 700,  r: 16 },
      sbc:     { every: 7.5, dps: 60, dur: 0.4, halfW: 26, speed: 0 },
      trunks:  { every: 9.0, pushR: 520, dmg: 15, range: 3 },   // range = số cột sát tường
      ship:    { drops: [6, 10], everyWaveMod: 4 },
    },
    // Đợt 4
    ZF_LV: {
      max: 10, baseCost: 2000,
      costLv: l => Math.round(2000 * Math.pow(l + 1, 1.4)),
      dmgPerLv: 0.15, cdPerLv: 0.05, cdFloor: 0.7,
    },
    SHENRON: { need: 7 },
    OFFLINE: { minMinutes: 10, maxHours: 8, goldPerMinKi: 0.12, waveBonus: 0.02 },
    AUTO_BOMB: { pilePct: 0.75 },
    ENDLESS: { hpGrowth: 0.07, goldGrowth: 0.05, startWave: 16 },
    bomb: {
      base: 200,
      perLevel: l => Math.round(200 * Math.pow(l + 1, 1.3)),
      radius: l => 220 + l * 50,
      cooldown: l => Math.max(9, 26 - l * 2.4),
      dmg: 160,
    },
  },

  // sóng quái
  SPAWN: {
    baseInterval: 2.4,          // giây giữa 2 con
    minInterval: 0.55,
    intervalDecay: 0.965,       // mỗi wave
    batch: w => Math.min(3 + Math.floor(w * 0.8), 9),
    infectedFromWave: 3,
    rrFromWave: 5,
    redFromWave: 4,         // Saibaman Đỏ xuất hiện từ wave này
    bossEvery: 5,
  },

  BOLT: { speed: 950, r: 12, goldColor: '#ffd54f' },
  KAME: { color: '#4dd2ff', core: '#ffffff' },

  // chùm đèn pha — fx = tỉ lệ theo VIEW_W, ph = pha quét; quái trong chùm sáng → crit cao hơn
  SEARCHLIGHTS: [
    { fx: 0.55, yOff: -20, ph: 0 },
    { fx: 0.80, yOff: -20, ph: 2.4 },
  ],
  SEARCHLIGHT: { len: 640, halfWidth: 95 },
  CRIT: { base: 0.08, litBonus: 0.20, mul: 1.8 },
  CLICK_BOLT: { cd: 0.12, dmgMul: 0.4, speed: 1300, r: 9, color: '#8ecbff' },

  COLORS: {
    skyTop: '#0a1230', skyBot: '#1c2f5e',
    mountain: '#3a2f28', mountainTop: '#5d4a3a',
    wall: '#6d6d78', wallDark: '#4a4a55',
    ground: '#232030',
  },

  SAVE_KEY: 'goku_wall_defense_save_v1',
};
