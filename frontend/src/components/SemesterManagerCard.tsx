import React, { useEffect, useState } from 'react';
import { Calendar, Check, CheckCircle2, Pencil, Plus, Trash2, X } from 'lucide-react';
import { apiFetch } from '../api/client';

interface SemesterItem {
  id: number;
  code: string;
  name: string;
  start_date: string;
  end_date: string;
  is_active: number;
}

export const SemesterManagerCard: React.FC = () => {
  const [semesters, setSemesters] = useState<SemesterItem[]>([]);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [isActive, setIsActive] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editCode, setEditCode] = useState('');
  const [editName, setEditName] = useState('');
  const [editStartDate, setEditStartDate] = useState('');
  const [editEndDate, setEditEndDate] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);

  const loadSemesters = async () => {
    try {
      const res = await apiFetch<{ semesters: SemesterItem[] }>('/semesters');
      setSemesters(res.semesters || []);
    } catch (e: any) {
      setErr(e.message || 'Không thể tải danh sách học kỳ.');
    }
  };

  useEffect(() => {
    loadSemesters();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    setErr('');
    setLoading(true);
    try {
      const res = await apiFetch<{ message: string }>('/admin/semesters', {
        method: 'POST',
        body: JSON.stringify({ code, name, startDate, endDate, isActive })
      });
      setMsg(res.message);
      setCode('');
      setName('');
      setStartDate('');
      setEndDate('');
      setIsActive(false);
      await loadSemesters();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  };

  const handleStartEdit = (s: SemesterItem) => {
    setMsg('');
    setErr('');
    setEditingId(s.id);
    setEditCode(s.code);
    setEditName(s.name);
    setEditStartDate(s.start_date);
    setEditEndDate(s.end_date);
  };

  const handleCancelEdit = () => {
    setEditingId(null);
  };

  const handleSaveEdit = async (id: number) => {
    setMsg('');
    setErr('');
    if (!editCode.trim() || !editName.trim() || !editStartDate || !editEndDate) {
      setErr('Thông tin học kỳ không được để trống.');
      return;
    }
    if (editStartDate >= editEndDate) {
      setErr('Ngày kết thúc phải sau ngày bắt đầu.');
      return;
    }
    setSavingEdit(true);
    try {
      const res = await apiFetch<{ message: string }>(`/admin/semesters/${id}`, {
        method: 'PUT',
        body: JSON.stringify({
          code: editCode,
          name: editName,
          startDate: editStartDate,
          endDate: editEndDate
        })
      });
      setMsg(res.message);
      setEditingId(null);
      await loadSemesters();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleActivate = async (id: number) => {
    setMsg('');
    setErr('');
    try {
      const res = await apiFetch<{ message: string }>(`/admin/semesters/${id}/activate`, {
        method: 'PATCH'
      });
      setMsg(res.message);
      await loadSemesters();
    } catch (e: any) {
      setErr(e.message);
    }
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm('Bạn có chắc chắn muốn xóa học kỳ này không?')) return;
    setMsg('');
    setErr('');
    try {
      const res = await apiFetch<{ message: string }>(`/admin/semesters/${id}`, {
        method: 'DELETE'
      });
      setMsg(res.message);
      if (editingId === id) {
        setEditingId(null);
      }
      await loadSemesters();
    } catch (e: any) {
      setErr(e.message);
    }
  };

  return (
    <div className="bg-white rounded-3xl border border-blue-100 p-6 shadow-xs space-y-5">
      <div className="flex items-center gap-2">
        <Calendar className="w-5 h-5 text-blue-600" />
        <h2 className="text-lg font-extrabold text-[#1E3A8A]">Quản lý Học kỳ</h2>
      </div>

      {msg && (
        <div className="p-3 rounded-2xl bg-emerald-50 text-emerald-800 text-sm font-semibold border border-emerald-200">
          {msg}
        </div>
      )}
      {err && (
        <div className="p-3 rounded-2xl bg-rose-50 text-rose-800 text-sm font-semibold border border-rose-200">
          {err}
        </div>
      )}

      <form onSubmit={handleCreate} className="grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Mã học kỳ</label>
          <input
            type="text"
            placeholder="VD: HK1_2026"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            required
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
          />
        </div>
        <div className="md:col-span-2">
          <label className="block text-xs font-medium text-slate-600 mb-1">Tên học kỳ</label>
          <input
            type="text"
            placeholder="VD: Học kỳ 1 năm học 2026 - 2027"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Ngày bắt đầu</label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            required
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Ngày kết thúc</label>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            required
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
          />
        </div>

        <div className="md:col-span-5 flex flex-wrap items-center justify-between gap-3 pt-1">
          <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="rounded border-slate-300"
            />
            Đặt làm học kỳ đang kích hoạt ngay
          </label>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#1E3A8A] hover:bg-blue-800 text-white text-xs font-bold rounded-xl disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            Thêm học kỳ
          </button>
        </div>
      </form>

      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 text-xs uppercase text-[#1E3A8A]">
              <th className="py-2.5 pr-3">Mã</th>
              <th className="py-2.5 pr-3">Tên học kỳ</th>
              <th className="py-2.5 pr-3">Thời gian</th>
              <th className="py-2.5 pr-3">Trạng thái</th>
              <th className="py-2.5 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {semesters.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-4 text-center text-slate-400">
                  Chưa có học kỳ nào. Hãy thêm học kỳ mới ở trên.
                </td>
              </tr>
            ) : (
              semesters.map((s) => {
                const isEditing = editingId === s.id;
                return (
                  <tr key={s.id} className="border-b border-slate-100 hover:bg-blue-50/30">
                    {isEditing ? (
                      <>
                        <td className="py-2.5 pr-2">
                          <input
                            type="text"
                            value={editCode}
                            onChange={(e) => setEditCode(e.target.value)}
                            className="w-28 px-2.5 py-1.5 text-xs font-semibold border border-blue-300 rounded-lg bg-white"
                          />
                        </td>
                        <td className="py-2.5 pr-2">
                          <input
                            type="text"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            className="w-full min-w-[180px] px-2.5 py-1.5 text-xs border border-blue-300 rounded-lg bg-white"
                          />
                        </td>
                        <td className="py-2.5 pr-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <input
                              type="date"
                              value={editStartDate}
                              onChange={(e) => setEditStartDate(e.target.value)}
                              className="px-2 py-1 text-xs border border-blue-300 rounded-lg bg-white"
                            />
                            <span className="text-slate-400">→</span>
                            <input
                              type="date"
                              value={editEndDate}
                              onChange={(e) => setEditEndDate(e.target.value)}
                              className="px-2 py-1 text-xs border border-blue-300 rounded-lg bg-white"
                            />
                          </div>
                        </td>
                        <td className="py-2.5 pr-3">
                          {s.is_active === 1 ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-700">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Đang kích hoạt
                            </span>
                          ) : (
                            <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-600">
                              Không kích hoạt
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 text-right whitespace-nowrap space-x-1.5">
                          <button
                            type="button"
                            disabled={savingEdit}
                            onClick={() => handleSaveEdit(s.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
                          >
                            <Check className="w-3.5 h-3.5" /> Lưu
                          </button>
                          <button
                            type="button"
                            disabled={savingEdit}
                            onClick={handleCancelEdit}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                          >
                            <X className="w-3.5 h-3.5" /> Hủy
                          </button>
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="font-mono-data py-2.5 pr-3 font-bold text-slate-800">
                          {s.code}
                        </td>
                        <td className="py-2.5 pr-3 text-slate-700">{s.name}</td>
                        <td className="font-mono-data py-2.5 pr-3 text-xs text-slate-600">
                          {s.start_date} → {s.end_date}
                        </td>
                        <td className="py-2.5 pr-3">
                          {s.is_active === 1 ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-700">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Đang kích hoạt
                            </span>
                          ) : (
                            <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-600">
                              Không kích hoạt
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 text-right whitespace-nowrap space-x-1.5">
                          <button
                            type="button"
                            onClick={() => handleStartEdit(s)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200"
                          >
                            <Pencil className="w-3.5 h-3.5" /> Sửa
                          </button>
                          {s.is_active !== 1 && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleActivate(s.id)}
                                className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100"
                              >
                                Kích hoạt
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(s.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100"
                              >
                                <Trash2 className="w-3.5 h-3.5" /> Xóa
                              </button>
                            </>
                          )}
                        </td>
                      </>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};