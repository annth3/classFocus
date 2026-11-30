import React, { useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  Laptop,
  Maximize2,
  Plus,
  QrCode,
  RefreshCw,
  Server,
  ShieldCheck,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import type {
  AccessMode,
  AuthUser,
  Classroom,
  ClassroomSession,
  EnrolledDevice,
  LiveDevice,
  SystemHealth,
  UserRole,
} from '../../types';

// ==========================================
// 1. CREATE SESSION VIEW
// ==========================================
interface SessionSetupViewProps {
  classrooms: Classroom[];
  activeSession: ClassroomSession | null;
  onCreateSession: (payload: {
    classroomId: string;
    className: string;
    subject: string;
    topic: string;
    goal: string;
    durationMinutes: number;
    expectedDevices: number;
    mode: AccessMode;
  }) => Promise<void>;
  onCopySuccess: (msg: string) => void;
}

export const SessionSetupView: React.FC<SessionSetupViewProps> = ({
  classrooms,
  activeSession,
  onCreateSession,
  onCopySuccess,
}) => {
  const [classroomId, setClassroomId] = useState(classrooms[4]?.id || classrooms[0]?.id || '');
  const [className, setClassName] = useState('11A1');
  const [subject, setSubject] = useState('Coding');
  const [topic, setTopic] = useState('Vibe Coding – Green Environment');
  const [goal, setGoal] = useState('Học sinh sử dụng Google AI Studio và Scratch để thiết kế ứng dụng chủ đề môi trường.');
  const [durationMinutes, setDurationMinutes] = useState(45);
  const [expectedDevices, setExpectedDevices] = useState(30);
  const [mode, setMode] = useState<AccessMode>('RESTRICTED');
  const [creating, setCreating] = useState(false);
  const [fullscreenOpen, setFullscreenOpen] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      await onCreateSession({
        classroomId,
        className,
        subject,
        topic,
        goal,
        durationMinutes,
        expectedDevices,
        mode,
      });
    } finally {
      setCreating(false);
    }
  };

  const joinUrl = activeSession
    ? `${window.location.origin}/?join=${activeSession.code}`
    : '';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <form
        onSubmit={handleSubmit}
        className="lg:col-span-7 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4"
      >
        <h3 className="font-display text-base font-bold">Tạo phiên học trực tiếp (Create Session)</h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
          <label className="space-y-1">
            <span className="font-medium text-slate-700 dark:text-slate-300">Phòng học</span>
            <select
              value={classroomId}
              onChange={(e) => {
                const rm = classrooms.find((c) => c.id === e.target.value);
                setClassroomId(e.target.value);
                if (rm) {
                  setClassName(rm.name.replace('Lớp ', ''));
                  setExpectedDevices(rm.expectedLaptops);
                }
              }}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
            >
              {classrooms.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.code})
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="font-medium text-slate-700 dark:text-slate-300">Tên lớp</span>
            <input
              type="text"
              required
              value={className}
              onChange={(e) => setClassName(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
            />
          </label>

          <label className="space-y-1">
            <span className="font-medium text-slate-700 dark:text-slate-300">Môn học</span>
            <input
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
            />
          </label>

          <label className="space-y-1">
            <span className="font-medium text-slate-700 dark:text-slate-300">Thời lượng tiết học</span>
            <select
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
            >
              {[35, 45, 60, 90].map((m) => (
                <option key={m} value={m}>
                  {m} phút
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="block space-y-1 text-xs">
          <span className="font-medium text-slate-700 dark:text-slate-300">Chủ đề bài học</span>
          <input
            type="text"
            required
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
          />
        </label>

        <label className="block space-y-1 text-xs">
          <span className="font-medium text-slate-700 dark:text-slate-300">Mục tiêu sử dụng laptop</span>
          <textarea
            rows={2}
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
          />
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
          <label className="space-y-1">
            <span className="font-medium text-slate-700 dark:text-slate-300">Số laptop dự kiến</span>
            <input
              type="number"
              min={1}
              max={60}
              value={expectedDevices}
              onChange={(e) => setExpectedDevices(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
            />
          </label>

          <label className="space-y-1">
            <span className="font-medium text-slate-700 dark:text-slate-300">Chế độ truy cập ban đầu</span>
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value as AccessMode)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
            >
              <option value="FREE">Free Mode – Truy cập tự do</option>
              <option value="RESTRICTED">Restricted Mode – Chặn danh sách hạn chế</option>
              <option value="FOCUS">Focus Mode – Chỉ Allowlist</option>
              <option value="ASSESSMENT">Assessment Mode – Kiểm tra</option>
            </select>
          </label>
        </div>

        <button
          type="submit"
          disabled={creating}
          className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors"
        >
          {creating ? 'Đang tạo phiên...' : 'Tạo phiên học & Sinh mã QR'}
        </button>
      </form>

      {/* Active Session QR & Code Card */}
      <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-base font-bold flex items-center gap-2">
            <QrCode className="w-4 h-4 text-blue-600" />
            Thông tin kết nối phiên học
          </h3>
          {activeSession && (
            <button
              type="button"
              onClick={() => setFullscreenOpen(true)}
              className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Maximize2 className="w-3.5 h-3.5" /> Trình chiếu toàn màn hình
            </button>
          )}
        </div>

        {!activeSession ? (
          <p className="text-xs text-slate-500">
            Hãy tạo phiên học để sinh mã phiên 6 ký tự và mã QR cho học sinh.
          </p>
        ) : (
          <div className="space-y-4">
            <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 flex items-center justify-between">
              <div>
                <span className="text-xs text-slate-500 block">Mã phiên học</span>
                <strong className="font-mono text-2xl font-bold tracking-widest text-blue-600 dark:text-cyan-400">
                  {activeSession.code}
                </strong>
              </div>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(activeSession.code);
                  onCopySuccess(`Đã sao chép mã phiên ${activeSession.code}`);
                }}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Copy className="w-3.5 h-3.5" /> Sao chép
              </button>
            </div>

            <div className="flex justify-center p-4 bg-white rounded-xl border border-slate-200">
              <QRCodeSVG value={joinUrl} size={160} level="M" />
            </div>

            <div className="text-xs space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">Đường dẫn tham gia:</span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(joinUrl);
                    onCopySuccess('Đã sao chép đường dẫn tham gia phiên học.');
                  }}
                  className="text-blue-600 dark:text-cyan-400 font-semibold hover:underline"
                >
                  Sao chép link
                </button>
              </div>
              <p className="font-mono text-[11px] break-all bg-slate-50 dark:bg-slate-950 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800">
                {joinUrl}
              </p>
              <div className="flex justify-between text-slate-500 pt-1 tabular-nums">
                <span>Bắt đầu: {new Date(activeSession.startedAt).toLocaleTimeString('vi-VN')}</span>
                <span>Hết hạn: {new Date(activeSession.endsAt).toLocaleTimeString('vi-VN')}</span>
              </div>
            </div>

            <p className="text-[11px] text-slate-500 leading-relaxed border-t border-slate-200 dark:border-slate-800 pt-3">
              Lưu ý: Quét mã QR chỉ đưa học sinh vào cổng tham gia và phòng chờ duyệt. Thiết bị và Browser Extension vẫn cần được xác thực và cấp quyền riêng.
            </p>
          </div>
        )}
      </div>

      {/* Fullscreen Projection Modal for Classroom Projector */}
      {fullscreenOpen && activeSession && (
        <div className="fixed inset-0 z-50 bg-slate-950 text-white flex flex-col justify-between p-6 md:p-12">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-cyan-400 uppercase tracking-wider">
                ClassFocus V2.0 · Trình chiếu mã tham gia lớp học
              </p>
              <h2 className="font-display text-2xl md:text-3xl font-bold mt-1">
                {activeSession.className} · {activeSession.subject}: {activeSession.topic}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setFullscreenOpen(false)}
              className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200"
              aria-label="Đóng trình chiếu"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="max-w-4xl w-full mx-auto grid grid-cols-1 md:grid-cols-2 gap-8 items-center my-auto py-8">
            <div className="space-y-5">
              <div>
                <span className="text-sm text-slate-400 block mb-2">Mã phiên học (6 ký tự)</span>
                <div className="font-mono text-6xl md:text-7xl font-extrabold tracking-[0.2em] text-cyan-400">
                  {activeSession.code}
                </div>
              </div>
              <div className="space-y-1.5 text-sm text-slate-300">
                <p>Giáo viên: <strong className="text-white">{activeSession.teacherName}</strong></p>
                <p>Chế độ kiểm soát: <strong className="text-violet-400">{activeSession.mode}</strong></p>
                <p className="tabular-nums">
                  Hết hạn lúc: <strong className="text-white">{new Date(activeSession.endsAt).toLocaleTimeString('vi-VN')}</strong>
                </p>
              </div>
              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(activeSession.code);
                    onCopySuccess(`Đã sao chép mã phiên ${activeSession.code}`);
                  }}
                  className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-xs font-semibold inline-flex items-center gap-2"
                >
                  <Copy className="w-4 h-4" /> Sao chép mã phiên
                </button>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(joinUrl);
                    onCopySuccess('Đã sao chép đường dẫn tham gia.');
                  }}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold inline-flex items-center gap-2"
                >
                  <Copy className="w-4 h-4" /> Sao chép đường dẫn
                </button>
              </div>
            </div>

            <div className="flex flex-col items-center justify-center bg-white rounded-3xl p-8 text-slate-900">
              <QRCodeSVG value={joinUrl} size={260} level="M" />
              <p className="mt-4 font-mono text-xs text-slate-600 text-center break-all">{joinUrl}</p>
            </div>
          </div>

          <p className="text-xs text-slate-400 text-center">
            Học sinh mở trang ClassFocus → chọn &ldquo;Tôi là học sinh – Student&rdquo; → nhập Họ tên và Mã phiên {activeSession.code}.
          </p>
        </div>
      )}
    </div>
  );
};

