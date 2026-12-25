import type { SqliteDatabase } from '../db/database';
import {
  ActivityRecord,
  ActivityWaitlistRecord,
  AppError,
  RegistrationRecord,
} from '../types/models';
import {
  hasTimeOverlap,
  isWithinProofWindow,
} from '../utils/helpers';

export const CHECKIN_NOT_STARTED = 'CHECKIN_NOT_STARTED' as const;

/**
 * [UP-31] Lỗi nghiệp vụ khi cố điểm danh trước thời điểm hoạt động bắt đầu (now < start_time).
 */
export class CheckInNotStartedError extends AppError {
  public readonly code = CHECKIN_NOT_STARTED;

  constructor(
    message = 'Hoạt động chưa bắt đầu. Chỉ được phép điểm danh từ thời điểm bắt đầu hoạt động trở đi.'
  ) {
    super(message, 400);
    this.name = 'CheckInNotStartedError';
  }
}

/**
 * [UP-31] Pure helper kiểm tra thời điểm điểm danh so với start_time của hoạt động:
 * - Trước start_time (now < start_time): từ chối với mã CHECKIN_NOT_STARTED (HTTP 400).
 * - Trong và sau thời gian hoạt động (now >= start_time): hợp lệ (giữ nguyên hành vi cũ).
 */
export function evaluateAttendanceStartTime(
  activityStartTime: string | Date,
  now: Date = new Date()
): { ok: true } | { ok: false; code: typeof CHECKIN_NOT_STARTED; statusCode: 400; message: string } {
  const startMs = new Date(activityStartTime).getTime();
  if (Number.isNaN(startMs)) {
    return {
      ok: false,
      code: CHECKIN_NOT_STARTED,
      statusCode: 400,
      message: 'Thời gian bắt đầu hoạt động không hợp lệ.',
    };
  }
  if (now.getTime() < startMs) {
    return {
      ok: false,
      code: CHECKIN_NOT_STARTED,
      statusCode: 400,
      message:
        'Hoạt động chưa bắt đầu. Chỉ được phép điểm danh từ thời điểm bắt đầu hoạt động trở đi.',
    };
  }
  return { ok: true };
}

export class RegistrationProofCore {
 
  constructor(protected readonly db: SqliteDatabase) {}

  protected notifyManagerNewRegistration(activity: ActivityRecord, studentId: number): void {
    const student = this.db
      .prepare('SELECT full_name, student_code FROM users WHERE id = ?')
      .get(studentId) as { full_name: string; student_code: string };

    this.db
      .prepare('INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, ?)')
      .run(
        activity.manager_id,
        'Có sinh viên mới đăng ký hoạt động',
        `${student.full_name} (${student.student_code}) vừa đăng ký "${activity.title}" và đang chờ bạn duyệt.`,
        'INFO'
      );
  }

  public getProofWindowHours(): number {
    const row = this.db
      .prepare("SELECT value FROM system_settings WHERE key = 'PROOF_WINDOW_HOURS'")
      .get() as { value: string } | undefined;
    const parsed = row ? Number(row.value) : 48;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 48;
  }

  public getCancelCutoffHours(): number {
    const row = this.db
      .prepare("SELECT value FROM system_settings WHERE key = 'CANCEL_CUTOFF_HOURS'")
      .get() as { value: string } | undefined;
    const parsed = row ? Number(row.value) : 24;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 24;
  }

  public isCheckInRequiredForProof(): boolean {
    const row = this.db
      .prepare("SELECT value FROM system_settings WHERE key = 'REQUIRE_CHECKIN_FOR_PROOF'")
      .get() as { value: string } | undefined;
    if (!row) return true;
    return row.value !== '0';
  }

