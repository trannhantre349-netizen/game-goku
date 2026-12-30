// entities.js — Player, Minions, Bosses, Projectiles, Particles, Damage Numbers

function overlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

// Bong do ellipse duoi chan — mo dan khi nhan vat cang cao
function drawBlobShadow(ctx, game, cx, feetY, radius) {
  if (!game || !game.groundAt) return;
  const gy = game.groundAt(cx);
  const h = Math.max(0, gy - feetY);
  const k = Math.max(0.15, 1 - h / 340);
  ctx.save();
  ctx.globalAlpha = 0.22 * k;
  ctx.fillStyle = '#000';
  ctx.beginPath();
  ctx.ellipse(cx, gy + 6, radius * (0.55 + 0.45 * k), (7 + 4 * k), 0, 0, 7);
  ctx.fill();
  ctx.restore();
}

// ============================== PLAYER ==============================
class Player {
  constructor() {
    this.w = 44; this.h = 64;
    this.x = 120; this.y = 0;
    this.vx = 0; this.vy = 0;
    this.facing = 1;
    this.onGround = false;
    this.hp = 100; this.maxHp = 100;
    this.ki = 50; this.maxKi = 100;
    this.ssJ = false;
    this.dead = false;
    this.hurtTimer = 0;
    this.attackTimer = 0; this.comboIdx = -1; this.comboWindow = 0;
    this.attackHit = null;      // active melee hitbox
    this.charge = 0; this.charging = false;
    this.flyDrain = 0;
    this.animT = 0;
  }

  reset(x, groundY) {
    this.x = x; this.y = groundY - this.h;
    this.vx = 0; this.vy = 0;
    this.hp = this.maxHp; this.ki = 50;
    this.ssJ = false; this.dead = false;
    this.hurtTimer = 0; this.attackTimer = 0; this.comboIdx = -1;
    this.attackHit = null; this.charging = false; this.charge = 0;
  }

  get speed() { return this.ssJ ? 350 : 265; }
  get dmgMul() { return this.ssJ ? 1.8 : 1; }

