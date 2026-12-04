import type { SqliteDatabase } from '../db/database';
import { AppError } from '../types/models';

export interface CreateSemesterInput {
  code: string;
  name: string;
  startDate: string;
  endDate: string;
  isActive?: boolean;
}

export interface UpdateSemesterInput {
  code?: string;
  name?: string;
  startDate?: string;
  endDate?: string;
}

export class SemesterService {
  constructor(private readonly db: SqliteDatabase) {}

  public listSemesters() {
    return this.db
      .prepare('SELECT * FROM semesters ORDER BY is_active DESC, start_date DESC, id DESC')
      .all();
  }

  public getActiveSemester() {
    return this.db.prepare('SELECT * FROM semesters WHERE is_active = 1 LIMIT 1').get() ?? null;
  }

  public createSemester(input: CreateSemesterInput) {
    const code = input.code?.trim().toUpperCase();
    const name = input.name?.trim();
    const startDate = input.startDate?.trim();
    const endDate = input.endDate?.trim();

    if (!code || !name || !startDate || !endDate) {
      throw new AppError('Vui lòng nhập đầy đủ mã học kỳ, tên học kỳ, ngày bắt đầu và ngày kết thúc.', 400);
    }

    if (startDate >= endDate) {
      throw new AppError('Ngày kết thúc phải sau ngày bắt đầu.', 400);
    }

    const existing = this.db.prepare('SELECT id FROM semesters WHERE code = ?').get(code);
    if (existing) {
      throw new AppError(`Mã học kỳ "${code}" đã tồn tại.`, 409);
    }

    const isActive = input.isActive ? 1 : 0;
    if (isActive === 1) {
      this.db.prepare('UPDATE semesters SET is_active = 0').run();
    }

    const res = this.db
      .prepare(
        `INSERT INTO semesters (code, name, start_date, end_date, is_active)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(code, name, startDate, endDate, isActive);

    return this.db.prepare('SELECT * FROM semesters WHERE id = ?').get(Number(res.lastInsertRowid));
  }

  public updateSemester(id: number, input: UpdateSemesterInput) {
    const current = this.db.prepare('SELECT * FROM semesters WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;

    if (!current) {
      throw new AppError('Không tìm thấy học kỳ.', 404);
    }

    const nextCode = input.code !== undefined ? input.code.trim().toUpperCase() : String(current.code);
    const nextName = input.name !== undefined ? input.name.trim() : String(current.name);
    const nextStart = input.startDate !== undefined ? input.startDate.trim() : String(current.start_date);
    const nextEnd = input.endDate !== undefined ? input.endDate.trim() : String(current.end_date);

    if (!nextCode || !nextName || !nextStart || !nextEnd) {
      throw new AppError('Thông tin học kỳ không được để trống.', 400);
    }

    if (nextStart >= nextEnd) {
      throw new AppError('Ngày kết thúc phải sau ngày bắt đầu.', 400);
    }

    const duplicate = this.db
      .prepare('SELECT id FROM semesters WHERE code = ? AND id != ?')
      .get(nextCode, id);
    if (duplicate) {
      throw new AppError(`Mã học kỳ "${nextCode}" đã tồn tại.`, 409);
    }

    this.db
      .prepare('UPDATE semesters SET code = ?, name = ?, start_date = ?, end_date = ? WHERE id = ?')
      .run(nextCode, nextName, nextStart, nextEnd, id);

    return this.db.prepare('SELECT * FROM semesters WHERE id = ?').get(id);
  }

  public setActiveSemester(id: number) {
    const current = this.db.prepare('SELECT * FROM semesters WHERE id = ?').get(id);
    if (!current) {
      throw new AppError('Không tìm thấy học kỳ.', 404);
    }

    this.db.prepare('UPDATE semesters SET is_active = 0').run();
    this.db.prepare('UPDATE semesters SET is_active = 1 WHERE id = ?').run(id);

    return this.db.prepare('SELECT * FROM semesters WHERE id = ?').get(id);
  }

  public deleteSemester(id: number) {
    const current = this.db.prepare('SELECT * FROM semesters WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;

    if (!current) {
      throw new AppError('Không tìm thấy học kỳ.', 404);
    }

    if (Number(current.is_active) === 1) {
      throw new AppError('Không thể xóa học kỳ đang được kích hoạt. Hãy chuyển sang học kỳ khác trước.', 400);
    }

    this.db.prepare('DELETE FROM semesters WHERE id = ?').run(id);
    return { deleted: true, id };
  }
}