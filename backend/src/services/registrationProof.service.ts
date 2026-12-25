import {
  ActivityRecord,
  ActivityWaitlistRecord,
  AppError,
  AttendanceRecord,
  AttendanceSessionRecord,
  RegistrationRecord,
} from '../types/models';
import {
  computeRotatingPin,
  isWithinProofWindow,
  timingSafePinEqual,
} from '../utils/helpers';
import { sanitizeStudentForManager } from './authUser.service';
import { CheckInNotStartedError, evaluateAttendanceStartTime } from './registrationProof.core';
import { RegistrationProofReview } from './registrationProof.review';

export {
  CHECKIN_NOT_STARTED,
  CheckInNotStartedError,
  evaluateAttendanceStartTime,
  RegistrationProofCore,
} from './registrationProof.core';
export { RegistrationProofReview } from './registrationProof.review';

export interface DeadlineAlertStatus {
  hoursRemaining: number;
  isUrgent: boolean;
  isExpired: boolean;
}

/**
 * [UP-12] Đánh giá trạng thái đếm ngược hạn nộp minh chứng (cửa sổ 48h, cảnh báo khẩn < 6h).
 */
export function evaluateProofDeadlineAlert(
  activityEndTime: string | Date,
  windowHours = 48,
  urgentThresholdHours = 6,
  now: Date = new Date()
): DeadlineAlertStatus {
  const deadlineMs = new Date(activityEndTime).getTime() + windowHours * 60 * 60 * 1000;
  const remainingHours = (deadlineMs - now.getTime()) / (60 * 60 * 1000);
  if (remainingHours <= 0) {
    return { hoursRemaining: 0, isUrgent: false, isExpired: true };
  }
  return {
    hoursRemaining: Number(remainingHours.toFixed(2)),
    isUrgent: remainingHours < urgentThresholdHours,
    isExpired: false,
  };
}

/**
 * [UP-12] Tính số giờ còn lại tới mốc khóa hủy 24h trước giờ bắt đầu hoạt động.
 */
export function evaluateCancelCutoffCountdown(
  activityStartTime: string | Date,
  cutoffHours = 24,
  now: Date = new Date()
): { hoursUntilLock: number; isLocked: boolean; isNearLock: boolean } {
  const lockAtMs = new Date(activityStartTime).getTime() - cutoffHours * 60 * 60 * 1000;
  const hoursUntilLock = (lockAtMs - now.getTime()) / (60 * 60 * 1000);
  if (hoursUntilLock <= 0) {
    return { hoursUntilLock: 0, isLocked: true, isNearLock: false };
  }
  return {
    hoursUntilLock: Number(hoursUntilLock.toFixed(2)),
    isLocked: false,
    isNearLock: hoursUntilLock <= 24,
  };
}

export class RegistrationProofService extends RegistrationProofReview {

  /**
   * Sinh viên đăng ký vào danh sách chờ FIFO khi hoạt động đã đủ số lượng duyệt tối đa.
   */
  public joinWaitlist(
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
      throw new AppError('Hoạt động này hiện chưa được mở.', 400);
    }

    const nowMs = now.getTime();
    if (nowMs >= new Date(activity.start_time).getTime()) {
      throw new AppError('Hoạt động đã bắt đầu hoặc kết thúc, không thể vào danh sách chờ.', 400);
    }
    if (nowMs >= new Date(activity.registration_deadline).getTime()) {
      throw new AppError('Đã quá hạn đăng ký tham gia hoạt động này.', 400);
    }

    const approvedCount = this.getApprovedSlotCount(activityId);
    if (approvedCount < activity.max_participants) {
      throw new AppError('Hoạt động vẫn còn chỗ trống, bạn có thể đăng ký tham gia trực tiếp.', 400);
    }

    const existingReg = this.db
      .prepare('SELECT status FROM registrations WHERE activity_id = ? AND student_id = ?')
      .get(activityId, studentId) as { status: string } | undefined;

    if (existingReg && ['PENDING', 'APPROVED', 'CANCEL_REQUESTED'].includes(existingReg.status)) {
      throw new AppError('Bạn đã đăng ký hoạt động này rồi.', 409);
    }

