import React, { useEffect, useState } from 'react';
import { Flag, Search, Send, Tag } from 'lucide-react';
import { apiFetch } from '../../api/client';
import { StatusBadge } from '../../components/StatusBadge';
import { useAuth } from '../../contexts/AuthContext';
import { ReportItem, ReportSummary } from '../../types';
import { formatDateTime } from '../../utils/format';

const TARGET_TYPE_META: Record<
  ReportItem['target_type'],
  { label: string; badgeClass: string }
> = {
  ACTIVITY: { label: 'Về Hoạt động', badgeClass: 'bg-indigo-100 text-indigo-800' },
  USER: { label: 'Về Tài khoản', badgeClass: 'bg-amber-100 text-amber-800' },
  PROOF: { label: 'Về Minh chứng', badgeClass: 'bg-emerald-100 text-emerald-800' },
  OTHER: { label: 'Vấn đề khác', badgeClass: 'bg-slate-100 text-slate-700' }
};

const QUICK_REPLIES = [
  'Đã tiếp nhận báo cáo và đang tiến hành xác minh với các bên liên quan.',
  'Admin đã kiểm tra dữ liệu và cập nhật/điều chỉnh theo phản ánh của bạn.',
  'Đã nhắc nhở đơn vị phụ trách và xử lý ổn thỏa. Cảm ơn bạn đã phản ánh.',
  'Sau khi đối chiếu dữ liệu hệ thống, chưa phát hiện sai phạm. Vui lòng bổ sung thêm bằng chứng nếu cần.'
];

