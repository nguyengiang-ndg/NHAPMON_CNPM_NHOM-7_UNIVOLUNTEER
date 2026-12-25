import crypto from 'node:crypto';
import {
  ActivityRecord,
  AppError,
  AttendanceRecord,
  AttendanceSessionMode,
  AttendanceSessionRecord,
  RegistrationRecord,
} from '../types/models';
import {
  computeRotatingPin,
  resolveSemester,
} from '../utils/helpers';
import { RegistrationProofCore } from './registrationProof.core';

export class RegistrationProofReview extends RegistrationProofCore {

  protected formatSessionForManager(session: AttendanceSessionRecord, now: Date) {
    const nowMs = now.getTime();
    const expiresMs = new Date(session.expires_at).getTime();
    const isExpired = nowMs > expiresMs;

    let currentPin = session.pin_code || '';
    let nextRotateAt: string | null = null;
    let secondsUntilRotate: number | null = null;

    if (session.mode === 'ROTATING') {
      const stepMs = session.rotate_seconds * 1000;
      const currentStep = Math.floor(nowMs / stepMs);
      currentPin = computeRotatingPin(session.secret, currentStep);
      const nextRotateMs = (currentStep + 1) * stepMs;
      nextRotateAt = new Date(nextRotateMs).toISOString();
      secondsUntilRotate = Math.max(1, Math.ceil((nextRotateMs - nowMs) / 1000));
    }

    return {
      id: session.id,
      activity_id: session.activity_id,
      mode: session.mode,
      rotate_seconds: session.rotate_seconds,
      is_active: session.is_active === 1 && !isExpired,
      opened_at: session.opened_at,
      expires_at: session.expires_at,
      closed_at: session.closed_at,
      current_pin: currentPin,
      next_rotate_at: nextRotateAt,
      seconds_until_rotate: secondsUntilRotate,
      server_time: now.toISOString(),
      is_expired: isExpired
    };
  }

  /**
   * Quản lý duyệt hoặc từ chối đơn đăng ký mới (PENDING -> APPROVED | REJECTED).
   */
  public reviewRegistration(
    managerId: number,
    registrationId: number,
    decision: 'APPROVE' | 'REJECT',
    rejectReason = ''
  ): RegistrationRecord {
    if (decision !== 'APPROVE' && decision !== 'REJECT') {
      throw new AppError('Quyết định duyệt không hợp lệ.', 400);
    }

    const reg = this.db
      .prepare(
        `SELECT r.*, a.manager_id, a.max_participants, a.title AS activity_title, a.status AS activity_status
         FROM registrations r
         JOIN activities a ON a.id = r.activity_id
         WHERE r.id = ?`
      )
      .get(registrationId) as
      | (RegistrationRecord & {
          manager_id: number;
          max_participants: number;
          activity_title: string;
          activity_status: string;
        })
      | undefined;

    if (!reg || reg.manager_id !== managerId) {
      throw new AppError('Không tìm thấy đơn đăng ký thuộc hoạt động bạn quản lý.', 404);
    }
    if (reg.activity_status !== 'APPROVED') {
      throw new AppError('Không thể duyệt đơn vì hoạt động này không còn ở trạng thái đã duyệt.', 400);
    }
    if (reg.status !== 'PENDING') {
      throw new AppError('Đơn đăng ký này không còn ở trạng thái chờ duyệt.', 400);
    }

    if (decision === 'APPROVE') {
      const currentApproved = this.getApprovedSlotCount(reg.activity_id);
      if (currentApproved >= reg.max_participants) {
        throw new AppError('Hoạt động đã đủ số lượng sinh viên tối đa, không thể duyệt thêm.', 400);
      }

      this.db
        .prepare("UPDATE registrations SET status = 'APPROVED', updated_at = datetime('now', '+7 hours') WHERE id = ?")
        .run(registrationId);

      this.db
        .prepare('INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, ?)')
        .run(
          reg.student_id,
          'Đăng ký hoạt động được duyệt',
          `Quản lý đã duyệt bạn tham gia hoạt động "${reg.activity_title}". Hoạt động đã được thêm vào Thời khóa biểu của bạn.`,
          'SUCCESS'
        );
    } else {
      const reason = rejectReason.trim() || 'Không đạt yêu cầu hoặc đã đủ nhân sự.';
      this.db
        .prepare(
          "UPDATE registrations SET status = 'REJECTED', reject_reason = ?, updated_at = datetime('now', '+7 hours') WHERE id = ?"
        )
        .run(reason, registrationId);

      this.db
        .prepare('INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, ?)')
        .run(
          reg.student_id,
          'Đăng ký hoạt động bị từ chối',
          `Đơn đăng ký "${reg.activity_title}" không được duyệt. Lý do: ${reason}`,
          'ERROR'
        );
    }

    return this.db
      .prepare('SELECT * FROM registrations WHERE id = ?')
      .get(registrationId) as unknown as RegistrationRecord;
  }