    const existingWait = this.db
      .prepare('SELECT * FROM activity_waitlists WHERE activity_id = ? AND student_id = ?')
      .get(activityId, studentId) as unknown as ActivityWaitlistRecord | undefined;

    const nowIso = now.toISOString();
    const trimmedNote = noteToManager.trim() || null;
    let waitlistId: number;

    if (existingWait) {
      if (existingWait.status === 'WAITING' || existingWait.status === 'NOTIFIED') {
        throw new AppError('Bạn đã có tên trong danh sách chờ của hoạt động này.', 409);
      }

      this.db
        .prepare(
          `UPDATE activity_waitlists
           SET status = 'WAITING',
               note_to_manager = ?,
               notified_at = NULL,
               created_at = ?,
               updated_at = ?
           WHERE id = ?`
        )
        .run(trimmedNote, nowIso, nowIso, existingWait.id);
      waitlistId = existingWait.id;
    } else {
      const insertRes = this.db
        .prepare(
          `INSERT INTO activity_waitlists (activity_id, student_id, note_to_manager, status, created_at, updated_at)
           VALUES (?, ?, ?, 'WAITING', ?, ?)`
        )
        .run(activityId, studentId, trimmedNote, nowIso, nowIso);
      waitlistId = Number(insertRes.lastInsertRowid);
    }

    const waitlist = this.db
      .prepare('SELECT * FROM activity_waitlists WHERE id = ?')
      .get(waitlistId) as unknown as ActivityWaitlistRecord;

    const posRow = this.db
      .prepare(
        `SELECT COUNT(*) AS pos
         FROM activity_waitlists
         WHERE activity_id = ?
           AND status = 'WAITING'
           AND (created_at < ? OR (created_at = ? AND id <= ?))`
      )
      .get(activityId, waitlist.created_at, waitlist.created_at, waitlist.id) as { pos: number };

    const queuePosition = Number(posRow.pos || 1);

