#!/usr/bin/env node
// tools/slice-sprites.js
// Cắt character-sheet.png thành các sprite riêng trong assets/img/.
//
// Cài dependency (1 lần):   npm install pngjs
// Chạy:                     node tools/slice-sprites.js
//
// MẶC ĐỊNH sheet được chia lưới GRID_COLS x GRID_ROWS ô bằng nhau.
// Nếu layout sheet của bạn khác, chỉnh GRID_COLS / GRID_ROWS / ORDER bên dưới
// rồi chạy lại. Script tự trim khoảng trong suốt và xuất PNG từng nhân vật.
// Game sẽ tự dùng các file PNG này; nếu thiếu, nó fallback sang nhân vật
// chibi vẽ bằng Canvas nên game vẫn chạy bình thường.

const fs = require('fs');
const path = require('path');

let PNG;
try {
  PNG = require('pngjs').PNG;
} catch (e) {
  console.error('Thiếu thư viện pngjs. Chạy: npm install pngjs');
  process.exit(1);
}

// ====== CHỈNH SỬA THEO SHEET CỦA BẠN ======
const SHEET = path.join(__dirname, '..', 'assets', 'img', 'character-sheet.png');
const OUT_DIR = path.join(__dirname, '..', 'assets', 'img');

// Sheet 1344x756. Ví dụ 4 cột x 2 hàng = 8 ô; nếu sheet có 7 nhân vật
// xếp 4x2 (ô cuối để trống) thì dùng cấu hình này:
const GRID_COLS = 4;
const GRID_ROWS = 2;

// Thứ tự ô theo hàng (trái → phải, trên → dưới). Ô nào không có thì để null.
const ORDER = [
  'goku-base', 'goku-ssj', 'saibaman', 'rr-robot',
  'boss-frieza', 'boss-cell', 'boss-buu', null,
];
// ==========================================

function trim(png) {
  let minX = png.width, minY = png.height, maxX = -1, maxY = -1;
  for (let y = 0; y < png.height; y++) {
    for (let x = 0; x < png.width; x++) {
      const a = png.data[(y * png.width + x) * 4 + 3];
      if (a > 10) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return null;
  const w = maxX - minX + 1, h = maxY - minY + 1;
  const out = new PNG({ width: w, height: h });
  PNG.bitblt(png, out, minX, minY, w, h, 0, 0);
  return out;
}

fs.readFile(SHEET, (err, buf) => {
  if (err) { console.error('Không đọc được sheet:', err.message); process.exit(1); }
  const sheet = PNG.sync.read(buf);
  const cellW = Math.floor(sheet.width / GRID_COLS);
  const cellH = Math.floor(sheet.height / GRID_ROWS);
  console.log(`Sheet ${sheet.width}x${sheet.height} → ô ${cellW}x${cellH}`);

  ORDER.forEach((name, i) => {
    if (!name) return;
    const col = i % GRID_COLS, row = Math.floor(i / GRID_COLS);
    const cell = new PNG({ width: cellW, height: cellH });
    PNG.bitblt(sheet, cell, col * cellW, row * cellH, cellW, cellH, 0, 0);
    const trimmed = trim(cell);
    if (!trimmed) { console.warn(`Ô ${i} (${name}) trống — bỏ qua`); return; }
    const file = path.join(OUT_DIR, name + '.png');
    fs.writeFileSync(file, PNG.sync.write(trimmed));
    console.log(`✔ ${name}.png  (${trimmed.width}x${trimmed.height})`);
  });
  console.log('Xong! Mở game để dùng sprite mới.');
});
