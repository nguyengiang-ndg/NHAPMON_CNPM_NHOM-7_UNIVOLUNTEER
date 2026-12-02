import { describe, it, expect, beforeEach } from 'vitest';
import { createDatabase, type SqliteDatabase } from '../src/db/database';
import { AuthUserService } from '../src/services/authUser.service';
import { ActivityService } from '../src/services/activity.service';
import { AdminReportService } from '../src/services/adminReport.service';
import { RegistrationProofService } from '../src/services/registrationProof.service';

describe('ActivityService - Thành viên 2', () => {
  let db: SqliteDatabase;
  let authService: AuthUserService;
  let activityService: ActivityService;
  let adminService: AdminReportService;
  let managerId: number;

  beforeEach(() => {
    db = createDatabase(':memory:');
    authService = new AuthUserService(db);
    activityService = new ActivityService(db);
    adminService = new AdminReportService(db);

    const mgr = authService.registerManager({
      email: 'mgr2@gmail.com',
      fullName: 'Nguyễn Quản Lý',
      dob: '1993-04-20',
      phone: '0905999111',
      address: 'Huế',
      password: 'password123'
    }).user;
    adminService.reviewManagerAccount(mgr.id, 'APPROVE');
    managerId = mgr.id;
  });

  it('createActivity() & listPublicActivities(): hoạt động mới tạo ở trạng thái chờ duyệt và chỉ hiện công khai sau khi Admin duyệt', () => {
    // 1. Arrange
    const start = new Date(Date.now() + 72 * 3600 * 1000).toISOString();
    const end = new Date(Date.now() + 76 * 3600 * 1000).toISOString();

    // 2. Act
    const created = activityService.createActivity(managerId, {
      title: 'Ngày hội Sách cũ',
      description: 'Thu gom và phân loại sách giáo trình cho tân sinh viên.',
      coverImage: '/uploads/cover-green-sunday.svg',
      location: 'Thư viện',
      startTime: start,
      endTime: end,
      maxParticipants: 15,
      trainingPoints: 6
    });
    const publicBeforeApprove = activityService.listPublicActivities();
    adminService.reviewActivityProposal(created.id, 'APPROVE');
    const publicAfterApprove = activityService.listPublicActivities({ search: 'Sách cũ' });

    // 3. Assert
    expect(created.status).toBe('PENDING_APPROVAL');
    expect(publicBeforeApprove.length).toBe(0);
    expect(publicAfterApprove.length).toBe(1);
    expect(publicAfterApprove[0].manager_phone).toBe('0905999111');
  });

  it('requestCancelActivity(): gửi yêu cầu hủy khi hợp lệ và chặn khi hoạt động đã bị từ chối hoặc đã kết thúc', () => {
    // 1. Arrange
    const start = new Date(Date.now() + 72 * 3600 * 1000).toISOString();
    const end = new Date(Date.now() + 76 * 3600 * 1000).toISOString();
    const created = activityService.createActivity(managerId, {
      title: 'Trồng cây đầu xuân',
      description: 'Trồng cây khuôn viên.',
      coverImage: '/uploads/cover-plant-trees.svg',
      location: 'Sân sau',
      startTime: start,
      endTime: end,
      maxParticipants: 10,
      trainingPoints: 4
    });
    adminService.reviewActivityProposal(created.id, 'APPROVE');

    const rejectedAct = activityService.createActivity(managerId, {
      title: 'Hoạt động bị từ chối',
      description: 'Mô tả.',
      coverImage: '/uploads/cover-plant-trees.svg',
      location: 'Sân sau',
      startTime: start,
      endTime: end,
      maxParticipants: 10,
      trainingPoints: 4
    });
    adminService.reviewActivityProposal(rejectedAct.id, 'REJECT', 'Chưa đạt');

    // 2. Act
    const cancelRequested = activityService.requestCancelActivity(
      managerId,
      created.id,
      'Dự báo thời tiết có bão lớn không đảm bảo an toàn.'
    );

    // 3. Assert
    expect(cancelRequested.status).toBe('CANCEL_REQUESTED');
    expect(cancelRequested.cancel_reason).toContain('bão lớn');
    expect(() =>
      activityService.requestCancelActivity(managerId, rejectedAct.id, 'Xin hủy')
    ).toThrow(/đã bị Admin từ chối/);
    expect(() =>
      activityService.requestCancelActivity(
        managerId,
        created.id,
        'Xin hủy muộn',
        new Date(Date.now() + 80 * 3600 * 1000)
      )
    ).toThrow(/đã được gửi|đã kết thúc/);
  });

  it('getManagerActivityDetail() & exportManagerActivityCsv(): danh sách sinh viên của hoạt động không chứa Email sinh viên', () => {
    // 1. Arrange
    const sv = authService.registerStudent({
      email: 'private.sv@gmail.com',
      studentCode: '22T1020555',
      fullName: 'Phạm Bảo Anh',
      dob: '2005-07-12',
      phone: '0933445566',
      password: 'password123'
    }).user;

    const start = new Date(Date.now() + 72 * 3600 * 1000).toISOString();
    const end = new Date(Date.now() + 76 * 3600 * 1000).toISOString();
    const act = activityService.createActivity(managerId, {
      title: 'Chủ nhật xanh',
      description: 'Dọn dẹp khuôn viên',
      coverImage: '/uploads/cover-green-sunday.svg',
      location: 'Sân chính',
      startTime: start,
      endTime: end,
      maxParticipants: 20,
      trainingPoints: 5
    });
    adminService.reviewActivityProposal(act.id, 'APPROVE');

    const rpService = new RegistrationProofService(db);
    const { registration } = rpService.registerActivity(sv.id, act.id, 'Em xin tham gia');
    rpService.reviewRegistration(managerId, registration.id, 'APPROVE');

    // 2. Act
    const detail = activityService.getManagerActivityDetail(managerId, act.id);
    const csv = activityService.exportManagerActivityCsv(managerId, act.id);

    // 3. Assert
    expect(detail.registrations.length).toBe(1);
    expect('email' in detail.registrations[0]).toBe(false);
    expect(csv).toContain('22T1020555');
    expect(csv).not.toContain('private.sv@gmail.com');
  });

  it('requestCancelActivity(), updateRejectedActivity() & getPublicActivityDetail(): chặn hủy khi PENDING_APPROVAL, validate sửa lại và ẩn hoạt động chưa duyệt', () => {
    // 1. Arrange
    const start = new Date(Date.now() + 72 * 3600 * 1000).toISOString();
    const end = new Date(Date.now() + 76 * 3600 * 1000).toISOString();
    const pendingAct = activityService.createActivity(managerId, {
      title: 'Hoạt động đang chờ Admin',
      description: 'Mô tả',
      coverImage: '/uploads/cover-green-sunday.svg',
      location: 'Hội trường A',
      startTime: start,
      endTime: end,
      maxParticipants: 20,
      trainingPoints: 5
    });

    const rejectedAct = activityService.createActivity(managerId, {
      title: 'Hoạt động bị từ chối cần sửa',
      description: 'Mô tả',
      coverImage: '/uploads/cover-green-sunday.svg',
      location: 'Sân trường',
      startTime: start,
      endTime: end,
      maxParticipants: 15,
      trainingPoints: 4
    });
    adminService.reviewActivityProposal(rejectedAct.id, 'REJECT', 'Sửa lại điểm và địa điểm');

    // 2. Act & 3. Assert
    expect(() => activityService.getPublicActivityDetail(pendingAct.id)).toThrow(
      /Không tìm thấy hoạt động/
    );
    expect(() =>
      activityService.requestCancelActivity(managerId, pendingAct.id, 'Xin hủy khi chưa duyệt')
    ).toThrow(/đang chờ Admin phê duyệt/);
    expect(() =>
      activityService.updateRejectedActivity(managerId, rejectedAct.id, { trainingPoints: 99 })
    ).toThrow(/Điểm rèn luyện phải từ 0 đến 20/);

    const updated = activityService.updateRejectedActivity(managerId, rejectedAct.id, {
      location: 'Hội trường B',
      trainingPoints: 6
    });
    expect(updated.status).toBe('PENDING_APPROVAL');
    expect(updated.training_points).toBe(6);
  });
});
it('listPublicActivities(): hỗ trợ tìm kiếm tiếng Việt không dấu (kể cả chữ đ/Đ)', () => {
    // 1. Arrange
    const start = new Date(Date.now() + 72 * 3600 * 1000).toISOString();
    const end = new Date(Date.now() + 76 * 3600 * 1000).toISOString();
    const act = activityService.createActivity(managerId, {
      title: 'Hiến máu nhân đạo',
      description: 'Chương trình thiện nguyện vì cộng đồng',
      coverImage: '/uploads/cover-blood-donation.svg',
      location: 'Nhà thi đấu trường',
      startTime: start,
      endTime: end,
      maxParticipants: 50,
      trainingPoints: 8
    });
    adminService.reviewActivityProposal(act.id, 'APPROVE');
    // 2. Act
    const byTitleNoAccent = activityService.listPublicActivities({ search: 'hien mau nhan dao' });
    const byLocationNoAccent = activityService.listPublicActivities({ search: 'nha thi dau' });
    // 3. Assert
    expect(byTitleNoAccent.length).toBe(1);
    expect(byTitleNoAccent[0].title).toBe('Hiến máu nhân đạo');
    expect(byLocationNoAccent.length).toBe(1);
    expect(byLocationNoAccent[0].id).toBe(act.id);
  });