export const AdminReportsPage: React.FC = () => {
  const { refreshAdminBadges } = useAuth();
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [summary, setSummary] = useState<ReportSummary>({
    total: 0,
    open: 0,
    inProgress: 0,
    resolved: 0
  });
  const [senderFilter, setSenderFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [targetFilter, setTargetFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [responses, setResponses] = useState<Record<number, string>>({});
  const [statuses, setStatuses] = useState<Record<number, 'OPEN' | 'IN_PROGRESS' | 'RESOLVED'>>({});
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const loadReports = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.set('senderRole', senderFilter);
      params.set('status', statusFilter);
      if (targetFilter !== 'ALL') params.set('targetType', targetFilter);
      if (search.trim()) params.set('search', search.trim());

      const res = await apiFetch<{ reports: ReportItem[]; summary?: ReportSummary }>(
        `/admin/reports?${params.toString()}`
      );
      setReports(res.reports);
      if (res.summary) {
        setSummary(res.summary);
      }
      const rMap: Record<number, string> = {};
      const sMap: Record<number, 'OPEN' | 'IN_PROGRESS' | 'RESOLVED'> = {};
      for (const rp of res.reports) {
        rMap[rp.id] = rp.admin_response || '';
        sMap[rp.id] = rp.status;
      }
      setResponses(rMap);
      setStatuses(sMap);
      refreshAdminBadges();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReports();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [senderFilter, statusFilter, targetFilter]);

  const handleSaveReport = async (id: number) => {
    setMsg('');
    setErr('');
    try {
      const res = await apiFetch<{ message: string }>(`/admin/reports/${id}`, {
        method: 'PUT',
        body: JSON.stringify({
          status: statuses[id] || 'RESOLVED',
          adminResponse: responses[id] || ''
        })
      });
      setMsg(res.message);
      await loadReports();
    } catch (e: any) {
      setErr(e.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#1E3A8A] flex items-center gap-2">
            <Flag className="w-6 h-6 text-blue-600" />
            Tiếp nhận &amp; Xử lý Báo cáo / Khiếu nại
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Phân loại theo đối tượng báo cáo, tra cứu không dấu và phản hồi nhanh tới Sinh viên /
            Quản lý.
          </p>
        </div>
      </div>

      {/* Summary Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => setStatusFilter('ALL')}
          className={`text-left p-4 rounded-2xl bg-white border transition-colors ${
            statusFilter === 'ALL' ? 'border-blue-500 ring-2 ring-blue-100' : 'border-blue-100 hover:border-blue-300'
          }`}
        >
          <div className="text-xs font-semibold text-slate-500">Tổng báo cáo</div>
          <div className="font-mono-data text-2xl font-extrabold text-[#1E3A8A] mt-1">
            {summary.total}
          </div>
        </button>
        <button
          type="button"
          onClick={() => setStatusFilter('OPEN')}
          className={`text-left p-4 rounded-2xl bg-white border transition-colors ${
            statusFilter === 'OPEN' ? 'border-rose-500 ring-2 ring-rose-100' : 'border-blue-100 hover:border-rose-300'
          }`}
        >
          <div className="text-xs font-semibold text-slate-500">Mới tiếp nhận</div>
          <div className="font-mono-data text-2xl font-extrabold text-rose-700 mt-1">
            {summary.open}
          </div>
        </button>
        <button
          type="button"
          onClick={() => setStatusFilter('IN_PROGRESS')}
          className={`text-left p-4 rounded-2xl bg-white border transition-colors ${
            statusFilter === 'IN_PROGRESS' ? 'border-amber-500 ring-2 ring-amber-100' : 'border-blue-100 hover:border-amber-300'
          }`}
        >
          <div className="text-xs font-semibold text-slate-500">Đang xử lý</div>
          <div className="font-mono-data text-2xl font-extrabold text-amber-700 mt-1">
            {summary.inProgress}
          </div>
        </button>
        <button
          type="button"
          onClick={() => setStatusFilter('RESOLVED')}
          className={`text-left p-4 rounded-2xl bg-white border transition-colors ${
            statusFilter === 'RESOLVED' ? 'border-emerald-500 ring-2 ring-emerald-100' : 'border-blue-100 hover:border-emerald-300'
          }`}
        >
          <div className="text-xs font-semibold text-slate-500">Đã giải quyết</div>
          <div className="font-mono-data text-2xl font-extrabold text-emerald-700 mt-1">
            {summary.resolved}
          </div>
        </button>
      </div>

      {/* Search & Filters */}
      <div className="bg-white p-4 rounded-2xl border border-blue-100 space-y-3">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && loadReports()}
              placeholder="Tìm theo tiêu đề, nội dung, người gửi, MSSV hoặc đối tượng bị báo cáo..."
              className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <button
            type="button"
            onClick={loadReports}
            className="px-4 py-2 rounded-xl bg-[#1E3A8A] text-white text-sm font-bold hover:bg-blue-800 shrink-0"
          >
            Tìm kiếm
          </button>
        </div>

        <div className="flex flex-wrap gap-2 pt-1 border-t border-slate-100">
          <select
            value={senderFilter}
            onChange={(e) => setSenderFilter(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold"
          >
            <option value="ALL">Tất cả người gửi</option>
            <option value="STUDENT">Từ Sinh viên</option>
            <option value="MANAGER">Từ Quản lý</option>
          </select>
          <select
            value={targetFilter}
            onChange={(e) => setTargetFilter(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold"
          >
            <option value="ALL">Tất cả phân loại đối tượng</option>
            <option value="ACTIVITY">Về Hoạt động</option>
            <option value="USER">Về Tài khoản</option>
            <option value="PROOF">Về Minh chứng</option>
            <option value="OTHER">Vấn đề khác</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold"
          >
            <option value="ALL">Tất cả trạng thái</option>
            <option value="OPEN">Mới tiếp nhận</option>
            <option value="IN_PROGRESS">Đang xử lý</option>
            <option value="RESOLVED">Đã giải quyết</option>
          </select>
        </div>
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

      {loading ? (
        <div className="text-center py-12 text-slate-500">Đang tải báo cáo...</div>
      ) : reports.length === 0 ? (
        <div className="text-center py-12 bg-white rounded-3xl border border-dashed border-slate-300 text-slate-500">
          Không có báo cáo nào phù hợp.
        </div>
      ) : (
        <div className="space-y-4">
          {reports.map((rp) => {
            const targetMeta = TARGET_TYPE_META[rp.target_type] || TARGET_TYPE_META.OTHER;
            return (
              <div
                key={rp.id}
                className="bg-white rounded-3xl border border-blue-100 p-5 shadow-xs space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                        rp.sender_role === 'STUDENT'
                          ? 'bg-blue-100 text-blue-800'
                          : 'bg-sky-100 text-sky-800'
                      }`}
                    >
                      {rp.sender_role === 'STUDENT' ? 'Sinh viên gửi' : 'Quản lý gửi'}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold ${targetMeta.badgeClass}`}
                    >
                      <Tag className="w-3 h-3" />
                      {targetMeta.label}
                    </span>
                    <StatusBadge status={rp.status} />
                  </div>
                  <span className="font-mono-data text-xs text-slate-400">
                    {formatDateTime(rp.created_at)}
                  </span>
                </div>

                <div>
                  <h3 className="font-bold text-lg text-slate-900">{rp.title}</h3>
                  <div className="text-xs text-slate-600 mt-0.5">
                    Người gửi: <strong>{rp.reporter_name}</strong>{' '}
                    {rp.reporter_student_code && `(${rp.reporter_student_code})`} •{' '}
                    {rp.reporter_email} • SĐT: {rp.reporter_phone}
                  </div>
                  {rp.target_label && (
                    <div className="mt-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-indigo-50 border border-indigo-200 text-xs font-semibold text-indigo-900">
                      Đối tượng liên quan: {rp.target_label}
                    </div>
                  )}
                  <p className="text-sm text-slate-700 mt-2 bg-[#F4F7FB] p-3.5 rounded-2xl border border-blue-100 whitespace-pre-line">
                    {rp.content}
                  </p>
                </div>

                {/* Quick Reply Templates */}
                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1">
                      Mẫu phản hồi nhanh:
                    </span>
                    {QUICK_REPLIES.map((tpl, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setResponses((prev) => ({ ...prev, [rp.id]: tpl }));
                          if (statuses[rp.id] === 'OPEN') {
                            setStatuses((prev) => ({
                              ...prev,
                              [rp.id]: idx === 0 ? 'IN_PROGRESS' : 'RESOLVED'
                            }));
                          }
                        }}
                        className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-[#F4F7FB] hover:bg-blue-50 text-slate-700 hover:text-blue-800 border border-slate-200 transition-colors text-left"
                      >
                        Mẫu #{idx + 1}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                    <select
                      value={statuses[rp.id] || rp.status}
                      onChange={(e) =>
                        setStatuses((prev) => ({
                          ...prev,
                          [rp.id]: e.target.value as 'OPEN' | 'IN_PROGRESS' | 'RESOLVED'
                        }))
                      }
                      className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                    >
                      <option value="OPEN">Mới tiếp nhận</option>
                      <option value="IN_PROGRESS">Đang xử lý</option>
                      <option value="RESOLVED">Đã giải quyết</option>
                    </select>
                    <input
                      type="text"
                      value={responses[rp.id] || ''}
                      onChange={(e) =>
                        setResponses((prev) => ({ ...prev, [rp.id]: e.target.value }))
                      }
                      placeholder="Nhập phản hồi xử lý của Admin gửi lại người báo cáo..."
                      className="md:col-span-2 px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                    />
                    <button
                      onClick={() => handleSaveReport(rp.id)}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#1E3A8A] text-white text-xs font-bold hover:bg-blue-800"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Cập nhật &amp; Phản hồi
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