  update(dt, input, game) {
    if (this.dead) return;
    this.animT += dt;
    if (this.hurtTimer > 0) this.hurtTimer -= dt;
    if (this.comboWindow > 0) this.comboWindow -= dt;
    if (this.attackTimer > 0) {
      this.attackTimer -= dt;
      if (this.attackHit && this.attackTimer <= this.attackHit.life) this.attackHit = null;
    }

    // --- horizontal ---
    const move = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const target = move * this.speed;
    this.vx += (target - this.vx) * Math.min(1, dt * 14);
    if (move !== 0) this.facing = move;

    // --- vertical / jump & fly ---
    const g = 2100;
    if (input.jumpPressed && this.onGround && this.hurtTimer <= 0) {
      this.vy = -760;
      this.onGround = false;
      game.sfx.jump();
    }
    if (!this.onGround) {
      this.vy += g * dt;
      if (input.jumpHeld && this.vy > -160 && this.ki > 0 && this.hurtTimer <= 0) {
        // Kamehameha cloud flight — hold jump to hover/fly
        this.vy += (-240 - this.vy) * Math.min(1, dt * 8);
        this.vy = Math.max(this.vy, -260);
        this.ki = Math.max(0, this.ki - 16 * dt);
        if (Math.random() < dt * 20) game.spawnCloudPuff(this);
      }
    }
    this.vy = Math.min(this.vy, 900);

    // --- ki regen ---
    this.ki = Math.min(this.maxKi, this.ki + (this.ssJ ? 20 : 8) * dt);

    // --- melee attack (3-hit combo) ---
    if (input.attackPressed && this.attackTimer <= 0 && this.hurtTimer <= 0) {
      if (this.comboWindow <= 0) this.comboIdx = 0; else this.comboIdx = (this.comboIdx + 1) % 3;
      this.comboWindow = 0.75;
      this.attackTimer = 0.34;
      const base = [
        { w: 58, h: 42, lift: 8,  dmg: 6,  kb: 160, life: 0.16, sfx: 'punch' },
        { w: 64, h: 46, lift: 20, dmg: 8,  kb: 220, life: 0.16, sfx: 'kick' },
        { w: 58, h: 80, lift: 36, dmg: 14, kb: 380, life: 0.2,  sfx: 'upper' },
      ][this.comboIdx];
      const b = base;
      const feet = this.y + this.h;
      this.attackHit = {
        x: this.facing > 0 ? this.x + this.w - 6 : this.x - b.w - 6,
        y: feet - b.h - b.lift,
        w: b.w, h: b.h,
        dmg: Math.round(b.dmg * this.dmgMul),
        kb: b.kb * this.facing, life: b.life,
      };
      game.sfx[b.sfx]();
      game.hitstop = Math.max(game.hitstop, 0.045);
    }

    // --- Kamehameha charge & fire ---
    if (input.specialHeld && !this.charging && this.hurtTimer <= 0) {
      this.charging = true; this.charge = 0;
      game.sfx.kameCharge();
    }
    if (this.charging) {
      this.charge += dt;
      if (Math.random() < dt * 30) game.spawnKiSpark(this);
      if (!input.specialHeld) {
        this.charging = false;
        const big = this.charge >= 0.45;
        const cost = big ? 30 : 12;
        const dmg = big ? 34 : 12;
        if (this.ki >= cost) {
          this.ki -= cost;
          game.fireKamehameha(this, big, dmg);
          game.sfx.kameFire(big);
          game.shake(big ? 10 : 5);
        } else {
          game.sfx.hurt();
        }
        this.charge = 0;
      }
    }

    // --- SSJ transform ---
    if (input.ssjPressed && !this.ssJ && this.ki >= 50 && this.hurtTimer <= 0) {
      this.ssJ = true;
      this.ki -= 30;
      game.sfx.ssj();
      game.shake(8);
      for (let i = 0; i < 30; i++) game.spawnSsjSpark(this);
      game.banner('SUPER SA IYAN!', '#ffd54f');
    } else if (input.ssjPressed && this.ssJ) {
      this.ssJ = false;
      game.sfx.click();
    }

    // --- integrate ---
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.x = Math.max(10, Math.min(game.worldW - this.w - 10, this.x));

    // ground collision (game sets groundY at player's x via game.groundAt)
    const gy = game.groundAt(this.x + this.w / 2);
    if (this.y + this.h >= gy) {
      if (!this.onGround && this.vy > 300) game.landPuff(this);
      this.y = gy - this.h;
      this.vy = 0;
      this.onGround = true;
    } else {
      this.onGround = false;
    }
  }

  takeDamage(dmg, fromX, game) {
    if (this.dead || this.hurtTimer > 0.25) return;
    this.hp -= dmg;
    this.hurtTimer = 0.6;
    this.vx = (this.x + this.w / 2 < fromX ? -1 : 1) * 320;
    this.vy = -260;
    this.onGround = false;
    game.sfx.hurt();
    game.shake(6);
    game.addDamageNumber(this.x + this.w / 2, this.y - 10, '-' + dmg, '#ff5252');
    game.burst(this.x + this.w / 2, this.y + this.h / 2, '#ffab91', 8);
    if (this.hp <= 0) { this.hp = 0; this.dead = true; game.onPlayerDeath(); }
  }

