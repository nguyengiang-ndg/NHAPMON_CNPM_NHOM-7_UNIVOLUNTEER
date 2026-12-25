import { Router } from 'express';
import type { SqliteDatabase } from '../db/database';
import { AuthRequest, requireRole } from '../middlewares/auth.middleware';
import { SemesterService } from '../services/semester.service';
import { AdminReportService } from '../services/adminReport.service';

export function createSemesterRouter(
  db: SqliteDatabase,
  authenticate: (req: AuthRequest, res: any, next: any) => void
) {
  const router = Router();
  const semesterService = new SemesterService(db);
  const arService = new AdminReportService(db);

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
        const semester = semesterService.createSemester(req.body) as Record<string, unknown>;
        arService.recordAuditLog({
          adminId: req.authUser!.userId,
          action: 'MANAGE_SEMESTER',
          targetType: 'SEMESTER',
          targetId: Number(semester.id),
          summary: `Tạo học kỳ mới "${semester.code}" (${semester.name})`,
          details: { operation: 'CREATE', code: semester.code, isActive: semester.is_active }
        });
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
        const semester = semesterService.updateSemester(id, req.body) as Record<string, unknown>;
        arService.recordAuditLog({
          adminId: req.authUser!.userId,
          action: 'MANAGE_SEMESTER',
          targetType: 'SEMESTER',
          targetId: id,
          summary: `Cập nhật học kỳ "${semester.code}" (${semester.name})`,
          details: { operation: 'UPDATE', code: semester.code }
        });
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
        const semester = semesterService.setActiveSemester(id) as Record<string, unknown>;
        arService.recordAuditLog({
          adminId: req.authUser!.userId,
          action: 'MANAGE_SEMESTER',
          targetType: 'SEMESTER',
          targetId: id,
          summary: `Kích hoạt học kỳ hiện tại "${semester.code}"`,
          details: { operation: 'ACTIVATE', code: semester.code }
        });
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
        arService.recordAuditLog({
          adminId: req.authUser!.userId,
          action: 'MANAGE_SEMESTER',
          targetType: 'SEMESTER',
          targetId: id,
          summary: `Xóa học kỳ #${id}`,
          details: { operation: 'DELETE' }
        });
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