  protected notifyNextWaiterIfSlotAvailable(activityId: number, now: Date = new Date()): void {
    const activity = this.db
      .prepare(
        `SELECT id, title, status, start_time, registration_deadline, max_participants
         FROM activities
         WHERE id = ?`
      )
      .get(activityId) as
      | Pick<
          ActivityRecord,
          'id' | 'title' | 'status' | 'start_time' | 'registration_deadline' | 'max_participants'
        >
      | undefined;

    if (!activity || activity.status !== 'APPROVED') {
      return;
    }

    const nowMs = now.getTime();
    if (
      nowMs >= new Date(activity.start_time).getTime() ||
      nowMs >= new Date(activity.registration_deadline).getTime()
    ) {
      return;
    }

    if (this.getApprovedSlotCount(activityId) >= activity.max_participants) {
      return;
    }

    const nextWaiter = this.db
      .prepare(
        `SELECT * FROM activity_waitlists
         WHERE activity_id = ? AND status = 'WAITING'
         ORDER BY created_at ASC, id ASC
         LIMIT 1`
      )
      .get(activityId) as unknown as ActivityWaitlistRecord | undefined;

    if (!nextWaiter) {
      return;
    }

    const nowIso = now.toISOString();
    this.db
      .prepare(
        `UPDATE activity_waitlists
         SET status = 'NOTIFIED', notified_at = ?, updated_at = ?
         WHERE id = ?`
      )
      .run(nowIso, nowIso, nextWaiter.id);

    this.db
      .prepare('INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, ?)')
      .run(
        nextWaiter.student_id,
        'Hoạt động trong danh sách chờ đã có chỗ trống!',
        `Hoạt động "${activity.title}" vừa có 1 chỗ trống do có sinh viên hủy đăng ký. Bạn đang đứng đầu hàng chờ, hãy vào đăng ký tham gia ngay!`,
        'SUCCESS'
      );
  }

  protected markWaitlistPromoted(activityId: number, studentId: number, now: Date): void {
    this.db
      .prepare(
        `UPDATE activity_waitlists
         SET status = 'PROMOTED', updated_at = ?
         WHERE activity_id = ? AND student_id = ? AND status IN ('WAITING', 'NOTIFIED')`
      )
      .run(now.toISOString(), activityId, studentId);
  }

  protected getApprovedSlotCount(activityId: number): number {
    const row = this.db
      .prepare(
        `SELECT COUNT(*) AS cnt
         FROM registrations
         WHERE activity_id = ? AND status IN ('APPROVED', 'CANCEL_REQUESTED')`
      )
      .get(activityId) as { cnt: number };
    return Number(row.cnt || 0);
  }

  /**
   * Kiểm tra xem sinh viên có bị trùng giờ với hoạt động nào đang chờ duyệt hoặc đã duyệt không.
   */
  public checkScheduleConflicts(studentId: number, targetActivity: ActivityRecord) {
    const existing = this.db
      .prepare(
        `SELECT a.id, a.title, a.start_time, a.end_time, r.status
         FROM registrations r
         JOIN activities a ON a.id = r.activity_id
         WHERE r.student_id = ?
           AND r.status IN ('PENDING', 'APPROVED', 'CANCEL_REQUESTED')
           AND a.id != ?
           AND a.status = 'APPROVED'`
      )
      .all(studentId, targetActivity.id) as Array<{
      id: number;
      title: string;
      start_time: string;
      end_time: string;
      status: string;
    }>;

    return existing.filter((item) =>
      hasTimeOverlap(targetActivity.start_time, targetActivity.end_time, item.start_time, item.end_time)
    );
  }

