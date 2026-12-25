import React, { useEffect, useState } from 'react';
import {
  Activity as ActivityIcon,
  Award,
  BarChart3,
  CheckCircle2,
  Clock,
  Flag,
  Megaphone,
  Settings,
  ShieldAlert,
  Trophy,
  UserCheck,
  Users
} from 'lucide-react';
import { apiFetch } from '../../api/client';
import { AdminAnalytics, BroadcastRecord, DashboardStats } from '../../types';
import { PageKey } from '../../components/Navbar';
import { SemesterManagerCard } from '../../components/SemesterManagerCard';
import { BroadcastModal } from '../../components/BroadcastModal';
import { useAuth } from '../../contexts/AuthContext';
import { formatDateTime } from '../../utils/format';

interface Props {
  onNavigate: (page: PageKey) => void;
}

const TARGET_ROLE_LABELS: Record<BroadcastRecord['target_role'], { label: string; badgeClass: string }> = {
  ALL: { label: 'Toàn trường', badgeClass: 'bg-blue-100 text-blue-800' },
  STUDENT: { label: 'Sinh viên', badgeClass: 'bg-emerald-100 text-emerald-800' },
  MANAGER: { label: 'Quản lý', badgeClass: 'bg-amber-100 text-amber-800' }
};

const ACTIVITY_STATUS_META: Array<{ key: string; label: string; barClass: string }> = [
  { key: 'APPROVED', label: 'Đang công khai', barClass: 'bg-emerald-500' },
  { key: 'PENDING_APPROVAL', label: 'Chờ Admin duyệt', barClass: 'bg-blue-500' },
  { key: 'CANCEL_REQUESTED', label: 'Chờ duyệt hủy', barClass: 'bg-amber-500' },
  { key: 'CANCELLED', label: 'Đã hủy', barClass: 'bg-slate-400' },
  { key: 'REJECTED', label: 'Đã từ chối', barClass: 'bg-rose-500' }
];

