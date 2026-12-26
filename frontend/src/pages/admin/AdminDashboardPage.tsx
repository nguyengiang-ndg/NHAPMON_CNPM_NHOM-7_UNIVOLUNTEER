import React, { useEffect, useState } from 'react';
import {
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Flag,
  History,
  RefreshCw,
  Settings,
  ShieldAlert,
  UserCheck,
  Users
} from 'lucide-react';
import { apiFetch } from '../../api/client';
import { DashboardStats } from '../../types';
import { PageKey } from '../../components/Navbar';
import { SemesterManagerCard } from '../../components/SemesterManagerCard';
import { BroadcastModal } from '../../components/BroadcastModal';

interface Props {
  onNavigate: (page: PageKey) => void;
}

interface AuditLogItem {
  id: number;
  actor_id: number;
  actor_name: string | null;
  actor_email: string | null;
  actor_role: string | null;
  action: string;
  target_type: string;
  target_id: number | null;
  metadata: string | null;
  created_at: string;
}

interface AuditLogListResponse {
  total: number;
  page: number;
  limit: number;
  items: AuditLogItem[];
}

const AUDIT_ACTION_LABELS: Record<string, string> = {
  LOCK_USER: 'Khóa tài khoản',
  UNLOCK_USER: 'Mở khóa tài khoản',
  REVIEW_MANAGER: 'Duyệt tài khoản Quản lý',
  REVIEW_PROOF: 'Duyệt minh chứng',
  SEND_BROADCAST: 'Gửi thông báo toàn trường',
  CREATE_SEMESTER: 'Tạo học kỳ mới',
  CLOSE_SEMESTER: 'Đóng / Xóa học kỳ',
  EXPORT_CSV: 'Xuất báo cáo CSV'
};

function formatVietnamTime(raw: string): string {
  if (!raw) return '—';
  const match = raw.trim().match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (match) {
    const [, year, month, day, hour, minute, second = '00'] = match;
    return `${day}/${month}/${year} ${hour}:${minute}:${second}`;
  }
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw;
  return parsed.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
}

function formatAuditMetadata(raw: string | null): string {
  if (!raw) return '—';
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const entries = Object.entries(parsed).filter(([, value]) => value !== null && value !== '');
    if (entries.length === 0) return '—';
    return entries.map(([key, value]) => `${key}: ${String(value)}`).join(' · ');
  } catch {
    return raw;
  }
}