  draw(ctx, t, game) {
    const cx = this.x + this.w / 2;
    const feet = this.y + this.h;
    drawBlobShadow(ctx, game, cx, feet, 30);
    const dw = 120, dh = 135;
    const bob = this.onGround ? Math.sin(this.animT * 10) * 2 : 0;
    // charging glow
    if (this.charging) {
      const p = Math.min(1, this.charge / 0.45);
      ctx.save();
      ctx.globalAlpha = 0.5 + 0.3 * Math.sin(t * 30);
      ctx.fillStyle = '#4dd2ff';
      ctx.beginPath(); ctx.arc(cx + this.facing * 30, feet - 34, 14 + p * 22, 0, 7); ctx.fill();
      ctx.restore();
    }
    Assets.draw(ctx, this.ssJ ? 'goku-ssj' : 'goku-base',
      cx - dw / 2, feet - dh + bob, dw, dh, this.facing < 0);
    // melee swing arc
    if (this.attackHit) {
      const h = this.attackHit;
      const hx = this.facing > 0 ? h.x + h.w : h.x;
      ctx.save();
      ctx.globalAlpha = 0.7;
      ctx.strokeStyle = this.ssJ ? '#ffd54f' : '#ffffff';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(hx, h.y + h.h / 2, Math.max(h.w, h.h) * 0.55,
        this.facing > 0 ? -1.2 : Math.PI - 1.2,
        this.facing > 0 ? 1.0 : Math.PI + 1.0);
      ctx.stroke();
      ctx.restore();
    }
    // SSJ aura
    if (this.ssJ) {
      ctx.save();
      ctx.globalAlpha = 0.25 + 0.1 * Math.sin(t * 8);
      const gr = ctx.createRadialGradient(cx, feet - 30, 10, cx, feet - 30, 60);
      gr.addColorStop(0, 'rgba(255,213,79,.8)');
      gr.addColorStop(1, 'rgba(255,213,79,0)');
      ctx.fillStyle = gr;
      ctx.beginPath(); ctx.arc(cx, feet - 30, 60, 0, 7); ctx.fill();
      ctx.restore();
    }
    // hurt flash
    if (this.hurtTimer > 0.35) {
      ctx.save();
      ctx.globalAlpha = 0.5;
      ctx.globalCompositeOperation = 'lighter';
      Assets.draw(ctx, this.ssJ ? 'goku-ssj' : 'goku-base',
        cx - dw / 2, feet - dh + bob, dw, dh, this.facing < 0);
      ctx.restore();
    }
  }
}

// ============================== MINION ==============================
class Minion {
  constructor(type, x, groundY, game) {
    this.type = type; // 'saibaman' | 'rr'
    this.w = type === 'rr' ? 78 : 68;
    this.h = type === 'rr' ? 104 : 90;
    this.x = x; this.y = groundY - this.h;
    this.vx = 0; this.vy = 0;
    this.facing = -1;
    this.hp = type === 'rr' ? 55 : 30;
    this.maxHp = this.hp;
    this.speed = type === 'rr' ? 70 : 110;
    this.onGround = false;
    this.attackCd = 0; this.shootCd = 1 + Math.random() * 2;
    this.hurtTimer = 0; this.dead = false;
    this.animT = Math.random() * 10;
    this.scoreVal = type === 'rr' ? 200 : 100;
  }

  update(dt, game) {
    if (this.dead) return;
    this.animT += dt;
    if (this.hurtTimer > 0) this.hurtTimer -= dt;
    const p = game.player;
    const pcx = p.x + p.w / 2, mycx = this.x + this.w / 2;
    const dx = pcx - mycx;
    this.facing = dx > 0 ? 1 : -1;

    if (Math.abs(dx) > 70) {
      this.vx = this.facing * this.speed;
    } else {
      this.vx = 0;
      this.attackCd -= dt;
      if (this.attackCd <= 0) {
        this.attackCd = 1.1 + Math.random() * 0.6;
        this.lunge = 0.25;
        p.takeDamage(this.type === 'rr' ? 8 : 6, mycx, game);
      }
    }
    if (this.lunge > 0) { this.vx = this.facing * 420; this.lunge -= dt; }

    // RR robot shoots
    if (this.type === 'rr') {
      this.shootCd -= dt;
      if (this.shootCd <= 0 && Math.abs(dx) < 520 && !p.dead) {
        this.shootCd = 2.2 + Math.random();
        const sy = this.y + this.h * 0.4;
        const tx = p.x + p.w / 2, ty = p.y + p.h * 0.4;
        const d = Math.hypot(tx - mycx, ty - sy) || 1;
        game.projectiles.push(new Projectile(mycx, sy, (tx - mycx) / d * 260, (ty - sy) / d * 260, 8, 8, false, 'orb', '#ff5252'));
        game.sfx.punch();
      }
    }

    this.x += this.vx * dt;
    this.vy += 2100 * dt;
    this.y += this.vy * dt;
    const gy = game.groundAt(this.x + this.w / 2);
    if (this.y + this.h >= gy) { this.y = gy - this.h; this.vy = 0; this.onGround = true; }
    this.x = Math.max(10, Math.min(game.worldW - this.w - 10, this.x));
  }

