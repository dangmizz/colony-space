# Đổ Bộ 84 (mã nguồn)

Kế hoạch chuẩn: `Master_Plan_Do_Bo_84.md` (để ở thư mục kế hoạch, ngoài kho này).

Bản chơi thử: https://dangmizz.github.io/do-bo-84/

## Lệnh

| Lệnh | Việc |
|---|---|
| `npm run dev` | Chạy bản phát triển (không có chế độ offline) |
| `npm run build` | Kiểm kiểu rồi đóng gói vào `dist/`, sinh `sw.js` để chơi khi tắt mạng |
| `npm run preview` | Phục vụ `dist/` ở cổng 4173, mở cho cả mạng LAN |
| `npm run sim` | Máy chơi thử màn 1 với 5 đội hình, kiểm tất định, lưu giữa trận, mã lưu |
| `npm run offline-check` | Mở game trong Edge chạy ngầm, ngắt mạng, tải lại, vào trận (cần `preview` đang chạy) |
| `npm run anh` | Dựng lại mọi ảnh game từ `art-src/` (tách nền, cắt lớp, lớp đèn, đóng atlas) vào `public/art/`, khoảng 15 giây. Làm riêng một phần: `npm run anh -- nen` (hoặc `sungmay`, `drone`, `nguoi`, `bieu_tuong`…). Đổi đường hay ô tháp thì chạy `npm run anh -- nen_man`. Cần Python với Pillow, numpy, scipy |
| `node tools/do-khung-hinh.mjs <thư mục ảnh>` | Đo số khung hình và chụp các trạng thái của màn thử 1A (cần `preview` đang chạy) |
| `node tools/chup-luong.mjs <thư mục ảnh> <phần>` | Chụp cả luồng trong Edge chạy ngầm. Phần: `luong`, `man1`, `ketqua`, `man2`, `banluu` (mở trận lưu Phase 1), `do` (đo khung hình trong trận đông địch). Mỗi phần dưới 100 giây, cần `preview` đang chạy |

## Cấu trúc

- `src/data/*.json`: mọi con số (tháp, địch, hero, luật, màn). Không viết cứng số trong mã.
- `src/core/`: lõi mô phỏng 30 nhịp/giây, không đụng DOM hay PixiJS, chạy được trong Node.
- `src/save/`: bản lưu có phiên bản, hai bản A/B có mã kiểm, mã xuất/nhập.
- `src/app/`: các cảnh (mở máy `title.ts`, truyện tranh `comic.ts`, bản đồ vùng `worldmap.ts`, trận `battle.ts`), lớp phủ thẻ và thoại `overlay.ts`, chạm. Cầm dọc thì tự xoay khung 90°.
- `src/art/`: lớp hình. Mọi hình lấy qua `Art` trong `registry.ts`; số đo hoạt hình ở `src/data/art.json`. Tài liệu cho hoạ sĩ: `src/art/README.md`. Xem tất cả hình: `npm run dev` rồi mở `/preview-art.html`.
- `src/art/sprite/`: hình bằng ảnh. `atlas.ts` đọc ảnh, `tower.ts` Súng Máy và Frozen, `pads.ts` Drone và Barrack, `trooper.ts` An, Vy, lính (mảnh rời ghép khớp), `bogi.ts` và `robots.ts` địch, `maps.ts` bản đồ, `fx.ts` hiệu ứng có trần số hạt. `Art.load()` nạp hết trước màn mở máy.
- `src/phong.css`: phông Chakra Petch và Be Vietnam Pro đóng gói sẵn.
- `thu-1a.html`, `src/app/thu1a.ts`: màn thử 1A, giữ để đối chiếu.
- `tools/anh/`: quy trình ảnh. Số đo cắt ở `cat.json`, đường đi của góc nền ở `thu1a.json`; `soi.py` ghép bảng soi.
- `src/audio/`: âm thanh và nhạc tổng hợp bằng Web Audio, không có tệp tiếng.
- `src/data/story.json`, `tutorial.json`: thoại, truyện tranh, mẹo hướng dẫn.
- `tools/`: mô phỏng và kiểm tra offline.
