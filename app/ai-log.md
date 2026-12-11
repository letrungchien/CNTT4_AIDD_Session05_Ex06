# Nhật ký sử dụng AI (`ai-log.md`) – Ex06: Đổi giờ booking bảo toàn lịch sử

## 1. Mục tiêu bài tập

Hoàn thiện chức năng đổi giờ đặt phòng (`PATCH /api/bookings/:id/reschedule`) trong dự án `CNTT4_AIDD_Session05_Ex06` theo nhận xét của giảng viên và yêu cầu bài tập:
- Thay cơ chế `UPDATE` trực tiếp bản ghi booking cũ bằng **soft delete** (`cancelled_at`) + **INSERT** bản ghi booking mới.
- Bọc toàn bộ thao tác trong **SQLite transaction** (`BEGIN IMMEDIATE ... COMMIT` / `ROLLBACK`).
- Bổ sung bộ kiểm thử tự động (`npm test`), kiểm chứng thực tế trên SQLite (`npm run show:bookings`), tài liệu giải thích, hướng dẫn minh chứng và cập nhật `docs/handoff.md`.

## 2. Công cụ AI đã sử dụng

- **Antigravity IDE (AI Coding Agent)** làm việc trực tiếp trên workspace `E:/ADV-k24/Ss5/homework-session-05-bank/ex06/app`.

## 3. Các prompt quan trọng đã sử dụng

1. **Phiên khảo sát & viết handoff ban đầu:** Yêu cầu kiểm tra repository `ex06/app`, đọc `docs/handoff.md`, tái hiện lỗi `UPDATE` ghi đè booking cũ bằng `npm run show:bookings` và viết lại `docs/handoff.md` đầy đủ quy tắc nghiệp vụ.
2. **Phiên hoàn thiện để nộp lại (phiên hiện tại):** Giao nhiệm vụ `HOÀN THIỆN AIDD SESSION05 – EX06 ĐỂ NỘP LẠI` gồm: sửa lỗi backend (`server/index.js`) với soft delete + tạo booking mới + transaction, viết và chạy toàn bộ test, tạo `ai-log.md`, tạo `evidence/README.md` (không tạo PNG giả), tạo `docs/student-explanation.md`, cập nhật `docs/handoff.md`, và **chưa commit/push** để sinh viên kiểm tra trước.

## 4. Những đề xuất AI đưa ra

- Tách hàm `createDatabase(dbPath)` trong `server/db.js` (mặc định vẫn dùng `server/data.db`, hỗ trợ `':memory:'` cho test cô lập) và bật `PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;`.
- Tách hàm `rescheduleBooking(database, id, {startTime, endTime})` và `createAppServer(database)` trong `server/index.js` để vừa giữ nguyên cách chạy `node server/index.js` ở cổng `5191`, vừa test được cả HTTP API lẫn transaction rollback.
- Sử dụng `BEGIN IMMEDIATE` ... `COMMIT` / `ROLLBACK` của `node:sqlite` cho toàn bộ chuỗi: tìm booking đang hoạt động → kiểm tra trùng giờ → cập nhật `cancelled_at` cho booking cũ → `INSERT` booking mới.
- Giữ nguyên `src/MyBookings.jsx` vì frontend đã thay thế thẻ booking cũ bằng `result.booking` trả về từ API.
- Dùng `node --test` (có sẵn trong Node.js 22) thay vì cài thêm thư viện test ngoài như Jest/Vitest.
- Kiểm chứng transaction rollback thực tế bằng cách gắn SQLite `BEFORE INSERT` trigger ném lỗi `RAISE(ABORT, ...)` trên DB test, chứng minh `cancelled_at` của booking cũ được hoàn tác về `NULL`.

## 5. Những thay đổi thực tế được áp dụng

- `server/db.js`: Chuyển logic khởi tạo sang hàm `createDatabase(dbPath)`, bật `PRAGMA foreign_keys = ON` và `PRAGMA busy_timeout = 5000`, giữ nguyên schema và dữ liệu seed.
- `server/index.js`: Thay câu lệnh `UPDATE bookings SET start_time = ?, end_time = ? WHERE id = ?` bằng hàm `rescheduleBooking` chạy trong transaction `BEGIN IMMEDIATE` (soft delete bản ghi cũ bằng `cancelled_at`, `INSERT` bản ghi mới với giờ mới, `ROLLBACK` khi có lỗi nghiệp vụ hoặc lỗi SQLite); trả về `{ ok: true, booking, cancelledBookingId }`; giữ `POST /api/bookings` trả thêm `id`.
- `package.json`: Thêm script `"test": "node --test"`.
- `server/reschedule.test.js`: Tạo mới bộ 6 kịch bản kiểm thử tự động.
- `docs/handoff.md`: Cập nhật trạng thái từ chưa triển khai sang đã triển khai kèm kết quả test thực tế.
- `docs/student-explanation.md`: Tạo mới tài liệu giải thích bằng ngôn ngữ đơn giản cho sinh viên.
- `evidence/README.md`: Tạo mới hướng dẫn chi tiết chụp 5 ảnh minh chứng thực tế (không tạo file PNG giả).
- `ai-log.md`: Tạo mới file nhật ký này.

## 6. Những phần AI đề xuất nhưng không sử dụng và lý do

