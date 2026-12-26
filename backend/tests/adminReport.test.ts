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

  it('parseBooleanFlag xử lý đúng true/false, chuỗi, 1/0 và loại giá trị sai', () => {
    expect(parseBooleanFlag(true)).toBe(true);
    expect(parseBooleanFlag('false')).toBe(false);
    expect(parseBooleanFlag('true')).toBe(true);
    expect(parseBooleanFlag(0)).toBe(false);
    expect(parseBooleanFlag('abc')).toBeNull();
    expect(parseBooleanFlag(undefined)).toBeNull();
  });

  it('markNotificationRead() & markAllNotificationsRead(): đánh dấu 1 thông báo, tất cả thông báo và chặn đọc thông báo người khác', () => {
    // 1. Arrange
    const sv1 = authService.registerStudent({
      email: 'sv.notif1@gmail.com',
      studentCode: '21T1020951',
      fullName: 'Nguyễn Minh Anh',
      dob: '2004-05-05',
      phone: '0912345951',
      password: 'password123'
    }).user;
    const sv2 = authService.registerStudent({
      email: 'sv.notif2@gmail.com',
      studentCode: '21T1020952',
      fullName: 'Phạm Gia Bảo',
      dob: '2004-06-06',
      phone: '0912345952',
      password: 'password123'
    }).user;

    adminService.sendBroadcastNotification('Thông báo 1', 'Nội dung thông báo số 1', 'STUDENT');
    adminService.sendBroadcastNotification('Thông báo 2', 'Nội dung thông báo số 2', 'STUDENT');

    const sv1NotifsBefore = adminService.getNotifications(sv1.id) as Array<{
      id: number;
      is_read: number;
    }>;
    const sv2NotifsBefore = adminService.getNotifications(sv2.id) as Array<{
      id: number;
      is_read: number;
    }>;

    // 2. Act: SV1 đánh dấu 1 thông báo đã đọc
    const markOneRes = adminService.markNotificationRead(sv1.id, sv1NotifsBefore[0].id);

    // 3. Assert: chỉ thông báo đó thành đã đọc, thông báo còn lại vẫn chưa đọc
    expect((markOneRes.notification as { is_read: number }).is_read).toBe(1);
    expect(markOneRes.unreadCount).toBe(1);

    // Chặn SV2 đánh dấu thông báo thuộc về SV1 và chặn ID không hợp lệ
    expect(() => adminService.markNotificationRead(sv2.id, sv1NotifsBefore[0].id)).toThrow(
      /Không tìm thấy thông báo/
    );
    expect(() => adminService.markNotificationRead(sv1.id, 0)).toThrow(/không hợp lệ/);

    // Act: SV1 đánh dấu tất cả thông báo còn lại là đã đọc
    const markAllRes = adminService.markAllNotificationsRead(sv1.id);
    const sv1NotifsAfter = adminService.getNotifications(sv1.id) as Array<{ is_read: number }>;
    const sv2NotifsAfter = adminService.getNotifications(sv2.id) as Array<{ is_read: number }>;

    // Assert: SV1 đọc hết (chỉ cập nhật 1 bản ghi còn lại), SV2 không bị ảnh hưởng
    expect(markAllRes.updatedCount).toBe(1);
    expect(markAllRes.unreadCount).toBe(0);
    expect(sv1NotifsAfter.every((n) => n.is_read === 1)).toBe(true);
    expect(sv2NotifsBefore.length).toBe(2);
    expect(sv2NotifsAfter.every((n) => n.is_read === 0)).toBe(true);
  });
});