  /**
   * Sinh viên đăng ký hoạt động (mặc định trạng thái PENDING - phải chờ Quản lý duyệt).
   */
  public registerActivity(
    studentId: number,
    activityId: number,
    noteToManager = '',
    now: Date = new Date()
  ) {
    const activity = this.db
      .prepare('SELECT * FROM activities WHERE id = ?')
      .get(activityId) as unknown as ActivityRecord | undefined;

    if (!activity) {
      throw new AppError('Không tìm thấy hoạt động.', 404);
    }
    if (activity.status !== 'APPROVED') {
      throw new AppError('Hoạt động này hiện chưa được mở đăng ký.', 400);
    }

    const nowMs = now.getTime();
    if (nowMs >= new Date(activity.start_time).getTime()) {
      throw new AppError('Hoạt động đã bắt đầu hoặc kết thúc, không thể đăng ký.', 400);
    }
    if (nowMs >= new Date(activity.registration_deadline).getTime()) {
      throw new AppError('Đã quá hạn đăng ký tham gia hoạt động này.', 400);
    }

    const approvedCount = this.getApprovedSlotCount(activityId);
    if (approvedCount >= activity.max_participants) {
      throw new AppError('Hoạt động này đã đủ số lượng sinh viên được duyệt.', 400);
    }

    const existingReg = this.db
      .prepare('SELECT * FROM registrations WHERE activity_id = ? AND student_id = ?')
      .get(activityId, studentId) as unknown as RegistrationRecord | undefined;

    if (existingReg) {
      if (['PENDING', 'APPROVED', 'CANCEL_REQUESTED'].includes(existingReg.status)) {
        throw new AppError('Bạn đã đăng ký hoạt động này rồi.', 409);
      }

      // Nếu trước đó đã rút đơn / hủy / bị từ chối thì cho phép đăng ký lại với trạng thái PENDING
      this.db
        .prepare(
          `UPDATE registrations
           SET status = 'PENDING',
               note_to_manager = ?,
               cancel_reason = NULL,
               reject_reason = NULL,
               registered_at = datetime('now', '+7 hours'),
               updated_at = datetime('now', '+7 hours')
           WHERE id = ?`
        )
        .run(noteToManager.trim() || null, existingReg.id);

      const updated = this.db
        .prepare('SELECT * FROM registrations WHERE id = ?')
        .get(existingReg.id) as unknown as RegistrationRecord;

      this.notifyManagerNewRegistration(activity, studentId);
      this.markWaitlistPromoted(activityId, studentId, now);
      const conflicts = this.checkScheduleConflicts(studentId, activity);
      return { registration: updated, scheduleConflicts: conflicts };
    }

    const res = this.db
      .prepare(
        `INSERT INTO registrations (activity_id, student_id, note_to_manager, status)
         VALUES (?, ?, ?, 'PENDING')`
      )
      .run(activityId, studentId, noteToManager.trim() || null);

    const created = this.db
      .prepare('SELECT * FROM registrations WHERE id = ?')
      .get(Number(res.lastInsertRowid)) as unknown as RegistrationRecord;

    this.notifyManagerNewRegistration(activity, studentId);
    this.markWaitlistPromoted(activityId, studentId, now);

    const conflicts = this.checkScheduleConflicts(studentId, activity);
    return {
      registration: created,
      scheduleConflicts: conflicts
    };
  }

  /**
   * Sinh viên bấm Hủy đăng ký trên Thời khóa biểu:
   * - Nếu đơn đang ở trạng thái PENDING (chưa được Quản lý duyệt) -> RÚT ĐƠN NGAY LẬP TỨC (CANCELLED).
   * - Nếu đơn đã ở trạng thái APPROVED -> chuyển sang CANCEL_REQUESTED (Chờ Quản lý hoạt động đồng ý).
   */
  public studentCancelRegistration(
    studentId: number,
    registrationId: number,
    reason = '',
    now: Date = new Date()
  ) {
    const reg = this.db
      .prepare(
        `SELECT r.*, a.title AS activity_title, a.manager_id, a.status AS activity_status, a.start_time, a.end_time
         FROM registrations r
         JOIN activities a ON a.id = r.activity_id
         WHERE r.id = ? AND r.student_id = ?`
      )
      .get(registrationId, studentId) as
      | (RegistrationRecord & {
          activity_title: string;
          manager_id: number;
          activity_status: string;
          start_time: string;
          end_time: string;
        })
      | undefined;

    if (!reg) {
      throw new AppError('Không tìm thấy đăng ký hoạt động.', 404);
    }
    if (reg.activity_status === 'CANCELLED') {
      throw new AppError('Hoạt động này đã bị hủy bởi ban tổ chức.', 400);
    }
    if (now.getTime() >= new Date(reg.end_time).getTime()) {
      throw new AppError('Hoạt động đã kết thúc, không thể hủy đăng ký.', 400);
    }

    if (reg.status === 'PENDING') {
      this.db
        .prepare(
          `UPDATE registrations
           SET status = 'CANCELLED', cancel_reason = ?, updated_at = datetime('now', '+7 hours')
           WHERE id = ?`
        )
        .run(reason.trim() || 'Sinh viên tự rút đơn khi đang chờ duyệt', registrationId);

      const updated = this.db
        .prepare('SELECT * FROM registrations WHERE id = ?')
        .get(registrationId) as unknown as RegistrationRecord;

      return {
        mode: 'IMMEDIATE_WITHDRAW' as const,
        message: 'Đã rút đơn đăng ký thành công vì đơn chưa được Quản lý duyệt.',
        registration: updated
      };
    }

    if (reg.status === 'APPROVED') {
      const startMs = new Date(reg.start_time).getTime();
      if (now.getTime() >= startMs) {
        throw new AppError('Hoạt động đã bắt đầu diễn ra, không thể gửi yêu cầu hủy đăng ký.', 400);
      }
      const cutoffHours = this.getCancelCutoffHours();
      const msUntilStart = startMs - now.getTime();
      if (msUntilStart < cutoffHours * 60 * 60 * 1000) {
        throw new AppError(
          `Không cho phép gửi yêu cầu hủy đăng ký khi cách giờ bắt đầu dưới ${cutoffHours} tiếng. Vui lòng liên hệ trực tiếp Quản lý qua số điện thoại.`,
          400
        );
      }
      if (!reason || !reason.trim()) {
        throw new AppError('Vui lòng nhập lý do hủy để gửi Quản lý hoạt động xem xét đồng ý.', 400);
      }

      this.db
        .prepare(
          `UPDATE registrations
           SET status = 'CANCEL_REQUESTED', cancel_reason = ?, updated_at = datetime('now', '+7 hours')
           WHERE id = ?`
        )
        .run(reason.trim(), registrationId);

      const student = this.db
        .prepare('SELECT full_name, student_code FROM users WHERE id = ?')
        .get(studentId) as { full_name: string; student_code: string };

      this.db
        .prepare('INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, ?)')
        .run(
          reg.manager_id,
          'Sinh viên xin hủy đăng ký hoạt động',
          `${student.full_name} (${student.student_code}) xin hủy tham gia "${reg.activity_title}". Lý do: ${reason.trim()}`,
          'WARNING'
        );

      const updated = this.db
        .prepare('SELECT * FROM registrations WHERE id = ?')
        .get(registrationId) as unknown as RegistrationRecord;

      return {
        mode: 'PENDING_MANAGER_APPROVAL' as const,
        message: 'Đã gửi yêu cầu hủy đăng ký. Vui lòng chờ Quản lý hoạt động đồng ý (hoặc gọi SĐT quản lý để trao đổi).',
        registration: updated
      };
    }

    throw new AppError('Trạng thái đăng ký hiện tại không thể thực hiện hủy.', 400);
  }

