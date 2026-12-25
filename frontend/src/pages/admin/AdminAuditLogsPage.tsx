import React, { useEffect, useState } from 'react';
import { History, RefreshCw, Search, ShieldCheck } from 'lucide-react';
import { apiFetch } from '../../api/client';
import { AuditLogItem } from '../../types';
import { formatDateTime } from '../../utils/format';

const ACTION_META: Record<string, { label: string; badgeClass: string }> = {
  UPDATE_SETTING: { label: 'Cấu hình hệ thống', badgeClass: 'bg-indigo-100 text-indigo-800' },
  REVIEW_MANAGER: { label: 'Duyệt Quản lý', badgeClass: 'bg-amber-100 text-amber-800' },
  BULK_APPROVE_MANAGERS: { label: 'Duyệt hàng loạt QL', badgeClass: 'bg-amber-100 text-amber-800' },
  TOGGLE_USER_LOCK: { label: 'Khóa / Mở khóa TK', badgeClass: 'bg-rose-100 text-rose-800' },
  ADJUST_STUDENT_POINTS: { label: 'Điều chỉnh điểm RL', badgeClass: 'bg-emerald-100 text-emerald-800' },
  REVIEW_ACTIVITY: { label: 'Duyệt Hoạt động', badgeClass: 'bg-blue-100 text-blue-800' },
  BULK_APPROVE_ACTIVITIES: { label: 'Duyệt hàng loạt HĐ', badgeClass: 'bg-blue-100 text-blue-800' },
  REVIEW_ACTIVITY_CANCEL: { label: 'Duyệt hủy HĐ', badgeClass: 'bg-orange-100 text-orange-800' },
  FORCE_CANCEL_ACTIVITY: { label: 'Đình chỉ HĐ', badgeClass: 'bg-rose-100 text-rose-800' },
  RESOLVE_REPORT: { label: 'Xử lý Báo cáo', badgeClass: 'bg-sky-100 text-sky-800' },
  SEND_BROADCAST: { label: 'Phát Broadcast', badgeClass: 'bg-violet-100 text-violet-800' },
  MANAGE_SEMESTER: { label: 'Quản lý Học kỳ', badgeClass: 'bg-teal-100 text-teal-800' }
};

export const AdminAuditLogsPage: React.FC = () => {
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [actionFilter, setActionFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');

  const loadLogs = async () => {
    setLoading(true);
    setErr('');
    try {
      const params = new URLSearchParams();
      if (actionFilter !== 'ALL') params.set('action', actionFilter);
      if (search.trim()) params.set('search', search.trim());
      params.set('limit', '100');
      const res = await apiFetch<{ logs: AuditLogItem[] }>(
        `/admin/audit-logs?${params.toString()}`
      );
      setLogs(res.logs || []);
    } catch (e: any) {
      setErr(e.message || 'Không thể tải nhật ký kiểm toán.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLogs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actionFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#1E3A8A] flex items-center gap-2">
            <History className="w-6 h-6 text-blue-600" />
            Nhật ký Kiểm toán Quản trị (Audit Logs)
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Ghi nhận tự động mọi thao tác nhạy cảm của Quản trị viên để đảm bảo tính minh bạch và
            truy vết hệ thống.
          </p>
        </div>

        <button
          type="button"
          onClick={loadLogs}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-blue-200 bg-white text-xs font-bold text-[#1E3A8A] hover:bg-blue-50 shrink-0"
        >
          <RefreshCw className="w-4 h-4" />
          Làm mới
        </button>
      </div>

      {err && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-sm font-semibold">
          {err}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-3 bg-white p-4 rounded-2xl border border-blue-100">
        <div className="relative md:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && loadLogs()}
            placeholder="Tìm theo nội dung, tên đối tượng, email (hỗ trợ không dấu)..."
            className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <select
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="ALL">Tất cả loại thao tác</option>
          {Object.entries(ACTION_META).map(([key, meta]) => (
            <option key={key} value={key}>
              {meta.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={loadLogs}
          className="px-4 py-2 rounded-xl bg-[#1E3A8A] text-white text-sm font-bold hover:bg-blue-800"
        >
          Tìm kiếm
        </button>
      </div>

      {loading ? (
        <div className="text-center py-12 text-slate-500">Đang tải nhật ký kiểm toán...</div>
      ) : logs.length === 0 ? (
        <div className="text-center py-12 bg-white rounded-3xl border border-dashed border-slate-300 text-slate-500">
          Chưa có bản ghi nhật ký kiểm toán nào phù hợp với bộ lọc.
        </div>
      ) : (
        <div className="bg-white rounded-3xl border border-blue-100 divide-y divide-slate-100 shadow-xs overflow-hidden">
          {logs.map((log) => {
            const meta = ACTION_META[log.action] || {
              label: log.action,
              badgeClass: 'bg-slate-100 text-slate-700'
            };
            return (
              <div key={log.id} className="p-4 sm:p-5 hover:bg-blue-50/30 transition-colors space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${meta.badgeClass}`}
                    >
                      {meta.label}
                    </span>
                    <span className="font-mono-data text-xs text-slate-500">
                      #{log.id} • {log.target_type}
                      {log.target_id ? ` #${log.target_id}` : ''}
                    </span>
                  </div>
                  <span className="font-mono-data text-xs text-slate-400">
                    {formatDateTime(log.created_at)}
                  </span>
                </div>

                <div className="text-sm font-bold text-slate-900">{log.summary}</div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />
                    Thực hiện bởi: <strong>{log.admin_name}</strong>
                    {log.admin_email ? ` (${log.admin_email})` : ''}
                  </span>
                </div>

                {log.details && Object.keys(log.details).length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {Object.entries(log.details)
                      .filter(([, v]) => v !== null && v !== undefined && v !== '')
                      .map(([k, v]) => (
                        <span
                          key={k}
                          className="font-mono-data px-2 py-0.5 rounded-lg bg-[#F4F7FB] border border-blue-100 text-[11px] text-slate-700"
                        >
                          <strong className="text-[#1E3A8A]">{k}:</strong>{' '}
                          {typeof v === 'object' ? JSON.stringify(v) : String(v)}
                        </span>
                      ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
