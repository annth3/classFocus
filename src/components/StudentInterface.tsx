import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Eye,
  Globe,
  Laptop,
  Lock,
  LogOut,
  MonitorUp,
  Puzzle,
  RefreshCw,
  Send,
  ShieldCheck,
  StopCircle,
  XCircle,
} from 'lucide-react';
import type { AccessPolicy, ApprovalStatus } from '../types';
import { BlockedWebsitePreview } from './BlockedWebsitePreview';
import { ClassFocusLogo } from './ClassFocusLogo';

interface StudentInterfaceProps {
  initialSessionCode?: string;
  onExit: () => void;
}

interface StudentSessionInfo {
  id: string;
  code: string;
  className: string;
  subject: string;
  topic: string;
  teacherName: string;
  mode: string;
  endsAt: number;
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
};

function createDefaultDeviceCode(): string {
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `LT-${rand}`;
}

export const StudentInterface: React.FC<StudentInterfaceProps> = ({
  initialSessionCode = '',
  onExit,
}) => {
  const [sessionCode, setSessionCode] = useState(initialSessionCode);
  const [deviceCode, setDeviceCode] = useState(() => createDefaultDeviceCode());
  const [studentName, setStudentName] = useState('');
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState('');

  const [deviceId, setDeviceId] = useState<string | null>(null);
  const [deviceToken, setDeviceToken] = useState<string | null>(null);
  const [approvalStatus, setApprovalStatus] = useState<ApprovalStatus | null>(null);
  const [sessionInfo, setSessionInfo] = useState<StudentSessionInfo | null>(null);
  const [policy, setPolicy] = useState<AccessPolicy | null>(null);
  const [sessionEnded, setSessionEnded] = useState(false);
  const [sessionEndReason, setSessionEndReason] = useState(
    'Phiên học đã kết thúc. ClassFocus đã dừng theo dõi và gỡ bỏ toàn bộ giới hạn tạm thời.'
  );
  const [wsConnected, setWsConnected] = useState(false);

  // Honest Extension & Capability Verification States
  const [extInstalled, setExtInstalled] = useState(false);
  const [extPaired, setExtPaired] = useState(false);
  const [extPolicyApplied, setExtPolicyApplied] = useState(false);
  const [deviceConnectorConnected, setDeviceConnectorConnected] = useState(false);

  const [notifications, setNotifications] = useState<
    Array<{ id: string; message: string; createdAt: number }>
  >([]);
  const [lockedOverlay, setLockedOverlay] = useState<{ active: boolean; expiresAt?: number }>({
    active: false,
  });
  const [showPrivacyScope, setShowPrivacyScope] = useState(false);
  const [showRequestModal, setShowRequestModal] = useState(false);
  const [reqDomain, setReqDomain] = useState('');
  const [reqReason, setReqReason] = useState('');
  const [reqStatus, setReqStatus] = useState('');
  const [blockedPreviewDomain, setBlockedPreviewDomain] = useState<string | null>(null);

  const [sharingScreen, setSharingScreen] = useState(false);
  const [receivingBroadcast, setReceivingBroadcast] = useState(false);
  const [remainingMins, setRemainingMins] = useState(0);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const screenPcRef = useRef<RTCPeerConnection | null>(null);
  const broadcastPcRef = useRef<RTCPeerConnection | null>(null);
  const broadcastVideoRef = useRef<HTMLVideoElement | null>(null);

  const pingExtension = useCallback(() => {
    window.postMessage(
      { source: 'classfocus-web', type: 'CLASSFOCUS_PING_EXTENSION' },
      window.location.origin
    );
  }, []);

  const pairExtension = useCallback(
    (code: string, devId: string, devCode: string, name: string, token: string) => {
      window.postMessage(
        {
          source: 'classfocus-web',
          type: 'CLASSFOCUS_PAIR_SESSION',
          payload: {
            sessionCode: code,
            deviceId: devId,
            deviceCode: devCode,
            studentName: name,
            deviceToken: token,
          },
        },
        window.location.origin
      );
    },
    []
  );

  const disconnectExtension = useCallback(() => {
    window.postMessage(
      { source: 'classfocus-web', type: 'CLASSFOCUS_DISCONNECT_SESSION' },
      window.location.origin
    );
    setExtPaired(false);
    setExtPolicyApplied(false);
  }, []);

  // Listen for Extension content-bridge messages
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== window || event.origin !== window.location.origin) return;
      const data = event.data;
      if (!data || data.source !== 'classfocus-extension') return;

      if (data.type === 'CLASSFOCUS_PONG' || data.type === 'CLASSFOCUS_EXTENSION_STATUS') {
        const p = data.payload || {};
        if (p.installed) setExtInstalled(true);
        const matchesCurrent = !sessionInfo?.code || !p.sessionCode || p.sessionCode === sessionInfo.code;
        setExtPaired(Boolean(p.paired && matchesCurrent));
        setExtPolicyApplied(Boolean(p.policyApplied && matchesCurrent));
      }
    };
    window.addEventListener('message', onMessage);
    pingExtension();
    const retryPing = window.setTimeout(pingExtension, 800);
    return () => {
      window.removeEventListener('message', onMessage);
      window.clearTimeout(retryPing);
    };
  }, [pingExtension, sessionInfo?.code]);

  // Auto-pair Extension when teacher approves student and Extension is installed
  useEffect(() => {
    if (
      approvalStatus === 'APPROVED' &&
      extInstalled &&
      !extPaired &&
      sessionInfo &&
      deviceId &&
      deviceToken
    ) {
      pairExtension(sessionInfo.code, deviceId, deviceCode, studentName, deviceToken);
    }
  }, [approvalStatus, extInstalled, extPaired, sessionInfo, deviceId, deviceCode, studentName, deviceToken, pairExtension]);

  const stopScreenShare = useCallback(() => {
    screenStreamRef.current?.getTracks().forEach((t) => t.stop());
    screenStreamRef.current = null;
    screenPcRef.current?.close();
    screenPcRef.current = null;
    setSharingScreen(false);
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'student:screen-state', payload: { screenSharing: false } }));
    }
  }, []);

  const handleSessionTerminated = useCallback(
    (reason?: string) => {
      setSessionEnded(true);
      if (reason) setSessionEndReason(reason);
      setLockedOverlay({ active: false });
      setReceivingBroadcast(false);
      broadcastPcRef.current?.close();
      stopScreenShare();
      disconnectExtension();
      if (reconnectTimerRef.current) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      wsRef.current?.close();
    },
    [disconnectExtension, stopScreenShare]
  );

  // Countdown remaining minutes & lock expiration
  useEffect(() => {
    const timer = setInterval(() => {
      if (sessionInfo?.endsAt) {
        const diffMs = sessionInfo.endsAt - Date.now();
        setRemainingMins(Math.max(0, Math.ceil(diffMs / 60000)));
        if (diffMs <= 0 && !sessionEnded) {
          handleSessionTerminated('Đã hết thời lượng tiết học. ClassFocus đã tự động gỡ bỏ các giới hạn tạm thời.');
        }
      }
      if (lockedOverlay.active && lockedOverlay.expiresAt && Date.now() > lockedOverlay.expiresAt) {
        setLockedOverlay({ active: false });
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [sessionInfo, lockedOverlay, sessionEnded, handleSessionTerminated]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      wsRef.current?.close();
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
      screenPcRef.current?.close();
      broadcastPcRef.current?.close();
    };
  }, []);

  const handleIncomingBroadcastOffer = async (offer: RTCSessionDescriptionInit, _devId: string) => {
    broadcastPcRef.current?.close();
    const pc = new RTCPeerConnection(RTC_CONFIG);
    broadcastPcRef.current = pc;

    pc.ontrack = (evt) => {
      setReceivingBroadcast(true);
      setTimeout(() => {
        if (broadcastVideoRef.current && evt.streams[0]) {
          broadcastVideoRef.current.srcObject = evt.streams[0];
        }
      }, 50);
    };
    pc.onicecandidate = (evt) => {
      if (evt.candidate) {
        wsRef.current?.send(
          JSON.stringify({ type: 'webrtc:broadcast-ice', payload: { candidate: evt.candidate } })
        );
      }
    };

    await pc.setRemoteDescription(new RTCSessionDescription(offer));
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    wsRef.current?.send(JSON.stringify({ type: 'webrtc:broadcast-answer', payload: { answer } }));
  };

  const connectWebSocket = useCallback(
    (token: string, sessCode: string, devId: string) => {
      if (reconnectTimerRef.current) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      wsRef.current?.close();

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        setWsConnected(true);
        ws.send(
          JSON.stringify({
            type: 'student:join',
            payload: { deviceToken: token, sessionCode: sessCode },
          })
        );
      };

      ws.onclose = () => {
        setWsConnected(false);
        // Verify session validity before reconnecting
        if (!sessionEnded && token) {
          reconnectTimerRef.current = window.setTimeout(async () => {
            try {
              const res = await fetch('/api/student/status', {
                headers: { Authorization: `Bearer ${token}` },
              });
              if (!res.ok) return;
              const data = await res.json();
              if (data.sessionEnded) {
                handleSessionTerminated('Phiên học đã hết hiệu lực hoặc đã kết thúc.');
                return;
              }
              if (data.approvalStatus) setApprovalStatus(data.approvalStatus);
              if (data.policy) setPolicy(data.policy);
              if (data.device) setDeviceConnectorConnected(Boolean(data.device.deviceConnectorConnected));
              connectWebSocket(token, sessCode, devId);
            } catch {
              // Retry on next cycle
            }
          }, 4000);
        }
      };

      ws.onmessage = async (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'session:ended') {
            handleSessionTerminated(msg.payload?.reason);
          } else if (msg.type === 'participant:approved') {
            setApprovalStatus('APPROVED');
            if (msg.payload?.sessionInfo) setSessionInfo(msg.payload.sessionInfo);
            if (msg.payload?.policy) setPolicy(msg.payload.policy);
            if (msg.payload?.device) {
              setDeviceConnectorConnected(Boolean(msg.payload.device.deviceConnectorConnected));
            }
          } else if (msg.type === 'participant:rejected') {
            setApprovalStatus('REJECTED');
            disconnectExtension();
            ws.close();
          } else if (msg.type === 'policy:update') {
            setPolicy(msg.payload);
            setSessionInfo((prev) => (prev ? { ...prev, mode: msg.payload.mode } : prev));
          } else if (msg.type === 'device:unlocked') {
            setLockedOverlay({ active: false });
          } else if (msg.type === 'access-request:resolved') {
            const r = msg.payload;
            setNotifications((prev) => [
              {
                id: `ar-${Date.now()}`,
                message: `Yêu cầu mở ${r.domain}: ${
                  r.status.startsWith('Approved')
                    ? 'Đã được giáo viên phê duyệt'
                    : 'Chưa được phê duyệt'
                }`,
                createdAt: Date.now(),
              },
              ...prev,
            ]);
          } else if (msg.type === 'command:execute') {
            const cmd = msg.payload;
            const status = 'Executed';
            const detail = 'Đã thực thi trên cổng học sinh';

            if (cmd.commandType === 'SEND_MESSAGE' && cmd.payload?.message) {
              setNotifications((prev) => [
                { id: cmd.id, message: String(cmd.payload.message), createdAt: Date.now() },
                ...prev,
              ]);
            } else if (cmd.commandType === 'OPEN_URL' && cmd.payload?.url) {
              const url = String(cmd.payload.url);
              setNotifications((prev) => [
                { id: cmd.id, message: `Giáo viên gửi liên kết học tập: ${url}`, createdAt: Date.now() },
                ...prev,
              ]);
              try {
                const host = new URL(url).hostname.replace(/^www\./, '');
                ws.send(JSON.stringify({ type: 'student:domain', payload: { domain: host } }));
              } catch {
                // ignore
              }
            } else if (cmd.commandType === 'LOCK_SCREEN') {
              const mins = Number(cmd.payload?.durationMinutes) || 3;
              setLockedOverlay({ active: true, expiresAt: Date.now() + mins * 60000 });
            } else if (cmd.commandType === 'UNLOCK_SCREEN') {
              setLockedOverlay({ active: false });
            } else if (cmd.commandType === 'REQUEST_SCREEN_SHARE') {
              setNotifications((prev) => [
                {
                  id: cmd.id,
                  message: 'Giáo viên mời bạn chia sẻ màn hình. Nhấn nút "Chia sẻ màn hình" để xác nhận.',
                  createdAt: Date.now(),
                },
                ...prev,
              ]);
            } else if (cmd.commandType === 'STOP_BROADCAST') {
              setReceivingBroadcast(false);
              broadcastPcRef.current?.close();
            }

            ws.send(JSON.stringify({ type: 'command:ack', payload: { commandId: cmd.id, status, detail } }));
          } else if (msg.type === 'webrtc:answer' && screenPcRef.current) {
            await screenPcRef.current.setRemoteDescription(new RTCSessionDescription(msg.payload.answer));
          } else if (msg.type === 'webrtc:ice' && screenPcRef.current && msg.payload.candidate) {
            await screenPcRef.current.addIceCandidate(new RTCIceCandidate(msg.payload.candidate));
          } else if (msg.type === 'webrtc:broadcast-offer') {
            await handleIncomingBroadcastOffer(msg.payload.offer, devId);
          } else if (msg.type === 'webrtc:broadcast-ice' && broadcastPcRef.current && msg.payload.candidate) {
            await broadcastPcRef.current.addIceCandidate(new RTCIceCandidate(msg.payload.candidate));
          } else if (msg.type === 'webrtc:broadcast-stop') {
            setReceivingBroadcast(false);
            broadcastPcRef.current?.close();
          }
        } catch {
          // Ignore parse error
        }
      };
    },
    [disconnectExtension, handleSessionTerminated, sessionEnded]
  );

  // Poll approval status while in Waiting Room (in case WebSocket missed a frame)
  useEffect(() => {
    if (approvalStatus !== 'PENDING_APPROVAL' || !deviceToken || sessionEnded) return;
    const poller = window.setInterval(async () => {
      try {
        const res = await fetch('/api/student/status', {
          headers: { Authorization: `Bearer ${deviceToken}` },
        });
        if (!res.ok) return;
        const data = await res.json();
        if (data.sessionEnded) {
          handleSessionTerminated('Phiên học đã kết thúc.');
          return;
        }
        if (data.approvalStatus && data.approvalStatus !== 'PENDING_APPROVAL') {
          setApprovalStatus(data.approvalStatus);
          if (data.policy) setPolicy(data.policy);
          if (data.device) setDeviceConnectorConnected(Boolean(data.device.deviceConnectorConnected));
        }
      } catch {
        // Ignore transient network issue
      }
    }, 3500);
    return () => window.clearInterval(poller);
  }, [approvalStatus, deviceToken, sessionEnded, handleSessionTerminated]);

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setJoining(true);
    setJoinError('');
    try {
      const cleanName = studentName.trim();
      const cleanCode = sessionCode.trim().toUpperCase();
      const cleanDevCode = deviceCode.trim().toUpperCase() || createDefaultDeviceCode();

      const res = await fetch('/api/student/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionCode: cleanCode,
          deviceCode: cleanDevCode,
          studentName: cleanName,
          browser: navigator.userAgent.includes('Edg') ? 'Edge' : 'Chrome',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không thể tham gia phiên học.');

      setDeviceCode(cleanDevCode);
      setDeviceId(data.deviceId);
      setDeviceToken(data.token);
      setApprovalStatus(data.approvalStatus || 'PENDING_APPROVAL');
      setSessionInfo(data.sessionInfo);
      setPolicy(data.policy);
      setDeviceConnectorConnected(Boolean(data.device?.deviceConnectorConnected));
      setSessionEnded(false);
      setRemainingMins(Math.max(0, Math.ceil((data.sessionInfo.endsAt - Date.now()) / 60000)));
      connectWebSocket(data.token, data.sessionInfo.code, data.deviceId);
      pingExtension();
    } catch (err: any) {
      setJoinError(err.message);
    } finally {
      setJoining(false);
    }
  };

  const startScreenShare = async () => {
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      screenStreamRef.current = stream;
      setSharingScreen(true);

      const pc = new RTCPeerConnection(RTC_CONFIG);
      screenPcRef.current = pc;
      stream.getTracks().forEach((track) => {
        pc.addTrack(track, stream);
        track.onended = () => stopScreenShare();
      });

      pc.onicecandidate = (evt) => {
        if (evt.candidate) {
          wsRef.current?.send(JSON.stringify({ type: 'webrtc:ice', payload: { candidate: evt.candidate } }));
        }
      };

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      wsRef.current?.send(JSON.stringify({ type: 'webrtc:offer', payload: { offer } }));
      wsRef.current?.send(JSON.stringify({ type: 'student:screen-state', payload: { screenSharing: true } }));
    } catch (err: any) {
      setNotifications((prev) => [
        {
          id: `err-${Date.now()}`,
          message:
            err?.name === 'NotAllowedError'
              ? 'Bạn đã hủy cấp quyền chia sẻ màn hình.'
              : 'Trình duyệt không hỗ trợ Screen Capture API.',
          createdAt: Date.now(),
        },
        ...prev,
      ]);
    }
  };

  const submitAccessRequest = async (domain: string, reason: string) => {
    if (!deviceToken || !sessionInfo || !deviceId) return;
    const res = await fetch('/api/extension/access-request', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${deviceToken}`,
      },
      body: JSON.stringify({
        sessionCode: sessionInfo.code,
        deviceId,
        domain,
        reason,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Gửi yêu cầu thất bại');
    setReqStatus('Đã gửi yêu cầu truy cập tới giáo viên.');
  };

  const openAllowedWebsite = (domain: string) => {
    const clean = domain.replace(/^https?:\/\//, '');
    if (policy && (policy.mode === 'FOCUS' || policy.mode === 'ASSESSMENT') && !policy.allowlist.includes(clean)) {
      setBlockedPreviewDomain(clean);
      return;
    }
    wsRef.current?.send(JSON.stringify({ type: 'student:domain', payload: { domain: clean } }));
    window.open(`https://${clean}`, '_blank', 'noopener,noreferrer');
  };

  // 1. Session Ended Screen
  if (sessionEnded) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center space-y-5">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 flex items-center justify-center">
            <CheckCircle2 className="w-7 h-7 text-emerald-600 dark:text-emerald-400" />
          </div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Phiên học đã kết thúc
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {sessionEndReason}
          </p>
          <button
            type="button"
            onClick={onExit}
            className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors"
          >
            Quay về trang chủ
          </button>
        </div>
      </div>
    );
  }

  // 2. Rejected Screen
  if (approvalStatus === 'REJECTED') {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center space-y-5">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-rose-50 dark:bg-rose-950/60 flex items-center justify-center">
            <XCircle className="w-7 h-7 text-rose-600 dark:text-rose-400" />
          </div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Yêu cầu tham gia chưa được chấp nhận
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Giáo viên đã từ chối yêu cầu tham gia phiên học đối với thiết bị này. Vui lòng kiểm tra lại họ tên hoặc mã phiên học.
          </p>
          <button
            type="button"
            onClick={onExit}
            className="w-full py-2.5 rounded-xl bg-slate-900 dark:bg-blue-600 text-white text-sm font-semibold transition-colors"
          >
            Quay lại
          </button>
        </div>
      </div>
    );
  }

  // 3. Student Join Session Form
  if (!sessionInfo) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-6">
        <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-7 shadow-sm space-y-5">
          <div className="flex items-center justify-between">
            <ClassFocusLogo variant="full" size={28} />
            <button
              type="button"
              onClick={onExit}
              className="text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
            >
              Quay lại
            </button>
          </div>

          <div>
            <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
              Tham gia lớp học – Student Join Session
            </h1>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Nhập họ và tên cùng mã phiên học 6 ký tự từ giáo viên để gửi yêu cầu vào phòng chờ lớp học.
            </p>
          </div>

          <form onSubmit={handleJoin} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Họ và tên học sinh
              </label>
              <input
                type="text"
                required
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                placeholder="VD: Nguyễn Minh Anh"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Mã phiên học (6 ký tự)
              </label>
              <input
                type="text"
                required
                maxLength={6}
                value={sessionCode}
                onChange={(e) => setSessionCode(e.target.value.toUpperCase())}
                placeholder="VD: CF8A26"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 font-mono text-sm uppercase tracking-widest focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Mã thiết bị / Tên laptop
              </label>
              <input
                type="text"
                required
                value={deviceCode}
                onChange={(e) => setDeviceCode(e.target.value.toUpperCase())}
                placeholder="VD: LAPTOP-01"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {joinError && (
              <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 p-3 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {joinError}
              </div>
            )}

            <button
              type="submit"
              disabled={joining}
              className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors"
            >
              {joining ? 'Đang gửi yêu cầu...' : 'Tham gia lớp học'}
            </button>
          </form>

          {/* Honest Extension Status Check before Joining */}
          <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3.5 text-xs space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold flex items-center gap-1.5 text-slate-800 dark:text-slate-200">
                <Puzzle className="w-4 h-4 text-blue-600" />
                ClassFocus Student Connect (MV3)
              </span>
              <span className={extInstalled ? 'text-emerald-600 font-semibold' : 'text-amber-600 font-semibold'}>
                {extInstalled ? 'Đã cài đặt' : 'Chưa phát hiện'}
              </span>
            </div>
            {!extInstalled && (
              <div className="space-y-2 text-[11px] text-slate-600 dark:text-slate-400">
                <p>
                  Học sinh chỉ cần cài Extension 1 lần trên Chrome/Edge để trình duyệt đồng bộ chính sách khi mở tab khác.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href="/api/extension/download"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-blue-600 text-white font-semibold"
                  >
                    <Download className="w-3.5 h-3.5" /> Tải Extension (.zip)
                  </a>
                  <button
                    type="button"
                    onClick={pingExtension}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold"
                  >
                    <RefreshCw className="w-3 h-3" /> Kiểm tra lại
                  </button>
                </div>
              </div>
            )}
          </div>

          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed border-t border-slate-200 dark:border-slate-800 pt-3">
            Nhập mã phiên học chỉ gửi yêu cầu vào phòng chờ và KHÔNG tự động cấp quyền quản lý toàn bộ laptop.
          </p>
        </div>
      </div>
    );
  }

  // 4. Waiting Room Pending Screen
  if (approvalStatus === 'PENDING_APPROVAL') {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-7 space-y-5 text-center shadow-sm">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-blue-50 dark:bg-blue-950/60 flex items-center justify-center">
            <Clock className="w-7 h-7 text-blue-600 dark:text-cyan-400" />
          </div>
          <div className="space-y-1.5">
            <span className="font-mono text-xs font-semibold text-blue-600 dark:text-cyan-400">
              Phòng chờ · Mã phiên {sessionInfo.code}
            </span>
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
              Đang chờ giáo viên chấp nhận
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Yêu cầu của <strong>{studentName}</strong> ({deviceCode}) đã được gửi tới giáo viên{' '}
              <strong>{sessionInfo.teacherName}</strong>. Màn hình sẽ tự động chuyển vào lớp ngay khi được duyệt.
            </p>
          </div>

          <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3.5 text-left text-xs space-y-1.5">
            <div className="flex justify-between">
              <span className="text-slate-500">Lớp / Môn:</span>
              <strong>{sessionInfo.className} · {sessionInfo.subject}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Bài học:</span>
              <strong className="truncate max-w-[200px]">{sessionInfo.topic}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Kết nối realtime:</span>
              <strong className={wsConnected ? 'text-emerald-600' : 'text-amber-600'}>
                {wsConnected ? 'Online' : 'Offline – Đang kết nối'}
              </strong>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Extension MV3:</span>
              <strong className={extInstalled ? 'text-emerald-600' : 'text-amber-600'}>
                {extInstalled ? 'Đã cài đặt' : 'Chưa cài đặt'}
              </strong>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              wsRef.current?.close();
              onExit();
            }}
            className="w-full py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Hủy yêu cầu &amp; Quay lại
          </button>
        </div>
      </div>
    );
  }

  // 5. Connected Student Workspace
  const verificationChecks = [
    {
      label: 'Đã tham gia phiên học',
      ok: approvalStatus === 'APPROVED',
      detail: approvalStatus === 'APPROVED' ? `Phiên ${sessionInfo.code} đã duyệt` : 'Chờ duyệt',
    },
    {
      label: 'Đã kết nối Extension',
      ok: extInstalled && extPaired,
      detail: extInstalled
        ? extPaired
          ? 'Student Connect MV3 đã liên kết'
          : 'Đang liên kết với phiên...'
        : 'Chưa phát hiện Extension trên trình duyệt',
    },
    {
      label: 'Đã cấp quyền chia sẻ màn hình',
      ok: sharingScreen,
      detail: sharingScreen ? 'WebRTC đang chia sẻ' : 'Chưa bật (cần bạn xác nhận)',
    },
    {
      label: 'Đã áp dụng chính sách website',
      ok: extInstalled && extPaired && extPolicyApplied,
      detail:
        extInstalled && extPaired && extPolicyApplied
          ? `Chế độ ${sessionInfo.mode} đang hiệu lực`
          : 'Chưa áp dụng qua Extension',
    },
    {
      label: 'Đã kết nối công cụ quản lý laptop',
      ok: deviceConnectorConnected,
      detail: deviceConnectorConnected
        ? 'Veyon / MDM nội bộ đã kết nối'
        : 'Chưa kết nối – Không cấp quyền OS từ mã phiên',
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Focus / Instruction Overlay */}
      {lockedOverlay.active && (
        <div className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl bg-slate-900 border border-slate-700 p-8 text-center text-white space-y-4">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-blue-600/20 border border-blue-500/40 flex items-center justify-center">
              <Lock className="w-7 h-7 text-cyan-400" />
            </div>
            <h2 className="font-display text-2xl font-bold tracking-tight">
              GIÁO VIÊN ĐANG HƯỚNG DẪN
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              Các em vui lòng tạm dừng thao tác và tập trung lắng nghe hướng dẫn trên bảng hoặc màn hình trình chiếu.
            </p>
            {lockedOverlay.expiresAt && (
              <p className="text-xs font-mono text-cyan-400 tabular-nums">
                Tự động mở lại sau {Math.max(0, Math.ceil((lockedOverlay.expiresAt - Date.now()) / 1000))} giây
              </p>
            )}
          </div>
        </div>
      )}

      {/* Simple Student Header */}
      <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-6 py-3.5">
        <div className="max-w-4xl mx-auto flex items-center justify-between gap-4">
          <ClassFocusLogo variant="full" size={28} />
          <div className="flex items-center gap-4 text-xs">
            <span className={wsConnected ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-rose-600 font-semibold'}>
              {wsConnected ? 'Đã kết nối' : 'Offline'}
            </span>
            <span className="font-semibold text-slate-700 dark:text-slate-200 hidden sm:inline">
              {studentName}
            </span>
            <span className="font-mono text-slate-500">{deviceCode}</span>
            <button
              type="button"
              onClick={() => {
                wsRef.current?.close();
                stopScreenShare();
                disconnectExtension();
                onExit();
              }}
              className="inline-flex items-center gap-1.5 text-slate-500 hover:text-rose-600"
            >
              <LogOut className="w-3.5 h-3.5" /> Rời phiên
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto p-6 space-y-6">
        {/* Background Tab Notice */}
        <div className="rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-blue-900 dark:text-blue-200">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-cyan-400 shrink-0" />
            <span>
              Bạn có thể mở các tab học tập khác trong trình duyệt mà không cần giữ tab ClassFocus ở màn hình chính; Extension sẽ duy trì kết nối nền.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowPrivacyScope((v) => !v)}
            className="font-semibold underline underline-offset-2 whitespace-nowrap shrink-0"
          >
            Xem phạm vi quản lý
          </button>
        </div>

        {showPrivacyScope && (
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 text-xs text-slate-600 dark:text-slate-300 space-y-2">
            <p className="font-semibold text-slate-900 dark:text-white">
              Cam kết quyền riêng tư &amp; phân tách quyền ClassFocus V2.0
            </p>
            <ul className="list-disc pl-5 space-y-1">
              <li>Chỉ đồng bộ tên miền website đang mở trong phiên học hiện tại.</li>
              <li>Không đọc tin nhắn, email, mật khẩu, biểu mẫu hay lịch sử cá nhân.</li>
              <li>Chỉ chia sẻ màn hình khi bạn chủ động nhấn nút &ldquo;Chia sẻ màn hình&rdquo;.</li>
              <li>Tham gia bằng mã phiên không tự động cấp quyền quản lý toàn bộ hệ điều hành laptop.</li>
            </ul>
          </div>
        )}

        {/* Extension Install Prompt when NOT installed */}
        {!extInstalled && (
          <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 p-5 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 font-bold text-amber-900 dark:text-amber-200">
                <Puzzle className="w-5 h-5 text-amber-600 shrink-0" />
                <span>Chưa cài đặt ClassFocus Student Connect Extension</span>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href="/api/extension/download"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold"
                >
                  <Download className="w-3.5 h-3.5" /> Tải Extension (.zip)
                </a>
                <button
                  type="button"
                  onClick={pingExtension}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 font-semibold"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Kiểm tra lại Extension
                </button>
              </div>
            </div>
            <ol className="list-decimal pl-5 space-y-1 text-amber-900/90 dark:text-amber-200/90 leading-relaxed">
              <li>Tải tệp ZIP Extension ở nút trên và giải nén vào một thư mục trên laptop.</li>
              <li>Mở <strong>chrome://extensions</strong> (hoặc <strong>edge://extensions</strong>) và bật <strong>Developer mode</strong>.</li>
              <li>Chọn <strong>Load unpacked</strong> trỏ vào thư mục vừa giải nén (chỉ cần cài 1 lần), sau đó nhấn <strong>Kiểm tra lại Extension</strong>.</li>
            </ol>
          </div>
        )}

        {/* 5 Honest Connection & Permission Verification States */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-display text-sm font-bold">
              Trạng thái xác thực kết nối &amp; phân quyền thực tế
            </h3>
            {extInstalled && !extPaired && deviceToken && (
              <button
                type="button"
                onClick={() =>
                  pairExtension(sessionInfo.code, deviceId!, deviceCode, studentName, deviceToken)
                }
                className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold"
              >
                Liên kết Extension ngay
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
            {verificationChecks.map((item) => (
              <div
                key={item.label}
                className={`rounded-xl border p-3 space-y-1 ${
                  item.ok
                    ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900'
                    : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="flex items-center gap-1.5 font-semibold">
                  {item.ok ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-slate-400 shrink-0" />
                  )}
                  <span className={item.ok ? 'text-emerald-900 dark:text-emerald-200' : 'text-slate-700 dark:text-slate-300'}>
                    {item.label}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                  {item.detail}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Teacher Broadcast Viewer */}
        {receivingBroadcast && (
          <div className="rounded-2xl bg-slate-900 border border-blue-500/40 p-4 space-y-3">
            <div className="flex items-center justify-between text-xs text-white">
              <span className="font-semibold flex items-center gap-2">
                <Eye className="w-4 h-4 text-cyan-400" />
                Màn hình đang trình chiếu từ giáo viên ({sessionInfo.teacherName})
              </span>
            </div>
            <video
              ref={broadcastVideoRef}
              autoPlay
              playsInline
              className="w-full rounded-xl bg-black aspect-video object-contain"
            />
          </div>
        )}

        {/* Blocked Preview if student tests a restricted domain */}
        {blockedPreviewDomain && (
          <div className="space-y-2">
            <BlockedWebsitePreview
              domain={blockedPreviewDomain}
              lessonTopic={sessionInfo.topic}
              teacherName={sessionInfo.teacherName}
              mode={sessionInfo.mode}
              remainingMinutes={remainingMins}
              allowlist={policy?.allowlist || []}
              onBackToLearning={() => setBlockedPreviewDomain(null)}
              onSubmitAccessRequest={submitAccessRequest}
            />
          </div>
        )}

        {/* Session Summary Card */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 grid grid-cols-2 md:grid-cols-5 gap-4">
          <div>
            <span className="text-xs text-slate-500 block">Học sinh</span>
            <strong className="text-sm font-bold">{studentName}</strong>
          </div>
          <div>
            <span className="text-xs text-slate-500 block">Lớp · Mã phiên</span>
            <strong className="text-sm font-bold">
              {sessionInfo.className} ·{' '}
              <span className="font-mono text-blue-600 dark:text-cyan-400">{sessionInfo.code}</span>
            </strong>
          </div>
          <div>
            <span className="text-xs text-slate-500 block">Giáo viên</span>
            <strong className="text-sm font-bold">{sessionInfo.teacherName}</strong>
          </div>
          <div>
            <span className="text-xs text-slate-500 block">Chế độ truy cập</span>
            <strong className="text-sm font-bold text-violet-600 dark:text-violet-400">
              {sessionInfo.mode}
            </strong>
          </div>
          <div>
            <span className="text-xs text-slate-500 block">Thời gian còn lại</span>
            <strong className="text-sm font-bold tabular-nums">{remainingMins} phút</strong>
          </div>
          <div className="col-span-2 md:col-span-5 pt-3 border-t border-slate-200 dark:border-slate-800">
            <span className="text-xs text-slate-500 block">Chủ đề bài học</span>
            <strong className="text-base font-semibold">
              {sessionInfo.subject}: {sessionInfo.topic}
            </strong>
          </div>
        </div>

        {/* 4 Clean Action Buttons */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => openAllowedWebsite(policy?.allowlist[0] || 'aistudio.google.com')}
            className="p-4 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white text-left space-y-1.5 transition-colors"
          >
            <Globe className="w-5 h-5" />
            <span className="block text-sm font-semibold">Mở website học tập</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setReqStatus('');
              setShowRequestModal((v) => !v);
            }}
            className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-500 text-left space-y-1.5 transition-colors"
          >
            <Send className="w-5 h-5 text-cyan-600 dark:text-cyan-400" />
            <span className="block text-sm font-semibold">Yêu cầu truy cập web</span>
          </button>

          <button
            type="button"
            onClick={sharingScreen ? stopScreenShare : startScreenShare}
            className={`p-4 rounded-2xl border text-left space-y-1.5 transition-colors ${
              sharingScreen
                ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-500 text-emerald-800 dark:text-emerald-200'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-blue-500'
            }`}
          >
            {sharingScreen ? (
              <StopCircle className="w-5 h-5 text-emerald-600" />
            ) : (
              <MonitorUp className="w-5 h-5 text-blue-600" />
            )}
            <span className="block text-sm font-semibold">
              {sharingScreen ? 'Dừng chia sẻ màn hình' : 'Chia sẻ màn hình'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowPrivacyScope((v) => !v)}
            className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-500 text-left space-y-1.5 transition-colors"
          >
            <Laptop className="w-5 h-5 text-slate-600 dark:text-slate-300" />
            <span className="block text-sm font-semibold">Xem phạm vi quản lý</span>
          </button>
        </div>

        {/* Access Request Form */}
        {showRequestModal && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await submitAccessRequest(reqDomain, reqReason);
                setReqDomain('');
                setReqReason('');
              } catch (err: any) {
                setReqStatus(err.message);
              }
            }}
            className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3"
          >
            <h3 className="font-display text-sm font-bold">Gửi yêu cầu mở website tới giáo viên</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={reqDomain}
                onChange={(e) => setReqDomain(e.target.value)}
                placeholder="Tên miền (vd: youtube.com)"
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm"
              />
              <input
                type="text"
                required
                value={reqReason}
                onChange={(e) => setReqReason(e.target.value)}
                placeholder="Mục đích sử dụng phục vụ bài học..."
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm"
              />
            </div>
            <div className="flex items-center justify-between gap-3">
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
              >
                Gửi yêu cầu
              </button>
              {reqStatus && <span className="text-xs text-emerald-600 font-medium">{reqStatus}</span>}
            </div>
          </form>
        )}

        {/* Allowed Websites & Teacher Notifications */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
            <h3 className="font-display text-sm font-bold">Website được phép trong phiên học</h3>
            {(!policy?.allowlist || policy.allowlist.length === 0) ? (
              <p className="text-xs text-slate-500">Chế độ hiện tại chưa giới hạn danh sách website cụ thể.</p>
            ) : (
              <div className="space-y-2">
                {policy.allowlist.map((domain) => (
                  <button
                    key={domain}
                    type="button"
                    onClick={() => openAllowedWebsite(domain)}
                    className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 hover:bg-blue-50 dark:hover:bg-blue-950/40 border border-slate-200/80 dark:border-slate-800 text-xs font-mono text-blue-600 dark:text-cyan-400 transition-colors"
                  >
                    <span>{domain}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
            <h3 className="font-display text-sm font-bold flex items-center gap-2">
              <Bell className="w-4 h-4 text-blue-600" />
              Thông báo từ giáo viên
            </h3>
            {notifications.length === 0 ? (
              <p className="text-xs text-slate-500">Chưa có thông báo mới từ giáo viên.</p>
            ) : (
              <div className="space-y-2 max-h-52 overflow-y-auto">
                {notifications.map((n) => (
                  <div
                    key={n.id}
                    className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 p-3 text-xs space-y-1"
                  >
                    <p className="text-slate-800 dark:text-slate-100 font-medium">{n.message}</p>
                    <span className="text-[11px] text-slate-400 tabular-nums">
                      {new Date(n.createdAt).toLocaleTimeString('vi-VN')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};
