import React, { useEffect, useState } from 'react';
import { Calendar, CheckCircle2, Plus, Trash2 } from 'lucide-react';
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
      await loadSemesters();
    } catch (e: any) {
      setErr(e.message);
    }
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-5">
      <div className="flex items-center gap-2">
        <Calendar className="w-5 h-5 text-blue-600" />
        <h2 className="text-lg font-bold text-slate-800">Quản lý Học kỳ</h2>
      </div>

      {msg && (
        <div className="p-3 rounded-lg bg-emerald-50 text-emerald-700 text-sm border border-emerald-200">
          {msg}
        </div>
      )}
      {err && (
        <div className="p-3 rounded-lg bg-red-50 text-red-700 text-sm border border-red-200">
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
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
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
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Ngày bắt đầu</label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            required
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Ngày kết thúc</label>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            required
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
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
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            Thêm học kỳ
          </button>
        </div>
      </form>

      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 text-slate-500">
              <th className="py-2 pr-3">Mã</th>
              <th className="py-2 pr-3">Tên học kỳ</th>
              <th className="py-2 pr-3">Thời gian</th>
              <th className="py-2 pr-3">Trạng thái</th>
              <th className="py-2 text-right">Thao tác</th>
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
              semesters.map((s) => (
                <tr key={s.id} className="border-b border-slate-100">
                  <td className="py-2.5 pr-3 font-semibold text-slate-800">{s.code}</td>
                  <td className="py-2.5 pr-3 text-slate-700">{s.name}</td>
                  <td className="py-2.5 pr-3 text-slate-600">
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
                  <td className="py-2.5 text-right space-x-2">
                    {s.is_active !== 1 && (
                      <>
                        <button
                          onClick={() => handleActivate(s.id)}
                          className="px-2.5 py-1 text-xs font-medium rounded bg-blue-50 text-blue-700 hover:bg-blue-100"
                        >
                          Kích hoạt
                        </button>
                        <button
                          onClick={() => handleDelete(s.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded bg-red-50 text-red-700 hover:bg-red-100"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Xóa
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};