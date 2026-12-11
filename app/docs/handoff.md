# Tài liệu bàn giao (Handoff) – Ex06: Đổi giờ booking bảo toàn lịch sử

## 1. Mục tiêu

Sửa chức năng đổi giờ đặt phòng (`PATCH /api/bookings/:id/reschedule`) để bảo toàn đầy đủ lịch sử thay đổi bằng cách hủy mềm (soft-cancel) bản ghi cũ và tạo bản ghi mới trong cùng một transaction, thay vì ghi đè (`UPDATE`) trực tiếp lên dòng booking cũ.

## 2. Trạng thái hiện tại

- **Đã hoàn thành sửa lỗi backend (`server/index.js`):** Endpoint `PATCH /api/bookings/:id/reschedule` đã được triển khai lại qua hàm `rescheduleBooking(database, id, {startTime, endTime})` chạy trong transaction SQLite (`BEGIN IMMEDIATE ... COMMIT` / `ROLLBACK`), thực hiện soft delete booking cũ (`cancelled_at`) và `INSERT` booking mới với giờ mới.
- **Đã hoàn thiện `server/db.js`:** Tách hàm `createDatabase(dbPath)` (hỗ trợ DB bộ nhớ `':memory:'` cho test), bật `PRAGMA foreign_keys = ON` và `PRAGMA busy_timeout = 5000`.
- **Đã viết và chạy toàn bộ automated tests (`server/reschedule.test.js`, script `npm test`):** 6/6 test PASS (gồm đổi giờ thành công, 404, 400, trùng giờ 409, rollback transaction khi `INSERT` lỗi, và kiểm tra không ảnh hưởng API cũ).
- **Đã kiểm chứng thực tế bằng `npm run show:bookings`:** Xác nhận cả Trường hợp A (thành công, giữ dòng cũ với `cancelled_at`, thêm 1 dòng mới) và Trường hợp B (trùng giờ `409`, giữ nguyên dòng cũ `cancelled_at = null`, không tạo dòng mới).
- **Đã tạo đầy đủ tài liệu:** `ai-log.md`, `docs/student-explanation.md`, `evidence/README.md`.
- **Còn chờ sinh viên thực hiện thủ công:** Chụp 5 ảnh thật đặt vào `evidence/` theo `evidence/README.md`, kiểm tra lại code/tài liệu, sau đó thực hiện `git commit` và `git push`.

## 3. Các việc đã hoàn thành

- Đã khảo sát toàn bộ dự án, tái hiện lỗi `UPDATE` ghi đè booking cũ và viết tài liệu bàn giao ban đầu.
- Đã sửa `server/db.js` (tách `createDatabase(dbPath)`, bật `PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;`).
- Đã sửa `server/index.js`: triển khai `rescheduleBooking` với transaction `BEGIN IMMEDIATE` → kiểm tra `existing` (`404`) → kiểm tra `clash` (`409`) → soft delete booking cũ (`cancelled_at = new Date().toISOString()`) → `INSERT` booking mới → `COMMIT` (hoặc `ROLLBACK` khi có lỗi, trả `500`).
- Đã đối chiếu `src/MyBookings.jsx` (dòng 103–107): xác nhận frontend đã cập nhật thẻ booking bằng `result.booking` có `id` mới mà không cần sửa giao diện.
- Đã thêm script `"test": "node --test"` trong `package.json` và tạo bộ 6 test tự động tại `server/reschedule.test.js`.
- Đã chạy `npm test` (6/6 PASS) và chạy kiểm thử thực tế với `npm run show:bookings` cho cả Trường hợp A và Trường hợp B.
- Đã tạo `ai-log.md`, `docs/student-explanation.md`, `evidence/README.md` và cập nhật `docs/handoff.md`.

## 4. Các việc còn lại (thủ công bởi sinh viên)

1. Tự chụp 5 ảnh minh chứng thật từ máy cá nhân lưu vào `evidence/` theo hướng dẫn trong `evidence/README.md`.
2. Đọc lại `docs/student-explanation.md` và `ai-log.md`, tự chạy lại `npm test` và `npm run show:bookings` để xác nhận.
3. Kiểm tra `git status`, `git diff`, thực hiện `git commit` và `git push` lên `CNTT4_AIDD_Session05_Ex06`.

## 5. Quyết định nghiệp vụ đã chốt

Khi xử lý `PATCH /api/bookings/:id/reschedule`:

