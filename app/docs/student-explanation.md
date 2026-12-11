# Giải thích của sinh viên – Chức năng đổi giờ booking (Ex06)

## 1. Bài toán ban đầu là gì?

Trong ứng dụng đặt phòng họp (`ex06/app`), người dùng có thể đổi giờ cho một lịch đã đặt qua API `PATCH /api/bookings/:id/reschedule`. Ở phiên bản ban đầu, backend thực hiện câu lệnh:

```sql
UPDATE bookings SET start_time = ?, end_time = ? WHERE id = ?
```

Cách làm này sửa trực tiếp giờ bắt đầu và giờ kết thúc ngay trên dòng booking cũ trong bảng `bookings`, khiến toàn bộ thông tin về khung giờ ban đầu bị ghi đè mất.

## 2. Vì sao UPDATE trực tiếp booking cũ là sai?

- **Mất lịch sử đặt phòng:** Sau khi đổi từ `09:00–10:00` sang `11:00–12:00`, bảng `bookings` chỉ còn thấy `11:00–12:00`. Không còn cách nào biết trước đó cuộc họp từng được đặt vào khung `09:00–10:00` hay đã bị thay đổi lúc nào.
- **Khó đối soát và kiểm tra sự cố:** Nếu có tranh chấp phòng họp hoặc cần thống kê số lần đổi/hủy lịch, dữ liệu lịch sử đã bị mất vĩnh viễn.

## 3. Soft delete giải quyết vấn đề gì?

Thay vì xóa dòng dữ liệu (`DELETE`) hoặc ghi đè giờ cũ (`UPDATE start_time, end_time`), hệ thống đánh dấu dòng booking cũ là đã hủy bằng cách gán thời điểm hủy vào cột `cancelled_at` (`UPDATE bookings SET cancelled_at = ? WHERE id = ? AND cancelled_at IS NULL`).

Nhờ đó:
- Dòng booking cũ vẫn nằm nguyên trong cơ sở dữ liệu với đúng khung giờ cũ (`09:00–10:00`) và thời điểm hủy cụ thể.
- Các truy vấn lấy danh sách đang hoạt động (`GET /api/bookings`) và kiểm tra trùng lịch (`POST /api/bookings`) đều lọc `cancelled_at IS NULL`, nên lịch cũ đã hủy sẽ không hiển thị cho người dùng và cũng không cản trở người khác đặt lại khung giờ `09:00–10:00`.

## 4. Vì sao cần tạo booking mới?

Vì dòng booking cũ chỉ đóng vai trò lưu lịch sử đã hủy, hệ thống cần `INSERT` một dòng booking mới vào bảng `bookings` với:
- Cùng `room_id`, `owner`, `title`, `date` như booking cũ.
- `start_time` và `end_time` là khung giờ mới người dùng chọn.
- `cancelled_at = NULL` (đang hoạt động) và một `id` mới tự tăng (không ghi đè `id` cũ).

Kết quả là sau mỗi lần đổi giờ thành công, bảng `bookings` tăng thêm đúng 1 dòng: 1 dòng cũ đã hủy (lưu lịch sử) và 1 dòng mới đang hoạt động.

## 5. Transaction hoạt động như thế nào trong chức năng này?

Trong hàm `rescheduleBooking` tại `server/index.js`, toàn bộ quy trình đổi giờ được bọc trong một SQLite transaction bằng `BEGIN IMMEDIATE`:

1. Mở transaction: `BEGIN IMMEDIATE` (khóa ghi ngay từ đầu để tránh xung đột đồng thời).
2. Kiểm tra booking cũ có tồn tại và đang hoạt động (`cancelled_at IS NULL`) hay không; nếu không có → `ROLLBACK` và trả `404`.
3. Kiểm tra khung giờ mới có trùng với booking đang hoạt động khác cùng phòng và ngày hay không; nếu trùng → `ROLLBACK` và trả `409`.
4. Hủy mềm booking cũ bằng cách cập nhật `cancelled_at = new Date().toISOString()`.
5. Tạo booking mới bằng câu lệnh `INSERT INTO bookings ...`.
6. Nếu tất cả thành công → `COMMIT` để lưu đồng thời cả hai thay đổi.
7. Nếu có bất kỳ lỗi nào xảy ra (ví dụ lỗi khi `INSERT` booking mới) → khối `catch` thực hiện `ROLLBACK` để hoàn tác toàn bộ thay đổi và trả `500`.

