# Hướng dẫn chụp ảnh minh chứng (`evidence/`) – Ex06

Môi trường CLI không tự chụp được ảnh màn hình thực tế từ IDE/terminal/trình duyệt của sinh viên, và theo nguyên tắc trung thực **không tạo file PNG giả**. Sinh viên vui lòng thực hiện các bước bên dưới trên máy của mình và lưu đủ 5 ảnh chụp thật vào thư mục `evidence/` với đúng tên file.

## Danh sách 5 ảnh cần bổ sung

| Tên file | Nội dung cần chụp | Cách tái hiện |
|---|---|---|
| `evidence/01-project-structure.png` | Cây thư mục dự án `ex06/app` gồm `server/`, `src/`, `docs/`, `evidence/`, `ai-log.md`, `package.json` | Mở thư mục `ex06/app` trong IDE (Explorer bên trái) hoặc chạy `tree /F` (trừ `node_modules`) trong terminal rồi chụp ảnh. |
| `evidence/02-booking-before.png` | Trạng thái booking **trước khi đổi giờ** trên giao diện (`http://localhost:5190` → tab **Lịch của tôi**) và/hoặc kết quả `npm run show:bookings` trước khi đổi giờ | 1. Xóa `server/data.db` cũ (nếu có) để reset dữ liệu sạch.<br>2. Chạy `npm run server` (Terminal 1) và `npm run dev` (Terminal 2).<br>3. Tạo hoặc chọn booking mẫu (ví dụ `id = 1` hoặc tạo mới `Phòng Sen`, `2026-12-16`, `09:00–10:00`).<br>4. Chạy `npm run show:bookings` và chụp ảnh (hiển thị `cancelled_at = null`). |
| `evidence/03-booking-after.png` | Trạng thái **sau khi đổi giờ thành công** và **trường hợp trùng giờ** trên `npm run show:bookings` (và giao diện) | 1. Trên giao diện (hoặc API `PATCH /api/bookings/<id>/reschedule`), đổi booking sang `11:00–12:00`.<br>2. Chạy `npm run show:bookings`: chụp rõ dòng cũ vẫn còn với giờ cũ + `cancelled_at` khác `null`, và dòng mới có giờ `11:00–12:00` + `cancelled_at = null` (tổng số dòng tăng 1).<br>3. Thử đổi sang khung giờ đã có người đặt → chụp thông báo lỗi `Phòng đã có người đặt trong giờ này` và bảng `show:bookings` chứng minh booking cũ vẫn có `cancelled_at = null`. |
| `evidence/04-backend-implementation.png` | Mã nguồn hàm `rescheduleBooking` trong `server/index.js` | Mở `server/index.js` tại hàm `rescheduleBooking`, chụp rõ khối `BEGIN IMMEDIATE`, kiểm tra `existing` & `clash`, `UPDATE bookings SET cancelled_at = ?`, `INSERT INTO bookings`, `COMMIT`, và `ROLLBACK` trong `catch`. |
| `evidence/05-test-success.png` | Kết quả chạy toàn bộ automated tests `npm test` | Chạy lệnh `npm test` trong thư mục `ex06/app` và chụp kết quả hiển thị đầy đủ 6/6 test PASS (`# tests 6`, `# pass 6`, `# fail 0`), bao gồm cả bài test rollback transaction. |

## Kiểm tra nhanh trước khi commit

Đảm bảo thư mục `evidence/` có đủ cấu trúc:

```text
evidence/
├── 01-project-structure.png
├── 02-booking-before.png
├── 03-booking-after.png
├── 04-backend-implementation.png
├── 05-test-success.png
└── README.md
```

