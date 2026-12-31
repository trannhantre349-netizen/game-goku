// wall-defense/renderer.js — vẽ cảnh đêm West City: trời, city silhouette, đèn pha,
// tường đá + vạch mét, núi quái heightmap, Goku & Z-Fighters, beam/bomb/particles.
window.WD = window.WD || {};
WD.Renderer = {
  zoom: 1,
  stars: null,
  _initStars() {
    if (this.stars) return;
    this.stars = [];
    let s = 12345;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 90; i++) {
      this.stars.push({ x: rnd() * WD.Config.VIEW_W, y: rnd() * 620, r: 0.6 + rnd() * 1.6, p: rnd() * 6.28 });
    }
  },

  draw(ctx, world, fx, ui, t) {
    const cfg = world.cfg || WD.Config;
    this._initStars();
    const W = cfg.VIEW_W, H = cfg.VIEW_H;
    const wallTopY = cfg.GROUND_Y - world.wallH * cfg.PX_PER_M;

    // ---- camera zoom: tường 5m ≈ 44% chiều cao; càng cao càng zoom out (floor 0.66) ----
    const wallPx = world.wallH * cfg.PX_PER_M;
    const targetZ = Math.max(0.12, Math.min(1.1, (cfg.VIEW_H * 0.45) / wallPx));
    this.zoom += (targetZ - this.zoom) * 0.06;
    const z = this.zoom;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    ctx.save();
    ctx.translate(0, H * (1 - z));
    ctx.scale(z, z);

    const zone = world.zone || 0;
    this._sky(ctx, W, H, t, zone, fx.bloodMoon);
    this._city(ctx, W, cfg.GROUND_Y, t, zone);
    this._ship(ctx, fx, t);
    this._searchlights(ctx, W, cfg.GROUND_Y, t, zone);
    this._ground(ctx, W, cfg.GROUND_Y, zone);
    this._wall(ctx, world, wallTopY, t);
    this._mountain(ctx, world, t);
    this._monsters(ctx, world, t, ui);
    this._wallUpFx(ctx, fx, t, wallTopY);
    this._items(ctx, fx, t);
    this._puar(ctx, fx, t);
    this._nyoiboFx(ctx, fx, t, wallTopY);
    this._defenders(ctx, world, fx, wallTopY, t);
    this._beam(ctx, fx, t);
    this._sbc(ctx, fx, t);
    this._clash(ctx, world, fx, wallTopY, t);
    this._rings(ctx, fx);
    this._bolts(ctx, fx, t, ui);
    this._fenceFx(ctx, world, t);
    this._bomb(ctx, fx, t);
    this._particles(ctx, fx);
    this._dmgNums(ctx, fx);
    this._focusRing(ctx, fx);
    this._texts(ctx, fx);
    if (fx.banner) this._bannerText(ctx, fx.banner, cfg.VIEW_W);
    this._badge(ctx, world, wallTopY, t);
    if (fx.armed) this._reticle(ctx, fx);
    this._shenron(ctx, W, H, fx, t);

    ctx.restore();

    // v17: cảnh báo quái sát đỉnh — vẽ ở screen-space (không bị zoom)
    this._dangerWarn(ctx, world, t);

    // vignette + viền màn hình (không zoom)
    const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.42)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);
  },

  _sky(ctx, W, H, t, zone = 0, bloodMoon = false) {
    if (bloodMoon) {
      // TRĂNG ĐỎ: trời đỏ sẫm + trăng máu lớn (đè lên mọi zone)
      const g = ctx.createLinearGradient(0, -H * 0.6, 0, H);
      g.addColorStop(0, '#2a0812');
      g.addColorStop(0.6, '#5c1020');
      g.addColorStop(1, '#8a1f2d');
      ctx.fillStyle = g;
      ctx.fillRect(-W * 2, -H * 1.2, W * 5, H * 2.6);
      ctx.save();
      const mg = ctx.createRadialGradient(W * 0.72, 150, 10, W * 0.72, 150, 150);
      mg.addColorStop(0, '#ff8a80'); mg.addColorStop(0.45, '#e53935'); mg.addColorStop(1, 'rgba(229,57,53,0)');
      ctx.fillStyle = mg;
      ctx.beginPath(); ctx.arc(W * 0.72, 150, 150, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ff5252';
      ctx.beginPath(); ctx.arc(W * 0.72, 150, 58, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(90,10,20,0.5)';
      ctx.beginPath(); ctx.arc(W * 0.72 - 16, 138, 12, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(W * 0.72 + 14, 166, 8, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      return;
    }
    if (zone === 1) {
      // ROCKY PLAIN: hoàng hôn cam-tím
      const g = ctx.createLinearGradient(0, -H * 0.6, 0, H);
      g.addColorStop(0, '#3a1f4d');
      g.addColorStop(0.55, '#8a3a5c');
      g.addColorStop(0.8, '#e07a3f');
      g.addColorStop(1, '#f7b267');
      ctx.fillStyle = g;
      ctx.fillRect(-W * 2, -H * 1.2, W * 5, H * 2.6);
      // mặt trời hoàng hôn lớn thấp
      ctx.save();
      ctx.globalAlpha = 0.85;
      const sg = ctx.createRadialGradient(W * 0.7, 560, 10, W * 0.7, 560, 160);
      sg.addColorStop(0, '#ffe9b0'); sg.addColorStop(0.4, '#ffab5e'); sg.addColorStop(1, 'rgba(255,120,80,0)');
      ctx.fillStyle = sg;
      ctx.beginPath(); ctx.arc(W * 0.7, 560, 160, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffd9a0';
      ctx.beginPath(); ctx.arc(W * 0.7, 560, 52, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      return;
    }
    if (zone === 2) {
      // NAMEK: trời xanh ngọc + đôi mặt trời
      const g = ctx.createLinearGradient(0, -H * 0.6, 0, H);
      g.addColorStop(0, '#0e3a44');
      g.addColorStop(0.6, '#1d6f74');
      g.addColorStop(1, '#57b8a8');
      ctx.fillStyle = g;
      ctx.fillRect(-W * 2, -H * 1.2, W * 5, H * 2.6);
      for (const sx of [0.22, 0.62]) {
        const sxp = W * sx, syp = 130;
        ctx.save();
        const ng = ctx.createRadialGradient(sxp, syp, 4, sxp, syp, 70);
        ng.addColorStop(0, '#fffbe0'); ng.addColorStop(0.5, '#ffe98a'); ng.addColorStop(1, 'rgba(255,220,120,0)');
        ctx.fillStyle = ng;
        ctx.beginPath(); ctx.arc(sxp, syp, 70, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
      return;
    }
    const g = ctx.createLinearGradient(0, -H * 0.6, 0, H);
    g.addColorStop(0, WD.Config.COLORS.skyTop);
    g.addColorStop(0.65, '#16234d');
    g.addColorStop(1, WD.Config.COLORS.skyBot);
    ctx.fillStyle = g;
    ctx.fillRect(-W * 2, -H * 1.2, W * 5, H * 2.6);
    // sao
    for (const s of this.stars) {
      const a = 0.35 + 0.65 * Math.abs(Math.sin(t * 1.7 + s.p));
      ctx.globalAlpha = a * 0.9;
      ctx.fillStyle = '#cfe4ff';
      ctx.fillRect(s.x, s.y, s.r, s.r);
    }
    ctx.globalAlpha = 1;
    // trăng
    ctx.save();
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = '#e8eeff';
    ctx.beginPath(); ctx.arc(W - 140, 108, 30, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = WD.Config.COLORS.skyTop;
    ctx.beginPath(); ctx.arc(W - 128, 100, 26, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  },

  _city(ctx, W, groundY, t, zone = 0) {
    if (zone === 1) { this._rockyHills(ctx, W, groundY); return; }
    if (zone === 2) { this._namekIslands(ctx, W, groundY, t); return; }
    // silhouette chân trời chạy hết chiều ngang (đằng sau núi quái)
    ctx.save();
    let s = 777;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    let x = -20;
    while (x < W + 40) {
      const bw = 34 + rnd() * 66;
      const bh = 90 + rnd() * 210;
      ctx.fillStyle = '#0d1526';
      ctx.fillRect(x, groundY - bh - 26, bw, bh + 26);
      // cửa sổ nhỏ gọn
      ctx.fillStyle = 'rgba(255,214,120,0.4)';
      const cols = Math.floor(bw / 22), rows = Math.floor(bh / 36);
      for (let i = 0; i < cols * rows; i++) {
        if (rnd() < 0.14) {
          ctx.fillRect(x + 7 + (i % cols) * 22, groundY - bh - 14 + Math.floor(i / cols) * 36, 5, 7);
        }
      }
      x += bw + 6 + rnd() * 26;
    }
    // sương/gradient xanh đậm phủ dãy nhà để nhân vật nổi bật
    const haze = ctx.createLinearGradient(0, groundY - 320, 0, groundY);
    haze.addColorStop(0, 'rgba(20,32,80,0)');
    haze.addColorStop(1, 'rgba(20,32,80,0.5)');
    ctx.fillStyle = haze;
    ctx.fillRect(-W, groundY - 320, W * 3, 320);
    ctx.restore();
  },

  // ROCKY PLAIN: dãy núi đá hậu cảnh (không nhà cửa)
  _rockyHills(ctx, W, groundY) {
    ctx.save();
    let s = 4242;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    let x = -40;
    while (x < W + 80) {
      const bw = 160 + rnd() * 240;
      const bh = 120 + rnd() * 220;
      const peak = x + bw * (0.3 + rnd() * 0.4);
      ctx.fillStyle = '#2a1a3e';
      ctx.beginPath();
      ctx.moveTo(x, groundY - 20);
      ctx.lineTo(peak, groundY - bh);
      ctx.lineTo(x + bw, groundY - 20);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#3d2650';
      ctx.beginPath();
      ctx.moveTo(peak - bw * 0.22, groundY - bh * 0.72);
      ctx.lineTo(peak, groundY - bh);
      ctx.lineTo(peak + bw * 0.2, groundY - bh * 0.7);
      ctx.closePath(); ctx.fill();
      x += bw * 0.72;
    }
    const haze = ctx.createLinearGradient(0, groundY - 300, 0, groundY);
    haze.addColorStop(0, 'rgba(60,30,70,0)');
    haze.addColorStop(1, 'rgba(60,30,70,0.45)');
    ctx.fillStyle = haze;
    ctx.fillRect(-W, groundY - 300, W * 3, 300);
    ctx.restore();
  },

  // NAMEK: đảo đá xanh trôi + thác nhỏ
  _namekIslands(ctx, W, groundY, t) {
    ctx.save();
    const isl = [[0.25, 300, 90], [0.55, 210, 64], [0.82, 330, 78], [0.45, 420, 46]];
    for (let i = 0; i < isl.length; i++) {
      const [fx0, yy, rr] = isl[i];
      const ix = W * fx0 + Math.sin(t * 0.4 + i * 2) * 18;
      const iy = yy + Math.sin(t * 0.6 + i) * 8;
      // đá xanh ngọc
      ctx.fillStyle = '#2e8f83';
      ctx.beginPath(); ctx.ellipse(ix, iy, rr, rr * 0.42, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#4fb8a5';
      ctx.beginPath(); ctx.ellipse(ix - rr * 0.15, iy - rr * 0.12, rr * 0.72, rr * 0.3, 0, 0, Math.PI * 2); ctx.fill();
      // thác nước chảy xuống
      ctx.strokeStyle = 'rgba(190,240,255,0.55)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(ix, iy + rr * 0.3);
      ctx.quadraticCurveTo(ix + Math.sin(t * 2 + i) * 6, iy + rr * 0.8, ix, iy + rr * 1.3);
      ctx.stroke();
      // cây nhỏ trên đảo
      ctx.fillStyle = '#7fd08a';
      ctx.beginPath(); ctx.arc(ix + rr * 0.3, iy - rr * 0.34, 7, 0, Math.PI * 2); ctx.fill();
    }
    const haze = ctx.createLinearGradient(0, groundY - 280, 0, groundY);
    haze.addColorStop(0, 'rgba(30,110,105,0)');
    haze.addColorStop(1, 'rgba(30,110,105,0.4)');
    ctx.fillStyle = haze;
    ctx.fillRect(-W, groundY - 280, W * 3, 280);
    ctx.restore();
  },

  _searchlights(ctx, W, groundY, t, zone = 0) {
    // chỉ WEST CITY có đèn pha thành phố quét — zone khác giữ cảnh riêng
    if (zone !== 0) return;
    const cfg = WD.Config;
    const spots = cfg.SEARCHLIGHTS.map(s => ({
      x: W * s.fx, y: cfg.GROUND_Y + s.yOff, ph: s.ph,
    }));
    const slLen = (cfg.SEARCHLIGHT && cfg.SEARCHLIGHT.len) || 640;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const s of spots) {
      const ang = -0.5 + Math.sin(t * 0.5 + s.ph) * 0.55;
      const len = slLen;
      const x2 = s.x + Math.cos(ang) * len, y2 = s.y + Math.sin(ang) * len;
      const px = -Math.sin(ang) * 70, py = Math.cos(ang) * 70;
      const g = ctx.createLinearGradient(s.x, s.y, x2, y2);
      g.addColorStop(0, 'rgba(160,220,255,0.16)');
      g.addColorStop(1, 'rgba(160,220,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(x2 + px, y2 + py);
      ctx.lineTo(x2 - px, y2 - py);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  },

  _ground(ctx, W, groundY, zone = 0) {
    const g = ctx.createLinearGradient(0, groundY, 0, WD.Config.VIEW_H);
    if (zone === 1) { g.addColorStop(0, '#4a2c3a'); g.addColorStop(1, '#241722'); }
    else if (zone === 2) { g.addColorStop(0, '#2a6a62'); g.addColorStop(1, '#123a38'); }
    else { g.addColorStop(0, '#2c2640'); g.addColorStop(1, '#14101f'); }
    ctx.fillStyle = g;
    ctx.fillRect(-W, groundY, W * 3, WD.Config.VIEW_H - groundY + 200);
  },

  _wall(ctx, world, wallTopY, t) {
    const cfg = world.cfg;
    const x = cfg.WALL_X, w = cfg.WALL_W, gy = cfg.GROUND_Y;
    const topY = wallTopY;
    // thân tường đá
    const g = ctx.createLinearGradient(x, 0, x + w, 0);
    g.addColorStop(0, '#7a7a88');
    g.addColorStop(0.5, '#5d5d6b');
    g.addColorStop(1, '#4c4c5a');
    ctx.fillStyle = g;
    ctx.fillRect(x, topY, w, gy - topY);
    // vân gạch
    ctx.strokeStyle = 'rgba(0,0,0,0.22)';
    ctx.lineWidth = 2.5;
    const rowH = 44;
    for (let yy = topY + rowH; yy < gy; yy += rowH) {
      ctx.beginPath(); ctx.moveTo(x, yy); ctx.lineTo(x + w, yy); ctx.stroke();
    }
    for (let yy = topY, r = 0; yy < gy; yy += rowH, r++) {
      const off = (r % 2) * 30;
      for (let xx = x + off; xx < x + w; xx += 60) {
        ctx.beginPath(); ctx.moveTo(xx, yy); ctx.lineTo(xx, Math.min(yy + rowH, gy)); ctx.stroke();
      }
    }
    // lề đá nhô ra 2 bên đỉnh (cho fighters đứng)
    ctx.fillStyle = '#8b8b99';
    ctx.fillRect(Math.max(0, x - 30), topY - 10, w + 60, 16);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fillRect(Math.max(0, x - 30), topY + 4, w + 60, 5);
    // merlon
    ctx.fillStyle = '#6a6a78';
    for (let mx = Math.max(0, x - 24); mx < x + w + 12; mx += 34) {
      ctx.fillRect(mx, topY - 30, 18, 20);
    }
    // vạch đo mét mỗi 2.5m — chữ to đậm viền tối, nằm trong mặt tường bên trái
    ctx.save();
    ctx.font = '900 17px sans-serif';
    ctx.textAlign = 'left';
    const wallPx = gy - topY;
    // v17: vạch mét tự giãn bước khi tường quá cao — chữ không chồng chéo
    const stepM = Math.max(2.5, Math.ceil((world.wallH / 14) / 2.5) * 2.5);
    for (let m = stepM; m * cfg.PX_PER_M < wallPx - 30; m += stepM) {
      const yy = gy - m * cfg.PX_PER_M;
      ctx.strokeStyle = 'rgba(255,255,255,0.6)';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x + 8, yy); ctx.lineTo(x + 26, yy); ctx.stroke();
      const label = (m % (stepM * 2) === 0 ? m : m) + 'M';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(8,10,20,0.9)';
      ctx.strokeText(label, x + 32, yy + 6);
      ctx.fillStyle = '#eef2ff';
      ctx.fillText(label, x + 32, yy + 6);
    }
    ctx.restore();
    // ban công Capsule Corp tầng dưới (Piccolo/Trunks đứng) — trên mặt tường, không che quái
    const balcY = topY + 74;
    ctx.fillStyle = '#6a6a78';
    ctx.fillRect(Math.max(0, x - 26), balcY, w + 52, 14);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(Math.max(0, x - 26), balcY + 10, w + 52, 4);
    // trụ đỡ ban công
    ctx.fillStyle = '#55555f';
    ctx.fillRect(x + 8, balcY + 14, 12, 26);
    ctx.fillRect(x + w - 20, balcY + 14, 12, 26);
    // ụ Pháo Ki mini trên ban công (góc phải)
    if (world.cannon > 0) {
      const cx = x + w - 34, cy = balcY - 6;
      ctx.fillStyle = '#3d4a5c';
      ctx.beginPath(); ctx.arc(cx, cy, 13, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#00e5ff'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#00e5ff';
      ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2); ctx.fill();
    }
    // nứt khi HP thấp
    if (world.wallHP <= 8) {
      ctx.strokeStyle = 'rgba(20,20,30,0.7)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + 10, topY + 30); ctx.lineTo(x + 26, topY + 70); ctx.lineTo(x + 14, topY + 110);
      ctx.moveTo(x + 40, topY + 60); ctx.lineTo(x + 30, topY + 120);
      ctx.stroke();
    }
  },

  _mountain(ctx, world, t) {
    const cfg = world.cfg;
    const c = world.cols, n = world.nCols;
    if (!n) return;
    // v16: chỉ vẽ "núi đất" khi quái chồng ≥ ~1.2 lớp — 1 hàng đơn không phồng mảng nâu
    let maxC = 0;
    for (let i = 0; i < n; i++) if (c[i] > maxC) maxC = c[i];
    if (maxC < 100) return;
    ctx.save();
    // v17: thân núi chỉ là "bóng tối lấp kẽ hở" — đỉnh mỗi cột thấp hơn ~1 thân quái
    // để không bao giờ nhô trên lớp sprite đang leo
    ctx.beginPath();
    ctx.moveTo(world.colX0 - cfg.COL_W, cfg.GROUND_Y + 4);
    for (let i = 0; i < n; i++) {
      const x = world.colX0 + i * cfg.COL_W + cfg.COL_W / 2;
      const ch = Math.max(0, c[i] - 85);           // chừa 1 lớp đầu cho sprite quái
      const y = cfg.GROUND_Y - ch;
      if (i === 0) ctx.lineTo(x, y);
      else {
        const px = world.colX0 + (i - 1) * cfg.COL_W + cfg.COL_W / 2;
        const pch = Math.max(0, c[i - 1] - 85);
        const py = cfg.GROUND_Y - pch;
        ctx.quadraticCurveTo(px, py, (px + x) / 2, (py + y) / 2);
      }
    }
    ctx.lineTo(world.colX1 + cfg.COL_W, cfg.GROUND_Y + 4);
    ctx.closePath();
    // v16: tối bán trong suốt hòa tông quái — không còn mảng nâu bùn đặc
    const g = ctx.createLinearGradient(0, cfg.GROUND_Y - maxC, 0, cfg.GROUND_Y);
    g.addColorStop(0, 'rgba(52,44,66,0.5)');
    g.addColorStop(0.6, 'rgba(38,32,52,0.62)');
    g.addColorStop(1, 'rgba(24,20,36,0.8)');
    ctx.fillStyle = g;
    ctx.fill();
    // vân/chấm sần tất định theo cột — phá cảm giác mảng phẳng
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    for (let i = 0; i < n; i++) {
      const h = c[i];
      if (h < 20) continue;
      const sx = world.colX0 + i * cfg.COL_W + cfg.COL_W / 2;
      const dots = 1 + (i % 3);
      for (let d = 0; d < dots; d++) {
        const fy = 0.25 + ((i * 7 + d * 13) % 10) / 14;
        const fx = sx + (((i * 11 + d * 17) % 9) - 4);
        ctx.beginPath();
        ctx.arc(fx, cfg.GROUND_Y - h * fy, 1.6 + ((i + d) % 3) * 0.7, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // viền đỉnh sáng nhẹ
    ctx.strokeStyle = 'rgba(190,170,255,0.14)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  },

  // v17: quái cao nhất ≥75% chiều cao tường → viền đỏ nhấp nháy cảnh báo đôn tường
  _dangerWarn(ctx, world, t) {
    const cfg = world.cfg || WD.Config;
    const wallPx = world.wallH * cfg.PX_PER_M;
    if (wallPx <= 0) return;
    let minY = 1e9;
    for (const m of world.monsters) {
      if (m.state === 'dead' || m.state === 'fly') continue;
      if (m.y < minY) minY = m.y;
    }
    if (minY > 1e8) return;
    const climbed = cfg.GROUND_Y - minY;   // quái cao nhất đã leo bao nhiêu px
    if (climbed < wallPx * 0.75) return;
    const a = 0.22 + Math.sin(t * 7) * 0.12;
    ctx.save();
    const grd = ctx.createLinearGradient(0, 0, 0, 140);
    grd.addColorStop(0, `rgba(255,40,40,${a + 0.15})`);
    grd.addColorStop(1, 'rgba(255,40,40,0)');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, cfg.VIEW_W, 140);
    ctx.strokeStyle = `rgba(255,82,82,${a + 0.3})`;
    ctx.lineWidth = 4;
    ctx.strokeRect(3, 3, cfg.VIEW_W - 6, 134);
    ctx.fillStyle = `rgba(255,120,120,${a + 0.4})`;
    ctx.font = '900 20px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('⚠ QUÁI SẮP ĐỈNH TƯỜNG — ĐÔN WALL!', cfg.VIEW_W / 2, 120);
    ctx.restore();
  },

  // v17: hiệu ứng nâng tường — bụi xi măng + chớp gạch sáng
  _wallUpFx(ctx, fx, t, wallTopY) {
    const f = fx.wallUpFx;
    if (!f || f.t > 1) return;
    const cfg = (fx && fx.cfg) || WD.Config;
    const k = f.t;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    // chớp gạch sáng dọc mặt tường
    ctx.globalAlpha = (1 - k) * 0.8;
    const gx = cfg.WALL_X + cfg.WALL_W / 2;
    const grd = ctx.createLinearGradient(gx - 90, 0, gx + 90, 0);
    grd.addColorStop(0, 'rgba(255,255,255,0)');
    grd.addColorStop(0.5, 'rgba(255,240,200,0.9)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grd;
    ctx.fillRect(gx - 90, wallTopY - 30, 180, 90);
    // bụi xi măng
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = (1 - k) * 0.5;
    ctx.fillStyle = '#b0a89a';
    for (let i = 0; i < 14; i++) {
      const px = gx + Math.sin(i * 12.9898) * 110;
      const py = wallTopY - 10 - ((i * 37 + k * 160) % 120);
      ctx.beginPath(); ctx.arc(px, py, 3 + (i % 3) * 2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  },

  _monsters(ctx, world, t, s) {
    const cfg = world.cfg || WD.Config;
    const scouter = s && s.scouter > 0;
    const sorted = world.monsters.filter(m => m.state !== 'dead')
      .sort((a, b) => b.y - a.y);   // thấp vẽ trước, cao vẽ sau
    for (const m of sorted) {
      const w = m.mH * (m.boss ? 0.62 : 0.62);
      const h = m.mH * (m.boss ? 1.08 : 1.05);
      let x = m.x, y = m.y;
      if (m.state === 'attack' && m.lunge > 0) x -= m.lunge * 14;
      // v16: bóng chân tối mờ + nhịp bước/nhún & nghiêng riêng từng con (phase theo id)
      const mid = m.id || 0;
      const ph = (mid * 1.37 + (m.kind ? m.kind.length * 0.7 : 0)) % (Math.PI * 2);
      const fly = m.state === 'fly';
      const falling = (m.fallV || 0) > 0 || (m.spin || 0) > 0.05;
      // v17: đang leo/bám tháp → nhịp rướn tay + nghiêng áp mặt nhanh hơn đi bộ
      const climb = !!m.climbing && !fly;
      const bobA = fly ? 3.5 : climb ? 3.2 : 2.0;
      const bobY = Math.sin(t * (fly ? 2.2 : climb ? 9.5 : 7.5) + ph) * bobA;
      const tilt = (fly ? Math.sin(t * 1.8 + ph) * 0.05
        : climb ? -0.12 + Math.sin(t * 6 + ph) * 0.09   // nghiêng áp về phía tường (trái)
        : Math.sin(t * 4.3 + ph) * 0.055)
        + (m.spin || 0) * 0.6;                          // xoay khi rơi sụp tháp
      const jit = (((mid * 37) % 11) - 5) * 0.55;          // xê dịch ngang nhẹ, không hàng lối
      const depthSc = 1 + (((mid * 13) % 7) - 3) * 0.012;  // lệch scale độ sâu ±3.6%
      // bóng oval dưới chân — tối mờ, vừa nhân vật
      ctx.save();
      ctx.globalAlpha = 0.8;
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath(); ctx.ellipse(x + jit * 0.4, y + 3, w * 0.42 * depthSc, Math.max(4, h * 0.05), 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      // vẽ sprite trong transform: nhún bobY + nghiêng quanh gót chân
      ctx.save();
      ctx.translate(x + jit, y + bobY);
      ctx.rotate(tilt);
      ctx.scale(depthSc, depthSc);
      const fx0 = 0, fy0 = 0;   // anchor bottom-center tại gốc transform
      // flash trắng khi trúng đòn
      if (m.flash > 0) {
        WD.Assets.draw(m.sprite, '#ffffff', ctx, fx0, fy0 + 2, w, h, !m.flip, null);
      }
      WD.Assets.draw(m.sprite, m.tint, ctx, fx0, fy0 + 2, w, h, !m.flip,
        m.boss ? 'rgba(255,80,80,0.5)' : null);
      ctx.restore();
      // đóng băng Hoi-Poi: phủ lớp băng xanh
      if (world.freezeT > 0) {
        ctx.save();
        ctx.globalAlpha = 0.4 + Math.sin(t * 8 + m.id) * 0.1;
        ctx.fillStyle = '#4dd2ff';
        ctx.beginPath(); ctx.ellipse(x, y - h * 0.45, w * 0.55, h * 0.55, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
      // Oozaru: thanh tên + HP (elite)
      if (m.elite) {
        const bw = 160;
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        ctx.fillRect(x - bw / 2, y - h - 18, bw, 10);
        ctx.fillStyle = '#ffab40';
        ctx.fillRect(x - bw / 2, y - h - 18, bw * Math.max(0, m.hp / m.maxHp), 10);
        ctx.fillStyle = '#ffd54f';
        ctx.font = '900 18px sans-serif';
        ctx.textAlign = 'center';
        ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.lineWidth = 4;
        ctx.strokeText('OOZARU', x, y - h - 26);
        ctx.fillText('OOZARU', x, y - h - 26);
      }
      // v14: Kính Scouter — thanh HP mỏng + icon điểm yếu (tia sét Android 19)
      if (scouter && m.maxHp > 1) {
        const bw = Math.max(28, w * 0.8);
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fillRect(x - bw / 2, y - h - 8, bw, 4);
        ctx.fillStyle = m.hp / m.maxHp > 0.4 ? '#69f0ae' : '#ff5252';
        ctx.fillRect(x - bw / 2, y - h - 8, bw * Math.max(0, m.hp / m.maxHp), 4);
        if (m.kind === 'android19') {
          ctx.font = '11px sans-serif'; ctx.textAlign = 'center';
          ctx.fillText('⚡', x, y - h - 12);
        }
      }
      // Saibaman Đỏ: nhấp cảnh báo đỏ khi sắp tới tường
      if (m.red && m.x < cfg.WALL_X + cfg.WALL_W + (WD.Config.RED_SAI ? WD.Config.RED_SAI.blinkDist : 170)) {
        const blink = Math.sin(t * 12) > 0 ? 1 : 0.3;
        ctx.save();
        ctx.globalAlpha = blink;
        ctx.strokeStyle = '#ff1744';
        ctx.lineWidth = 3;
        ctx.setLineDash([8, 6]);
        ctx.beginPath(); ctx.arc(x, y - h * 0.5, Math.max(w, h) * 0.75, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);
        ctx.font = '900 22px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ff1744';
        ctx.strokeStyle = 'rgba(0,0,0,0.8)'; ctx.lineWidth = 4;
        ctx.strokeText('!', x, y - h - 16);
        ctx.fillText('!', x, y - h - 16);
        ctx.restore();
      }
      // Namek: hiệu ứng hồi xanh nhẹ khi đang regen
      if (m.regen && m.hp < m.maxHp && world.time - m._hitT > 3) {
        ctx.save();
        ctx.globalAlpha = 0.5 + Math.sin(t * 6) * 0.3;
        ctx.fillStyle = '#69f0ae';
        ctx.font = 'bold 16px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('+', x, y - h - 8);
        ctx.restore();
      }
      // hp bar boss
      if (m.boss) {
        const bw = 120;
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        ctx.fillRect(x - bw / 2, y - h - 16, bw, 9);
        ctx.fillStyle = '#ff5252';
        ctx.fillRect(x - bw / 2, y - h - 16, bw * Math.max(0, m.hp / m.maxHp), 9);
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 14px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(m.name || 'BOSS', x, y - h - 22);
      }
    }
  },

  _defenders(ctx, world, fx, wallTopY, t) {
    const cfg = world.cfg;
    const gy = cfg.GROUND_Y;
    const ledgeY = wallTopY - 10;
    const baseX = cfg.WALL_X + cfg.WALL_W / 2;   // 85 — giữa cụm fighter trên tường 170px

    // Goku chính giữa đỉnh tường
    const g = fx.goku;
    const form = cfg.FORMS[g.formIdx] || cfg.FORMS[0];
    const gx = baseX, gyY = ledgeY + 2;
    // aura: Kaioken → đỏ rực; form >0 → màu form
    if (fx.kaiokenT > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const kr = ctx.createRadialGradient(gx, gyY - 70, 10, gx, gyY - 70, 130);
      kr.addColorStop(0, 'rgba(255,40,40,0.5)');
      kr.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = kr;
      ctx.beginPath(); ctx.arc(gx, gyY - 70, 130, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    } else if (g.formIdx > 0) {
      const auraCol = form.sprite2 || '#ffd54f';
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const gr = ctx.createRadialGradient(gx, gyY - 70, 10, gx, gyY - 70, 110);
      gr.addColorStop(0, auraCol + 'aa');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gr;
      ctx.beginPath(); ctx.arc(gx, gyY - 70, 110, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    // v16: bóng chân Goku — tối mờ vừa nhân vật
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.ellipse(gx, gyY + 3, 48, 10, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    // v14: recoil — Goku giật lùi nhẹ khi bắn
    const rec = (g.recoil > 0 ? g.recoil : 0) * 8;
    const gx2 = gx - rec;
    WD.Assets.draw(form.sprite, form.sprite2, ctx, gx2, gyY, 106, 142, false,
      g.formIdx > 0 ? (form.sprite2 || '#ffd54f') : null);
    // muzzle flash: sao 4 cánh + vòng khói
    if (g.muzzle > 0) {
      const mx = gx2 + 56, my = gyY - 84, a = g.muzzle / 0.08;   // v17: khớp _gokuMuzzlePos (wallTopY-92)
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = a;
      ctx.fillStyle = '#fff7ae';
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const an = i / 8 * Math.PI * 2 + t * 20;
        const r = i % 2 ? 7 : 24 * a;
        ctx.lineTo(mx + Math.cos(an) * r, my + Math.sin(an) * r);
      }
      ctx.closePath(); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 0.35 * a;
      ctx.strokeStyle = '#cfd8dc'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(mx, my, 20 * (1 - a) + 8, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
    // tên form
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(form.name, gx, gyY - 152);

    // Z-Fighters: hàng trên (Krillin trái / Vegeta phải đỉnh tường),
    // ban công dưới (Piccolo trái / Trunks phải)
    const ZF = {
      krillin: { sp: 'krillin', tint: null, w: 74, h: 100, name: 'KRILLIN' },
      vegeta:  { sp: 'vegeta',  tint: null, w: 80, h: 108, name: 'VEGETA' },
      piccolo: { sp: 'piccolo', tint: null, w: 76, h: 102, name: 'PICCOLO' },
      trunks:  { sp: 'trunks',  tint: null, w: 72, h: 104, name: 'TRUNKS' },
    };
    for (const a of fx.allies) {
      const d = ZF[a.type] || ZF.krillin;
      const row1 = a.row === 1;
      const sc = row1 ? 0.8 : 1;   // hàng ban công nhỏ hơn, không che nhau
      const ax = baseX + a.side * (row1 ? 52 : 42);
      const ay = row1 ? ledgeY + 80 : ledgeY + 5;
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath(); ctx.ellipse(ax, ay + 2, d.w * sc * 0.4, 7, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      WD.Assets.draw(d.sp, d.tint, ctx, ax, ay, d.w * sc, d.h * sc, false,
        a.type === 'vegeta' && a.galickT > 0 ? '#4dd2ff' : null);
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText(d.name, ax, ay - (row1 ? 116 : 126));
      if (a.muzzle > 0) {
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(ax + a.side * -30, ay - (row1 ? 52 : 58), 8 + a.muzzle * 14, 0, Math.PI * 2); ctx.fill();
      }
    }
  },

  // vật phẩm rơi: Hoi-Poi Capsule (sprite) & Mảnh Ngọc Rồng (gem vẽ canvas)
  _items(ctx, fx, t) {
    if (!fx || !fx.items) return;
    for (const it of fx.items) {
      const bob = Math.sin(t * 3 + it.x * 0.05) * 6;
      const y = it.y + bob;
      // nhấp nháy 2s cuối trước khi biến mất
      if (it.life < (WD.Config.CAPSULE ? WD.Config.CAPSULE.blinkLast : 2) && Math.sin(t * 14) > 0) continue;
      if (it.type === 'capsule') {
        WD.Assets.draw('capsule', null, ctx, it.x, y + 26, 46, 46, false, 'rgba(255,255,255,0.6)');
      } else {
        // Mảnh Ngọc Rồng: viên ngọc xanh lục phát sáng
        ctx.save();
        ctx.translate(it.x, y);
        ctx.rotate(Math.PI / 4);
        const gg = ctx.createLinearGradient(-12, -12, 12, 12);
        gg.addColorStop(0, '#b9ff9e'); gg.addColorStop(1, '#2e7d32');
        ctx.fillStyle = gg;
        ctx.fillRect(-11, -11, 22, 22);
        ctx.strokeStyle = '#e8f5e9'; ctx.lineWidth = 2; ctx.strokeRect(-11, -11, 22, 22);
        ctx.restore();
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.5 + Math.sin(t * 5) * 0.2;
        ctx.fillStyle = '#69f0ae';
        ctx.font = 'bold 13px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('✦', it.x, y - 18);
        ctx.restore();
      }
    }
  },

  // Linh thú Puar — bay lượn nhẹ trên bãi chiến trường
  _puar(ctx, fx, t) {
    const p = fx && fx.puar;
    if (!p) return;
    const flap = Math.sin(t * 10) * 4;
    WD.Assets.draw('puar', null, ctx, p.x, p.y + 30 + flap * 0.4, 64, 64, false,
      p.dive ? 'rgba(255,213,79,0.7)' : null);
    if (!WD.Assets.sprites.puar) {
      // fallback canvas: cục lông biết bay hồng
      ctx.save();
      ctx.fillStyle = '#f8bbd0';
      ctx.beginPath(); ctx.ellipse(p.x, p.y, 22, 18, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ad1457';
      ctx.beginPath(); ctx.arc(p.x - 8, p.y - 14, 5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(p.x + 8, p.y - 14, 5, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  },

  // Gậy Như Ý vung trúng — vệt đỏ ngang từ ban công
  _nyoiboFx(ctx, fx, t, wallTopY) {
    const n = fx && fx.nyoiboFx;
    if (!n) return;
    const k = n.t / 0.5;
    const cfg = WD.Config;
    ctx.save();
    ctx.globalAlpha = 1 - k;
    ctx.strokeStyle = '#ff1744';
    ctx.lineWidth = 10 * (1 - k) + 3;
    ctx.lineCap = 'round';
    const y = wallTopY + 76;
    ctx.beginPath();
    ctx.moveTo(n.x, y);
    ctx.lineTo(n.x + ((n.tx || n.x + 500) - n.x) * (1 - k * 0.4), y - 30 * (1 - k));
    ctx.stroke();
    ctx.restore();
  },

  // phi thuyền Frieza — đĩa tròn + dome + đèn nhấp, bay ngang trời
  _ship(ctx, fx, t) {
    const s = fx && fx.ship;
    if (!s) return;
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.globalCompositeOperation = 'lighter';
    const blink = Math.sin(t * 9) > 0 ? 1 : 0.35;
    // ánh sáng dưới tàu
    const gg = ctx.createRadialGradient(0, 26, 4, 0, 26, 60);
    gg.addColorStop(0, `rgba(255,120,140,${0.35 * blink})`);
    gg.addColorStop(1, 'rgba(255,80,100,0)');
    ctx.fillStyle = gg;
    ctx.beginPath(); ctx.ellipse(0, 30, 70, 16, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    // thân đĩa
    const body = ctx.createLinearGradient(0, -18, 0, 18);
    body.addColorStop(0, '#8a8f9e'); body.addColorStop(0.55, '#5a5f6e'); body.addColorStop(1, '#3a3e4a');
    ctx.fillStyle = body;
    ctx.beginPath(); ctx.ellipse(0, 0, 92, 26, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 2; ctx.stroke();
    // vành đèn quanh mép
    for (let i = 0; i < 10; i++) {
      const a = i / 10 * Math.PI * 2;
      const lx = Math.cos(a) * 84, ly = Math.sin(a) * 22;
      ctx.fillStyle = i % 2 ? `rgba(255,80,90,${blink})` : `rgba(140,220,255,${blink})`;
      ctx.beginPath(); ctx.arc(lx, ly, 4, 0, Math.PI * 2); ctx.fill();
    }
    // dome kính
    ctx.fillStyle = 'rgba(160,220,255,0.5)';
    ctx.beginPath(); ctx.ellipse(0, -14, 34, 18, 0, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.stroke();
    // đuôi năng lượng
    ctx.globalCompositeOperation = 'lighter';
    const tg = ctx.createLinearGradient(-92 * Math.sign(s.vx || -1), 0, 0, 0);
    tg.addColorStop(0, 'rgba(120,200,255,0)');
    tg.addColorStop(1, 'rgba(140,220,255,0.35)');
    ctx.fillStyle = tg;
    ctx.beginPath();
    ctx.moveTo(-Math.sign(s.vx || -1) * 92, -8);
    ctx.lineTo(-Math.sign(s.vx || -1) * 150, 0);
    ctx.lineTo(-Math.sign(s.vx || -1) * 92, 8);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  },

  // Special Beam Cannon của Piccolo — tia xoắn vàng-tím
  _sbc(ctx, fx, t) {
    const s = fx.sbc;
    if (!s) return;
    const a = Math.min(1, s.t / 0.08) * Math.min(1, (s.dur - s.t) / 0.08 + 0.3);
    const ang = Math.atan2(s.y1 - s.y0, s.x1 - s.x0);
    const px = -Math.sin(ang), py = Math.cos(ang);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    const len = Math.hypot(s.x1 - s.x0, s.y1 - s.y0);
    // lõi sáng
    ctx.strokeStyle = '#fff8d6';
    ctx.lineWidth = 10;
    ctx.beginPath(); ctx.moveTo(s.x0, s.y0); ctx.lineTo(s.x1, s.y1); ctx.stroke();
    // 2 tia xoắn vàng & tím lệch pha
    for (const [col, ph, lw] of [['#ffd54f', 0, 7], ['#b388ff', Math.PI, 7]]) {
      ctx.strokeStyle = col;
      ctx.lineWidth = lw;
      ctx.beginPath();
      const steps = 14;
      for (let i = 0; i <= steps; i++) {
        const f = i / steps;
        const off = Math.sin(f * len * 0.09 + t * 30 + ph) * 16;
        const x = s.x0 + (s.x1 - s.x0) * f + px * off;
        const y = s.y0 + (s.y1 - s.y0) * f + py * off;
        i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    // quầng sáng đầu tia
    const gg = ctx.createRadialGradient(s.x0, s.y0, 2, s.x0, s.y0, 50);
    gg.addColorStop(0, 'rgba(255,240,180,0.9)');
    gg.addColorStop(1, 'rgba(255,180,60,0)');
    ctx.fillStyle = gg;
    ctx.beginPath(); ctx.arc(s.x0, s.y0, 50, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  },

  _beam(ctx, fx, t) {
    const b = fx.beam;
    if (!b || b.t <= 0) return;
    const a = Math.min(1, b.t / 0.15) * Math.min(1, (b.dur - b.t) / 0.1 + 0.4);
    const ang = Math.atan2(b.y1 - b.y0, b.x1 - b.x0);
    const len = Math.hypot(b.x1 - b.x0, b.y1 - b.y0);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    const layers = [
      [b.halfW * 2 + 26, 'rgba(77,210,255,0.35)'],
      [b.halfW * 2, WD.Config.KAME.color],
      [b.halfW * 0.8, WD.Config.KAME.core],
    ];
    for (const [lw, col] of layers) {
      ctx.strokeStyle = col;
      ctx.lineWidth = lw;
      ctx.beginPath(); ctx.moveTo(b.x0, b.y0); ctx.lineTo(b.x1, b.y1); ctx.stroke();
    }
    // tia sét phụ dọc theo tia
    ctx.strokeStyle = 'rgba(200,245,255,0.8)';
    ctx.lineWidth = 2;
    const px = -Math.sin(ang), py = Math.cos(ang);
    for (let i = 0; i < 5; i++) {
      const f = ((t * 1.4 + i * 0.23) % 1);
      const bx = b.x0 + (b.x1 - b.x0) * f;
      const by = b.y0 + (b.y1 - b.y0) * f;
      const off = Math.sin(t * 30 + i * 9) * b.halfW * 0.9;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + px * 14 + 8, by + py * 14 + off);
      ctx.lineTo(bx + px * 26 + 16, by + py * 26 - off * 0.6);
      ctx.stroke();
    }
    // chữ KAMEHAMEHA! — 1 lớp duy nhất ngay trên điểm xuất phát tia
    if (!b.galick) {
      ctx.globalCompositeOperation = 'source-over';
      ctx.save();
      ctx.translate(b.x0 + 14, b.y0 - b.halfW - 22);
      ctx.rotate(-0.1);
      ctx.font = 'italic 900 34px sans-serif';
      ctx.textAlign = 'left';
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#0a3a66';
      ctx.strokeText('KAMEHAMEHA!', 0, 0);
      ctx.fillStyle = '#bfefff';
      ctx.fillText('KAMEHAMEHA!', 0, 0);
      ctx.restore();
    }
    ctx.restore();
  },

  // Beam Clash: 2 tia năng lượng giao nhau + quả cầu sáng + thanh đọ lực
  _clash(ctx, world, fx, wallTopY, t) {
    const c = fx.clash;
    if (!c || !c.boss || c.boss.state === 'dead') return;
    const cfg = world.cfg;
    const ledgeY = wallTopY - 10;
    const gx = cfg.WALL_X + cfg.WALL_W / 2 + 56, gy = ledgeY - 80;   // tay Goku
    const b = c.boss;
    const bw = b.mH * 0.62, bh = b.mH * 1.08;
    const bx = b.x - bw * 0.32, by = b.y - bh * 0.55;               // tay Boss (quay về tường)
    // điểm giao theo orb 0..1
    const ix = gx + (bx - gx) * c.orb, iy = gy + (by - gy) * c.orb;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    // tia Goku (cyan dày)
    ctx.strokeStyle = 'rgba(77,210,255,0.85)';
    ctx.lineWidth = 16;
    ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(ix, iy); ctx.stroke();
    ctx.strokeStyle = '#e8fbff';
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(ix, iy); ctx.stroke();
    // tia Boss (màu đặc trưng)
    ctx.strokeStyle = c.beamColor;
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = 16;
    ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(ix, iy); ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(ix, iy); ctx.stroke();
    // quả cầu va chạm sáng rực
    const pulse = 1 + Math.sin(t * 22) * 0.15;
    const rg = ctx.createRadialGradient(ix, iy, 2, ix, iy, 60 * pulse);
    rg.addColorStop(0, '#ffffff');
    rg.addColorStop(0.35, c.beamColor);
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.beginPath(); ctx.arc(ix, iy, 60 * pulse, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    // thanh đọ lực phía trên
    const barW = 340, barX = cfg.VIEW_W / 2 - barW / 2, barY = 120;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.beginPath(); ctx.roundRect(barX - 8, barY - 26, barW + 16, 58, 10); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.font = 'italic 900 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd54f';
    ctx.strokeStyle = 'rgba(0,0,0,0.8)'; ctx.lineWidth = 4;
    ctx.strokeText('BEAM CLASH!', cfg.VIEW_W / 2, barY - 8);
    ctx.fillText('BEAM CLASH!', cfg.VIEW_W / 2, barY - 8);
    // thanh orb: trái = Goku thắng, phải = Boss thắng
    const tx = barX + c.orb * barW;
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.fillRect(barX, barY + 8, barW, 14);
    const pg = ctx.createLinearGradient(barX, 0, barX + barW, 0);
    pg.addColorStop(0, '#4dd2ff'); pg.addColorStop(0.5, '#ffd54f'); pg.addColorStop(1, c.beamColor);
    ctx.fillStyle = pg;
    ctx.fillRect(barX, barY + 8, c.orb * barW, 14);
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(tx, barY + 15, 9, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.lineWidth = 2; ctx.stroke();
    // nhãn 2 đầu + gợi ý nhấn
    ctx.font = 'bold 12px sans-serif';
    ctx.fillStyle = '#8ecbff'; ctx.textAlign = 'left';
    ctx.fillText('GOKU', barX, barY + 40);
    ctx.fillStyle = c.beamColor; ctx.textAlign = 'right';
    ctx.fillText((b.name || 'BOSS') + ' ←', barX + barW, barY + 40);
    if (c.pushT > 0) {
      ctx.textAlign = 'center';
      ctx.font = 'italic 900 22px sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.strokeText('NHẤP / SPACE!', cfg.VIEW_W / 2, barY + 66);
      ctx.fillText('NHẤP / SPACE!', cfg.VIEW_W / 2, barY + 66);
    }
    // đếm ngược
    ctx.font = 'bold 13px sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillText(Math.max(0, c.dur - c.t).toFixed(1) + 's', cfg.VIEW_W / 2, barY - 34);
    ctx.restore();
  },

  _bolts(ctx, fx, t = 0, s = null) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const ssj = s && s.formIdx > 0;
    for (const bl of fx.bolts) {
      if (bl.disc) { this._disc(ctx, bl, t); continue; }
      const col = bl.color || WD.Config.BOLT.goldColor;
      // v14: vệt đuôi chổi từ lịch sử tọa độ (4-6 điểm), gai năng lượng
      if (bl.trail && bl.trail.length > 1) {
        ctx.save();
        ctx.strokeStyle = col; ctx.lineCap = 'round';
        for (let i = 1; i < bl.trail.length; i++) {
          const a = bl.trail[i - 1], b = bl.trail[i];
          const f = i / bl.trail.length;
          ctx.globalAlpha = f * 0.55;
          ctx.lineWidth = Math.max(1, bl.r * 1.4 * f);
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        }
        ctx.restore();
      }
      // rocket: khói trắng uốn lượn phía sau
      if (bl.rocket) {
        ctx.save();
        ctx.globalAlpha = 0.5;
        ctx.fillStyle = '#eceff1';
        for (let i = 0; i < 4; i++) {
          const k = i + 1;
          const px = bl.x - bl.vx * 0.012 * k + Math.sin(t * 20 + i * 2 + bl.x * 0.1) * 5;
          const py = bl.y - bl.vy * 0.012 * k + Math.cos(t * 17 + i) * 4;
          ctx.beginPath(); ctx.arc(px, py, 6 - i, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
      }
      ctx.save();
      ctx.translate(bl.x, bl.y);
      ctx.rotate(Math.atan2(bl.vy, bl.vx));
      if (bl.kienzan) { this._kienzan(ctx, bl, t); ctx.restore(); continue; }
      if (bl.slash) {
        // lưỡi kiếm cung: vệt cong cyan-tím
        ctx.strokeStyle = '#00d4ff'; ctx.lineWidth = bl.r * 0.5; ctx.lineCap = 'round';
        ctx.shadowColor = '#7c4dff'; ctx.shadowBlur = 12;
        ctx.beginPath(); ctx.arc(0, 0, bl.r * 1.6, -0.9, 0.9); ctx.stroke();
        ctx.strokeStyle = '#b388ff'; ctx.lineWidth = bl.r * 0.22;
        ctx.beginPath(); ctx.arc(0, 0, bl.r * 1.3, -0.8, 0.8); ctx.stroke();
        ctx.restore(); continue;
      }
      if (bl.laser) {
        // tia laser mảnh siêu tốc — lõi trắng + viền ngọc
        const tl = 70;
        const tg = ctx.createLinearGradient(-tl, 0, bl.r, 0);
        tg.addColorStop(0, 'rgba(0,0,0,0)'); tg.addColorStop(1, col);
        ctx.strokeStyle = tg; ctx.lineWidth = bl.r * 0.9; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(-tl, 0); ctx.lineTo(bl.r * 0.6, 0); ctx.stroke();
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.ellipse(0, 0, bl.r * 1.2, bl.r * 0.45, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore(); continue;
      }
      // đuôi vệt sáng kéo ngược hướng bay
      const tl = bl.r * (bl.scatter ? 3 : 4.5);
      const tg = ctx.createLinearGradient(-tl, 0, bl.r * 0.5, 0);
      tg.addColorStop(0, 'rgba(0,0,0,0)');
      tg.addColorStop(1, col);
      ctx.strokeStyle = tg;
      ctx.lineWidth = bl.r * (bl.scatter ? 0.7 : 1.05);
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-tl, 0); ctx.lineTo(bl.r * 0.4, 0); ctx.stroke();
      // cầu Ki: hào quang ngoài + lõi trắng — dáng sao chổi thon dài
      ctx.shadowColor = col;
      ctx.shadowBlur = 9;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(bl.r * 1.9, 0);
      ctx.quadraticCurveTo(bl.r * 0.6, -bl.r * 0.85, -bl.r * 0.6, 0);
      ctx.quadraticCurveTo(bl.r * 0.6, bl.r * 0.85, bl.r * 1.9, 0);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(0, 0, bl.r * 0.62, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath(); ctx.arc(-bl.r * 0.2, -bl.r * 0.2, bl.r * 0.28, 0, Math.PI * 2); ctx.fill();
      // SSJ: tia sét nhỏ chạy quanh đuôi đạn
      if (ssj && bl.src === 'goku' && bl.r >= 8) {
        ctx.strokeStyle = 'rgba(255,235,120,0.9)'; ctx.lineWidth = 1.4;
        ctx.beginPath();
        for (let i = 0; i <= 4; i++) {
          const px = -bl.r * (0.6 + i * 0.7), py = Math.sin(t * 30 + i * 1.7 + bl.x) * bl.r * 0.5;
          i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
        }
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();
  },

  // Đĩa cưa năng lượng Kienzan — vàng rực, xoay răng cưa
  _kienzan(ctx, bl, t) {
    ctx.save();
    ctx.rotate(t * 14);
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(0, 0, 2, 0, 0, bl.r * 1.7);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.45, 'rgba(255,213,79,0.85)');
    g.addColorStop(1, 'rgba(255,213,79,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, bl.r * 1.7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd54f';
    ctx.beginPath(); ctx.arc(0, 0, bl.r * 1.15, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff8e1'; ctx.lineWidth = 2.5; ctx.stroke();
    // răng cưa
    ctx.fillStyle = '#ffab00';
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a - 0.14) * bl.r * 1.15, Math.sin(a - 0.14) * bl.r * 1.15);
      ctx.lineTo(Math.cos(a) * bl.r * 1.55, Math.sin(a) * bl.r * 1.55);
      ctx.lineTo(Math.cos(a + 0.14) * bl.r * 1.15, Math.sin(a + 0.14) * bl.r * 1.15);
      ctx.fill();
    }
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(0, 0, bl.r * 0.4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  },

  // v14: vòng sóng xung kích khi đạn trúng / nổ
  _rings(ctx, fx) {
    if (!fx.rings || !fx.rings.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const r of fx.rings) {
      const f = r.t / r.life;
      ctx.globalAlpha = (1 - f) * 0.8;
      ctx.strokeStyle = '#ffe082'; ctx.lineWidth = 3 * (1 - f) + 1;
      ctx.beginPath(); ctx.arc(r.x, r.y, r.r + f * 46, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  },

  // Destructo-Disc của Krillin — đĩa năng lượng xoay, xuyên quái
  _disc(ctx, bl, t) {
    ctx.save();
    ctx.translate(bl.x, bl.y);
    ctx.rotate(t * 22);
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(0, 0, 2, 0, 0, bl.r * 1.6);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.4, 'rgba(77,210,255,0.8)');
    g.addColorStop(1, 'rgba(77,210,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, bl.r * 1.6, 0, Math.PI * 2); ctx.fill();
    // đĩa dẹt xoay
    ctx.fillStyle = '#4dd2ff';
    ctx.beginPath(); ctx.ellipse(0, 0, bl.r * 1.9, bl.r * 0.55, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#e8fbff'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(0, 0, bl.r * 0.4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  },

  // hàng rào điện Capsule: tia sét xanh nhấp ở chân tường quanh quái bị chậm
  _fenceFx(ctx, world, t) {
    if (!(world.fence > 0)) return;
    const cfg = world.cfg;
    const wallRight = cfg.WALL_X + cfg.WALL_W;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const m of world.monsters) {
      if (m.state !== 'walk' || m.x > wallRight + 70) continue;
      const fl = Math.sin(t * 18 + m.id * 2.7);
      if (fl < 0.2) continue;
      const x = m.x - 12, y0 = cfg.GROUND_Y - 4, y1 = m.y - m.mH * 0.5;
      ctx.strokeStyle = `rgba(64,196,255,${0.5 + fl * 0.4})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(x, y0);
      let yy = y0;
      while (yy > y1) { yy -= 14 + fl * 8; ctx.lineTo(x + (Math.sin(yy * 3 + t * 30) * 5), Math.max(yy, y1)); }
      ctx.stroke();
    }
    ctx.restore();
  },

  // số sát thương nổi + chữ CRIT! (object pool từ game.js)
  _dmgNums(ctx, fx) {
    if (!fx.dmgNums || !fx.dmgNums.length) return;
    ctx.save();
    ctx.textAlign = 'center';
    for (const n of fx.dmgNums) {
      const a = Math.max(0, 1 - n.t / n.life);
      const y = n.y - n.t * 52;
      ctx.globalAlpha = Math.min(1, a * 2);
      ctx.font = `italic 900 ${n.size}px sans-serif`;
      ctx.lineWidth = n.crit ? 5 : 3.5;
      ctx.strokeStyle = 'rgba(0,0,0,0.8)';
      ctx.strokeText(n.txt, n.x, y);
      ctx.fillStyle = n.crit ? '#ffab40' : '#ffe9a8';
      ctx.fillText(n.txt, n.x, y);
    }
    ctx.restore();
  },

  // vòng ngắm focus-fire quanh mục tiêu đang khóa
  _focusRing(ctx, fx) {
    const m = fx && fx.focus;
    if (!m || m.state === 'dead') return;
    const cx = m.x, cy = m.y - m.mH * 0.5, r = m.mH * 0.75;
    const t = fx._ft = (fx._ft || 0) + 0.08;
    ctx.save();
    ctx.strokeStyle = '#ffd54f';
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 7]);
    ctx.lineDashOffset = -t * 40;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    // 4 góc ngoặc
    const k = r * 0.35, L = r * 0.28;
    ctx.lineWidth = 4;
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      ctx.beginPath();
      ctx.moveTo(cx + sx * (k + L), cy + sy * k);
      ctx.lineTo(cx + sx * k, cy + sy * k);
      ctx.lineTo(cx + sx * k, cy + sy * (k + L));
      ctx.stroke();
    }
    ctx.restore();
  },

  _bomb(ctx, fx, t) {
    const b = fx.bomb;
    if (!b) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const pulse = 1 + Math.sin(t * 10) * 0.12;
    const r = b.state === 'boom' ? b.r * (1 - b.t / b.dur) : 16 * pulse;
    const alpha = b.state === 'boom' ? b.t / b.dur : 1;
    const g = ctx.createRadialGradient(b.x, b.y, 2, b.x, b.y, Math.max(4, r * 2.4));
    g.addColorStop(0, `rgba(255,255,255,${0.95 * alpha})`);
    g.addColorStop(0.4, `rgba(255,120,220,${0.55 * alpha})`);
    g.addColorStop(1, 'rgba(255,80,200,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(b.x, b.y, Math.max(4, r * 2.4), 0, Math.PI * 2); ctx.fill();
    if (b.state === 'fall') {
      // quỹ đạo đích
      ctx.globalAlpha = 0.35;
      ctx.strokeStyle = '#ff9be0';
      ctx.setLineDash([6, 8]);
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(b.x, b.y - 200); ctx.lineTo(b.tx, b.ty); ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
    if (b.state === 'fall') {
      // reticle đích
      ctx.strokeStyle = 'rgba(255,160,230,0.8)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(b.tx, b.ty, 22 + Math.sin(t * 8) * 4, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(b.tx - 30, b.ty); ctx.lineTo(b.tx - 12, b.ty);
      ctx.moveTo(b.tx + 12, b.ty); ctx.lineTo(b.tx + 30, b.ty);
      ctx.moveTo(b.tx, b.ty - 30); ctx.lineTo(b.tx, b.ty - 12);
      ctx.moveTo(b.tx, b.ty + 12); ctx.lineTo(b.tx, b.ty + 30);
      ctx.stroke();
    }
  },

  _particles(ctx, fx) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const p of fx.particles) {
      const a = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * (0.5 + a * 0.5), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  },

  _texts(ctx, fx) {
    for (const tx of fx.texts) {
      const a = Math.max(0, 1 - tx.t / tx.life);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(tx.x, tx.y - tx.t * 40);
      if (tx.rot) ctx.rotate(tx.rot);
      ctx.font = `italic 900 ${tx.size}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(0,0,0,0.7)';
      ctx.strokeText(tx.txt, 0, 0);
      ctx.fillStyle = tx.color;
      ctx.fillText(tx.txt, 0, 0);
      ctx.restore();
    }
  },

  _bannerText(ctx, b, viewW) {
    ctx.save();
    ctx.globalAlpha = 0.95;
    ctx.font = 'italic 900 30px sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(0,0,0,0.8)';
    ctx.strokeText(b.txt, viewW / 2, 300);
    ctx.fillStyle = b.color;
    ctx.fillText(b.txt, viewW / 2, 300);
    ctx.restore();
  },

  _badge(ctx, world, wallTopY, t) {
    const cfg = world.cfg;
    // tìm cột cao nhất
    let bi = 0, bv = 0;
    for (let i = 0; i < world.nCols; i++) if (world.cols[i] > bv) { bv = world.cols[i]; bi = i; }
    const pileM = bv / cfg.PX_PER_M;
    // chỉ hiện badge khi núi đã chồng ≥ ~1.3m (hơn 1 lớp quái) — walker lẻ không hiện
    if (pileM < 1.3) return;
    const bx = world.colX0 + bi * cfg.COL_W + cfg.COL_W / 2;
    const by = cfg.GROUND_Y - bv - 14;
    const danger = bv > (cfg.GROUND_Y - wallTopY) * 0.8;
    const blink = danger ? (Math.sin(t * 10) > 0 ? 1 : 0.4) : 1;
    ctx.save();
    ctx.globalAlpha = blink;
    ctx.font = '900 18px sans-serif';
    const label = pileM.toFixed(1) + ' M';
    const tw = ctx.measureText(label).width;
    const bw = tw + 26;
    const byy = by - 16;
    ctx.fillStyle = danger ? '#ff5252' : '#ffd54f';
    ctx.beginPath();
    ctx.roundRect(bx - bw / 2, byy - 15, bw, 30, 15);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = '#14141f';
    ctx.textAlign = 'center';
    ctx.fillText(label, bx, byy + 6);
    ctx.restore();
  },

  // Rồng Thần Shenron — màn tối + tia chớp + rồng xanh lá sừng vàng mắt đỏ
  _shenron(ctx, W, H, fx, t) {
    const s = fx && fx.shenron;
    if (!s) return;
    const cx = W / 2, cy = H * 0.42;
    ctx.save();
    // làm tối bầu trời
    ctx.fillStyle = 'rgba(4,6,18,0.55)';
    ctx.fillRect(-W, -H, W * 3, H * 3);
    // tia chớp nhẹ
    if (Math.sin(t * 7.3) > 0.86) {
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = '#cfe8ff'; ctx.lineWidth = 3;
      ctx.beginPath();
      let lx = W * (0.3 + 0.4 * Math.abs(Math.sin(t * 3.1))), ly = -40;
      ctx.moveTo(lx, ly);
      while (ly < H * 0.5) { ly += 40 + Math.random() * 30; lx += (Math.random() - 0.5) * 46; ctx.lineTo(lx, ly); }
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    const pulse = 1 + Math.sin(t * 3) * 0.03;
    ctx.translate(cx, cy); ctx.scale(pulse, pulse); ctx.translate(-cx, -cy);
    ctx.globalCompositeOperation = 'lighter';
    // hào quang
    const aura = ctx.createRadialGradient(cx, cy, 20, cx, cy, 300);
    aura.addColorStop(0, 'rgba(120,255,160,0.28)'); aura.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = aura;
    ctx.beginPath(); ctx.arc(cx, cy, 300, 0, Math.PI * 2); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    const sway = Math.sin(t * 1.6) * 14;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    // thân rồng uốn sóng (xanh lá đậm→sáng)
    const bodyG = ctx.createLinearGradient(cx - 260, cy, cx + 260, cy);
    bodyG.addColorStop(0, '#1b6b3a'); bodyG.addColorStop(0.6, '#2fae5f'); bodyG.addColorStop(1, '#8fe08a');
    ctx.strokeStyle = bodyG; ctx.lineWidth = 34;
    ctx.beginPath();
    ctx.moveTo(cx - 300, cy + 60);
    ctx.bezierCurveTo(cx - 200, cy + 110 + sway, cx - 90, cy - 60 - sway, cx, cy + 10);
    ctx.bezierCurveTo(cx + 90, cy + 80 - sway, cx + 200, cy - 40 + sway, cx + 300, cy + 30);
    ctx.stroke();
    // vảy sáng dọc lưng
    ctx.strokeStyle = 'rgba(190,255,200,0.7)'; ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(cx - 280, cy + 40);
    ctx.bezierCurveTo(cx - 180, cy + 90 + sway, cx - 70, cy - 80 - sway, cx + 10, cy - 8);
    ctx.stroke();
    // cổ + đầu (bên phải)
    ctx.strokeStyle = bodyG; ctx.lineWidth = 30;
    ctx.beginPath();
    ctx.moveTo(cx + 240, cy + 20);
    ctx.quadraticCurveTo(cx + 330, cy - 60, cx + 390, cy - 110);
    ctx.stroke();
    // đầu rồng
    const hx = cx + 400, hy = cy - 118;
    ctx.fillStyle = '#37b862';
    ctx.beginPath();
    ctx.moveTo(hx - 30, hy + 10); ctx.lineTo(hx + 46, hy - 6); ctx.lineTo(hx + 40, hy + 26);
    ctx.quadraticCurveTo(hx, hy + 44, hx - 34, hy + 30); ctx.closePath(); ctx.fill();
    // sừng vàng
    ctx.fillStyle = '#ffd54f';
    ctx.beginPath();
    ctx.moveTo(hx - 18, hy - 8); ctx.quadraticCurveTo(hx - 34, hy - 52, hx - 6, hy - 30); ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(hx + 6, hy - 14); ctx.quadraticCurveTo(hx + 4, hy - 56, hx + 30, hy - 34); ctx.closePath(); ctx.fill();
    // mắt đỏ
    ctx.fillStyle = '#ff1744';
    ctx.beginPath(); ctx.arc(hx + 12, hy - 2, 6.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(hx + 14, hy - 4, 2, 0, Math.PI * 2); ctx.fill();
    // râu
    ctx.strokeStyle = '#ffd54f'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(hx + 44, hy + 4); ctx.quadraticCurveTo(hx + 70, hy + 18, hx + 62, hy + 40); ctx.stroke();
    // cánh
    const flap = Math.sin(t * 4) * 0.25;
    for (const dir of [-1, 1]) {
      ctx.save();
      ctx.translate(cx - 30 + dir * 60, cy - 30);
      ctx.rotate(dir * (-0.5 - flap * 0.4));
      ctx.fillStyle = 'rgba(46,174,95,0.85)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(dir * 90, -70, dir * 160, -10);
      ctx.quadraticCurveTo(dir * 100, 10, dir * 40, 26);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2; ctx.stroke();
      ctx.restore();
    }
    // đuôi
    ctx.strokeStyle = bodyG; ctx.lineWidth = 16;
    ctx.beginPath();
    ctx.moveTo(cx - 300, cy + 60);
    ctx.quadraticCurveTo(cx - 380, cy + 90 + sway, cx - 430, cy + 40 - sway);
    ctx.stroke();
    ctx.fillStyle = '#ffd54f';
    ctx.beginPath();
    ctx.moveTo(cx - 436, cy + 34 - sway); ctx.lineTo(cx - 462, cy + 44 - sway); ctx.lineTo(cx - 432, cy + 56 - sway);
    ctx.closePath(); ctx.fill();
    // chữ hiệu ứng
    ctx.font = 'italic 900 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(0,0,0,0.8)';
    ctx.strokeText('SHENRON — XUẤT HIỆN!', cx, H * 0.14);
    ctx.fillStyle = '#a5ffb0';
    ctx.fillText('SHENRON — XUẤT HIỆN!', cx, H * 0.14);
    ctx.restore();
  },

  _reticle(ctx, fx) {
    const p = fx.pointer;
    if (!p) return;
    ctx.save();
    ctx.strokeStyle = 'rgba(255,160,230,0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(p.x, p.y, 26, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(p.x - 38, p.y); ctx.lineTo(p.x - 14, p.y);
    ctx.moveTo(p.x + 14, p.y); ctx.lineTo(p.x + 38, p.y);
    ctx.moveTo(p.x, p.y - 38); ctx.lineTo(p.x, p.y - 14);
    ctx.moveTo(p.x, p.y + 14); ctx.lineTo(p.x, p.y + 38);
    ctx.stroke();
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffb3e6';
    ctx.fillText('CHỌN ĐIỂM THẢ BOM!', p.x, p.y - 44);
    ctx.restore();
  },
};
