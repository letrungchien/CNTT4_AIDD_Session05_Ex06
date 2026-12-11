# Tài liệu bàn giao (Handoff) – Ex06: Đổi giờ booking bảo toàn lịch sử

## 1. Mục tiêu

Sửa chức năng đổi giờ đặt phòng (`PATCH /api/bookings/:id/reschedule`) để bảo toàn đầy đủ lịch sử thay đổi bằng cách hủy mềm (soft-cancel) bản ghi cũ và tạo bản ghi mới trong cùng một transaction, thay vì ghi đè (`UPDATE`) trực tiếp lên dòng booking cũ.

## 2. Trạng thái hiện tại

- Giao diện đổi giờ trong `src/MyBookings.jsx` đã có sẵn form đổi giờ (chọn giờ bắt đầu, giờ kết thúc, gửi `PATCH /api/bookings/:id/reschedule`, hiển thị lỗi, và cập nhật danh sách bằng `result.booking`).
- Bảng `bookings` trong `server/db.js` đã có cột `cancelled_at TEXT`.
- Chức năng hủy booking (`PATCH /api/bookings/:id/cancel`) và lọc danh sách (`GET /api/bookings`) đã xử lý `cancelled_at IS NULL`.
- **Lỗi hiện tại ở backend (`server/index.js`, dòng 66–94):** `PATCH /api/bookings/:id/reschedule` đang thực hiện `UPDATE bookings SET start_time = ?, end_time = ? WHERE id = ?` làm mất hoàn toàn lịch sử khung giờ cũ và không có transaction bảo vệ tính toàn vẹn dữ liệu.
- Chưa triển khai sửa backend ở hội thoại này; chưa viết automated test; chưa commit/push.

## 3. Các việc đã hoàn thành

- Đã đọc và khảo sát toàn bộ cấu trúc dự án (`docs/handoff.md`, `server/db.js`, `server/index.js`, `server/show-bookings.js`, `src/MyBookings.jsx`, `package.json`).
- Đã khởi chạy API server (`node server/index.js`) và tái hiện thực tế lỗi mất lịch sử khi đổi giờ:
  - Tạo booking mẫu `id = 4` (`Phòng Sen`, `2026-12-16`, `09:00–10:00`).
  - Gọi `PATCH /api/bookings/4/reschedule` đổi sang `11:00–12:00`.
  - Xác minh bằng `npm run show:bookings` trước và sau khi đổi giờ.
- Đã xác định nguyên nhân gốc rễ tại `server/index.js` dòng 91 (`UPDATE bookings SET start_time = ?, end_time = ? WHERE id = ?`).
- Đã viết lại tài liệu bàn giao `docs/handoff.md` đầy đủ quy tắc nghiệp vụ và dữ liệu kiểm chứng.

## 4. Các việc còn lại

1. Sửa endpoint `PATCH /api/bookings/:id/reschedule` trong `server/index.js` theo đúng các quy tắc nghiệp vụ đã chốt (cancel booking cũ + insert booking mới trong một SQLite transaction).
2. Kiểm tra lại `src/MyBookings.jsx` xem có cần điều chỉnh gì khi API trả về booking mới (với `id` mới) hay không.
3. Viết và chạy automated tests cho cả trường hợp đổi giờ thành công và trường hợp trùng giờ / lỗi biên / rollback transaction.
4. Kiểm thử thực tế trên dữ liệu SQLite bằng `npm run show:bookings` cho cả Trường hợp A (thành công) và Trường hợp B (trùng giờ).
5. Chụp ảnh minh chứng lưu vào `evidence/`, hoàn thiện `ai-log.md`.
6. Kiểm tra `git status`, `git diff`, commit với message `fix: preserve booking history when rescheduling` và push lên `CNTT4_AIDD_Session05_Ex06`.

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

## 10. Kết quả kiểm thử thực tế (Hội thoại 1 – Tái hiện lỗi trước khi sửa)

- **Dữ liệu ban đầu (`npm run show:bookings`):** 3 dòng (`id` 1, 2, 3), tất cả `cancelled_at = null`.
- **Tạo booking mẫu:** `POST /api/bookings` (`roomId: 1`, `owner: "Nam"`, `title: "Test doi gio Ex06"`, `date: "2026-12-16"`, `startTime: "09:00"`, `endTime: "10:00"`) → `201 {"ok":true}`. Tổng số dòng = 4 (`id = 4`, `09:00–10:00`, `cancelled_at = null`).
- **Thực hiện đổi giờ:** `PATCH /api/bookings/4/reschedule` với `{"startTime":"11:00","endTime":"12:00"}` → `200 {"ok":true,"booking":{"id":4,...,"startTime":"11:00","endTime":"12:00"}}`.
- **Dữ liệu sau đổi giờ (`npm run show:bookings`):**
  - Tổng số dòng vẫn là **4** (không tăng thêm 1).
  - Dòng `id = 4` bị ghi đè trực tiếp thành `11:00–12:00`, `cancelled_at` vẫn là `null`.
  - Lịch sử khung giờ cũ `09:00–10:00` đã bị mất hoàn toàn.

## 11. Những lỗi và rủi ro còn tồn tại

- **Mất lịch sử đổi giờ:** Hiện tại `server/index.js` dòng 91 dùng `UPDATE` trực tiếp lên bản ghi cũ.
- **Thiếu transaction / nguy cơ race condition:** Hiện tại kiểm tra trùng và cập nhật không nằm trong `BEGIN IMMEDIATE ... COMMIT`, nên nếu hai yêu cầu cùng đổi vào một khung giờ cùng lúc có thể gây chồng lấn lịch hoặc trạng thái dở dang (hủy cũ nhưng chưa tạo được mới).
- **Dữ liệu test trong `server/data.db`:** Hiện tệp `server/data.db` đang có bản ghi test `id = 4` từ bước tái hiện; hội thoại 2 nên reset `server/data.db` sạch trước khi chạy kiểm thử cuối cùng và chụp ảnh minh chứng.
