import { Router } from 'express';
import { parseBooleanFlag } from '../utils/helpers';
import type { SqliteDatabase } from '../db/database';
import { AdminReportService } from '../services/adminReport.service';
import { AuthRequest, requireRole } from '../middlewares/auth.middleware';
import { ReportStatus } from '../types/models';

export function createAdminReportRouter(
  db: SqliteDatabase,
  authenticate: (req: AuthRequest, res: any, next: any) => void
) {
  const router = Router();
  const arService = new AdminReportService(db);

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

  router.post('/notifications/read-all', authenticate, (req: AuthRequest, res, next) => {
    try {
      arService.markAllNotificationsRead(req.authUser!.userId);
      res.json({ message: 'Đã đánh dấu tất cả thông báo là đã đọc.' });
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

  router.get('/admin/analytics', authenticate, requireRole('ADMIN'), (_req, res, next) => {
    try {
      const analytics = arService.getAdminAnalytics();
      res.json({ analytics });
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

  router.put('/admin/settings/:key', authenticate, requireRole('ADMIN'), (req: AuthRequest, res, next) => {
    try {
      const setting = arService.updateSystemSetting(
        String(req.params.key),
        String(req.body.value),
        req.authUser!.userId
      );
      res.json({ message: 'Cập nhật cấu hình thành công.', setting });
    } catch (err) {
      next(err);
    }
  });

  router.get('/admin/managers', authenticate, requireRole('ADMIN'), (req, res, next) => {
    try {
      const status = req.query.status ? String(req.query.status) : undefined;
      const search = req.query.search ? String(req.query.search) : '';
      const managers = arService.listManagers(status, search);
      res.json({ managers });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/admin/managers/bulk-approve',
    authenticate,
    requireRole('ADMIN'),
    (req: AuthRequest, res, next) => {
      try {
        const ids = Array.isArray(req.body?.managerIds) ? req.body.managerIds : [];
        const result = arService.bulkApproveManagers(ids, req.authUser!.userId);
        res.json({
          message: `Đã duyệt hàng loạt ${result.approvedIds.length} tài khoản Quản lý.`,
          ...result
        });
      } catch (err) {
        next(err);
      }
    }
  );

  router.post('/admin/managers/:id/review', authenticate, requireRole('ADMIN'), (req: AuthRequest, res, next) => {
    try {
      const { decision, rejectReason } = req.body as {
        decision: 'APPROVE' | 'REJECT';
        rejectReason?: string;
      };
      const manager = arService.reviewManagerAccount(
        Number(req.params.id),
        decision,
        rejectReason,
        req.authUser!.userId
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
    const updatedUser = arService.toggleUserLock(targetUserId, parsedLock, req.authUser!.userId);
    const statusMessage = parsedLock ? 'Đã khóa tài khoản.' : 'Đã mở khóa tài khoản.';

    res.json({ message: statusMessage, user: updatedUser });
  } catch (err) {
    next(err);
  }
});

  router.get('/admin/students', authenticate, requireRole('ADMIN'), (req, res, next) => {
    try {
      const search = req.query.search ? String(req.query.search) : '';
      const status = req.query.status ? String(req.query.status) : undefined;
      const semester = req.query.semester ? String(req.query.semester) : undefined;
      const sortBy = req.query.sortBy ? String(req.query.sortBy) : undefined;
      const students = arService.listStudentsForAdmin({ search, status, semester, sortBy });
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
        const search = req.query.search ? String(req.query.search) : '';
        const status = req.query.status ? String(req.query.status) : undefined;
        const semester = req.query.semester ? String(req.query.semester) : undefined;
        const sortBy = req.query.sortBy ? String(req.query.sortBy) : undefined;
        const csv = arService.exportStudentsSummaryCsv({ search, status, semester, sortBy });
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
  router.post(
    '/admin/students/:id/adjust-points',
    authenticate,
    requireRole('ADMIN'),
    (req: AuthRequest, res, next) => {
      try {
        const result = arService.adjustStudentPoints(
          Number(req.params.id),
          req.body || {},
          req.authUser!.userId
        );
        res.status(201).json({
          message: 'Đã điều chỉnh điểm rèn luyện cho sinh viên thành công.',
          ...result
        });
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
      const search = req.query.search ? String(req.query.search) : '';
      const activities = arService.listActivitiesForAdmin(status, search);
      res.json({ activities });
    } catch (err) {
      next(err);
    }
  });

  router.get(
    '/admin/activities/export-csv',
    authenticate,
    requireRole('ADMIN'),
    (req: AuthRequest, res, next) => {
      try {
        const status = req.query.status ? String(req.query.status) : undefined;
        const search = req.query.search ? String(req.query.search) : '';
        const csv = arService.exportActivitiesSummaryCsv(status, search);
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader(
          'Content-Disposition',
          'attachment; filename="bao-cao-hoat-dong.csv"'
        );
        res.send(csv);
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    '/admin/activities/bulk-approve',
    authenticate,
    requireRole('ADMIN'),
    (req: AuthRequest, res, next) => {
      try {
        const ids = Array.isArray(req.body?.activityIds) ? req.body.activityIds : [];
        const result = arService.bulkApproveActivities(ids, req.authUser!.userId);
        res.json({
          message: `Đã duyệt hàng loạt ${result.approvedIds.length} hoạt động.`,
          ...result
        });
      } catch (err) {
        next(err);
      }
    }
  );

  router.get('/admin/activities/:id/detail', authenticate, requireRole('ADMIN'), (req, res, next) => {
    try {
      const detail = arService.getActivityDetailForAdmin(Number(req.params.id));
      res.json(detail);
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/admin/activities/:id/force-cancel',
    authenticate,
    requireRole('ADMIN'),
    (req: AuthRequest, res, next) => {
      try {
        const reason = String(req.body?.reason || '');
        const activity = arService.forceCancelActivityByAdmin(
          Number(req.params.id),
          reason,
          req.authUser!.userId
        );
        res.json({
          message: 'Đã đình chỉ hoạt động và gửi thông báo tới Quản lý cùng các sinh viên.',
          activity
        });
      } catch (err) {
        next(err);
      }
    }
  );

  router.post('/admin/activities/:id/review', authenticate, requireRole('ADMIN'), (req: AuthRequest, res, next) => {
    try {
      const { decision, rejectReason } = req.body as {
        decision: 'APPROVE' | 'REJECT';
        rejectReason?: string;
      };
      const activity = arService.reviewActivityProposal(
        Number(req.params.id),
        decision,
        rejectReason,
        req.authUser!.userId
      );
      res.json({
        message: decision === 'APPROVE' ? 'Đã duyệt hoạt động.' : 'Đã từ chối hoạt động.',
        activity
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/admin/activities/:id/review-cancel', authenticate, requireRole('ADMIN'), (req: AuthRequest, res, next) => {
    try {
      const { decision, note } = req.body as {
        decision: 'APPROVE' | 'REJECT';
        note?: string;
      };
      const activity = arService.reviewActivityCancelRequest(
        Number(req.params.id),
        decision,
        note,
        req.authUser!.userId
      );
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
      const targetType = req.query.targetType ? String(req.query.targetType) : undefined;
      const search = req.query.search ? String(req.query.search) : '';
      const reports = arService.listReportsForAdmin(senderRole, status, targetType, search);
      const summary = arService.getReportsSummary();
      res.json({ reports, summary });
    } catch (err) {
      next(err);
    }
  });

  router.put('/admin/reports/:id', authenticate, requireRole('ADMIN'), (req: AuthRequest, res, next) => {
    try {
      const { status, adminResponse } = req.body as { status: ReportStatus; adminResponse: string };
      const report = arService.resolveReport(
        Number(req.params.id),
        status,
        adminResponse || '',
        req.authUser!.userId
      );
      res.json({
        message: 'Đã cập nhật xử lý báo cáo.',
        report
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/admin/audit-logs', authenticate, requireRole('ADMIN'), (req, res, next) => {
    try {
      const action = req.query.action ? String(req.query.action) : undefined;
      const search = req.query.search ? String(req.query.search) : undefined;
      const limit = req.query.limit ? Number(req.query.limit) : 60;
      const logs = arService.listAuditLogs({ action, search, limit });
      res.json({ logs });
    } catch (err) {
      next(err);
    }
  });

  router.get('/admin/broadcasts', authenticate, requireRole('ADMIN'), (req, res, next) => {
    try {
      const limit = req.query.limit ? Number(req.query.limit) : 20;
      const broadcasts = arService.listBroadcastHistory(limit);
      res.json({ broadcasts });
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
        const result = arService.sendBroadcastNotification(
          title,
          message,
          targetRole,
          req.authUser!.userId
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


