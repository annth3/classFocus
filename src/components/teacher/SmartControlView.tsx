import React, { useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Lock,
  MessageSquare,
  MonitorUp,
  Radio,
  Send,
  StopCircle,
  Unlock,
  Wrench,
} from 'lucide-react';
import type { AppMode, DeviceCommand, LiveDevice } from '../../types';

interface SmartControlViewProps {
  appMode: AppMode;
  devices: LiveDevice[];
  selectedIds: string[];
  commands: DeviceCommand[];
  broadcasting: boolean;
  connectorStatus: string;
  onSelectAll: () => void;
  onClearSelection: () => void;
  onLock: (deviceIds: string[] | 'ALL', minutes: number) => void;
  onUnlock: (deviceIds: string[] | 'ALL') => void;
  onStartBroadcast: () => void;
  onStopBroadcast: () => void;
  onQuickLaunch: (url: string, target: string[] | 'ALL') => void;
  onQuickMessage: (message: string, target: string[] | 'ALL') => void;
  onRemoteAssistance: (deviceId: string) => void;
}

const MESSAGE_TEMPLATES = [
  'Các em tập trung nghe hướng dẫn.',
  'Hãy mở website giáo viên vừa gửi.',
  'Còn 5 phút nữa kết thúc hoạt động.',
  'Các em vui lòng quay lại nội dung bài học.',
  'Chuẩn bị kết thúc tiết học.',
];

const QUICK_URLS = [
  'https://aistudio.google.com',
  'https://scratch.mit.edu',
  'https://canva.com',
  'https://github.com',
];