## 6. Nếu không có transaction thì có thể xảy ra lỗi gì?

- **Mất lịch của người dùng (trạng thái dữ liệu dở dang):** Nếu bước 4 (hủy mềm booking cũ) chạy xong nhưng bước 5 (`INSERT` booking mới) gặp lỗi (lỗi ràng buộc, lỗi đĩa, hoặc server gặp sự cố giữa chừng), booking cũ đã bị đánh dấu `cancelled_at` trong khi booking mới không tồn tại — người dùng bị mất luôn lịch họp của mình.
- **Trùng lịch khi có nhiều yêu cầu đồng thời (race condition):** Nếu hai người cùng đổi vào một khung giờ trống tại cùng một thời điểm mà không có transaction `BEGIN IMMEDIATE`, cả hai có thể cùng vượt qua bước kiểm tra trùng và cùng `INSERT`, tạo ra 2 booking chồng giờ trong cùng một phòng.

## 7. Test đã kiểm chứng những trường hợp nào?

Bộ test tự động trong `server/reschedule.test.js` (chạy bằng `npm test`) đã kiểm chứng thực tế 6 nhóm kịch bản:

1. **Đổi giờ thành công (`200`):** Booking cũ còn trong DB với giờ cũ và `cancelled_at` hợp lệ; booking mới được tạo với `id` mới, giữ đúng `room_id`, `owner`, `title`, `date`, giờ mới, `cancelled_at = null`; tổng số dòng tăng 1; danh sách hoạt động chỉ hiện booking mới; khung giờ cũ đặt lại được.
2. **Booking không tồn tại hoặc đã hủy (`404`):** Không cho đổi giờ booking không có trong DB hoặc đã có `cancelled_at`.
3. **Khung giờ mới không hợp lệ (`400`):** Khi `endTime <= startTime`, từ chối đổi giờ và giữ nguyên booking cũ.
4. **Khung giờ mới bị trùng (`409`):** Khi trùng với lịch đang hoạt động khác cùng phòng/ngày, báo lỗi `409`, booking cũ vẫn có `cancelled_at = null`, không tạo booking mới.
5. **Transaction rollback khi `INSERT` lỗi (`500`):** Gắn SQLite `BEFORE INSERT` trigger giả lập lỗi ngay tại bước tạo booking mới; xác minh `ROLLBACK` hoạt động đúng, booking cũ vẫn giữ `cancelled_at = null` và không có dòng mới.
6. **Không ảnh hưởng chức năng cũ:** Kiểm tra `GET /api/rooms`, `GET /api/bookings`, `POST /api/bookings` (tạo mới & bắt trùng `409`), và `PATCH /api/bookings/:id/cancel` vẫn chạy bình thường.

Ngoài ra, dữ liệu thực tế trên `server/data.db` cũng đã được kiểm chứng bằng `npm run show:bookings` cho cả trường hợp thành công và trường hợp trùng giờ.

## 8. Những phần cần sinh viên tự xác nhận hoặc bổ sung

- Tự chạy `npm test` và kiểm tra trực tiếp trên giao diện web (`http://localhost:5190`) kết hợp `npm run show:bookings`.
- Tự chụp 5 ảnh minh chứng thật từ máy cá nhân theo hướng dẫn trong `evidence/README.md` và đặt vào thư mục `evidence/`.
- Đọc lại toàn bộ tài liệu này để đảm bảo hiểu rõ và có thể trình bày lại khi giảng viên vấn đáp, sau đó mới commit và push lên GitHub.