1. **Không sửa dòng booking cũ:** Tuyệt đối không `UPDATE` `start_time` hoặc `end_time` của bản ghi cũ.
2. **Đánh dấu hủy booking cũ:** Cập nhật `cancelled_at = new Date().toISOString()` cho bản ghi cũ (`WHERE id = ? AND cancelled_at IS NULL`).
3. **Tạo booking mới:** `INSERT` một dòng mới vào bảng `bookings` giữ nguyên `room_id`, `owner`, `title`, `date`, dùng `start_time` và `end_time` mới, với `cancelled_at = NULL`.
4. **Kiểm tra trùng giờ:** Nếu giờ mới trùng với bất kỳ booking nào đang hoạt động khác cùng `room_id` và `date` (`cancelled_at IS NULL AND id != ? AND start_time < ? AND end_time > ?`), phải trả HTTP `409` với JSON `{ "error": "Phòng đã có người đặt trong giờ này" }`.
5. **Bảo toàn trạng thái khi thất bại:** Nếu đổi giờ thất bại (dữ liệu không hợp lệ `400`, không tìm thấy hoặc đã hủy `404`, trùng giờ `409`, hoặc lỗi SQLite), booking cũ phải vẫn đang hoạt động (`cancelled_at` vẫn là `NULL`) và không có booking mới nào được tạo.
6. **Toàn vẹn dữ liệu bằng Transaction:** Toàn bộ bước kiểm tra booking tồn tại, kiểm tra trùng giờ, cập nhật `cancelled_at` cho booking cũ, và `INSERT` booking mới phải nằm trong một transaction SQLite (`BEGIN IMMEDIATE` ... `COMMIT`, và `ROLLBACK` trong khối `catch` hoặc khi có lỗi nghiệp vụ).
7. **Dữ liệu trả về cho frontend:** Khi thành công, trả HTTP `200` với `{ ok: true, booking: <newBooking>, cancelledBookingId: <oldId> }` (trong đó `booking` có `id` mới, `roomId`, `roomName`, `owner`, `title`, `date`, `startTime`, `endTime` để `src/MyBookings.jsx` thay thế thẻ booking cũ bằng thẻ booking mới đúng cách).

## 6. Kiến trúc và file quan trọng

- **Tech stack:** Node.js 22 (`node:http`, `node:sqlite`), React 19, Vite 7.
- **Ports:** API `http://localhost:5191`, Frontend `http://localhost:5190`.
- **Các file chính:**
  - `server/db.js`: Khởi tạo SQLite `server/data.db`, bảng `rooms` và `bookings` (đã có cột `cancelled_at TEXT`), seed 3 phòng và 3 booking ban đầu.
  - `server/index.js`: HTTP API server. Cần sửa handler `PATCH /api/bookings/:id/reschedule` (dòng 66–94).
  - `server/show-bookings.js`: In toàn bộ bảng `bookings` ra console (`npm run show:bookings`).
  - `src/MyBookings.jsx`: Màn hình "Lịch của tôi", chứa UI "Đổi giờ" gọi `PATCH /api/bookings/${id}/reschedule` và cập nhật state tại dòng 103–107 (`prev.map((item) => (item.id === id ? result.booking : item))`).

## 7. Các bước tiếp theo

1. Đọc lại `server/index.js` và đối chiếu với mục 5 của tài liệu này.
2. Tách hoặc viết hàm thực thi đổi giờ trong transaction (`BEGIN IMMEDIATE` → kiểm tra `existing` → kiểm tra `clash` → `UPDATE bookings SET cancelled_at = ? WHERE id = ? AND cancelled_at IS NULL` → `INSERT INTO bookings ...` → lấy `lastInsertRowid` → `COMMIT`; nếu lỗi thì `ROLLBACK`).
3. Kiểm tra lại `src/MyBookings.jsx` (đảm bảo khi thay thế `item.id === id` bằng `result.booking` có `id` mới, các lần bấm "Đổi giờ" hoặc "Hủy lịch" tiếp theo sẽ dùng `id` mới mà không bị lỗi).
4. Viết automated test (ví dụ `server/reschedule.test.js` dùng `node --test`) kiểm chứng đầy đủ các kịch bản.
5. Chạy kiểm thử thực tế với `npm run show:bookings`, chụp ảnh lưu vào `evidence/`, cập nhật `ai-log.md`, commit và push.

## 8. Cách chạy ứng dụng

```bash
# Cài đặt dependencies (nếu chưa có node_modules)
npm install

# Terminal 1: Chạy API server (http://localhost:5191)
npm run server

# Terminal 2: Chạy giao diện web (http://localhost:5190)
npm run dev

# Xem dữ liệu thực tế trong SQLite
npm run show:bookings

# Chạy toàn bộ automated tests
npm test

# Reset dữ liệu về mặc định (nếu cần): tắt server, xóa server/data.db, chạy lại
```

## 9. Cách kiểm thử

