import type { Server as HttpServer } from 'http';
import { WebSocket, WebSocketServer } from 'ws';
import {
  categorizeDomainHeuristic,
  evaluateDomainAgainstPolicy,
  getDb,
  saveDb,
  verifyAuthToken,
  verifyDeviceToken,
} from './store.js';
import type { ApprovalStatus, ClassroomSession, LiveDeviceState, SessionReport, WebsiteEvent } from './types.js';
import crypto from 'crypto';

interface ClientMeta {
  ws: WebSocket;
  role: 'TEACHER' | 'STUDENT' | 'UNKNOWN';
  sessionCode?: string;
  deviceId?: string;
}

const clients = new Set<ClientMeta>();
const deviceSockets = new Map<string, WebSocket>();
const teacherSockets = new Map<string, Set<WebSocket>>();

export function broadcastToTeachers(sessionCode: string, eventType: string, payload: unknown): void {
  const set = teacherSockets.get(sessionCode);
  if (!set) return;
  const msg = JSON.stringify({ type: eventType, payload });
  for (const ws of set) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(msg);
    }
  }
}

export function sendToDevice(deviceId: string, eventType: string, payload: unknown): boolean {
  const ws = deviceSockets.get(deviceId);
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ type: eventType, payload }));
    return true;
  }
  return false;
}

export function broadcastToSessionDevices(
  sessionCode: string,
  eventType: string,
  payload: unknown
): void {
  const msg = JSON.stringify({ type: eventType, payload });
  for (const c of clients) {
    if (c.role === 'STUDENT' && c.sessionCode === sessionCode && c.ws.readyState === WebSocket.OPEN) {
      c.ws.send(msg);
    }
  }
}

export function getRealtimeStats() {
  return {
    connectedClients: clients.size,
    connectedTeachers: Array.from(teacherSockets.values()).reduce((sum, s) => sum + s.size, 0),
    connectedStudents: deviceSockets.size,
  };
}

