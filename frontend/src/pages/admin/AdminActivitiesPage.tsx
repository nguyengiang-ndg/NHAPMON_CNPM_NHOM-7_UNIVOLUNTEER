import React, { useEffect, useState } from 'react';
import {
  Ban,
  Calendar,
  Check,
  CheckSquare,
  Download,
  Eye,
  MapPin,
  Phone,
  Search,
  Users,
  X
} from 'lucide-react';
import { apiFetch, getStoredToken } from '../../api/client';
import { StatusBadge } from '../../components/StatusBadge';
import { ReasonModal } from '../../components/ReasonModal';
import { useAuth } from '../../contexts/AuthContext';
import { Activity } from '../../types';
import { formatDateTime } from '../../utils/format';

type ModalState =
  | { kind: 'PROPOSAL'; activity: Activity }
  | { kind: 'CANCEL'; activity: Activity }
  | { kind: 'FORCE_CANCEL'; activity: Activity }
  | null;

const PROPOSAL_REJECT_SUGGESTIONS = [
  'Thông tin mô tả hoặc địa điểm tổ chức chưa rõ ràng.',
  'Mức điểm rèn luyện đề xuất chưa phù hợp với quy mô hoạt động.',
  'Trùng lịch với sự kiện lớn của nhà trường.'
];

const CANCEL_REJECT_SUGGESTIONS = [
  'Hoạt động đã có nhiều sinh viên đăng ký, đề nghị điều chỉnh phương án tổ chức.',
  'Lý do xin hủy chưa đủ thuyết phục, vui lòng bổ sung minh chứng.'
];

const FORCE_CANCEL_SUGGESTIONS = [
  'Hoạt động vi phạm quy định tổ chức của Nhà trường.',
  'Tạm đình chỉ do yếu tố thời tiết/an toàn khẩn cấp.',
  'Phát hiện thông tin sai lệch hoặc khiếu nại nghiêm trọng từ sinh viên.'
];

