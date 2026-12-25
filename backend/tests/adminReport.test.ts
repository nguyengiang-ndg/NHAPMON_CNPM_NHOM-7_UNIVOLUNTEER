import { describe, it, expect, beforeEach } from 'vitest';
import { parseBooleanFlag } from '../src/utils/helpers';
import { createDatabase, type SqliteDatabase } from '../src/db/database';
import { AuthUserService } from '../src/services/authUser.service';
import { ActivityService } from '../src/services/activity.service';
import { AdminReportService } from '../src/services/adminReport.service';
import { RegistrationProofService } from '../src/services/registrationProof.service';

describe('AdminReportService - Thành viên 4', () => {
  let db: SqliteDatabase;
  let authService: AuthUserService;
  let activityService: ActivityService;
  let adminService: AdminReportService;

  beforeEach(() => {
    db = createDatabase(':memory:');
    authService = new AuthUserService(db);
    activityService = new ActivityService(db);
    adminService = new AdminReportService(db);
  });

  it('getStudentFullDetailForAdmin(): Admin nhấn vào tài khoản sinh viên thấy TẤT CẢ mọi thứ (kể cả Email, điểm, hoạt động, báo cáo)', () => {
    // 1. Arrange
    const sv = authService.registerStudent({
      email: 'sinhvien.daydu@gmail.com',
      studentCode: '21T1020777',
      fullName: 'Đặng Thị Mai',
      dob: '2004-12-01',
      phone: '0966554433',
      password: 'password123'
    }).user;

    adminService.createReport(sv.id, 'STUDENT', {
      targetType: 'OTHER',
      title: 'Cần hỗ trợ cập nhật điểm',
      content: 'Em đã tham gia hoạt động nhưng chưa thấy cộng điểm.'
    });

    // 2. Act
    const fullDetail = adminService.getStudentFullDetailForAdmin(sv.id);

    // 3. Assert
    expect(fullDetail.student.email).toBe('sinhvien.daydu@gmail.com');
    expect(fullDetail.student.student_code).toBe('21T1020777');
    expect(fullDetail.reports.length).toBe(1);
    expect(fullDetail.student.total_points).toBe(0);
  });

  it('reviewActivityCancelRequest() & reviewActivityProposal(): duyệt yêu cầu hủy và chặn duyệt lại hoạt động không ở trạng thái chờ duyệt', () => {
    // 1. Arrange
    const mgr = authService.registerManager({
      email: 'mgr4@gmail.com',
      fullName: 'Quản lý D',
      dob: '1992-08-08',
      phone: '0905222333',
      address: 'Huế',
      password: 'password123'
    }).user;
    adminService.reviewManagerAccount(mgr.id, 'APPROVE');

    const sv = authService.registerStudent({
      email: 'sv4@gmail.com',
      studentCode: '22T1020444',
      fullName: 'Hoàng Văn Nam',
      dob: '2005-04-04',
      phone: '0912345678',
      password: 'password123'
    }).user;

    const start = new Date(Date.now() + 72 * 3600 * 1000).toISOString();
    const end = new Date(Date.now() + 76 * 3600 * 1000).toISOString();
    const act = activityService.createActivity(mgr.id, {
      title: 'Dã ngoại dọn rác bãi biển',
      description: 'Thu gom rác tại bãi biển Thuận An',
      coverImage: '/uploads/cover-green-sunday.svg',
      location: 'Biển Thuận An',
      startTime: start,
      endTime: end,
      maxParticipants: 30,
      trainingPoints: 9
    });
    adminService.reviewActivityProposal(act.id, 'APPROVE');

    const rpService = new RegistrationProofService(db);
    rpService.registerActivity(sv.id, act.id, 'Em xin đi cùng lớp');
    activityService.requestCancelActivity(mgr.id, act.id, 'Thời tiết xấu');

    // 2. Act
    const cancelledAct = adminService.reviewActivityCancelRequest(act.id, 'APPROVE') as {
      status: string;
    };
    const svNotifs = adminService.getNotifications(sv.id) as Array<{ title: string }>;

    // 3. Assert
    expect(cancelledAct.status).toBe('CANCELLED');
    expect(svNotifs.some((n) => n.title.includes('đã bị hủy'))).toBe(true);
    expect(() => adminService.reviewActivityProposal(act.id, 'APPROVE')).toThrow(
      /chờ Admin duyệt/
    );
  });

  it('createReport() & resolveReport(): Admin đón nhận và xử lý báo cáo từ cả Sinh viên và Quản lý', () => {
    // 1. Arrange
    const mgr = authService.registerManager({
      email: 'mgr.report@gmail.com',
      fullName: 'Quản lý E',
      dob: '1993-02-02',
      phone: '0905333444',
      address: 'Huế',
      password: 'password123'
    }).user;
    adminService.reviewManagerAccount(mgr.id, 'APPROVE');

    const sv = authService.registerStudent({
      email: 'sv.report@gmail.com',
      studentCode: '21T1020333',
      fullName: 'Võ Thị Hoa',
      dob: '2004-06-06',
      phone: '0989888777',
      password: 'password123'
    }).user;

    const svReport = adminService.createReport(sv.id, 'STUDENT', {
      title: 'Báo cáo sai sót giờ kết thúc',
      content: 'Hoạt động kết thúc sớm hơn dự kiến.'
    }) as { id: number };
    adminService.createReport(mgr.id, 'MANAGER', {
      title: 'Báo cáo sinh viên gửi ảnh giả mạo',
      content: 'Phát hiện ảnh minh chứng lấy từ mạng.'
    });

    // 2. Act
    const allReports = adminService.listReportsForAdmin();
    const resolved = adminService.resolveReport(
      svReport.id,
      'RESOLVED',
      'Admin đã điều chỉnh lại mốc thời gian.'
    ) as { status: string; admin_response: string };

    // 3. Assert
    expect(allReports.length).toBe(2);
    expect(resolved.status).toBe('RESOLVED');
    expect(resolved.admin_response).toContain('điều chỉnh');
  });
  it('exportStudentsSummaryCsv(): Xuất file CSV có tiền tố UTF-8 BOM, đủ header và dữ liệu sinh viên', () => {
    // 1. Arrange
    authService.registerStudent({
      email: 'sv.export.csv@gmail.com',
      studentCode: '21T1020888',
      fullName: 'Nguyễn Văn Xuất CSV',
      dob: '2004-05-15',
      phone: '0911223344',
      password: 'password123'
    });

    // 2. Act
    const csv = adminService.exportStudentsSummaryCsv();

    // 3. Assert
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain(
      'MSSV,Họ và tên,Email,Số điện thoại,Trạng thái,Số hoạt động đã duyệt,Tổng điểm rèn luyện'
    );
    expect(csv).toContain('21T1020888');
    expect(csv).toContain('Nguyễn Văn Xuất CSV');
    expect(csv).toContain('sv.export.csv@gmail.com');
  });
it('sendBroadcastNotification(): Phát thông báo tới đúng nhóm đối tượng chỉ định', () => {
    // 1. Arrange
    const sv = authService.registerStudent({
      email: 'sv.broadcast@gmail.com',
      studentCode: '21T1020999',
      fullName: 'Nguyễn Văn Nhận Thông Báo',
      dob: '2004-08-20',
      phone: '0912345678',
      password: 'password123'
    }).user;
    const title = 'Bảo trì máy chủ';
    const msg = 'Hệ thống bảo trì lúc 0h';

    // 2. Act
    const result = adminService.sendBroadcastNotification(title, msg, 'STUDENT');

    // 3. Assert
    expect(result.broadcastId).toBeGreaterThan(0);
    expect(result.sentCount).toBeGreaterThan(0);
    const notifs = adminService.getNotifications(sv.id) as Array<{
      title: string;
      message: string;
    }>;
expect(notifs.some((n) => n.title.includes('Bảo trì máy chủ'))).toBe(true);
expect(notifs.some((n) => n.message === 'Hệ thống bảo trì lúc 0h')).toBe(true);
});
  it('listBroadcastHistory(): Trả về lịch sử thông báo toàn trường mới nhất trước kèm số lượng người nhận', () => {
    // 1. Arrange
    authService.registerStudent({
      email: 'sv.bc.hist@gmail.com',
      studentCode: '21T1020991',
      fullName: 'Trần Minh Quân',
      dob: '2004-03-12',
      phone: '0912345671',
      password: 'password123'
    });
    const mgr = authService.registerManager({
      email: 'mgr.bc.hist@gmail.com',
      fullName: 'Quản lý Broadcast',
      dob: '1994-05-05',
      phone: '0905111222',
      address: 'Huế',
      password: 'password123'
    }).user;
    adminService.reviewManagerAccount(mgr.id, 'APPROVE');

    adminService.sendBroadcastNotification('Thông báo 1', 'Nội dung cho sinh viên', 'STUDENT');
    adminService.sendBroadcastNotification('Thông báo 2', 'Nội dung toàn trường', 'ALL');

    // 2. Act
    const history = adminService.listBroadcastHistory(10) as Array<{
      title: string;
      target_role: string;
      sent_count: number;
    }>;

    // 3. Assert
    expect(history.length).toBe(2);
    expect(history[0].title).toBe('Thông báo 2');
    expect(history[0].target_role).toBe('ALL');
    expect(history[0].sent_count).toBe(2);
    expect(history[1].title).toBe('Thông báo 1');
    expect(history[1].target_role).toBe('STUDENT');
    expect(history[1].sent_count).toBe(1);
  });

  it('parseBooleanFlag xử lý đúng true/false, chuỗi, 1/0 và loại giá trị sai', () => {
    expect(parseBooleanFlag(true)).toBe(true);
    expect(parseBooleanFlag('false')).toBe(false);
    expect(parseBooleanFlag('true')).toBe(true);
    expect(parseBooleanFlag(0)).toBe(false);
    expect(parseBooleanFlag('abc')).toBeNull();
    expect(parseBooleanFlag(undefined)).toBeNull();
  });

  it('listAuditLogs(): Tự động ghi nhận nhật ký kiểm toán khi đổi cấu hình, khóa tài khoản và lọc không dấu', () => {
    // 1. Arrange
    const sv = authService.registerStudent({
      email: 'sv.audit@gmail.com',
      studentCode: '21T1020501',
      fullName: 'Lê Thị Minh Châu',
      dob: '2004-09-10',
      phone: '0912345601',
      password: 'password123'
    }).user;

    // 2. Act
    adminService.updateSystemSetting('PROOF_WINDOW_HOURS', '72');
    adminService.toggleUserLock(sv.id, true);

    const allLogs = adminService.listAuditLogs() as Array<{
      action: string;
      summary: string;
      details: Record<string, unknown> | null;
    }>;
    const settingLogs = adminService.listAuditLogs({ action: 'UPDATE_SETTING' }) as Array<{
      details: Record<string, unknown> | null;
    }>;
    const searchLogs = adminService.listAuditLogs({ search: 'minh chau' }) as Array<{
      action: string;
    }>;

    // 3. Assert
    expect(allLogs.length).toBe(2);
    expect(allLogs[0].action).toBe('TOGGLE_USER_LOCK');
    expect(settingLogs.length).toBe(1);
    expect(settingLogs[0].details?.oldValue).toBe('48');
    expect(settingLogs[0].details?.newValue).toBe('72');
    expect(searchLogs.length).toBe(1);
    expect(searchLogs[0].action).toBe('TOGGLE_USER_LOCK');
  });

  it('getAdminAnalytics(): Trả về phân bố trạng thái hoạt động, Top SV, Top HĐ và chỉ số vận hành chính xác', () => {
    // 1. Arrange
    const mgr = authService.registerManager({
      email: 'mgr.analytics@gmail.com',
      fullName: 'Quản lý Analytics',
      dob: '1991-01-01',
      phone: '0905888111',
      address: 'Huế',
      password: 'password123'
    }).user;
    adminService.reviewManagerAccount(mgr.id, 'APPROVE');

    const sv = authService.registerStudent({
      email: 'sv.analytics@gmail.com',
      studentCode: '21T1020601',
      fullName: 'Phạm Hoàng Sơn',
      dob: '2004-07-07',
      phone: '0912345611',
      password: 'password123'
    }).user;

    const start = new Date(Date.now() + 72 * 3600 * 1000).toISOString();
    const end = new Date(Date.now() + 76 * 3600 * 1000).toISOString();
    const act1 = activityService.createActivity(mgr.id, {
      title: 'Hiến máu tình nguyện',
      description: 'Hiến máu nhân đạo tại trường',
      coverImage: '/uploads/cover-blood-donation.svg',
      location: 'Hội trường A',
      startTime: start,
      endTime: end,
      maxParticipants: 10,
      trainingPoints: 10
    });
    activityService.createActivity(mgr.id, {
      title: 'Trồng cây xanh chờ duyệt',
      description: 'Trồng cây tại khuôn viên',
      coverImage: '/uploads/cover-plant-trees.svg',
      location: 'Sân trường',
      startTime: start,
      endTime: end,
      maxParticipants: 20,
      trainingPoints: 5
    });

    adminService.reviewActivityProposal(act1.id, 'APPROVE');
    const rpService = new RegistrationProofService(db);
    const { registration } = rpService.registerActivity(sv.id, act1.id, 'Xin tham gia');
    rpService.reviewRegistration(mgr.id, registration.id, 'APPROVE');

    // 2. Act
    const analytics = adminService.getAdminAnalytics();

    // 3. Assert
    expect(analytics.activityByStatus.APPROVED).toBe(1);
    expect(analytics.activityByStatus.PENDING_APPROVAL).toBe(1);
    expect(analytics.topActivities.length).toBe(1);
    expect(analytics.topActivities[0].title).toBe('Hiến máu tình nguyện');
    expect(analytics.topActivities[0].fill_rate).toBe(10);
    expect(analytics.topStudents[0].student_code).toBe('21T1020601');
    expect(analytics.operationalMetrics.totalApprovedRegistrations).toBe(1);
  });

  it('listStudentsForAdmin() & adjustStudentPoints(): tìm không dấu, lọc trạng thái/học kỳ, điều chỉnh điểm thủ công và xuất CSV theo bộ lọc', () => {
    // 1. Arrange
    const sv1 = authService.registerStudent({
      email: 'sv.nangcap1@gmail.com',
      studentCode: '21T1020701',
      fullName: 'Nguyễn Thị Bảo Ngọc',
      dob: '2004-02-14',
      phone: '0912345701',
      password: 'password123'
    }).user;
    const sv2 = authService.registerStudent({
      email: 'sv.nangcap2@gmail.com',
      studentCode: '21T1020702',
      fullName: 'Trần Quốc Hưng',
      dob: '2004-03-15',
      phone: '0912345702',
      password: 'password123'
    }).user;
    adminService.toggleUserLock(sv2.id, true);

    // 2. Act
    const adjustRes = adminService.adjustStudentPoints(sv1.id, {
      points: 5,
      semester: 'HK1_2026',
      reason: 'Cộng bổ sung điểm theo khiếu nại minh chứng hợp lệ'
    });
    const noDiacritics = adminService.listStudentsForAdmin({ search: 'bao ngoc' });
    const lockedOnly = adminService.listStudentsForAdmin({ status: 'LOCKED' });
    const semPoints = adminService.listStudentsForAdmin({
      semester: 'HK1_2026',
      sortBy: 'points_desc'
    });
    const csvActive = adminService.exportStudentsSummaryCsv({ status: 'ACTIVE', semester: 'HK1_2026' });
    const detail = adminService.getStudentFullDetailForAdmin(sv1.id);

    // 3. Assert
    expect(adjustRes.totalPoints).toBe(5);
    expect(noDiacritics.length).toBe(1);
    expect(noDiacritics[0].student_code).toBe('21T1020701');
    expect(lockedOnly.length).toBe(1);
    expect(lockedOnly[0].student_code).toBe('21T1020702');
    expect(semPoints[0].student_code).toBe('21T1020701');
    expect(semPoints[0].total_points).toBe(5);
    expect(csvActive).toContain('21T1020701');
    expect(csvActive).not.toContain('21T1020702');
    expect(detail.pointAdjustments.length).toBe(1);
    expect(detail.student.total_points).toBe(5);
    expect(() =>
      adminService.adjustStudentPoints(sv1.id, { points: 0, reason: 'Không hợp lệ' })
    ).toThrow(/khác 0/);
  });

  it('bulkApproveManagers(), bulkApproveActivities(), getActivityDetailForAdmin(), forceCancelActivityByAdmin() & exportActivitiesSummaryCsv()', () => {
    // 1. Arrange
    const m1 = authService.registerManager({
      email: 'mgr.bulk1@gmail.com',
      fullName: 'Nguyễn Thanh Tùng',
      dob: '1991-03-03',
      phone: '0905777001',
      address: 'Huế',
      password: 'password123'
    }).user;
    const m2 = authService.registerManager({
      email: 'mgr.bulk2@gmail.com',
      fullName: 'Lê Minh Khôi',
      dob: '1992-04-04',
      phone: '0905777002',
      address: 'Đà Nẵng',
      password: 'password123'
    }).user;

    const sv = authService.registerStudent({
      email: 'sv.ops@gmail.com',
      studentCode: '21T1020801',
      fullName: 'Đỗ Hải Đăng',
      dob: '2004-11-11',
      phone: '0912345801',
      password: 'password123'
    }).user;

    // 2. Act: bulk approve managers
    const mgrBulk = adminService.bulkApproveManagers([m1.id, m2.id]);
    const foundMgr = adminService.listManagers('ACTIVE', 'thanh tung');

    const start = new Date(Date.now() + 72 * 3600 * 1000).toISOString();
    const end = new Date(Date.now() + 76 * 3600 * 1000).toISOString();
    const a1 = activityService.createActivity(m1.id, {
      title: 'Chiến dịch Mùa Hè Xanh',
      description: 'Hoạt động tình nguyện cộng đồng',
      coverImage: '/uploads/cover-green-sunday.svg',
      location: 'Quảng Điền',
      startTime: start,
      endTime: end,
      maxParticipants: 20,
      trainingPoints: 10
    });
    const a2 = activityService.createActivity(m2.id, {
      title: 'Đêm nhạc gây quỹ',
      description: 'Gây quỹ học bổng',
      coverImage: '/uploads/cover-flood-relief.svg',
      location: 'Nhà văn hóa',
      startTime: start,
      endTime: end,
      maxParticipants: 50,
      trainingPoints: 6
    });

    const actBulk = adminService.bulkApproveActivities([a1.id, a2.id]);
    const rpService = new RegistrationProofService(db);
    rpService.registerActivity(sv.id, a1.id, 'Em xin tham gia');

    const detail = adminService.getActivityDetailForAdmin(a1.id);
    const csv = adminService.exportActivitiesSummaryCsv('APPROVED', 'mua he xanh');
    const cancelled = adminService.forceCancelActivityByAdmin(
      a1.id,
      'Vi phạm quy định an toàn tổ chức'
    ) as { status: string };
    const svNotifs = adminService.getNotifications(sv.id) as Array<{ title: string }>;

    // 3. Assert
    expect(mgrBulk.approvedIds).toEqual([m1.id, m2.id]);
    expect(foundMgr.length).toBe(1);
    expect(actBulk.approvedIds).toEqual([a1.id, a2.id]);
    expect(detail.registrations.length).toBe(1);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('Chiến dịch Mùa Hè Xanh');
    expect(csv).not.toContain('Đêm nhạc gây quỹ');
    expect(cancelled.status).toBe('CANCELLED');
    expect(svNotifs.some((n) => n.title.includes('Nhà trường hủy bỏ'))).toBe(true);
  });

  it('listReportsForAdmin() & getReportsSummary(): lọc theo targetType, tìm không dấu, giải mã target_label và thống kê trạng thái', () => {
    // 1. Arrange
    const mgr = authService.registerManager({
      email: 'mgr.rp.adv@gmail.com',
      fullName: 'Quản lý Báo cáo',
      dob: '1990-10-10',
      phone: '0905666111',
      address: 'Huế',
      password: 'password123'
    }).user;
    adminService.reviewManagerAccount(mgr.id, 'APPROVE');

    const sv = authService.registerStudent({
      email: 'sv.rp.adv@gmail.com',
      studentCode: '21T1020901',
      fullName: 'Bùi Thị Thu Thảo',
      dob: '2004-04-20',
      phone: '0912345901',
      password: 'password123'
    }).user;

    const start = new Date(Date.now() + 72 * 3600 * 1000).toISOString();
    const end = new Date(Date.now() + 76 * 3600 * 1000).toISOString();
    const act = activityService.createActivity(mgr.id, {
      title: 'Tiếp sức mùa thi 2026',
      description: 'Hỗ trợ thí sinh',
      coverImage: '/uploads/cover-exam-support.svg',
      location: 'Điểm thi Quốc Học',
      startTime: start,
      endTime: end,
      maxParticipants: 40,
      trainingPoints: 8
    });

    const r1 = adminService.createReport(sv.id, 'STUDENT', {
      targetType: 'ACTIVITY',
      targetId: act.id,
      title: 'Khiếu nại giờ điểm danh',
      content: 'Giờ mở mã PIN bị trễ 15 phút.'
    }) as { id: number };
    adminService.createReport(mgr.id, 'MANAGER', {
      targetType: 'USER',
      targetId: sv.id,
      title: 'Báo cáo hành vi vi phạm',
      content: 'Sinh viên vắng mặt không lý do.'
    });
    adminService.resolveReport(r1.id, 'RESOLVED', 'Đã đối chiếu và xử lý xong.');

    // 2. Act
    const activityReports = adminService.listReportsForAdmin('ALL', 'ALL', 'ACTIVITY', 'diem danh') as Array<{
      target_label: string | null;
    }>;
    const userReports = adminService.listReportsForAdmin('ALL', 'ALL', 'USER') as Array<{
      target_label: string | null;
    }>;
    const summary = adminService.getReportsSummary();

    // 3. Assert
    expect(activityReports.length).toBe(1);
    expect(activityReports[0].target_label).toContain('Tiếp sức mùa thi 2026');
    expect(userReports.length).toBe(1);
    expect(userReports[0].target_label).toContain('Bùi Thị Thu Thảo');
    expect(summary).toEqual({ total: 2, open: 1, inProgress: 0, resolved: 1 });
  });
});
