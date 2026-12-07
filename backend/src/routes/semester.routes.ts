import { Router } from 'express';
import type { SqliteDatabase } from '../db/database';
import { AuthRequest, requireRole } from '../middlewares/auth.middleware';
import { SemesterService } from '../services/semester.service';

export function createSemesterRouter(
  db: SqliteDatabase,
  authenticate: (req: AuthRequest, res: any, next: any) => void
) {
  const router = Router();
  const semesterService = new SemesterService(db);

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