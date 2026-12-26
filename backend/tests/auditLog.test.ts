import express from 'express';
import type { AddressInfo } from 'node:net';
import { describe, it, expect, beforeEach } from 'vitest';
import { createDatabase, type SqliteDatabase } from '../src/db/database';
import { AuthUserService } from '../src/services/authUser.service';
import { AdminReportService } from '../src/services/adminReport.service';
import {
  AUDIT_ACTIONS,
  AuditLogService,
  sanitizeAuditMetadata
} from '../src/services/auditLog.service';
import { createAdminReportRouter } from '../src/routes/adminReport.routes';
import type { AuthRequest } from '../src/middlewares/auth.middleware';

describe('AuditLogService & Audit Log API (UP-43)', () => {
  let db: SqliteDatabase;
  let authService: AuthUserService;
  let adminService: AdminReportService;
  let auditService: AuditLogService;
  let adminId: number;
  let managerId: number;
  let studentId: number;

  beforeEach(() => {
    db = createDatabase(':memory:');
    authService = new AuthUserService(db);
    adminService = new AdminReportService(db);
    auditService = new AuditLogService(db);

    const adminUser = authService.registerManager({
      email: 'admin.audit@uni.edu.vn',
      fullName: 'Quản Trị Hệ Thống',
      dob: '1990-01-01',
      phone: '0901000111',
      address: 'Huế',
      password: 'Password123!'
    }).user;
    adminService.reviewManagerAccount(adminUser.id, 'APPROVE');
    db.prepare("UPDATE users SET role = 'ADMIN' WHERE id = ?").run(adminUser.id);
    adminId = adminUser.id;

    const managerUser = authService.registerManager({
      email: 'manager.audit@uni.edu.vn',
      fullName: 'Nguyễn Quản Lý',
      dob: '1995-05-15',
      phone: '0902000222',
      address: 'Huế',
      password: 'Password123!'
    }).user;
    adminService.reviewManagerAccount(managerUser.id, 'APPROVE');
    managerId = managerUser.id;

    const studentUser = authService.registerStudent({
      email: 'student.audit@uni.edu.vn',
      studentCode: '25S1020099',
      fullName: 'Trần Sinh Viên',
      dob: '2006-09-20',
      phone: '0903000333',
      password: 'Password123!'
    }).user;
    studentId = studentUser.id;
  });

  it('logAudit() & listAuditLogs(): lưu nhật ký kèm thông tin người thực hiện và sắp xếp mới nhất lên đầu', () => {
    auditService.logAudit(adminId, AUDIT_ACTIONS.LOCK_USER, 'USER', studentId, { lock: true });
    auditService.logAudit(managerId, AUDIT_ACTIONS.REVIEW_PROOF, 'PROOF_SUBMISSION', 42, {
      decision: 'CONFIRM'
    });

    const result = auditService.listAuditLogs(1, 20);

    expect(result.total).toBe(2);
    expect(result.page).toBe(1);
    expect(result.limit).toBe(20);
    expect(result.items).toHaveLength(2);

    // Bản ghi mới nhất lên đầu
    expect(result.items[0].action).toBe(AUDIT_ACTIONS.REVIEW_PROOF);
    expect(result.items[0].actor_name).toBe('Nguyễn Quản Lý');
    expect(result.items[0].actor_email).toBe('manager.audit@uni.edu.vn');
    expect(result.items[0].target_id).toBe(42);
    expect(result.items[0].created_at).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);

    expect(result.items[1].action).toBe(AUDIT_ACTIONS.LOCK_USER);
    expect(result.items[1].actor_name).toBe('Quản Trị Hệ Thống');
    expect(result.items[1].actor_role).toBe('ADMIN');
  });

  it('listAuditLogs(): hỗ trợ lọc theo action, actorId và phân trang chính xác', () => {
    auditService.logAudit(adminId, AUDIT_ACTIONS.LOCK_USER, 'USER', studentId, { lock: true });
    auditService.logAudit(adminId, AUDIT_ACTIONS.UNLOCK_USER, 'USER', studentId, { lock: false });
    auditService.logAudit(adminId, AUDIT_ACTIONS.EXPORT_CSV, 'STUDENT_SUMMARY', null);
    auditService.logAudit(managerId, AUDIT_ACTIONS.REVIEW_PROOF, 'PROOF_SUBMISSION', 7);

    const byAction = auditService.listAuditLogs(1, 10, { action: AUDIT_ACTIONS.LOCK_USER });
    expect(byAction.total).toBe(1);
    expect(byAction.items[0].action).toBe(AUDIT_ACTIONS.LOCK_USER);

    const byActor = auditService.listAuditLogs(1, 10, { actorId: managerId });
    expect(byActor.total).toBe(1);
    expect(byActor.items[0].actor_id).toBe(managerId);

    const page1 = auditService.listAuditLogs(1, 2);
    const page2 = auditService.listAuditLogs(2, 2);
    expect(page1.total).toBe(4);
    expect(page1.items).toHaveLength(2);
    expect(page2.items).toHaveLength(2);
    expect(page1.items[0].id).toBeGreaterThan(page2.items[0].id);
  });

  it('sanitizeAuditMetadata() & logAudit(): tự động loại bỏ các khóa nhạy cảm kể cả lồng sâu', () => {
    const cleaned = sanitizeAuditMetadata({
      reason: 'Khóa do vi phạm',
      password: 'secret-password',
      accessToken: 'jwt-123',
      nested: {
        otpCode: '123456',
        authorization: 'Bearer abc',
        note: 'giữ lại trường an toàn'
      },
      list: [{ secretKey: 'xyz', label: 'ok' }]
    });

    expect(cleaned).toEqual({
      reason: 'Khóa do vi phạm',
      nested: { note: 'giữ lại trường an toàn' },
      list: [{ label: 'ok' }]
    });

    auditService.logAudit(adminId, AUDIT_ACTIONS.SEND_BROADCAST, 'BROADCAST', 1, {
      title: 'Thông báo nghỉ lễ',
      password: 'do-not-save',
      otp: '999999',
      cookie: 'sid=abc'
    });

    const latest = auditService.listAuditLogs(1, 1).items[0];
    expect(latest.metadata).not.toBeNull();
    expect(latest.metadata).toContain('Thông báo nghỉ lễ');
    expect(latest.metadata).not.toContain('do-not-save');
    expect(latest.metadata).not.toContain('999999');
    expect(latest.metadata).not.toContain('sid=abc');
  });

  it('API /api/admin/audit-logs & luồng khóa/mở khóa + xuất CSV: chặn role không phải ADMIN và tự động ghi log', async () => {
    const app = express();
    app.use(express.json());

    const mockAuthenticate = (req: AuthRequest, _res: any, next: any) => {
      const role = String(req.headers['x-test-role'] || 'ADMIN');
      const userId = Number(req.headers['x-test-user-id'] || adminId);
      req.authUser = {
        userId,
        role,
        email: 'test@uni.edu.vn'
      } as unknown as AuthRequest['authUser'];
      next();
    };

    app.use('/api', createAdminReportRouter(db, mockAuthenticate));
    app.use((err: any, _req: any, res: any, _next: any) => {
      res.status(err?.statusCode || 500).json({ error: err?.message || 'Internal error' });
    });

    const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });

    try {
      const { port } = server.address() as AddressInfo;
      const baseUrl = `http://127.0.0.1:${port}`;

      // 1. Sinh viên & Quản lý bị chặn 403 khi xem nhật ký
      const studentRes = await fetch(`${baseUrl}/api/admin/audit-logs`, {
        headers: { 'x-test-role': 'STUDENT', 'x-test-user-id': String(studentId) }
      });
      expect(studentRes.status).toBe(403);

      const managerRes = await fetch(`${baseUrl}/api/admin/audit-logs`, {
        headers: { 'x-test-role': 'MANAGER', 'x-test-user-id': String(managerId) }
      });
      expect(managerRes.status).toBe(403);

      // 2. Admin thực hiện khóa, mở khóa và xuất CSV
      const lockRes = await fetch(`${baseUrl}/api/admin/users/${studentId}/lock`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-test-role': 'ADMIN',
          'x-test-user-id': String(adminId)
        },
        body: JSON.stringify({ lock: true })
      });
      expect(lockRes.status).toBe(200);

      const unlockRes = await fetch(`${baseUrl}/api/admin/users/${studentId}/lock`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-test-role': 'ADMIN',
          'x-test-user-id': String(adminId)
        },
        body: JSON.stringify({ lock: false })
      });
      expect(unlockRes.status).toBe(200);

      const csvRes = await fetch(`${baseUrl}/api/admin/students/export-csv`, {
        headers: { 'x-test-role': 'ADMIN', 'x-test-user-id': String(adminId) }
      });
      expect(csvRes.status).toBe(200);

      // 3. Admin gọi GET /api/admin/audit-logs đọc lại đủ 3 bản ghi
      const logsRes = await fetch(`${baseUrl}/api/admin/audit-logs?page=1&limit=10`, {
        headers: { 'x-test-role': 'ADMIN', 'x-test-user-id': String(adminId) }
      });
      expect(logsRes.status).toBe(200);

      const body = (await logsRes.json()) as {
        total: number;
        items: Array<{ action: string; target_id: number | null }>;
      };
      expect(body.total).toBe(3);
      expect(body.items.map((item) => item.action)).toEqual([
        AUDIT_ACTIONS.EXPORT_CSV,
        AUDIT_ACTIONS.UNLOCK_USER,
        AUDIT_ACTIONS.LOCK_USER
      ]);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