export function endClassroomSession(
  session: ClassroomSession,
  reason: string
): SessionReport {
  const db = getDb();
  const now = Date.now();
  session.status = 'ENDED';
  session.endedAt = now;
  session.admissionLocked = true;
  session.broadcasting = false;
  session.policy.active = false;
  session.policy.mode = 'FREE';
  session.policy.updatedAt = now;

  const sessionDevices = Object.values(db.liveDevices).filter((d) => d.sessionId === session.id);
  for (const dev of sessionDevices) {
    dev.locked = false;
    dev.lockExpiresAt = undefined;
    dev.receivingBroadcast = false;
    dev.screenSharing = false;
    dev.policyApplied = false;
    dev.status = dev.online ? 'Online' : 'Offline';
    broadcastToTeachers(session.code, 'device:update', dev);
  }

  const approvedDevices = sessionDevices.filter((d) => d.approvalStatus === 'APPROVED');
  const events = db.websiteEvents.filter((e) => e.sessionId === session.id);
  const commands = db.commands.filter((c) => c.sessionId === session.id);
  const requests = db.accessRequests.filter((r) => r.sessionId === session.id);

  const domainCounts = new Map<string, { count: number; category: WebsiteEvent['category'] }>();
  for (const ev of events) {
    const prev = domainCounts.get(ev.domain) || { count: 0, category: ev.category };
    domainCounts.set(ev.domain, { count: prev.count + 1, category: ev.category });
  }
  const topDomains = Array.from(domainCounts.entries())
    .map(([domain, info]) => ({ domain, count: info.count, category: info.category }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  const existingReport = db.reports.find((r) => r.sessionId === session.id);
  const report: SessionReport =
    existingReport || {
      id: `rep-${crypto.randomUUID().slice(0, 8)}`,
      sessionId: session.id,
      className: session.className,
      subject: session.subject,
      topic: session.topic,
      teacherName: session.teacherName,
      durationMinutes: Math.max(1, Math.round((now - session.startedAt) / 60000)),
      startedAt: session.startedAt,
      endedAt: now,
      totalDevices: approvedDevices.length,
      connectedDevices: approvedDevices.filter((d) => d.online).length,
      disconnectedDevices: approvedDevices.filter((d) => !d.online).length,
      totalCommands: commands.length,
      executedCommands: commands.filter((c) => c.status === 'Executed').length,
      failedCommands: commands.filter((c) => c.status === 'Failed' || c.status === 'Expired').length,
      blockedAttempts: events.filter((e) => e.status === 'Blocked').length,
      accessRequestsTotal: requests.length,
      accessRequestsApproved: requests.filter((r) => r.status.startsWith('Approved')).length,
      topDomains,
      teacherNotes: '',
      createdAt: now,
    };

  if (!existingReport) {
    db.reports.unshift(report);
  }
  saveDb();

  broadcastToSessionDevices(session.code, 'webrtc:broadcast-stop', {});
  broadcastToSessionDevices(session.code, 'session:ended', { reason });
  broadcastToTeachers(session.code, 'session:updated', session);
  return report;
}

export function attachWebSocketServer(server: HttpServer): void {
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const meta: ClientMeta = { ws, role: 'UNKNOWN' };
    clients.add(meta);

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as { type: string; payload?: any };
        handleWsMessage(meta, msg);
      } catch {
        // Ignore malformed packets
      }
    });

    ws.on('close', () => {
      clients.delete(meta);
      if (meta.role === 'TEACHER' && meta.sessionCode) {
        teacherSockets.get(meta.sessionCode)?.delete(ws);
      }
      if (meta.role === 'STUDENT' && meta.deviceId) {
        if (deviceSockets.get(meta.deviceId) === ws) {
          deviceSockets.delete(meta.deviceId);
        }
        const db = getDb();
        const dev = db.liveDevices[meta.deviceId];
        if (dev) {
          dev.online = false;
          dev.status = 'Offline';
          dev.screenSharing = false;
          dev.lastSeen = Date.now();
          saveDb();
          if (meta.sessionCode) {
            broadcastToTeachers(meta.sessionCode, 'device:update', dev);
          }
        }
      }
    });
  });

  // Periodic sweep: auto-end expired sessions, mark expired commands, unlock expired screen locks, mark stale offline devices
  setInterval(() => {
    const db = getDb();
    const now = Date.now();
    let changed = false;

    for (const sess of db.sessions) {
      if (sess.status === 'ACTIVE' && now >= sess.endsAt) {
        endClassroomSession(
          sess,
          'Đã hết thời lượng tiết học. Hệ thống tự động kết thúc phiên và gỡ bỏ toàn bộ giới hạn tạm thời.'
        );
        changed = true;
      }
    }

    for (const cmd of db.commands) {
      if ((cmd.status === 'Pending' || cmd.status === 'Sent') && now > cmd.expiresAt) {
        cmd.status = 'Expired';
        cmd.executionResult = 'Lệnh đã hết hạn do thiết bị không phản hồi kịp thời.';
        changed = true;
        const session = db.sessions.find((s) => s.id === cmd.sessionId);
        if (session) {
          broadcastToTeachers(session.code, 'command:update', cmd);
        }
      }
    }

    for (const dev of Object.values(db.liveDevices)) {
      if (dev.locked && dev.lockExpiresAt && now > dev.lockExpiresAt) {
        dev.locked = false;
        dev.lockExpiresAt = undefined;
        dev.status = dev.online ? 'Online' : 'Offline';
        changed = true;
        broadcastToTeachers(dev.sessionCode, 'device:update', dev);
        sendToDevice(dev.deviceId, 'device:unlocked', { reason: 'Hết thời gian khóa tự động' });
      }
      if (dev.online && now - dev.lastSeen > 60000 && !deviceSockets.has(dev.deviceId)) {
        dev.online = false;
        dev.status = 'Offline';
        changed = true;
        broadcastToTeachers(dev.sessionCode, 'device:update', dev);
      }
    }

    if (changed) saveDb();
  }, 5000);
}

