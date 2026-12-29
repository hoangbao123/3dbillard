# Bida 3D

Game bida pool 8, 9, 10 bi chạy trong trình duyệt, dựng bằng three.js, với bộ mô phỏng vật lý tự viết: cule, trô, áp phê, massé, nhảy bi, throw, squirt, rung hàm lỗ.

## Chạy

Không cần cài gì. Mở `index.html`, hoặc chạy một máy chủ tĩnh:

```bash
python3 -m http.server 8000
```

rồi vào http://localhost:8000. Thư viện three.js đã nằm sẵn trong `vendor/`; chỉ phông chữ tải từ Google Fonts, không có mạng thì dùng phông hệ thống.

## Có gì

- Chơi nhanh với máy nhiều trình độ hoặc hai người cùng máy; bàn 7, 8, 9 ft; ba cỡ miệng lỗ; ba loại nỉ.
- Giải đấu loại trực tiếp, xu và kinh nghiệm, thành tựu, cửa hàng cơ có thông số ảnh hưởng thật tới cú đánh.
- 26 bài luyện tập chấm sao và bàn tự do xếp bi tuỳ ý.
- Góc nhìn thứ nhất, thứ ba, trên cao, tự do. Xem lại cú đánh ở tốc độ chậm.
- Thanh lực ghi km/h và quãng lăn, ví dụ "≈ 1,9 lượt bàn": bi cái đặt ở vạch đầu bàn, chạy dọc bàn không vướng gì thì lăn được mấy chiều dài bàn. Số này chạy từ lõi vật lý với đúng lực, xoáy, độ nâng, cơ, nỉ và băng đang dùng.
- Máy đánh có nhịp riêng theo tên và theo cú: bi dễ thì đánh nhanh, cú khó, kick, cú thủ và bi quyết định thì nghĩ lâu hơn, đôi lúc xoa lơ hoặc ngắm lại; mỗi lượt không quá 7 giây.
- Cài đặt "Tay thật" (mặc định tắt): mỗi cú của người chơi lệch ngẫu nhiên theo phân phối chuẩn, khoảng ±2% lực và ±0,1° hướng, tăng tới ±3% và ±0,15° khi đánh hết sức, cắt ở 2,5 lần. Máy và Cú mẫu không lệch; Đánh lại, Xem lại dùng đúng cú đã đánh.
- Sao lưu hồ sơ thành một mã chép được (Cài đặt → Sao lưu), khôi phục trên máy khác. Khôi phục sẽ bỏ ván đang dở trên máy đó.

## Điều khiển

| Việc | Cách làm |
|---|---|
| Xoay cơ | Kéo ngang trên bàn, hoặc mũi tên trái/phải để chỉnh tinh |
| Lực | Kéo vạch lực hoặc mũi tên lên/xuống, rồi bấm Đánh. Kiểu Kéo và thả: kéo ra xa là mạnh, thả là đánh, đưa tay về gần chỗ cũ để huỷ |
| Đẩy cơ thật | Giữ phím cách (hoặc chuột phải), kéo chuột lùi rồi đẩy tới |
| Điểm chạm | Kéo chấm trên hình bi cái, hoặc WASD. Trên: cule, dưới: trô, hai bên: áp phê |
| Nâng cơ | Q / E |
| Góc nhìn | 1, 2, 3, 4 hoặc V |
| Nhìn toàn bàn từ trên | Giữ T, hoặc giữ nút Toàn bàn; thả ra về góc cũ |
| Xoa lơ | C |

## Mã nguồn

| File | Vai trò |
|---|---|
| `js/table.js` | Hình học bàn dùng chung |
| `js/physics.js` | Mô phỏng vật lý, không phụ thuộc trình duyệt |
| `js/rules.js` | Luật 8, 9, 10 bi theo WPA |
| `js/ai.js` | Máy đánh, chọn cú bằng chính bộ mô phỏng |
| `js/drills.js`, `js/career.js` | Bài luyện tập; giải đấu, thưởng, cửa hàng |
| `js/scene.js`, `js/audio.js` | Cảnh 3D và âm thanh tổng hợp |
| `js/ui.js`, `js/main.js` | Giao diện và vòng lặp game |

`CONTRACT.md` mô tả API giữa các module.

## Kiểm thử

```bash
for t in physics rules career drills ai theory; do node test/$t.test.js || break; done
```

`node test/e2e.js` chơi thử trên Chromium, cần Playwright.