  takeDamage(dmg, kb, game) {
    if (this.dead) return;
    this.hp -= dmg;
    this.vx += kb * 0.6;
    this.hurtTimer = 0.25;
    game.addDamageNumber(this.x + this.w / 2, this.y - 8, dmg, '#fff59d');
    game.burst(this.x + this.w / 2, this.y + this.h / 2, '#fff59d', 5);
    game.sfx.bossHit();
    if (this.hp <= 0) {
      this.dead = true;
      game.score += this.scoreVal;
      game.sfx.enemyDie();
      game.burst(this.x + this.w / 2, this.y + this.h / 2, this.type === 'rr' ? '#90a4ae' : '#b39ddb', 18);
      game.hitstop = Math.max(game.hitstop, 0.06);
    }
  }

  draw(ctx, t, game) {
    const feet = this.y + this.h;
    drawBlobShadow(ctx, game, this.x + this.w / 2, feet, 26);
    const dw = this.type === 'rr' ? 108 : 98;
    const dh = this.type === 'rr' ? 118 : 106;
    const bob = this.onGround ? Math.abs(Math.sin(this.animT * 8)) * 3 : 0;
    Assets.draw(ctx, this.type === 'rr' ? 'rr-robot' : 'saibaman',
      this.x + this.w / 2 - dw / 2, feet - dh - bob, dw, dh, this.facing < 0);
    // little hp pip when damaged
    if (this.hp < this.maxHp) {
      const py = feet - dh - 8;
      ctx.fillStyle = 'rgba(0,0,0,.5)';
      ctx.fillRect(this.x + this.w / 2 - this.w / 2, py, this.w, 5);
      ctx.fillStyle = '#7CFC00';
      ctx.fillRect(this.x + this.w / 2 - this.w / 2, py, this.w * (this.hp / this.maxHp), 5);
    }
  }
}

// ============================== BOSSES ==============================
class Boss {
  constructor(kind, x, groundY) {
    this.kind = kind;
    const conf = {
      'boss-frieza': { name: 'FRIEZA', hp: 420, w: 84, h: 110, speed: 90, score: 3000 },
      'boss-cell':   { name: 'CELL',   hp: 560, w: 92, h: 120, speed: 130, score: 5000 },
      'boss-buu':    { name: 'MAJIN BUU', hp: 720, w: 100, h: 128, speed: 110, score: 8000 },
    }[kind];
    Object.assign(this, conf);
    this.maxHp = this.hp;
    // hitbox vật lý lớn hơn ~1.7x để tương xứng sprite thật
    this.w = Math.round(this.w * 1.7);
    this.h = Math.round(this.h * 1.7);
    this.x = x; this.y = groundY - this.h;
    this.vx = 0; this.vy = 0;
    this.facing = -1;
    this.onGround = false;
    this.state = 'idle';
    this.stateT = 1.2;
    this.attackCd = 2;
    this.hurtTimer = 0; this.dead = false;
    this.animT = 0;
    this.telegraph = null; // {kind, t, dur}
    this.dashVx = 0;
    this.jumpVy = 0;
  }

  center() { return { x: this.x + this.w / 2, y: this.y + this.h / 2 }; }

