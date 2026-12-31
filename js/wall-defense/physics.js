// wall-defense/physics.js — physics cột heightmap: quái leo chồng, sạt lở, breach tường
// Thuần logic (không DOM) để smoke test Node chạy trực tiếp.
window.WD = window.WD || {};
WD.Physics = {
  createWorld(cfg = WD.Config) {
    const colX0 = cfg.WALL_X + cfg.WALL_W + 6;
    const colX1 = cfg.VIEW_W - 8;
    const nCols = Math.max(8, Math.floor((colX1 - colX0) / cfg.COL_W));
    return {
      cfg,
      colX0, colX1, nCols,
      cols: new Float32Array(nCols),   // chiều cao đống quái (px) mỗi cột
      monsters: [],
      events: [],                       // game.js đọc & xóa mỗi frame
      wallHP: cfg.WALL_HP,
      wallMaxHP: cfg.WALL_HP,
      wallH: cfg.WALL_BASE_H,           // mét
      time: 0,
      nextId: 1,
      maxStep: 85,                      // angle of repose ~1 thân quái
      stackX: cfg.WALL_X + cfg.WALL_W + 420,  // chỉ quái trong vùng này mới chất vào heightmap
      buckets: null,
      dmgStats: { goku: 0, kame: 0, bomb: 0, zf: 0, other: 0 },   // sát thương theo nguồn (Endless chart)
      freezeT: 0,        // Hoi-Poi Capsule: đóng băng toàn sân (vẫn chịu dmg)
      fence: 0, cannon: 0, fenceChain: 0, redAoeMul: 1,           // phòng tuyến + buff roguelite
    };
  },

  colIndex(world, x) {
    const i = Math.floor((x - world.colX0) / world.cfg.COL_W);
    return Math.max(0, Math.min(world.nCols - 1, i));
  },

  // chiều cao đống tại x (nội suy tuyến tính giữa các cột)
  pileHAt(world, x) {
    const f = (x - world.colX0) / world.cfg.COL_W - 0.5;
    const i = Math.floor(f), t = f - i;
    const c = world.cols;
    const a = c[Math.max(0, Math.min(world.nCols - 1, i))];
    const b = c[Math.max(0, Math.min(world.nCols - 1, i + 1))];
    return a + (b - a) * Math.max(0, Math.min(1, t));
  },

  maxPileM(world) {
    let m = 0;
    for (let i = 0; i < world.nCols; i++) if (world.cols[i] > m) m = world.cols[i];
    return m / world.cfg.PX_PER_M;
  },

  addMonster(world, typeKey, x, opts = {}) {
    const cfg = world.cfg;
    const st = opts.bossStat || cfg.MONSTERS[typeKey] || cfg.MONSTERS.saibaman;
    // tốc độ tỉ lệ theo chiều rộng sân: thời gian từ mép phải → tường ~hằng số
    const vMul = Math.max(0.55, Math.min(2.6, cfg.VIEW_W / 800)) * (opts.speedMul || 1);
    const m = {
      id: world.nextId++,
      x, y: cfg.GROUND_Y,
      state: 'walk',           // walk | breach | attack | dead
      hp: Math.round(st.hp * (opts.hpMul || 1)), maxHp: Math.round(st.hp * (opts.hpMul || 1)),
      speed: st.speed * vMul,
      mH: st.mH, gold: st.gold,
      sprite: st.sprite, tint: st.tint || null,
      kbx: 0, flash: 0, atkT: 0, lunge: 0,
      boss: !!opts.boss, name: opts.name || null,
      kind: typeKey, red: typeKey === 'saibamanRed',
      clashHold: false, clashDone: false,
      // zone Namek: giáp giảm dmg thường + tự hồi sau regenDelay giây không trúng đòn
      armorMul: opts.zone === 'namek' ? (cfg.NAMEK ? cfg.NAMEK.armor : 0.8) : 1,
      regen: opts.zone === 'namek',
      hpMul: opts.hpMul || 1, goldMul: opts.goldMul || 1,   // Endless scaling
      pushR: 0, _hitT: -99, _regenAcc: 0,
      drop: !!opts.drop, vy: opts.drop ? 0 : 0,
      fly: !!opts.fly, hop: !!opts.hop, elite: !!opts.elite,
      atkRate: opts.atkRate || 0, capsuleDrop: !!opts.capsuleDrop, shardDrop: opts.shardDrop | 0,
      flip: opts.flip !== undefined ? opts.flip : true,   // sprite mới quay trái → flip=false
      col: -1,
    };
    if (opts.fly) {
      m.state = 'fly';
      m.flyY = opts.flyY != null ? opts.flyY : cfg.GROUND_Y - 320;
      m.y = m.flyY;
    }
    if (opts.drop) {
      m.state = 'drop';
      m.y = opts.dropY != null ? opts.dropY : cfg.GROUND_Y - 300;
    }
    if (!opts.drop && !opts.fly) this._setCol(world, m, x <= world.stackX ? this.colIndex(world, x) : -1);
    world.monsters.push(m);
    return m;
  },

  // cột heightmap chỉ tính khi quái đã vào vùng xếp chồng sát tường
  _stackCol(world, x) {
    return x <= world.stackX ? this.colIndex(world, x) : -1;
  },

  _setCol(world, m, c) {
    if (m.col === c) return;
    if (m.col >= 0) world.cols[m.col] -= m.mH;
    if (c >= 0) world.cols[c] += m.mH;
    if (world.cols[c] !== undefined && world.cols[c] < 0) world.cols[c] = 0;
    m.col = c;
  },

  // quái phía trước (bên trái) đang chiếm chỗ ngang & không cao hơn → phải xếp hàng
  _blocked(world, m) {
    const c = this.colIndex(world, m.x);
    const b = world.buckets;
    for (let cc = Math.max(0, c - 1); cc <= Math.min(world.nCols - 1, c + 1); cc++) {
      const list = b[cc];
      if (!list) continue;
      for (const j of list) {
        if (j === m || j.state !== 'walk') continue;
        const dx = j.x - m.x;
        if (dx < -m.mH * 1.6 || dx > m.mH * 0.5) continue;   // j ở phía trước (trái)
        if (j.y > m.y - m.mH * 0.15) return true;            // j không cao hơn → chắn ngang
      }
    }
    return false;
  },

  update(world, dt) {
    const cfg = world.cfg;
    world.time += dt;
    const wallRight = cfg.WALL_X + cfg.WALL_W;
    const minX = wallRight + 10;
    const wallTopPx = world.wallH * cfg.PX_PER_M;
    const breachLevel = m => wallTopPx - m.mH * 0.4;

    if (world.freezeT > 0) world.freezeT -= dt;   // Hoi-Poi Freeze

    // buckets theo cột (chỉ quái walk tham gia xếp hàng)
    const bk = world.buckets = [];
    for (let i = 0; i < world.nCols; i++) bk.push(null);
    for (const m of world.monsters) {
      if (m.state !== 'walk') continue;
      const c = this.colIndex(world, m.x);
      (bk[c] || (bk[c] = [])).push(m);
    }

    // v17: Oozaru "bệ đẩy" — quái nhỏ trong 140px leo nhanh hơn (không chồng phi lý)
    world._oozaruNear = null;
    const oo = world.monsters.find(m => m.state !== 'dead' && m.kind === 'oozaru');
    if (oo) {
      const near = new Set();
      for (const m of world.monsters) {
        if (m === oo || m.state === 'dead' || m.state === 'fly') continue;
        if (Math.abs(m.x - oo.x) < 140 && Math.abs(m.y - oo.y) < oo.mH) near.add(m.id);
      }
      world._oozaruNear = near;
    }

    // v17: xếp chồng thật trong từng cột — con dưới chân đứng đất, con trên leo lên lưng
    // (sort theo y hiện tại: y lớn = thấp hơn = nằm dưới; id phá hòa)
    const byCol = new Map();
    for (const m of world.monsters) {
      if (m.state === 'dead' || m.state === 'fly' || m.col == null || m.col < 0) continue;
      let l = byCol.get(m.col);
      if (!l) byCol.set(m.col, l = []);
      l.push(m);
    }
    for (const list of byCol.values()) {
      list.sort((a, b) => (b.y - a.y) || (a.id - b.id));
      let acc = 0;
      for (const m of list) { m._belowH = acc; acc += m.mH; }
    }

    for (const m of world.monsters) {
      if (m.state === 'dead') continue;
      if (m.flash > 0) m.flash -= dt;
      if (m.lunge > 0) m.lunge -= dt;

      if (world.freezeT > 0) {
        // đóng băng: mọi quái đứng yên (vẫn chịu sát thương bên ngoài)
      } else if (m.state === 'walk') {
        if (m.clashHold) {
          // đang đọ chưởng với Boss — đứng yên gồng chưởng, vẫn bám độ cao đống
          const feet = cfg.GROUND_Y - Math.max(0, this.pileHAt(world, m.x) - m.mH);
          const ty = Math.min(cfg.GROUND_Y, feet);
          m.y += (ty - m.y) * Math.min(1, dt * 9);
          continue;
        }
        // Namek: tự hồi HP nếu >3s không trúng đòn
        if (m.regen && world.time - m._hitT > (cfg.NAMEK ? cfg.NAMEK.regenDelay : 3)) {
          m._regenAcc += (cfg.NAMEK ? cfg.NAMEK.regenRate : 4) * dt;
          if (m._regenAcc >= 1) { const h = Math.floor(m._regenAcc); m._regenAcc -= h; m.hp = Math.min(m.maxHp, m.hp + h); }
        }
        // hàng rào điện Capsule: quái sát chân tường bị làm chậm 35%
        const fenceSlow = (world.fence > 0 && m.x < wallRight + 70)
          ? (cfg.COSTS && cfg.COSTS.capsule ? cfg.COSTS.capsule.fence.slow : 0.65) : 1;
        // bị chắn bởi quái phía trước → đứng chờ (vẫn chịu gravity/leo nhẹ)
        const blocked = this._blocked(world, m);
        if (!blocked) {
          m.x -= (m.speed + Math.max(0, m.kbx)) * fenceSlow * dt;
          m.kbx = Math.max(0, m.kbx - m.kbx * 8 * dt - 60 * dt);
          if (m.x < minX) { m.x = minX; m.kbx = 0; }
        } else {
          m.kbx = Math.max(0, m.kbx - m.kbx * 8 * dt - 60 * dt);
        }
        // sóng Ki Trunks: đẩy lùi mạnh về phía chân núi (phải) — kẹp biên, rút khỏi cols
        if (m.pushR > 0) {
          m.x += m.pushR * dt;
          m.pushR = Math.max(0, m.pushR - 900 * dt);
          const maxX = cfg.VIEW_W - 40;
          if (m.x > maxX) { m.x = maxX; m.pushR = 0; }
          const nc = this._stackCol(world, m.x);
          if (nc !== m.col) this._setCol(world, m, nc);   // ra khỏi stackX → col=-1, không giữ ảo cột
        }
        // chỉ quái trong vùng sát tường mới góp chiều cao núi — walker lẻ xa tường không tạo "mô"
        this._setCol(world, m, this._stackCol(world, m.x));

        // v17: chân = đỉnh của chồng quái PHÍA DƯỚI mình trong cùng cột (_belowH)
        const feet = cfg.GROUND_Y - Math.max(0, m._belowH || 0);
        const targetY = Math.min(cfg.GROUND_Y, feet);
        // v17: cờ leo — renderer chơi nhịp rướn/bám tường khi đang lên cao
        m.climbing = targetY < m.y - 6;
        // v17: sụp tháp — chân đỡ bên dưới bị hạ/Bazooka/Nyoibo → rơi trọng lực
        if (!m.hop && targetY - m.y > 55 && m.state === 'walk' && !m.clashHold) {
          m.fallV = (m.fallV || 0) + 2000 * dt;
          m.y += m.fallV * dt;
          m.spin = (m.spin || 0) + dt * 3.2;
          if (m.y >= targetY) { m.y = targetY; m.fallV = 0; m.spin = 0; }
        } else {
          // Oozaru "bệ đẩy": quái nhỏ gần Oozaru leo nhanh hơn
          const nearOozaru = world._oozaruNear && world._oozaruNear.has(m.id) ? 1.6 : 1;
          // Cell Jr. bám tháp nhanh hơn (bật nhảy vượt mặt)
          const climbK = (m.hop ? 1.5 : 1) * nearOozaru;
          const k = Math.min(1, dt * 9 * climbK);
          m.y += (targetY - m.y) * k;
          if (m.fallV) { m.fallV = 0; m.spin = 0; }
          if (m.spin) m.spin = Math.max(0, m.spin - dt * 6);
        }

        // Cell Jr.: nhảy theo cung sin nhanh — thêm nhịp nảy khi đi bộ
        if (m.hop) {
          const lift = Math.abs(Math.sin(world.time * 7 + m.id * 2.3)) * (world.cfg.CELLJR ? world.cfg.CELLJR.hopH : 52);
          m.y = Math.min(cfg.GROUND_Y, targetY - lift);
        }

        // breach: đống tại cột này chạm đỉnh tường & quái ở gần đỉnh
        if (m.col >= 0 && world.cols[m.col] >= breachLevel(m) &&
            m.y < cfg.GROUND_Y - wallTopPx + m.mH * 1.6) {
          if (m.red) { this._redExplode(world, m); continue; }   // Saibaman Đỏ tự sát trên tường
          m.state = 'breach';
          this._setCol(world, m, -1);   // rời khỏi heightmap
        }
      } else if (m.state === 'fly') {
        // Pterodactyl: bay lượn tầm trung lao về tường — KHÔNG vào heightmap
        m.x -= m.speed * dt;
        m.flyT = (m.flyT || 0) + dt;
        m.y = m.flyY + Math.sin(m.flyT * 3.2 + m.id * 1.7) * 22;
        if (m.x <= wallRight + 8) {
          // đâm vào tường: -1 HP rồi tự hủy (không tính kill/vàng)
          world.wallHP = Math.max(0, world.wallHP - 1);
          m.state = 'dead';
          world.events.push({ type: 'wallhit', x: wallRight, y: m.y });
          world.events.push({ type: 'pterohit', x: m.x, y: m.y });
          if (world.wallHP <= 0) world.events.push({ type: 'gameover' });
        }
      } else if (m.state === 'drop') {
        // quái được phi thuyền thả xuống: rơi có gia tốc tới mặt đất/đỉnh đống rồi nhập WALKING
        m.vy = (m.vy || 0) + 1400 * dt;
        m.y += m.vy * dt;
        const feet = cfg.GROUND_Y - Math.max(0, this.pileHAt(world, m.x) - m.mH);
        const landY = Math.min(cfg.GROUND_Y, feet);
        if (m.y >= landY) {
          m.y = landY; m.state = 'walk'; m.vy = 0;
          this._setCol(world, m, this._stackCol(world, m.x));
        }
      } else if (m.state === 'breach') {
        const tx = cfg.WALL_X + cfg.WALL_W * 0.5 + ((m.id % 3) - 1) * 20;
        const ty = cfg.GROUND_Y - wallTopPx - m.mH * 0.35;
        const dx = tx - m.x, dy = ty - m.y;
        const d = Math.hypot(dx, dy);
        const sp = m.speed * 2.1;
        if (d < 16) { m.state = 'attack'; m.atkT = 0.3; }
        else {
          m.x += dx / d * sp * dt;
          m.y += dy / d * sp * dt;
        }
      } else if (m.state === 'attack') {
        m.atkT -= dt;
        if (m.atkT <= 0) {
          m.atkT = m.atkRate || 0.75;   // Cell Jr. gặm tường nhanh hơn
          m.lunge = 0.25;
          world.wallHP = Math.max(0, world.wallHP - cfg.WALL_DMG_PER_HIT);
          world.events.push({ type: 'wallhit', x: m.x, y: m.y });
          if (world.wallHP <= 0) world.events.push({ type: 'gameover' });
        }
      }
    }

    // dọn quái chết
    if (world.monsters.some(m => m.state === 'dead')) {
      world.monsters = world.monsters.filter(m => m.state !== 'dead');
    }

    this._avalanche(world, dt);
  },

  // angle of repose: cột chênh nhau quá maxStep → san bằng dần (núi tam giác)
  _avalanche(world, dt) {
    const c = world.cols, n = world.nCols, k = Math.min(1, dt * 9);
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < n - 1; i++) {
        const d = c[i] - c[i + 1];
        if (d > world.maxStep) {
          const t = (d - world.maxStep) * 0.5 * k;
          c[i] -= t; c[i + 1] += t;
        } else if (d < -world.maxStep) {
          const t = (-d - world.maxStep) * 0.5 * k;
          c[i] += t; c[i + 1] -= t;
        }
      }
    }
    for (let i = 0; i < n; i++) if (c[i] < 0) c[i] = 0;
  },

  // Saibaman Đỏ phát nổ khi leo tới đỉnh tường: trừ HP tường, tự hủy, núi sạt lở
  _redExplode(world, m) {
    const rs = world.cfg.RED_SAI || { wallDmgMin: 2, wallDmgMax: 3 };
    const dmg = rs.wallDmgMin + Math.floor(Math.random() * (rs.wallDmgMax - rs.wallDmgMin + 1));
    this._setCol(world, m, -1);
    m.state = 'dead';
    world.wallHP = Math.max(0, world.wallHP - dmg);
    world.events.push({ type: 'redboom', x: m.x, y: m.y, dmg });
    world.events.push({ type: 'wallhit', x: m.x, y: m.y });
    if (world.wallHP <= 0) world.events.push({ type: 'gameover' });
  },

  damageMonster(world, m, dmg, kb = 0, pierce = false, src = null) {
    if (!m || m.state === 'dead') return false;
    m._hitT = world.time;
    if (m.armorMul < 1 && !pierce) dmg *= m.armorMul;   // giáp Namek — tia xuyên giáp bỏ qua
    const dealt = Math.min(dmg, m.hp);
    if (world.dmgStats) world.dmgStats[src || 'other'] += dealt;
    m.hp -= dmg;
    m.flash = 0.12;
    if (kb) m.kbx += kb;
    if (m.hp <= 0) {
      m.state = 'dead';
      if (m.col >= 0) {
        world.cols[m.col] -= m.mH;
        if (world.cols[m.col] < 0) world.cols[m.col] = 0;
        m.col = -1;
      }
      let gold = Math.round(m.gold * (m.goldMul || 1));
      // Saibaman Đỏ bị hạ ngoài bãi → nổ lan AoE (có thể dây chuyền) + thưởng vàng
      if (m.red) {
        gold += (world.cfg.RED_SAI && world.cfg.RED_SAI.goldBonus) || 10;
        const rs = world.cfg.RED_SAI || { aoeRadius: 150, aoeDmg: 55 };
        const aoeR = rs.aoeRadius * (world.redAoeMul || 1);   // buff Nổ Kép +35%
        const queue = [m];
        const seen = new Set([m.id]);
        while (queue.length) {
          const src = queue.shift();
          for (const j of world.monsters) {
            if (j === src || j.state === 'dead' || seen.has(j.id)) continue;
            if (Math.abs(j.x - src.x) > aoeR || Math.abs((j.y - j.mH * 0.5) - (src.y - src.mH * 0.5)) > aoeR) continue;
            seen.add(j.id);
            if (this.damageMonster(world, j, rs.aoeDmg * 0.6, 40)) queue.push(j);
          }
        }
        world.events.push({ type: 'redchain', x: m.x, y: m.y });
      }
      world.events.push({
        type: m.boss ? 'bossdie' : 'kill',
        x: m.x, y: m.y, gold, boss: m.boss, name: m.name, kind: m.kind,
        capsule: m.capsuleDrop, shard: m.shardDrop | 0,
      });
      return true;
    }
    return false;
  },

  // tia năng lượng: capsule đoạn thẳng (x0,y0)->(x1,y1), nửa rộng halfW
  // opts: { getCrit(m)->bool, onTick(m, dmg, crit) } — game.js cấp để tính crit/số sát thương
  beamDamage(world, beam, halfW, dps, dt, kb, opts = {}) {
    let hits = 0;
    const dx = beam.x1 - beam.x0, dy = beam.y1 - beam.y0;
    const len2 = dx * dx + dy * dy || 1;
    for (const m of world.monsters) {
      if (m.state === 'dead') continue;
      const px = m.x, py = m.y - m.mH * 0.5;
      // khoảng cách điểm → đoạn thẳng
      let t = ((px - beam.x0) * dx + (py - beam.y0) * dy) / len2;
      t = Math.max(0, Math.min(1, t));
      const cx = beam.x0 + dx * t, cy = beam.y0 + dy * t;
      const dist = Math.hypot(px - cx, py - cy);
      if (dist < halfW + m.mH * 0.4) {
        const crit = opts.getCrit ? opts.getCrit(m) : false;
        const dmg = dps * dt * (crit ? (opts.critMul || 1.8) : 1);
        if (this.damageMonster(world, m, dmg, kb * dt, !!opts.pierce, opts.src)) hits++;
        else { m.flash = Math.max(m.flash, 0.05); }
        if (opts.onTick) opts.onTick(m, dmg, crit);
      }
    }
    return hits;
  },

  // Spirit Bomb AoE tại (cx,cy); opts như beamDamage
  aoeDamage(world, cx, cy, radius, dmg, opts = {}) {
    let kills = 0;
    for (const m of world.monsters) {
      if (m.state === 'dead') continue;
      const my = m.y - m.mH * 0.5;
      const d = Math.hypot(m.x - cx, my - cy);
      if (d < radius + m.mH * 0.5) {
        const crit = opts.getCrit ? opts.getCrit(m) : false;
        const dd = dmg * (crit ? (opts.critMul || 1.8) : 1);
        const kb = 60 + (d < radius ? 120 : 40);
        if (this.damageMonster(world, m, dd, kb, !!opts.pierce, opts.src)) kills++;
        if (opts.onHit) opts.onHit(m, dd, crit);
      }
    }
    return kills;
  },

  // mục tiêu bắn: quái cao nhất (y nhỏ nhất)
  topTarget(world) {
    let best = null;
    for (const m of world.monsters) {
      if (m.state === 'dead') continue;
      if (!best || m.y < best.y) best = m;
    }
    return best;
  },

  aliveCount(world) {
    let n = 0;
    for (const m of world.monsters) if (m.state !== 'dead') n++;
    return n;
  },
};
