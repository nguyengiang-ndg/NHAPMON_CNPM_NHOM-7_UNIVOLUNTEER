import type { SqliteDatabase } from '../db/database';
import { AppError, ReportStatus, ReportTargetType, UserRecord } from '../types/models';
import { toSafeUser } from './authUser.service';
import { escapeCsvCell, removeDiacritics, resolveSemester } from '../utils/helpers';

export interface AuditLogInput {
  adminId?: number | null;
  action: string;
  targetType: string;
  targetId?: number | null;
  summary: string;
  details?: Record<string, unknown> | null;
}

export class AdminReportService {
  constructor(private readonly db: SqliteDatabase) {}

  // ======================== NHẬT KÝ KIỂM TOÁN (AUDIT LOGS) ========================

  public recordAuditLog(input: AuditLogInput) {
    const detailsJson = input.details ? JSON.stringify(input.details) : null;
    const res = this.db
      .prepare(
        `INSERT INTO admin_audit_logs (admin_id, action, target_type, target_id, summary, details_json)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(
        input.adminId ?? null,
        input.action,
        input.targetType,
        input.targetId ?? null,
        input.summary,
        detailsJson
      );
    return Number(res.lastInsertRowid);
  }

  public listAuditLogs(filters: { action?: string; search?: string; limit?: number } = {}) {
    const safeLimit = Math.min(Math.max(Math.trunc(Number(filters.limit) || 60), 1), 200);
    let sql = `
      SELECT
        l.id,
        l.admin_id,
        l.action,
        l.target_type,
        l.target_id,
        l.summary,
        l.details_json,
        l.created_at,
        u.full_name AS admin_name,
        u.email AS admin_email
      FROM admin_audit_logs l
      LEFT JOIN users u ON u.id = l.admin_id
      WHERE 1=1
    `;
    const params: unknown[] = [];
    if (filters.action && filters.action !== 'ALL') {
      sql += ' AND l.action = ?';
      params.push(filters.action);
    }
    sql += ' ORDER BY l.id DESC LIMIT ?';
    params.push(safeLimit);

    const rows = this.db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
    const q = removeDiacritics((filters.search || '').trim().toLowerCase());

    return rows
      .map((row) => {
        let parsedDetails: Record<string, unknown> | null = null;
        if (typeof row.details_json === 'string' && row.details_json.trim()) {
          try {
            parsedDetails = JSON.parse(row.details_json);
          } catch {
            parsedDetails = null;
          }
        }
        return {
          ...row,
          admin_name: row.admin_name || 'Quản trị viên hệ thống',
          details: parsedDetails
        };
      })
      .filter((item: Record<string, unknown>) => {
        if (!q) return true;
        const haystack = removeDiacritics(
          `${item.summary || ''} ${item.action || ''} ${item.target_type || ''} ${item.admin_name || ''} ${item.admin_email || ''} ${item.details_json || ''}`.toLowerCase()
        );
        return haystack.includes(q);
      });
  }

  // ======================== DASHBOARD & SETTINGS ========================

  public getDashboardStats() {
    const count = (sql: string) => Number((this.db.prepare(sql).get() as { cnt: number }).cnt || 0);

    return {
      totalStudents: count("SELECT COUNT(*) AS cnt FROM users WHERE role = 'STUDENT'"),
      activeManagers: count("SELECT COUNT(*) AS cnt FROM users WHERE role = 'MANAGER' AND status = 'ACTIVE'"),
      pendingManagers: count("SELECT COUNT(*) AS cnt FROM users WHERE role = 'MANAGER' AND status = 'PENDING'"),
      approvedActivities: count("SELECT COUNT(*) AS cnt FROM activities WHERE status = 'APPROVED'"),
      pendingActivities: count("SELECT COUNT(*) AS cnt FROM activities WHERE status = 'PENDING_APPROVAL'"),
      cancelRequestedActivities: count("SELECT COUNT(*) AS cnt FROM activities WHERE status = 'CANCEL_REQUESTED'"),
      openReports: count("SELECT COUNT(*) AS cnt FROM reports WHERE status IN ('OPEN', 'IN_PROGRESS')"),
      totalPointsAwarded:
        Number(
          (this.db.prepare('SELECT COALESCE(SUM(points), 0) AS s FROM point_histories').get() as { s: number }).s || 0
        ) +
        Number(
          (this.db.prepare('SELECT COALESCE(SUM(points), 0) AS s FROM point_adjustments').get() as { s: number }).s || 0
        )
    };
  }

  public getAdminAnalytics() {
    const statusRows = this.db
      .prepare('SELECT status, COUNT(*) AS count FROM activities GROUP BY status')
      .all() as Array<{ status: string; count: number }>;

    const activityByStatus: Record<string, number> = {
      PENDING_APPROVAL: 0,
      APPROVED: 0,
      CANCEL_REQUESTED: 0,
      CANCELLED: 0,
      REJECTED: 0
    };
    for (const r of statusRows) {
      activityByStatus[r.status] = Number(r.count || 0);
    }

    const pointsBySemester = this.db
      .prepare(
        `SELECT
           semester,
           COALESCE(SUM(points), 0) AS total_points,
           COUNT(*) AS awards_count,
           COUNT(DISTINCT student_id) AS students_count
         FROM point_histories
         GROUP BY semester
         ORDER BY semester DESC`
      )
      .all()
      .map((r) => ({
        semester: String(r.semester),
        total_points: Number(r.total_points || 0),
        awards_count: Number(r.awards_count || 0),
        students_count: Number(r.students_count || 0)
      }));

    const topStudents = this.db
      .prepare(
        `SELECT
           u.id,
           u.full_name,
           u.student_code,
           (
             (SELECT COALESCE(SUM(ph.points), 0) FROM point_histories ph WHERE ph.student_id = u.id) +
             (SELECT COALESCE(SUM(pa.points), 0) FROM point_adjustments pa WHERE pa.student_id = u.id)
           ) AS total_points,
           (SELECT COUNT(*) FROM registrations r WHERE r.student_id = u.id AND r.status = 'APPROVED') AS approved_activities_count
         FROM users u
         WHERE u.role = 'STUDENT'
         ORDER BY total_points DESC, approved_activities_count DESC, u.id ASC
         LIMIT 5`
      )
      .all()
      .map((r) => ({
        id: Number(r.id),
        full_name: String(r.full_name),
        student_code: String(r.student_code || ''),
        total_points: Number(r.total_points || 0),
        approved_activities_count: Number(r.approved_activities_count || 0)
      }));

    const topActivities = this.db
      .prepare(
        `SELECT
           a.id,
           a.title,
           a.location,
           a.max_participants,
           a.training_points,
           u.full_name AS manager_name,
           (SELECT COUNT(*) FROM registrations r WHERE r.activity_id = a.id AND r.status IN ('APPROVED', 'CANCEL_REQUESTED')) AS approved_count
         FROM activities a
         JOIN users u ON u.id = a.manager_id
         WHERE a.status = 'APPROVED'
         ORDER BY (CAST((SELECT COUNT(*) FROM registrations r WHERE r.activity_id = a.id AND r.status IN ('APPROVED', 'CANCEL_REQUESTED')) AS REAL) / a.max_participants) DESC,
                  approved_count DESC,
                  a.id DESC
         LIMIT 5`
      )
      .all()
      .map((r) => {
        const approved = Number(r.approved_count || 0);
        const max = Math.max(1, Number(r.max_participants || 1));
        return {
          id: Number(r.id),
          title: String(r.title),
          location: String(r.location),
          manager_name: String(r.manager_name),
          approved_count: approved,
          max_participants: max,
          training_points: Number(r.training_points || 0),
          fill_rate: Math.min(100, Math.round((approved / max) * 100))
        };
      });

    const count = (sql: string) => Number((this.db.prepare(sql).get() as { cnt: number }).cnt || 0);
    const totalApprovedRegs = count("SELECT COUNT(*) AS cnt FROM registrations WHERE status = 'APPROVED'");
    const totalAttendance = count('SELECT COUNT(*) AS cnt FROM attendance_records');
    const confirmedProofs = count("SELECT COUNT(*) AS cnt FROM proof_submissions WHERE status = 'CONFIRMED'");
    const pendingProofs = count("SELECT COUNT(*) AS cnt FROM proof_submissions WHERE status = 'SUBMITTED'");
    const lockedUsers = count("SELECT COUNT(*) AS cnt FROM users WHERE status = 'LOCKED'");

    return {
      activityByStatus,
      pointsBySemester,
      topStudents,
      topActivities,
      operationalMetrics: {
        totalApprovedRegistrations: totalApprovedRegs,
        totalAttendanceRecords: totalAttendance,
        attendanceRate: totalApprovedRegs > 0 ? Math.round((totalAttendance / totalApprovedRegs) * 100) : 0,
        confirmedProofs,
        pendingProofs,
        lockedUsers
      }
    };
  }

  public getSystemSettings() {
    return this.db.prepare('SELECT * FROM system_settings ORDER BY key ASC').all();
  }

  public updateSystemSetting(key: string, value: string, adminId?: number) {
    const existing = this.db
      .prepare('SELECT * FROM system_settings WHERE key = ?')
      .get(key) as Record<string, unknown> | undefined;
    if (!existing) {
      throw new AppError('Không tìm thấy tham số cấu hình.', 404);
    }
    const oldValue = String(existing.value ?? '');

    if (key === 'REQUIRE_CHECKIN_FOR_PROOF') {
      if (value !== '0' && value !== '1') {
        throw new AppError(
          'Giá trị cho REQUIRE_CHECKIN_FOR_PROOF chỉ được là 0 (Tắt) hoặc 1 (Bật).',
          400
        );
      }
      this.db.prepare('UPDATE system_settings SET value = ? WHERE key = ?').run(value, key);
      this.recordAuditLog({
        adminId,
        action: 'UPDATE_SETTING',
        targetType: 'SETTING',
        summary: `Cập nhật cấu hình ${key}: ${oldValue} → ${value}`,
        details: { key, oldValue, newValue: value }
      });
      return this.db.prepare('SELECT * FROM system_settings WHERE key = ?').get(key);
    }

    const num = Number(value);
    if (!Number.isFinite(num) || num <= 0) {
      throw new AppError('Giá trị cấu hình phải là số dương hợp lệ.', 400);
    }

    this.db.prepare('UPDATE system_settings SET value = ? WHERE key = ?').run(String(num), key);
    this.recordAuditLog({
      adminId,
      action: 'UPDATE_SETTING',
      targetType: 'SETTING',
      summary: `Cập nhật cấu hình ${key}: ${oldValue} → ${String(num)}`,
      details: { key, oldValue, newValue: String(num) }
    });
    return this.db.prepare('SELECT * FROM system_settings WHERE key = ?').get(key);
  }

  // ======================== QUẢN LÝ TÀI KHOẢN QUẢN LÝ & SINH VIÊN ========================

  public listManagers(status?: string, search = '') {
    let sql = "SELECT * FROM users WHERE role = 'MANAGER'";
    const params: unknown[] = [];
    if (status && status !== 'ALL') {
      sql += ' AND status = ?';
      params.push(status);
    }
    sql += ' ORDER BY created_at DESC';
    const rows = this.db.prepare(sql).all(...params) as unknown as UserRecord[];
    const q = removeDiacritics(search.trim().toLowerCase());
    return rows
      .map((u) => ({
        ...toSafeUser(u),
        reject_reason: u.reject_reason,
        activity_count: Number(
          (this.db.prepare('SELECT COUNT(*) AS cnt FROM activities WHERE manager_id = ?').get(u.id) as { cnt: number })
            .cnt || 0
        )
      }))
      .filter((m) => {
        if (!q) return true;
        const haystack = removeDiacritics(
          `${m.full_name} ${m.email} ${m.phone} ${m.address || ''}`.toLowerCase()
        );
        return haystack.includes(q);
      });
  }

  public bulkApproveManagers(managerIds: number[], adminId?: number) {
    const uniqueIds = Array.from(
      new Set((Array.isArray(managerIds) ? managerIds : []).map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0))
    );
    if (uniqueIds.length === 0) {
      throw new AppError('Vui lòng chọn ít nhất 1 tài khoản Quản lý để duyệt hàng loạt.', 400);
    }

    const approvedIds: number[] = [];
    const skippedIds: number[] = [];

    this.db.exec('BEGIN');
    try {
      const getMgr = this.db.prepare("SELECT * FROM users WHERE id = ? AND role = 'MANAGER'");
      const approveStmt = this.db.prepare(
        "UPDATE users SET status = 'ACTIVE', reject_reason = NULL WHERE id = ?"
      );
      const notifStmt = this.db.prepare(
        'INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, ?)'
      );

      for (const id of uniqueIds) {
        const mgr = getMgr.get(id) as unknown as UserRecord | undefined;
        if (!mgr || mgr.status !== 'PENDING') {
          skippedIds.push(id);
          continue;
        }
        approveStmt.run(id);
        notifStmt.run(
          id,
          'Tài khoản Quản lý đã được duyệt',
          'Chúc mừng! Admin đã phê duyệt tài khoản Quản lý hoạt động của bạn.',
          'SUCCESS'
        );
        approvedIds.push(id);
      }
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    if (approvedIds.length > 0) {
      this.recordAuditLog({
        adminId,
        action: 'BULK_APPROVE_MANAGERS',
        targetType: 'USER',
        summary: `Duyệt hàng loạt ${approvedIds.length} tài khoản Quản lý`,
        details: { approvedIds, skippedIds }
      });
    }

    return { approvedIds, skippedIds };
  }

  public reviewManagerAccount(
    managerId: number,
    decision: 'APPROVE' | 'REJECT',
    rejectReason = '',
    adminId?: number
  ) {
    if (decision !== 'APPROVE' && decision !== 'REJECT') {
      throw new AppError('Quyết định duyệt không hợp lệ.', 400);
    }

    const manager = this.db
      .prepare("SELECT * FROM users WHERE id = ? AND role = 'MANAGER'")
      .get(managerId) as unknown as UserRecord | undefined;

    if (!manager) {
      throw new AppError('Không tìm thấy tài khoản Quản lý.', 404);
    }

    if (decision === 'APPROVE') {
      this.db
        .prepare("UPDATE users SET status = 'ACTIVE', reject_reason = NULL WHERE id = ?")
        .run(managerId);
      this.db
        .prepare('INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, ?)')
        .run(
          managerId,
          'Tài khoản Quản lý đã được duyệt',
          'Chúc mừng! Admin đã phê duyệt tài khoản Quản lý hoạt động của bạn.',
          'SUCCESS'
        );
      this.recordAuditLog({
        adminId,
        action: 'REVIEW_MANAGER',
        targetType: 'USER',
        targetId: managerId,
        summary: `Phê duyệt tài khoản Quản lý "${manager.full_name}" (${manager.email})`,
        details: { decision: 'APPROVE', managerEmail: manager.email }
      });
    } else {
      const reason = rejectReason.trim() || 'Thông tin xác minh chưa đầy đủ.';
      this.db
        .prepare("UPDATE users SET status = 'REJECTED', reject_reason = ? WHERE id = ?")
        .run(reason, managerId);
      this.recordAuditLog({
        adminId,
        action: 'REVIEW_MANAGER',
        targetType: 'USER',
        targetId: managerId,
        summary: `Từ chối tài khoản Quản lý "${manager.full_name}" (${manager.email})`,
        details: { decision: 'REJECT', managerEmail: manager.email, rejectReason: reason }
      });
    }

    return toSafeUser(
      this.db.prepare('SELECT * FROM users WHERE id = ?').get(managerId) as unknown as UserRecord
    );
  }

  public toggleUserLock(userId: number, lock: boolean, adminId?: number) {
    const user = this.db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as unknown as UserRecord | undefined;
    if (!user) {
      throw new AppError('Không tìm thấy tài khoản.', 404);
    }
    if (user.role === 'ADMIN') {
      throw new AppError('Không thể khóa tài khoản Admin.', 400);
    }

    const nextStatus = lock ? 'LOCKED' : 'ACTIVE';
    this.db.prepare('UPDATE users SET status = ? WHERE id = ?').run(nextStatus, userId);
    this.recordAuditLog({
      adminId,
      action: 'TOGGLE_USER_LOCK',
      targetType: 'USER',
      targetId: userId,
      summary: `${lock ? 'Khóa' : 'Mở khóa'} tài khoản ${user.role === 'STUDENT' ? 'Sinh viên' : 'Quản lý'} "${user.full_name}"`,
      details: { lock, role: user.role, email: user.email, status: nextStatus }
    });
    return toSafeUser(this.db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as unknown as UserRecord);
  }

  public listStudentsForAdmin(
    searchOrOptions:
      | string
      | { search?: string; status?: string; semester?: string; sortBy?: string } = ''
  ) {
    const opts =
      typeof searchOrOptions === 'string'
        ? { search: searchOrOptions }
        : searchOrOptions || {};

    const semesterFilter = opts.semester && opts.semester !== 'ALL' ? opts.semester.trim() : '';
    const statusFilter = opts.status && opts.status !== 'ALL' ? opts.status.trim() : '';

    const sql = semesterFilter
      ? `SELECT
          u.*,
          (
            (SELECT COALESCE(SUM(ph.points), 0) FROM point_histories ph WHERE ph.student_id = u.id AND ph.semester = ?) +
            (SELECT COALESCE(SUM(pa.points), 0) FROM point_adjustments pa WHERE pa.student_id = u.id AND pa.semester = ?)
          ) AS total_points,
          (SELECT COUNT(*) FROM registrations r WHERE r.student_id = u.id AND r.status = 'APPROVED') AS approved_activities_count
        FROM users u
        WHERE u.role = 'STUDENT'
        ORDER BY u.created_at DESC`
      : `SELECT
          u.*,
          (
            (SELECT COALESCE(SUM(ph.points), 0) FROM point_histories ph WHERE ph.student_id = u.id) +
            (SELECT COALESCE(SUM(pa.points), 0) FROM point_adjustments pa WHERE pa.student_id = u.id)
          ) AS total_points,
          (SELECT COUNT(*) FROM registrations r WHERE r.student_id = u.id AND r.status = 'APPROVED') AS approved_activities_count
        FROM users u
        WHERE u.role = 'STUDENT'
        ORDER BY u.created_at DESC`;

    const rows = (
      semesterFilter
        ? this.db.prepare(sql).all(semesterFilter, semesterFilter)
        : this.db.prepare(sql).all()
    ) as Array<Record<string, unknown>>;

    const q = removeDiacritics((opts.search || '').trim().toLowerCase());
    const mapped = rows
      .map((r) => {
        const safe = toSafeUser(r as unknown as UserRecord);
        return {
          ...safe,
          total_points: Number(r.total_points || 0),
          approved_activities_count: Number(r.approved_activities_count || 0)
        };
      })
      .filter((s) => {
        if (statusFilter && s.status !== statusFilter) return false;
        if (!q) return true;
        const haystack = removeDiacritics(
          `${s.full_name} ${s.student_code || ''} ${s.email} ${s.phone}`.toLowerCase()
        );
        return haystack.includes(q);
      });

    switch (opts.sortBy) {
      case 'points_desc':
        mapped.sort((a, b) => b.total_points - a.total_points || a.id - b.id);
        break;
      case 'points_asc':
        mapped.sort((a, b) => a.total_points - b.total_points || a.id - b.id);
        break;
      case 'activities_desc':
        mapped.sort((a, b) => b.approved_activities_count - a.approved_activities_count || b.total_points - a.total_points);
        break;
      case 'name_asc':
        mapped.sort((a, b) => a.full_name.localeCompare(b.full_name, 'vi'));
        break;
      default:
        break;
    }

    return mapped;
  }

  public adjustStudentPoints(
    studentId: number,
    input: { points: number; semester?: string; reason: string },
    adminId?: number
  ) {
    const user = this.db
      .prepare("SELECT * FROM users WHERE id = ? AND role = 'STUDENT'")
      .get(studentId) as unknown as UserRecord | undefined;

    if (!user) {
      throw new AppError('Không tìm thấy tài khoản sinh viên.', 404);
    }

    const points = Number(input.points);
    if (!Number.isInteger(points) || points === 0 || points < -50 || points > 50) {
      throw new AppError('Số điểm điều chỉnh phải là số nguyên khác 0 trong khoảng -50 đến +50.', 400);
    }

    const reason = (input.reason || '').trim();
    if (reason.length < 3) {
      throw new AppError('Vui lòng nhập lý do điều chỉnh điểm rõ ràng (tối thiểu 3 ký tự).', 400);
    }

    let semester = (input.semester || '').trim();
    if (!semester) {
      const activeSem = this.db
        .prepare('SELECT code FROM semesters WHERE is_active = 1 LIMIT 1')
        .get() as { code: string } | undefined;
      semester = activeSem?.code || resolveSemester(new Date().toISOString());
    }

    const res = this.db
      .prepare(
        `INSERT INTO point_adjustments (student_id, admin_id, points, semester, reason)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(studentId, adminId ?? null, points, semester, reason);

    const signLabel = points > 0 ? `+${points}` : String(points);
    this.db
      .prepare('INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, ?)')
      .run(
        studentId,
        `Admin đã điều chỉnh điểm rèn luyện (${signLabel} đ)`,
        `Học kỳ ${semester}: ${signLabel} điểm. Lý do: ${reason}`,
        points > 0 ? 'SUCCESS' : 'WARNING'
      );

    this.recordAuditLog({
      adminId,
      action: 'ADJUST_STUDENT_POINTS',
      targetType: 'USER',
      targetId: studentId,
      summary: `Điều chỉnh ${signLabel} điểm RL cho SV "${user.full_name}" (${user.student_code || ''})`,
      details: { points, semester, reason, studentCode: user.student_code }
    });

    const adjustment = this.db
      .prepare('SELECT * FROM point_adjustments WHERE id = ?')
      .get(Number(res.lastInsertRowid));

    const totalPoints =
      Number(
        (
          this.db
            .prepare('SELECT COALESCE(SUM(points), 0) AS s FROM point_histories WHERE student_id = ?')
            .get(studentId) as { s: number }
        ).s || 0
      ) +
      Number(
        (
          this.db
            .prepare('SELECT COALESCE(SUM(points), 0) AS s FROM point_adjustments WHERE student_id = ?')
            .get(studentId) as { s: number }
        ).s || 0
      );

    return { adjustment, totalPoints };
  }

  /**
   * QUY TẮC BẮT BUỘC CHO ADMIN:
   * Khi Admin nhấn vào mỗi tài khoản sinh viên, hiện ra TẤT CẢ MỌI THỨ của sinh viên đó
   * (bao gồm Email, MSSV, SĐT, Ngày sinh, Tổng điểm, Lịch sử tích điểm, Hoạt động, Minh chứng, Báo cáo).
   */
  public getStudentFullDetailForAdmin(studentId: number) {
    const user = this.db
      .prepare("SELECT * FROM users WHERE id = ? AND role = 'STUDENT'")
      .get(studentId) as unknown as UserRecord | undefined;

    if (!user) {
      throw new AppError('Không tìm thấy tài khoản sinh viên.', 404);
    }

    const totalRow = this.db
      .prepare(
        `SELECT
           (SELECT COALESCE(SUM(points), 0) FROM point_histories WHERE student_id = ?) +
           (SELECT COALESCE(SUM(points), 0) FROM point_adjustments WHERE student_id = ?) AS total_points`
      )
      .get(studentId, studentId) as { total_points: number };

    const pointAdjustments = this.db
      .prepare(
        `SELECT pa.*, u.full_name AS admin_name
         FROM point_adjustments pa
         LEFT JOIN users u ON u.id = pa.admin_id
         WHERE pa.student_id = ?
         ORDER BY pa.id DESC`
      )
      .all(studentId);

    const pointHistory = this.db
      .prepare(
        `SELECT ph.*, a.title AS activity_title, a.location
         FROM point_histories ph
         JOIN activities a ON a.id = ph.activity_id
         WHERE ph.student_id = ?
         ORDER BY ph.awarded_at DESC`
      )
      .all(studentId);

    const registrations = this.db
      .prepare(
        `SELECT
          r.id AS registration_id,
          r.status AS registration_status,
          r.note_to_manager,
          r.cancel_reason,
          r.reject_reason,
          r.registered_at,
          a.id AS activity_id,
          a.title AS activity_title,
          a.start_time,
          a.end_time,
          a.training_points,
          m.full_name AS manager_name,
          ps.image_url AS proof_image_url,
          ps.description AS proof_description,
          ps.status AS proof_status,
          ps.submitted_at AS proof_submitted_at,
          ar.checked_in_at AS checked_in_at,
          ar.method AS checkin_method
        FROM registrations r
        JOIN activities a ON a.id = r.activity_id
        JOIN users m ON m.id = a.manager_id
        LEFT JOIN proof_submissions ps ON ps.registration_id = r.id
        LEFT JOIN attendance_records ar ON ar.registration_id = r.id
        WHERE r.student_id = ?
        ORDER BY r.registered_at DESC`
      )
      .all(studentId);

    const reports = this.db
      .prepare('SELECT * FROM reports WHERE reporter_id = ? ORDER BY created_at DESC')
      .all(studentId);

    return {
      student: {
        ...toSafeUser(user),
        total_points: Number(totalRow.total_points || 0)
      },
      pointHistory,
      pointAdjustments,
      registrations,
      reports
    };
  }

  // ======================== DUYỆT & HỦY HOẠT ĐỘNG ========================

  public listActivitiesForAdmin(status?: string, search = '') {
    let sql = `
      SELECT
        a.*,
        u.full_name AS manager_name,
        u.email AS manager_email,
        u.phone AS manager_phone,
        (SELECT COUNT(*) FROM registrations r WHERE r.activity_id = a.id AND r.status IN ('APPROVED', 'CANCEL_REQUESTED')) AS approved_count
      FROM activities a
      JOIN users u ON u.id = a.manager_id
    `;
    const params: unknown[] = [];
    if (status && status !== 'ALL') {
      sql += ' WHERE a.status = ?';
      params.push(status);
    }
    sql += ' ORDER BY a.created_at DESC';
    const rows = this.db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
    const q = removeDiacritics(search.trim().toLowerCase());
    if (!q) return rows;
    return rows.filter((a) => {
      const haystack = removeDiacritics(
        `${a.title || ''} ${a.location || ''} ${a.manager_name || ''} ${a.manager_email || ''}`.toLowerCase()
      );
      return haystack.includes(q);
    });
  }

  public getActivityDetailForAdmin(activityId: number) {
    const activity = this.db
      .prepare(
        `SELECT
          a.*,
          u.full_name AS manager_name,
          u.email AS manager_email,
          u.phone AS manager_phone,
          (SELECT COUNT(*) FROM registrations r WHERE r.activity_id = a.id AND r.status IN ('APPROVED', 'CANCEL_REQUESTED')) AS approved_count
        FROM activities a
        JOIN users u ON u.id = a.manager_id
        WHERE a.id = ?`
      )
      .get(activityId);

    if (!activity) {
      throw new AppError('Không tìm thấy hoạt động.', 404);
    }

    const registrations = this.db
      .prepare(
        `SELECT
          r.id AS registration_id,
          r.status AS registration_status,
          r.note_to_manager,
          r.registered_at,
          u.id AS student_id,
          u.full_name AS student_name,
          u.student_code,
          u.email AS student_email,
          u.phone AS student_phone,
          ar.checked_in_at,
          ar.method AS checkin_method,
          ps.status AS proof_status,
          ps.image_url AS proof_image_url
        FROM registrations r
        JOIN users u ON u.id = r.student_id
        LEFT JOIN attendance_records ar ON ar.registration_id = r.id
        LEFT JOIN proof_submissions ps ON ps.registration_id = r.id
        WHERE r.activity_id = ?
        ORDER BY r.registered_at ASC`
      )
      .all(activityId);

    const waitlist = this.db
      .prepare(
        `SELECT
          w.id AS waitlist_id,
          w.status AS waitlist_status,
          w.created_at,
          u.id AS student_id,
          u.full_name AS student_name,
          u.student_code,
          u.email AS student_email
        FROM activity_waitlists w
        JOIN users u ON u.id = w.student_id
        WHERE w.activity_id = ?
        ORDER BY w.created_at ASC, w.id ASC`
      )
      .all(activityId);

    return { activity, registrations, waitlist };
  }

  public bulkApproveActivities(activityIds: number[], adminId?: number) {
    const uniqueIds = Array.from(
      new Set((Array.isArray(activityIds) ? activityIds : []).map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0))
    );
    if (uniqueIds.length === 0) {
      throw new AppError('Vui lòng chọn ít nhất 1 hoạt động để duyệt hàng loạt.', 400);
    }

    const approvedIds: number[] = [];
    const skippedIds: number[] = [];

    this.db.exec('BEGIN');
    try {
      const getAct = this.db.prepare('SELECT * FROM activities WHERE id = ?');
      const approveStmt = this.db.prepare(
        "UPDATE activities SET status = 'APPROVED', reject_reason = NULL WHERE id = ?"
      );
      const notifStmt = this.db.prepare(
        'INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, ?)'
      );

      for (const id of uniqueIds) {
        const act = getAct.get(id) as Record<string, unknown> | undefined;
        if (!act || act.status !== 'PENDING_APPROVAL') {
          skippedIds.push(id);
          continue;
        }
        approveStmt.run(id);
        notifStmt.run(
          act.manager_id,
          'Hoạt động đã được Admin phê duyệt',
          `Hoạt động "${act.title}" đã được duyệt và hiển thị công khai cho sinh viên đăng ký.`,
          'SUCCESS'
        );
        approvedIds.push(id);
      }
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    if (approvedIds.length > 0) {
      this.recordAuditLog({
        adminId,
        action: 'BULK_APPROVE_ACTIVITIES',
        targetType: 'ACTIVITY',
        summary: `Duyệt hàng loạt ${approvedIds.length} hoạt động tình nguyện`,
        details: { approvedIds, skippedIds }
      });
    }

    return { approvedIds, skippedIds };
  }

  public forceCancelActivityByAdmin(activityId: number, reason: string, adminId?: number) {
    const cleanReason = (reason || '').trim();
    if (cleanReason.length < 3) {
      throw new AppError('Vui lòng nhập lý do đình chỉ/hủy hoạt động (tối thiểu 3 ký tự).', 400);
    }

    const act = this.db
      .prepare('SELECT * FROM activities WHERE id = ?')
      .get(activityId) as Record<string, unknown> | undefined;

    if (!act) {
      throw new AppError('Không tìm thấy hoạt động.', 404);
    }
    if (act.status !== 'APPROVED' && act.status !== 'CANCEL_REQUESTED') {
      throw new AppError('Chỉ có thể đình chỉ trực tiếp hoạt động đang công khai hoặc đang chờ hủy.', 400);
    }

    this.db.exec('BEGIN');
    try {
      this.db
        .prepare("UPDATE activities SET status = 'CANCELLED', cancel_reason = ? WHERE id = ?")
        .run(`[Admin đình chỉ] ${cleanReason}`, activityId);

      const insertNotif = this.db.prepare(
        'INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, ?)'
      );

      insertNotif.run(
        act.manager_id,
        'Hoạt động đã bị Admin đình chỉ/hủy bỏ',
        `Admin đã trực tiếp hủy hoạt động "${act.title}". Lý do: ${cleanReason}`,
        'ERROR'
      );

      const regs = this.db
        .prepare(
          "SELECT student_id FROM registrations WHERE activity_id = ? AND status IN ('PENDING', 'APPROVED', 'CANCEL_REQUESTED')"
        )
        .all(activityId) as Array<{ student_id: number }>;

      for (const r of regs) {
        insertNotif.run(
          r.student_id,
          'Hoạt động tình nguyện đã bị Nhà trường hủy bỏ',
          `Hoạt động "${act.title}" đã bị Admin đình chỉ. Lý do: ${cleanReason}`,
          'WARNING'
        );
      }

      const waitlistRegs = this.db
        .prepare(
          "SELECT student_id FROM activity_waitlists WHERE activity_id = ? AND status IN ('WAITING', 'NOTIFIED')"
        )
        .all(activityId) as Array<{ student_id: number }>;

      if (waitlistRegs.length > 0) {
        this.db
          .prepare(
            "UPDATE activity_waitlists SET status = 'CANCELLED', updated_at = datetime('now', '+7 hours') WHERE activity_id = ? AND status IN ('WAITING', 'NOTIFIED')"
          )
          .run(activityId);

        for (const w of waitlistRegs) {
          insertNotif.run(
            w.student_id,
            'Hoạt động trong danh sách chờ đã bị hủy bỏ',
            `Hoạt động "${act.title}" đã bị Admin đình chỉ. Lý do: ${cleanReason}`,
            'WARNING'
          );
        }
      }

      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    this.recordAuditLog({
      adminId,
      action: 'FORCE_CANCEL_ACTIVITY',
      targetType: 'ACTIVITY',
      targetId: activityId,
      summary: `Đình chỉ/hủy trực tiếp hoạt động "${act.title}"`,
      details: { title: act.title, reason: cleanReason }
    });

    return this.db.prepare('SELECT * FROM activities WHERE id = ?').get(activityId);
  }

  public exportActivitiesSummaryCsv(status?: string, search = ''): string {
    const activities = this.listActivitiesForAdmin(status, search) as Array<Record<string, unknown>>;
    const header = [
      'ID',
      'Tên hoạt động',
      'Quản lý phụ trách',
      'Email Quản lý',
      'Địa điểm',
      'Thời gian bắt đầu',
      'Thời gian kết thúc',
      'SV đã duyệt',
      'Số lượng tối đa',
      'Điểm rèn luyện',
      'Trạng thái'
    ].join(',');

    const rows = activities.map((a) =>
      [
        escapeCsvCell(Number(a.id)),
        escapeCsvCell(String(a.title ?? '')),
        escapeCsvCell(String(a.manager_name ?? '')),
        escapeCsvCell(String(a.manager_email ?? '')),
        escapeCsvCell(String(a.location ?? '')),
        escapeCsvCell(String(a.start_time ?? '')),
        escapeCsvCell(String(a.end_time ?? '')),
        escapeCsvCell(Number(a.approved_count ?? 0)),
        escapeCsvCell(Number(a.max_participants ?? 0)),
        escapeCsvCell(Number(a.training_points ?? 0)),
        escapeCsvCell(String(a.status ?? ''))
      ].join(',')
    );

    return `\uFEFF${[header, ...rows].join('\r\n')}\r\n`;
  }

  public reviewActivityProposal(
    activityId: number,
    decision: 'APPROVE' | 'REJECT',
    rejectReason = '',
    adminId?: number
  ) {
    if (decision !== 'APPROVE' && decision !== 'REJECT') {
      throw new AppError('Quyết định duyệt không hợp lệ.', 400);
    }

    const act = this.db.prepare('SELECT * FROM activities WHERE id = ?').get(activityId) as Record<string, unknown> | undefined;
    if (!act) {
      throw new AppError('Không tìm thấy hoạt động.', 404);
    }
    if (act.status !== 'PENDING_APPROVAL') {
      throw new AppError('Chỉ có thể duyệt hoặc từ chối hoạt động đang ở trạng thái chờ Admin duyệt.', 400);
    }

    if (decision === 'APPROVE') {
      this.db
        .prepare("UPDATE activities SET status = 'APPROVED', reject_reason = NULL WHERE id = ?")
        .run(activityId);
      this.db
        .prepare('INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, ?)')
        .run(
          act.manager_id,
          'Hoạt động đã được Admin phê duyệt',
          `Hoạt động "${act.title}" đã được duyệt và hiển thị công khai cho sinh viên đăng ký.`,
          'SUCCESS'
        );
      this.recordAuditLog({
        adminId,
        action: 'REVIEW_ACTIVITY',
        targetType: 'ACTIVITY',
        targetId: activityId,
        summary: `Phê duyệt hoạt động "${act.title}"`,
        details: { decision: 'APPROVE', title: act.title }
      });
    } else {
      const reason = rejectReason.trim() || 'Thông tin hoạt động chưa phù hợp.';
      this.db
        .prepare("UPDATE activities SET status = 'REJECTED', reject_reason = ? WHERE id = ?")
        .run(reason, activityId);
      this.db
        .prepare('INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, ?)')
        .run(
          act.manager_id,
          'Hoạt động bị từ chối duyệt',
          `Hoạt động "${act.title}" chưa được duyệt. Lý do: ${reason}`,
          'ERROR'
        );
      this.recordAuditLog({
        adminId,
        action: 'REVIEW_ACTIVITY',
        targetType: 'ACTIVITY',
        targetId: activityId,
        summary: `Từ chối hoạt động "${act.title}"`,
        details: { decision: 'REJECT', title: act.title, rejectReason: reason }
      });
    }

    return this.db.prepare('SELECT * FROM activities WHERE id = ?').get(activityId);
  }

  public reviewActivityCancelRequest(
    activityId: number,
    decision: 'APPROVE' | 'REJECT',
    note = '',
    adminId?: number
  ) {
    if (decision !== 'APPROVE' && decision !== 'REJECT') {
      throw new AppError('Quyết định duyệt không hợp lệ.', 400);
    }

    const act = this.db.prepare('SELECT * FROM activities WHERE id = ?').get(activityId) as Record<string, unknown> | undefined;
    if (!act) {
      throw new AppError('Không tìm thấy hoạt động.', 404);
    }
    if (act.status !== 'CANCEL_REQUESTED') {
      throw new AppError('Hoạt động này không có yêu cầu hủy đang chờ duyệt.', 400);
    }

    if (decision === 'APPROVE') {
      this.db.prepare("UPDATE activities SET status = 'CANCELLED' WHERE id = ?").run(activityId);

      // Thông báo cho Quản lý
      this.db
        .prepare('INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, ?)')
        .run(
          act.manager_id,
          'Yêu cầu hủy hoạt động đã được Admin duyệt',
          `Hoạt động "${act.title}" đã chuyển sang trạng thái Đã hủy.`,
          'INFO'
        );

      // Thông báo cho tất cả sinh viên đang đăng ký/đã duyệt
      const regs = this.db
        .prepare(
          "SELECT student_id FROM registrations WHERE activity_id = ? AND status IN ('PENDING', 'APPROVED', 'CANCEL_REQUESTED')"
        )
        .all(activityId) as Array<{ student_id: number }>;

      const insertNotif = this.db.prepare(
        'INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, ?)'
      );
      for (const r of regs) {
        insertNotif.run(
          r.student_id,
          'Hoạt động tình nguyện đã bị hủy',
          `Hoạt động "${act.title}" đã được Quản lý xin phép Admin hủy bỏ. Lý do: ${act.cancel_reason || 'Theo kế hoạch của BTC'}.`,
          'WARNING'
        );
      }

      // Thông báo cho các sinh viên đang trong danh sách chờ & cập nhật trạng thái CANCELLED
      const waitlistRegs = this.db
        .prepare(
          "SELECT student_id FROM activity_waitlists WHERE activity_id = ? AND status IN ('WAITING', 'NOTIFIED')"
        )
        .all(activityId) as Array<{ student_id: number }>;

      if (waitlistRegs.length > 0) {
        this.db
          .prepare(
            "UPDATE activity_waitlists SET status = 'CANCELLED', updated_at = datetime('now', '+7 hours') WHERE activity_id = ? AND status IN ('WAITING', 'NOTIFIED')"
          )
          .run(activityId);

        for (const w of waitlistRegs) {
          insertNotif.run(
            w.student_id,
            'Hoạt động trong danh sách chờ đã bị hủy',
            `Hoạt động "${act.title}" mà bạn đang chờ chỗ đã được Quản lý xin phép Admin hủy bỏ. Lý do: ${act.cancel_reason || 'Theo kế hoạch của BTC'}.`,
            'WARNING'
          );
        }
      }
    } else {
      const reason = note.trim() || 'Admin chưa chấp thuận hủy hoạt động này.';
      this.db
        .prepare("UPDATE activities SET status = 'APPROVED', reject_reason = ? WHERE id = ?")
        .run(reason, activityId);

      this.db
        .prepare('INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, ?)')
        .run(
          act.manager_id,
          'Yêu cầu hủy hoạt động bị từ chối',
          `Admin không duyệt yêu cầu hủy "${act.title}". Ghi chú: ${reason}`,
          'WARNING'
        );
    }

    this.recordAuditLog({
      adminId,
      action: 'REVIEW_ACTIVITY_CANCEL',
      targetType: 'ACTIVITY',
      targetId: activityId,
      summary: `${decision === 'APPROVE' ? 'Duyệt hủy' : 'Từ chối hủy'} hoạt động "${act.title}"`,
      details: { decision, title: act.title, note: note.trim() || null }
    });

    return this.db.prepare('SELECT * FROM activities WHERE id = ?').get(activityId);
  }

  // ======================== BÁO CÁO (REPORTS) & THÔNG BÁO ========================

  public createReport(
    reporterId: number,
    senderRole: 'STUDENT' | 'MANAGER',
    input: { targetType?: ReportTargetType; targetId?: number | null; title: string; content: string }
  ) {
    const title = input.title?.trim();
    const content = input.content?.trim();
    const targetType = input.targetType || 'OTHER';
    const targetId = input.targetId ?? null;

    if (!title || !content) {
      throw new AppError('Vui lòng nhập tiêu đề và nội dung báo cáo.', 400);
    }

    const res = this.db
      .prepare(
        `INSERT INTO reports (reporter_id, sender_role, target_type, target_id, title, content, status)
         VALUES (?, ?, ?, ?, ?, ?, 'OPEN')`
      )
      .run(reporterId, senderRole, targetType, targetId, title, content);

    const admins = this.db.prepare("SELECT id FROM users WHERE role = 'ADMIN'").all() as Array<{ id: number }>;
    const insertNotif = this.db.prepare(
      'INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, ?)'
    );
    const roleLabel = senderRole === 'STUDENT' ? 'Sinh viên' : 'Quản lý hoạt động';
    for (const admin of admins) {
      insertNotif.run(admin.id, `Báo cáo mới từ ${roleLabel}`, title, 'WARNING');
    }

    return this.db.prepare('SELECT * FROM reports WHERE id = ?').get(Number(res.lastInsertRowid));
  }

  public getMyReports(userId: number) {
    return this.db
      .prepare('SELECT * FROM reports WHERE reporter_id = ? ORDER BY created_at DESC')
      .all(userId);
  }

  public listReportsForAdmin(
    senderRole?: string,
    status?: string,
    targetType?: string,
    search = ''
  ) {
    let sql = `
      SELECT
        rp.*,
        u.full_name AS reporter_name,
        u.email AS reporter_email,
        u.phone AS reporter_phone,
        u.student_code AS reporter_student_code
      FROM reports rp
      JOIN users u ON u.id = rp.reporter_id
      WHERE 1=1
    `;
    const params: unknown[] = [];

    if (senderRole && senderRole !== 'ALL') {
      sql += ' AND rp.sender_role = ?';
      params.push(senderRole);
    }
    if (status && status !== 'ALL') {
      sql += ' AND rp.status = ?';
      params.push(status);
    }
    if (targetType && targetType !== 'ALL') {
      sql += ' AND rp.target_type = ?';
      params.push(targetType);
    }

    sql += ' ORDER BY rp.created_at DESC, rp.id DESC';
    const rows = this.db.prepare(sql).all(...params) as Array<Record<string, unknown>>;

    const getActivityTitle = this.db.prepare('SELECT title FROM activities WHERE id = ?');
    const getUserInfo = this.db.prepare('SELECT full_name, student_code, role FROM users WHERE id = ?');
    const getProofInfo = this.db.prepare(
      `SELECT a.title AS activity_title, u.full_name AS student_name
       FROM proof_submissions ps
       JOIN registrations r ON r.id = ps.registration_id
       JOIN activities a ON a.id = r.activity_id
       JOIN users u ON u.id = r.student_id
       WHERE ps.id = ?`
    );

    const enriched = rows.map((rp) => {
      let targetLabel: string | null = null;
      const tId = rp.target_id ? Number(rp.target_id) : null;
      if (tId) {
        if (rp.target_type === 'ACTIVITY') {
          const act = getActivityTitle.get(tId) as { title?: string } | undefined;
          targetLabel = act?.title ? `Hoạt động #${tId}: ${act.title}` : `Hoạt động #${tId}`;
        } else if (rp.target_type === 'USER') {
          const usr = getUserInfo.get(tId) as
            | { full_name?: string; student_code?: string; role?: string }
            | undefined;
          targetLabel = usr?.full_name
            ? `Tài khoản #${tId}: ${usr.full_name}${usr.student_code ? ` (${usr.student_code})` : ''}`
            : `Tài khoản #${tId}`;
        } else if (rp.target_type === 'PROOF') {
          const pf = getProofInfo.get(tId) as
            | { activity_title?: string; student_name?: string }
            | undefined;
          targetLabel = pf?.activity_title
            ? `Minh chứng #${tId}: ${pf.student_name} — ${pf.activity_title}`
            : `Minh chứng #${tId}`;
        }
      }
      return {
        ...rp,
        target_label: targetLabel
      };
    });

    const q = removeDiacritics(search.trim().toLowerCase());
    if (!q) return enriched;

    return enriched.filter((rp: Record<string, unknown>) => {
      const haystack = removeDiacritics(
        `${rp.title || ''} ${rp.content || ''} ${rp.reporter_name || ''} ${rp.reporter_email || ''} ${rp.reporter_student_code || ''} ${rp.target_label || ''}`.toLowerCase()
      );
      return haystack.includes(q);
    });
  }

  public getReportsSummary() {
    const count = (sql: string) => Number((this.db.prepare(sql).get() as { cnt: number }).cnt || 0);
    return {
      total: count('SELECT COUNT(*) AS cnt FROM reports'),
      open: count("SELECT COUNT(*) AS cnt FROM reports WHERE status = 'OPEN'"),
      inProgress: count("SELECT COUNT(*) AS cnt FROM reports WHERE status = 'IN_PROGRESS'"),
      resolved: count("SELECT COUNT(*) AS cnt FROM reports WHERE status = 'RESOLVED'")
    };
  }

  public resolveReport(
    reportId: number,
    status: ReportStatus,
    adminResponse: string,
    adminId?: number
  ) {
    const report = this.db
      .prepare('SELECT * FROM reports WHERE id = ?')
      .get(reportId) as Record<string, unknown> | undefined;

    if (!report) {
      throw new AppError('Không tìm thấy báo cáo.', 404);
    }
    if (!['OPEN', 'IN_PROGRESS', 'RESOLVED'].includes(status)) {
      throw new AppError('Trạng thái xử lý không hợp lệ.', 400);
    }

    this.db
      .prepare(
        `UPDATE reports
         SET status = ?, admin_response = ?, updated_at = datetime('now', '+7 hours')
         WHERE id = ?`
      )
      .run(status, adminResponse.trim() || null, reportId);

    this.db
      .prepare('INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, ?)')
      .run(
        report.reporter_id,
        'Admin đã phản hồi báo cáo của bạn',
        `Báo cáo "${report.title}" chuyển trạng thái ${status}. Phản hồi: ${adminResponse.trim() || 'Đã tiếp nhận xử lý.'}`,
        status === 'RESOLVED' ? 'SUCCESS' : 'INFO'
      );

    this.recordAuditLog({
      adminId,
      action: 'RESOLVE_REPORT',
      targetType: 'REPORT',
      targetId: reportId,
      summary: `Cập nhật báo cáo "${report.title}" → ${status}`,
      details: { status, adminResponse: adminResponse.trim() || null }
    });

    return this.db.prepare('SELECT * FROM reports WHERE id = ?').get(reportId);
  }

  public getNotifications(userId: number) {
    return this.db
      .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50')
      .all(userId);
  }

  public markAllNotificationsRead(userId: number) {
    this.db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(userId);
  }
  public exportStudentsSummaryCsv(
    options: { search?: string; status?: string; semester?: string; sortBy?: string } = {}
  ): string {
    const students = this.listStudentsForAdmin({
      ...options,
      sortBy: options.sortBy || 'points_desc'
    });

    const header = [
      'MSSV',
      'Họ và tên',
      'Email',
      'Số điện thoại',
      'Trạng thái',
      'Số hoạt động đã duyệt',
      'Tổng điểm rèn luyện'
    ].join(',');

    const rows = students.map((s) =>
      [
        escapeCsvCell(s.student_code),
        escapeCsvCell(s.full_name),
        escapeCsvCell(s.email),
        escapeCsvCell(s.phone),
        escapeCsvCell(s.status),
        escapeCsvCell(s.approved_activities_count),
        escapeCsvCell(s.total_points)
      ].join(',')
    );

    return `\uFEFF${[header, ...rows].join('\r\n')}\r\n`;
  }
public sendBroadcastNotification(
    title: string,
    message: string,
    targetRole: string,
    adminId?: number
  ) {
    const cleanTitle = typeof title === 'string' ? title.trim() : '';
    const cleanMessage = typeof message === 'string' ? message.trim() : '';

    if (!cleanTitle || !cleanMessage) {
      const err = new Error(
        'Tiêu đề và nội dung thông báo không được để trống'
      ) as Error & { statusCode?: number };
      err.statusCode = 400;
      throw err;
    }

    const validRoles = ['ALL', 'STUDENT', 'MANAGER'];
    if (typeof targetRole !== 'string' || !validRoles.includes(targetRole)) {
      const err = new Error('Đối tượng nhận thông báo không hợp lệ') as Error & {
        statusCode?: number;
      };
      err.statusCode = 400;
      throw err;
    }

    const recipients =
      targetRole === 'ALL'
        ? (this.db
            .prepare("SELECT id FROM users WHERE role IN ('STUDENT', 'MANAGER')")
            .all() as Array<{ id: number }>)
        : (this.db
            .prepare('SELECT id FROM users WHERE role = ?')
            .all(targetRole) as Array<{ id: number }>);

    const insertBroadcast = this.db.prepare(`
      INSERT INTO broadcast_notifications (title, message, target_role, sent_count)
      VALUES (?, ?, ?, ?)
    `);

    const insertNotif = this.db.prepare(`
      INSERT INTO notifications (user_id, title, message, type, is_read)
      VALUES (?, ?, ?, 'INFO', 0)
    `);

    this.db.exec('BEGIN');
    try {
      const info = insertBroadcast.run(cleanTitle, cleanMessage, targetRole, recipients.length);
      for (const u of recipients) {
        insertNotif.run(
          u.id,
          `[Thông báo hệ thống] ${cleanTitle}`,
          cleanMessage
        );
      }
      this.db.exec('COMMIT');
      const broadcastId = Number(info.lastInsertRowid);
      this.recordAuditLog({
        adminId,
        action: 'SEND_BROADCAST',
        targetType: 'BROADCAST',
        targetId: broadcastId,
        summary: `Phát thông báo toàn trường "${cleanTitle}" (${targetRole} • ${recipients.length} người nhận)`,
        details: { targetRole, sentCount: recipients.length, title: cleanTitle }
      });
      return {
        broadcastId,
        sentCount: recipients.length
      };
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  public listBroadcastHistory(limit = 20) {
    const safeLimit = Math.min(Math.max(Math.trunc(Number(limit) || 20), 1), 100);
    return this.db
      .prepare(
        `SELECT id, title, message, target_role, sent_count, created_at
         FROM broadcast_notifications
         ORDER BY id DESC
         LIMIT ?`
      )
      .all(safeLimit);
  }
}