import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  BookOpen,
  Building2,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Globe,
  Laptop,
  LayoutDashboard,
  Lock,
  LogOut,
  MessageSquare,
  Monitor,
  Moon,
  PlusCircle,
  Power,
  Radio,
  Settings,
  Shield,
  Sliders,
  Sparkles,
  Sun,
  Unlock,
  UserCheck,
  Users,
  UserX,
  X,
} from 'lucide-react';
import { syncSessionToFirestore, updateSessionInFirestore } from '../lib/firebase';
import {
  createDemoDevices,
  createDemoEvents,
  createDemoSession,
  DEMO_ACCESS_REQUESTS,
  DEMO_AI_INSIGHTS,
  DEMO_INITIAL_COMMANDS,
  DEMO_INITIAL_REPORT,
} from '../data/demoData';
import type {
  AccessMode,
  AccessRequest,
  AIInsightAlert,
  AppMode,
  AuthUser,
  Classroom,
  ClassroomSession,
  DeviceCommand,
  EnrolledDevice,
  ImpactMeasurement,
  LiveDevice,
  SessionReport,
  SystemHealth,
  TestResultRecord,
  WebsiteEvent,
} from '../types';
import { ClassFocusLogo } from './ClassFocusLogo';
import {
  ClassroomsView,
  DeviceConnectView,
  SessionSetupView,
  SettingsAndSecurityView,
} from './teacher/ManagementViews';
import { ReportsAndImpactView } from './teacher/ReportsAndImpactView';
import { SmartAIView } from './teacher/SmartAIView';
import { SmartControlView } from './teacher/SmartControlView';
import { SmartMonitorView } from './teacher/SmartMonitorView';
import { SmartWebView } from './teacher/SmartWebView';

type SidebarSection =
  | 'overview'
  | 'session'
  | 'monitor'
  | 'web'
  | 'control'
  | 'ai'
  | 'reports'
  | 'classrooms'
  | 'connect'
  | 'settings';

interface TeacherCommandCenterProps {
  user: AuthUser;
  authToken: string | null;
  initialMode: AppMode;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onLogout: () => void;
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
};

