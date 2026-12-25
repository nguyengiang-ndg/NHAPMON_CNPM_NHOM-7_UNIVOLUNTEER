import React, { useEffect, useState } from 'react';
import { Check, CheckSquare, Lock, MapPin, Phone, Search, Unlock, X } from 'lucide-react';
import { apiFetch } from '../../api/client';
import { StatusBadge } from '../../components/StatusBadge';
import { ReasonModal } from '../../components/ReasonModal';
import { useAuth } from '../../contexts/AuthContext';
import { User } from '../../types';
import { formatDateOnly } from '../../utils/format';

interface ManagerItem extends User {
  activity_count: number;
}

const MANAGER_REJECT_SUGGESTIONS = [
  'Thông tin xác minh chưa đầy đủ.',
  'Số điện thoại hoặc địa chỉ liên hệ chưa hợp lệ.',
  'Chưa thuộc đơn vị/CLB được ủy quyền tổ chức hoạt động.'
];

export const AdminManagersPage: React.FC = () => {
  const { refreshAdminBadges } = useAuth();
  const [managers, setManagers] = useState<ManagerItem[]>([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [loading, setLoading] = useState(true);
  const [bulkApproving, setBulkApproving] = useState(false);
  const [rejectTarget, setRejectTarget] = useState<ManagerItem | null>(null);
  const [submittingReject, setSubmittingReject] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const loadManagers = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.set('status', statusFilter);
      if (search.trim()) params.set('search', search.trim());
      const res = await apiFetch<{ managers: ManagerItem[] }>(
        `/admin/managers?${params.toString()}`
      );
      setManagers(res.managers);
      setSelectedIds([]);
      refreshAdminBadges();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadManagers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter]);

  const pendingManagers = managers.filter((m) => m.status === 'PENDING');

  const toggleSelect = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAllPending = () => {
    if (selectedIds.length === pendingManagers.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(pendingManagers.map((m) => m.id));
    }
  };

  const handleBulkApprove = async () => {
    if (selectedIds.length === 0) return;
    setMsg('');
    setErr('');
    setBulkApproving(true);
    try {
      const res = await apiFetch<{ message: string }>('/admin/managers/bulk-approve', {
        method: 'POST',
        body: JSON.stringify({ managerIds: selectedIds })
      });
      setMsg(res.message);
      await loadManagers();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBulkApproving(false);
    }
  };

  const submitReview = async (id: number, decision: 'APPROVE' | 'REJECT', rejectReason = '') => {
    setMsg('');
    setErr('');
    try {
      const res = await apiFetch<{ message: string }>(`/admin/managers/${id}/review`, {
        method: 'POST',
        body: JSON.stringify({ decision, rejectReason })
      });
      setMsg(res.message);
      await loadManagers();
    } catch (e: any) {
      setErr(e.message);
    }
  };

  const handleConfirmReject = async (reason: string) => {
    if (!rejectTarget) return;
    setSubmittingReject(true);
    try {
      await submitReview(rejectTarget.id, 'REJECT', reason);
      setRejectTarget(null);
    } finally {
      setSubmittingReject(false);
    }
  };

  const handleToggleLock = async (id: number, lock: boolean) => {
    setMsg('');
    setErr('');
    try {
      const res = await apiFetch<{ message: string }>(`/admin/users/${id}/lock`, {
        method: 'POST',
        body: JSON.stringify({ lock })
      });
      setMsg(res.message);
      await loadManagers();
    } catch (e: any) {
      setErr(e.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#1E3A8A]">
            Duyệt &amp; Quản lý Tài khoản Quản lý Tình nguyện
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Tra cứu không dấu, duyệt hàng loạt đơn đăng ký Quản lý và kiểm soát quyền hoạt động.
          </p>
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="ALL">Tất cả trạng thái</option>
          <option value="PENDING">Đang chờ duyệt</option>
          <option value="ACTIVE">Đang hoạt động</option>
          <option value="REJECTED">Đã từ chối</option>
          <option value="LOCKED">Đã khóa</option>
        </select>
      </div>

      {/* Search & Bulk Action Bar */}
      <div className="bg-white p-4 rounded-2xl border border-blue-100 flex flex-col md:flex-row items-stretch md:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && loadManagers()}
            placeholder="Tìm Quản lý theo tên (không dấu), email, SĐT hoặc địa chỉ..."
            className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <button
          type="button"
          onClick={loadManagers}
          className="px-4 py-2 rounded-xl bg-[#1E3A8A] text-white text-sm font-bold hover:bg-blue-800 shrink-0"
        >
          Tìm kiếm
        </button>

        {pendingManagers.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 md:border-l md:border-slate-200 md:pl-3">
            <button
              type="button"
              onClick={toggleSelectAllPending}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-blue-200 bg-blue-50 text-blue-800 text-xs font-bold hover:bg-blue-100"
            >
              <CheckSquare className="w-3.5 h-3.5" />
              {selectedIds.length === pendingManagers.length
                ? 'Bỏ chọn tất cả'
                : `Chọn tất cả chờ duyệt (${pendingManagers.length})`}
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
      ) : managers.length === 0 ? (
        <div className="text-center py-12 bg-white rounded-3xl border border-dashed border-slate-300 text-slate-500">
          Không có tài khoản Quản lý nào trong danh sách này.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {managers.map((m) => (
            <div
              key={m.id}
              className={`bg-white rounded-3xl border p-5 shadow-xs space-y-3 transition-colors ${
                selectedIds.includes(m.id) ? 'border-blue-500 ring-2 ring-blue-100' : 'border-blue-100'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5">
                  {m.status === 'PENDING' && (
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(m.id)}
                      onChange={() => toggleSelect(m.id)}
                      aria-label={`Chọn ${m.full_name}`}
                      className="mt-1.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                  )}
                  <div>
                    <h3 className="font-bold text-slate-900 text-lg">{m.full_name}</h3>
                    <div className="text-xs text-slate-600">{m.email}</div>
                  </div>
                </div>
                <StatusBadge status={m.status} />
              </div>

              <div className="text-xs text-slate-600 space-y-1 bg-[#F4F7FB] p-3.5 rounded-2xl">
                <div className="flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-blue-600" />
                  SĐT: <strong className="font-mono-data">{m.phone}</strong> • Ngày sinh:{' '}
                  {formatDateOnly(m.dob)}
                </div>
                <div className="flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-blue-600" />
                  Địa chỉ: {m.address || '—'}
                </div>
                <div>Số hoạt động đã tạo: {m.activity_count}</div>
              </div>

              {m.reject_reason && (
                <div className="text-xs text-rose-700 bg-rose-50 p-2 rounded-lg">
                  Lý do từ chối: {m.reject_reason}
                </div>
              )}

              <div className="flex flex-wrap gap-2 pt-1">
                {m.status === 'PENDING' && (
                  <>
                    <button
                      onClick={() => submitReview(m.id, 'APPROVE')}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700"
                    >
                      <Check className="w-4 h-4" />
                      Duyệt tài khoản
                    </button>
                    <button
                      onClick={() => setRejectTarget(m)}
                      className="px-4 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold hover:bg-rose-100 inline-flex items-center gap-1"
                    >
                      <X className="w-4 h-4" />
                      Từ chối
                    </button>
                  </>
                )}
                {m.status === 'ACTIVE' && (
                  <button
                    onClick={() => handleToggleLock(m.id, true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-200 text-rose-700 text-xs font-semibold hover:bg-rose-50"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    Khóa tài khoản
                  </button>
                )}
                {m.status === 'LOCKED' && (
                  <button
                    onClick={() => handleToggleLock(m.id, false)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-blue-200 text-blue-700 text-xs font-semibold hover:bg-blue-50"
                  >
                    <Unlock className="w-3.5 h-3.5" />
                    Mở khóa tài khoản
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <ReasonModal
        isOpen={Boolean(rejectTarget)}
        title="Từ chối tài khoản Quản lý"
        description={
          rejectTarget
            ? `Từ chối đăng ký của ${rejectTarget.full_name} (${rejectTarget.email}).`
            : undefined
        }
        label="Lý do từ chối"
        placeholder="Nhập lý do từ chối tài khoản Quản lý (để trống sẽ dùng lý do mặc định)..."
        confirmText="Xác nhận từ chối"
        variant="danger"
        suggestions={MANAGER_REJECT_SUGGESTIONS}
        submitting={submittingReject}
        onClose={() => setRejectTarget(null)}
        onConfirm={handleConfirmReject}
      />
    </div>
  );
};