    return {
      waitlist,
      queuePosition,
      message: `Đã đăng ký danh sách chờ thành công (Vị trí #${queuePosition}). Hệ thống sẽ tự động gửi thông báo khi có chỗ trống.`
    };
  }

  /**
   * Sinh viên rời khỏi danh sách chờ của một hoạt động.
   * Nếu người rời đi đang ở trạng thái NOTIFIED (vừa được nhường chỗ), tự động chuyển lượt cho người kế tiếp.
   */
  public leaveWaitlist(studentId: number, activityId: number, now: Date = new Date()): { message: string } {
    const existing = this.db
      .prepare(
        `SELECT id, status FROM activity_waitlists
         WHERE activity_id = ? AND student_id = ? AND status IN ('WAITING', 'NOTIFIED')`
      )
      .get(activityId, studentId) as { id: number; status: string } | undefined;

    if (!existing) {
      throw new AppError('Bạn không có trong danh sách chờ của hoạt động này.', 404);
    }

    this.db
      .prepare(
        `UPDATE activity_waitlists
         SET status = 'CANCELLED', updated_at = ?
         WHERE id = ?`
      )
      .run(now.toISOString(), existing.id);

    if (existing.status === 'NOTIFIED') {
      this.notifyNextWaiterIfSlotAvailable(activityId, now);
    }

    return { message: 'Đã rời khỏi danh sách chờ thành công.' };
  }

  /**
   * Lấy danh sách hoạt động sinh viên đang chờ chỗ (WAITING | NOTIFIED) kèm vị trí FIFO.
   */
  public getStudentWaitlists(studentId: number) {
    const rows = this.db
      .prepare(
        `SELECT
          w.id AS waitlist_id,
          w.activity_id,
          w.note_to_manager,
          w.status AS waitlist_status,
          w.notified_at,
          w.created_at,
          a.title,
          a.location,
          a.cover_image,
          a.start_time,
          a.end_time,
          a.registration_deadline,
          a.training_points,
          a.max_participants,
          a.status AS activity_status,
          u.full_name AS manager_name,
          u.phone AS manager_phone,
          (
            SELECT COUNT(*) FROM registrations r
            WHERE r.activity_id = a.id AND r.status IN ('APPROVED', 'CANCEL_REQUESTED')
          ) AS approved_count,
          (
            SELECT COUNT(*) FROM activity_waitlists w3
            WHERE w3.activity_id = a.id AND w3.status IN ('WAITING', 'NOTIFIED')
          ) AS waitlist_count,
          CASE
            WHEN w.status = 'NOTIFIED' THEN 1
            ELSE (
              SELECT COUNT(*) FROM activity_waitlists w2
              WHERE w2.activity_id = w.activity_id
                AND w2.status = 'WAITING'
                AND (w2.created_at < w.created_at OR (w2.created_at = w.created_at AND w2.id <= w.id))
            )
          END AS queue_position
        FROM activity_waitlists w
        JOIN activities a ON a.id = w.activity_id
        JOIN users u ON u.id = a.manager_id
        WHERE w.student_id = ?
          AND w.status IN ('WAITING', 'NOTIFIED')
        ORDER BY w.created_at ASC, w.id ASC`
      )
      .all(studentId) as Array<Record<string, unknown>>;

    return rows.map((row) => {
      const approvedCount = Number(row.approved_count || 0);
      const maxP = Number(row.max_participants || 0);
      return {
        ...row,
        approved_count: approvedCount,
        available_slots: Math.max(0, maxP - approvedCount),
        waitlist_count: Number(row.waitlist_count || 0),
        queue_position: Number(row.queue_position || 1)
      };
    });
  }

  /**
   * Lấy Thời khóa biểu của sinh viên: gồm hoạt động đã đăng ký + SĐT Quản lý hoạt động ngay bên cạnh
   * + trạng thái điểm danh có mặt (PIN/QR/Thủ công).
   */
  public getStudentSchedule(studentId: number, now: Date = new Date()) {
    const nowIso = now.toISOString();
    return this.db
      .prepare(
        `SELECT
          r.id AS registration_id,
          r.status AS registration_status,
          r.note_to_manager,
          r.cancel_reason,
          r.reject_reason,
          r.registered_at,
          a.id AS activity_id,
          a.title,
          a.description,
          a.cover_image,
          a.location,
          a.start_time,
          a.end_time,
          a.training_points,
          a.max_participants,
          a.status AS activity_status,
          u.full_name AS manager_name,
          u.phone AS manager_phone,
          ar.checked_in_at AS checked_in_at,
          ar.method AS checkin_method,
          EXISTS(
            SELECT 1 FROM attendance_sessions s
            WHERE s.activity_id = a.id AND s.is_active = 1 AND s.expires_at > ?
          ) AS has_active_checkin_session
        FROM registrations r
        JOIN activities a ON a.id = r.activity_id
        JOIN users u ON u.id = a.manager_id
        LEFT JOIN attendance_records ar ON ar.registration_id = r.id
        WHERE r.student_id = ?
        ORDER BY a.start_time ASC`
      )
      .all(nowIso, studentId);
  }

  /**
   * QUY TẮC 2 NGÀY (48H) ĐỐI VỚI SINH VIÊN:
   * Chỉ trả về các hoạt động đã diễn ra xong (end_time <= now) mà sinh viên ĐÃ ĐƯỢC DUYỆT tham gia,
   * VÀ vẫn còn nằm trong 48 giờ (2 ngày) kể từ lúc kết thúc. Hết 48h tự động biến mất!
   */
  public getEndedActivitiesForStudent(studentId: number, now: Date = new Date()) {
    const windowHours = this.getProofWindowHours();
    const requireCheckIn = this.isCheckInRequiredForProof();

    const rows = this.db
      .prepare(
        `SELECT
          r.id AS registration_id,
          a.id AS activity_id,
          a.title,
          a.location,
          a.cover_image,
          a.start_time,
          a.end_time,
          a.training_points,
          u.full_name AS manager_name,
          u.phone AS manager_phone,
          ar.checked_in_at AS checked_in_at,
          ar.method AS checkin_method,
          ps.id AS proof_id,
          ps.image_url AS proof_image_url,
          ps.description AS proof_description,
          ps.status AS proof_status,
          ps.reject_reason AS proof_reject_reason,
          ps.submitted_at AS proof_submitted_at
        FROM registrations r
        JOIN activities a ON a.id = r.activity_id
        JOIN users u ON u.id = a.manager_id
        LEFT JOIN attendance_records ar ON ar.registration_id = r.id
        LEFT JOIN proof_submissions ps ON ps.registration_id = r.id
        WHERE r.student_id = ?
          AND r.status = 'APPROVED'
          AND a.status = 'APPROVED'
        ORDER BY a.end_time DESC`
      )
      .all(studentId) as Array<Record<string, unknown>>;

    return rows
      .map((row) => {
        const win = isWithinProofWindow(String(row.end_time), now, windowHours);
        const isCheckedIn = Boolean(row.checked_in_at);
        return {
          ...row,
          is_checked_in: isCheckedIn,
          can_submit_proof: !requireCheckIn || isCheckedIn,
          remaining_ms: win.remainingMs,
          expires_at: win.expiresAt,
          _withinWindow: win.withinWindow
        };
      })
      .filter((item) => item._withinWindow)
      .map(({ _withinWindow, ...rest }) => rest);
  }

  /**
   * Quản lý xem danh sách các hoạt động đã kết thúc kèm sinh viên & ảnh minh chứng (email SV vẫn bị ẩn).
   */
  public getEndedActivitiesForManager(managerId: number, now: Date = new Date()) {
    const nowIso = now.toISOString();
    const activities = this.db
      .prepare(
        `SELECT * FROM activities
         WHERE manager_id = ? AND status = 'APPROVED' AND end_time <= ?
         ORDER BY end_time DESC`
      )
      .all(managerId, nowIso) as unknown as ActivityRecord[];

    return activities.map((activity) => {
      const participantsRaw = this.db
        .prepare(
          `SELECT
            r.id AS registration_id,
            r.note_to_manager,
            u.id AS student_id,
            u.email,
            u.full_name,
            u.student_code,
            u.phone,
            u.dob,
            u.avatar_url,
            ps.id AS proof_id,
            ps.image_url AS proof_image_url,
            ps.description AS proof_description,
            ps.status AS proof_status,
            ps.reject_reason AS proof_reject_reason,
            ps.submitted_at AS proof_submitted_at,
            ps.reviewed_at AS proof_reviewed_at,
            ar.checked_in_at AS checked_in_at,
            ar.method AS checkin_method
          FROM registrations r
          JOIN users u ON u.id = r.student_id
          LEFT JOIN proof_submissions ps ON ps.registration_id = r.id
          LEFT JOIN attendance_records ar ON ar.registration_id = r.id
          WHERE r.activity_id = ? AND r.status = 'APPROVED'
          ORDER BY CASE WHEN ps.status = 'SUBMITTED' THEN 0 WHEN ps.id IS NOT NULL THEN 1 ELSE 2 END, u.full_name ASC`
        )
        .all(activity.id) as Array<Record<string, unknown>>;

      const participants = participantsRaw.map((p) => sanitizeStudentForManager(p));
      return {
        ...activity,
        participants
      };
    });
  }

  /**
   * Lấy trạng thái phiên điểm danh hiện tại & danh sách có mặt / vắng mặt cho Quản lý (luôn ẩn Email SV).
   */
  public getManagerAttendanceState(managerId: number, activityId: number, now: Date = new Date()) {
    const activity = this.db
      .prepare('SELECT id FROM activities WHERE id = ? AND manager_id = ?')
      .get(activityId, managerId) as { id: number } | undefined;

    if (!activity) {
      throw new AppError('Không tìm thấy hoạt động thuộc quyền quản lý của bạn.', 404);
    }

    const rawSession = this.db
      .prepare(
        `SELECT * FROM attendance_sessions
         WHERE activity_id = ? AND is_active = 1
         ORDER BY id DESC LIMIT 1`
      )
      .get(activityId) as unknown as AttendanceSessionRecord | undefined;

    let session: ReturnType<RegistrationProofService['formatSessionForManager']> | null = null;
    if (rawSession) {
      if (now.getTime() > new Date(rawSession.expires_at).getTime()) {
        this.db
          .prepare('UPDATE attendance_sessions SET is_active = 0, closed_at = ? WHERE id = ?')
          .run(rawSession.expires_at, rawSession.id);
      } else {
        session = this.formatSessionForManager(rawSession, now);
      }
    }

    const rawRows = this.db
      .prepare(
        `SELECT
          r.id AS registration_id,
          r.status AS registration_status,
          u.id AS student_id,
          u.email,
          u.full_name,
          u.student_code,
          u.phone,
          ar.id AS attendance_id,
          ar.method AS checkin_method,
          ar.checked_in_at,
          ps.status AS proof_status
        FROM registrations r
        JOIN users u ON u.id = r.student_id
        LEFT JOIN attendance_records ar ON ar.registration_id = r.id
        LEFT JOIN proof_submissions ps ON ps.registration_id = r.id
        WHERE r.activity_id = ? AND r.status IN ('APPROVED', 'CANCEL_REQUESTED')
        ORDER BY CASE WHEN ar.id IS NOT NULL THEN 0 ELSE 1 END, u.full_name ASC`
      )
      .all(activityId) as Array<Record<string, unknown>>;

    const records = rawRows.map((row) => sanitizeStudentForManager(row));
    const totalApproved = records.length;
    const checkedInCount = records.filter((r) => Boolean(r.checked_in_at)).length;

    return {
      session,
      summary: {
        totalApproved,
        checkedInCount,
        absentCount: Math.max(0, totalApproved - checkedInCount)
      },
      records,
      server_time: now.toISOString(),
      requireCheckInForProof: this.isCheckInRequiredForProof()
    };
  }

  /**
   * Sinh viên tự điểm danh bằng mã PIN 6 số hoặc quét QR Code.
   */
  public studentCheckIn(
    studentId: number,
    activityId: number,
    pinInput: string,
    method: 'PIN' | 'QR' = 'PIN',
    now: Date = new Date()
  ) {
    const pin = String(pinInput ?? '').trim();
    if (!/^\d{6}$/.test(pin)) {
      throw new AppError('Mã PIN điểm danh phải gồm đúng 6 chữ số.', 400);
    }

    const activity = this.db
      .prepare('SELECT * FROM activities WHERE id = ?')
      .get(activityId) as unknown as ActivityRecord | undefined;

    if (!activity) {
      throw new AppError('Không tìm thấy hoạt động.', 404);
    }
    if (activity.status !== 'APPROVED') {
      throw new AppError('Hoạt động này không ở trạng thái được phép điểm danh.', 400);
    }

    const reg = this.db
      .prepare('SELECT * FROM registrations WHERE activity_id = ? AND student_id = ?')
      .get(activityId, studentId) as unknown as RegistrationRecord | undefined;

    if (!reg || reg.status !== 'APPROVED') {
      throw new AppError('Bạn chưa được duyệt tham gia hoạt động này nên không thể điểm danh.', 403);
    }

    const existingAttendance = this.db
      .prepare('SELECT * FROM attendance_records WHERE registration_id = ?')
      .get(reg.id) as unknown as AttendanceRecord | undefined;

    if (existingAttendance) {
      throw new AppError('Bạn đã điểm danh có mặt cho hoạt động này rồi.', 409);
    }

    const session = this.db
      .prepare(
        `SELECT * FROM attendance_sessions
         WHERE activity_id = ? AND is_active = 1
         ORDER BY id DESC LIMIT 1`
      )
      .get(activityId) as unknown as AttendanceSessionRecord | undefined;

    if (!session) {
      throw new AppError('Quản lý hiện chưa mở điểm danh cho hoạt động này.', 400);
    }

    const nowMs = now.getTime();
    if (nowMs > new Date(session.expires_at).getTime()) {
      this.db
        .prepare('UPDATE attendance_sessions SET is_active = 0, closed_at = ? WHERE id = ?')
        .run(session.expires_at, session.id);
      throw new AppError('Phiên điểm danh đã hết thời gian hiệu lực.', 400);
    }

    let isPinValid = false;
    if (session.mode === 'STATIC') {
      isPinValid = timingSafePinEqual(pin, session.pin_code || '');
    } else {
      const stepMs = session.rotate_seconds * 1000;
      const currentStep = Math.floor(nowMs / stepMs);
      const openedStep = Math.floor(new Date(session.opened_at).getTime() / stepMs);
      const currentExpected = computeRotatingPin(session.secret, currentStep);
      if (timingSafePinEqual(pin, currentExpected)) {
        isPinValid = true;
      } else if (currentStep - 1 >= openedStep) {
        const prevExpected = computeRotatingPin(session.secret, currentStep - 1);
        isPinValid = timingSafePinEqual(pin, prevExpected);
      }
    }

    if (!isPinValid) {
      throw new AppError('Mã PIN điểm danh không chính xác hoặc đã hết hiệu lực.', 400);
    }

    // [UP-31] Chặn điểm danh khi hoạt động chưa bắt đầu (now < start_time)
    const activityStartRow = this.db
      .prepare(`SELECT start_time FROM activities WHERE id = ?`)
      .get(activityId) as { start_time: string } | undefined;
    if (activityStartRow) {
      const startCheck = evaluateAttendanceStartTime(activityStartRow.start_time);
      if (!startCheck.ok) {
        throw new CheckInNotStartedError(startCheck.message);
      }
    }

    const safeMethod: 'PIN' | 'QR' = method === 'QR' ? 'QR' : 'PIN';
    const checkedInAt = now.toISOString();
    const res = this.db
      .prepare(
        `INSERT INTO attendance_records (activity_id, registration_id, student_id, session_id, method, checked_in_at, checked_in_by)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
         
      )
      .run(activityId, reg.id, studentId, session.id, safeMethod, checkedInAt, studentId);

    const windowHours = this.getProofWindowHours();
    this.db
      .prepare('INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, ?)')
      .run(
        studentId,
        'Điểm danh có mặt thành công',
        `Bạn đã xác nhận có mặt tại hoạt động "${activity.title}" (${safeMethod}). Quyền nộp ảnh minh chứng trong ${windowHours}h sau khi kết thúc đã được mở khóa.`,
        'SUCCESS'
      );

    const attendance = this.db
      .prepare('SELECT * FROM attendance_records WHERE id = ?')
      .get(Number(res.lastInsertRowid)) as unknown as AttendanceRecord;

    return {
      message:
        'Điểm danh có mặt thành công! Quyền nộp ảnh minh chứng sau khi hoạt động kết thúc đã được mở khóa.',
      attendance,
      activityTitle: activity.title
    };
  }
   /**
   * [UP-12] Lọc danh sách các hoạt động đã kết thúc mà sinh viên chưa hoàn tất minh chứng
   * và còn dưới 6 giờ trước hạn chót 48h.
   */
  getUrgentProofActivitiesForStudent(studentId: number, now: Date = new Date()) {
    const rawResult = this.getEndedActivitiesForStudent(studentId) as unknown;
    const endedList = (
      Array.isArray(rawResult)
        ? rawResult
        : (rawResult as { activities?: unknown[]; items?: unknown[] })?.activities ??
          (rawResult as { activities?: unknown[]; items?: unknown[] })?.items ??
          []
    ) as Array<{
      end_time: string;
      proof_status?: string | null;
      proof?: { status?: string | null } | null;
      [key: string]: unknown;
    }>;

    return endedList
      .map((item) => ({
        ...item,
        deadline_alert: evaluateProofDeadlineAlert(item.end_time, 48, 6, now),
      }))
      .filter((item) => {
        const currentProofStatus = item.proof_status ?? item.proof?.status ?? null;
        return (
          item.deadline_alert.isUrgent &&
          currentProofStatus !== 'SUBMITTED' &&
          currentProofStatus !== 'CONFIRMED'
        );
      });
  }
}