export const AdminDashboardPage: React.FC<Props> = ({ onNavigate }) => {
  const { refreshAdminBadges } = useAuth();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [analytics, setAnalytics] = useState<AdminAnalytics | null>(null);
  const [settings, setSettings] = useState<Array<{ key: string; value: string; description: string }>>([]);
  const [broadcasts, setBroadcasts] = useState<BroadcastRecord[]>([]);
  const [editValues, setEditValues] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState('');
  const [showBroadcast, setShowBroadcast] = useState(false);
  const [broadcastMsg, setBroadcastMsg] = useState('');
  const [err, setErr] = useState('');

  const loadData = async () => {
    try {
      const [dashRes, analyticsRes, setRes, bcRes] = await Promise.all([
        apiFetch<{ stats: DashboardStats }>('/admin/dashboard'),
        apiFetch<{ analytics: AdminAnalytics }>('/admin/analytics'),
        apiFetch<{ settings: Array<{ key: string; value: string; description: string }> }>(
          '/admin/settings'
        ),
        apiFetch<{ broadcasts: BroadcastRecord[] }>('/admin/broadcasts?limit=10')
      ]);
      setStats(dashRes.stats);
      setAnalytics(analyticsRes.analytics);
      setSettings(setRes.settings);
      setBroadcasts(bcRes.broadcasts || []);
      const map: Record<string, string> = {};
      for (const s of setRes.settings) map[s.key] = s.value;
      setEditValues(map);
      refreshAdminBadges();
    } catch (e: any) {
      setErr(e.message);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSaveSetting = async (key: string) => {
    setMsg('');
    setErr('');
    try {
      const res = await apiFetch<{ message: string }>(`/admin/settings/${key}`, {
        method: 'PUT',
        body: JSON.stringify({ value: editValues[key] })
      });
      setMsg(res.message);
      await loadData();
    } catch (e: any) {
      setErr(e.message);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-extrabold text-[#1E3A8A]">
          Bảng điều khiển Quản trị viên (Admin)
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Theo dõi toàn bộ hoạt động tình nguyện, xét duyệt Quản lý, kiểm soát sinh viên và xử lý
          báo cáo trong trường.
        </p>
      </div>

      {msg && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-semibold">
          {msg}
        </div>
      )}
      {err && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-sm font-semibold">
          {err}
        </div>
      )}

      {stats && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <button
            onClick={() => onNavigate('admin-students')}
            className="text-left p-5 rounded-3xl bg-white border border-blue-100 shadow-xs hover:border-blue-400 transition-colors"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Tài khoản Sinh viên</span>
              <Users className="w-5 h-5 text-blue-600" />
            </div>
            <div className="font-mono-data text-3xl font-extrabold text-[#1E3A8A] mt-2">
              {stats.totalStudents}
            </div>
            <div className="text-xs text-blue-700 font-semibold mt-1">
              Tổng điểm đã cấp: {stats.totalPointsAwarded} đ
            </div>
          </button>

          <button
            onClick={() => onNavigate('admin-managers')}
            className="text-left p-5 rounded-3xl bg-white border border-blue-100 shadow-xs hover:border-amber-400 transition-colors"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Quản lý chờ duyệt</span>
              <UserCheck className="w-5 h-5 text-amber-600" />
            </div>
            <div className="font-mono-data text-3xl font-extrabold text-amber-700 mt-2">
              {stats.pendingManagers}
            </div>
            <div className="text-xs text-slate-600 mt-1">
              Đang hoạt động: {stats.activeManagers} Quản lý
            </div>
          </button>

          <button
            onClick={() => onNavigate('admin-activities')}
            className="text-left p-5 rounded-3xl bg-white border border-blue-100 shadow-xs hover:border-blue-400 transition-colors"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Hoạt động chờ duyệt / hủy</span>
              <CheckCircle2 className="w-5 h-5 text-blue-600" />
            </div>
            <div className="font-mono-data text-3xl font-extrabold text-blue-700 mt-2">
              {stats.pendingActivities + stats.cancelRequestedActivities}
            </div>
            <div className="text-xs text-slate-600 mt-1">
              Đang công khai: {stats.approvedActivities} hoạt động
            </div>
          </button>

          <button
            onClick={() => onNavigate('admin-reports')}
            className="text-left p-5 rounded-3xl bg-white border border-blue-100 shadow-xs hover:border-rose-400 transition-colors"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Báo cáo chưa xử lý xong</span>
              <Flag className="w-5 h-5 text-rose-600" />
            </div>
            <div className="font-mono-data text-3xl font-extrabold text-rose-700 mt-2">
              {stats.openReports}
            </div>
            <div className="text-xs text-slate-600 mt-1">Từ Sinh viên &amp; Quản lý</div>
          </button>
        </div>
      )}

      {/* Analytics & Leaderboards */}
      {analytics && (
        <div className="space-y-6">
          {/* Row 1: Activity Status Chart + Operational Metrics & Points by Semester */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-3xl border border-blue-100 p-6 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <BarChart3 className="w-5 h-5 text-blue-600" />
                  <h2 className="text-base font-extrabold text-[#1E3A8A]">
                    Phân bố Hoạt động theo Trạng thái
                  </h2>
                </div>
                <span className="font-mono-data text-xs font-semibold text-slate-500">
                  Tổng:{' '}
                  {Object.values(analytics.activityByStatus).reduce((sum, n) => sum + n, 0)} HĐ
                </span>
              </div>

              {(() => {
                const totalActs = Math.max(
                  1,
                  Object.values(analytics.activityByStatus).reduce((sum, n) => sum + n, 0)
                );
                return (
                  <div className="space-y-3">
                    {ACTIVITY_STATUS_META.map((item) => {
                      const val = analytics.activityByStatus[item.key] || 0;
                      const pct = Math.round((val / totalActs) * 100);
                      return (
                        <div key={item.key} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-slate-700">{item.label}</span>
                            <span className="font-mono-data font-bold text-slate-800">
                              {val} ({pct}%)
                            </span>
                          </div>
                          <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${item.barClass}`}
                              style={{ width: `${val > 0 ? Math.max(pct, 4) : 0}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}

              <div className="grid grid-cols-3 gap-2.5 pt-2 border-t border-slate-100">
                <div className="p-3 rounded-2xl bg-[#F4F7FB] text-center">
                  <div className="text-[11px] font-semibold text-slate-500">Tỷ lệ điểm danh</div>
                  <div className="font-mono-data text-lg font-extrabold text-emerald-700 mt-0.5">
                    {analytics.operationalMetrics.attendanceRate}%
                  </div>
                </div>
                <div className="p-3 rounded-2xl bg-[#F4F7FB] text-center">
                  <div className="text-[11px] font-semibold text-slate-500">MC đã duyệt / chờ</div>
                  <div className="font-mono-data text-lg font-extrabold text-blue-700 mt-0.5">
                    {analytics.operationalMetrics.confirmedProofs} /{' '}
                    {analytics.operationalMetrics.pendingProofs}
                  </div>
                </div>
                <div className="p-3 rounded-2xl bg-[#F4F7FB] text-center">
                  <div className="text-[11px] font-semibold text-slate-500">TK đang khóa</div>
                  <div className="font-mono-data text-lg font-extrabold text-rose-700 mt-0.5">
                    {analytics.operationalMetrics.lockedUsers}
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-3xl border border-blue-100 p-6 shadow-xs space-y-4">
              <div className="flex items-center gap-2">
                <ActivityIcon className="w-5 h-5 text-blue-600" />
                <h2 className="text-base font-extrabold text-[#1E3A8A]">
                  Điểm rèn luyện đã cấp theo Học kỳ
                </h2>
              </div>

              {analytics.pointsBySemester.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500 bg-[#F4F7FB] rounded-2xl border border-dashed border-slate-200">
                  Chưa có dữ liệu cộng điểm rèn luyện theo học kỳ.
                </div>
              ) : (
                (() => {
                  const maxPts = Math.max(
                    1,
                    ...analytics.pointsBySemester.map((s) => s.total_points)
                  );
                  return (
                    <div className="space-y-3">
                      {analytics.pointsBySemester.map((sem) => {
                        const pct = Math.round((sem.total_points / maxPts) * 100);
                        return (
                          <div
                            key={sem.semester}
                            className="p-3 rounded-2xl bg-[#F4F7FB] border border-blue-100/70 space-y-1.5"
                          >
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-bold text-[#1E3A8A]">{sem.semester}</span>
                              <span className="font-mono-data font-extrabold text-amber-700">
                                {sem.total_points} đ • {sem.students_count} SV ({sem.awards_count}{' '}
                                lượt)
                              </span>
                            </div>
                            <div className="h-2 w-full rounded-full bg-white overflow-hidden">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-[#1E3A8A] to-blue-500"
                                style={{ width: `${Math.max(pct, 5)}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()
              )}
            </div>
          </div>

          {/* Row 2: Top 5 Students & Top 5 Activities */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-3xl border border-blue-100 p-6 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Trophy className="w-5 h-5 text-amber-500" />
                  <h2 className="text-base font-extrabold text-[#1E3A8A]">
                    Top 5 Sinh viên tích cực
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('admin-students')}
                  className="text-xs font-bold text-blue-700 hover:underline"
                >
                  Xem tất cả →
                </button>
              </div>
              {analytics.topStudents.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500">Chưa có sinh viên.</div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {analytics.topStudents.map((sv, idx) => (
                    <div key={sv.id} className="py-2.5 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`font-mono-data w-7 h-7 rounded-xl text-xs font-extrabold flex items-center justify-center shrink-0 ${
                            idx === 0
                              ? 'bg-amber-100 text-amber-800'
                              : idx === 1
                                ? 'bg-slate-200 text-slate-700'
                                : idx === 2
                                  ? 'bg-orange-100 text-orange-800'
                                  : 'bg-blue-50 text-blue-700'
                          }`}
                        >
                          #{idx + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="font-bold text-sm text-slate-900 truncate">
                            {sv.full_name}
                          </div>
                          <div className="font-mono-data text-[11px] text-slate-500">
                            {sv.student_code} • {sv.approved_activities_count} HĐ tham gia
                          </div>
                        </div>
                      </div>
                      <span className="font-mono-data px-2.5 py-1 rounded-xl bg-amber-50 border border-amber-200 text-xs font-extrabold text-amber-800 shrink-0">
                        {sv.total_points} đ
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white rounded-3xl border border-blue-100 p-6 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Award className="w-5 h-5 text-blue-600" />
                  <h2 className="text-base font-extrabold text-[#1E3A8A]">
                    Top 5 Hoạt động thu hút nhất
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('admin-activities')}
                  className="text-xs font-bold text-blue-700 hover:underline"
                >
                  Quản lý HĐ →
                </button>
              </div>
              {analytics.topActivities.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500">
                  Chưa có hoạt động đang công khai.
                </div>
              ) : (
                <div className="space-y-3">
                  {analytics.topActivities.map((act) => (
                    <div
                      key={act.id}
                      className="p-3 rounded-2xl bg-[#F4F7FB] border border-blue-100/70 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="font-bold text-sm text-slate-900 truncate">{act.title}</div>
                        <span className="font-mono-data text-xs font-bold text-blue-800 shrink-0">
                          {act.approved_count}/{act.max_participants} SV ({act.fill_rate}%)
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 flex items-center justify-between">
                        <span>QL: {act.manager_name}</span>
                        <span>+{act.training_points} đ RL</span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-white overflow-hidden">
                        <div
                          className="h-full rounded-full bg-blue-600"
                          style={{ width: `${act.fill_rate}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* System Settings */}
      <div className="bg-white rounded-3xl border border-blue-100 p-6 shadow-xs space-y-4">
        <div className="flex items-center gap-2">
          <Settings className="w-5 h-5 text-blue-600" />
          <h2 className="text-lg font-extrabold text-[#1E3A8A]">Cấu hình Tham số Hệ thống</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {settings.map((s) => (
            <div key={s.key} className="p-4 rounded-2xl bg-[#F4F7FB] border border-blue-100 space-y-2">
              <div className="font-mono-data text-xs font-bold text-[#1E3A8A] flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 text-blue-600" />
                {s.key}
              </div>
              <p className="text-xs text-slate-600">{s.description}</p>
              <div className="flex gap-2">
                {s.key === 'REQUIRE_CHECKIN_FOR_PROOF' ? (
                  <select
                    value={editValues[s.key] ?? '1'}
                    onChange={(e) =>
                      setEditValues((prev) => ({ ...prev, [s.key]: e.target.value }))
                    }
                    className="flex-1 px-3 py-1.5 rounded-xl border border-slate-300 text-sm bg-white font-semibold"
                  >
                    <option value="1">1 — Bật (Bắt buộc điểm danh trước khi nộp minh chứng)</option>
                    <option value="0">0 — Tắt (Không bắt buộc điểm danh)</option>
                  </select>
                ) : (
                  <input
                    type="number"
                    value={editValues[s.key] || ''}
                    onChange={(e) =>
                      setEditValues((prev) => ({ ...prev, [s.key]: e.target.value }))
                    }
                    className="font-mono-data flex-1 px-3 py-1.5 rounded-xl border border-slate-300 text-sm bg-white"
                  />
                )}
                <button
                  onClick={() => handleSaveSetting(s.key)}
                  className="px-4 py-1.5 rounded-xl bg-[#1E3A8A] text-white text-xs font-bold hover:bg-blue-800"
                >
                  Lưu
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Broadcast Announcements & History */}
      <div className="bg-white rounded-3xl border border-blue-100 p-6 shadow-xs space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-2xl bg-blue-50 border border-blue-100 flex items-center justify-center shrink-0">
              <Megaphone className="w-5 h-5 text-blue-600" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-[#1E3A8A]">
                Thông báo toàn trường (Broadcast)
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Gửi thông báo hệ thống một lần tới toàn bộ sinh viên hoặc quản lý qua chuông thông báo.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowBroadcast(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#1E3A8A] px-4 py-2.5 text-xs font-bold text-white hover:bg-blue-800 transition-colors cursor-pointer"
          >
            <Megaphone className="w-4 h-4" />
            Soạn thông báo mới
          </button>
        </div>

        {broadcastMsg && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
            {broadcastMsg}
          </div>
        )}

        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-blue-600" />
              Lịch sử thông báo đã phát ({broadcasts.length})
            </h3>
          </div>

          {broadcasts.length === 0 ? (
            <div className="p-4 rounded-2xl bg-[#F4F7FB] border border-dashed border-slate-200 text-center text-xs text-slate-500">
              Chưa có thông báo toàn trường nào được phát đi.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200/80 bg-[#F4F7FB]/50 max-h-72 overflow-y-auto">
              {broadcasts.map((bc) => {
                const roleMeta = TARGET_ROLE_LABELS[bc.target_role] || TARGET_ROLE_LABELS.ALL;
                return (
                  <div key={bc.id} className="p-3.5 hover:bg-white/80 transition-colors space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-sm text-slate-900">{bc.title}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${roleMeta.badgeClass}`}
                        >
                          {roleMeta.label}
                        </span>
                        <span className="font-mono-data text-[11px] text-slate-500">
                          • {bc.sent_count} người nhận
                        </span>
                      </div>
                      <span className="text-[11px] text-slate-400">
                        {formatDateTime(bc.created_at)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 whitespace-pre-line leading-relaxed">
                      {bc.message}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <SemesterManagerCard />

      <div className="p-4 rounded-2xl bg-blue-50 border border-blue-200 flex items-center gap-3 text-sm text-blue-950">
        <Award className="w-5 h-5 text-blue-600 shrink-0" />
        <span>
          <strong>Ghi chú vận hành:</strong> Mọi thao tác duyệt Quản lý, duyệt/hủy Hoạt động và phản
          hồi Báo cáo đều tự động gửi thông báo tức thời tới tài khoản tương ứng.
        </span>
      </div>

      <BroadcastModal
        isOpen={showBroadcast}
        onClose={() => setShowBroadcast(false)}
        onSuccess={(text) => {
          setErr('');
          setMsg(text);
          setBroadcastMsg(text);
          loadData();
        }}
      />
    </div>
  );
};