  /**
   * Quản lý duyệt hoặc từ chối yêu cầu xin hủy của sinh viên (CANCEL_REQUESTED -> CANCELLED | APPROVED).
   */
  public reviewCancelRequest(
    managerId: number,
    registrationId: number,
    decision: 'APPROVE' | 'REJECT',
    note = '',
    now: Date = new Date()
  ): RegistrationRecord {
    if (decision !== 'APPROVE' && decision !== 'REJECT') {
      throw new AppError('Quyết định duyệt không hợp lệ.', 400);
    }

    const reg = this.db
      .prepare(
        `SELECT r.*, a.manager_id, a.title AS activity_title, a.start_time, a.max_participants, a.status AS activity_status
         FROM registrations r
         JOIN activities a ON a.id = r.activity_id
         WHERE r.id = ?`
      )
      .get(registrationId) as
      | (RegistrationRecord & {
          manager_id: number;
          activity_title: string;
          start_time: string;
          max_participants: number;
          activity_status: string;
        })
      | undefined;

    if (!reg || reg.manager_id !== managerId) {
      throw new AppError('Không tìm thấy yêu cầu hủy thuộc hoạt động bạn quản lý.', 404);
    }
    if (reg.status !== 'CANCEL_REQUESTED') {
      throw new AppError('Đơn này không ở trạng thái chờ duyệt hủy.', 400);
    }

    if (decision === 'APPROVE') {
      this.db
        .prepare("UPDATE registrations SET status = 'CANCELLED', updated_at = datetime('now', '+7 hours') WHERE id = ?")
        .run(registrationId);

      this.db
        .prepare('INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, ?)')
        .run(
          reg.student_id,
          'Yêu cầu hủy đăng ký được đồng ý',
          `Quản lý đã đồng ý cho bạn hủy tham gia "${reg.activity_title}".`,
          'INFO'
        );

      // Nếu trả lại chỗ trống khi hoạt động còn mở & chưa diễn ra -> thông báo FIFO cho người đứng đầu danh sách chờ
      this.notifyNextWaiterIfSlotAvailable(reg.activity_id, now);
    } else {
      const reason = note.trim() || 'Quản lý không đồng ý hủy do đã chốt danh sách.';
      this.db
        .prepare(
          "UPDATE registrations SET status = 'APPROVED', reject_reason = ?, updated_at = datetime('now', '+7 hours') WHERE id = ?"
        )
        .run(reason, registrationId);

      this.db
        .prepare('INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, ?)')
        .run(
          reg.student_id,
          'Yêu cầu hủy đăng ký bị từ chối',
          `Quản lý không đồng ý hủy tham gia "${reg.activity_title}". Lý do: ${reason}`,
          'WARNING'
        );
    }

    return this.db
      .prepare('SELECT * FROM registrations WHERE id = ?')
      .get(registrationId) as unknown as RegistrationRecord;
  }

