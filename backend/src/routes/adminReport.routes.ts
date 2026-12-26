import { Router } from 'express';
import { parseBooleanFlag } from '../utils/helpers';
import type { SqliteDatabase } from '../db/database';
import { AdminReportService } from '../services/adminReport.service';
import { AUDIT_ACTIONS, AuditLogService } from '../services/auditLog.service';
import { AuthRequest, requireRole } from '../middlewares/auth.middleware';
import { ReportStatus } from '../types/models';

export function createAdminReportRouter(
  db: SqliteDatabase,
  authenticate: (req: AuthRequest, res: any, next: any) => void
) {
  const router = Router();
  const arService = new AdminReportService(db);
  const auditService = new AuditLogService(db);

  // ======================== BÁO CÁO & THÔNG BÁO (STUDENT & MANAGER) ========================

  router.post(
    '/reports',
    authenticate,
    requireRole('STUDENT', 'MANAGER'),
    (req: AuthRequest, res, next) => {
      try {
        const senderRole = req.authUser!.role as 'STUDENT' | 'MANAGER';
        const report = arService.createReport(req.authUser!.userId, senderRole, req.body);
        res.status(201).json({
          message: 'Đã gửi báo cáo lên Admin thành công.',
          report
        });
      } catch (err) {
        next(err);
      }
    }
  );

  router.get('/reports/mine', authenticate, requireRole('STUDENT', 'MANAGER'), (req: AuthRequest, res, next) => {
    try {
      const reports = arService.getMyReports(req.authUser!.userId);
      res.json({ reports });
    } catch (err) {
      next(err);
    }
  });

  router.get('/notifications', authenticate, (req: AuthRequest, res, next) => {
    try {
      const notifications = arService.getNotifications(req.authUser!.userId);
      res.json({ notifications });
    } catch (err) {
      next(err);
    }
  });

  const handleMarkAllNotificationsRead = (req: AuthRequest, res: any, next: any) => {
    try {
      const result = arService.markAllNotificationsRead(req.authUser!.userId);
      res.json({
        message: 'Đã đánh dấu tất cả thông báo là đã đọc.',
        ...result
      });
    } catch (err) {
      next(err);
    }
  };

  router.patch('/notifications/read-all', authenticate, handleMarkAllNotificationsRead);
  router.post('/notifications/read-all', authenticate, handleMarkAllNotificationsRead);

  router.patch('/notifications/:id/read', authenticate, (req: AuthRequest, res, next) => {
    try {
      const result = arService.markNotificationRead(req.authUser!.userId, Number(req.params.id));
      res.json({
        message: 'Đã đánh dấu thông báo là đã đọc.',
        ...result
      });
    } catch (err) {
      next(err);
    }
  });

  // ======================== QUẢN TRỊ VIÊN (ADMIN) ========================

  router.get('/admin/dashboard', authenticate, requireRole('ADMIN'), (_req, res, next) => {
    try {
      const stats = arService.getDashboardStats();
      res.json({ stats });
    } catch (err) {
      next(err);
    }
  });

  router.get('/admin/audit-logs', authenticate, requireRole('ADMIN'), (req: AuthRequest, res, next) => {
    try {
      const pageRaw = req.query.page !== undefined ? Number(req.query.page) : 1;
      const limitRaw = req.query.limit !== undefined ? Number(req.query.limit) : 20;
      const page = Number.isInteger(pageRaw) && pageRaw >= 1 ? pageRaw : 1;
      const limit = Number.isInteger(limitRaw) && limitRaw >= 1 ? Math.min(100, limitRaw) : 20;

      const action = req.query.action ? String(req.query.action).trim() : undefined;
      const actorIdRaw =
        req.query.actorId !== undefined && String(req.query.actorId).trim() !== ''
          ? Number(req.query.actorId)
          : undefined;
      const actorId =
        actorIdRaw !== undefined && Number.isInteger(actorIdRaw) && actorIdRaw > 0
          ? actorIdRaw
          : undefined;

      const result = auditService.listAuditLogs(page, limit, { action, actorId });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  router.get('/admin/settings', authenticate, requireRole('ADMIN'), (_req, res, next) => {
    try {
      const settings = arService.getSystemSettings();
      res.json({ settings });
    } catch (err) {
      next(err);
    }
  });

  router.put('/admin/settings/:key', authenticate, requireRole('ADMIN'), (req, res, next) => {
    try {
      const setting = arService.updateSystemSetting(String(req.params.key), String(req.body.value));
      res.json({ message: 'Cập nhật cấu hình thành công.', setting });
    } catch (err) {
      next(err);
    }
  });

  router.get('/admin/managers', authenticate, requireRole('ADMIN'), (req, res, next) => {
    try {
      const status = req.query.status ? String(req.query.status) : undefined;
      const managers = arService.listManagers(status);
      res.json({ managers });
    } catch (err) {
      next(err);
    }
  });

  router.post('/admin/managers/:id/review', authenticate, requireRole('ADMIN'), (req: AuthRequest, res, next) => {
    try {
      const { decision, rejectReason } = req.body as {
        decision: 'APPROVE' | 'REJECT';
        rejectReason?: string;
      };
      const targetManagerId = Number(req.params.id);
      const manager = arService.reviewManagerAccount(targetManagerId, decision, rejectReason);
      auditService.logAudit(
        req.authUser!.userId,
        AUDIT_ACTIONS.REVIEW_MANAGER,
        'USER',
        targetManagerId,
        { decision, rejectReason: rejectReason || null }
      );
      res.json({
        message: decision === 'APPROVE' ? 'Đã duyệt tài khoản Quản lý.' : 'Đã từ chối tài khoản Quản lý.',
        manager
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/admin/users/:id/lock', authenticate, requireRole('ADMIN'), (req: AuthRequest, res, next) => {
    try {
      const parsedLock = parseBooleanFlag(req.body?.lock);
      if (parsedLock === null) {
        res.status(400).json({ error: 'Giá trị lock không hợp lệ (chỉ nhận true/false).' });
        return;
      }

      const targetUserId = Number(req.params.id);
      const updatedUser = arService.toggleUserLock(targetUserId, parsedLock);
      auditService.logAudit(
        req.authUser!.userId,
        parsedLock ? AUDIT_ACTIONS.LOCK_USER : AUDIT_ACTIONS.UNLOCK_USER,
        'USER',
        targetUserId,
        { lock: parsedLock }
      );
      const statusMessage = parsedLock ? 'Đã khóa tài khoản.' : 'Đã mở khóa tài khoản.';

      res.json({ message: statusMessage, user: updatedUser });
    } catch (err) {
      next(err);
    }
  });

  router.get('/admin/students', authenticate, requireRole('ADMIN'), (req, res, next) => {
    try {
      const search = req.query.search ? String(req.query.search) : '';
      const students = arService.listStudentsForAdmin(search);
      res.json({ students });
    } catch (err) {
      next(err);
    }
  });

  router.get(
    '/admin/students/export-csv',
    authenticate,
    requireRole('ADMIN'),
    (req: AuthRequest, res, next) => {
      try {
        const csv = arService.exportStudentsSummaryCsv();
        auditService.logAudit(
          req.authUser!.userId,
          AUDIT_ACTIONS.EXPORT_CSV,
          'STUDENT_SUMMARY',
          null,
          { scope: 'ADMIN_STUDENTS_SUMMARY' }
        );
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader(
          'Content-Disposition',
          'attachment; filename="bao-cao-diem-sinh-vien.csv"'
        );
        res.send(csv);
      } catch (err) {
        next(err);
      }
    }
  );

  router.get('/admin/students/:id', authenticate, requireRole('ADMIN'), (req, res, next) => {
    try {
      const detail = arService.getStudentFullDetailForAdmin(Number(req.params.id));
      res.json(detail);
    } catch (err) {
      next(err);
    }
  });

  router.get('/admin/activities', authenticate, requireRole('ADMIN'), (req, res, next) => {
    try {
      const status = req.query.status ? String(req.query.status) : undefined;
      const activities = arService.listActivitiesForAdmin(status);
      res.json({ activities });
    } catch (err) {
      next(err);
    }
  });

  router.post('/admin/activities/:id/review', authenticate, requireRole('ADMIN'), (req, res, next) => {
    try {
      const { decision, rejectReason } = req.body as {
        decision: 'APPROVE' | 'REJECT';
        rejectReason?: string;
      };
      const activity = arService.reviewActivityProposal(Number(req.params.id), decision, rejectReason);
      res.json({
        message: decision === 'APPROVE' ? 'Đã duyệt hoạt động.' : 'Đã từ chối hoạt động.',
        activity
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/admin/activities/:id/review-cancel', authenticate, requireRole('ADMIN'), (req, res, next) => {
    try {
      const { decision, note } = req.body as {
        decision: 'APPROVE' | 'REJECT';
        note?: string;
      };
      const activity = arService.reviewActivityCancelRequest(Number(req.params.id), decision, note);
      res.json({
        message:
          decision === 'APPROVE'
            ? 'Đã duyệt hủy hoạt động và thông báo tới các sinh viên.'
            : 'Đã từ chối yêu cầu hủy hoạt động.',
        activity
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/admin/reports', authenticate, requireRole('ADMIN'), (req, res, next) => {
    try {
      const senderRole = req.query.senderRole ? String(req.query.senderRole) : undefined;
      const status = req.query.status ? String(req.query.status) : undefined;
      const reports = arService.listReportsForAdmin(senderRole, status);
      res.json({ reports });
    } catch (err) {
      next(err);
    }
  });

  router.put('/admin/reports/:id', authenticate, requireRole('ADMIN'), (req, res, next) => {
    try {
      const { status, adminResponse } = req.body as { status: ReportStatus; adminResponse: string };
      const report = arService.resolveReport(Number(req.params.id), status, adminResponse || '');
      res.json({
        message: 'Đã cập nhật xử lý báo cáo.',
        report
      });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/admin/broadcasts',
    authenticate,
    requireRole('ADMIN'),
    (req: AuthRequest, res, next) => {
      try {
        const { title, message, targetRole } = (req.body || {}) as {
          title: string;
          message: string;
          targetRole: string;
        };
        const result = arService.sendBroadcastNotification(title, message, targetRole);
        const broadcastId =
          (result as { id?: number; broadcastId?: number }).id ??
          (result as { broadcastId?: number }).broadcastId ??
          null;
        auditService.logAudit(
          req.authUser!.userId,
          AUDIT_ACTIONS.SEND_BROADCAST,
          'BROADCAST',
          broadcastId,
          { title, targetRole, sentCount: result.sentCount }
        );
        res.status(201).json({
          success: true,
          message: `Đã gửi thông báo đến ${result.sentCount} người dùng.`,
          data: result
        });
      } catch (err: unknown) {
        if (
          err instanceof Error &&
          (err as Error & { statusCode?: number }).statusCode === 400
        ) {
          res.status(400).json({ success: false, message: err.message });
          return;
        }
        next(err);
      }
    }
  );

  return router;
}