  takeDamage(dmg, kb, game) {
    if (this.dead || this.state === 'telegraph-beam') {
      if (this.dead) return;
    }
    this.hp -= dmg;
    this.hurtTimer = 0.15;
    if (kb) this.x += kb * 0.15;
    game.addDamageNumber(this.x + this.w / 2, this.y - 10, dmg, '#ffd54f');
    game.burst(this.x + this.w / 2, this.y + this.h / 2, '#ffd54f', 6);
    game.sfx.bossHit();
    if (this.hp <= 0) {
      this.hp = 0; this.dead = true;
      game.score += this.score;
      game.sfx.win();
      game.shake(14);
      for (let i = 0; i < 50; i++) game.burst(this.x + this.w / 2, this.y + this.h / 2, ['#ffd54f', '#ff5252', '#69f0ae', '#40c4ff'][i % 4], 1, true);
      game.onBossDefeated();
    }
  }

  startTelegraph(kind, dur, game) {
    this.state = 'telegraph';
    this.stateT = dur;
    this.telegraph = { kind, t: 0, dur };
    if (kind === 'beam' || kind === 'stomp') game.sfx.beamWarn();
  }

  update(dt, game) {
    if (this.dead) return;
    this.animT += dt;
    if (this.hurtTimer > 0) this.hurtTimer -= dt;
    const p = game.player;
    const pcx = p.x + p.w / 2, bcx = this.x + this.w / 2;
    const dx = pcx - bcx;
    this.facing = dx > 0 ? 1 : -1;

    this.stateT -= dt;
    this.attackCd -= dt;

    switch (this.state) {
      case 'idle': {
        // drift toward player slowly
        if (Math.abs(dx) > 140) this.vx = this.facing * this.speed * 0.5;
        else this.vx = 0;
        if (this.attackCd <= 0 && !p.dead) this.chooseAttack(game);
        break;
      }
      case 'telegraph': {
        this.vx = 0;
        this.telegraph.t += dt;
        // Frieza charges at fixed spot; Buu crouches for stomp
        if (this.stateT <= 0) this.executeAttack(game);
        break;
      }
      case 'attack': {
        // handled per-kind via this.attackT timer below
        break;
      }
      case 'recover': {
        this.vx *= 0.9;
        if (this.stateT <= 0) { this.state = 'idle'; this.attackCd = 1.2 + Math.random(); }
        break;
      }
    }

    // generic attack timer for dash/stomp motion
    if (this.attackT !== undefined) {
      this.attackT -= dt;
      if (this.attackT <= 0) { this.attackT = undefined; this.state = 'recover'; this.stateT = 0.8; }
    }

    // gravity / ground
    this.vy += 2100 * dt;
    if (this.state === 'telegraph' && this.telegraph && this.telegraph.kind === 'stomp') {
      this.vy = 0; // hover while telegraphing
    }
    this.x += (this.vx + this.dashVx) * dt;
    this.y += this.vy * dt;
    const gy = game.groundAt(this.x + this.w / 2);
    if (this.y + this.h >= gy) {
      this.y = gy - this.h; this.vy = 0;
      if (this.pendingSlam && !this.dead) {
        this.pendingSlam = false;
        this.doSlam(game);
      }
    }
    this.dashVx *= (1 - Math.min(1, dt * 3));
    this.x = Math.max(20, Math.min(game.worldW - this.w - 20, this.x));

    // contact damage
    if (!p.dead && overlap(this, p) && this.hurtTimer <= 0) {
      p.takeDamage(12, this.x + this.w / 2, game);
    }
  }

  chooseAttack(game) {
    const p = game.player;
    if (this.kind === 'boss-frieza') {
      const r = Math.random();
      if (r < 0.45) this.startTelegraph('beam', 0.95, game);
      else if (r < 0.8) this.startTelegraph('volley', 0.5, game);
      else this.startTelegraph('hover', 0.6, game);
    } else if (this.kind === 'boss-cell') {
      const r = Math.random();
      if (r < 0.5) this.startTelegraph('dash', 0.55, game);
      else this.startTelegraph('blast', 0.6, game);
    } else { // buu
      const r = Math.random();
      if (r < 0.4) this.startTelegraph('candy', 0.5, game);
      else if (r < 0.75) this.startTelegraph('stomp', 0.8, game);
      else this.startTelegraph('volley', 0.5, game);
    }
  }

