# Goku Chibi: Đại Chiến Ngọc Rồng

Trò chơi web 2D đi ải đánh boss phong cách **chibi/dễ thương**, thuần
**HTML5 Canvas + CSS3 + Vanilla JavaScript** — không CDN, không framework,
chạy offline và deploy được ngay lên **GitHub Pages**.

## Cách chạy

```bash
# Cách 1: mở trực tiếp
#   Double-click index.html (game chạy, nhưng service worker chỉ hoạt động qua http)

# Cách 2: server tĩnh (khuyến nghị, để PWA offline hoạt động)
npx serve .
# hoặc
python -m http.server 8000
```

Mở `http://localhost:8000` trên trình duyệt.

## Deploy GitHub Pages

1. Push repo lên GitHub.
2. Settings → Pages → chọn branch `main`, thư mục `/ (root)`.
3. Game chạy tại `https://<user>.github.io/<repo>/` — service worker sẽ cache
toàn bộ game shell nên chơi được cả offline sau lần load đầu.

## Điều khiển

| Hành động | PC | Touch |
|---|---|---|
| Di chuyển | `A`/`D` hoặc `←`/`→` | nút ◀ ▶ |
| Nhảy / giữ để bay (Cân Đẩu Vân, tốn Ki) | `W`/`Space`/`↑` | nút ⤒ |
| Combo cận chiến 3 đòn | `J`/`Z` | 👊 |
| Kamehameha (nhấn nhanh = nhỏ, giữ = lớn, tốn Ki) | `K`/`X` | 🌀 |
| Biến hình Super Saiyan (cần đầy Ki) | `L`/`C` | ★ |
| Âm thanh / Chơi lại | `M` / `R` | nút HUD |

## Cấu trúc

```
index.html          — canvas + HUD + touch UI + overlays
css/style.css       — giao diện, HUD, nút ảo responsive
js/audio.js         — SFX tổng hợp bằng Web Audio API (không file âm thanh)
js/assets.js        — load sprite PNG + fallback nhân vật chibi vẽ Canvas
js/entities.js      — Player, Minion, Boss (Frieza/Cell/Buu), Projectile, Particle
js/game.js          — game loop (rAF + deltaTime clamp 0.05), stage manager, parallax bg
assets/img/         — sprite PNG trong suốt (đã cắt sẵn)
assets/bg/          — (tùy chọn) bg-stage1/2/3.png làm nền parallax thay nền vẽ tay
manifest.json       — PWA manifest
service-worker.js   — cache offline
 tools/slice-sprites.py — script Python (Pillow) cắt character-sheet.png thành sprite
 tools/slice-sprites.js  — bản Node/pngjs tham khảo (tùy chọn)
 tools/smoke-test.js    — headless test (stub DOM) kiểm tra không lỗi runtime
```

## Sprite & character-sheet.png

7 sprite đã được cắt sẵn từ `character-sheet.png` và nằm trong `assets/img/`:
`goku-base.png`, `goku-ssj.png`, `saibaman.png`, `rr-robot.png`,
`boss-frieza.png`, `boss-cell.png`, `boss-buu.png` — PNG nền trong suốt.

Game dùng sprite thật khi file tồn tại; nếu thiếu, `assets.js` tự vẽ
nhân vật chibi bằng Canvas nên game vẫn chạy được.

### Cắt lại sprite (nếu sheet thay đổi)

```bash
pip install pillow numpy        # 1 lần
python tools/slice_sprites.py   # cat + xoa nen + loai nhan ten, ra assets/img/*.png
```

`tools/slice_sprites.py` chứa sẵn bounding-box từng nhân vật (đã đo từ
connected-component analysis của sheet 1344×756) — chỉnh mảng `CELLS`
nếu layout sheet đổi.

### Kiểm tra nhanh không cần trình duyệt

```bash
node tools/smoke-test.js   # stub DOM, chạy ~90s game + cả 3 trận boss
```

## Gameplay

- **3 ải**: Đảo Quy Lão (Saibaman → Frieza bắn Death Beam tím có báo trước),
  Đồng bằng Đá (RR Robot + Saibaman → Cell lao tới & chưởng xanh),
  Hành tinh Namek (quái tổng hợp → Majin Buu ném kẹo & dậm sóng xung kích).
- **Ki**: bay lượn tốn Ki, Kamehameha tốn Ki; đầy Ki → biến hình SSJ
  (nhanh hơn, sát thương ×1.8, Ki hồi nhanh hơn, hào quang vàng).
- Parallax background vẽ bằng Canvas riêng cho từng ải, screen shake,
  hitstop, damage numbers, particles, nhạc/SFX arcade tổng hợp realtime.

## Chế độ 2: Thủ thành West City (tower defense dọc)

Bấm **🧱 THỦ THÀNH** ở màn hình chính. Quái (Saibaman / bản infected /
RR Robot / Boss Frieza-Cell-Buu mỗi 5 wave) ùa từ phải sang, leo chồng
thành núi trên heightmap cột và breach tường (HP 20). Goku trên đỉnh
tường tự bắn Ki Blast ưu tiên con cao nhất; Kamehameha tia xuyên núi
tự động theo hồi chiêu; Spirit Bomb chọn điểm thả AoE. Nâng cấp:
Wall (+2.5m), Goku (Base→SSJ→SSJ2→SSJ3→SSJ God), Kamehameha,
Z-Fighters (Krillin/Vegeta), Spirit Bomb. Lưu tiến trình tại
`localStorage["goku_wall_defense_save_v1"]`.

Code tách riêng: `js/wall-defense/` (config, audio, assets, physics,
renderer, game, ui) + `css/wall-defense.css` (prefix `.wd-`).

```bash
node test/wall-defense-smoke.js   # test physics heightmap, breach, kinh tế, Ki/s
```
