# Lớp hình (art layer): tài liệu cho hoạ sĩ

Hình trong game hôm nay vẽ bằng mã (PixiJS Graphics). Mọi chỗ trong game lấy hình qua **một cửa duy nhất**
là `Art` trong `registry.ts`. Muốn thay bằng ảnh vẽ tay thì làm bộ hình mới theo đúng các giao diện trong
`types.ts`, đăng ký vào `registry.ts`, và **không cần sửa luật chơi hay cảnh trận**.

## Quy tắc chung

- **Góc nhìn:** 3/4 từ trên xuống, ánh sáng từ trên trái. Nét viền dày màu mực `#1b2430`.
- **Bảng màu:** cát `#e9c083`, nước mặn `#2fa7a0`, giáp `#f3f6f4`, cam phe ta `#f0562b`, robot tím `#7d3a63`,
  sinh học `#9ccc2e`. **Phe ta trắng và cam; địch không bao giờ dùng hai màu đó.**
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
| `muzzle` | đầu nòng so với gốc (hướng phải) |
| `aimY`, `aimSquash` | tâm xoay nòng của tháp; nén dọc khi tính góc nhắm |
| `slot` | elip bãi đáp và bán kính chạm |

Đổi độ dài hoạt hình thì **sửa `art.json`**, không sửa mã trận.

## Cần vẽ những gì (theo id)

| Id | Loại | Hoạt hình tối thiểu |
|---|---|---|
| `hero.an`, `hero.vy` | ActorArt | đứng thở (2–4 khung), đi (6–8), đánh (4–6, đúng `impact`), trúng đòn (nháy), lạnh (tô xanh, game tự làm được) |
| `soldier`, `para` | ActorArt | như trên, đơn giản hơn; `para` thêm dù khi rơi |
| `enemy.bogi`, `enemy.chuotmay`, `enemy.xeui` | ActorArt | đi, đánh khi bị chặn, trúng đòn |
| `enemy.*` (chết) | FxArt | vỡ ra 0,6–1 giây, mảnh rơi |
| `machinegun`, `cannon`, `barrack`, `frozen` | TowerArt, cấp 1 và 2 | nòng xoay theo góc (`aim`), bắn (giật nòng, lửa đầu nòng), nghỉ |
| `saltflat`, `canal` | MapArt | nền, đường (game vẽ theo dữ liệu đường đi, hoặc ảnh nền khớp toạ độ), lớp phủ trên cùng, đèn trạm khi thắng, xà lan (màn 2) |
| biểu tượng | Container | `gold lives star star.empty drop wave lock upgrade sell rally pause check skip`, khung 40×40 |
| chân dung | Container | tròn, 64×64, có vòng màu |

Nhân vật quay trái/phải bằng lật ngang; chỉ cần vẽ hướng phải.

## Thay một hình

1. Viết lớp mới theo giao diện trong `types.ts` (ví dụ `AnSprite implements ActorArt` đọc ảnh từ `public/art/`).
2. Trong `registry.ts`, trỏ id đó sang lớp mới.
3. Mở `npm run dev` rồi `/preview-art.html` để xem cạnh hình cũ, rồi vào trận.

Id nào chưa có hình thì registry trả hình giữ chỗ (khối màu có tên), game vẫn chạy.