function handleWsMessage(meta: ClientMeta, msg: { type: string; payload?: any }) {
  const db = getDb();
  const payload = msg.payload || {};

  if (msg.type === 'teacher:subscribe') {
    const tokenPayload = verifyAuthToken(payload.token);
    if (!tokenPayload || (tokenPayload.role !== 'TEACHER' && tokenPayload.role !== 'ADMIN')) {
      meta.ws.send(JSON.stringify({ type: 'error', payload: 'Không có quyền giáo viên.' }));
      return;
    }
    const sessionCode = String(payload.sessionCode || '').toUpperCase();
    if (!sessionCode) return;
    meta.role = 'TEACHER';
    meta.sessionCode = sessionCode;
    if (!teacherSockets.has(sessionCode)) {
      teacherSockets.set(sessionCode, new Set());
    }
    teacherSockets.get(sessionCode)!.add(meta.ws);

    const session = db.sessions.find((s) => s.code === sessionCode);
    const devices = Object.values(db.liveDevices).filter((d) => d.sessionCode === sessionCode);
    meta.ws.send(
      JSON.stringify({
        type: 'session:sync',
        payload: {
          session,
          devices,
          accessRequests: db.accessRequests.filter((r) => r.sessionId === session?.id),
          commands: db.commands.filter((c) => c.sessionId === session?.id).slice(0, 50),
          events: db.websiteEvents.filter((e) => e.sessionId === session?.id).slice(0, 100),
        },
      })
    );
    return;
  }

  if (msg.type === 'student:join') {
    const devToken = verifyDeviceToken(payload.deviceToken);
    if (!devToken) {
      meta.ws.send(JSON.stringify({ type: 'error', payload: 'Token thiết bị không hợp lệ.' }));
      return;
    }
    const session = db.sessions.find((s) => s.code === devToken.sessionCode);
    if (!session || session.status !== 'ACTIVE' || Date.now() >= session.endsAt) {
      if (session && session.status === 'ACTIVE' && Date.now() >= session.endsAt) {
        endClassroomSession(session, 'Phiên học đã hết thời lượng và tự động kết thúc.');
      }
      meta.ws.send(JSON.stringify({ type: 'session:ended', payload: { reason: 'Phiên học đã hết hạn hoặc không còn hoạt động.' } }));
      return;
    }

    const existing = db.liveDevices[devToken.deviceId];
    if (!existing) {
      meta.ws.send(JSON.stringify({ type: 'error', payload: 'Thiết bị chưa tham gia phiên học.' }));
      return;
    }
    if (existing.approvalStatus === 'REJECTED') {
      meta.ws.send(JSON.stringify({ type: 'participant:rejected', payload: { reason: 'Giáo viên đã từ chối yêu cầu tham gia.' } }));
      return;
    }

    meta.role = 'STUDENT';
    meta.sessionCode = session.code;
    meta.deviceId = devToken.deviceId;
    deviceSockets.set(devToken.deviceId, meta.ws);

    existing.online = true;
    existing.joinedSession = true;
    existing.lastSeen = Date.now();
    existing.status = existing.locked
      ? 'Locked'
      : session.mode === 'FOCUS' || session.mode === 'ASSESSMENT'
      ? 'Focus Mode'
      : 'Online';
    saveDb();
    broadcastToTeachers(session.code, 'device:update', existing);

    if (existing.approvalStatus === 'APPROVED') {
      meta.ws.send(
        JSON.stringify({
          type: 'policy:update',
          payload: session.policy,
        })
      );

      // Deliver any pending commands immediately
      const pending = db.commands.filter(
        (c) =>
          c.targetDeviceId === devToken.deviceId &&
          c.sessionId === session.id &&
          c.status === 'Pending' &&
          Date.now() <= c.expiresAt
      );
      for (const cmd of pending) {
        cmd.status = 'Sent';
        meta.ws.send(JSON.stringify({ type: 'command:execute', payload: cmd }));
        broadcastToTeachers(session.code, 'command:update', cmd);
      }
      saveDb();
    }
    return;
  }

  if (msg.type === 'student:domain' && meta.role === 'STUDENT' && meta.deviceId && meta.sessionCode) {
    const session = db.sessions.find(
      (s) => s.code === meta.sessionCode && s.status === 'ACTIVE' && Date.now() < s.endsAt
    );
    const dev = db.liveDevices[meta.deviceId];
    if (!session || !dev || dev.approvalStatus !== 'APPROVED') return;

    const domain = String(payload.domain || '').trim().toLowerCase();
    if (!domain) return;
    const h = categorizeDomainHeuristic(domain);
    const evalStatus = evaluateDomainAgainstPolicy(domain, session.policy);

    dev.currentDomain = domain;
    dev.websiteCategory = h.category;
    dev.aiRecommendation = h.recommendation;
    dev.lastSeen = Date.now();
    dev.online = true;
    if (!dev.locked) {
      dev.status =
        evalStatus === 'Needs Review'
          ? 'Needs Review'
          : session.mode === 'FOCUS' || session.mode === 'ASSESSMENT'
          ? 'Focus Mode'
          : 'Online';
    }

    const evt: WebsiteEvent = {
      id: `evt-${crypto.randomUUID().slice(0, 8)}`,
      sessionId: session.id,
      deviceId: dev.deviceId,
      deviceCode: dev.deviceCode,
      studentName: dev.studentName,
      domain,
      category: h.category,
      status: evalStatus,
      aiRecommendation: h.recommendation,
      timestamp: Date.now(),
    };
    db.websiteEvents.unshift(evt);
    if (db.websiteEvents.length > 500) db.websiteEvents = db.websiteEvents.slice(0, 500);
    saveDb();

    broadcastToTeachers(session.code, 'device:update', dev);
    broadcastToTeachers(session.code, 'website:event', evt);
    return;
  }

  if (msg.type === 'student:screen-state' && meta.role === 'STUDENT' && meta.deviceId && meta.sessionCode) {
    const dev = db.liveDevices[meta.deviceId];
    if (dev) {
      dev.screenSharing = Boolean(payload.screenSharing);
      dev.capabilities.screenView = dev.screenSharing ? 'Available' : 'Permission Required';
      saveDb();
      broadcastToTeachers(meta.sessionCode, 'device:update', dev);
    }
    return;
  }

  if (msg.type === 'command:ack' && meta.role === 'STUDENT' && meta.deviceId && meta.sessionCode) {
    const cmd = db.commands.find(
      (c) => c.id === payload.commandId && c.targetDeviceId === meta.deviceId
    );
    if (cmd && cmd.status !== 'Expired') {
      cmd.status = payload.status || 'Executed';
      cmd.executionResult = payload.detail || 'Đã xác nhận';
      saveDb();
      broadcastToTeachers(meta.sessionCode, 'command:update', cmd);
    }
    return;
  }

  // WebRTC Signaling between Teacher & Student
  if (msg.type.startsWith('webrtc:')) {
    if (meta.role === 'TEACHER' && meta.sessionCode) {
      if (payload.targetDeviceId) {
        sendToDevice(payload.targetDeviceId, msg.type, {
          ...payload,
          from: 'teacher',
        });
      } else {
        broadcastToSessionDevices(meta.sessionCode, msg.type, {
          ...payload,
          from: 'teacher',
        });
      }
    } else if (meta.role === 'STUDENT' && meta.sessionCode && meta.deviceId) {
      broadcastToTeachers(meta.sessionCode, msg.type, {
        ...payload,
        deviceId: meta.deviceId,
      });
    }
  }
}

