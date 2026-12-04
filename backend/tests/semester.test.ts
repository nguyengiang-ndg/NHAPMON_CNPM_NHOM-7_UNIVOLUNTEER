import { describe, it, expect, beforeEach } from 'vitest';
import { createDatabase, type SqliteDatabase } from '../src/db/database';
import { SemesterService } from '../src/services/semester.service';

describe('SemesterService - Quản lý Học kỳ (Admin)', () => {
  let db: SqliteDatabase;
  let semesterService: SemesterService;

  beforeEach(() => {
    db = createDatabase(':memory:');
    semesterService = new SemesterService(db);
  });

  it('createSemester(): Tạo học kỳ mới thành công và tự động viết hoa mã học kỳ', () => {
    const created = semesterService.createSemester({
      code: 'hk1_2026',
      name: 'Học kỳ 1 năm học 2026 - 2027',
      startDate: '2026-09-01',
      endDate: '2027-01-15',
      isActive: true
    }) as Record<string, unknown>;

    expect(created.code).toBe('HK1_2026');
    expect(created.is_active).toBe(1);

    const active = semesterService.getActiveSemester() as Record<string, unknown>;
    expect(active.id).toBe(created.id);
  });

  it('createSemester(): Báo lỗi khi trùng mã học kỳ hoặc ngày kết thúc không sau ngày bắt đầu', () => {
    semesterService.createSemester({
      code: 'HK1_2026',
      name: 'Học kỳ 1',
      startDate: '2026-09-01',
      endDate: '2027-01-15'
    });

    expect(() =>
      semesterService.createSemester({
        code: 'hk1_2026',
        name: 'Học kỳ trùng mã',
        startDate: '2026-09-01',
        endDate: '2027-01-15'
      })
    ).toThrow('đã tồn tại');

    expect(() =>
      semesterService.createSemester({
        code: 'HK2_2026',
        name: 'Học kỳ sai ngày',
        startDate: '2027-05-01',
        endDate: '2027-02-01'
      })
    ).toThrow('Ngày kết thúc phải sau ngày bắt đầu');
  });

  it('setActiveSemester(): Chỉ có duy nhất 1 học kỳ được kích hoạt tại một thời điểm', () => {
    const hk1 = semesterService.createSemester({
      code: 'HK1_2026',
      name: 'Học kỳ 1',
      startDate: '2026-09-01',
      endDate: '2027-01-15',
      isActive: true
    }) as { id: number };

    const hk2 = semesterService.createSemester({
      code: 'HK2_2026',
      name: 'Học kỳ 2',
      startDate: '2027-02-01',
      endDate: '2027-06-15',
      isActive: false
    }) as { id: number };

    semesterService.setActiveSemester(hk2.id);

    const active = semesterService.getActiveSemester() as { id: number; code: string };
    expect(active.id).toBe(hk2.id);
    expect(active.code).toBe('HK2_2026');

    const all = semesterService.listSemesters() as Array<{ id: number; is_active: number }>;
    const oldHk1 = all.find((s) => s.id === hk1.id);
    expect(oldHk1?.is_active).toBe(0);
  });

  it('updateSemester(): Cập nhật thông tin học kỳ thành công', () => {
    const hk = semesterService.createSemester({
      code: 'HK1_2026',
      name: 'Tên cũ',
      startDate: '2026-09-01',
      endDate: '2027-01-15'
    }) as { id: number };

    const updated = semesterService.updateSemester(hk.id, {
      name: 'Học kỳ 1 (Đã cập nhật)',
      endDate: '2027-01-30'
    }) as Record<string, unknown>;

    expect(updated.name).toBe('Học kỳ 1 (Đã cập nhật)');
    expect(updated.end_date).toBe('2027-01-30');
  });

  it('deleteSemester(): Chặn xóa học kỳ đang kích hoạt, cho phép xóa học kỳ không kích hoạt', () => {
    const activeHk = semesterService.createSemester({
      code: 'HK1_2026',
      name: 'Học kỳ đang chạy',
      startDate: '2026-09-01',
      endDate: '2027-01-15',
      isActive: true
    }) as { id: number };

    const inactiveHk = semesterService.createSemester({
      code: 'HK2_2026',
      name: 'Học kỳ dự kiến',
      startDate: '2027-02-01',
      endDate: '2027-06-15',
      isActive: false
    }) as { id: number };

    expect(() => semesterService.deleteSemester(activeHk.id)).toThrow(
      'Không thể xóa học kỳ đang được kích hoạt'
    );

    const result = semesterService.deleteSemester(inactiveHk.id);
    expect(result.deleted).toBe(true);
    expect(semesterService.listSemesters()).toHaveLength(1);
  });
});