  /**
   * Sinh viên gửi ảnh minh chứng cho hoạt động đã kết thúc trong vòng 2 ngày (48h).
   */
  public submitProof(
    studentId: number,
    registrationId: number,
    imageUrl: string,
    description = '',
    now: Date = new Date()
  ) {
    if (!imageUrl || !imageUrl.trim()) {
      throw new AppError('Vui lòng tải lên hoặc chọn ảnh minh chứng.', 400);
    }

    const reg = this.db
      .prepare(
        `SELECT r.*, a.end_time, a.title AS activity_title, a.manager_id, a.status AS activity_status
         FROM registrations r
         JOIN activities a ON a.id = r.activity_id
         WHERE r.id = ? AND r.student_id = ?`
      )
      .get(registrationId, studentId) as
      | (RegistrationRecord & {
          end_time: string;
          activity_title: string;
          manager_id: number;
          activity_status: string;
        })
      | undefined;

    if (!reg) {
      throw new AppError('Không tìm thấy lượt đăng ký hợp lệ.', 404);
    }
    if (reg.status !== 'APPROVED' || reg.activity_status !== 'APPROVED') {
      throw new AppError('Bạn chỉ có thể nộp minh chứng cho hoạt động đã được duyệt tham gia.', 400);
    }

    const windowHours = this.getProofWindowHours();
    const win = isWithinProofWindow(reg.end_time, now, windowHours);
    if (!win.ended) {
      throw new AppError('Hoạt động chưa kết thúc, chưa thể nộp ảnh minh chứng.', 400);
    }
    if (!win.withinWindow) {
      throw new AppError(`Đã quá thời hạn ${windowHours} giờ kể từ lúc hoạt động kết thúc.`, 400);
    }

    if (this.isCheckInRequiredForProof()) {
      const checkedIn = this.db
        .prepare('SELECT id FROM attendance_records WHERE registration_id = ?')
        .get(registrationId);
      if (!checkedIn) {
        throw new AppError(
          'Bạn chưa điểm danh có mặt tại sự kiện (PIN/QR) nên chưa được mở khóa quyền nộp ảnh minh chứng. Vui lòng liên hệ Quản lý nếu có sự cố.',
          403
        );
      }
    }

    const existingProof = this.db
      .prepare('SELECT * FROM proof_submissions WHERE registration_id = ?')
      .get(registrationId) as Record<string, unknown> | undefined;

    if (existingProof) {
      if (existingProof.status === 'CONFIRMED') {
        throw new AppError('Minh chứng này đã được Quản lý xác nhận và cộng điểm.', 400);
      }

      this.db
        .prepare(
          `UPDATE proof_submissions
           SET image_url = ?, description = ?, status = 'SUBMITTED', reject_reason = NULL, submitted_at = datetime('now', '+7 hours'), reviewed_at = NULL
           WHERE registration_id = ?`
        )
        .run(imageUrl.trim(), description.trim() || null, registrationId);
    } else {
      this.db
        .prepare(
          `INSERT INTO proof_submissions (registration_id, image_url, description, status)
           VALUES (?, ?, ?, 'SUBMITTED')`
        )
        .run(registrationId, imageUrl.trim(), description.trim() || null);
    }

    this.db
      .prepare('INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, ?)')
      .run(
        reg.manager_id,
        'Có ảnh minh chứng mới cần xác nhận',
        `Sinh viên vừa nộp ảnh minh chứng cho hoạt động "${reg.activity_title}".`,
        'INFO'
      );

    return this.db
      .prepare('SELECT * FROM proof_submissions WHERE registration_id = ?')
      .get(registrationId);
  }
/**
   * [UP-10] Cho phép sinh viên sửa lời nhắn gửi Quản lý khi đơn vẫn đang ở trạng thái PENDING.
   */
  updateRegistrationNote(registrationId: number, studentId: number, noteToManager: string) {
    const reg = this.db
      .prepare(`SELECT id, student_id, status FROM registrations WHERE id = ?`)
      .get(registrationId) as { id: number; student_id: number; status: string } | undefined;

    if (!reg) {
      throw new AppError('Không tìm thấy đơn đăng ký.', 404);
    }
    if (reg.student_id !== studentId) {
      throw new AppError('Bạn không có quyền chỉnh sửa đơn đăng ký của người khác.', 403);
    }
    if (reg.status !== 'PENDING') {
      throw new AppError('Chỉ được sửa lời nhắn khi đơn đang ở trạng thái chờ duyệt (PENDING).', 400);
    }

    const cleanedNote = (noteToManager ?? '').trim();
    if (cleanedNote.length > 500) {
      throw new AppError('Lời nhắn gửi Quản lý không được vượt quá 500 ký tự.', 400);
    }

    const nowIso = new Date().toISOString();
    this.db
      .prepare(`UPDATE registrations SET note_to_manager = ?, updated_at = ? WHERE id = ?`)
      .run(cleanedNote || null, nowIso, registrationId);

    return this.db
      .prepare(`SELECT * FROM registrations WHERE id = ?`)
      .get(registrationId);
  }