export function registerOrUpdateLiveDevice(
  sessionCode: string,
  deviceCode: string,
  studentName?: string,
  browser: LiveDeviceState['browser'] = 'Chrome',
  extensionConnected = false,
  initialApprovalStatus: ApprovalStatus = 'PENDING_APPROVAL'
): LiveDeviceState | null {
  const db = getDb();
  const session = db.sessions.find(
    (s) => s.code === sessionCode && s.status === 'ACTIVE' && Date.now() < s.endsAt
  );
  if (!session) return null;

  const existing = Object.values(db.liveDevices).find(
    (d) => d.sessionId === session.id && d.deviceCode.toLowerCase() === deviceCode.toLowerCase()
  );

  // Respect teacher rejection
  if (existing?.approvalStatus === 'REJECTED') {
    return existing;
  }

  const deviceId = existing?.deviceId || `dev-${crypto.randomUUID().slice(0, 8)}`;
  const approvalStatus: ApprovalStatus = existing?.approvalStatus || initialApprovalStatus;
  const extConnected = extensionConnected || existing?.extensionConnected || false;
  const connectorConnected = db.connector.status === 'Connected';

  const dev: LiveDeviceState = {
    deviceId,
    deviceCode,
    studentName: studentName || existing?.studentName,
    sessionId: session.id,
    sessionCode: session.code,
    approvalStatus,
    status: existing?.locked
      ? 'Locked'
      : session.mode === 'FOCUS' || session.mode === 'ASSESSMENT'
      ? 'Focus Mode'
      : 'Online',
    online: existing?.online ?? false,
    joinedSession: true,
    lastSeen: Date.now(),
    currentDomain: existing?.currentDomain || 'classfocus.local',
    websiteCategory: existing?.websiteCategory || 'Education',
    aiRecommendation: existing?.aiRecommendation || 'Recommended Allow',
    browser,
    policyVersion: session.policy.version,
    policyAcknowledged: existing?.policyAcknowledged || false,
    policyApplied: existing?.policyApplied || false,
    locked: existing?.locked || false,
    lockExpiresAt: existing?.lockExpiresAt,
    screenSharing: existing?.screenSharing || false,
    receivingBroadcast: approvalStatus === 'APPROVED' ? session.broadcasting : false,
    extensionConnected: extConnected,
    deviceConnectorConnected: connectorConnected,
    capabilities: {
      screenView: existing?.screenSharing ? 'Available' : 'Permission Required',
      screenLock: connectorConnected ? 'Available' : 'Not Configured',
      screenUnlock: connectorConnected ? 'Available' : 'Not Configured',
      teacherBroadcast: 'Available',
      remoteAssistance: connectorConnected ? 'Available' : 'Not Configured',
      browserControl: extConnected ? 'Available' : 'Permission Required',
      sendMessage: 'Available',
    },
  };

  db.liveDevices[deviceId] = dev;
  saveDb();
  broadcastToTeachers(session.code, 'device:update', dev);
  return dev;
}