  executeAttack(game) {
    const p = game.player;
    const k = this.telegraph ? this.telegraph.kind : 'idle';
    const bcx = this.x + this.w / 2;
    const pcx = p.x + p.w / 2;

    if (k === 'beam') {
      // Death Beam — horizontal purple beam toward player
      const by = p.y + p.h * 0.45;
      const dir = pcx > bcx ? 1 : -1;
      game.projectiles.push(new Projectile(
        bcx + dir * (this.w / 2 + 10), by, dir * 620, 0, 26, 22, false, 'beam', '#b388ff', 620));
      this.state = 'recover'; this.stateT = 1.1;
      game.shake(8);
    } else if (k === 'volley') {
      for (let i = -1; i <= 1; i++) {
        const tx = pcx + i * 90, ty = p.y + p.h * 0.4;
        const sx = bcx, sy = this.y + this.h * 0.4;
        const d = Math.hypot(tx - sx, ty - sy) || 1;
        game.projectiles.push(new Projectile(sx, sy, (tx - sx) / d * 300, (ty - sy) / d * 300, 10, 10, false, 'orb',
          this.kind === 'boss-frieza' ? '#b388ff' : this.kind === 'boss-buu' ? '#ff8a80' : '#69f0ae'));
      }
      this.state = 'recover'; this.stateT = 0.9;
    } else if (k === 'hover') {
      // Frieza teleport-ish hover: rise and drift
      this.vy = -500;
      this.state = 'recover'; this.stateT = 1.4;
      this.attackCd = Math.max(this.attackCd, 0.5);
    } else if (k === 'dash') {
      this.dashVx = this.facing * 900;
      this.attackT = 0.55;
      this.state = 'attack';
      game.sfx.shockwave();
    } else if (k === 'blast') {
      const sy = this.y + this.h * 0.35;
      const tx = pcx, ty = p.y + p.h * 0.4;
      const d = Math.hypot(tx - bcx, ty - sy) || 1;
      game.projectiles.push(new Projectile(bcx + this.facing * 30, sy, (tx - bcx) / d * 420, (ty - sy) / d * 420, 16, 18, false, 'orb', '#69f0ae'));
      this.state = 'recover'; this.stateT = 1.0;
      game.shake(5);
    } else if (k === 'candy') {
      // lobbed candy — arc projectile
      const sx = bcx, sy = this.y;
      const tx = pcx, ty = game.groundAt(pcx) - 10;
      const T = 0.9;
      const vx = (tx - sx) / T;
      const vy = (ty - sy - 0.5 * 2100 * T * T) / T;
      game.projectiles.push(new Projectile(sx, sy, vx, vy, 12, 14, false, 'candy', '#ff5252', 0, true));
      this.state = 'recover'; this.stateT = 0.9;
    } else if (k === 'stomp') {
      // leap up then slam -> shockwaves
      this.vy = -950;
      this.pendingSlam = true;
      this.state = 'attack';
      this.attackT = 1.1;
    }
    this.telegraph = null;
  }

  doSlam(game) {
    game.sfx.shockwave();
    game.shake(12);
    game.burst(this.x + this.w / 2, game.groundAt(this.x + this.w / 2), '#d7ccc8', 24);
    // two ground shockwaves
    game.projectiles.push(new Projectile(this.x + this.w / 2, game.groundAt(this.x + this.w / 2) - 14, -520, 0, 20, 16, false, 'wave', '#ffab91', 0, false, -1));
    game.projectiles.push(new Projectile(this.x + this.w / 2, game.groundAt(this.x + this.w / 2) - 14, 520, 0, 20, 16, false, 'wave', '#ffab91', 0, false, 1));
  }

