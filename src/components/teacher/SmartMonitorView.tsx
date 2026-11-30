import React, { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Globe,
  Laptop,
  Lock,
  Maximize2,
  MessageSquare,
  MoreVertical,
  Shield,
  Unlock,
  Wrench,
  X,
} from 'lucide-react';
import type { AccessMode, AppMode, LiveDevice } from '../../types';
import { DeviceScreenCanvas } from './DemoScreenMock';

interface SmartMonitorViewProps {
  appMode: AppMode;
  devices: LiveDevice[];
  selectedIds: string[];
  remoteStreams: Record<string, MediaStream>;
  onToggleSelect: (deviceId: string) => void;
  onSelectAll: () => void;
  onClearSelection: () => void;
  onSendMessage: (deviceIds: string[], defaultMsg?: string) => void;
  onOpenUrl: (deviceIds: string[]) => void;
  onLockDevices: (deviceIds: string[], minutes: number) => void;
  onUnlockDevices: (deviceIds: string[]) => void;
  onChangeMode: (mode: AccessMode) => void;
  onRequestScreenShare: (deviceId: string) => void;
  onGoToWizard: () => void;
}

type GridLayout = '2x2' | '3x3' | '4x4' | '5x5' | '6x6' | 'auto';

const GRID_CLASSES: Record<GridLayout, string> = {
  '2x2': 'grid-cols-1 sm:grid-cols-2',
  '3x3': 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
  '4x4': 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4',
  '5x5': 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5',
  '6x6': 'grid-cols-2 sm:grid-cols-4 lg:grid-cols-6',
  auto: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5',
};

const STATUS_STYLE: Record<LiveDevice['status'], { text: string; color: string }> = {
  Online: { text: 'Trực tuyến', color: 'text-emerald-600 dark:text-emerald-400' },
  Offline: { text: 'Ngoại tuyến', color: 'text-slate-400' },
  Locked: { text: 'Đang khóa', color: 'text-rose-600 dark:text-rose-400' },
  'Focus Mode': { text: 'Focus Mode', color: 'text-violet-600 dark:text-violet-400' },
  Broadcasting: { text: 'Trình chiếu', color: 'text-blue-600 dark:text-blue-400' },
  'Needs Review': { text: 'Cần xác minh', color: 'text-amber-600 dark:text-amber-400' },
};