  /**
   * Quản lý xác nhận hoặc từ chối minh chứng của sinh viên.
   * Khi XÁC NHẬN: cộng số điểm rèn luyện của hoạt động vào lịch sử tích điểm của sinh viên (chống cộng trùng!).
   */
  public reviewProofSubmission(
    managerId: number,
    proofId: number,
    decision: 'CONFIRM' | 'REJECT',
    rejectReason = ''
  ) {
    if (decision !== 'CONFIRM' && decision !== 'REJECT') {
      throw new AppError('Quyết định duyệt minh chứng không hợp lệ.', 400);
    }

    const row = this.db
      .prepare(
        `SELECT
          ps.*,
          r.student_id,
          r.activity_id,
          a.manager_id,
          a.title AS activity_title,
          a.training_points,
          a.end_time
        FROM proof_submissions ps
        JOIN registrations r ON r.id = ps.registration_id
        JOIN activities a ON a.id = r.activity_id
        WHERE ps.id = ?`
      )
      .get(proofId) as Record<string, unknown> | undefined;

    if (!row || Number(row.manager_id) !== managerId) {
      throw new AppError('Không tìm thấy minh chứng thuộc hoạt động bạn quản lý.', 404);
    }

    const registrationId = Number(row.registration_id);
    const studentId = Number(row.student_id);
    const activityId = Number(row.activity_id);
    const points = Number(row.training_points);
    const activityTitle = String(row.activity_title);

    if (decision === 'CONFIRM') {
      if (row.status === 'CONFIRMED') {
        throw new AppError('Minh chứng này đã được xác nhận và cộng điểm trước đó.', 409);
      }

      const existingPoint = this.db
        .prepare('SELECT id FROM point_histories WHERE registration_id = ?')
        .get(registrationId);
      if (existingPoint) {
        throw new AppError('Sinh viên đã được cộng điểm cho lượt tham gia này rồi.', 409);
      }

      const semester = resolveSemester(String(row.end_time));

      this.db.exec('BEGIN');
      try {
        this.db
          .prepare(
            "UPDATE proof_submissions SET status = 'CONFIRMED', reject_reason = NULL, reviewed_at = datetime('now', '+7 hours') WHERE id = ?"
          )
          .run(proofId);

        this.db
          .prepare(
            `INSERT INTO point_histories (student_id, activity_id, registration_id, points, semester)
             VALUES (?, ?, ?, ?, ?)`
          )
          .run(studentId, activityId, registrationId, points, semester);

        this.db
          .prepare('INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, ?)')
          .run(
            studentId,
            `Đã cộng +${points} điểm rèn luyện`,
            `Quản lý đã xác nhận minh chứng hoạt động "${activityTitle}". Bạn nhận được +${points} điểm rèn luyện.`,
            'SUCCESS'
          );

        this.db.exec('COMMIT');
      } catch (err) {
        this.db.exec('ROLLBACK');
        throw err;
      }
    } else {
      if (row.status === 'CONFIRMED') {
        throw new AppError('Không thể từ chối minh chứng đã xác nhận cộng điểm.', 400);
      }
      const reason = rejectReason.trim() || 'Ảnh minh chứng chưa rõ ràng hoặc chưa đúng nội dung.';
      this.db
        .prepare(
          "UPDATE proof_submissions SET status = 'REJECTED', reject_reason = ?, reviewed_at = datetime('now', '+7 hours') WHERE id = ?"
        )
        .run(reason, proofId);

      const windowHours = this.getProofWindowHours();
      this.db
        .prepare('INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, ?)')
        .run(
          studentId,
          'Ảnh minh chứng bị từ chối',
          `Minh chứng cho "${activityTitle}" bị từ chối: ${reason}. Nếu còn trong ${windowHours}h sau khi kết thúc, bạn có thể nộp lại.`,
          'ERROR'
        );
    }

    return this.db.prepare('SELECT * FROM proof_submissions WHERE id = ?').get(proofId);
  }

  /**
   * Xác nhận hàng loạt nhiều minh chứng đang chờ duyệt trong cùng 1 hoạt động.
   */
  public bulkConfirmProofs(managerId: number, activityId: number) {
    const pendingProofs = this.db
      .prepare(
        `SELECT ps.id
         FROM proof_submissions ps
         JOIN registrations r ON r.id = ps.registration_id
         JOIN activities a ON a.id = r.activity_id
         WHERE a.id = ? AND a.manager_id = ? AND ps.status = 'SUBMITTED'`
      )
      .all(activityId, managerId) as Array<{ id: number }>;

    let confirmedCount = 0;
    for (const p of pendingProofs) {
      this.reviewProofSubmission(managerId, p.id, 'CONFIRM');
      confirmedCount++;
    }
    return { confirmedCount };
  }

  // ======================== ĐIỂM DANH NHANH BẰNG PIN 6 SỐ / QR CODE ========================

