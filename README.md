# Colony Space (mã nguồn)

Kế hoạch chuẩn: `Master_Plan_Colony_Space.md` (để ở thư mục kế hoạch, ngoài kho này).

Bản chơi thử: https://dangmizz.github.io/colony-space/

## Lệnh

| Lệnh | Việc |
|---|---|
| `npm run dev` | Chạy bản phát triển (không có chế độ offline) |
| `npm run build` | Kiểm kiểu rồi đóng gói vào `dist/`, sinh `sw.js` để chơi khi tắt mạng |
| `npm run preview` | Phục vụ `dist/` ở cổng 4173, mở cho cả mạng LAN |
| `npm run sim` | Năm bộ chạy song song: máy chơi thử 20 màn; từng cơ chế màn 5–20; bảng sát thương cấp 4; kiểm tất định, lưu giữa trận, bản lưu cũ, tuyệt chiêu, vật phẩm, nâng cấp; thử thách, Vô Tận, nhật ký, thành tựu |
| `npm run can-bang` | Đo cân bằng màn 5–20 bằng đội hình ngẫu nhiên: `-- [số đội] [các màn] [độ khó 0–3]` |
| `npm run can-thu` | Dò độ khó thử thách rồi ghi vào `modes.json`: `-- <số đội> <màn,...> <red\|ration>`; `-- vo-tan <số đội>` chỉ in |
| `npx tsx tools/ve/nhat-ky.ts` | Chọn lại chỗ giấu mảnh nhật ký, không đè đường hay ô tháp |
| `npm run offline-check` | Mở game trong Edge chạy ngầm, ngắt mạng, tải lại, vào trận (cần `preview` đang chạy) |
| `node tools/thu-tai-loi.mjs [sw\|dai\|cu]` | Máy chủ cố tình trả lỗi 503: game phải tự tải lại và vẫn chơi được khi tắt mạng (`cu` là cách cũ, phải không đạt) |
| `npx tsx tools/can-man.ts 40 5,6` | Dò máu địch cho tỉ lệ thắng khớp mốc; thêm `do` ở cuối thì chỉ đo |
| `npx tsx tools/ve/duong-cong.ts 5` | Sinh đường cong, ô tháp, cơ chế màn 5–20; sau đó chạy `npm run anh -- nen_man5` |
| `node tools/chup-man.mjs <thư mục>` | Chụp giữa trận từng màn để soát bằng mắt (cần `preview`) |
| `npm run thu-nen` | Độ nét không tự tụt, bộ nhớ ảnh từng màn dưới 150 MB, đủ ảnh cho mọi địch, tắt tiếng khi rời game, lưu hỏng, ảnh tải hụt (cần `preview` đang chạy, khoảng 75 giây, chạy lúc máy rảnh) |
| `npm run thu-cap-nhat` | Ra bản mới khi game đang mở: chỉ tải tệp đổi, bấm Cập nhật mới đổi bản (cần `dist/` đã build) |
| `node tools/thu-cuon.mjs` | Giả lập game đã cài trên iPhone cầm dọc: vuốt không cuộn trang, chạm vẫn đúng chỗ (cần `preview` đang chạy) |
| `npm run anh` | Dựng lại mọi ảnh game từ `art-src/` (tách nền, cắt lớp, lớp đèn, đóng atlas) vào `public/art/`, khoảng 15 giây. Làm riêng một phần: `npm run anh -- nen` (hoặc `sungmay`, `drone`, `nguoi`, `bieu_tuong`…). Đổi đường hay ô tháp thì chạy `npm run anh -- nen_man1` (tới `nen_man4`). Cần Python với Pillow, numpy, scipy |
| `npx tsx tools/ve/man-4.ts [màn,...]` | Sinh lại tệp màn 13–20 từ bản thiết kế gọn. Sửa màn ở đây, không sửa tay tệp màn |
| `node tools/do-khung-hinh.mjs <thư mục ảnh>` | Đo số khung hình và chụp các trạng thái của màn thử 1A (cần `preview` đang chạy) |
| `node tools/chup-luong.mjs <thư mục ảnh> <phần>` | Chụp cả luồng trong Edge chạy ngầm. Phần: `luong`, `man1`, `ketqua`, `man2`, `man3`, `man4`, `cap4` (cấp 4, tuyệt chiêu, vật phẩm), `bang` (nâng cấp, chuẩn bị, sổ tay), `banluu` (mở trận lưu Phase 1), `bang5`, `tran5`, `tran5b` (thử thách, Vô Tận, trợ năng; `CHU=1` bật chữ lớn), `drone` (từng khung lúc cả đội drone bay), `do` (đo khung hình trong trận đông địch, chạy một mình). `RONG`, `CAO`, `TAITHO` đổi cỡ màn hình và lề tai thỏ (iPhone: 852, 393, 59). Mỗi phần dưới 100 giây, cần `preview` đang chạy |