export const SmartMonitorView: React.FC<SmartMonitorViewProps> = ({
  appMode,
  devices,
  selectedIds,
  remoteStreams,
  onToggleSelect,
  onSelectAll,
  onClearSelection,
  onSendMessage,
  onOpenUrl,
  onLockDevices,
  onUnlockDevices,
  onChangeMode,
  onRequestScreenShare,
  onGoToWizard,
}) => {
  const [grid, setGrid] = useState<GridLayout>('4x4');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ONLINE' | 'REVIEW' | 'LOCKED' | 'OFFLINE'>('ALL');
  const [search, setSearch] = useState('');
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [fullscreenDeviceId, setFullscreenDeviceId] = useState<string | null>(null);

  const filteredDevices = devices.filter((d) => {
    if (statusFilter === 'ONLINE' && !d.online) return false;
    if (statusFilter === 'OFFLINE' && d.online) return false;
    if (statusFilter === 'LOCKED' && !d.locked) return false;
    if (statusFilter === 'REVIEW' && d.status !== 'Needs Review') return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        d.deviceCode.toLowerCase().includes(q) ||
        (d.studentName || '').toLowerCase().includes(q) ||
        d.currentDomain.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const fullscreenIdx = fullscreenDeviceId
    ? filteredDevices.findIndex((d) => d.deviceId === fullscreenDeviceId)
    : -1;
  const fullscreenDevice = fullscreenIdx >= 0 ? filteredDevices[fullscreenIdx] : null;

  // Honest Live Empty State
  if (appMode === 'LIVE' && devices.length === 0) {
    return (
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-10 text-center space-y-5">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-blue-50 dark:bg-blue-950/60 flex items-center justify-center">
          <Laptop className="w-7 h-7 text-blue-600 dark:text-cyan-400" />
        </div>
        <div className="max-w-lg mx-auto space-y-2">
          <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Chưa có laptop nào kết nối
          </h3>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Chưa có laptop nào kết nối. Hãy tạo phiên học và kết nối ClassFocus Student Connect.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onGoToWizard}
            className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors"
          >
            Hướng dẫn kết nối
          </button>
          <a
            href="/api/extension/download"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-50 text-xs font-semibold"
          >
            <Download className="w-3.5 h-3.5" />
            Tải Browser Extension
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm mã laptop, học sinh, tên miền..."
            className="w-56 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
          />

          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs">
            {(
              [
                ['ALL', 'Tất cả'],
                ['ONLINE', 'Trực tuyến'],
                ['REVIEW', 'Cần xác minh'],
                ['LOCKED', 'Đang khóa'],
                ['OFFLINE', 'Ngoại tuyến'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className={`px-2.5 py-1 rounded-lg font-medium transition-colors whitespace-nowrap ${
                  statusFilter === key
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={selectedIds.length === devices.length ? onClearSelection : onSelectAll}
            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            {selectedIds.length === devices.length ? 'Bỏ chọn tất cả' : 'Chọn toàn lớp'}
          </button>

          {/* Grid Selector */}
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-mono">
            {(['2x2', '3x3', '4x4', '5x5', '6x6', 'auto'] as GridLayout[]).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGrid(g)}
                className={`px-2 py-1 rounded-lg transition-colors whitespace-nowrap ${
                  grid === g
                    ? 'bg-white dark:bg-slate-950 text-blue-600 dark:text-cyan-400 font-semibold shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {g === 'auto' ? 'Auto' : g.replace('x', '×')}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Device Grid */}
      <div className={`grid ${GRID_CLASSES[grid]} gap-3.5`}>
        {filteredDevices.map((dev) => {
          const isSelected = selectedIds.includes(dev.deviceId);
          const st = STATUS_STYLE[dev.status];

          return (
            <div
              key={dev.deviceId}
              onClick={() => onToggleSelect(dev.deviceId)}
              onDoubleClick={() => setFullscreenDeviceId(dev.deviceId)}
              className={`group relative rounded-2xl bg-white dark:bg-slate-900 border transition-all cursor-pointer overflow-visible ${
                isSelected
                  ? 'border-blue-600 ring-2 ring-blue-500/30'
                  : dev.status === 'Needs Review'
                  ? 'border-amber-400/80 dark:border-amber-500/60'
                  : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              {/* Screen Preview Area */}
              <div className="aspect-[16/10] w-full rounded-t-2xl overflow-hidden bg-slate-100 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 relative">
                <DeviceScreenCanvas
                  device={dev}
                  appMode={appMode}
                  remoteStream={remoteStreams[dev.deviceId] || null}
                />
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setFullscreenDeviceId(dev.deviceId);
                  }}
                  title="Phóng to màn hình"
                  className="opacity-0 group-hover:opacity-100 absolute top-2 right-2 p-1.5 rounded-lg bg-slate-900/75 text-white hover:bg-slate-900 transition-opacity"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Device Metadata */}
              <div className="p-3 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs">
                      <span className="font-mono font-bold text-slate-900 dark:text-white truncate">
                        {dev.deviceCode}
                      </span>
                      {dev.studentName && (
                        <span className="text-slate-500 dark:text-slate-400 truncate">
                          · {dev.studentName}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Context Menu Trigger */}
                  <div className="relative" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => setOpenMenuId(openMenuId === dev.deviceId ? null : dev.deviceId)}
                      className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                      aria-label="Thao tác thiết bị"
                    >
                      <MoreVertical className="w-4 h-4" />
                    </button>

                    {openMenuId === dev.deviceId && (
                      <div className="absolute right-0 bottom-7 z-30 w-48 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl py-1.5 text-xs">
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenuId(null);
                            setFullscreenDeviceId(dev.deviceId);
                          }}
                          className="w-full px-3 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2"
                        >
                          <Maximize2 className="w-3.5 h-3.5" /> Xem màn hình
                        </button>
                        {appMode === 'LIVE' && !remoteStreams[dev.deviceId] && (
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null);
                              onRequestScreenShare(dev.deviceId);
                            }}
                            className="w-full px-3 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 text-blue-600"
                          >
                            <Laptop className="w-3.5 h-3.5" /> Mời chia sẻ màn hình
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenuId(null);
                            onSendMessage([dev.deviceId]);
                          }}
                          className="w-full px-3 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2"
                        >
                          <MessageSquare className="w-3.5 h-3.5" /> Gửi thông báo
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenuId(null);
                            onOpenUrl([dev.deviceId]);
                          }}
                          className="w-full px-3 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2"
                        >
                          <ExternalLink className="w-3.5 h-3.5" /> Mở website
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenuId(null);
                            onChangeMode('FOCUS');
                          }}
                          className="w-full px-3 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2"
                        >
                          <Shield className="w-3.5 h-3.5" /> Chuyển Focus Mode
                        </button>
                        {dev.locked ? (
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null);
                              onUnlockDevices([dev.deviceId]);
                            }}
                            className="w-full px-3 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 text-emerald-600"
                          >
                            <Unlock className="w-3.5 h-3.5" /> Mở khóa thao tác
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null);
                              onLockDevices([dev.deviceId], 3);
                            }}
                            className="w-full px-3 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 text-rose-600"
                          >
                            <Lock className="w-3.5 h-3.5" /> Khóa thao tác (3 phút)
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenuId(null);
                            onSendMessage([dev.deviceId], 'Giáo viên sẵn sàng hỗ trợ từ xa. Vui lòng xác nhận nếu cần.');
                          }}
                          className="w-full px-3 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 text-slate-500"
                        >
                          <Wrench className="w-3.5 h-3.5" /> Hỗ trợ từ xa
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Domain & Browser */}
                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                  <span className="inline-flex items-center gap-1 font-mono truncate">
                    <Globe className="w-3 h-3 text-slate-400 shrink-0" />
                    {dev.currentDomain || '—'}
                  </span>
                  <span className="text-slate-400 shrink-0">{dev.browser}</span>
                </div>

                {/* Status Line (unboxed text, not pill) */}
                <div className="flex items-center justify-between text-[11px] pt-1 border-t border-slate-100 dark:border-slate-800">
                  <span className={`font-semibold ${st.color}`}>{st.text}</span>
                  <span className="text-slate-400 tabular-nums">
                    {new Date(dev.lastSeen).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Full Screen View Modal */}
      {fullscreenDevice && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4 md:p-8">
          <div className="w-full max-w-5xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 text-sm">
                <span className="font-mono font-bold text-slate-900 dark:text-white">
                  {fullscreenDevice.deviceCode}
                </span>
                {fullscreenDevice.studentName && (
                  <span className="text-slate-500">· {fullscreenDevice.studentName}</span>
                )}
                <span className={`text-xs font-semibold ${STATUS_STYLE[fullscreenDevice.status].color}`}>
                  · {STATUS_STYLE[fullscreenDevice.status].text}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={fullscreenIdx <= 0}
                  onClick={() => setFullscreenDeviceId(filteredDevices[fullscreenIdx - 1]?.deviceId || null)}
                  className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40"
                  aria-label="Laptop trước"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={fullscreenIdx >= filteredDevices.length - 1}
                  onClick={() => setFullscreenDeviceId(filteredDevices[fullscreenIdx + 1]?.deviceId || null)}
                  className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40"
                  aria-label="Laptop tiếp theo"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setFullscreenDeviceId(null)}
                  className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                  aria-label="Đóng"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-[380px] bg-slate-950">
              <DeviceScreenCanvas
                device={fullscreenDevice}
                appMode={appMode}
                remoteStream={remoteStreams[fullscreenDevice.deviceId] || null}
                large
              />
            </div>

            <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 text-xs">
              <div className="flex flex-wrap items-center gap-4 text-slate-600 dark:text-slate-300">
                <span>Website: <strong className="font-mono">{fullscreenDevice.currentDomain}</strong></span>
                <span>Nhóm: <strong>{fullscreenDevice.websiteCategory}</strong></span>
                <span>Trình duyệt: <strong>{fullscreenDevice.browser}</strong></span>
                <span>
                  Extension:{' '}
                  <strong className={fullscreenDevice.extensionConnected ? 'text-emerald-600' : 'text-amber-600'}>
                    {fullscreenDevice.extensionConnected ? 'Đã kết nối' : 'Chưa kết nối'}
                  </strong>
                </span>
                <span>
                  Chính sách web:{' '}
                  <strong className={fullscreenDevice.policyApplied ? 'text-emerald-600' : 'text-slate-500'}>
                    {fullscreenDevice.policyApplied ? 'Đã áp dụng' : 'Chưa áp dụng'}
                  </strong>
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onSendMessage([fullscreenDevice.deviceId])}
                  className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-semibold"
                >
                  Gửi thông báo
                </button>
                <button
                  type="button"
                  onClick={() => onOpenUrl([fullscreenDevice.deviceId])}
                  className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold"
                >
                  Mở website
                </button>
                {fullscreenDevice.locked ? (
                  <button
                    type="button"
                    onClick={() => onUnlockDevices([fullscreenDevice.deviceId])}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold"
                  >
                    Mở khóa
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onLockDevices([fullscreenDevice.deviceId], 3)}
                    className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-semibold"
                  >
                    Khóa thao tác
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