  /**
   * Quản lý mở phiên điểm danh (chế độ STATIC theo phiên hoặc ROTATING tự xoay mỗi 60s).
   */
  public openAttendanceSession(
    managerId: number,
    activityId: number,
    options: {
      mode?: AttendanceSessionMode;
      durationMinutes?: number;
      untilEnd?: boolean;
      rotateSeconds?: number;
    } = {},
    now: Date = new Date()
  ) {
    const activity = this.db
      .prepare('SELECT * FROM activities WHERE id = ? AND manager_id = ?')
      .get(activityId, managerId) as unknown as ActivityRecord | undefined;

    if (!activity) {
      throw new AppError('Không tìm thấy hoạt động thuộc quyền quản lý của bạn.', 404);
    }
    if (activity.status !== 'APPROVED') {
      throw new AppError('Chỉ có thể mở điểm danh cho hoạt động đã được Admin duyệt.', 400);
    }

    const nowMs = now.getTime();
    const endMs = new Date(activity.end_time).getTime();
    if (nowMs >= endMs) {
      throw new AppError('Hoạt động đã kết thúc, không thể mở phiên điểm danh.', 400);
    }

    const mode = options.mode ?? 'STATIC';
    if (mode !== 'STATIC' && mode !== 'ROTATING') {
      throw new AppError('Chế độ điểm danh không hợp lệ (chỉ hỗ trợ STATIC hoặc ROTATING).', 400);
    }

    const rotateSeconds = options.rotateSeconds !== undefined ? Number(options.rotateSeconds) : 60;
    if (!Number.isInteger(rotateSeconds) || rotateSeconds < 30 || rotateSeconds > 180) {
      throw new AppError('Chu kỳ xoay mã phải là số nguyên từ 30 đến 180 giây.', 400);
    }

    let expiresMs: number;
    if (options.untilEnd === true) {
      expiresMs = endMs;
    } else {
      const durationMinutes =
        options.durationMinutes !== undefined ? Number(options.durationMinutes) : 30;
      if (!Number.isInteger(durationMinutes) || durationMinutes < 5 || durationMinutes > 720) {
        throw new AppError('Thời lượng phiên điểm danh phải là số nguyên từ 5 đến 720 phút.', 400);
      }
      expiresMs = Math.min(nowMs + durationMinutes * 60 * 1000, endMs);
    }

    const nowIso = now.toISOString();
    const expiresIso = new Date(expiresMs).toISOString();
    const secret = crypto.randomBytes(24).toString('hex');
    const pinCode = mode === 'STATIC' ? String(crypto.randomInt(100000, 1000000)) : null;

    this.db.exec('BEGIN');
    let insertedId = 0;
    try {
      this.db
        .prepare(
          `UPDATE attendance_sessions
           SET is_active = 0, closed_at = ?
           WHERE activity_id = ? AND is_active = 1`
        )
        .run(nowIso, activityId);

      const res = this.db
        .prepare(
          `INSERT INTO attendance_sessions
             (activity_id, manager_id, mode, pin_code, secret, rotate_seconds, is_active, opened_at, expires_at)
           VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`
        )
        .run(activityId, managerId, mode, pinCode, secret, rotateSeconds, nowIso, expiresIso);

      insertedId = Number(res.lastInsertRowid);
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    const created = this.db
      .prepare('SELECT * FROM attendance_sessions WHERE id = ?')
      .get(insertedId) as unknown as AttendanceSessionRecord;

    return {
      session: this.formatSessionForManager(created, now),
      isBeforeStart: nowMs < new Date(activity.start_time).getTime()
    };
  }

  /**
   * Quản lý chủ động đổi sang mã PIN/QR mới ngay lập tức (vô hiệu hóa mã cũ).
   */
  public rotateAttendancePin(managerId: number, activityId: number, now: Date = new Date()) {
    const activity = this.db
      .prepare('SELECT id FROM activities WHERE id = ? AND manager_id = ?')
      .get(activityId, managerId) as { id: number } | undefined;

    if (!activity) {
      throw new AppError('Không tìm thấy hoạt động thuộc quyền quản lý của bạn.', 404);
    }

    const session = this.db
      .prepare(
        `SELECT * FROM attendance_sessions
         WHERE activity_id = ? AND is_active = 1
         ORDER BY id DESC LIMIT 1`
      )
      .get(activityId) as unknown as AttendanceSessionRecord | undefined;

    if (!session || now.getTime() > new Date(session.expires_at).getTime()) {
      if (session) {
        this.db
          .prepare('UPDATE attendance_sessions SET is_active = 0, closed_at = ? WHERE id = ?')
          .run(session.expires_at, session.id);
      }
      throw new AppError('Hiện không có phiên điểm danh nào đang mở.', 400);
    }

    const nowIso = now.toISOString();
    if (session.mode === 'STATIC') {
      let nextPin = String(crypto.randomInt(100000, 1000000));
      while (nextPin === session.pin_code) {
        nextPin = String(crypto.randomInt(100000, 1000000));
      }
      this.db
        .prepare('UPDATE attendance_sessions SET pin_code = ? WHERE id = ?')
        .run(nextPin, session.id);
    } else {
      const nextSecret = crypto.randomBytes(24).toString('hex');
      this.db
        .prepare('UPDATE attendance_sessions SET secret = ?, opened_at = ? WHERE id = ?')
        .run(nextSecret, nowIso, session.id);
    }

    const updated = this.db
      .prepare('SELECT * FROM attendance_sessions WHERE id = ?')
      .get(session.id) as unknown as AttendanceSessionRecord;

    return { session: this.formatSessionForManager(updated, now) };
  }

  /**
   * Quản lý đóng phiên điểm danh hiện tại.
   */
  public closeAttendanceSession(managerId: number, activityId: number, now: Date = new Date()) {
    const activity = this.db
      .prepare('SELECT id FROM activities WHERE id = ? AND manager_id = ?')
      .get(activityId, managerId) as { id: number } | undefined;

    if (!activity) {
      throw new AppError('Không tìm thấy hoạt động thuộc quyền quản lý của bạn.', 404);
    }

    this.db
      .prepare(
        `UPDATE attendance_sessions
         SET is_active = 0, closed_at = ?
         WHERE activity_id = ? AND is_active = 1`
      )
      .run(now.toISOString(), activityId);

    return { message: 'Đã đóng phiên điểm danh.' };
  }

  /**
   * Quản lý điểm danh thủ công cho sinh viên (trường hợp hết pin, mất mạng tại hiện trường).
   */
  public manualCheckIn(managerId: number, registrationId: number, now: Date = new Date()) {
    const reg = this.db
      .prepare(
        `SELECT r.*, a.manager_id, a.title AS activity_title, a.status AS activity_status
         FROM registrations r
         JOIN activities a ON a.id = r.activity_id
         WHERE r.id = ?`
      )
      .get(registrationId) as
      | (RegistrationRecord & {
          manager_id: number;
          activity_title: string;
          activity_status: string;
        })
      | undefined;

    if (!reg || reg.manager_id !== managerId) {
      throw new AppError('Không tìm thấy đơn đăng ký thuộc hoạt động bạn quản lý.', 404);
    }
    if (reg.activity_status !== 'APPROVED' || reg.status !== 'APPROVED') {
      throw new AppError('Chỉ có thể điểm danh sinh viên đã được duyệt tham gia hoạt động.', 400);
    }

    const existing = this.db
      .prepare('SELECT id FROM attendance_records WHERE registration_id = ?')
      .get(registrationId);
    if (existing) {
      throw new AppError('Sinh viên này đã được điểm danh có mặt trước đó.', 409);
    }

    const res = this.db
      .prepare(
        `INSERT INTO attendance_records (activity_id, registration_id, student_id, session_id, method, checked_in_at, checked_in_by)
         VALUES (?, ?, ?, NULL, 'MANUAL', ?, ?)`
      )
      .run(reg.activity_id, registrationId, reg.student_id, now.toISOString(), managerId);

    
    
    this.db
      .prepare('INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, ?)')
      .run(
        reg.student_id,
        'Quản lý đã xác nhận điểm danh có mặt',
        `Quản lý đã điểm danh thủ công cho bạn tại hoạt động "${reg.activity_title}". Quyền nộp ảnh minh chứng đã được mở khóa.`,
        'SUCCESS'
      );

    const attendance = this.db
      .prepare('SELECT * FROM attendance_records WHERE id = ?')
      .get(Number(res.lastInsertRowid)) as unknown as AttendanceRecord;

    return {
      message: 'Đã điểm danh thủ công cho sinh viên thành công.',
      attendance
    };
  }

  /**
   * Quản lý hủy trạng thái điểm danh của sinh viên (chỉ khi chưa được cộng điểm rèn luyện).
   */
  public undoManualCheckIn(managerId: number, registrationId: number) {
    const reg = this.db
      .prepare(
        `SELECT r.id, a.manager_id
         FROM registrations r
         JOIN activities a ON a.id = r.activity_id
         WHERE r.id = ?`
      )
      .get(registrationId) as { id: number; manager_id: number } | undefined;

    if (!reg || reg.manager_id !== managerId) {
      throw new AppError('Không tìm thấy đơn đăng ký thuộc hoạt động bạn quản lý.', 404);
    }

    const proof = this.db
      .prepare('SELECT status FROM proof_submissions WHERE registration_id = ?')
      .get(registrationId) as { status: string } | undefined;

    if (proof && proof.status === 'CONFIRMED') {
      throw new AppError('Không thể hủy điểm danh vì minh chứng của sinh viên đã được cộng điểm.', 400);
    }

    const existing = this.db
      .prepare('SELECT id FROM attendance_records WHERE registration_id = ?')
      .get(registrationId);

    if (!existing) {
      throw new AppError('Sinh viên này hiện chưa có trạng thái điểm danh.', 404);
    }

    this.db.prepare('DELETE FROM attendance_records WHERE registration_id = ?').run(registrationId);
    return { message: 'Đã hủy trạng thái điểm danh của sinh viên.' };
  }
}
