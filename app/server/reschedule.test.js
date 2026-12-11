import assert from 'node:assert/strict';
import {after, before, describe, it} from 'node:test';
import {createDatabase} from './db.js';
import {createAppServer, rescheduleBooking} from './index.js';

describe('Ex06 – Reschedule booking (soft delete + new booking + transaction)', () => {
  let db;
  let server;
  let baseUrl;

  before(async () => {
    db = createDatabase(':memory:');
    server = createAppServer(db);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const {port} = server.address();
    baseUrl = `http://127.0.0.1:${port}`;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
    db.close();
  });

  it('đổi giờ thành công: giữ booking cũ với cancelled_at, tạo booking mới với giờ mới, tăng 1 dòng', async () => {
    const createRes = await fetch(`${baseUrl}/api/bookings`, {
      method: 'POST',
      headers: {'content-type': 'application/json'},
      body: JSON.stringify({
        roomId: 1,
        owner: 'Nam',
        title: 'Họp đổi giờ thành công',
        date: '2026-12-16',
        startTime: '09:00',
        endTime: '10:00',
      }),
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    const oldId = created.id;

    const countBefore = db.prepare('SELECT COUNT(*) AS total FROM bookings').get().total;

    const res = await fetch(`${baseUrl}/api/bookings/${oldId}/reschedule`, {
      method: 'PATCH',
      headers: {'content-type': 'application/json'},
      body: JSON.stringify({startTime: '11:00', endTime: '12:00'}),
    });
    assert.equal(res.status, 200);
    const payload = await res.json();
    assert.equal(payload.ok, true);
    assert.equal(payload.cancelledBookingId, oldId);
    assert.notEqual(payload.booking.id, oldId);
    assert.equal(payload.booking.roomId, 1);
    assert.equal(payload.booking.owner, 'Nam');
    assert.equal(payload.booking.title, 'Họp đổi giờ thành công');
    assert.equal(payload.booking.date, '2026-12-16');
    assert.equal(payload.booking.startTime, '11:00');
    assert.equal(payload.booking.endTime, '12:00');

    const countAfter = db.prepare('SELECT COUNT(*) AS total FROM bookings').get().total;
    assert.equal(countAfter, countBefore + 1);

    const oldRow = db.prepare('SELECT * FROM bookings WHERE id = ?').get(oldId);
    assert.ok(oldRow, 'Booking cũ phải vẫn tồn tại trong DB');
    assert.equal(oldRow.start_time, '09:00', 'Không được sửa giờ của booking cũ');
    assert.equal(oldRow.end_time, '10:00', 'Không được sửa giờ của booking cũ');
    assert.ok(oldRow.cancelled_at, 'Booking cũ phải có cancelled_at');
    assert.ok(!Number.isNaN(Date.parse(oldRow.cancelled_at)), 'cancelled_at phải là ISO timestamp hợp lệ');

    const newRow = db.prepare('SELECT * FROM bookings WHERE id = ?').get(payload.booking.id);
    assert.ok(newRow, 'Booking mới phải tồn tại trong DB');
    assert.equal(newRow.room_id, oldRow.room_id);
    assert.equal(newRow.owner, oldRow.owner);
    assert.equal(newRow.title, oldRow.title);
    assert.equal(newRow.date, oldRow.date);
    assert.equal(newRow.start_time, '11:00');
    assert.equal(newRow.end_time, '12:00');
    assert.equal(newRow.cancelled_at, null);

    // Danh sách đang hoạt động không chứa booking cũ, có chứa booking mới
    const listRes = await fetch(`${baseUrl}/api/bookings?owner=Nam`);
    const activeList = await listRes.json();
    assert.equal(activeList.some((b) => b.id === oldId), false);
    assert.equal(activeList.some((b) => b.id === payload.booking.id), true);

    // Khung giờ cũ 09:00-10:00 có thể đặt lại bình thường
    const rebookRes = await fetch(`${baseUrl}/api/bookings`, {
      method: 'POST',
      headers: {'content-type': 'application/json'},
      body: JSON.stringify({
        roomId: 1,
        owner: 'Hà',
        title: 'Đặt lại khung giờ cũ',
        date: '2026-12-16',
        startTime: '09:00',
        endTime: '10:00',
      }),
    });
    assert.equal(rebookRes.status, 201);
  });

  it('không cho phép đổi booking không tồn tại hoặc đã bị hủy (404)', async () => {
    const missingRes = await fetch(`${baseUrl}/api/bookings/999999/reschedule`, {
      method: 'PATCH',
      headers: {'content-type': 'application/json'},
      body: JSON.stringify({startTime: '15:00', endTime: '16:00'}),
    });
    assert.equal(missingRes.status, 404);

    // Tạo và hủy 1 booking rồi thử đổi giờ
    const createRes = await fetch(`${baseUrl}/api/bookings`, {
      method: 'POST',
      headers: {'content-type': 'application/json'},
      body: JSON.stringify({
        roomId: 2,
        owner: 'Nam',
        title: 'Lịch đã hủy',
        date: '2026-12-17',
        startTime: '09:00',
        endTime: '10:00',
      }),
    });
    const {id} = await createRes.json();
    const cancelRes = await fetch(`${baseUrl}/api/bookings/${id}/cancel`, {method: 'PATCH'});
    assert.equal(cancelRes.status, 200);

    const cancelledRes = await fetch(`${baseUrl}/api/bookings/${id}/reschedule`, {
      method: 'PATCH',
      headers: {'content-type': 'application/json'},
      body: JSON.stringify({startTime: '10:00', endTime: '11:00'}),
    });
    assert.equal(cancelledRes.status, 404);
  });

  it('trả về 400 khi khung giờ mới không hợp lệ và giữ nguyên booking cũ', async () => {
    const createRes = await fetch(`${baseUrl}/api/bookings`, {
      method: 'POST',
      headers: {'content-type': 'application/json'},
      body: JSON.stringify({
        roomId: 2,
        owner: 'Nam',
        title: 'Test giờ không hợp lệ',
        date: '2026-12-18',
        startTime: '09:00',
        endTime: '10:00',
      }),
    });
    const {id} = await createRes.json();
    const countBefore = db.prepare('SELECT COUNT(*) AS total FROM bookings').get().total;

    const badRes = await fetch(`${baseUrl}/api/bookings/${id}/reschedule`, {
      method: 'PATCH',
      headers: {'content-type': 'application/json'},
      body: JSON.stringify({startTime: '12:00', endTime: '11:00'}),
    });
    assert.equal(badRes.status, 400);

    const countAfter = db.prepare('SELECT COUNT(*) AS total FROM bookings').get().total;
    assert.equal(countAfter, countBefore);
    const oldRow = db.prepare('SELECT * FROM bookings WHERE id = ?').get(id);
    assert.equal(oldRow.cancelled_at, null);
    assert.equal(oldRow.start_time, '09:00');
  });

  it('trả về 409 khi đổi sang khung giờ bị trùng, booking cũ vẫn hoạt động (cancelled_at = NULL)', async () => {
    const firstRes = await fetch(`${baseUrl}/api/bookings`, {
      method: 'POST',
      headers: {'content-type': 'application/json'},
      body: JSON.stringify({
        roomId: 1,
        owner: 'Nam',
        title: 'Lịch cần đổi',
        date: '2026-12-19',
        startTime: '09:00',
        endTime: '10:00',
      }),
    });
    const {id: firstId} = await firstRes.json();

    const blockerRes = await fetch(`${baseUrl}/api/bookings`, {
      method: 'POST',
      headers: {'content-type': 'application/json'},
      body: JSON.stringify({
        roomId: 1,
        owner: 'Hà',
        title: 'Lịch đang chiếm giờ',
        date: '2026-12-19',
        startTime: '14:00',
        endTime: '15:00',
      }),
    });
    assert.equal(blockerRes.status, 201);

    const countBefore = db.prepare('SELECT COUNT(*) AS total FROM bookings').get().total;

    const clashRes = await fetch(`${baseUrl}/api/bookings/${firstId}/reschedule`, {
      method: 'PATCH',
      headers: {'content-type': 'application/json'},
      body: JSON.stringify({startTime: '14:30', endTime: '15:30'}),
    });
    assert.equal(clashRes.status, 409);

    const countAfter = db.prepare('SELECT COUNT(*) AS total FROM bookings').get().total;
    assert.equal(countAfter, countBefore, 'Không được tạo thêm booking mới khi trùng giờ');

    const oldRow = db.prepare('SELECT * FROM bookings WHERE id = ?').get(firstId);
    assert.equal(oldRow.cancelled_at, null, 'Booking cũ phải vẫn hoạt động (cancelled_at = NULL)');
    assert.equal(oldRow.start_time, '09:00');
    assert.equal(oldRow.end_time, '10:00');
  });

  it('rollback transaction khi INSERT booking mới thất bại: booking cũ không bị hủy', () => {
    const rollbackDb = createDatabase(':memory:');
    try {
      const inserted = rollbackDb
        .prepare('INSERT INTO bookings (room_id, owner, title, date, start_time, end_time) VALUES (?, ?, ?, ?, ?, ?)')
        .run(3, 'Nam', 'Test rollback', '2026-12-20', '08:00', '09:00');
      const targetId = Number(inserted.lastInsertRowid);
      const countBefore = rollbackDb.prepare('SELECT COUNT(*) AS total FROM bookings').get().total;

      // Tạo trigger giả lập lỗi ngay tại bước INSERT booking mới (sau bước UPDATE cancelled_at)
      rollbackDb.exec(`
        CREATE TRIGGER fail_insert_for_rollback_test
        BEFORE INSERT ON bookings
        BEGIN
          SELECT RAISE(ABORT, 'Simulated insert failure');
        END;
      `);

      const result = rescheduleBooking(rollbackDb, targetId, {startTime: '10:00', endTime: '11:00'});
      assert.equal(result.status, 500);

      const countAfter = rollbackDb.prepare('SELECT COUNT(*) AS total FROM bookings').get().total;
      assert.equal(countAfter, countBefore, 'Không được tạo booking mới khi INSERT lỗi');

      const oldRow = rollbackDb.prepare('SELECT * FROM bookings WHERE id = ?').get(targetId);
      assert.equal(oldRow.cancelled_at, null, 'Transaction phải rollback, booking cũ vẫn phải hoạt động');
      assert.equal(oldRow.start_time, '08:00');
      assert.equal(oldRow.end_time, '09:00');
    } finally {
      rollbackDb.close();
    }
  });

  it('các chức năng booking hiện có (GET rooms, GET bookings, POST, PATCH cancel) không bị ảnh hưởng', async () => {
    const roomsRes = await fetch(`${baseUrl}/api/rooms`);
    assert.equal(roomsRes.status, 200);
    const rooms = await roomsRes.json();
    assert.equal(rooms.length, 3);

    const postRes = await fetch(`${baseUrl}/api/bookings`, {
      method: 'POST',
      headers: {'content-type': 'application/json'},
      body: JSON.stringify({
        roomId: 3,
        owner: 'Nam',
        title: 'Kiểm tra chức năng cũ',
        date: '2026-12-21',
        startTime: '10:00',
        endTime: '11:00',
      }),
    });
    assert.equal(postRes.status, 201);
    const {id} = await postRes.json();

    const dupRes = await fetch(`${baseUrl}/api/bookings`, {
      method: 'POST',
      headers: {'content-type': 'application/json'},
      body: JSON.stringify({
        roomId: 3,
        owner: 'Hà',
        title: 'Trùng lịch',
        date: '2026-12-21',
        startTime: '10:30',
        endTime: '11:30',
      }),
    });
    assert.equal(dupRes.status, 409);

    const cancelRes = await fetch(`${baseUrl}/api/bookings/${id}/cancel`, {method: 'PATCH'});
    assert.equal(cancelRes.status, 200);
  });
});

