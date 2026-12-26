import { Router } from 'express';
import type { SqliteDatabase } from '../db/database';
import { AuthRequest, requireRole } from '../middlewares/auth.middleware';
import { SemesterService } from '../services/semester.service';
import { AUDIT_ACTIONS, AuditLogService } from '../services/auditLog.service';

export function createSemesterRouter(
  db: SqliteDatabase,
  authenticate: (req: AuthRequest, res: any, next: any) => void
) {
  const router = Router();
  const semesterService = new SemesterService(db);
  const auditService = new AuditLogService(db);

  // Lấy danh sách học kỳ (mọi tài khoản đã đăng nhập đều xem được)
  router.get('/semesters', authenticate, (_req: AuthRequest, res, next) => {
    try {
      const semesters = semesterService.listSemesters();
      const activeSemester = semesterService.getActiveSemester();
      res.json({ semesters, activeSemester });
    } catch (err) {
      next(err);
    }
  });

  // Lấy học kỳ đang kích hoạt
  router.get('/semesters/active', authenticate, (_req: AuthRequest, res, next) => {
    try {
      const activeSemester = semesterService.getActiveSemester();
      res.json({ activeSemester });
    } catch (err) {
      next(err);
    }
  });

  // ======================== ADMIN QUẢN LÝ HỌC KỲ ========================

  router.post(
    '/admin/semesters',
    authenticate,
    requireRole('ADMIN'),
    (req: AuthRequest, res, next) => {
      try {
        const semester = semesterService.createSemester(req.body);
        const createdId =
          typeof (semester as { id?: unknown })?.id === 'number'
            ? (semester as { id: number }).id
            : null;
        auditService.logAudit(
          req.authUser!.userId,
          AUDIT_ACTIONS.CREATE_SEMESTER,
          'SEMESTER',
          createdId,
          { name: req.body?.name ?? null, code: req.body?.code ?? null }
        );
        res.status(201).json({
          message: 'Tạo học kỳ mới thành công.',
          semester
        });
      } catch (err) {
        next(err);
      }
    }
  );

  router.put(
    '/admin/semesters/:id',
    authenticate,
    requireRole('ADMIN'),
    (req: AuthRequest, res, next) => {
      try {
        const id = Number(req.params.id);
        const semester = semesterService.updateSemester(id, req.body);
        const body = (req.body || {}) as Record<string, unknown>;
        if (
          body.status === 'CLOSED' ||
          body.is_active === false ||
          body.is_active === 0 ||
          body.isActive === false
        ) {
          auditService.logAudit(
            req.authUser!.userId,
            AUDIT_ACTIONS.CLOSE_SEMESTER,
            'SEMESTER',
            id,
            { via: 'UPDATE' }
          );
        }
        res.json({
          message: 'Cập nhật học kỳ thành công.',
          semester
        });
      } catch (err) {
        next(err);
      }
    }
  );

  router.patch(
    '/admin/semesters/:id/activate',
    authenticate,
    requireRole('ADMIN'),
    (req: AuthRequest, res, next) => {
      try {
        const id = Number(req.params.id);
        const semester = semesterService.setActiveSemester(id);
        res.json({
          message: 'Đã kích hoạt học kỳ hiện tại thành công.',
          semester
        });
      } catch (err) {
        next(err);
      }
    }
  );

  router.delete(
    '/admin/semesters/:id',
    authenticate,
    requireRole('ADMIN'),
    (req: AuthRequest, res, next) => {
      try {
        const id = Number(req.params.id);
        const result = semesterService.deleteSemester(id);
        auditService.logAudit(
          req.authUser!.userId,
          AUDIT_ACTIONS.CLOSE_SEMESTER,
          'SEMESTER',
          id,
          { via: 'DELETE' }
        );
        res.json({
          message: 'Đã xóa học kỳ thành công.',
          ...result
        });
      } catch (err) {
        next(err);
      }
    }
  );

  return router;
}