  draw(ctx, t, game) {
    const feet = this.y + this.h;
    const dw = this.w * 1.4, dh = this.h * 1.4;
    const cx = this.x + this.w / 2;
    drawBlobShadow(ctx, game, cx, feet, this.w * 0.85);
    // telegraph indicator
    if (this.state === 'telegraph' && this.telegraph) {
      const k = this.telegraph.kind;
      const blink = Math.sin(t * 25) > 0;
      if (blink) {
        ctx.save();
        ctx.globalAlpha = 0.85;
        if (k === 'beam') {
          ctx.fillStyle = '#b388ff';
          ctx.font = 'bold 18px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('⚠', cx, this.y - this.h * 0.45 - 14);
          // aim line
          ctx.strokeStyle = 'rgba(179,136,255,.5)';
          ctx.setLineDash([8, 8]);
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(cx, this.y + this.h * 0.4);
          ctx.lineTo(this.facing > 0 ? game.worldW : 0, this.y + this.h * 0.4);
          ctx.stroke();
          ctx.setLineDash([]);
        } else if (k === 'stomp') {
          ctx.strokeStyle = '#ff8a80';
          ctx.lineWidth = 4;
          ctx.beginPath(); ctx.arc(cx, feet - 4, 30 + this.telegraph.t * 60, 0, 7); ctx.stroke();
        } else {
          ctx.fillStyle = '#fff';
          ctx.font = 'bold 20px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('!', cx, this.y - this.h * 0.45 - 12);
        }
        ctx.restore();
      }
      // glow while telegraphing
      ctx.save();
      ctx.globalAlpha = 0.3 + 0.2 * Math.sin(t * 20);
      ctx.fillStyle = k === 'beam' ? '#b388ff' : k === 'stomp' ? '#ff8a80' : '#fff59d';
      ctx.beginPath(); ctx.arc(cx, feet - dh / 2, dw * 0.7, 0, 7); ctx.fill();
      ctx.restore();
    }
    Assets.draw(ctx, this.kind, cx - dw / 2, feet - dh, dw, dh, this.facing < 0);
    if (this.hurtTimer > 0) {
      ctx.save(); ctx.globalAlpha = 0.6; ctx.globalCompositeOperation = 'lighter';
      Assets.draw(ctx, this.kind, cx - dw / 2, feet - dh, dw, dh, this.facing < 0);
      ctx.restore();
    }
  }
}

// ============================== PROJECTILE ==============================
class Projectile {
  // gravityArc flag: candy uses precomputed vx,vy (gravity applied)
  constructor(x, y, vx, vy, r, dmg, friendly, kind, color, speedHint = 0, arc = false, waveDir = 0) {
    this.x = x; this.y = y; this.vx = vx; this.vy = vy;
    this.r = r; this.dmg = dmg; this.friendly = friendly;
    this.kind = kind; this.color = color;
    this.life = kind === 'beam' ? 0.55 : (kind === 'wave' ? 1.4 : 3);
    this.arc = arc;
    this.waveDir = waveDir;
    this.dead = false;
    this.trail = [];
  }

  update(dt, game) {
    this.life -= dt;
    if (this.life <= 0) { this.dead = true; return; }
    if (this.arc) this.vy += 2100 * dt;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.trail.push({ x: this.x, y: this.y });
    if (this.trail.length > 8) this.trail.shift();

    if (this.kind === 'wave') {
      // ground-hugging shockwave: stay on ground, expand slightly
      const gy = game.groundAt(this.x);
      this.y = gy - 14;
      this.r += 60 * dt;
    }
    if (this.y > game.groundAt(this.x) + 40 || this.x < -100 || this.x > game.worldW + 100) {
      if (this.kind === 'candy' && this.arc) {
        game.burst(this.x, game.groundAt(this.x) - 8, this.color, 12);
        game.sfx.punch();
      }
      this.dead = true; return;
    }

    const p = game.player;
    const box = this.kind === 'beam'
      ? { x: this.x - this.r, y: this.y - this.r * 0.5, w: this.r * 2, h: this.r }
      : { x: this.x - this.r, y: this.y - this.r, w: this.r * 2, h: this.r * 2 };

    if (!p.dead && overlap(box, p)) {
      p.takeDamage(this.dmg, this.x, game);
      if (this.kind === 'wave') this.dead = true;
      if (this.kind !== 'beam') this.dead = true;
    }
    if (this.friendly) {
      for (const e of game.enemies) {
        if (e.dead) continue;
        const eb = { x: e.x, y: e.y, w: e.w, h: e.h };
        if (overlap(box, eb)) {
          e.takeDamage(this.dmg, this.vx * 0.15, game);
          this.dead = true;
          break;
        }
      }
      const b = game.boss;
      if (b && !b.dead) {
        const bb = { x: b.x, y: b.y, w: b.w, h: b.h };
        if (overlap(box, bb)) { b.takeDamage(this.dmg, this.vx * 0.1, game); this.dead = true; }
      }
    }
  }