export const AdminActivitiesPage: React.FC = () => {
  const { refreshAdminBadges } = useAuth();
  const [activities, setActivities] = useState<Activity[]>([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [loading, setLoading] = useState(true);
  const [bulkApproving, setBulkApproving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [detailData, setDetailData] = useState<any | null>(null);
  const [modalState, setModalState] = useState<ModalState>(null);
  const [submittingModal, setSubmittingModal] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const loadActivities = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.set('status', statusFilter);
      if (search.trim()) params.set('search', search.trim());
      const res = await apiFetch<{ activities: Activity[] }>(
        `/admin/activities?${params.toString()}`
      );
      setActivities(res.activities);
      setSelectedIds([]);
      refreshAdminBadges();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadActivities();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter]);

  const pendingActivities = activities.filter((a) => a.status === 'PENDING_APPROVAL');

  const toggleSelect = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAllPending = () => {
    if (selectedIds.length === pendingActivities.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(pendingActivities.map((a) => a.id));
    }
  };

  const handleBulkApprove = async () => {
    if (selectedIds.length === 0) return;
    setMsg('');
    setErr('');
    setBulkApproving(true);
    try {
      const res = await apiFetch<{ message: string }>('/admin/activities/bulk-approve', {
        method: 'POST',
        body: JSON.stringify({ activityIds: selectedIds })
      });
      setMsg(res.message);
      await loadActivities();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBulkApproving(false);
    }
  };

  const handleOpenDetail = async (id: number) => {
    setErr('');
    try {
      const res = await apiFetch(`/admin/activities/${id}/detail`);
      setDetailData(res);
    } catch (e: any) {
      setErr(e.message);
    }
  };

  const handleExportCsv = async () => {
    setMsg('');
    setErr('');
    setExporting(true);
    try {
      const token = getStoredToken();
      const params = new URLSearchParams();
      if (statusFilter !== 'ALL') params.set('status', statusFilter);
      if (search.trim()) params.set('search', search.trim());
      const qs = params.toString();
      const res = await fetch(`/api/admin/activities/export-csv${qs ? `?${qs}` : ''}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => null);
        throw new Error(errData?.message || `Lỗi ${res.status}: Không thể xuất CSV hoạt động.`);
      }
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `bao-cao-hoat-dong-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      setMsg('Đã xuất báo cáo danh sách hoạt động ra file CSV.');
    } catch (e: any) {
      setErr(e.message || 'Lỗi khi xuất CSV hoạt động.');
    } finally {
      setExporting(false);
    }
  };

  const submitReviewProposal = async (
    id: number,
    decision: 'APPROVE' | 'REJECT',
    rejectReason = ''
  ) => {
    setMsg('');
    setErr('');
    try {
      const res = await apiFetch<{ message: string }>(`/admin/activities/${id}/review`, {
        method: 'POST',
        body: JSON.stringify({ decision, rejectReason })
      });
      setMsg(res.message);
      await loadActivities();
    } catch (e: any) {
      setErr(e.message);
    }
  };

  const submitReviewCancel = async (id: number, decision: 'APPROVE' | 'REJECT', note = '') => {
    setMsg('');
    setErr('');
    try {
      const res = await apiFetch<{ message: string }>(`/admin/activities/${id}/review-cancel`, {
        method: 'POST',
        body: JSON.stringify({ decision, note })
      });
      setMsg(res.message);
      await loadActivities();
    } catch (e: any) {
      setErr(e.message);
    }
  };

  const submitForceCancel = async (id: number, reason: string) => {
    setMsg('');
    setErr('');
    try {
      const res = await apiFetch<{ message: string }>(`/admin/activities/${id}/force-cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason })
      });
      setMsg(res.message);
      await loadActivities();
    } catch (e: any) {
      setErr(e.message);
    }
  };

  const handleConfirmModal = async (reason: string) => {
    if (!modalState) return;
    setSubmittingModal(true);
    try {
      if (modalState.kind === 'PROPOSAL') {
        await submitReviewProposal(modalState.activity.id, 'REJECT', reason);
      } else if (modalState.kind === 'CANCEL') {
        await submitReviewCancel(modalState.activity.id, 'REJECT', reason);
      } else {
        await submitForceCancel(modalState.activity.id, reason);
      }
      setModalState(null);
    } finally {
      setSubmittingModal(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#1E3A8A]">
            Duyệt &amp; Quản lý Hoạt động Tình nguyện
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Phê duyệt hàng loạt, xem danh sách SV tham gia/điểm danh, đình chỉ hoạt động vi phạm và
            xuất báo cáo CSV.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="ALL">Tất cả hoạt động</option>
            <option value="PENDING_APPROVAL">Chờ Admin duyệt</option>
            <option value="CANCEL_REQUESTED">Chờ duyệt hủy</option>
            <option value="APPROVED">Đã duyệt (Công khai)</option>
            <option value="REJECTED">Đã từ chối</option>
            <option value="CANCELLED">Đã hủy</option>
          </select>

          <button
            type="button"
            disabled={exporting}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            {exporting ? 'Đang xuất...' : 'Xuất CSV HĐ'}
          </button>
        </div>
      </div>

      {/* Search & Bulk Action Bar */}
      <div className="bg-white p-4 rounded-2xl border border-blue-100 flex flex-col md:flex-row items-stretch md:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && loadActivities()}
            placeholder="Tìm theo tên hoạt động (không dấu), địa điểm hoặc Quản lý phụ trách..."
            className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <button
          type="button"
          onClick={loadActivities}
          className="px-4 py-2 rounded-xl bg-[#1E3A8A] text-white text-sm font-bold hover:bg-blue-800 shrink-0"
        >
          Tìm kiếm
        </button>

        {pendingActivities.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 md:border-l md:border-slate-200 md:pl-3">
            <button
              type="button"
              onClick={toggleSelectAllPending}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-blue-200 bg-blue-50 text-blue-800 text-xs font-bold hover:bg-blue-100"
            >
              <CheckSquare className="w-3.5 h-3.5" />
              {selectedIds.length === pendingActivities.length
                ? 'Bỏ chọn tất cả'
                : `Chọn tất cả chờ duyệt (${pendingActivities.length})`}
            </button>
            {selectedIds.length > 0 && (
              <button
                type="button"
                disabled={bulkApproving}
                onClick={handleBulkApprove}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 disabled:opacity-50"
              >
                <Check className="w-4 h-4" />
                {bulkApproving ? 'Đang duyệt...' : `Duyệt hàng loạt (${selectedIds.length})`}
              </button>
            )}
          </div>
        )}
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
        <div className="text-center py-12 text-slate-500">Đang tải...</div>
      ) : activities.length === 0 ? (
        <div className="text-center py-12 bg-white rounded-3xl border border-dashed border-slate-300 text-slate-500">
          Không có hoạt động nào trong danh sách.
        </div>
      ) : (
        <div className="space-y-4">
          {activities.map((act) => (
            <div
              key={act.id}
              className={`bg-white rounded-3xl border p-5 shadow-xs flex flex-col md:flex-row gap-5 transition-colors ${
                selectedIds.includes(act.id)
                  ? 'border-blue-500 ring-2 ring-blue-100'
                  : 'border-blue-100'
              }`}
            >
              <div className="relative shrink-0">
                <img
                  src={act.cover_image}
                  alt={act.title}
                  className="w-full md:w-52 h-36 object-cover rounded-2xl border border-slate-200"
                />
                {act.status === 'PENDING_APPROVAL' && (
                  <label className="absolute top-2.5 left-2.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/95 shadow-sm border border-blue-200 text-xs font-bold text-[#1E3A8A] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(act.id)}
                      onChange={() => toggleSelect(act.id)}
                      className="rounded border-slate-300 text-blue-600"
                    />
                    Chọn
                  </label>
                )}
              </div>

              <div className="flex-1 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <StatusBadge status={act.status} />
                    <span className="font-mono-data text-xs font-bold text-amber-800 bg-amber-100 px-2.5 py-0.5 rounded-full">
                      +{act.training_points} điểm RL
                    </span>
                  </div>
                  <span className="font-mono-data text-xs text-slate-500 inline-flex items-center gap-1">
                    <Users className="w-3.5 h-3.5 text-blue-600" />
                    {act.approved_count ?? 0}/{act.max_participants} SV
                  </span>
                </div>

                <h3 className="font-bold text-lg text-slate-900">{act.title}</h3>
                <p className="text-xs text-slate-600 line-clamp-2">{act.description}</p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs text-slate-600">
                  <div className="flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-blue-600" />
                    {formatDateTime(act.start_time)} → {formatDateTime(act.end_time)}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-blue-600" />
                    {act.location}
                  </div>
                  <div className="flex items-center gap-1.5 sm:col-span-2">
                    <Phone className="w-3.5 h-3.5 text-blue-600" />
                    Quản lý: <strong>{act.manager_name}</strong> ({act.manager_phone} •{' '}
                    {act.manager_email})
                  </div>
                </div>

                {act.cancel_reason && (
                  <div className="p-2.5 rounded-xl bg-orange-50 border border-orange-200 text-xs text-orange-900">
                    <strong>Lý do hủy / đình chỉ:</strong> {act.cancel_reason}
                  </div>
                )}

                <div className="flex flex-wrap gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => handleOpenDetail(act.id)}
                    className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-blue-50 text-blue-800 text-xs font-bold hover:bg-blue-100"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Xem chi tiết &amp; DS SV
                  </button>

                  {act.status === 'PENDING_APPROVAL' && (
                    <>
                      <button
                        onClick={() => submitReviewProposal(act.id, 'APPROVE')}
                        className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700"
                      >
                        <Check className="w-4 h-4" />
                        Duyệt hoạt động
                      </button>
                      <button
                        onClick={() => setModalState({ kind: 'PROPOSAL', activity: act })}
                        className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold hover:bg-rose-100"
                      >
                        <X className="w-4 h-4" />
                        Từ chối
                      </button>
                    </>
                  )}
                  {act.status === 'APPROVED' && (
                    <button
                      type="button"
                      onClick={() => setModalState({ kind: 'FORCE_CANCEL', activity: act })}
                      className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold hover:bg-rose-100"
                    >
                      <Ban className="w-3.5 h-3.5" />
                      Đình chỉ / Hủy trực tiếp
                    </button>
                  )}
                  {act.status === 'CANCEL_REQUESTED' && (
                    <>
                      <button
                        onClick={() => submitReviewCancel(act.id, 'APPROVE')}
                        className="px-4 py-2 rounded-xl bg-orange-600 text-white text-xs font-bold hover:bg-orange-700"
                      >
                        Đồng ý hủy hoạt động (Báo SV)
                      </button>
                      <button
                        onClick={() => setModalState({ kind: 'CANCEL', activity: act })}
                        className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-50"
                      >
                        Từ chối hủy (Giữ hoạt động)
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Activity Detail & Student List Modal */}
      {detailData && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-4xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-blue-100 p-6 space-y-5">
            <div className="flex items-start justify-between pb-3 border-b border-slate-100 gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={detailData.activity.status} />
                  <span className="font-mono-data text-xs font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full">
                    +{detailData.activity.training_points} đ RL
                  </span>
                </div>
                <h2 className="text-xl font-extrabold text-[#1E3A8A] mt-1">
                  {detailData.activity.title}
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Quản lý: <strong>{detailData.activity.manager_name}</strong> (
                  {detailData.activity.manager_email} • {detailData.activity.manager_phone})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailData(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-[#F4F7FB] p-4 rounded-2xl border border-blue-100 text-xs text-slate-700 space-y-1.5">
              <div>
                <strong>Mô tả:</strong> {detailData.activity.description}
              </div>
              <div>
                <strong>Thời gian:</strong> {formatDateTime(detailData.activity.start_time)} →{' '}
                {formatDateTime(detailData.activity.end_time)} • <strong>Địa điểm:</strong>{' '}
                {detailData.activity.location}
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-sm font-extrabold text-slate-900">
                Danh sách Sinh viên đăng ký ({detailData.registrations.length})
              </h3>
              {detailData.registrations.length === 0 ? (
                <div className="p-4 rounded-xl bg-slate-50 text-xs text-slate-500 text-center">
                  Chưa có sinh viên nào đăng ký hoạt động này.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-2xl border border-slate-200">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-[#F4F7FB] text-[#1E3A8A] uppercase">
                      <tr>
                        <th className="px-3 py-2.5">MSSV</th>
                        <th className="px-3 py-2.5">Sinh viên</th>
                        <th className="px-3 py-2.5">Email</th>
                        <th className="px-3 py-2.5">Trạng thái ĐK</th>
                        <th className="px-3 py-2.5">Điểm danh</th>
                        <th className="px-3 py-2.5">Minh chứng</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {detailData.registrations.map((r: any) => (
                        <tr key={r.registration_id}>
                          <td className="font-mono-data px-3 py-2 font-bold">{r.student_code}</td>
                          <td className="px-3 py-2 font-semibold">{r.student_name}</td>
                          <td className="px-3 py-2 text-slate-600">{r.student_email}</td>
                          <td className="px-3 py-2">
                            <StatusBadge status={r.registration_status} />
                          </td>
                          <td className="px-3 py-2">
                            {r.checked_in_at ? (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold">
                                {r.checkin_method}
                              </span>
                            ) : (
                              <span className="text-slate-400">Chưa điểm danh</span>
                            )}
                          </td>
                          <td className="px-3 py-2">
                            {r.proof_status ? (
                              <StatusBadge status={r.proof_status} />
                            ) : (
                              <span className="text-slate-400">Chưa nộp</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {detailData.waitlist && detailData.waitlist.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-sm font-extrabold text-slate-900">
                  Danh sách chờ FIFO ({detailData.waitlist.length})
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {detailData.waitlist.map((w: any, i: number) => (
                    <div
                      key={w.waitlist_id}
                      className="p-2.5 rounded-xl border border-slate-200 text-xs flex items-center justify-between"
                    >
                      <span>
                        <strong>#{i + 1}</strong> {w.student_name} ({w.student_code})
                      </span>
                      <StatusBadge status={w.waitlist_status} />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <ReasonModal
        isOpen={Boolean(modalState)}
        title={
          modalState?.kind === 'PROPOSAL'
            ? 'Từ chối duyệt hoạt động'
            : modalState?.kind === 'CANCEL'
              ? 'Từ chối yêu cầu hủy hoạt động'
              : 'Đình chỉ / Hủy trực tiếp hoạt động'
        }
        description={
          modalState
            ? `Hoạt động: "${modalState.activity.title}" — Quản lý: ${modalState.activity.manager_name || ''}`
            : undefined
        }
        label={
          modalState?.kind === 'PROPOSAL'
            ? 'Lý do từ chối'
            : modalState?.kind === 'CANCEL'
              ? 'Ghi chú gửi Quản lý'
              : 'Lý do đình chỉ (sẽ gửi thông báo tới Quản lý và tất cả sinh viên)'
        }
        placeholder={
          modalState?.kind === 'PROPOSAL'
            ? 'Nhập lý do từ chối duyệt hoạt động...'
            : modalState?.kind === 'CANCEL'
              ? 'Nhập ghi chú giải thích vì sao chưa chấp thuận hủy...'
              : 'Nhập lý do đình chỉ hoạt động bắt buộc...'
        }
        confirmText={
          modalState?.kind === 'PROPOSAL'
            ? 'Xác nhận từ chối'
            : modalState?.kind === 'CANCEL'
              ? 'Giữ lại hoạt động'
              : 'Xác nhận đình chỉ ngay'
        }
        variant={modalState?.kind === 'CANCEL' ? 'warning' : 'danger'}
        required={modalState?.kind === 'FORCE_CANCEL'}
        suggestions={
          modalState?.kind === 'PROPOSAL'
            ? PROPOSAL_REJECT_SUGGESTIONS
            : modalState?.kind === 'CANCEL'
              ? CANCEL_REJECT_SUGGESTIONS
              : FORCE_CANCEL_SUGGESTIONS
        }
        submitting={submittingModal}
        onClose={() => setModalState(null)}
        onConfirm={handleConfirmModal}
      />
    </div>
  );
};
