# Lớp hình (art layer): tài liệu cho hoạ sĩ

Từ Phase 1B mọi hình trong game là ảnh ở `public/art/`, dựng từ `art-src/` bằng `npm run anh`. Mọi chỗ trong game
lấy hình qua **một cửa duy nhất** là `Art` trong `registry.ts`, theo các giao diện trong `types.ts`.
Đổi hình thì **không cần sửa luật chơi hay cảnh trận**.

## Quy tắc chung

- **Góc nhìn:** 3/4 từ trên xuống, ánh sáng từ trên trái. Không viền đen dày. Chuẩn đầy đủ: `Quy_Chuan_Hinh_Thap.md` ở thư mục kế hoạch.
- **Bảng màu:** giáp cát `#C7A990`, sáng `#EAD1B9`, tối `#9C7C62`, thép `#37302B`, đèn hổ phách `#FFB347`, laser `#2BF5A6`,
  băng `#7FE4FF`. **Địch thép tối, mắt đỏ; phe ta không dùng đỏ.** Mặt đường sáng hơn địch khoảng 3:1.
- **Bóng đen 40 px:** tô đen toàn bộ một nhân vật, thu về cao 40 px, vẫn phải nhận ra là ai.
- **Robot vỡ ra thành mảnh, không có máu.** Không có bia rượu, không có quán xá.
- **Không bao giờ vẽ chữ vào ảnh.** Chữ (tên, số, nhãn "TRẠM 84") do game vẽ để còn dịch và đổi được.
  Ngoại lệ duy nhất: số hiệu sơn trên thân tàu, nếu chỉ là trang trí.
- Hình tự vẽ. Không lấy, không đồ lại, không "lấy cảm hứng sát" từ Kingdom Rush hay game nào khác.

## Kích thước và gốc toạ độ

Đơn vị là **điểm trên bản đồ**; bản đồ rộng 800 × 450 điểm. Xuất ảnh ở **gấp đôi** (2×) để nét trên
điện thoại màn hình dày điểm; game tự thu nhỏ.

- **Gốc (0,0) của nhân vật và tháp là điểm chạm đất ở giữa chân/đế.** Hình mọc lên phía y âm.
- Số đo từng loại nằm ở `src/data/art.json` (đọc qua `Art.unit(id)` và `Art.towerSpec(type)`):

| Mục | Ý nghĩa |
|---|---|
| `height` | chiều cao hình, điểm (x2 khi xuất ảnh) |
| `hpBarY` | thanh máu đặt ở y này |
| `hitRadius` | bán kính chạm để kéo hero |
| `attack.duration` | độ dài đòn đánh, giây |
| `attack.impact` | giây từ đầu đòn tới khoảnh khắc trúng; game chờ đúng chừng đó mới nháy địch |
| `aimY`, `aimSquash` | tâm xoay nòng của tháp; nén dọc khi tính góc nhắm |
| `slot` | elip bãi đáp và bán kính chạm |

Đổi độ dài hoạt hình thì **sửa `art.json`**, không sửa mã trận.

## Cần vẽ những gì (theo id)

| Id | Loại | Hoạt hình tối thiểu |
|---|---|---|
| `hero.an`, `hero.vy`, `hero.bao` | ActorArt | đứng thở (2–4 khung), đi (6–8), đánh (4–6, đúng `impact`), trúng đòn (nháy), lạnh (tô xanh, game tự làm được) |
| `soldier`, `para` | ActorArt | như trên, đơn giản hơn; `para` thêm dù khi rơi |
| `enemy.bogi`, `enemy.chuotmay`, `enemy.xeui` | ActorArt | đi, đánh khi bị chặn, trúng đòn |
| `enemy.*` (chết) | FxArt | vỡ ra 0,6–1 giây, mảnh rơi |
| `machinegun`, `drone`, `barrack`, `frozen`, `lasergun` | TowerArt, cấp 1 tới 3 và hai dạng cấp 4 (`4a`, `4b` trong `cat.json`) | rơi xuống, nghỉ, bắn (đầu 4 hướng cho Súng Máy và Frozen; drone bay thả bom; Barrack mở cửa), nâng cấp, bán |
| `saltflat`, `canal`, `turbine`, `factory` | MapArt | nền, đường (game vẽ theo dữ liệu đường đi, hoặc ảnh nền khớp toạ độ), lớp phủ trên cùng, đèn trạm khi thắng, xà lan (màn 2) |
| biểu tượng | Container | `gold lives star star.empty drop wave lock upgrade sell rally pause check skip`, khung 40×40 |
| chân dung | Container | khung vát góc 64×64, viền màu của hero |

Nhân vật quay trái/phải bằng lật ngang; chỉ cần vẽ hướng phải.

## Thay một hình

1. Đặt ảnh gốc vào `art-src/`, ghi khung cắt ở `tools/anh/cat.json`, chạy `npm run anh -- <phần>`.
2. Món mới thì viết lớp theo giao diện trong `types.ts` rồi trỏ id trong `registry.ts`.
3. Mở `npm run dev` rồi `/preview-art.html` để xem, sau đó vào trận.

## Ảnh nạp theo cảnh
Mỗi cảnh chỉ nạp tấm ảnh nó cần (`src/app/needs.ts`), rời cảnh thì bỏ. Thêm địch, tháp, hero hay thẻ dạy mới: khai tấm ảnh trong `registry.ts` (`BREAK`, `TOWER_SHEET`, `FRAMED`) và `CARDS` của `needs.ts`, rồi chạy `npm run thu-nen`. Thiếu tấm thì game vẽ hình tạm và báo lỗi trong bảng điều khiển.