**Trình sửa màn:** mở `/trinh-sua-man.html`. Kéo điểm đường và bãi đáp, xếp đợt địch, bấm "Máy chơi thử" hoặc "Chơi thử". Bản đang sửa nằm trong trình duyệt, không ghi vào tiến trình chơi.

## Cấu trúc

- `src/data/*.json`: mọi con số (tháp, địch, hero, luật, màn). Không viết cứng số trong mã.
- `src/core/`: lõi mô phỏng 30 nhịp/giây, không đụng DOM hay PixiJS, chạy được trong Node.
- `src/app/perf.ts`: đo khung hình trong trận trên máy thật, bật ở Cài đặt → Đo máy.
- `src/save/`: bản lưu có phiên bản, hai bản A/B có mã kiểm, mã xuất/nhập. `backup.ts`: tự chép sau trận, lưu ra tệp, cứu bản lưu, nhảy màn.
- `src/core/modes.ts`, `src/data/modes.json`: thử thách và Vô Tận. `src/save/progress.ts`: thành tựu.
- `src/app/`: các cảnh (mở máy `title.ts`, truyện tranh `comic.ts`, bản đồ Việt Nam `worldmap.ts` (số liệu ở `src/data/map.json`), trận `battle.ts`, cơ chế bản đồ màn 5–20 `mapfx.ts`, thẻ dạy động `lessons.ts`, bảng nâng cấp, chuẩn bị và sổ tay `sheets.ts`), lớp phủ thẻ và thoại `overlay.ts`, chạm. Cầm dọc thì tự xoay khung 90°.
- `src/art/`: lớp hình. Mọi hình lấy qua `Art` trong `registry.ts`; số đo hoạt hình ở `src/data/art.json`. Tài liệu cho hoạ sĩ: `src/art/README.md`. Xem tất cả hình: `npm run dev` rồi mở `/preview-art.html`.
- `src/art/sprite/`: hình bằng ảnh. `atlas.ts` đọc ảnh, `tower.ts` Súng Máy và Frozen, `pads.ts` Drone và Barrack, `trooper.ts` An, Vy, lính (mảnh rời ghép khớp), `bogi.ts` và `robots.ts` địch, `maps.ts` bản đồ, `fx.ts` hiệu ứng có trần số hạt. `Art.load()` nạp hết trước màn mở máy.
- `src/phong.css`: phông Chakra Petch và Be Vietnam Pro đóng gói sẵn.
- `thu-1a.html`, `src/app/thu1a.ts`: màn thử 1A, giữ để đối chiếu; chỉ mở được khi chạy `npm run dev`, không lên bản công khai.
- `tools/anh/`: quy trình ảnh. Số đo cắt ở `cat.json`, đường đi của góc nền ở `thu1a.json`; `soi.py` ghép bảng soi.
- `src/audio/`: tiếng trong trận tổng hợp bằng Web Audio, không có tệp. Nhạc nền là chín bản AAC ở `public/nhac`, phát và lặp ở `music.ts`; thay bản nào thì sửa luôn mốc lặp của bản đó.
- `src/data/story.json`, `tutorial.json`: thoại, truyện tranh, hai cái kết, mẹo và thẻ dạy.
- `tools/`: mô phỏng và kiểm tra offline.