- **Không sửa `src/MyBookings.jsx`:** Sau khi đối chiếu dòng 103–107 của `src/MyBookings.jsx`, thấy frontend đã cập nhật state bằng `prev.map((item) => (item.id === id ? result.booking : item))`, nên khi backend trả `result.booking` có `id` mới, UI tự động thay thế đúng mà không cần chỉnh sửa thêm.
- **Không cài thêm thư viện test ngoài (Jest/Mocha):** Node.js v22.18.0 đã tích hợp sẵn `node:test` và `node:assert/strict`, giữ dự án gọn nhẹ và đúng nguyên tắc không thêm công nghệ không cần thiết.
- **Không tạo file PNG giả trong `evidence/`:** Môi trường CLI hiện tại không tự chụp được ảnh màn hình desktop/IDE thực tế; theo đúng nguyên tắc trung thực, AI chỉ tạo `evidence/README.md` để sinh viên tự chụp 5 ảnh thật từ máy.

## 7. Cách sinh viên kiểm tra code

### Phần AI đã thực hiện trong phiên này
- Chạy `npm test` (6/6 bài test đều pass).
- Chạy kịch bản thực tế với `node server/index.js` và `npm run show:bookings` trên `server/data.db` sạch cho Trường hợp A (đổi giờ thành công) và Trường hợp B (trùng giờ `409`).

### Phần sinh viên cần tự kiểm tra trước khi nộp
1. Đọc lại `server/index.js` (hàm `rescheduleBooking`) và `server/reschedule.test.js` để nắm rõ từng bước trong transaction.
2. Tự chạy `npm test` trên terminal của mình và xác nhận 6/6 test pass.
3. Khởi chạy `npm run server` và `npm run dev`, thao tác đổi giờ trực tiếp trên trình duyệt tại `http://localhost:5190`, rồi chạy `npm run show:bookings` để tự kiểm chứng dữ liệu.
4. Chụp 5 ảnh minh chứng thật theo hướng dẫn tại `evidence/README.md` và đặt đúng tên file vào thư mục `evidence/`.
5. Đọc lại `docs/student-explanation.md`, chỉnh sửa theo văn phong cá nhân nếu cần, rồi mới thực hiện `git commit` và `git push`.

## 8. Kết quả test thực tế

### Kết quả `npm test` (`node --test`)
- Tổng số test: **6/6 PASS**, **0 FAIL** (thời gian chạy: `167.8 ms`).
  1. `PASS` – Đổi giờ thành công: booking cũ còn nguyên giờ cũ với `cancelled_at` hợp lệ, booking mới được tạo với giờ mới, tổng số dòng tăng 1, danh sách hoạt động chỉ chứa booking mới, khung giờ cũ đặt lại được.
  2. `PASS` – Không cho phép đổi booking không tồn tại hoặc đã bị hủy (HTTP `404`).
  3. `PASS` – Khung giờ mới không hợp lệ (`endTime <= startTime`) trả HTTP `400`, giữ nguyên booking cũ.
  4. `PASS` – Khung giờ mới bị trùng lịch đang hoạt động trả HTTP `409`, booking cũ vẫn có `cancelled_at = null`, không tạo booking mới.
  5. `PASS` – Rollback transaction khi `INSERT` booking mới thất bại (giả lập bằng SQLite `BEFORE INSERT` trigger): trả HTTP `500`, booking cũ vẫn có `cancelled_at = null`, không tạo booking mới.
  6. `PASS` – Các API hiện có (`GET /api/rooms`, `GET /api/bookings`, `POST /api/bookings`, `PATCH /api/bookings/:id/cancel`) hoạt động bình thường.

### Kết quả kiểm thử thực tế với `npm run show:bookings`
- **Trường hợp A (Đổi giờ thành công):**
  - Trước đổi giờ: 4 dòng; `id = 4` (`Phòng Sen`, `2026-12-16`, `09:00–10:00`, `cancelled_at = null`).
  - Gọi `PATCH /api/bookings/4/reschedule` sang `11:00–12:00` → HTTP `200`, `booking.id = 5`, `cancelledBookingId = 4`.
  - Sau đổi giờ: 5 dòng; `id = 4` giữ nguyên `09:00–10:00` với `cancelled_at = '2026-12-11T08:53:19.877Z'`; `id = 5` có `11:00–12:00` với `cancelled_at = null`.
- **Trường hợp B (Trùng giờ):**
  - Tạo lịch chặn `id = 6` (`Phòng Sen`, `2026-12-16`, `14:00–15:00`).
  - Gọi `PATCH /api/bookings/5/reschedule` sang `14:30–15:30` → HTTP `409` (`Phòng đã có người đặt trong giờ này`).
  - Sau lỗi trùng giờ: tổng số dòng vẫn là 6, không có booking mới, `id = 5` vẫn hoạt động (`11:00–12:00`, `cancelled_at = null`).

## 9. Những kiến thức sinh viên học được

- Hiểu rõ vì sao `UPDATE` trực tiếp trên bản ghi booking làm mất dấu vết lịch sử và ảnh hưởng đến khả năng truy vết/đối soát.
- Biết cách áp dụng **soft delete** (`cancelled_at`) kết hợp **INSERT bản ghi mới** để bảo toàn lịch sử thay đổi khung giờ.
- Hiểu vai trò của **database transaction (`BEGIN IMMEDIATE` / `COMMIT` / `ROLLBACK`)** trong SQLite để đảm bảo tính nguyên tử (atomicity): hoặc cả hai bước hủy cũ + tạo mới cùng thành công, hoặc cả hai cùng hoàn tác.
- Biết cách viết automated test bằng `node:test` để kiểm chứng cả luồng thành công, lỗi nghiệp vụ (`400`/`404`/`409`) lẫn kịch bản rollback transaction.

