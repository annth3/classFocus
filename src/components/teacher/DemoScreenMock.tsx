import React, { useEffect, useRef } from 'react';
import { Lock, MonitorOff, Radio } from 'lucide-react';
import type { AppMode, LiveDevice } from '../../types';

interface DemoScreenMockProps {
  device: LiveDevice;
  appMode: AppMode;
  remoteStream?: MediaStream | null;
  large?: boolean;
}

export const DeviceScreenCanvas: React.FC<DemoScreenMockProps> = ({
  device,
  appMode,
  remoteStream,
  large = false,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (videoRef.current && remoteStream) {
      videoRef.current.srcObject = remoteStream;
    }
  }, [remoteStream]);

  // Locked overlay takes visual precedence
  if (device.locked) {
    return (
      <div className="w-full h-full bg-slate-900 text-white flex flex-col items-center justify-center p-4 text-center">
        <Lock className={large ? 'w-10 h-10 text-rose-400 mb-3' : 'w-6 h-6 text-rose-400 mb-1.5'} />
        <p className={large ? 'text-base font-bold' : 'text-xs font-bold'}>
          GIÁO VIÊN ĐANG HƯỚNG DẪN
        </p>
        <p className="text-[11px] text-slate-400 mt-1">
          {device.lockExpiresAt
            ? `Tự động mở khóa sau ${Math.max(0, Math.ceil((device.lockExpiresAt - Date.now()) / 1000))}s`
            : 'Đang tạm khóa thao tác'}
        </p>
      </div>
    );
  }

  // Offline state
  if (!device.online) {
    return (
      <div className="w-full h-full bg-slate-100 dark:bg-slate-950 text-slate-400 flex flex-col items-center justify-center p-4 text-center">
        <MonitorOff className={large ? 'w-10 h-10 mb-2' : 'w-5 h-5 mb-1'} />
        <p className="text-xs font-medium">Thiết bị ngoại tuyến</p>
      </div>
    );
  }

  // Broadcasting state
  if (device.receivingBroadcast) {
    return (
      <div className="w-full h-full bg-blue-950 text-white flex flex-col items-center justify-center p-4 text-center">
        <Radio className={large ? 'w-10 h-10 text-cyan-400 mb-2' : 'w-5 h-5 text-cyan-400 mb-1'} />
        <p className="text-xs font-semibold">Đang nhận trình chiếu từ giáo viên</p>
      </div>
    );
  }

  // LIVE MODE: Never show fake screenshots! Show real WebRTC stream or explicit message.
  if (appMode === 'LIVE') {
    if (remoteStream) {
      return (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="w-full h-full object-contain bg-black"
        />
      );
    }
    return (
      <div className="w-full h-full bg-slate-100 dark:bg-slate-950 text-slate-500 dark:text-slate-400 flex flex-col items-center justify-center p-4 text-center">
        <MonitorOff className={large ? 'w-9 h-9 mb-2 text-slate-400' : 'w-5 h-5 mb-1 text-slate-400'} />
        <p className="text-xs font-medium">Laptop chưa chia sẻ màn hình.</p>
      </div>
    );
  }

  // DEMO MODE: Crisp simulated browser previews matching active website
  const p = device.demoPreviewType || 'aistudio';
  const palette: Record<string, { bar: string; bg: string; accent: string; title: string }> = {
    aistudio: { bar: 'bg-slate-900', bg: 'bg-slate-950 text-slate-200', accent: 'bg-blue-500', title: 'Google AI Studio · Vibe Coding' },
    scratch: { bar: 'bg-indigo-600', bg: 'bg-indigo-50 text-slate-800', accent: 'bg-amber-400', title: 'Scratch · Green World Project' },
    canva: { bar: 'bg-cyan-700', bg: 'bg-cyan-50 text-slate-800', accent: 'bg-violet-500', title: 'Canva · Poster Môi trường xanh' },
    github: { bar: 'bg-slate-900', bg: 'bg-slate-900 text-slate-200', accent: 'bg-emerald-500', title: 'GitHub · green-school-app' },
    google: { bar: 'bg-white border-b border-slate-200', bg: 'bg-white text-slate-700', accent: 'bg-blue-500', title: 'Google Search' },
    youtube: { bar: 'bg-rose-700', bg: 'bg-slate-900 text-white', accent: 'bg-rose-500', title: 'YouTube · Video cần xác minh' },
    poki: { bar: 'bg-amber-600', bg: 'bg-amber-950 text-amber-100', accent: 'bg-amber-400', title: 'Poki · Đề xuất giới hạn' },
    facebook: { bar: 'bg-blue-800', bg: 'bg-slate-100 text-slate-800', accent: 'bg-blue-600', title: 'Facebook · Mạng xã hội' },
    tiktok: { bar: 'bg-slate-950', bg: 'bg-slate-950 text-white', accent: 'bg-pink-500', title: 'TikTok · Giải trí' },
  };
  const theme = palette[p] || palette.aistudio;

  return (
    <div className={`w-full h-full ${theme.bg} flex flex-col overflow-hidden select-none`}>
      <div className={`h-4 ${theme.bar} px-2 flex items-center justify-between text-[9px] text-white/90`}>
        <span className="truncate font-mono">{device.currentDomain}</span>
        <span className="text-[8px] opacity-75">DEMO</span>
      </div>
      <div className="flex-1 p-2.5 flex flex-col justify-between">
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5">
            <span className={`w-2 h-2 rounded-sm ${theme.accent}`} />
            <span className={large ? 'text-xs font-semibold' : 'text-[10px] font-semibold truncate'}>
              {theme.title}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-1.5 opacity-75">
            <div className="h-6 rounded bg-current/10" />
            <div className="h-6 rounded bg-current/10 col-span-2" />
          </div>
        </div>
        <div className="space-y-1 opacity-60">
          <div className="h-1.5 w-3/4 rounded bg-current/20" />
          <div className="h-1.5 w-1/2 rounded bg-current/20" />
        </div>
      </div>
    </div>
  );
};