export const TeacherCommandCenter: React.FC<TeacherCommandCenterProps> = ({
  user,
  authToken,
  initialMode,
  darkMode,
  onToggleDarkMode,
  onLogout,
}) => {
  const [appMode, setAppMode] = useState<AppMode>(initialMode);
  const [section, setSection] = useState<SidebarSection>('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [rightPanelOpen, setRightPanelOpen] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  // Demo Mode State (completely isolated from Live Mode)
  const [demoSession, setDemoSession] = useState<ClassroomSession>(() => createDemoSession());
  const [demoDevices, setDemoDevices] = useState<LiveDevice[]>(() => createDemoDevices());
  const [demoEvents, setDemoEvents] = useState<WebsiteEvent[]>(() => createDemoEvents(createDemoDevices()));
  const [demoRequests, setDemoRequests] = useState<AccessRequest[]>(DEMO_ACCESS_REQUESTS);
  const [demoCommands, setDemoCommands] = useState<DeviceCommand[]>(DEMO_INITIAL_COMMANDS);
  const [demoInsights, setDemoInsights] = useState<AIInsightAlert[]>(DEMO_AI_INSIGHTS);
  const [demoReports, setDemoReports] = useState<SessionReport[]>([DEMO_INITIAL_REPORT]);

  // Live Mode State (strictly real backend/WebSocket data)
  const [liveSession, setLiveSession] = useState<ClassroomSession | null>(null);
  const [liveDevices, setLiveDevices] = useState<LiveDevice[]>([]);
  const [liveEvents, setLiveEvents] = useState<WebsiteEvent[]>([]);
  const [liveRequests, setLiveRequests] = useState<AccessRequest[]>([]);
  const [liveCommands, setLiveCommands] = useState<DeviceCommand[]>([]);
  const [liveReports, setLiveReports] = useState<SessionReport[]>([]);
  const [wsConnected, setWsConnected] = useState(false);

  // Shared Backend Management Data
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [enrolledDevices, setEnrolledDevices] = useState<EnrolledDevice[]>([]);
  const [impacts, setImpacts] = useState<ImpactMeasurement[]>([]);
  const [testResults, setTestResults] = useState<TestResultRecord[]>([]);
  const [health, setHealth] = useState<SystemHealth | null>(null);

  // Selection & Quick Modals
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [nowTick, setNowTick] = useState(Date.now());
  const [promptModal, setPromptModal] = useState<
    | null
    | { type: 'MESSAGE'; target: string[] | 'ALL'; initialValue: string }
    | { type: 'URL'; target: string[] | 'ALL'; initialValue: string }
  >(null);
  const [modalInput, setModalInput] = useState('');

  // WebRTC state for Live Mode
  const wsRef = useRef<WebSocket | null>(null);
  const incomingPcsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const broadcastPcsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const broadcastStreamRef = useRef<MediaStream | null>(null);
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 3500);
  };

  // Timer tick every second for elapsed/remaining clocks and Demo lock auto-unlock
  useEffect(() => {
    const t = setInterval(() => {
      const now = Date.now();
      setNowTick(now);
      setDemoDevices((prev) =>
        prev.map((d) =>
          d.locked && d.lockExpiresAt && now > d.lockExpiresAt
            ? { ...d, locked: false, lockExpiresAt: undefined, status: d.online ? 'Online' : 'Offline' }
            : d
        )
      );
    }, 1000);
    return () => clearInterval(t);
  }, []);

  // Load initial backend data (classrooms, active live sessions, reports, health, impacts, tests)
  const fetchBackendData = async () => {
    try {
      const headers: Record<string, string> = authToken ? { Authorization: `Bearer ${authToken}` } : {};
      const [hRes, cRes, sRes, rRes, iRes, tRes] = await Promise.all([
        fetch('/api/health'),
        authToken ? fetch('/api/classrooms', { headers }) : Promise.resolve(null),
        authToken ? fetch('/api/sessions', { headers }) : Promise.resolve(null),
        authToken ? fetch('/api/reports', { headers }) : Promise.resolve(null),
        authToken ? fetch('/api/impact', { headers }) : Promise.resolve(null),
        authToken ? fetch('/api/tests', { headers }) : Promise.resolve(null),
      ]);
      if (hRes.ok) setHealth(await hRes.json());
      if (cRes?.ok) {
        const cd = await cRes.json();
        setClassrooms(cd.classrooms || []);
        setEnrolledDevices(cd.devices || []);
      }
      if (sRes?.ok) {
        const sd = await sRes.json();
        const active = (sd.sessions || []).find((s: ClassroomSession) => s.status === 'ACTIVE') || null;
        setLiveSession(active);
      }
      if (rRes?.ok) {
        const rd = await rRes.json();
        setLiveReports(rd.reports || []);
      }
      if (iRes?.ok) {
        const id = await iRes.json();
        setImpacts(id.measurements || []);
      }
      if (tRes?.ok) {
        const td = await tRes.json();
        setTestResults(td.testResults || []);
      }
    } catch {
      // ignore transient network errors
    }
  };

  useEffect(() => {
    fetchBackendData();
  }, [authToken]);

  // Connect WebSocket for Live Mode when there is an active Live Session
  useEffect(() => {
    if (appMode !== 'LIVE' || !liveSession || !authToken) {
      wsRef.current?.close();
      wsRef.current = null;
      setWsConnected(false);
      return;
    }

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
    wsRef.current = ws;

    ws.onopen = () => {
      setWsConnected(true);
      ws.send(
        JSON.stringify({
          type: 'teacher:subscribe',
          payload: { token: authToken, sessionCode: liveSession.code },
        })
      );
    };

    ws.onclose = () => setWsConnected(false);

    ws.onmessage = async (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === 'session:sync') {
          if (msg.payload.session) setLiveSession(msg.payload.session);
          setLiveDevices(msg.payload.devices || []);
          setLiveRequests(msg.payload.accessRequests || []);
          setLiveCommands(msg.payload.commands || []);
          setLiveEvents(msg.payload.events || []);
        } else if (msg.type === 'session:updated') {
          const updated: ClassroomSession = msg.payload;
          setLiveSession(updated.status === 'ENDED' ? null : updated);
          if (updated.status === 'ENDED') {
            setLiveDevices([]);
            fetchBackendData();
            showToast('Phiên học đã kết thúc và tự động gỡ bỏ giới hạn tạm thời.');
          }
        } else if (msg.type === 'device:update') {
          const dev: LiveDevice = msg.payload;
          setLiveDevices((prev) => {
            const exists = prev.some((d) => d.deviceId === dev.deviceId);
            return exists ? prev.map((d) => (d.deviceId === dev.deviceId ? dev : d)) : [...prev, dev];
          });
          if (!dev.screenSharing) {
            setRemoteStreams((prev) => {
              const next = { ...prev };
              delete next[dev.deviceId];
              return next;
            });
          }
        } else if (msg.type === 'website:event') {
          setLiveEvents((prev) => [msg.payload, ...prev].slice(0, 120));
        } else if (msg.type === 'access-request:new' || msg.type === 'access-request:update') {
          const reqItem: AccessRequest = msg.payload;
          setLiveRequests((prev) => {
            const exists = prev.some((r) => r.id === reqItem.id);
            return exists ? prev.map((r) => (r.id === reqItem.id ? reqItem : r)) : [reqItem, ...prev];
          });
        } else if (msg.type === 'command:update') {
          const cmd: DeviceCommand = msg.payload;
          setLiveCommands((prev) => {
            const exists = prev.some((c) => c.id === cmd.id);
            return exists ? prev.map((c) => (c.id === cmd.id ? cmd : c)) : [cmd, ...prev];
          });
        } else if (msg.type === 'webrtc:offer' && msg.payload.deviceId) {
          const devId: string = msg.payload.deviceId;
          incomingPcsRef.current.get(devId)?.close();
          const pc = new RTCPeerConnection(RTC_CONFIG);
          incomingPcsRef.current.set(devId, pc);
          pc.ontrack = (evt) => {
            if (evt.streams[0]) {
              setRemoteStreams((prev) => ({ ...prev, [devId]: evt.streams[0] }));
            }
          };
          pc.onicecandidate = (evt) => {
            if (evt.candidate) {
              ws.send(
                JSON.stringify({
                  type: 'webrtc:ice',
                  payload: { targetDeviceId: devId, candidate: evt.candidate },
                })
              );
            }
          };
          await pc.setRemoteDescription(new RTCSessionDescription(msg.payload.offer));
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          ws.send(JSON.stringify({ type: 'webrtc:answer', payload: { targetDeviceId: devId, answer } }));
        } else if (msg.type === 'webrtc:ice' && msg.payload.deviceId && msg.payload.candidate) {
          const pc = incomingPcsRef.current.get(msg.payload.deviceId);
          await pc?.addIceCandidate(new RTCIceCandidate(msg.payload.candidate));
        } else if (msg.type === 'webrtc:broadcast-answer' && msg.payload.deviceId) {
          const pc = broadcastPcsRef.current.get(msg.payload.deviceId);
          await pc?.setRemoteDescription(new RTCSessionDescription(msg.payload.answer));
        } else if (msg.type === 'webrtc:broadcast-ice' && msg.payload.deviceId && msg.payload.candidate) {
          const pc = broadcastPcsRef.current.get(msg.payload.deviceId);
          await pc?.addIceCandidate(new RTCIceCandidate(msg.payload.candidate));
        }
      } catch {
        // ignore
      }
    };

    return () => {
      ws.close();
      incomingPcsRef.current.forEach((pc) => pc.close());
      incomingPcsRef.current.clear();
    };
  }, [appMode, liveSession?.code, authToken]);

  // Active Mode Accessors (Teacher Command Center shows APPROVED devices; PENDING_APPROVAL stays in Waiting Room)
  const session = appMode === 'DEMO' ? demoSession : liveSession;
  const approvedLiveDevices = useMemo(
    () => liveDevices.filter((d) => !d.approvalStatus || d.approvalStatus === 'APPROVED'),
    [liveDevices]
  );
  const waitingDevices = useMemo(
    () => (appMode === 'LIVE' ? liveDevices.filter((d) => d.approvalStatus === 'PENDING_APPROVAL') : []),
    [appMode, liveDevices]
  );
  const devices = appMode === 'DEMO' ? demoDevices : approvedLiveDevices;
  const events = appMode === 'DEMO' ? demoEvents : liveEvents;
  const accessRequests = appMode === 'DEMO' ? demoRequests : liveRequests;
  const commands = appMode === 'DEMO' ? demoCommands : liveCommands;
  const reports = appMode === 'DEMO' ? demoReports : liveReports;

  // Live Insights (computed dynamically in Live Mode from real events/devices)
  const insights: AIInsightAlert[] = useMemo(() => {
    if (appMode === 'DEMO') return demoInsights;
    const list: AIInsightAlert[] = [];
    if (waitingDevices.length > 0) {
      list.push({
        id: 'live-ins-waiting',
        severity: 'info',
        title: `${waitingDevices.length} học sinh đang chờ duyệt trong Phòng chờ`,
        timestamp: Date.now(),
        relatedDevices: waitingDevices.map((d) => d.deviceCode),
        description: waitingDevices.map((d) => `${d.studentName || d.deviceCode} (${d.deviceCode})`).join(', '),
        suggestedAction: 'Chấp nhận trong bảng Phòng chờ để cấp quyền vào lớp.',
      });
    }
    const reviewDevs = approvedLiveDevices.filter((d) => d.status === 'Needs Review');
    if (reviewDevs.length > 0) {
      list.push({
        id: 'live-ins-review',
        severity: 'warning',
        title: `${reviewDevs.length} laptop đang truy cập tên miền cần xác minh`,
        timestamp: Date.now(),
        relatedDevices: reviewDevs.map((d) => d.deviceCode),
        description: `Tên miền: ${Array.from(new Set(reviewDevs.map((d) => d.currentDomain))).join(', ')}`,
        suggestedAction: 'Xem xét trong Smart Web hoặc gửi lời nhắc.',
      });
    }
    const pendingReqs = liveRequests.filter((r) => r.status === 'Pending');
    if (pendingReqs.length > 0) {
      list.push({
        id: 'live-ins-reqs',
        severity: 'info',
        title: `Có ${pendingReqs.length} yêu cầu mở website đang chờ duyệt`,
        timestamp: Date.now(),
        relatedDevices: pendingReqs.map((r) => r.deviceCode),
        description: pendingReqs.map((r) => `${r.deviceCode}: ${r.domain}`).join('; '),
        suggestedAction: 'Phê duyệt hoặc từ chối trực tiếp bên dưới.',
      });
    }
    const offlineDevs = approvedLiveDevices.filter((d) => !d.online);
    if (offlineDevs.length > 0) {
      list.push({
        id: 'live-ins-offline',
        severity: 'alert',
        title: `${offlineDevs.length} laptop vừa mất kết nối`,
        timestamp: Date.now(),
        relatedDevices: offlineDevs.map((d) => d.deviceCode),
        description: `Thiết bị: ${offlineDevs.map((d) => d.deviceCode).join(', ')}`,
        suggestedAction: 'Kiểm tra kết nối mạng hoặc trình duyệt học sinh.',
      });
    }
    return list;
  }, [appMode, demoInsights, approvedLiveDevices, waitingDevices, liveRequests]);

  // 8 Overview KPIs
  const kpis = useMemo(() => {
    const total = devices.length;
    const online = devices.filter((d) => d.online).length;
    const offline = devices.filter((d) => !d.online).length;
    const locked = devices.filter((d) => d.locked).length;
    const broadcastingCount = devices.filter((d) => d.receivingBroadcast).length;
    const allowedSites = session?.policy.allowlist.length || 0;
    const needsReviewCount = devices.filter((d) => d.status === 'Needs Review').length;
    const blockedAttempts = events.filter((e) => e.status === 'Blocked').length;
    return {
      total,
      online,
      offline,
      locked,
      broadcastingCount,
      allowedSites,
      needsReviewCount,
      blockedAttempts,
    };
  }, [devices, events, session]);

  const elapsedMins = session ? Math.max(0, Math.floor((nowTick - session.startedAt) / 60000)) : 0;
  const remainingMins = session ? Math.max(0, Math.ceil((session.endsAt - nowTick) / 60000)) : 0;

  // ==========================================
  // UNIFIED ACTION HANDLERS (DEMO vs LIVE)
  // ==========================================
  const handleApplyPolicy = async (next: {
    mode: AccessMode;
    allowlist: string[];
    blocklist: string[];
    name?: string;
  }) => {
    if (appMode === 'DEMO') {
      setDemoSession((prev) => ({
        ...prev,
        mode: next.mode,
        policy: {
          ...prev.policy,
          mode: next.mode,
          allowlist: next.allowlist,
          blocklist: next.blocklist,
          name: next.name || prev.policy.name,
          version: prev.policy.version + 1,
          active: next.mode !== 'FREE',
          updatedAt: Date.now(),
        },
      }));
      setDemoDevices((prev) =>
        prev.map((d) =>
          !d.online || d.locked
            ? d
            : {
                ...d,
                policyVersion: (demoSession.policy.version || 1) + 1,
                status: next.mode === 'FOCUS' || next.mode === 'ASSESSMENT' ? 'Focus Mode' : d.status === 'Focus Mode' ? 'Online' : d.status,
              }
        )
      );
      showToast(`Đã áp dụng chế độ ${next.mode} trong Demo Mode.`);
      return;
    }

    if (!liveSession || !authToken) {
      showToast('Vui lòng tạo phiên học trước khi áp dụng chính sách.');
      return;
    }
    const res = await fetch(`/api/sessions/${liveSession.code}/policy`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify(next),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Lỗi cập nhật chính sách.');
      return;
    }
    setLiveSession(data.session);
    updateSessionInFirestore(liveSession.code, {
      mode: next.mode,
      allowlist: next.allowlist,
      blocklist: next.blocklist,
    }).catch(() => {});
    showToast(`Đã đồng bộ chính sách ${next.mode} tới các thiết bị.`);
  };

  // Waiting Room Handlers
  const handleApproveWaiting = async (deviceId: string) => {
    if (!liveSession || !authToken) return;
    const res = await fetch(`/api/sessions/${liveSession.code}/waiting/${deviceId}/approve`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Không thể chấp nhận học sinh.');
      return;
    }
    setLiveDevices((prev) => prev.map((d) => (d.deviceId === deviceId ? data.device : d)));
    showToast(`Đã chấp nhận ${data.device.studentName || data.device.deviceCode} vào lớp.`);
  };

  const handleApproveAllWaiting = async () => {
    if (!liveSession || !authToken) return;
    const res = await fetch(`/api/sessions/${liveSession.code}/waiting/approve-all`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Không thể chấp nhận hàng loạt.');
      return;
    }
    showToast(`Đã chấp nhận ${data.approvedCount} thiết bị hợp lệ vào lớp.`);
  };

  const handleRejectWaiting = async (deviceId: string) => {
    if (!liveSession || !authToken) return;
    const res = await fetch(`/api/sessions/${liveSession.code}/waiting/${deviceId}/reject`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Không thể từ chối yêu cầu.');
      return;
    }
    setLiveDevices((prev) => prev.map((d) => (d.deviceId === deviceId ? data.device : d)));
    showToast('Đã từ chối yêu cầu tham gia.');
  };

  const handleToggleAdmissionLock = async () => {
    if (!liveSession || !authToken) return;
    const nextLocked = !liveSession.admissionLocked;
    const res = await fetch(`/api/sessions/${liveSession.code}/admission-lock`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ locked: nextLocked }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Không thể thay đổi khóa phòng chờ.');
      return;
    }
    setLiveSession(data.session);
    updateSessionInFirestore(liveSession.code, { admissionLocked: nextLocked }).catch(() => {});
    showToast(nextLocked ? 'Đã khóa tiếp nhận thành viên mới.' : 'Đã mở lại tiếp nhận thành viên mới.');
  };

  const dispatchCommand = async (
    commandType: string,
    target: string[] | 'ALL',
    payload: Record<string, unknown> = {}
  ) => {
    if (appMode === 'DEMO') {
      const targetDevs =
        target === 'ALL'
          ? demoDevices.filter((d) => d.online)
          : demoDevices.filter((d) => target.includes(d.deviceId));
      const now = Date.now();
      const targetLabel =
        target === 'ALL' ? `Toàn lớp (${targetDevs.length} máy)` : targetDevs.map((d) => d.deviceCode).join(', ');

      if (commandType === 'LOCK_SCREEN') {
        const mins = Number(payload.durationMinutes) || 3;
        setDemoDevices((prev) =>
          prev.map((d) =>
            targetDevs.some((t) => t.deviceId === d.deviceId)
              ? { ...d, locked: true, lockExpiresAt: now + mins * 60000, status: 'Locked' }
              : d
          )
        );
      } else if (commandType === 'UNLOCK_SCREEN') {
        setDemoDevices((prev) =>
          prev.map((d) =>
            target === 'ALL' || target.includes(d.deviceId)
              ? { ...d, locked: false, lockExpiresAt: undefined, status: d.online ? 'Online' : 'Offline' }
              : d
          )
        );
      } else if (commandType === 'START_BROADCAST') {
        setDemoSession((prev) => ({ ...prev, broadcasting: true }));
        setDemoDevices((prev) =>
          prev.map((d) => (d.online ? { ...d, receivingBroadcast: true, status: 'Broadcasting' } : d))
        );
      } else if (commandType === 'STOP_BROADCAST') {
        setDemoSession((prev) => ({ ...prev, broadcasting: false }));
        setDemoDevices((prev) =>
          prev.map((d) =>
            d.online ? { ...d, receivingBroadcast: false, status: d.locked ? 'Locked' : 'Online' } : d
          )
        );
      }

      setDemoCommands((prev) => [
        {
          id: `demo-cmd-${now}`,
          teacherId: user.id,
          sessionId: demoSession.id,
          targetDeviceId: Array.isArray(target) ? target.join(',') : 'ALL',
          targetDeviceCode: targetLabel || '0 thiết bị',
          commandType,
          payload,
          status: 'Executed',
          createdAt: now,
          expiresAt: now + 60000,
          executionResult: `Mô phỏng thực thi thành công trên ${targetDevs.length} thiết bị`,
        },
        ...prev,
      ]);
      showToast(`Đã gửi lệnh ${commandType} tới ${targetLabel}.`);
      return;
    }

    if (!liveSession || !authToken) {
      showToast('Chưa có phiên học trực tiếp đang hoạt động.');
      return;
    }

    const res = await fetch('/api/commands', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        sessionCode: liveSession.code,
        targetDeviceIds: target,
        commandType,
        payload: { ...payload, browserOverlayOnly: true },
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Không thể gửi lệnh điều phối.');
      return;
    }
    showToast(`Đã phát hành ${data.commands?.length || 0} lệnh ${commandType}.`);
  };

  const handleStartBroadcast = async () => {
    if (appMode === 'DEMO') {
      await dispatchCommand('START_BROADCAST', 'ALL');
      return;
    }
    if (!liveSession) return;
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      broadcastStreamRef.current = stream;
      stream.getTracks()[0].onended = () => handleStopBroadcast();

      await dispatchCommand('START_BROADCAST', 'ALL');
      for (const dev of liveDevices.filter((d) => d.online)) {
        const pc = new RTCPeerConnection(RTC_CONFIG);
        broadcastPcsRef.current.set(dev.deviceId, pc);
        stream.getTracks().forEach((t) => pc.addTrack(t, stream));
        pc.onicecandidate = (evt) => {
          if (evt.candidate) {
            wsRef.current?.send(
              JSON.stringify({
                type: 'webrtc:broadcast-ice',
                payload: { targetDeviceId: dev.deviceId, candidate: evt.candidate },
              })
            );
          }
        };
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        wsRef.current?.send(
          JSON.stringify({
            type: 'webrtc:broadcast-offer',
            payload: { targetDeviceId: dev.deviceId, offer },
          })
        );
      }
      showToast('Đang trình chiếu màn hình giáo viên qua WebRTC.');
    } catch {
      showToast('Đã hủy chia sẻ màn hình giáo viên.');
    }
  };

  const handleStopBroadcast = async () => {
    broadcastStreamRef.current?.getTracks().forEach((t) => t.stop());
    broadcastStreamRef.current = null;
    broadcastPcsRef.current.forEach((pc) => pc.close());
    broadcastPcsRef.current.clear();
    if (appMode === 'LIVE') {
      wsRef.current?.send(JSON.stringify({ type: 'webrtc:broadcast-stop', payload: {} }));
    }
    await dispatchCommand('STOP_BROADCAST', 'ALL');
  };

  const handleResolveRequest = async (id: string, decision: AccessRequest['status']) => {
    if (appMode === 'DEMO') {
      const targetReq = demoRequests.find((r) => r.id === id);
      setDemoRequests((prev) =>
        prev.map((r) => (r.id === id ? { ...r, status: decision, resolvedAt: Date.now(), resolvedBy: user.name } : r))
      );
      if (targetReq && decision.startsWith('Approved')) {
        setDemoSession((prev) => ({
          ...prev,
          policy: {
            ...prev.policy,
            allowlist: prev.policy.allowlist.includes(targetReq.domain)
              ? prev.policy.allowlist
              : [...prev.policy.allowlist, targetReq.domain],
            version: prev.policy.version + 1,
          },
        }));
      }
      showToast('Đã xử lý yêu cầu truy cập.');
      return;
    }
    if (!authToken) return;
    const res = await fetch(`/api/access-requests/${id}/resolve`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ decision }),
    });
    if (res.ok) showToast('Đã cập nhật trạng thái yêu cầu truy cập.');
  };

  const handleEndSession = async () => {
    if (!session) return;
    if (appMode === 'DEMO') {
      setDemoSession((prev) => ({ ...prev, broadcasting: false }));
      setDemoDevices((prev) =>
        prev.map((d) => ({ ...d, locked: false, receivingBroadcast: false, status: d.online ? 'Online' : 'Offline' }))
      );
      const rep: SessionReport = {
        ...DEMO_INITIAL_REPORT,
        id: `demo-rep-${Date.now()}`,
        endedAt: Date.now(),
        createdAt: Date.now(),
      };
      setDemoReports((prev) => [rep, ...prev]);
      setSection('reports');
      showToast('Đã kết thúc phiên Demo, mở khóa thiết bị và tạo báo cáo.');
      return;
    }

    if (!authToken) return;
    await handleStopBroadcast();
    const res = await fetch(`/api/sessions/${session.code}/end`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    const data = await res.json();
    if (res.ok) {
      updateSessionInFirestore(session.code, { status: 'ENDED', admissionLocked: true }).catch(() => {});
      setLiveSession(null);
      setLiveDevices([]);
      setLiveReports((prev) => [data.report, ...prev]);
      setSection('reports');
      showToast('Đã kết thúc phiên học, gỡ bỏ giới hạn tạm thời và lưu báo cáo.');
    }
  };

  const handleOneClickClassroomMode = async (
    modeKey: 'LISTEN' | 'PRESENT' | 'PRACTICE' | 'FOCUS' | 'ASSESSMENT' | 'FREE'
  ) => {
    if (modeKey === 'LISTEN') {
      await dispatchCommand('SEND_MESSAGE', 'ALL', { message: 'Các em chú ý lắng nghe hướng dẫn của giáo viên.' });
      await dispatchCommand('LOCK_SCREEN', 'ALL', { durationMinutes: 3 });
    } else if (modeKey === 'PRESENT') {
      await handleStartBroadcast();
    } else if (modeKey === 'PRACTICE') {
      await dispatchCommand('UNLOCK_SCREEN', 'ALL');
      await handleApplyPolicy({
        mode: 'RESTRICTED',
        allowlist: session?.policy.allowlist || ['aistudio.google.com', 'scratch.mit.edu'],
        blocklist: session?.policy.blocklist || ['poki.com', 'tiktok.com', 'facebook.com'],
      });
    } else if (modeKey === 'FOCUS') {
      await handleApplyPolicy({
        mode: 'FOCUS',
        allowlist: session?.policy.allowlist || ['aistudio.google.com', 'scratch.mit.edu'],
        blocklist: session?.policy.blocklist || ['poki.com', 'tiktok.com', 'facebook.com'],
      });
    } else if (modeKey === 'ASSESSMENT') {
      await handleApplyPolicy({
        mode: 'ASSESSMENT',
        allowlist: ['forms.google.com', 'docs.google.com'],
        blocklist: ['youtube.com', 'facebook.com', 'tiktok.com', 'poki.com', 'gemini.google.com'],
      });
    } else if (modeKey === 'FREE') {
      await dispatchCommand('UNLOCK_SCREEN', 'ALL');
      await handleApplyPolicy({
        mode: 'FREE',
        allowlist: session?.policy.allowlist || [],
        blocklist: session?.policy.blocklist || [],
      });
    }
  };

  const sidebarItems: Array<{ id: SidebarSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'overview', label: 'Tổng quan', icon: LayoutDashboard },
    { id: 'session', label: 'Phiên học trực tiếp', icon: PlusCircle },
    { id: 'monitor', label: 'Smart Monitor', icon: Monitor },
    { id: 'web', label: 'Smart Web', icon: Globe },
    { id: 'control', label: 'Smart Control', icon: Sliders },
    { id: 'ai', label: 'Smart AI', icon: Sparkles },
    { id: 'reports', label: 'Báo cáo', icon: BarChart3 },
    { id: 'classrooms', label: 'Quản lý phòng học', icon: Building2 },
    { id: 'connect', label: 'Kết nối thiết bị', icon: Laptop },
    { id: 'settings', label: 'Cài đặt', icon: Settings },
  ];

  const pendingRequests = accessRequests.filter((r) => r.status === 'Pending');

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Left Collapsible Sidebar (220px) */}
      <aside
        className={`no-print shrink-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col transition-all duration-200 ${
          sidebarCollapsed ? 'w-[68px]' : 'w-[220px]'
        }`}
      >
        <div className="h-16 px-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <ClassFocusLogo variant={sidebarCollapsed ? 'icon' : 'full'} size={28} />
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Thu gọn thanh bên"
          >
            {sidebarCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        <nav className="flex-1 p-2.5 space-y-1 overflow-y-auto">
          {sidebarItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                title={item.label}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
          <button
            type="button"
            onClick={onToggleDarkMode}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {darkMode ? <Sun className="w-4 h-4 shrink-0" /> : <Moon className="w-4 h-4 shrink-0" />}
            {!sidebarCollapsed && <span>{darkMode ? 'Giao diện Sáng' : 'Giao diện Tối'}</span>}
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {!sidebarCollapsed && <span>Đăng xuất</span>}
          </button>
        </div>
      </aside>

      {/* Main Workspace Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Command Header */}
        <header className="no-print bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-5 py-3 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <img
              src="/src/assets/images/teacher_profile_avatar_1796025182926.jpg"
              alt={user.name}
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-sm font-bold truncate">
                <span className="truncate">{user.name}</span>
                {session && (
                  <>
                    <span className="text-slate-300 dark:text-slate-700">·</span>
                    <span className="text-blue-600 dark:text-cyan-400 truncate">
                      {session.className} – {session.subject}
                    </span>
                  </>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                {session ? (
                  <>
                    <span className="truncate max-w-xs">{session.topic}</span>
                    <span>·</span>
                    <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                      Mã: {session.code}
                    </span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Clock className="w-3 h-3" /> Đã qua {elapsedMins}p / Còn {remainingMins}p
                    </span>
                    <span>·</span>
                    <span className="font-semibold text-violet-600 dark:text-violet-400">
                      {session.mode}
                    </span>
                  </>
                ) : (
                  <span>Chưa có phiên học trực tiếp đang mở</span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {/* Mode Switcher: Demo vs Live */}
            <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold">
              <button
                type="button"
                onClick={() => {
                  setAppMode('DEMO');
                  setSelectedIds([]);
                }}
                className={`px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap ${
                  appMode === 'DEMO'
                    ? 'bg-white dark:bg-slate-950 text-amber-600 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Demo Mode
              </button>
              <button
                type="button"
                onClick={() => {
                  setAppMode('LIVE');
                  setSelectedIds([]);
                  fetchBackendData();
                }}
                className={`px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap ${
                  appMode === 'LIVE'
                    ? 'bg-white dark:bg-slate-950 text-emerald-600 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Live Mode {wsConnected ? '· Online' : ''}
              </button>
            </div>

            <button
              type="button"
              onClick={() => setRightPanelOpen((o) => !o)}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              AI Insights ({insights.length + pendingRequests.length})
            </button>

            {session && (
              <button
                type="button"
                onClick={handleEndSession}
                className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Power className="w-3.5 h-3.5" />
                Kết thúc phiên học
              </button>
            )}
          </div>
        </header>

        {/* Demo Mode Explicit Banner */}
        {appMode === 'DEMO' && (
          <div className="no-print bg-amber-50 dark:bg-amber-950/50 border-b border-amber-200 dark:border-amber-900 px-5 py-2 text-xs font-semibold text-amber-900 dark:text-amber-200 flex items-center justify-between gap-4">
            <span>DEMO MODE – DỮ LIỆU MÔ PHỎNG, KHÔNG KẾT NỐI THIẾT BỊ THẬT.</span>
            <button
              type="button"
              onClick={() => {
                setAppMode('LIVE');
                setSection('connect');
              }}
              className="underline underline-offset-2 whitespace-nowrap"
            >
              Chuyển sang Live Mode
            </button>
          </div>
        )}

        {/* Always-visible Quick Control & One-Click Classroom Modes Bar */}
        <div className="no-print bg-white/80 dark:bg-slate-900/80 border-b border-slate-200 dark:border-slate-800 px-5 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-slate-400 font-medium mr-1">Chế độ nhanh:</span>
            <button
              type="button"
              onClick={() => handleOneClickClassroomMode('LISTEN')}
              className="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 font-semibold whitespace-nowrap"
            >
              Nghe giảng
            </button>
            <button
              type="button"
              onClick={() =>
                session?.broadcasting ? handleStopBroadcast() : handleOneClickClassroomMode('PRESENT')
              }
              className="px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-semibold whitespace-nowrap"
            >
              {session?.broadcasting ? 'Dừng trình chiếu' : 'Trình chiếu'}
            </button>
            <button
              type="button"
              onClick={() => handleOneClickClassroomMode('PRACTICE')}
              className="px-3 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 font-semibold whitespace-nowrap"
            >
              Thực hành
            </button>
            <button
              type="button"
              onClick={() => handleOneClickClassroomMode('FOCUS')}
              className="px-3 py-1.5 rounded-lg bg-violet-50 hover:bg-violet-100 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300 font-semibold whitespace-nowrap"
            >
              Tập trung
            </button>
            <button
              type="button"
              onClick={() => handleOneClickClassroomMode('ASSESSMENT')}
              className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-semibold whitespace-nowrap"
            >
              Kiểm tra
            </button>
            <button
              type="button"
              onClick={() => handleOneClickClassroomMode('FREE')}
              className="px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-semibold whitespace-nowrap"
            >
              Truy cập tự do
            </button>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => {
                setModalInput('https://aistudio.google.com');
                setPromptModal({ type: 'URL', target: selectedIds.length ? selectedIds : 'ALL', initialValue: 'https://aistudio.google.com' });
              }}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" /> Mở URL
            </button>
            <button
              type="button"
              onClick={() => {
                setModalInput('Các em tập trung nghe hướng dẫn.');
                setPromptModal({ type: 'MESSAGE', target: selectedIds.length ? selectedIds : 'ALL', initialValue: 'Các em tập trung nghe hướng dẫn.' });
              }}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <MessageSquare className="w-3.5 h-3.5" /> Gửi thông báo
            </button>
            <button
              type="button"
              onClick={() => dispatchCommand('UNLOCK_SCREEN', 'ALL')}
              className="px-3 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400 font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Unlock className="w-3.5 h-3.5" /> Mở khóa tất cả
            </button>
          </div>
        </div>

        {/* Center Content + Right AI Insights Panel */}
        <div className="flex-1 flex min-h-0">
          <main className="flex-1 min-w-0 p-5 overflow-y-auto space-y-5">
            {section === 'overview' && (
              <div className="space-y-5">
                {/* 8 Live KPI Metrics */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                  {[
                    { label: 'Tổng số laptop', value: kpis.total, color: 'text-slate-900 dark:text-white' },
                    { label: 'Laptop trực tuyến', value: kpis.online, color: 'text-emerald-600 dark:text-emerald-400' },
                    { label: 'Laptop ngoại tuyến', value: kpis.offline, color: 'text-slate-500' },
                    { label: 'Laptop đang khóa', value: kpis.locked, color: 'text-rose-600 dark:text-rose-400' },
                    { label: 'Laptop đang trình chiếu', value: kpis.broadcastingCount, color: 'text-blue-600 dark:text-blue-400' },
                    { label: 'Website được phép', value: kpis.allowedSites, color: 'text-cyan-600 dark:text-cyan-400' },
                    { label: 'Website cần xác minh', value: kpis.needsReviewCount, color: 'text-amber-600 dark:text-amber-400' },
                    { label: 'Lượt truy cập bị chặn', value: kpis.blockedAttempts, color: 'text-violet-600 dark:text-violet-400' },
                  ].map((m) => (
                    <div
                      key={m.label}
                      className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4"
                    >
                      <span className="text-xs text-slate-500 dark:text-slate-400 block">{m.label}</span>
                      <strong className={`font-display text-2xl font-bold tabular-nums mt-1 block ${m.color}`}>
                        {m.value}
                      </strong>
                    </div>
                  ))}
                </div>

                {/* Waiting Room Panel in Live Overview */}
                {appMode === 'LIVE' && liveSession && (
                  <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="font-display text-sm font-bold flex items-center gap-2">
                          <Users className="w-4 h-4 text-blue-600" />
                          Phòng chờ – Waiting Room ({waitingDevices.length})
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Học sinh nhập họ tên và mã phiên sẽ vào phòng chờ để giáo viên xác nhận trước khi tham gia lớp.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {waitingDevices.length > 0 && (
                          <button
                            type="button"
                            onClick={handleApproveAllWaiting}
                            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                          >
                            <UserCheck className="w-3.5 h-3.5" /> Chấp nhận tất cả thiết bị hợp lệ
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={handleToggleAdmissionLock}
                          className={`px-3.5 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 ${
                            liveSession.admissionLocked
                              ? 'border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                              : 'border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                          }`}
                        >
                          {liveSession.admissionLocked ? (
                            <>
                              <Lock className="w-3.5 h-3.5" /> Đã khóa tiếp nhận thành viên mới
                            </>
                          ) : (
                            <>
                              <Unlock className="w-3.5 h-3.5" /> Khóa tiếp nhận thành viên mới
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    {waitingDevices.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        {liveSession.admissionLocked
                          ? 'Phòng chờ đang khóa tiếp nhận học sinh mới.'
                          : 'Hiện không có học sinh nào đang chờ duyệt.'}
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                        {waitingDevices.map((w) => (
                          <div
                            key={w.deviceId}
                            className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3.5 flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                {w.studentName || 'Học sinh'}
                              </p>
                              <p className="text-[11px] font-mono text-slate-500 truncate">
                                {w.deviceCode} · {w.browser}
                              </p>
                              <p className="text-[11px] text-amber-600 dark:text-amber-400 font-medium mt-0.5">
                                {w.extensionConnected ? 'Đã phát hiện Extension' : 'Chưa kết nối Extension'}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleApproveWaiting(w.deviceId)}
                                className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1"
                              >
                                <Check className="w-3.5 h-3.5" /> Chấp nhận
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRejectWaiting(w.deviceId)}
                                className="p-1.5 rounded-lg border border-rose-300 dark:border-rose-800 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                                title="Từ chối"
                              >
                                <UserX className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Live/Demo Monitor Preview directly in Overview */}
                <SmartMonitorView
                  appMode={appMode}
                  devices={devices}
                  selectedIds={selectedIds}
                  remoteStreams={remoteStreams}
                  onToggleSelect={(id) =>
                    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
                  }
                  onSelectAll={() => setSelectedIds(devices.map((d) => d.deviceId))}
                  onClearSelection={() => setSelectedIds([])}
                  onSendMessage={(ids, msg) => {
                    if (msg) {
                      dispatchCommand('SEND_MESSAGE', ids, { message: msg });
                    } else {
                      setModalInput('Các em vui lòng quay lại nội dung bài học.');
                      setPromptModal({ type: 'MESSAGE', target: ids, initialValue: '' });
                    }
                  }}
                  onOpenUrl={(ids) => {
                    setModalInput('https://scratch.mit.edu');
                    setPromptModal({ type: 'URL', target: ids, initialValue: '' });
                  }}
                  onLockDevices={(ids, mins) => dispatchCommand('LOCK_SCREEN', ids, { durationMinutes: mins })}
                  onUnlockDevices={(ids) => dispatchCommand('UNLOCK_SCREEN', ids)}
                  onChangeMode={(mode) =>
                    handleApplyPolicy({
                      mode,
                      allowlist: session?.policy.allowlist || [],
                      blocklist: session?.policy.blocklist || [],
                    })
                  }
                  onRequestScreenShare={(id) => dispatchCommand('REQUEST_SCREEN_SHARE', [id])}
                  onGoToWizard={() => setSection('connect')}
                />
              </div>
            )}

            {section === 'session' && (
              <div className="space-y-5">
                <SessionSetupView
                  classrooms={classrooms}
                  activeSession={appMode === 'DEMO' ? demoSession : liveSession}
                  onCopySuccess={showToast}
                  onCreateSession={async (payload) => {
                    if (!authToken) {
                      showToast('Vui lòng đăng nhập tài khoản Giáo viên để tạo phiên học thật.');
                      return;
                    }
                    const res = await fetch('/api/sessions', {
                      method: 'POST',
                      headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${authToken}`,
                      },
                      body: JSON.stringify(payload),
                    });
                    const data = await res.json();
                    if (!res.ok) {
                      showToast(data.error || 'Không thể tạo phiên học.');
                      return;
                    }
                    setAppMode('LIVE');
                    setLiveSession(data.session);
                    setLiveDevices([]);
                    syncSessionToFirestore(data.session).catch(() => {});
                    showToast(`Đã tạo phiên học trực tiếp ${data.session.code} (Live Mode).`);
                  }}
                />

                {appMode === 'LIVE' && liveSession && (
                  <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h3 className="font-display text-sm font-bold flex items-center gap-2">
                        <Users className="w-4 h-4 text-blue-600" />
                        Phòng chờ – Waiting Room ({waitingDevices.length})
                      </h3>
                      <div className="flex flex-wrap items-center gap-2">
                        {waitingDevices.length > 0 && (
                          <button
                            type="button"
                            onClick={handleApproveAllWaiting}
                            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                          >
                            <UserCheck className="w-3.5 h-3.5" /> Chấp nhận tất cả
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={handleToggleAdmissionLock}
                          className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
                        >
                          {liveSession.admissionLocked ? (
                            <>
                              <Lock className="w-3.5 h-3.5 text-rose-600" /> Mở lại tiếp nhận
                            </>
                          ) : (
                            <>
                              <Unlock className="w-3.5 h-3.5" /> Khóa tiếp nhận thành viên mới
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                    {waitingDevices.length === 0 ? (
                      <p className="text-xs text-slate-500">Chưa có học sinh nào đang chờ duyệt.</p>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        {waitingDevices.map((w) => (
                          <div
                            key={w.deviceId}
                            className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0">
                              <strong className="block truncate">{w.studentName || 'Học sinh'}</strong>
                              <span className="font-mono text-slate-500">{w.deviceCode}</span>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleApproveWaiting(w.deviceId)}
                                className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold"
                              >
                                Chấp nhận
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRejectWaiting(w.deviceId)}
                                className="px-2 py-1.5 rounded-lg border border-rose-300 text-rose-600 font-semibold"
                              >
                                Từ chối
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {section === 'monitor' && (
              <SmartMonitorView
                appMode={appMode}
                devices={devices}
                selectedIds={selectedIds}
                remoteStreams={remoteStreams}
                onToggleSelect={(id) =>
                  setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
                }
                onSelectAll={() => setSelectedIds(devices.map((d) => d.deviceId))}
                onClearSelection={() => setSelectedIds([])}
                onSendMessage={(ids, msg) => {
                  if (msg) {
                    dispatchCommand('SEND_MESSAGE', ids, { message: msg });
                  } else {
                    setModalInput('Các em vui lòng quay lại nội dung bài học.');
                    setPromptModal({ type: 'MESSAGE', target: ids, initialValue: '' });
                  }
                }}
                onOpenUrl={(ids) => {
                  setModalInput('https://scratch.mit.edu');
                  setPromptModal({ type: 'URL', target: ids, initialValue: '' });
                }}
                onLockDevices={(ids, mins) => dispatchCommand('LOCK_SCREEN', ids, { durationMinutes: mins })}
                onUnlockDevices={(ids) => dispatchCommand('UNLOCK_SCREEN', ids)}
                onChangeMode={(mode) =>
                  handleApplyPolicy({
                    mode,
                    allowlist: session?.policy.allowlist || [],
                    blocklist: session?.policy.blocklist || [],
                  })
                }
                onRequestScreenShare={(id) => dispatchCommand('REQUEST_SCREEN_SHARE', [id])}
                onGoToWizard={() => setSection('connect')}
              />
            )}

            {section === 'web' && (
              <SmartWebView
                devices={devices}
                events={events}
                policy={
                  session?.policy || {
                    id: 'none',
                    name: 'Mặc định',
                    mode: 'FREE',
                    allowlist: [],
                    blocklist: [],
                    authExceptions: [],
                    version: 1,
                    active: false,
                    updatedAt: Date.now(),
                  }
                }
                sessionTopic={session?.topic || 'Chưa có phiên học'}
                teacherName={user.name}
                remainingMinutes={remainingMins}
                onApplyPolicy={handleApplyPolicy}
                onSendReminder={(devId, domain) =>
                  dispatchCommand('SEND_MESSAGE', [devId], {
                    message: `Em vui lòng kiểm tra lại việc truy cập ${domain} và quay lại bài học nhé.`,
                  })
                }
              />
            )}

            {section === 'control' && (
              <SmartControlView
                appMode={appMode}
                devices={devices}
                selectedIds={selectedIds}
                commands={commands}
                broadcasting={Boolean(session?.broadcasting)}
                connectorStatus={health?.connectorStatus || 'Not Configured'}
                onSelectAll={() => setSelectedIds(devices.map((d) => d.deviceId))}
                onClearSelection={() => setSelectedIds([])}
                onLock={(target, mins) => dispatchCommand('LOCK_SCREEN', target, { durationMinutes: mins })}
                onUnlock={(target) => dispatchCommand('UNLOCK_SCREEN', target)}
                onStartBroadcast={handleStartBroadcast}
                onStopBroadcast={handleStopBroadcast}
                onQuickLaunch={(url, target) => dispatchCommand('OPEN_URL', target, { url })}
                onQuickMessage={(message, target) => dispatchCommand('SEND_MESSAGE', target, { message })}
                onRemoteAssistance={(devId) =>
                  dispatchCommand('REMOTE_ASSISTANCE', [devId], {
                    message: 'Giáo viên đang yêu cầu phiên hỗ trợ từ xa.',
                  })
                }
              />
            )}

            {section === 'ai' && (
              <SmartAIView
                authToken={authToken}
                session={session}
                devices={devices}
                events={events}
                onApplyPolicy={handleApplyPolicy}
              />
            )}

            {section === 'reports' && (
              <ReportsAndImpactView
                authToken={authToken}
                reports={reports}
                impacts={impacts}
                testResults={testResults}
                onUpdateReportNotes={async (id, notes) => {
                  if (appMode === 'DEMO') {
                    setDemoReports((prev) => prev.map((r) => (r.id === id ? { ...r, teacherNotes: notes } : r)));
                    return;
                  }
                  setLiveReports((prev) => prev.map((r) => (r.id === id ? { ...r, teacherNotes: notes } : r)));
                  await fetch(`/api/reports/${id}`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
                    body: JSON.stringify({ teacherNotes: notes }),
                  });
                }}
                onUpdateReportAISummary={(id, summary) => {
                  if (appMode === 'DEMO') {
                    setDemoReports((prev) => prev.map((r) => (r.id === id ? { ...r, aiSummary: summary } : r)));
                  } else {
                    setLiveReports((prev) => prev.map((r) => (r.id === id ? { ...r, aiSummary: summary } : r)));
                  }
                }}
                onAddImpact={async (item) => {
                  const res = await fetch('/api/impact', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
                    body: JSON.stringify(item),
                  });
                  if (res.ok) {
                    const d = await res.json();
                    setImpacts((prev) => [...prev, d.measurement]);
                    showToast('Đã lưu số liệu thực nghiệm.');
                  }
                }}
                onDeleteImpact={async (id) => {
                  await fetch(`/api/impact/${id}`, {
                    method: 'DELETE',
                    headers: { Authorization: `Bearer ${authToken}` },
                  });
                  setImpacts((prev) => prev.filter((x) => x.id !== id));
                }}
                onUpdateTestResult={async (id, patch) => {
                  setTestResults((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
                  await fetch(`/api/tests/${id}`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
                    body: JSON.stringify(patch),
                  });
                }}
              />
            )}

            {section === 'classrooms' && (
              <ClassroomsView
                classrooms={classrooms}
                devices={enrolledDevices}
                onCreateRoom={async (payload) => {
                  const res = await fetch('/api/classrooms', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
                    body: JSON.stringify(payload),
                  });
                  if (res.ok) {
                    const d = await res.json();
                    setClassrooms((prev) => [...prev, d.classroom]);
                    showToast('Đã thêm phòng học.');
                  }
                }}
                onDeleteRoom={async (id) => {
                  const res = await fetch(`/api/classrooms/${id}`, {
                    method: 'DELETE',
                    headers: { Authorization: `Bearer ${authToken}` },
                  });
                  const d = await res.json();
                  if (!res.ok) {
                    showToast(d.error || 'Không thể xóa phòng.');
                    return;
                  }
                  setClassrooms((prev) => prev.filter((c) => c.id !== id));
                }}
                onEnrollDevice={async (payload) => {
                  const res = await fetch('/api/devices', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
                    body: JSON.stringify(payload),
                  });
                  if (res.ok) {
                    const d = await res.json();
                    setEnrolledDevices((prev) => [...prev, d.device]);
                    showToast(`Đã đăng ký thiết bị ${d.device.deviceCode}.`);
                  }
                }}
                onDeleteDevice={async (id) => {
                  await fetch(`/api/devices/${id}`, {
                    method: 'DELETE',
                    headers: { Authorization: `Bearer ${authToken}` },
                  });
                  setEnrolledDevices((prev) => prev.filter((d) => d.id !== id));
                }}
              />
            )}

            {section === 'connect' && (
              <DeviceConnectView
                health={health}
                liveDevices={liveDevices}
                onRefreshHealth={fetchBackendData}
                onConfigureConnector={async (toolName, endpointUrl) => {
                  const res = await fetch('/api/connector/configure', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
                    body: JSON.stringify({ toolName, endpointUrl }),
                  });
                  const d = await res.json();
                  if (!res.ok) {
                    showToast(d.error || 'Lỗi cấu hình Device Connector.');
                    return;
                  }
                  await fetchBackendData();
                  showToast(`Trạng thái Device Connector: ${d.connector.status}`);
                }}
                onGoToCreateSession={() => setSection('session')}
              />
            )}

            {section === 'settings' && (
              <SettingsAndSecurityView currentUser={user} authToken={authToken} />
            )}
          </main>

          {/* Right Sidebar: AI Live Insights & Access Requests */}
          {rightPanelOpen && (
            <aside className="no-print hidden xl:flex w-80 shrink-0 border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex-col overflow-y-auto">
              <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <h2 className="font-display text-xs font-bold flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-violet-600" />
                  AI Live Insights & Yêu cầu
                </h2>
                <button
                  type="button"
                  onClick={() => setSection('ai')}
                  className="text-[11px] font-semibold text-violet-600 dark:text-violet-400 hover:underline"
                >
                  Mở Copilot
                </button>
              </div>

              <div className="p-4 space-y-5">
                {/* Access Requests Section */}
                <div className="space-y-2.5">
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    Yêu cầu truy cập website ({pendingRequests.length})
                  </p>
                  {pendingRequests.length === 0 ? (
                    <p className="text-xs text-slate-400">Không có yêu cầu chờ duyệt.</p>
                  ) : (
                    pendingRequests.map((req) => (
                      <div
                        key={req.id}
                        className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 space-y-2 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-bold text-blue-600 dark:text-cyan-400">{req.domain}</span>
                          <span className="text-[11px] text-slate-500">{req.deviceCode}</span>
                        </div>
                        <p className="text-slate-700 dark:text-slate-300 leading-relaxed">{req.reason}</p>
                        {req.aiEvaluation && (
                          <p className="text-[11px] text-violet-600 dark:text-violet-400">
                            AI: {req.aiEvaluation.reason}
                          </p>
                        )}
                        <div className="grid grid-cols-2 gap-1.5 pt-1">
                          <button
                            type="button"
                            onClick={() => handleResolveRequest(req.id, 'ApprovedSession')}
                            className="py-1.5 px-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
                          >
                            Cho phép hết tiết
                          </button>
                          <button
                            type="button"
                            onClick={() => handleResolveRequest(req.id, 'ApprovedTemp')}
                            className="py-1.5 px-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold"
                          >
                            Cho phép tạm
                          </button>
                          <button
                            type="button"
                            onClick={() => handleResolveRequest(req.id, 'ApprovedClass')}
                            className="py-1.5 px-2 rounded-lg border border-emerald-500 text-emerald-700 dark:text-emerald-400 font-semibold"
                          >
                            Mở cả lớp
                          </button>
                          <button
                            type="button"
                            onClick={() => handleResolveRequest(req.id, 'Rejected')}
                            className="py-1.5 px-2 rounded-lg border border-rose-300 dark:border-rose-800 text-rose-600 font-semibold"
                          >
                            Từ chối
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* AI Live Insights List */}
                <div className="space-y-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    Cảnh báo thông minh ({insights.length})
                  </p>
                  {insights.length === 0 ? (
                    <p className="text-xs text-slate-400">Lớp học đang vận hành ổn định.</p>
                  ) : (
                    insights.map((ins) => (
                      <div
                        key={ins.id}
                        className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 space-y-2 text-xs"
                      >
                        <div className="flex items-start gap-2">
                          <AlertTriangle
                            className={`w-4 h-4 shrink-0 mt-0.5 ${
                              ins.severity === 'alert'
                                ? 'text-rose-500'
                                : ins.severity === 'warning'
                                ? 'text-amber-500'
                                : 'text-blue-500'
                            }`}
                          />
                          <div>
                            <p className="font-semibold text-slate-900 dark:text-white">{ins.title}</p>
                            <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">{ins.description}</p>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          <button
                            type="button"
                            onClick={() => setSection('web')}
                            className="px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold"
                          >
                            Xem xét chính sách
                          </button>
                          {appMode === 'DEMO' && (
                            <button
                              type="button"
                              onClick={() =>
                                setDemoInsights((prev) => prev.filter((x) => x.id !== ins.id))
                              }
                              className="px-2 py-1 rounded-lg text-[11px] text-slate-500 hover:text-slate-800"
                            >
                              Đã xử lý
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </aside>
          )}
        </div>
      </div>

      {/* Inline Quick Input Modal (replaces browser prompt()) */}
      {promptModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (promptModal.type === 'MESSAGE') {
                dispatchCommand('SEND_MESSAGE', promptModal.target, { message: modalInput });
              } else {
                dispatchCommand('OPEN_URL', promptModal.target, { url: modalInput });
              }
              setPromptModal(null);
            }}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold">
                {promptModal.type === 'MESSAGE' ? 'Gửi thông báo tới học sinh' : 'Mở website trên laptop học sinh'}
              </h3>
              <button type="button" onClick={() => setPromptModal(null)} className="text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type={promptModal.type === 'URL' ? 'url' : 'text'}
              required
              autoFocus
              value={modalInput}
              onChange={(e) => setModalInput(e.target.value)}
              placeholder={promptModal.type === 'URL' ? 'https://scratch.mit.edu' : 'Nhập nội dung thông báo...'}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPromptModal(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold"
              >
                Thực hiện
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Non-blocking Toast */}
      {toast && (
        <div className="no-print fixed bottom-5 right-5 z-50 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 px-4 py-3 text-xs font-semibold shadow-lg flex items-center gap-2">
          <Check className="w-4 h-4 text-emerald-400 dark:text-emerald-600" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
};