export const SmartControlView: React.FC<SmartControlViewProps> = ({
  appMode,
  devices,
  selectedIds,
  commands,
  broadcasting,
  connectorStatus,
  onSelectAll,
  onClearSelection,
  onLock,
  onUnlock,
  onStartBroadcast,
  onStopBroadcast,
  onQuickLaunch,
  onQuickMessage,
  onRemoteAssistance,
}) => {
  const [lockMinutes, setLockMinutes] = useState(3);
  const [customMinutes, setCustomMinutes] = useState('');
  const [launchUrl, setLaunchUrl] = useState('https://scratch.mit.edu');
  const [messageText, setMessageText] = useState(MESSAGE_TEMPLATES[0]);

  const targetScope: string[] | 'ALL' = selectedIds.length > 0 ? selectedIds : 'ALL';
  const onlineCount = devices.filter((d) => d.online).length;
  const receivingCount = devices.filter((d) => d.receivingBroadcast).length;

  return (
    <div className="space-y-5">
      {/* Selection Bar */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm">
          Phạm vi điều phối:{' '}
          <strong className="text-blue-600 dark:text-cyan-400 tabular-nums">
            {selectedIds.length > 0
              ? `${selectedIds.length} laptop đang chọn`
              : `Toàn lớp (${onlineCount} laptop trực tuyến)`}
          </strong>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <button
            type="button"
            onClick={onSelectAll}
            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Chọn toàn lớp
          </button>
          <button
            type="button"
            onClick={onClearSelection}
            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Bỏ chọn
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Lock & Unlock */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold flex items-center gap-2">
              <Lock className="w-4 h-4 text-rose-600" />
              Khóa & Mở khóa thao tác
            </h3>
            <span className="text-[11px] text-slate-400">Tự động mở khóa khi hết giờ</span>
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {appMode === 'LIVE' && connectorStatus !== 'Connected'
              ? 'Lưu ý: Khóa cấp hệ điều hành yêu cầu Device Connector (Veyon). Hiện đang dùng thông báo màn hình trong cổng học sinh.'
              : 'Hiển thị thông báo "GIÁO VIÊN ĐANG HƯỚNG DẪN" và tạm khóa thao tác theo thời lượng đặt trước.'}
          </p>

          <div className="flex flex-wrap items-center gap-2">
            {[1, 3, 5, 10].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setLockMinutes(m)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold tabular-nums border ${
                  lockMinutes === m
                    ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-500 text-rose-700 dark:text-rose-300'
                    : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                {m} phút
              </button>
            ))}
            <input
              type="number"
              min={1}
              max={45}
              value={customMinutes}
              onChange={(e) => {
                setCustomMinutes(e.target.value);
                if (Number(e.target.value) > 0) setLockMinutes(Number(e.target.value));
              }}
              placeholder="Tùy chỉnh"
              className="w-24 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs"
            />
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => onLock(targetScope, lockMinutes)}
              className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-2"
            >
              <Lock className="w-3.5 h-3.5" />
              Khóa ({lockMinutes} phút)
            </button>
            <button
              type="button"
              onClick={() => onUnlock(targetScope)}
              className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-2"
            >
              <Unlock className="w-3.5 h-3.5" />
              Mở khóa
            </button>
            <button
              type="button"
              onClick={() => onUnlock('ALL')}
              className="px-4 py-2.5 rounded-xl border border-emerald-500 text-emerald-700 dark:text-emerald-400 text-xs font-semibold"
            >
              Mở khóa khẩn cấp toàn lớp
            </button>
          </div>
        </div>

        {/* Teacher Screen Broadcast */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold flex items-center gap-2">
              <MonitorUp className="w-4 h-4 text-blue-600" />
              Trình chiếu màn hình giáo viên (Broadcast)
            </h3>
            <span className="text-xs font-mono text-blue-600 dark:text-cyan-400 tabular-nums">
              {broadcasting ? `${receivingCount} laptop đang nhận` : 'Sẵn sàng'}
            </span>
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {appMode === 'LIVE'
              ? 'Chia sẻ cửa sổ ứng dụng hoặc toàn màn hình giáo viên tới các laptop học sinh đang mở cổng ClassFocus qua WebRTC.'
              : 'Mô phỏng trình chiếu màn hình giáo viên đến các laptop trong lớp học Demo.'}
          </p>

          <div className="flex flex-wrap gap-2.5">
            {!broadcasting ? (
              <button
                type="button"
                onClick={onStartBroadcast}
                className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-2"
              >
                <Radio className="w-4 h-4" />
                Bắt đầu trình chiếu
              </button>
            ) : (
              <button
                type="button"
                onClick={onStopBroadcast}
                className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-2"
              >
                <StopCircle className="w-4 h-4" />
                Dừng trình chiếu
              </button>
            )}

            <button
              type="button"
              disabled={selectedIds.length !== 1}
              onClick={() => {
                if (selectedIds.length === 1) onRemoteAssistance(selectedIds[0]);
              }}
              className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 disabled:opacity-40 text-xs font-semibold inline-flex items-center gap-2"
            >
              <Wrench className="w-3.5 h-3.5" />
              Hỗ trợ từ xa (chọn 1 máy)
            </button>
          </div>
        </div>

        {/* Quick Launch URL */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <h3 className="font-display text-sm font-bold flex items-center gap-2">
            <ExternalLink className="w-4 h-4 text-cyan-600" />
            Mở website đồng loạt (Quick Launch)
          </h3>

          <div className="flex gap-2">
            <input
              type="url"
              value={launchUrl}
              onChange={(e) => setLaunchUrl(e.target.value)}
              placeholder="https://scratch.mit.edu"
              className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono"
            />
            <button
              type="button"
              onClick={() => onQuickLaunch(launchUrl, targetScope)}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold whitespace-nowrap"
            >
              {selectedIds.length > 0 ? 'Mở máy đã chọn' : 'Mở toàn lớp'}
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {QUICK_URLS.map((u) => (
              <button
                key={u}
                type="button"
                onClick={() => setLaunchUrl(u)}
                className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-950 text-[11px] font-mono text-slate-700 dark:text-slate-300"
              >
                {u.replace('https://', '')}
              </button>
            ))}
          </div>
        </div>

        {/* Quick Message */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <h3 className="font-display text-sm font-bold flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-emerald-600" />
            Gửi thông báo nhanh (Quick Message)
          </h3>

          <div className="flex gap-2">
            <input
              type="text"
              value={messageText}
              onChange={(e) => setMessageText(e.target.value)}
              placeholder="Nhập nội dung thông báo gửi học sinh..."
              className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            />
            <button
              type="button"
              onClick={() => onQuickMessage(messageText, targetScope)}
              className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Send className="w-3.5 h-3.5" /> Gửi
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {MESSAGE_TEMPLATES.map((tpl) => (
              <button
                key={tpl}
                type="button"
                onClick={() => setMessageText(tpl)}
                className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-[11px] text-slate-700 dark:text-slate-300 text-left"
              >
                {tpl}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Command Lifecycle Table */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="font-display text-sm font-bold">Nhật ký vòng đời lệnh điều phối (Command Lifecycle)</h3>
          <span className="text-xs text-slate-400">Pending → Sent → Acknowledged → Executed / Failed / Expired</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-950 text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-2.5 px-4">Thời gian</th>
                <th className="py-2.5 px-4">Lệnh</th>
                <th className="py-2.5 px-4">Thiết bị</th>
                <th className="py-2.5 px-4">Trạng thái</th>
                <th className="py-2.5 px-4">Kết quả xác nhận</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {commands.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-400">
                    Chưa có lệnh điều phối nào trong phiên này.
                  </td>
                </tr>
              ) : (
                commands.slice(0, 15).map((cmd) => (
                  <tr key={cmd.id}>
                    <td className="py-2.5 px-4 tabular-nums text-slate-400">
                      {new Date(cmd.createdAt).toLocaleTimeString('vi-VN')}
                    </td>
                    <td className="py-2.5 px-4 font-mono font-semibold">{cmd.commandType}</td>
                    <td className="py-2.5 px-4 font-mono">{cmd.targetDeviceCode}</td>
                    <td className="py-2.5 px-4 font-semibold">
                      <span
                        className={`inline-flex items-center gap-1 ${
                          cmd.status === 'Executed'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : cmd.status === 'Failed' || cmd.status === 'Expired'
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {cmd.status === 'Executed' && <CheckCircle2 className="w-3.5 h-3.5" />}
                        {cmd.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">
                      {cmd.executionResult || 'Đang chờ xác nhận từ thiết bị'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
