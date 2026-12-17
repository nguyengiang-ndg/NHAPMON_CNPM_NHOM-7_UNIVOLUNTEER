import React, { useState } from 'react';
import { apiFetch } from '../api/client';

interface BroadcastModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (msg: string) => void;
}

export const BroadcastModal: React.FC<BroadcastModalProps> = ({
  isOpen,
  onClose,
  onSuccess
}) => {
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [targetRole, setTargetRole] = useState<'ALL' | 'STUDENT' | 'MANAGER'>('ALL');
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');

  if (!isOpen) return null;

  const handleClose = () => {
    if (loading) return;
    setErr('');
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    if (!title.trim() || !message.trim()) {
      setErr('Tiêu đề và nội dung thông báo không được để trống');
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch<{
        success: boolean;
        message: string;
        data: { broadcastId: number; sentCount: number };
      }>('/admin/broadcasts', {
        method: 'POST',
        body: JSON.stringify({ title, message, targetRole })
      });
      setTitle('');
      setMessage('');
      setTargetRole('ALL');
      onSuccess?.(res.message || 'Đã gửi thông báo toàn trường thành công.');
      onClose();
    } catch (error: any) {
      setErr(error?.message || 'Không thể gửi thông báo toàn trường.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-800">
            Soạn Thông Báo Toàn Trường
          </h2>
          <button
            type="button"
            disabled={loading}
            onClick={handleClose}
            className="text-slate-400 hover:text-slate-600 disabled:opacity-50"
          >
            ✕
          </button>
        </div>

        {err && (
          <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {err}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Đối tượng nhận
            </label>
            <select
              value={targetRole}
              onChange={(e) =>
                setTargetRole(e.target.value as 'ALL' | 'STUDENT' | 'MANAGER')
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#1E3A8A] focus:outline-none"
            >
              <option value="ALL">Toàn trường (Tất cả tài khoản)</option>
              <option value="STUDENT">Chỉ Sinh viên</option>
              <option value="MANAGER">Chỉ Quản lý</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Tiêu đề thông báo
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="VD: Thông báo lịch bảo trì hệ thống..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#1E3A8A] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Nội dung chi tiết
            </label>
            <textarea
              required
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Nhập nội dung gửi tới chuông thông báo người dùng..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#1E3A8A] focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={loading}
              onClick={handleClose}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={loading}
              className="rounded-xl bg-[#1E3A8A] px-4 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
            >
              {loading ? 'Đang gửi...' : 'Phát thông báo'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