### Trường hợp A – Đổi giờ thành công
1. Tạo booking ở Phòng Sen (`roomId: 1`), ngày `2026-12-16`, `09:00–10:00`.
2. Gọi `PATCH /api/bookings/<id>/reschedule` với `{ "startTime": "11:00", "endTime": "12:00" }`.
3. Xác minh:
   - HTTP `200`, `booking.id` khác `<id>` cũ, `startTime: "11:00"`, `endTime: "12:00"`.
   - Chạy `npm run show:bookings`:
     - Số lượng dòng tăng đúng 1.
     - Booking cũ (`<id>`) vẫn tồn tại với giờ cũ `09:00–10:00` và `cancelled_at` khác `NULL`.
     - Booking mới tồn tại với giờ mới `11:00–12:00` và `cancelled_at` là `NULL`.

### Trường hợp B – Đổi sang giờ bị trùng
1. Tạo thêm một booking khác đang hoạt động ở Phòng Sen (`roomId: 1`), ngày `2026-12-16`, `14:00–15:00`.
2. Gọi `PATCH /api/bookings/<id_dang_hoat_dong>/reschedule` sang `14:30–15:30` (trùng với `14:00–15:00`).
3. Xác minh:
   - HTTP `409` kèm thông báo lỗi trùng giờ.
   - Chạy `npm run show:bookings`:
     - Tổng số dòng không tăng.
     - Booking cũ vẫn giữ nguyên giờ cũ và `cancelled_at` vẫn là `NULL`.
     - Không có booking mới nào được tạo.

### Kiểm thử bổ sung
- Đổi giờ booking không tồn tại hoặc booking đã bị hủy → HTTP `404`.
- Đổi giờ với `endTime <= startTime` hoặc thiếu trường → HTTP `400`.
- Khung giờ cũ sau khi đổi giờ thành công có thể đặt lại bình thường (vì booking cũ đã có `cancelled_at`).

## 10. Kết quả kiểm thử thực tế

### Trước khi sửa (Hội thoại 1 – Tái hiện lỗi)
- Tạo booking mẫu `id = 4` (`09:00–10:00`), đổi sang `11:00–12:00` → tổng số dòng vẫn là **4**, dòng `id = 4` bị ghi đè trực tiếp thành `11:00–12:00` (`cancelled_at = null`), mất lịch sử khung giờ cũ.

### Sau khi sửa (Phiên hoàn thiện hiện tại)
- **Automated tests (`npm test`):** **6/6 PASS, 0 FAIL** (`167.8 ms`):
  - Đổi giờ thành công (soft delete + insert mới + tăng 1 dòng + đặt lại được khung giờ cũ).
  - Booking không tồn tại / đã hủy (`404`).
  - Giờ không hợp lệ (`400`).
  - Trùng giờ (`409`, booking cũ giữ `cancelled_at = null`, không tạo dòng mới).
  - Rollback transaction khi `INSERT` thất bại (`500`, dùng SQLite `BEFORE INSERT` trigger, booking cũ giữ `cancelled_at = null`).
  - Không ảnh hưởng các API cũ (`GET /api/rooms`, `GET /api/bookings`, `POST /api/bookings`, `PATCH /api/bookings/:id/cancel`).
- **Kiểm chứng SQLite thực tế (`npm run show:bookings`):**
  - **Trường hợp A (Thành công):** Trước đổi giờ có 4 dòng (`id = 4`: `09:00–10:00`, `cancelled_at = null`). Sau `PATCH /api/bookings/4/reschedule` sang `11:00–12:00` → HTTP `200`, bảng có **5 dòng**: `id = 4` giữ nguyên `09:00–10:00` với `cancelled_at = '2026-12-11T08:53:19.877Z'`, `id = 5` mới tạo với `11:00–12:00` và `cancelled_at = null`.
  - **Trường hợp B (Trùng giờ):** Tạo lịch chặn `id = 6` (`14:00–15:00`). Gọi `PATCH /api/bookings/5/reschedule` sang `14:30–15:30` → HTTP `409`. Bảng vẫn có **6 dòng**, không tạo booking mới, `id = 5` vẫn hoạt động (`11:00–12:00`, `cancelled_at = null`).

## 11. Những lỗi và rủi ro còn tồn tại

- **Đã khắc phục hoàn toàn** lỗi mất lịch sử do `UPDATE` trực tiếp và lỗi thiếu transaction trong `PATCH /api/bookings/:id/reschedule`.
- **Còn thiếu ảnh PNG thật trong `evidence/`:** Hiện mới có `evidence/README.md` hướng dẫn chi tiết; sinh viên cần tự chụp 5 ảnh thật từ máy cá nhân trước khi commit/push nộp bài.
- **Lưu ý dữ liệu tạm:** `server/data.db` đã được đưa vào `.gitignore`; trước khi chụp ảnh `02-booking-before.png`, sinh viên nên xóa `server/data.db` cũ rồi chạy lại `npm run server` để có dữ liệu mẫu sạch.