  /**
   * [UP-10] Cho phép sinh viên rút lại yêu cầu xin hủy (CANCEL_REQUESTED -> APPROVED)
   * nếu Quản lý chưa duyệt hủy và hoạt động chưa bắt đầu.
   */
  withdrawCancelRequest(registrationId: number, studentId: number, now: Date = new Date()) {
    const row = this.db
      .prepare(`
        SELECT r.id, r.student_id, r.status, a.start_time, a.status AS activity_status
        FROM registrations r
        JOIN activities a ON a.id = r.activity_id
        WHERE r.id = ?
      `)
      .get(registrationId) as
      | {
          id: number;
          student_id: number;
          status: string;
          start_time: string;
          activity_status: string;
        }
      | undefined;

    if (!row) {
      throw new AppError('Không tìm thấy đơn đăng ký.', 404);
    }
    if (row.student_id !== studentId) {
      throw new AppError('Bạn không có quyền thao tác trên đơn đăng ký này.', 403);
    }
    if (row.status !== 'CANCEL_REQUESTED') {
      throw new AppError('Chỉ có thể rút lại khi đơn đang ở trạng thái chờ duyệt hủy (CANCEL_REQUESTED).', 400);
    }
    if (row.activity_status === 'CANCELLED') {
      throw new AppError('Hoạt động đã bị hủy nên không thể khôi phục đăng ký.', 400);
    }
    if (new Date(row.start_time).getTime() <= now.getTime()) {
      throw new AppError('Hoạt động đã bắt đầu nên không thể rút lại yêu cầu hủy.', 400);
    }

    const nowIso = now.toISOString();
    this.db
      .prepare(`
        UPDATE registrations
        SET status = 'APPROVED', cancel_reason = NULL, updated_at = ?
        WHERE id = ?
      `)
      .run(nowIso, registrationId);

    return this.db
      .prepare(`SELECT * FROM registrations WHERE id = ?`)
      .get(registrationId);
  }
}