export const AdminDashboardPage: React.FC<Props> = ({ onNavigate }) => {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [settings, setSettings] = useState<Array<{ key: string; value: string; description: string }>>([]);
  const [editValues, setEditValues] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState('');
  const [showBroadcast, setShowBroadcast] = useState(false);
  const [broadcastMsg, setBroadcastMsg] = useState('');
  const [err, setErr] = useState('');

  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [auditTotal, setAuditTotal] = useState(0);
  const [auditPage, setAuditPage] = useState(1);
  const [auditActionFilter, setAuditActionFilter] = useState('');
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditErr, setAuditErr] = useState('');
  const AUDIT_LIMIT = 10;

  const loadData = async () => {
    try {
      const [dashRes, setRes] = await Promise.all([
        apiFetch<{ stats: DashboardStats }>('/admin/dashboard'),
        apiFetch<{ settings: Array<{ key: string; value: string; description: string }> }>(
          '/admin/settings'
        )
      ]);
      setStats(dashRes.stats);
      setSettings(setRes.settings);
      const map: Record<string, string> = {};
      for (const s of setRes.settings) map[s.key] = s.value;
      setEditValues(map);
    } catch (e: any) {
      setErr(e.message);
    }
  };

  const loadAuditLogs = async (page = auditPage, action = auditActionFilter) => {
    setAuditLoading(true);
    setAuditErr('');
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: String(AUDIT_LIMIT)
      });
      if (action) {
        params.set('action', action);
      }
      const res = await apiFetch<AuditLogListResponse>(`/admin/audit-logs?${params.toString()}`);
      setAuditLogs(res.items);
      setAuditTotal(res.total);
    } catch (e: any) {
      setAuditErr(e.message || 'Không tải được nhật ký hoạt động.');
    } finally {
      setAuditLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    loadAuditLogs(auditPage, auditActionFilter);
  }, [auditPage, auditActionFilter]);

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

  const totalAuditPages = Math.max(1, Math.ceil(auditTotal / AUDIT_LIMIT));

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

      <div className="p-4 rounded-2xl bg-blue-50 border border-blue-200 flex items-center gap-3 text-sm text-blue-950">
        <Award className="w-5 h-5 text-blue-600 shrink-0" />
        <span>
          <strong>Ghi chú vận hành:</strong> Mọi thao tác duyệt Quản lý, duyệt/hủy Hoạt động và phản
          hồi Báo cáo đều tự động gửi thông báo tức thời tới tài khoản tương ứng.
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm mt-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-800">
                  Thông báo toàn trường (Broadcast)
                </h3>
                <p className="text-sm text-slate-500">
                  Gửi thông báo hệ thống một lần tới toàn bộ sinh viên hoặc quản lý qua chuông thông báo.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowBroadcast(true)}
                className="rounded-xl bg-[#1E3A8A] px-4 py-2 text-sm font-semibold text-white hover:opacity-90"
              >
                Soạn thông báo mới
              </button>
            </div>
            {broadcastMsg && (
              <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
                {broadcastMsg}
              </div>
            )}
          </div>

          <BroadcastModal
            isOpen={showBroadcast}
            onClose={() => setShowBroadcast(false)}
            onSuccess={(text) => {
              setErr('');
              setMsg(text);
              setBroadcastMsg(text);
              setAuditPage(1);
              loadAuditLogs(1, auditActionFilter);
            }}
          />
        </span>
      </div>

      <SemesterManagerCard />

      {/* Nhật ký hoạt động quản trị (UP-43) */}
      <div className="bg-white rounded-3xl border border-blue-100 p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <History className="w-5 h-5 text-blue-600" />
            <div>
              <h2 className="text-lg font-extrabold text-[#1E3A8A]">Nhật ký hoạt động</h2>
              <p className="text-xs text-slate-500">
                Ghi nhận các thao tác quản trị quan trọng theo giờ Việt Nam (UTC+7) — Tổng: {auditTotal} bản ghi
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={auditActionFilter}
              onChange={(e) => {
                setAuditPage(1);
                setAuditActionFilter(e.target.value);
              }}
              className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-semibold bg-white text-slate-700"
            >
              <option value="">Tất cả hành động</option>
              {Object.entries(AUDIT_ACTION_LABELS).map(([code, label]) => (
                <option key={code} value={code}>
                  {label} ({code})
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => loadAuditLogs(auditPage, auditActionFilter)}
              disabled={auditLoading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-blue-200 bg-[#F4F7FB] text-xs font-bold text-[#1E3A8A] hover:bg-blue-100 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${auditLoading ? 'animate-spin' : ''}`} />
              Làm mới
            </button>
          </div>
        </div>

        {auditErr && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
            {auditErr}
          </div>
        )}

        <div className="overflow-x-auto rounded-2xl border border-slate-200">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F4F7FB] text-slate-600 uppercase text-[11px]">
              <tr>
                <th className="px-4 py-3 font-bold">Thời gian (VN)</th>
                <th className="px-4 py-3 font-bold">Người thực hiện</th>
                <th className="px-4 py-3 font-bold">Hành động</th>
                <th className="px-4 py-3 font-bold">Đối tượng</th>
                <th className="px-4 py-3 font-bold">Chi tiết</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {auditLoading && auditLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                    Đang tải nhật ký hoạt động...
                  </td>
                </tr>
              ) : auditLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                    Chưa có bản ghi nhật ký nào.
                  </td>
                </tr>
              ) : (
                auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono-data whitespace-nowrap text-slate-700">
                      {formatVietnamTime(log.created_at)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-800">
                        {log.actor_name || `Người dùng #${log.actor_id}`}
                      </div>
                      {log.actor_email && (
                        <div className="text-[11px] text-slate-500">{log.actor_email}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="inline-flex items-center rounded-full bg-blue-50 border border-blue-200 px-2.5 py-0.5 text-[11px] font-bold text-[#1E3A8A]">
                        {AUDIT_ACTION_LABELS[log.action] || log.action}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono-data whitespace-nowrap text-slate-700">
                      {log.target_type}
                      {log.target_id !== null ? ` #${log.target_id}` : ''}
                    </td>
                    <td className="px-4 py-3 text-slate-600 max-w-xs break-words">
                      {formatAuditMetadata(log.metadata)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between pt-1 text-xs text-slate-600">
          <span>
            Trang <strong>{auditPage}</strong> / <strong>{totalAuditPages}</strong>
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={auditPage <= 1 || auditLoading}
              onClick={() => setAuditPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-300 bg-white font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              Trước
            </button>
            <button
              type="button"
              disabled={auditPage >= totalAuditPages || auditLoading}
              onClick={() => setAuditPage((p) => Math.min(totalAuditPages, p + 1))}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-300 bg-white font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              Sau
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