  draw(ctx) {
    ctx.save();
    if (this.kind === 'beam') {
      // thick beam rectangle along velocity
      ctx.strokeStyle = this.color;
      ctx.lineWidth = this.r * 2;
      ctx.lineCap = 'round';
      ctx.shadowColor = this.color; ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.moveTo(this.x - Math.sign(this.vx) * this.r * 2, this.y);
      ctx.lineTo(this.x + Math.sign(this.vx) * 60, this.y);
      ctx.stroke();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = this.r * 0.8;
      ctx.beginPath();
      ctx.moveTo(this.x - Math.sign(this.vx) * this.r * 2, this.y);
      ctx.lineTo(this.x + Math.sign(this.vx) * 60, this.y);
      ctx.stroke();
    } else if (this.kind === 'wave') {
      ctx.strokeStyle = this.color;
      ctx.lineWidth = 6;
      ctx.shadowColor = this.color; ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.ellipse(this.x, this.y + 8, this.r, this.r * 0.35, 0, Math.PI, 0);
      ctx.stroke();
    } else if (this.kind === 'candy') {
      ctx.fillStyle = this.color;
      ctx.shadowColor = this.color; ctx.shadowBlur = 10;
      ctx.beginPath(); ctx.arc(this.x, this.y, this.r, 0, 7); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(this.x - 3, this.y - 3, this.r * 0.35, 0, 7); ctx.fill();
    } else {
      // orb with trail
      for (let i = 0; i < this.trail.length; i++) {
        const tr = this.trail[i];
        ctx.globalAlpha = i / this.trail.length * 0.5;
        ctx.fillStyle = this.color;
        ctx.beginPath(); ctx.arc(tr.x, tr.y, this.r * (i / this.trail.length), 0, 7); ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = this.color;
      ctx.shadowColor = this.color; ctx.shadowBlur = 14;
      ctx.beginPath(); ctx.arc(this.x, this.y, this.r, 0, 7); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(this.x - this.r * 0.25, this.y - this.r * 0.25, this.r * 0.4, 0, 7); ctx.fill();
    }
    ctx.restore();
  }
}

// ============================== PARTICLES ==============================
class Particle {
  constructor(x, y, vx, vy, life, size, color, grav = 600) {
    this.x = x; this.y = y; this.vx = vx; this.vy = vy;
    this.life = life; this.maxLife = life;
    this.size = size; this.color = color; this.grav = grav;
  }
  update(dt) {
    this.life -= dt;
    this.vy += this.grav * dt;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
  }
  draw(ctx) {
    const a = Math.max(0, this.life / this.maxLife);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = this.color;
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.size * a, 0, 7);
    ctx.fill();
    ctx.restore();
  }
}

// ============================== DAMAGE NUMBERS ==============================
class DamageNumber {
  constructor(x, y, text, color = '#fff') {
    this.x = x; this.y = y; this.text = String(text);
    this.color = color; this.life = 0.9; this.maxLife = 0.9;
    this.vy = -90;
  }
  update(dt) { this.life -= dt; this.y += this.vy * dt; this.vy *= (1 - dt * 2); }
  draw(ctx) {
    const a = Math.max(0, this.life / this.maxLife);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.font = 'bold 20px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(0,0,0,.7)';
    ctx.lineWidth = 4;
    ctx.strokeText(this.text, this.x, this.y);
    ctx.fillStyle = this.color;
    ctx.fillText(this.text, this.x, this.y);
    ctx.restore();
  }
}