// ==========================================
// 2. CLASSROOMS & DEVICE ENROLLMENT VIEW
// ==========================================
interface ClassroomsViewProps {
  classrooms: Classroom[];
  devices: EnrolledDevice[];
  onCreateRoom: (payload: { name: string; code: string; expectedLaptops: number }) => Promise<void>;
  onDeleteRoom: (id: string) => Promise<void>;
  onEnrollDevice: (payload: { deviceCode: string; classroomId: string; studentName?: string; browser: 'Chrome' | 'Edge' }) => Promise<void>;
  onDeleteDevice: (id: string) => Promise<void>;
}

export const ClassroomsView: React.FC<ClassroomsViewProps> = ({
  classrooms,
  devices,
  onCreateRoom,
  onDeleteRoom,
  onEnrollDevice,
  onDeleteDevice,
}) => {
  const [roomName, setRoomName] = useState('');
  const [roomCode, setRoomCode] = useState('');
  const [roomLaptops, setRoomLaptops] = useState(30);

  const [devCode, setDevCode] = useState('');
  const [devRoomId, setDevRoomId] = useState(classrooms[0]?.id || '');
  const [devStudent, setDevStudent] = useState('');
  const [devBrowser, setDevBrowser] = useState<'Chrome' | 'Edge'>('Chrome');

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Create Classroom */}
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await onCreateRoom({ name: roomName, code: roomCode, expectedLaptops: roomLaptops });
            setRoomName('');
            setRoomCode('');
          }}
          className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3 text-xs"
        >
          <h3 className="font-display text-sm font-bold">Thêm phòng học mới</h3>
          <div className="grid grid-cols-3 gap-2.5">
            <input
              type="text"
              required
              value={roomName}
              onChange={(e) => setRoomName(e.target.value)}
              placeholder="VD: Phòng STEM EP110"
              className="col-span-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
            />
            <input
              type="text"
              required
              value={roomCode}
              onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
              placeholder="Mã: EP110"
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono"
            />
          </div>
          <div className="flex items-center justify-between gap-3">
            <label className="flex items-center gap-2">
              <span>Số laptop:</span>
              <input
                type="number"
                min={1}
                max={60}
                value={roomLaptops}
                onChange={(e) => setRoomLaptops(Number(e.target.value))}
                className="w-20 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
              />
            </label>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" /> Thêm phòng học
            </button>
          </div>
        </form>

        {/* Enroll Device */}
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await onEnrollDevice({
              deviceCode: devCode,
              classroomId: devRoomId || classrooms[0]?.id || '',
              studentName: devStudent,
              browser: devBrowser,
            });
            setDevCode('');
            setDevStudent('');
          }}
          className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3 text-xs"
        >
          <h3 className="font-display text-sm font-bold">Đăng ký laptop vào phòng học</h3>
          <div className="grid grid-cols-2 gap-2.5">
            <input
              type="text"
              required
              value={devCode}
              onChange={(e) => setDevCode(e.target.value.toUpperCase())}
              placeholder="Mã thiết bị (VD: EP108-LT01)"
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono"
            />
            <select
              value={devRoomId}
              onChange={(e) => setDevRoomId(e.target.value)}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
            >
              {classrooms.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={devStudent}
              onChange={(e) => setDevStudent(e.target.value)}
              placeholder="Gán tên học sinh (tùy chọn)"
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
            />
            <select
              value={devBrowser}
              onChange={(e) => setDevBrowser(e.target.value as 'Chrome' | 'Edge')}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
            >
              <option value="Chrome">Google Chrome</option>
              <option value="Edge">Microsoft Edge</option>
            </select>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-blue-600 text-white font-semibold inline-flex items-center gap-1.5"
            >
              <Laptop className="w-3.5 h-3.5" /> Đăng ký thiết bị
            </button>
          </div>
        </form>
      </div>

      {/* Classroom Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {classrooms.map((rm) => {
          const roomDevices = devices.filter((d) => d.classroomId === rm.id);
          return (
            <div
              key={rm.id}
              className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3"
            >
              <div className="flex items-start justify-between">
                <div>
                  <span className="font-mono text-xs text-blue-600 dark:text-cyan-400 font-semibold">
                    {rm.code}
                  </span>
                  <h4 className="font-display text-sm font-bold">{rm.name}</h4>
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteRoom(rm.id)}
                  className="text-slate-400 hover:text-rose-600 p-1"
                  title="Xóa phòng học"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-xs text-slate-500 tabular-nums">
                Dự kiến: {rm.expectedLaptops} laptop · Đã đăng ký: {roomDevices.length}
              </p>
              {roomDevices.length > 0 && (
                <div className="space-y-1 pt-2 border-t border-slate-100 dark:border-slate-800 max-h-32 overflow-y-auto text-xs">
                  {roomDevices.map((d) => (
                    <div key={d.id} className="flex items-center justify-between">
                      <span className="font-mono">{d.deviceCode} {d.studentName ? `· ${d.studentName}` : ''}</span>
                      <button
                        type="button"
                        onClick={() => onDeleteDevice(d.id)}
                        className="text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

// ==========================================
// 3. DEVICE CONNECT, WIZARD, HEALTH & VEYON
// ==========================================
interface DeviceConnectViewProps {
  health: SystemHealth | null;
  liveDevices: LiveDevice[];
  onRefreshHealth: () => void;
  onConfigureConnector: (toolName: 'Veyon' | 'None', endpointUrl: string) => Promise<void>;
  onGoToCreateSession: () => void;
}

const WIZARD_STEPS = [
  { step: 1, title: 'Tạo phiên học', desc: 'Giáo viên tạo phiên học trên ClassFocus để sinh mã phiên 6 ký tự và QR Code.' },
  { step: 2, title: 'Cài Browser Extension', desc: 'Tải ClassFocus Student Connect (Manifest V3), giải nén và Load unpacked trên Chrome/Edge.' },
  { step: 3, title: 'Đăng ký laptop', desc: 'Nhập mã thiết bị (VD: LAPTOP-01) và phòng học để xác thực quyền quản lý.' },
  { step: 4, title: 'Tham gia phiên học', desc: 'Học sinh nhập mã phiên trong Extension Popup hoặc mở cổng học sinh qua QR Code.' },
  { step: 5, title: 'Kiểm tra kết nối', desc: 'Xác nhận trạng thái Online, Policy Sync, Website Monitoring và Notifications trên Dashboard.' },
  { step: 6, title: 'Kiểm tra quản lý website', desc: 'Thử mở website học tập, áp dụng Allowlist/Blocklist, bật Focus Mode và gỡ chính sách.' },
  { step: 7, title: 'Kết nối quản lý màn hình', desc: 'Học sinh nhấn "Chia sẻ màn hình" (WebRTC) hoặc kết nối Device Connector (Veyon) nội bộ.' },
  { step: 8, title: 'Hoàn tất & Kiểm thử', desc: 'Kiểm tra lệnh kết thúc phiên học gỡ bỏ toàn bộ quy tắc tạm thời.' },
];

export const DeviceConnectView: React.FC<DeviceConnectViewProps> = ({
  health,
  liveDevices,
  onRefreshHealth,
  onConfigureConnector,
  onGoToCreateSession,
}) => {
  const [veyonUrl, setVeyonUrl] = useState(health?.connector.endpointUrl || '');
  const [savingConnector, setSavingConnector] = useState(false);
  const [activeStep, setActiveStep] = useState(1);

  return (
    <div className="space-y-5">
      {/* System Health Dashboard (Live Mode) */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-sm font-bold flex items-center gap-2">
            <Server className="w-4 h-4 text-blue-600" />
            Trạng thái hệ thống thực tế (System Health)
          </h3>
          <button
            type="button"
            onClick={onRefreshHealth}
            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Kiểm tra hệ thống
          </button>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
          {[
            ['Backend Status', health?.backendStatus || 'Disconnected'],
            ['Database Status', health?.databaseStatus || 'Disconnected'],
            ['Gemini API Status', health?.geminiStatus || 'Not Configured'],
            ['Browser Extension', health?.extensionStatus || 'Disconnected'],
            ['Device Connector', health?.connectorStatus || 'Not Configured'],
            ['WebRTC Signaling', health?.webrtcStatus || 'Disconnected'],
            ['Connected Devices', String(health?.connectedDevices ?? 0)],
            ['Active Sessions', String(health?.activeSessions ?? 0)],
          ].map(([label, val]) => (
            <div key={label} className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 p-3">
              <span className="text-slate-500 block">{label}</span>
              <strong
                className={`text-sm font-bold tabular-nums ${
                  val === 'Connected'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : val === 'Not Configured' || val === 'Disconnected'
                    ? 'text-amber-600 dark:text-amber-400'
                    : val === 'Error'
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-slate-900 dark:text-white'
                }`}
              >
                {val}
              </strong>
            </div>
          ))}
        </div>
      </div>

      {/* Browser Extension Download & Connection Wizard */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-display text-sm font-bold">Connection Setup Wizard (8 bước)</h3>
            <a
              href="/api/extension/download"
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" /> Tải Browser Extension (.zip)
            </a>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {WIZARD_STEPS.map((w) => (
              <button
                key={w.step}
                type="button"
                onClick={() => setActiveStep(w.step)}
                className={`p-3.5 rounded-xl border text-left transition-colors ${
                  activeStep === w.step
                    ? 'border-blue-500 bg-blue-50/60 dark:bg-blue-950/30'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                }`}
              >
                <span className="font-mono text-[11px] font-bold text-blue-600 dark:text-cyan-400">
                  Bước {w.step}
                </span>
                <p className="text-xs font-bold mt-0.5">{w.title}</p>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">{w.desc}</p>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
            <span className="text-slate-500">
              Địa chỉ máy chủ cho Extension: <strong className="font-mono">{window.location.origin}</strong>
            </span>
            <button
              type="button"
              onClick={onGoToCreateSession}
              className="text-blue-600 dark:text-cyan-400 font-semibold hover:underline"
            >
              Mở trang Tạo phiên học →
            </button>
          </div>
        </div>

        {/* Device Connector Integration Center */}
        <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold flex items-center gap-2">
              <Wrench className="w-4 h-4 text-slate-600 dark:text-slate-300" />
              Device Connector (Veyon Adapter)
            </h3>
            <span className="text-xs font-semibold text-amber-600 dark:text-amber-400">
              {health?.connector.status || 'Not Configured'}
            </span>
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {health?.connector.notes} Không mở dịch vụ quản lý thiết bị trực tiếp ra Internet; chỉ kết nối trong mạng LAN nội bộ hoặc tunnel được phê duyệt.
          </p>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSavingConnector(true);
              try {
                await onConfigureConnector(veyonUrl.trim() ? 'Veyon' : 'None', veyonUrl.trim());
              } finally {
                setSavingConnector(false);
              }
            }}
            className="space-y-2.5 text-xs"
          >
            <input
              type="url"
              value={veyonUrl}
              onChange={(e) => setVeyonUrl(e.target.value)}
              placeholder="http://192.168.1.10:8443 (Endpoint Veyon nội bộ)"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono"
            />
            <button
              type="submit"
              disabled={savingConnector}
              className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-blue-600 text-white font-semibold"
            >
              {savingConnector ? 'Đang kiểm tra kết nối...' : 'Lưu & Kiểm tra Device Connector'}
            </button>
          </form>

          {/* Capability Matrix */}
          <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
            <p className="font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Capability Matrix (Khả năng thực tế):
            </p>
            {[
              ['Screen View (WebRTC)', liveDevices.some((d) => d.screenSharing) ? 'Available' : 'Permission Required'],
              ['Browser Control (Extension MV3)', health?.extensionStatus === 'Connected' ? 'Available' : 'Permission Required'],
              ['Send Message / Quick Launch', 'Available'],
              ['Teacher Broadcast (WebRTC)', 'Available'],
              ['OS Screen Lock / Unlock (Veyon)', health?.connectorStatus === 'Connected' ? 'Available' : 'Not Configured'],
              ['Remote Assistance (Veyon)', health?.connectorStatus === 'Connected' ? 'Available' : 'Not Configured'],
            ].map(([cap, st]) => (
              <div key={cap} className="flex items-center justify-between py-1">
                <span className="text-slate-600 dark:text-slate-400">{cap}</span>
                <span
                  className={`font-semibold ${
                    st === 'Available'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {st}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

// ==========================================
// 4. SETTINGS, SECURITY & ADMIN VIEW
// ==========================================
interface SettingsAndSecurityViewProps {
  currentUser: AuthUser;
  authToken: string | null;
}

export const SettingsAndSecurityView: React.FC<SettingsAndSecurityViewProps> = ({
  currentUser,
  authToken,
}) => {
  const [auditLogs, setAuditLogs] = useState<Array<{ id: string; actorName: string; actorRole: string; action: string; target: string; details: string; timestamp: number }>>([]);
  const [users, setUsers] = useState<Array<{ id: string; email: string; name: string; role: UserRole }>>([]);
  const [loaded, setLoaded] = useState(false);

  const loadSecurityData = async () => {
    if (!authToken) return;
    try {
      const aRes = await fetch('/api/audit-logs', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (aRes.ok) {
        const d = await aRes.json();
        setAuditLogs(d.auditLogs || []);
      }
      if (currentUser.role === 'ADMIN') {
        const uRes = await fetch('/api/users', {
          headers: { Authorization: `Bearer ${authToken}` },
        });
        if (uRes.ok) {
          const d = await uRes.json();
          setUsers(d.users || []);
        }
      }
      setLoaded(true);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
          <h3 className="font-display text-sm font-bold flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            Nguyên tắc Bảo mật & Quyền riêng tư
          </h3>
          <ul className="text-xs text-slate-600 dark:text-slate-300 space-y-1.5 list-disc pl-5 leading-relaxed">
            <li>Chỉ quản lý laptop đã đăng ký trong thời gian phiên học diễn ra.</li>
            <li>Không ghi phím, không đọc mật khẩu, tin nhắn, biểu mẫu hoặc email cá nhân.</li>
            <li>Không tự động bật camera/micro; không lưu ảnh màn hình mặc định.</li>
            <li>Không gửi ảnh màn hình học sinh tới Gemini AI; không tự động xử phạt.</li>
            <li>Tự động gỡ bỏ quy tắc tạm thời khi mất mạng lâu, hết giờ hoặc kết thúc phiên.</li>
          </ul>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
          <h3 className="font-display text-sm font-bold">Giới hạn kỹ thuật của Browser Extension</h3>
          <ul className="text-xs text-slate-600 dark:text-slate-300 space-y-1.5 list-disc pl-5 leading-relaxed">
            <li>Extension chỉ quản lý trình duyệt Chrome/Edge đã cài đặt và cấp quyền.</li>
            <li>Không tự khóa toàn bộ hệ điều hành Windows/macOS (cần Veyon hoặc MDM).</li>
            <li>Không quản lý được các ứng dụng desktop ngoài trình duyệt hoặc trình duyệt khác chưa cài chính sách IT.</li>
            <li>Hỗ trợ cơ chế Service Worker heartbeat & phục hồi kết nối khi khởi động lại trình duyệt.</li>
          </ul>
        </div>
      </div>

      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-sm font-bold">Nhật ký hệ thống (Audit Logs) & Phân quyền</h3>
          <button
            type="button"
            onClick={loadSecurityData}
            className="px-3.5 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold"
          >
            {loaded ? 'Làm mới nhật ký' : 'Tải nhật ký bảo mật'}
          </button>
        </div>

        {currentUser.role === 'ADMIN' && users.length > 0 && (
          <div className="space-y-2 border-b border-slate-200 dark:border-slate-800 pb-4">
            <p className="text-xs font-semibold">Quản lý tài khoản & Phân quyền (Chỉ Admin):</p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
              {users.map((u) => (
                <div key={u.id} className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <span>{u.name} ({u.email})</span>
                  <span className="font-mono font-bold text-blue-600">{u.role}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {auditLogs.length === 0 ? (
          <p className="text-xs text-slate-400">
            Nhấn &ldquo;Tải nhật ký bảo mật&rdquo; để xem các thao tác đã ghi nhận trên máy chủ.
          </p>
        ) : (
          <div className="max-h-64 overflow-y-auto space-y-1.5 text-xs">
            {auditLogs.map((log) => (
              <div key={log.id} className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/70 dark:border-slate-800">
                <div>
                  <span className="font-mono font-semibold text-blue-600 dark:text-cyan-400">{log.action}</span>
                  <span className="text-slate-500"> · {log.actorName} ({log.actorRole}) → {log.target}</span>
                  <p className="text-[11px] text-slate-500">{log.details}</p>
                </div>
                <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                  {new Date(log.timestamp).toLocaleTimeString('vi-VN')}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
