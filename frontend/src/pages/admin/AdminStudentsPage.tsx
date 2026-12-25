import React, { useEffect, useState } from 'react';
import { Award, Download, Eye, Lock, PlusCircle, Search, SlidersHorizontal, Unlock, X } from 'lucide-react';
import { apiFetch, getStoredToken } from '../../api/client';
import { StatusBadge } from '../../components/StatusBadge';
import { User } from '../../types';
import { formatDateOnly, formatDateTime } from '../../utils/format';

interface StudentRow extends User {
  total_points: number;
  approved_activities_count: number;
}

interface SemesterOption {
  id: number;
  code: string;
  name: string;
  is_active: number;
}

export const AdminStudentsPage: React.FC = () => {
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [semesters, setSemesters] = useState<SemesterOption[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [semesterFilter, setSemesterFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState('newest');
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<any | null>(null);
  const [adjustTarget, setAdjustTarget] = useState<StudentRow | null>(null);
  const [adjustPoints, setAdjustPoints] = useState('5');
  const [adjustSemester, setAdjustSemester] = useState('');
  const [adjustReason, setAdjustReason] = useState('');
  const [submittingAdjust, setSubmittingAdjust] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [exporting, setExporting] = useState(false);

  const buildFilterQuery = () => {
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    if (statusFilter !== 'ALL') params.set('status', statusFilter);
    if (semesterFilter !== 'ALL') params.set('semester', semesterFilter);
    if (sortBy !== 'newest') params.set('sortBy', sortBy);
    return params.toString();
  };

  const loadSemesters = async () => {
    try {
      const res = await apiFetch<{ semesters: SemesterOption[] }>('/semesters');
      const list = res.semesters || [];
      setSemesters(list);
      const active = list.find((s) => s.is_active === 1);
      if (active) {
        setAdjustSemester(active.code);
      }
    } catch {
      // optional semester list
    }
  };

  const loadStudents = async () => {
    setLoading(true);
    try {
      const qs = buildFilterQuery();
      const res = await apiFetch<{ students: StudentRow[] }>(
        `/admin/students${qs ? `?${qs}` : ''}`
      );
      setStudents(res.students);
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSemesters();
  }, []);

  useEffect(() => {
    loadStudents();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, semesterFilter, sortBy]);

  const handleOpenDetail = async (id: number) => {
    setErr('');
    try {
      const res = await apiFetch(`/admin/students/${id}`);
      setDetail(res);
    } catch (e: any) {
      setErr(e.message);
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
      await loadStudents();
      if (detail?.student?.id === id) {
        await handleOpenDetail(id);
      }
    } catch (e: any) {
      setErr(e.message);
    }
  };

  const handleOpenAdjustModal = (sv: StudentRow) => {
    setAdjustTarget(sv);
    setAdjustPoints('5');
    setAdjustReason('');
    if (!adjustSemester) {
      const active = semesters.find((s) => s.is_active === 1);
      if (active) setAdjustSemester(active.code);
    }
  };

  const handleSubmitAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTarget) return;
    setMsg('');
    setErr('');
    setSubmittingAdjust(true);
    try {
      const res = await apiFetch<{ message: string; totalPoints: number }>(
        `/admin/students/${adjustTarget.id}/adjust-points`,
        {
          method: 'POST',
          body: JSON.stringify({
            points: Number(adjustPoints),
            semester: adjustSemester || undefined,
            reason: adjustReason
          })
        }
      );
      setMsg(`${res.message} (Tổng điểm mới của ${adjustTarget.full_name}: ${res.totalPoints} đ)`);
      const targetId = adjustTarget.id;
      setAdjustTarget(null);
      await loadStudents();
      if (detail?.student?.id === targetId) {
        await handleOpenDetail(targetId);
      }
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setSubmittingAdjust(false);
    }
  };

  const handleExportCsv = async () => {
    setMsg('');
    setErr('');
    setExporting(true);
    try {
      const token = getStoredToken();
      const qs = buildFilterQuery();
      const res = await fetch(`/api/admin/students/export-csv${qs ? `?${qs}` : ''}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => null);
        throw new Error(errData?.message || `Lỗi ${res.status}: Không thể xuất file CSV.`);
      }
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const suffix = semesterFilter !== 'ALL' ? `-${semesterFilter}` : '';
      a.download = `bao-cao-sinh-vien${suffix}-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      setMsg('Đã xuất báo cáo danh sách sinh viên ra file CSV theo bộ lọc hiện tại.');
    } catch (e: any) {
      setErr(e.message || 'Lỗi khi xuất báo cáo CSV.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#1E3A8A]">Quản lý Tài khoản Sinh viên</h1>
          <p className="text-sm text-slate-600 mt-1">
            Tra cứu không dấu, lọc theo trạng thái/học kỳ, điều chỉnh điểm rèn luyện có lưu vết và
            xem <strong>hồ sơ toàn diện</strong> của từng sinh viên.
          </p>
        </div>
        <button
          onClick={handleExportCsv}
          disabled={exporting}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold disabled:opacity-50 cursor-pointer shrink-0"
        >
          <Download className="w-4 h-4" />
          {exporting ? 'Đang xuất...' : 'Xuất CSV theo bộ lọc'}
        </button>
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

      {/* Search & Advanced Filters */}
      <div className="bg-white p-4 rounded-2xl border border-blue-100 space-y-3">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && loadStudents()}
              placeholder="Tìm theo tên (hỗ trợ không dấu), MSSV, Email hoặc SĐT..."
              className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <button
            onClick={loadStudents}
            className="px-5 py-2 rounded-xl bg-[#1E3A8A] text-white text-sm font-bold hover:bg-blue-800 shrink-0"
          >
            Tìm kiếm
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-1 border-t border-slate-100">
          <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-500">
            <SlidersHorizontal className="w-3.5 h-3.5 text-blue-600" />
            Bộ lọc:
          </span>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold"
          >
            <option value="ALL">Tất cả trạng thái</option>
            <option value="ACTIVE">Đang hoạt động</option>
            <option value="LOCKED">Đã khóa</option>
          </select>

          <select
            value={semesterFilter}
            onChange={(e) => setSemesterFilter(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold"
          >
            <option value="ALL">Điểm tất cả học kỳ</option>
            {semesters.map((sem) => (
              <option key={sem.id} value={sem.code}>
                Học kỳ: {sem.code} ({sem.name})
              </option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold"
          >
            <option value="newest">Sắp xếp: Mới đăng ký</option>
            <option value="points_desc">Điểm RL: Cao → Thấp</option>
            <option value="points_asc">Điểm RL: Thấp → Cao</option>
            <option value="activities_desc">Nhiều hoạt động nhất</option>
            <option value="name_asc">Tên A → Z</option>
          </select>

          <span className="ml-auto font-mono-data text-xs text-slate-500">
            Hiển thị <strong>{students.length}</strong> sinh viên
          </span>
        </div>
      </div>

      {loading ? (
        <div className="text-center py-12 text-slate-500">Đang tải danh sách sinh viên...</div>
      ) : students.length === 0 ? (
        <div className="text-center py-12 bg-white rounded-3xl border border-dashed border-slate-300 text-slate-500">
          Không tìm thấy sinh viên nào phù hợp với bộ lọc.
        </div>
      ) : (
        <div className="bg-white rounded-3xl border border-blue-100 overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#F4F7FB] border-b border-blue-100 text-xs uppercase text-[#1E3A8A]">
                <tr>
                  <th className="px-4 py-3">MSSV</th>
                  <th className="px-4 py-3">Họ và tên</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">SĐT</th>
                  <th className="px-4 py-3">
                    {semesterFilter === 'ALL' ? 'Tổng điểm RL' : `Điểm (${semesterFilter})`}
                  </th>
                  <th className="px-4 py-3">Trạng thái</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {students.map((sv) => (
                  <tr key={sv.id} className="hover:bg-blue-50/40">
                    <td className="font-mono-data px-4 py-3 font-bold text-slate-900">
                      {sv.student_code}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-800">{sv.full_name}</td>
                    <td className="px-4 py-3 text-slate-600">{sv.email}</td>
                    <td className="font-mono-data px-4 py-3 text-slate-600">{sv.phone}</td>
                    <td className="font-mono-data px-4 py-3 font-bold text-blue-700">
                      {sv.total_points} đ
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={sv.status} />
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                      <button
                        onClick={() => handleOpenDetail(sv.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-50 text-blue-800 text-xs font-bold hover:bg-blue-100"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Chi tiết
                      </button>
                      <button
                        onClick={() => handleOpenAdjustModal(sv)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold hover:bg-amber-100"
                      >
                        <PlusCircle className="w-3.5 h-3.5" />
                        +/- Điểm
                      </button>
                      {sv.status === 'ACTIVE' ? (
                        <button
                          onClick={() => handleToggleLock(sv.id, true)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 text-rose-700 text-xs font-semibold hover:bg-rose-50"
                        >
                          <Lock className="w-3.5 h-3.5" />
                          Khóa
                        </button>
                      ) : (
                        <button
                          onClick={() => handleToggleLock(sv.id, false)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-blue-200 text-blue-700 text-xs font-semibold hover:bg-blue-50"
                        >
                          <Unlock className="w-3.5 h-3.5" />
                          Mở khóa
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Adjust Points Modal */}
      {adjustTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full shadow-2xl border border-blue-100 p-6 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-lg font-extrabold text-[#1E3A8A]">
                  Điều chỉnh Điểm Rèn luyện thủ công
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  SV: <strong>{adjustTarget.full_name}</strong> ({adjustTarget.student_code}) •
                  Hiện có: <strong className="font-mono-data">{adjustTarget.total_points} đ</strong>
                </p>
              </div>
              <button
                type="button"
                disabled={submittingAdjust}
                onClick={() => setAdjustTarget(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitAdjust} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Mức điểm cộng / trừ (-50 đến +50)
                </label>
                <div className="flex gap-1.5 mb-2">
                  {['+5', '+2', '-2', '-5'].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setAdjustPoints(preset.replace('+', ''))}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold border ${
                        preset.startsWith('+')
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                          : 'bg-rose-50 border-rose-200 text-rose-800 hover:bg-rose-100'
                      }`}
                    >
                      {preset} đ
                    </button>
                  ))}
                </div>
                <input
                  type="number"
                  min={-50}
                  max={50}
                  step={1}
                  required
                  value={adjustPoints}
                  onChange={(e) => setAdjustPoints(e.target.value)}
                  className="font-mono-data w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-bold"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Học kỳ áp dụng
                </label>
                {semesters.length > 0 ? (
                  <select
                    value={adjustSemester}
                    onChange={(e) => setAdjustSemester(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    <option value="">Tự động theo học kỳ hiện tại</option>
                    {semesters.map((s) => (
                      <option key={s.id} value={s.code}>
                        {s.code} — {s.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={adjustSemester}
                    onChange={(e) => setAdjustSemester(e.target.value)}
                    placeholder="VD: HK1_2026 (để trống sẽ tự tính)"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Lý do điều chỉnh <span className="text-rose-600">*</span>
                </label>
                <textarea
                  rows={3}
                  required
                  minLength={3}
                  value={adjustReason}
                  onChange={(e) => setAdjustReason(e.target.value)}
                  placeholder="VD: Cộng bù điểm sau khi xác minh khiếu nại minh chứng / Trừ điểm do ảnh minh chứng gian lận..."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={submittingAdjust}
                  onClick={() => setAdjustTarget(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submittingAdjust}
                  className="px-4 py-2 rounded-xl bg-[#1E3A8A] text-white text-xs font-bold hover:bg-blue-800 disabled:opacity-50"
                >
                  {submittingAdjust ? 'Đang lưu...' : 'Xác nhận điều chỉnh'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Full Student Detail Modal */}
      {detail && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-3xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-blue-100 p-6 space-y-6">
            <div className="flex items-start justify-between pb-4 border-b border-slate-100">
              <div>
                <h2 className="text-xl font-extrabold text-[#1E3A8A]">
                  Hồ sơ Toàn diện Sinh viên (Quyền Admin)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Hiển thị toàn bộ thông tin cá nhân (gồm cả Email), điểm, điều chỉnh thủ công,
                  hoạt động, minh chứng và báo cáo.
                </p>
              </div>
              <button
                onClick={() => setDetail(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 bg-[#F4F7FB] p-4 rounded-2xl border border-blue-100 text-sm">
              <div>
                <div className="text-xs text-slate-500">Họ và tên</div>
                <div className="font-bold text-slate-900">{detail.student.full_name}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Mã sinh viên</div>
                <div className="font-mono-data font-bold text-slate-900">
                  {detail.student.student_code}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Email</div>
                <div className="font-bold text-blue-700 break-all">{detail.student.email}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Số điện thoại</div>
                <div className="font-mono-data font-semibold text-slate-800">
                  {detail.student.phone}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Ngày tháng năm sinh</div>
                <div className="font-semibold text-slate-800">
                  {formatDateOnly(detail.student.dob)}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Tổng điểm RL tích lũy</div>
                <div className="font-mono-data font-extrabold text-amber-700 inline-flex items-center gap-1">
                  <Award className="w-4 h-4" />
                  {detail.student.total_points} điểm
                </div>
              </div>
              <div className="col-span-2 sm:col-span-3">
                <div className="text-xs text-slate-500">Địa chỉ</div>
                <div className="text-slate-800">{detail.student.address || 'Chưa cập nhật'}</div>
              </div>
            </div>

            {detail.pointAdjustments && detail.pointAdjustments.length > 0 && (
              <div className="space-y-2">
                <h3 className="font-bold text-slate-900 text-sm">
                  Lịch sử điều chỉnh điểm thủ công bởi Admin ({detail.pointAdjustments.length})
                </h3>
                <div className="space-y-1.5">
                  {detail.pointAdjustments.map((pa: any) => (
                    <div
                      key={pa.id}
                      className={`p-3 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
                        pa.points > 0
                          ? 'bg-emerald-50 border-emerald-200'
                          : 'bg-rose-50 border-rose-200'
                      }`}
                    >
                      <div>
                        <span className="font-bold text-slate-900">{pa.reason}</span>
                        <div className="text-[11px] text-slate-600 mt-0.5">
                          Học kỳ: {pa.semester} • Bởi: {pa.admin_name || 'Admin'} •{' '}
                          {formatDateTime(pa.created_at)}
                        </div>
                      </div>
                      <span
                        className={`font-mono-data font-extrabold ${
                          pa.points > 0 ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {pa.points > 0 ? `+${pa.points}` : pa.points} đ
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2.5">
              <h3 className="font-bold text-slate-900 text-sm">
                Hoạt động đã đăng ký &amp; Minh chứng ({detail.registrations.length})
              </h3>
              {detail.registrations.length === 0 ? (
                <div className="text-xs text-slate-500">Chưa tham gia hoạt động nào.</div>
              ) : (
                <div className="space-y-2">
                  {detail.registrations.map((r: any) => (
                    <div
                      key={r.registration_id}
                      className="p-3.5 rounded-xl border border-slate-200 text-xs space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-slate-900">{r.activity_title}</span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusBadge status={r.registration_status} />
                          {r.checked_in_at && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                              Đã điểm danh (
                              {r.checkin_method === 'MANUAL' ? 'Thủ công' : r.checkin_method})
                            </span>
                          )}
                          {r.proof_status && <StatusBadge status={r.proof_status} />}
                        </div>
                      </div>
                      <div className="text-slate-600">
                        Quản lý: {r.manager_name} • Thời gian: {formatDateTime(r.start_time)}
                      </div>
                      {r.proof_image_url && (
                        <img
                          src={r.proof_image_url}
                          alt="Minh chứng"
                          className="w-40 h-24 object-cover rounded-lg border border-slate-200"
                        />
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <h3 className="font-bold text-slate-900 text-sm">
                Lịch sử tích điểm từ hoạt động ({detail.pointHistory.length})
              </h3>
              {detail.pointHistory.length === 0 ? (
                <div className="text-xs text-slate-500">Chưa có lịch sử cộng điểm.</div>
              ) : (
                <div className="space-y-1.5">
                  {detail.pointHistory.map((p: any) => (
                    <div
                      key={p.id}
                      className="p-2.5 rounded-xl bg-blue-50 border border-blue-200 text-xs flex justify-between"
                    >
                      <span>
                        <strong>{p.activity_title}</strong> ({p.semester})
                      </span>
                      <span className="font-mono-data font-bold text-blue-800">+{p.points} đ</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <h3 className="font-bold text-slate-900 text-sm">
                Báo cáo đã gửi lên Admin ({detail.reports.length})
              </h3>
              {detail.reports.length === 0 ? (
                <div className="text-xs text-slate-500">Chưa gửi báo cáo nào.</div>
              ) : (
                <div className="space-y-1.5">
                  {detail.reports.map((rp: any) => (
                    <div key={rp.id} className="p-3 rounded-xl border border-slate-200 text-xs">
                      <div className="flex justify-between">
                        <span className="font-bold">{rp.title}</span>
                        <StatusBadge status={rp.status} />
                      </div>
                      <p className="text-slate-600 mt-1">{rp.content}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
