import 'dotenv/config';
import crypto from 'crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import http from 'http';
import JSZip from 'jszip';
import path from 'path';
import {
  askCopilotWithAI,
  classifyWebsiteWithAI,
  generatePolicyWithAI,
  generateSessionReportWithAI,
  getGeminiHealthStatus,
} from './server/gemini.js';
import {
  attachWebSocketServer,
  broadcastToSessionDevices,
  broadcastToTeachers,
  endClassroomSession,
  getRealtimeStats,
  registerOrUpdateLiveDevice,
  sendToDevice,
} from './server/realtime.js';
import {
  appendAuditLog,
  categorizeDomainHeuristic,
  evaluateDomainAgainstPolicy,
  getDb,
  hashPassword,
  POLICY_LIBRARY,
  saveDb,
  signAuthToken,
  signDeviceToken,
  verifyAuthToken,
  verifyDeviceToken,
  verifyPassword,
  type AuthTokenPayload,
} from './server/store.js';
import type {
  AccessMode,
  AccessRequest,
  Classroom,
  ClassroomSession,
  CommandType,
  DeviceCommand,
  EnrolledDevice,
  ImpactMeasurement,
  SessionReport,
  UserAccount,
  UserRole,
  WebsiteEvent,
} from './server/types.js';

const PORT = 3000;
const app = express();
app.use(express.json({ limit: '1mb' }));

// Simple sliding-window rate limiter for auth & AI routes
const rateBuckets = new Map<string, number[]>();
function rateLimit(maxReqs: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.ip || 'local'}:${req.path}`;
    const now = Date.now();
    const list = (rateBuckets.get(key) || []).filter((t) => now - t < windowMs);
    if (list.length >= maxReqs) {
      res.status(429).json({ error: 'Quá nhiều yêu cầu. Vui lòng thử lại sau ít giây.' });
      return;
    }
    list.push(now);
    rateBuckets.set(key, list);
    next();
  };
}

interface AuthedRequest extends Request {
  user?: AuthTokenPayload;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  const payload = verifyAuthToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.' });
    return;
  }
  req.user = payload;
  next();
}

function requireRole(roles: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) {
      res.status(403).json({ error: 'Bạn không có quyền thực hiện thao tác này.' });
      return;
    }
    next();
  };
}

function generateSessionCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = 'CF';
  for (let i = 0; i < 4; i++) {
    code += chars[crypto.randomInt(0, chars.length)];
  }
  return code;
}

// ==========================================
// SYSTEM HEALTH & POLICY LIBRARY
// ==========================================
app.get('/api/health', (_req, res) => {
  const db = getDb();
  const rt = getRealtimeStats();
  const activeSessions = db.sessions.filter((s) => s.status === 'ACTIVE');
  const onlineDevices = Object.values(db.liveDevices).filter((d) => d.online);
  const extensionDevices = onlineDevices.filter((d) => d.extensionConnected);

  res.json({
    backendStatus: 'Connected',
    databaseStatus: 'Connected',
    geminiStatus: getGeminiHealthStatus(),
    extensionStatus: extensionDevices.length > 0 ? 'Connected' : 'Disconnected',
    connectorStatus: db.connector.status,
    webrtcStatus: 'Connected',
    connectedDevices: onlineDevices.length,
    activeSessions: activeSessions.length,
    realtime: rt,
    connector: db.connector,
  });
});

app.get('/api/policy-library', (_req, res) => {
  res.json({ presets: POLICY_LIBRARY });
});

// ==========================================
// AUTHENTICATION & ACCOUNT MANAGEMENT
// ==========================================
app.get('/api/auth/status', (_req, res) => {
  const db = getDb();
  const envPassSet = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim());
  res.json({
    adminConfigured: envPassSet || db.adminClaimed,
    needsAdminSetup: !envPassSet && !db.adminClaimed,
  });
});

app.post('/api/auth/claim-admin', rateLimit(10, 60000), (req, res) => {
  const db = getDb();
  const envPassSet = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim());
  if (envPassSet || db.adminClaimed) {
    res.status(403).json({ error: 'Tài khoản quản trị viên đã được thiết lập.' });
    return;
  }
  const { email, name, password } = req.body || {};
  if (!email || !password || String(password).length < 6) {
    res.status(400).json({ error: 'Vui lòng nhập email hợp lệ và mật khẩu tối thiểu 6 ký tự.' });
    return;
  }

  const adminUser: UserAccount = {
    id: `admin-${crypto.randomUUID().slice(0, 8)}`,
    email: String(email).trim().toLowerCase(),
    name: String(name || 'Quản trị viên IT').trim(),
    role: 'ADMIN',
    schoolId: 'fpt-schools-hanam',
    passwordHash: hashPassword(String(password)),
    provider: 'local',
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  db.users.push(adminUser);
  db.adminClaimed = true;
  saveDb();
  appendAuditLog(
    { id: adminUser.id, name: adminUser.name, role: 'ADMIN' },
    'ADMIN_BOOTSTRAP',
    adminUser.email,
    'Thiết lập tài khoản Quản trị viên lần đầu'
  );

  const token = signAuthToken({
    userId: adminUser.id,
    role: 'ADMIN',
    name: adminUser.name,
    email: adminUser.email,
    schoolId: adminUser.schoolId,
  });
  res.json({
    token,
    user: { id: adminUser.id, email: adminUser.email, name: adminUser.name, role: adminUser.role, schoolId: adminUser.schoolId },
  });
});

app.post('/api/auth/register', rateLimit(20, 60000), (req, res) => {
  const db = getDb();
  const { email, name, password, role } = req.body || {};

  // Strictly block self-elevation to ADMIN
  const safeRole: UserRole = role === 'STUDENT' ? 'STUDENT' : 'TEACHER';
  if (!email || !name || !password || String(password).length < 6) {
    res.status(400).json({ error: 'Vui lòng điền đầy đủ họ tên, email và mật khẩu (>= 6 ký tự).' });
    return;
  }
  const cleanEmail = String(email).trim().toLowerCase();
  if (db.users.some((u) => u.email === cleanEmail)) {
    res.status(409).json({ error: 'Email đã tồn tại trong hệ thống.' });
    return;
  }

  const user: UserAccount = {
    id: `usr-${crypto.randomUUID().slice(0, 8)}`,
    email: cleanEmail,
    name: String(name).trim(),
    role: safeRole,
    schoolId: 'fpt-schools-hanam',
    passwordHash: hashPassword(String(password)),
    provider: 'local',
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  db.users.push(user);
  saveDb();

  const token = signAuthToken({
    userId: user.id,
    role: user.role,
    name: user.name,
    email: user.email,
    schoolId: user.schoolId,
  });

  res.json({
    token,
    user: { id: user.id, email: user.email, name: user.name, role: user.role, schoolId: user.schoolId },
  });
});

app.post('/api/auth/login', rateLimit(30, 60000), (req, res) => {
  const db = getDb();
  const { email, password, provider, requestedRole } = req.body || {};

  // Admin login via env ADMIN_PASSCODE or stored Admin hash
  if (requestedRole === 'ADMIN') {
    const envPass = process.env.ADMIN_PASSCODE?.trim();
    if (envPass) {
      if (password !== envPass) {
        res.status(401).json({ error: 'Mật khẩu quản trị viên không chính xác.' });
        return;
      }
      const adminUser = db.users.find((u) => u.role === 'ADMIN') || {
        id: 'admin-env',
        email: String(email || 'admin@fpt.edu.vn'),
        name: 'Quản trị viên Hệ thống',
        role: 'ADMIN' as const,
        schoolId: 'fpt-schools-hanam',
      };
      const token = signAuthToken({
        userId: adminUser.id,
        role: 'ADMIN',
        name: adminUser.name,
        email: adminUser.email,
        schoolId: adminUser.schoolId,
      });
      res.json({
        token,
        user: { id: adminUser.id, email: adminUser.email, name: adminUser.name, role: 'ADMIN', schoolId: adminUser.schoolId },
      });
      return;
    }

    const adminAccount = db.users.find(
      (u) => u.role === 'ADMIN' && (!email || u.email === String(email).trim().toLowerCase())
    );
    if (!adminAccount || !adminAccount.passwordHash || !verifyPassword(String(password || ''), adminAccount.passwordHash)) {
      res.status(401).json({ error: 'Thông tin đăng nhập quản trị viên không hợp lệ.' });
      return;
    }
    const token = signAuthToken({
      userId: adminAccount.id,
      role: 'ADMIN',
      name: adminAccount.name,
      email: adminAccount.email,
      schoolId: adminAccount.schoolId,
    });
    res.json({
      token,
      user: { id: adminAccount.id, email: adminAccount.email, name: adminAccount.name, role: 'ADMIN', schoolId: adminAccount.schoolId },
    });
    return;
  }

  // Google Educator sign-in (restricted to TEACHER/STUDENT, never ADMIN)
  if (provider === 'google') {
    const cleanEmail = String(email || 'annth3@fpt.edu.vn').trim().toLowerCase();
    let user = db.users.find((u) => u.email === cleanEmail);
    if (!user) {
      user = {
        id: `usr-${crypto.randomUUID().slice(0, 8)}`,
        email: cleanEmail,
        name: String(req.body.name || cleanEmail.split('@')[0]),
        role: requestedRole === 'STUDENT' ? 'STUDENT' : 'TEACHER',
        schoolId: 'fpt-schools-hanam',
        provider: 'google',
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      db.users.push(user);
      saveDb();
    }
    if (user.role === 'ADMIN') {
      res.status(403).json({ error: 'Tài khoản quản trị viên yêu cầu xác thực mật khẩu.' });
      return;
    }
    const token = signAuthToken({
      userId: user.id,
      role: user.role,
      name: user.name,
      email: user.email,
      schoolId: user.schoolId,
    });
    res.json({
      token,
      user: { id: user.id, email: user.email, name: user.name, role: user.role, schoolId: user.schoolId },
    });
    return;
  }

  // Standard email + password login
  const cleanEmail = String(email || '').trim().toLowerCase();
  const user = db.users.find((u) => u.email === cleanEmail);
  if (!user || !user.passwordHash || !verifyPassword(String(password || ''), user.passwordHash)) {
    res.status(401).json({ error: 'Email hoặc mật khẩu không đúng.' });
    return;
  }

  const token = signAuthToken({
    userId: user.id,
    role: user.role,
    name: user.name,
    email: user.email,
    schoolId: user.schoolId,
  });
  res.json({
    token,
    user: { id: user.id, email: user.email, name: user.name, role: user.role, schoolId: user.schoolId },
  });
});

app.get('/api/users', requireAuth, requireRole(['ADMIN']), (_req, res) => {
  const db = getDb();
  res.json({
    users: db.users.map((u) => ({
      id: u.id,
      email: u.email,
      name: u.name,
      role: u.role,
      schoolId: u.schoolId,
      provider: u.provider,
      createdAt: u.createdAt,
    })),
  });
});

app.patch('/api/users/:id/role', requireAuth, requireRole(['ADMIN']), (req: AuthedRequest, res) => {
  const db = getDb();
  const user = db.users.find((u) => u.id === req.params.id);
  if (!user) {
    res.status(404).json({ error: 'Không tìm thấy tài khoản.' });
    return;
  }
  const newRole = req.body?.role;
  if (!['TEACHER', 'STUDENT', 'ADMIN'].includes(newRole)) {
    res.status(400).json({ error: 'Vai trò không hợp lệ.' });
    return;
  }
  user.role = newRole;
  user.updatedAt = Date.now();
  saveDb();
  appendAuditLog(
    { id: req.user!.userId, name: req.user!.name, role: req.user!.role },
    'ROLE_CHANGE',
    user.email,
    `Cập nhật vai trò thành ${newRole}`
  );
  res.json({ ok: true });
});

// ==========================================
// CLASSROOMS & ENROLLED DEVICES
// ==========================================
app.get('/api/classrooms', requireAuth, (_req, res) => {
  const db = getDb();
  res.json({ classrooms: db.classrooms, devices: db.devices });
});

app.post('/api/classrooms', requireAuth, requireRole(['TEACHER', 'ADMIN']), (req: AuthedRequest, res) => {
  const db = getDb();
  const { name, code, expectedLaptops } = req.body || {};
  if (!name || !code) {
    res.status(400).json({ error: 'Tên phòng học và mã phòng không được để trống.' });
    return;
  }
  const room: Classroom = {
    id: `room-${crypto.randomUUID().slice(0, 8)}`,
    name: String(name).trim(),
    code: String(code).trim().toUpperCase(),
    schoolId: req.user!.schoolId,
    assignedTeacherIds: [req.user!.userId],
    expectedLaptops: Math.max(1, Number(expectedLaptops) || 30),
    active: true,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  db.classrooms.push(room);
  saveDb();
  appendAuditLog(
    { id: req.user!.userId, name: req.user!.name, role: req.user!.role },
    'CLASSROOM_CREATE',
    room.code,
    `Tạo phòng học ${room.name}`
  );
  res.json({ classroom: room });
});

app.patch('/api/classrooms/:id', requireAuth, requireRole(['TEACHER', 'ADMIN']), (req: AuthedRequest, res) => {
  const db = getDb();
  const room = db.classrooms.find((r) => r.id === req.params.id);
  if (!room) {
    res.status(404).json({ error: 'Không tìm thấy phòng học.' });
    return;
  }
  const { name, code, expectedLaptops, active } = req.body || {};
  if (name) room.name = String(name).trim();
  if (code) room.code = String(code).trim().toUpperCase();
  if (expectedLaptops !== undefined) room.expectedLaptops = Math.max(1, Number(expectedLaptops));
  if (active !== undefined) room.active = Boolean(active);
  room.updatedAt = Date.now();
  saveDb();
  res.json({ classroom: room });
});

app.delete('/api/classrooms/:id', requireAuth, requireRole(['TEACHER', 'ADMIN']), (req: AuthedRequest, res) => {
  const db = getDb();
  const activeInRoom = db.sessions.some(
    (s) => s.classroomId === req.params.id && s.status === 'ACTIVE'
  );
  if (activeInRoom) {
    res.status(400).json({ error: 'Không thể xóa phòng học đang có phiên học hoạt động.' });
    return;
  }
  db.classrooms = db.classrooms.filter((r) => r.id !== req.params.id);
  saveDb();
  res.json({ ok: true });
});

app.post('/api/devices', requireAuth, requireRole(['TEACHER', 'ADMIN']), (req: AuthedRequest, res) => {
  const db = getDb();
  const { deviceCode, classroomId, studentName, browser } = req.body || {};
  if (!deviceCode || !classroomId) {
    res.status(400).json({ error: 'Vui lòng nhập mã thiết bị và chọn phòng học.' });
    return;
  }
  const device: EnrolledDevice = {
    id: `edev-${crypto.randomUUID().slice(0, 8)}`,
    deviceCode: String(deviceCode).trim().toUpperCase(),
    classroomId: String(classroomId),
    schoolId: req.user!.schoolId,
    studentName: studentName ? String(studentName).trim() : undefined,
    browser: browser === 'Edge' ? 'Edge' : 'Chrome',
    extensionInstalled: false,
    enrolledAt: Date.now(),
    updatedAt: Date.now(),
    capabilities: {
      screenView: 'Permission Required',
      screenLock: db.connector.status === 'Connected' ? 'Available' : 'Not Configured',
      screenUnlock: db.connector.status === 'Connected' ? 'Available' : 'Not Configured',
      teacherBroadcast: 'Available',
      remoteAssistance: db.connector.status === 'Connected' ? 'Available' : 'Not Configured',
      browserControl: 'Permission Required',
      sendMessage: 'Available',
    },
  };
  db.devices.push(device);
  saveDb();
  appendAuditLog(
    { id: req.user!.userId, name: req.user!.name, role: req.user!.role },
    'DEVICE_ENROLL',
    device.deviceCode,
    `Đăng ký thiết bị vào phòng ${classroomId}`
  );
  res.json({ device });
});

app.patch('/api/devices/:id', requireAuth, requireRole(['TEACHER', 'ADMIN']), (req, res) => {
  const db = getDb();
  const dev = db.devices.find((d) => d.id === req.params.id);
  if (!dev) {
    res.status(404).json({ error: 'Không tìm thấy thiết bị.' });
    return;
  }
  if (req.body.deviceCode) dev.deviceCode = String(req.body.deviceCode).trim().toUpperCase();
  if (req.body.studentName !== undefined) dev.studentName = String(req.body.studentName).trim();
  dev.updatedAt = Date.now();
  saveDb();
  res.json({ device: dev });
});

app.delete('/api/devices/:id', requireAuth, requireRole(['TEACHER', 'ADMIN']), (req, res) => {
  const db = getDb();
  db.devices = db.devices.filter((d) => d.id !== req.params.id);
  saveDb();
  res.json({ ok: true });
});

// ==========================================
// LIVE SESSIONS
// ==========================================
app.get('/api/sessions', requireAuth, (_req, res) => {
  const db = getDb();
  res.json({ sessions: db.sessions });
});

app.post('/api/sessions', requireAuth, requireRole(['TEACHER', 'ADMIN']), (req: AuthedRequest, res) => {
  const db = getDb();
  const {
    classroomId,
    className,
    subject,
    topic,
    goal,
    durationMinutes,
    expectedDevices,
    mode,
    allowlist,
    blocklist,
    gradeLevel,
    tools,
  } = req.body || {};

  if (!className || !subject || !topic) {
    res.status(400).json({ error: 'Vui lòng nhập Tên lớp, Môn học và Chủ đề bài học.' });
    return;
  }

  const duration = [35, 45, 60, 90].includes(Number(durationMinutes))
    ? Number(durationMinutes)
    : 45;
  const now = Date.now();
  const endsAt = now + duration * 60 * 1000;
  const code = generateSessionCode();
  const safeMode: AccessMode = ['FREE', 'RESTRICTED', 'FOCUS', 'ASSESSMENT'].includes(mode)
    ? mode
    : 'FREE';

  const session: ClassroomSession = {
    id: `sess-${crypto.randomUUID().slice(0, 8)}`,
    code,
    schoolId: req.user!.schoolId,
    classroomId: classroomId || 'room-custom',
    className: String(className).trim(),
    subject: String(subject).trim(),
    topic: String(topic).trim(),
    goal: String(goal || 'Sử dụng laptop phục vụ thực hành bài học').trim(),
    teacherId: req.user!.userId,
    teacherName: req.user!.name,
    durationMinutes: duration,
    expectedDevices: Math.max(1, Number(expectedDevices) || 30),
    mode: safeMode,
    policy: {
      id: `pol-${crypto.randomUUID().slice(0, 6)}`,
      name: `Chính sách ${subject}`,
      mode: safeMode,
      allowlist: Array.isArray(allowlist) ? allowlist : ['aistudio.google.com', 'scratch.mit.edu', 'canva.com'],
      blocklist: Array.isArray(blocklist) ? blocklist : ['poki.com', 'tiktok.com', 'facebook.com'],
      authExceptions: ['accounts.google.com', 'oauth2.googleapis.com', 'login.microsoftonline.com'],
      version: 1,
      active: safeMode !== 'FREE',
      expiresAt: endsAt,
      updatedAt: now,
    },
    lessonContext: {
      subject: String(subject).trim(),
      gradeLevel: String(gradeLevel || '11'),
      topic: String(topic).trim(),
      goal: String(goal || '').trim(),
      tools: Array.isArray(tools) ? tools : ['Google AI Studio', 'Scratch', 'Canva'],
      plannedActivities: String(goal || 'Thực hành trên laptop theo hướng dẫn giáo viên'),
    },
    status: 'ACTIVE',
    admissionLocked: false,
    broadcasting: false,
    startedAt: now,
    endsAt,
  };

  db.sessions.unshift(session);
  saveDb();
  appendAuditLog(
    { id: req.user!.userId, name: req.user!.name, role: req.user!.role },
    'SESSION_CREATE',
    session.code,
    `Tạo phiên học ${session.className} – ${session.topic}`
  );
  res.json({ session });
});

app.patch('/api/sessions/:code/policy', requireAuth, requireRole(['TEACHER', 'ADMIN']), (req: AuthedRequest, res) => {
  const db = getDb();
  const session = db.sessions.find((s) => s.code === req.params.code && s.status === 'ACTIVE');
  if (!session) {
    res.status(404).json({ error: 'Không tìm thấy phiên học đang hoạt động.' });
    return;
  }
  const { mode, allowlist, blocklist, name } = req.body || {};
  const safeMode: AccessMode = ['FREE', 'RESTRICTED', 'FOCUS', 'ASSESSMENT'].includes(mode)
    ? mode
    : session.mode;

  session.mode = safeMode;
  session.policy = {
    ...session.policy,
    name: name || session.policy.name,
    mode: safeMode,
    allowlist: Array.isArray(allowlist) ? allowlist : session.policy.allowlist,
    blocklist: Array.isArray(blocklist) ? blocklist : session.policy.blocklist,
    version: session.policy.version + 1,
    active: safeMode !== 'FREE',
    updatedAt: Date.now(),
  };

  for (const dev of Object.values(db.liveDevices)) {
    if (dev.sessionId === session.id) {
      dev.policyVersion = session.policy.version;
      if (!dev.locked && dev.online) {
        dev.status = safeMode === 'FOCUS' || safeMode === 'ASSESSMENT' ? 'Focus Mode' : 'Online';
      }
      broadcastToTeachers(session.code, 'device:update', dev);
    }
  }

  saveDb();
  broadcastToSessionDevices(session.code, 'policy:update', session.policy);
  broadcastToTeachers(session.code, 'session:updated', session);
  appendAuditLog(
    { id: req.user!.userId, name: req.user!.name, role: req.user!.role },
    'POLICY_UPDATE',
    session.code,
    `Cập nhật chế độ ${safeMode} (v${session.policy.version})`
  );
  res.json({ session });
});

app.post('/api/sessions/:code/end', requireAuth, requireRole(['TEACHER', 'ADMIN']), (req: AuthedRequest, res) => {
  const db = getDb();
  const session = db.sessions.find((s) => s.code === req.params.code);
  if (!session) {
    res.status(404).json({ error: 'Không tìm thấy phiên học.' });
    return;
  }

  const report = endClassroomSession(
    session,
    'Giáo viên đã kết thúc phiên học. Chính sách tạm thời và quyền điều khiển đã được gỡ bỏ.'
  );

  appendAuditLog(
    { id: req.user!.userId, name: req.user!.name, role: req.user!.role },
    'SESSION_END',
    session.code,
    `Kết thúc phiên học và tạo báo cáo ${report.id}`
  );

  res.json({ session, report });
});

// ==========================================
// WAITING ROOM & ADMISSION CONTROL
// ==========================================
app.patch('/api/sessions/:code/admission-lock', requireAuth, requireRole(['TEACHER', 'ADMIN']), (req: AuthedRequest, res) => {
  const db = getDb();
  const session = db.sessions.find((s) => s.code === req.params.code && s.status === 'ACTIVE');
  if (!session) {
    res.status(404).json({ error: 'Không tìm thấy phiên học đang hoạt động.' });
    return;
  }
  session.admissionLocked = Boolean(req.body?.locked);
  saveDb();
  broadcastToTeachers(session.code, 'session:updated', session);
  appendAuditLog(
    { id: req.user!.userId, name: req.user!.name, role: req.user!.role },
    session.admissionLocked ? 'ADMISSION_LOCK' : 'ADMISSION_UNLOCK',
    session.code,
    session.admissionLocked ? 'Khóa tiếp nhận thành viên mới' : 'Mở lại tiếp nhận thành viên mới'
  );
  res.json({ session });
});

app.post('/api/sessions/:code/waiting/:deviceId/approve', requireAuth, requireRole(['TEACHER', 'ADMIN']), (req: AuthedRequest, res) => {
  const db = getDb();
  const session = db.sessions.find((s) => s.code === req.params.code && s.status === 'ACTIVE');
  if (!session) {
    res.status(404).json({ error: 'Không tìm thấy phiên học đang hoạt động.' });
    return;
  }
  const dev = db.liveDevices[req.params.deviceId];
  if (!dev || dev.sessionId !== session.id) {
    res.status(404).json({ error: 'Không tìm thấy thiết bị trong phòng chờ.' });
    return;
  }

  dev.approvalStatus = 'APPROVED';
  dev.receivingBroadcast = session.broadcasting;
  dev.lastSeen = Date.now();
  saveDb();

  sendToDevice(dev.deviceId, 'participant:approved', {
    device: dev,
    sessionInfo: {
      id: session.id,
      code: session.code,
      className: session.className,
      subject: session.subject,
      topic: session.topic,
      teacherName: session.teacherName,
      mode: session.mode,
      endsAt: session.endsAt,
      broadcasting: session.broadcasting,
    },
    policy: session.policy,
  });
  broadcastToTeachers(session.code, 'device:update', dev);
  appendAuditLog(
    { id: req.user!.userId, name: req.user!.name, role: req.user!.role },
    'WAITING_APPROVE',
    `${dev.studentName || ''} (${dev.deviceCode})`,
    `Chấp nhận vào phiên ${session.code}`
  );
  res.json({ device: dev });
});

app.post('/api/sessions/:code/waiting/approve-all', requireAuth, requireRole(['TEACHER', 'ADMIN']), (req: AuthedRequest, res) => {
  const db = getDb();
  const session = db.sessions.find((s) => s.code === req.params.code && s.status === 'ACTIVE');
  if (!session) {
    res.status(404).json({ error: 'Không tìm thấy phiên học đang hoạt động.' });
    return;
  }
  const pending = Object.values(db.liveDevices).filter(
    (d) =>
      d.sessionId === session.id &&
      d.approvalStatus === 'PENDING_APPROVAL' &&
      Boolean(d.deviceCode?.trim()) &&
      Boolean(d.studentName?.trim())
  );

  for (const dev of pending) {
    dev.approvalStatus = 'APPROVED';
    dev.receivingBroadcast = session.broadcasting;
    dev.lastSeen = Date.now();
    sendToDevice(dev.deviceId, 'participant:approved', {
      device: dev,
      sessionInfo: {
        id: session.id,
        code: session.code,
        className: session.className,
        subject: session.subject,
        topic: session.topic,
        teacherName: session.teacherName,
        mode: session.mode,
        endsAt: session.endsAt,
        broadcasting: session.broadcasting,
      },
      policy: session.policy,
    });
    broadcastToTeachers(session.code, 'device:update', dev);
  }
  saveDb();

  appendAuditLog(
    { id: req.user!.userId, name: req.user!.name, role: req.user!.role },
    'WAITING_APPROVE_ALL',
    session.code,
    `Chấp nhận hàng loạt ${pending.length} thiết bị hợp lệ`
  );
  res.json({ approvedCount: pending.length, devices: pending });
});

app.post('/api/sessions/:code/waiting/:deviceId/reject', requireAuth, requireRole(['TEACHER', 'ADMIN']), (req: AuthedRequest, res) => {
  const db = getDb();
  const session = db.sessions.find((s) => s.code === req.params.code && s.status === 'ACTIVE');
  if (!session) {
    res.status(404).json({ error: 'Không tìm thấy phiên học đang hoạt động.' });
    return;
  }
  const dev = db.liveDevices[req.params.deviceId];
  if (!dev || dev.sessionId !== session.id) {
    res.status(404).json({ error: 'Không tìm thấy thiết bị trong phòng chờ.' });
    return;
  }

  dev.approvalStatus = 'REJECTED';
  dev.online = false;
  dev.status = 'Offline';
  dev.policyApplied = false;
  saveDb();

  sendToDevice(dev.deviceId, 'participant:rejected', {
    reason: 'Giáo viên đã từ chối yêu cầu tham gia phiên học.',
  });
  broadcastToTeachers(session.code, 'device:update', dev);
  appendAuditLog(
    { id: req.user!.userId, name: req.user!.name, role: req.user!.role },
    'WAITING_REJECT',
    `${dev.studentName || ''} (${dev.deviceCode})`,
    `Từ chối vào phiên ${session.code}`
  );
  res.json({ device: dev });
});

// ==========================================
// DEVICE COMMANDS & ACCESS REQUESTS
// ==========================================
app.post('/api/commands', requireAuth, requireRole(['TEACHER', 'ADMIN']), (req: AuthedRequest, res) => {
  const db = getDb();
  const { sessionCode, targetDeviceIds, commandType, payload } = req.body || {};
  const session = db.sessions.find((s) => s.code === sessionCode && s.status === 'ACTIVE');
  if (!session) {
    res.status(404).json({ error: 'Phiên học không còn hoạt động.' });
    return;
  }

  const validTypes: CommandType[] = [
    'LOCK_SCREEN',
    'UNLOCK_SCREEN',
    'OPEN_URL',
    'SEND_MESSAGE',
    'REFRESH_POLICY',
    'REQUEST_SCREEN_SHARE',
    'START_BROADCAST',
    'STOP_BROADCAST',
    'REMOTE_ASSISTANCE',
  ];
  if (!validTypes.includes(commandType)) {
    res.status(400).json({ error: 'Loại lệnh điều phối không hợp lệ.' });
    return;
  }

  // Validate URL if OPEN_URL
  if (commandType === 'OPEN_URL') {
    const rawUrl = String(payload?.url || '');
    if (!rawUrl.startsWith('https://') && !rawUrl.startsWith('http://')) {
      res.status(400).json({ error: 'URL phải bắt đầu bằng https:// hoặc http://' });
      return;
    }
  }

  // Verify Veyon/Connector capability for OS-level commands
  if (
    (commandType === 'LOCK_SCREEN' || commandType === 'REMOTE_ASSISTANCE') &&
    db.connector.status !== 'Connected' &&
    !payload?.browserOverlayOnly
  ) {
    res.status(400).json({
      error:
        'Chức năng khóa hệ điều hành / hỗ trợ từ xa yêu cầu Device Connector (ví dụ Veyon) đã kết nối. Trong chế độ trình duyệt, chỉ hỗ trợ thông báo màn hình trong phiên học.',
    });
    return;
  }

  const sessionDevices = Object.values(db.liveDevices).filter(
    (d) => d.sessionId === session.id && d.approvalStatus === 'APPROVED'
  );
  const targets =
    targetDeviceIds === 'ALL'
      ? sessionDevices
      : sessionDevices.filter((d) => Array.isArray(targetDeviceIds) && targetDeviceIds.includes(d.deviceId));

  const now = Date.now();
  const createdCommands: DeviceCommand[] = [];

  for (const dev of targets) {
    const cmd: DeviceCommand = {
      id: `cmd-${crypto.randomUUID().slice(0, 8)}`,
      teacherId: req.user!.userId,
      sessionId: session.id,
      targetDeviceId: dev.deviceId,
      targetDeviceCode: dev.deviceCode,
      commandType,
      payload: payload || {},
      status: 'Pending',
      createdAt: now,
      expiresAt: now + 60 * 1000, // 60s expiry
    };

    if (commandType === 'LOCK_SCREEN') {
      const mins = Math.max(1, Number(payload?.durationMinutes) || 3);
      dev.locked = true;
      dev.lockExpiresAt = now + mins * 60 * 1000;
      dev.status = 'Locked';
    } else if (commandType === 'UNLOCK_SCREEN') {
      dev.locked = false;
      dev.lockExpiresAt = undefined;
      dev.status = dev.online ? 'Online' : 'Offline';
    } else if (commandType === 'START_BROADCAST') {
      session.broadcasting = true;
      dev.receivingBroadcast = true;
    } else if (commandType === 'STOP_BROADCAST') {
      session.broadcasting = false;
      dev.receivingBroadcast = false;
    }

    const pushed = sendToDevice(dev.deviceId, 'command:execute', cmd);
    if (pushed) {
      cmd.status = 'Sent';
    }
    db.commands.unshift(cmd);
    createdCommands.push(cmd);
    broadcastToTeachers(session.code, 'command:update', cmd);
    broadcastToTeachers(session.code, 'device:update', dev);
  }

  if (commandType === 'SEND_MESSAGE' && payload?.message) {
    db.notifications.unshift({
      id: `not-${crypto.randomUUID().slice(0, 8)}`,
      sessionId: session.id,
      targetDeviceIds: targetDeviceIds === 'ALL' ? 'ALL' : targets.map((t) => t.deviceId),
      message: String(payload.message),
      createdAt: now,
      senderName: req.user!.name,
    });
  }

  saveDb();
  appendAuditLog(
    { id: req.user!.userId, name: req.user!.name, role: req.user!.role },
    `CMD_${commandType}`,
    `${targets.length} thiết bị`,
    JSON.stringify(payload || {})
  );
  res.json({ commands: createdCommands });
});

app.post('/api/access-requests/:id/resolve', requireAuth, requireRole(['TEACHER', 'ADMIN']), (req: AuthedRequest, res) => {
  const db = getDb();
  const request = db.accessRequests.find((r) => r.id === req.params.id);
  if (!request) {
    res.status(404).json({ error: 'Không tìm thấy yêu cầu truy cập.' });
    return;
  }

  const { decision } = req.body || {};
  const validDecisions: AccessRequest['status'][] = [
    'ApprovedTemp',
    'ApprovedSession',
    'ApprovedDevice',
    'ApprovedClass',
    'Rejected',
    'NeedsClarification',
  ];
  if (!validDecisions.includes(decision)) {
    res.status(400).json({ error: 'Quyết định không hợp lệ.' });
    return;
  }

  request.status = decision;
  request.resolvedAt = Date.now();
  request.resolvedBy = req.user!.name;

  const session = db.sessions.find((s) => s.id === request.sessionId);
  if (session && decision.startsWith('Approved')) {
    if (!session.policy.allowlist.includes(request.domain)) {
      session.policy.allowlist.push(request.domain);
    }
    session.policy.blocklist = session.policy.blocklist.filter((b) => b !== request.domain);
    session.policy.version += 1;
    session.policy.updatedAt = Date.now();
    broadcastToSessionDevices(session.code, 'policy:update', session.policy);
    broadcastToTeachers(session.code, 'session:updated', session);
  }

  if (session) {
    sendToDevice(request.deviceId, 'access-request:resolved', request);
    broadcastToTeachers(session.code, 'access-request:update', request);
  }

  saveDb();
  res.json({ request });
});

// ==========================================
// STUDENT PORTAL & EXTENSION ENDPOINTS
// ==========================================
app.post('/api/student/join', rateLimit(40, 60000), (req, res) => {
  const db = getDb();
  const { sessionCode, deviceCode, studentName, browser } = req.body || {};
  const code = String(sessionCode || '').trim().toUpperCase();
  const cleanName = String(studentName || '').trim();
  const devCode = String(deviceCode || `LT-${crypto.randomUUID().slice(0, 4)}`).trim().toUpperCase();

  if (!code || code.length !== 6 || !cleanName) {
    res.status(400).json({ error: 'Vui lòng nhập đầy đủ Họ tên học sinh và Mã phiên học (6 ký tự).' });
    return;
  }

  const session = db.sessions.find((s) => s.code === code);
  if (!session || session.status !== 'ACTIVE' || Date.now() >= session.endsAt) {
    if (session && session.status === 'ACTIVE' && Date.now() >= session.endsAt) {
      endClassroomSession(session, 'Phiên học đã hết thời lượng và tự động kết thúc.');
    }
    res.status(404).json({ error: 'Mã phiên học không tồn tại, đã hết hạn hoặc đã kết thúc.' });
    return;
  }

  const existing = Object.values(db.liveDevices).find(
    (d) => d.sessionId === session.id && d.deviceCode.toLowerCase() === devCode.toLowerCase()
  );

  if (existing?.approvalStatus === 'REJECTED') {
    res.status(403).json({ error: 'Thiết bị này đã bị giáo viên từ chối tham gia phiên học.' });
    return;
  }

  if (session.admissionLocked && existing?.approvalStatus !== 'APPROVED') {
    res.status(403).json({ error: 'Phòng chờ đang khóa tiếp nhận thành viên mới. Vui lòng báo với giáo viên.' });
    return;
  }

  // Never auto-claim extensionConnected or OS control solely from joining with session code
  const liveDevice = registerOrUpdateLiveDevice(
    code,
    devCode,
    cleanName,
    browser === 'Edge' ? 'Edge' : 'Chrome',
    false,
    'PENDING_APPROVAL'
  );
  if (!liveDevice) {
    res.status(500).json({ error: 'Không thể gửi yêu cầu tham gia phiên học.' });
    return;
  }

  const token = signDeviceToken(liveDevice.deviceId, session.code);
  res.json({
    deviceId: liveDevice.deviceId,
    token,
    approvalStatus: liveDevice.approvalStatus,
    sessionInfo: {
      id: session.id,
      code: session.code,
      className: session.className,
      subject: session.subject,
      topic: session.topic,
      teacherName: session.teacherName,
      mode: session.mode,
      endsAt: session.endsAt,
      broadcasting: session.broadcasting,
    },
    policy: liveDevice.approvalStatus === 'APPROVED' ? session.policy : { ...session.policy, active: false, allowlist: [], blocklist: [] },
    device: liveDevice,
  });
});

app.get('/api/student/status', (req, res) => {
  const header = req.headers.authorization || '';
  const devToken = verifyDeviceToken(header.startsWith('Bearer ') ? header.slice(7) : null);
  if (!devToken) {
    res.status(401).json({ error: 'Token thiết bị không hợp lệ.' });
    return;
  }
  const db = getDb();
  const session = db.sessions.find((s) => s.code === devToken.sessionCode);
  if (!session || session.status !== 'ACTIVE' || Date.now() >= session.endsAt) {
    if (session && session.status === 'ACTIVE' && Date.now() >= session.endsAt) {
      endClassroomSession(session, 'Phiên học đã hết thời lượng.');
    }
    res.json({ sessionEnded: true });
    return;
  }
  const dev = db.liveDevices[devToken.deviceId];
  if (!dev) {
    res.status(404).json({ error: 'Không tìm thấy thông tin thiết bị.' });
    return;
  }
  res.json({
    sessionEnded: false,
    approvalStatus: dev.approvalStatus,
    device: dev,
    sessionInfo: {
      id: session.id,
      code: session.code,
      className: session.className,
      subject: session.subject,
      topic: session.topic,
      teacherName: session.teacherName,
      mode: session.mode,
      endsAt: session.endsAt,
      broadcasting: session.broadcasting,
    },
    policy: dev.approvalStatus === 'APPROVED' ? session.policy : null,
  });
});

app.post('/api/extension/pair', rateLimit(60, 60000), (req, res) => {
  const header = req.headers.authorization || '';
  const bodyToken = req.body?.deviceToken ? String(req.body.deviceToken) : null;
  const devToken = verifyDeviceToken(
    header.startsWith('Bearer ') ? header.slice(7) : bodyToken
  );
  if (!devToken) {
    res.status(401).json({ error: 'Token thiết bị không hợp lệ để liên kết Extension.' });
    return;
  }
  const db = getDb();
  const session = db.sessions.find((s) => s.code === devToken.sessionCode);
  if (!session || session.status !== 'ACTIVE' || Date.now() >= session.endsAt) {
    if (session && session.status === 'ACTIVE' && Date.now() >= session.endsAt) {
      endClassroomSession(session, 'Phiên học đã hết thời lượng.');
    }
    res.json({ sessionEnded: true });
    return;
  }
  const dev = db.liveDevices[devToken.deviceId];
  if (!dev) {
    res.status(404).json({ error: 'Thiết bị chưa tham gia phiên học.' });
    return;
  }
  if (dev.approvalStatus === 'REJECTED') {
    res.status(403).json({ rejected: true, error: 'Giáo viên đã từ chối yêu cầu tham gia.' });
    return;
  }

  dev.extensionConnected = true;
  dev.lastSeen = Date.now();
  dev.capabilities.browserControl = 'Available';
  saveDb();
  broadcastToTeachers(session.code, 'device:update', dev);

  res.json({
    ok: true,
    sessionEnded: false,
    approvalStatus: dev.approvalStatus,
    deviceId: dev.deviceId,
    sessionInfo: {
      id: session.id,
      code: session.code,
      className: session.className,
      subject: session.subject,
      topic: session.topic,
      teacherName: session.teacherName,
      mode: session.mode,
      endsAt: session.endsAt,
    },
    policy: dev.approvalStatus === 'APPROVED' ? session.policy : { ...session.policy, active: false, allowlist: [], blocklist: [] },
    device: dev,
  });
});

app.post('/api/extension/policy-ack', (req, res) => {
  const header = req.headers.authorization || '';
  const devToken = verifyDeviceToken(header.startsWith('Bearer ') ? header.slice(7) : null);
  if (!devToken) {
    res.status(401).json({ error: 'Token thiết bị không hợp lệ.' });
    return;
  }
  const db = getDb();
  const session = db.sessions.find((s) => s.code === devToken.sessionCode && s.status === 'ACTIVE');
  const dev = db.liveDevices[devToken.deviceId];
  if (!session || !dev) {
    res.status(404).json({ error: 'Phiên học không hoạt động.' });
    return;
  }
  dev.policyApplied = Boolean(req.body?.applied);
  dev.policyAcknowledged = Boolean(req.body?.applied);
  dev.policyVersion = Number(req.body?.version) || session.policy.version;
  dev.extensionConnected = true;
  dev.lastSeen = Date.now();
  saveDb();
  broadcastToTeachers(session.code, 'device:update', dev);
  res.json({ ok: true, device: dev });
});

app.post('/api/extension/connect', rateLimit(40, 60000), (req, res) => {
  const db = getDb();
  const { sessionCode, deviceCode, studentName } = req.body || {};
  const code = String(sessionCode || '').trim().toUpperCase();
  const devCode = String(deviceCode || '').trim().toUpperCase();
  const cleanName = String(studentName || '').trim();
  if (!code || !devCode || !cleanName) {
    res.status(400).json({ error: 'Vui lòng nhập đầy đủ mã phiên, mã laptop và họ tên học sinh.' });
    return;
  }
  const session = db.sessions.find(
    (s) => s.code === code && s.status === 'ACTIVE' && Date.now() < s.endsAt
  );
  if (!session) {
    res.status(404).json({ error: 'Phiên học không tồn tại, đã hết hạn hoặc đã kết thúc.' });
    return;
  }
  const existing = Object.values(db.liveDevices).find(
    (d) => d.sessionId === session.id && d.deviceCode.toLowerCase() === devCode.toLowerCase()
  );
  if (existing?.approvalStatus === 'REJECTED') {
    res.status(403).json({ error: 'Thiết bị này đã bị giáo viên từ chối.' });
    return;
  }
  if (session.admissionLocked && existing?.approvalStatus !== 'APPROVED') {
    res.status(403).json({ error: 'Phòng chờ đang khóa tiếp nhận thành viên mới.' });
    return;
  }

  const dev = registerOrUpdateLiveDevice(code, devCode, cleanName, 'Chrome', true, 'PENDING_APPROVAL');
  if (!dev) {
    res.status(500).json({ error: 'Không thể kết nối thiết bị.' });
    return;
  }
  const token = signDeviceToken(dev.deviceId, session.code);
  res.json({
    deviceId: dev.deviceId,
    token,
    approvalStatus: dev.approvalStatus,
    sessionInfo: {
      id: session.id,
      code: session.code,
      className: session.className,
      subject: session.subject,
      topic: session.topic,
      teacherName: session.teacherName,
      mode: session.mode,
      endsAt: session.endsAt,
    },
    policy: dev.approvalStatus === 'APPROVED' ? session.policy : { ...session.policy, active: false, allowlist: [], blocklist: [] },
  });
});

app.post('/api/extension/heartbeat', (req, res) => {
  const header = req.headers.authorization || '';
  const devToken = verifyDeviceToken(header.startsWith('Bearer ') ? header.slice(7) : null);
  if (!devToken) {
    res.status(401).json({ error: 'Token thiết bị không hợp lệ.' });
    return;
  }
  const db = getDb();
  const session = db.sessions.find((s) => s.code === devToken.sessionCode);
  if (!session || session.status !== 'ACTIVE' || Date.now() >= session.endsAt) {
    if (session && session.status === 'ACTIVE' && Date.now() >= session.endsAt) {
      endClassroomSession(session, 'Đã hết thời lượng tiết học.');
    }
    res.json({ sessionEnded: true });
    return;
  }
  const dev = db.liveDevices[devToken.deviceId];
  if (!dev) {
    res.json({ sessionEnded: true });
    return;
  }
  if (dev.approvalStatus === 'REJECTED') {
    res.json({ sessionEnded: true, rejected: true });
    return;
  }

  dev.online = true;
  dev.extensionConnected = true;
  dev.lastSeen = Date.now();
  if (req.body?.currentDomain && dev.approvalStatus === 'APPROVED') {
    const dom = String(req.body.currentDomain).toLowerCase();
    dev.currentDomain = dom;
    const h = categorizeDomainHeuristic(dom);
    dev.websiteCategory = h.category;
    dev.aiRecommendation = h.recommendation;
  }
  dev.capabilities.browserControl = 'Available';
  broadcastToTeachers(session.code, 'device:update', dev);

  const pendingCommands =
    dev.approvalStatus === 'APPROVED'
      ? db.commands.filter(
          (c) =>
            c.targetDeviceId === devToken.deviceId &&
            c.sessionId === session.id &&
            c.status === 'Pending' &&
            Date.now() <= c.expiresAt
        )
      : [];
  for (const cmd of pendingCommands) {
    cmd.status = 'Sent';
    broadcastToTeachers(session.code, 'command:update', cmd);
  }
  saveDb();

  res.json({
    sessionEnded: false,
    approvalStatus: dev.approvalStatus,
    sessionInfo: {
      id: session.id,
      code: session.code,
      className: session.className,
      subject: session.subject,
      topic: session.topic,
      teacherName: session.teacherName,
      mode: session.mode,
      endsAt: session.endsAt,
    },
    policy: dev.approvalStatus === 'APPROVED' ? session.policy : { ...session.policy, active: false, allowlist: [], blocklist: [] },
    pendingCommands,
    notifications: [],
  });
});

app.post('/api/extension/event', (req, res) => {
  const header = req.headers.authorization || '';
  const devToken = verifyDeviceToken(header.startsWith('Bearer ') ? header.slice(7) : null);
  if (!devToken) {
    res.status(401).json({ error: 'Token thiết bị không hợp lệ.' });
    return;
  }
  const db = getDb();
  const session = db.sessions.find((s) => s.code === devToken.sessionCode && s.status === 'ACTIVE');
  const dev = db.liveDevices[devToken.deviceId];
  if (!session || !dev) {
    res.status(404).json({ error: 'Phiên học không hoạt động.' });
    return;
  }

  const domain = String(req.body?.domain || '').trim().toLowerCase();
  if (!domain) {
    res.status(400).json({ error: 'Thiếu tên miền.' });
    return;
  }

  const h = categorizeDomainHeuristic(domain);
  const evalStatus = evaluateDomainAgainstPolicy(domain, session.policy);
  dev.currentDomain = domain;
  dev.websiteCategory = h.category;
  dev.aiRecommendation = h.recommendation;
  dev.lastSeen = Date.now();
  dev.online = true;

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
  res.json({ ok: true, status: evalStatus });
});

app.post('/api/extension/command-ack', (req, res) => {
  const header = req.headers.authorization || '';
  const devToken = verifyDeviceToken(header.startsWith('Bearer ') ? header.slice(7) : null);
  if (!devToken) {
    res.status(401).json({ error: 'Token thiết bị không hợp lệ.' });
    return;
  }
  const db = getDb();
  const cmd = db.commands.find(
    (c) => c.id === req.body?.commandId && c.targetDeviceId === devToken.deviceId
  );
  if (cmd && cmd.status !== 'Expired') {
    cmd.status = req.body?.status || 'Executed';
    cmd.executionResult = req.body?.detail || 'Đã thực thi';
    saveDb();
    const session = db.sessions.find((s) => s.id === cmd.sessionId);
    if (session) {
      broadcastToTeachers(session.code, 'command:update', cmd);
    }
  }
  res.json({ ok: true });
});

app.post('/api/extension/access-request', (req, res) => {
  const header = req.headers.authorization || '';
  const devToken = verifyDeviceToken(header.startsWith('Bearer ') ? header.slice(7) : null);
  if (!devToken) {
    res.status(401).json({ error: 'Token thiết bị không hợp lệ.' });
    return;
  }
  const db = getDb();
  const session = db.sessions.find((s) => s.code === devToken.sessionCode && s.status === 'ACTIVE');
  const dev = db.liveDevices[devToken.deviceId];
  if (!session || !dev) {
    res.status(404).json({ error: 'Phiên học không hoạt động.' });
    return;
  }

  const domain = String(req.body?.domain || '').trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0];
  const reason = String(req.body?.reason || '').trim();
  if (!domain || !reason) {
    res.status(400).json({ error: 'Vui lòng nhập tên miền và lý do sử dụng.' });
    return;
  }

  const h = categorizeDomainHeuristic(domain);
  const accessReq: AccessRequest = {
    id: `req-${crypto.randomUUID().slice(0, 8)}`,
    sessionId: session.id,
    deviceId: dev.deviceId,
    deviceCode: dev.deviceCode,
    studentName: dev.studentName,
    domain,
    reason,
    status: 'Pending',
    aiEvaluation: {
      recommendation: h.recommendation,
      reason: `Nhóm ${h.category} – Giáo viên nên đối chiếu với mục tiêu bài học "${session.topic}".`,
    },
    createdAt: Date.now(),
  };

  db.accessRequests.unshift(accessReq);
  saveDb();
  broadcastToTeachers(session.code, 'access-request:new', accessReq);
  res.json({ request: accessReq });
});

app.get('/api/extension/download', async (_req, res) => {
  try {
    const extDir = path.resolve(process.cwd(), 'extension');
    if (!fs.existsSync(extDir)) {
      res.status(404).json({ error: 'Gói Chrome Extension chưa sẵn sàng.' });
      return;
    }
    const zip = new JSZip();
    const addFolder = (dir: string, zipFolder: JSZip) => {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          addFolder(full, zipFolder.folder(entry.name)!);
        } else {
          zipFolder.file(entry.name, fs.readFileSync(full));
        }
      }
    };
    addFolder(extDir, zip);
    const buffer = await zip.generateAsync({ type: 'nodebuffer' });
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="classfocus-student-connect-v2.0.zip"');
    res.send(buffer);
  } catch (err) {
    res.status(500).json({ error: 'Không thể đóng gói Browser Extension.' });
  }
});

// ==========================================
// DEVICE CONNECTOR (VEYON / LOCAL ADAPTER)
// ==========================================
app.get('/api/connector', requireAuth, (_req, res) => {
  const db = getDb();
  res.json({ connector: db.connector });
});

app.post('/api/connector/configure', requireAuth, requireRole(['ADMIN', 'TEACHER']), async (req: AuthedRequest, res) => {
  const db = getDb();
  const { toolName, endpointUrl } = req.body || {};
  if (toolName === 'None' || !endpointUrl) {
    db.connector = {
      toolName: 'None',
      version: 'Chưa cấu hình',
      endpointUrl: '',
      status: 'Not Configured',
      lastCheckedAt: Date.now(),
      notes: 'Chưa kết nối công cụ quản lý thiết bị nội bộ (Veyon).',
    };
    saveDb();
    res.json({ connector: db.connector });
    return;
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(String(endpointUrl));
  } catch {
    res.status(400).json({ error: 'Địa chỉ Endpoint không đúng định dạng URL.' });
    return;
  }
  if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
    res.status(400).json({ error: 'Chỉ hỗ trợ giao thức HTTP hoặc HTTPS nội bộ.' });
    return;
  }
  // Block metadata IPs (SSRF protection)
  if (parsedUrl.hostname === '169.254.169.254') {
    res.status(400).json({ error: 'Địa chỉ không hợp lệ.' });
    return;
  }

  db.connector = {
    toolName: 'Veyon',
    version: '4.9.x Adapter',
    endpointUrl: parsedUrl.toString(),
    status: 'Disconnected',
    lastCheckedAt: Date.now(),
    notes: 'Đã lưu cấu hình Veyon nội bộ. Không giả lập kết nối thành công khi dịch vụ chưa phản hồi.',
  };

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2500);
    const ping = await fetch(`${parsedUrl.origin}/health`, { signal: controller.signal });
    clearTimeout(timeout);
    db.connector.status = ping.ok ? 'Connected' : 'Error';
  } catch {
    db.connector.status = 'Error';
    db.connector.notes = 'Không thể kết nối tới Veyon Connector từ máy chủ cloud (Veyon cần chạy trong mạng LAN của phòng máy hoặc qua tunnel được cấp quyền).';
  }

  saveDb();
  appendAuditLog(
    { id: req.user!.userId, name: req.user!.name, role: req.user!.role },
    'CONNECTOR_CONFIG',
    parsedUrl.origin,
    `Trạng thái: ${db.connector.status}`
  );
  res.json({ connector: db.connector });
});

// ==========================================
// GEMINI AI ROUTES (SERVER-SIDE ONLY)
// ==========================================
app.post('/api/ai/classify', requireAuth, rateLimit(30, 60000), async (req, res) => {
  try {
    const { domain, lessonContext } = req.body || {};
    if (!domain || !lessonContext) {
      res.status(400).json({ error: 'Thiếu tên miền hoặc ngữ cảnh bài học.' });
      return;
    }
    const result = await classifyWebsiteWithAI(String(domain), lessonContext);
    res.json({ result });
  } catch (err: any) {
    res.status(502).json({ error: err?.message || 'Lỗi khi gọi Gemini AI.' });
  }
});

app.post('/api/ai/generate-policy', requireAuth, rateLimit(15, 60000), async (req, res) => {
  try {
    const { lessonContext } = req.body || {};
    if (!lessonContext) {
      res.status(400).json({ error: 'Thiếu ngữ cảnh bài học.' });
      return;
    }
    const result = await generatePolicyWithAI(lessonContext);
    res.json({ result });
  } catch (err: any) {
    res.status(502).json({ error: err?.message || 'Lỗi khi tạo chính sách bằng Gemini AI.' });
  }
});

app.post('/api/ai/copilot', requireAuth, rateLimit(30, 60000), async (req, res) => {
  try {
    const { question, sessionSnapshot } = req.body || {};
    if (!question) {
      res.status(400).json({ error: 'Vui lòng nhập câu hỏi cho ClassFocus Copilot.' });
      return;
    }
    const result = await askCopilotWithAI(String(question), sessionSnapshot || {});
    res.json(result);
  } catch (err: any) {
    res.status(502).json({ error: err?.message || 'Lỗi kết nối ClassFocus Copilot.' });
  }
});

app.post('/api/ai/session-report', requireAuth, rateLimit(15, 60000), async (req, res) => {
  try {
    const { reportPayload, reportId } = req.body || {};
    if (!reportPayload) {
      res.status(400).json({ error: 'Thiếu dữ liệu báo cáo.' });
      return;
    }
    const summary = await generateSessionReportWithAI(reportPayload);
    if (reportId) {
      const db = getDb();
      const rep = db.reports.find((r) => r.id === reportId);
      if (rep) {
        rep.aiSummary = summary;
        saveDb();
      }
    }
    res.json({ summary });
  } catch (err: any) {
    res.status(502).json({ error: err?.message || 'Lỗi tổng hợp báo cáo AI.' });
  }
});

// ==========================================
// REPORTS, IMPACT DASHBOARD, TESTS, AUDIT LOGS
// ==========================================
app.get('/api/reports', requireAuth, (_req, res) => {
  const db = getDb();
  res.json({ reports: db.reports });
});

app.patch('/api/reports/:id', requireAuth, requireRole(['TEACHER', 'ADMIN']), (req, res) => {
  const db = getDb();
  const rep = db.reports.find((r) => r.id === req.params.id);
  if (!rep) {
    res.status(404).json({ error: 'Không tìm thấy báo cáo.' });
    return;
  }
  if (req.body.teacherNotes !== undefined) {
    rep.teacherNotes = String(req.body.teacherNotes);
  }
  saveDb();
  res.json({ report: rep });
});

app.get('/api/impact', requireAuth, (_req, res) => {
  const db = getDb();
  res.json({ measurements: db.impactMeasurements });
});

app.post('/api/impact', requireAuth, requireRole(['TEACHER', 'ADMIN']), (req, res) => {
  const db = getDb();
  const b = req.body || {};
  const item: ImpactMeasurement = {
    id: `imp-${crypto.randomUUID().slice(0, 8)}`,
    label: String(b.label || 'Đợt đo lường mới'),
    className: String(b.className || '11A1'),
    recordedAt: String(b.recordedAt || new Date().toISOString().slice(0, 10)),
    phase: b.phase === 'After' ? 'After' : 'Before',
    teacherManagementMinutes: Number(b.teacherManagementMinutes) || 0,
    websiteReminderCount: Number(b.websiteReminderCount) || 0,
    classOpenUrlSeconds: Number(b.classOpenUrlSeconds) || 0,
    outOfPolicyVisits: Number(b.outOfPolicyVisits) || 0,
    commandSuccessRate: Number(b.commandSuccessRate) || 0,
    teacherSatisfaction: Number(b.teacherSatisfaction) || 0,
    studentConvenience: Number(b.studentConvenience) || 0,
  };
  db.impactMeasurements.push(item);
  saveDb();
  res.json({ measurement: item });
});

app.delete('/api/impact/:id', requireAuth, requireRole(['TEACHER', 'ADMIN']), (req, res) => {
  const db = getDb();
  db.impactMeasurements = db.impactMeasurements.filter((m) => m.id !== req.params.id);
  saveDb();
  res.json({ ok: true });
});

app.get('/api/tests', requireAuth, (_req, res) => {
  const db = getDb();
  res.json({ testResults: db.testResults });
});

app.patch('/api/tests/:id', requireAuth, requireRole(['TEACHER', 'ADMIN']), (req, res) => {
  const db = getDb();
  const tc = db.testResults.find((t) => t.id === req.params.id);
  if (!tc) {
    res.status(404).json({ error: 'Không tìm thấy test case.' });
    return;
  }
  if (req.body.actualResult !== undefined) tc.actualResult = String(req.body.actualResult);
  if (req.body.status !== undefined) tc.status = req.body.status;
  if (req.body.notes !== undefined) tc.notes = String(req.body.notes);
  tc.updatedAt = Date.now();
  saveDb();
  res.json({ testResult: tc });
});

app.get('/api/audit-logs', requireAuth, requireRole(['TEACHER', 'ADMIN']), (_req, res) => {
  const db = getDb();
  res.json({ auditLogs: db.auditLogs });
});

// ==========================================
// START HTTP + WEBSOCKET + VITE/STATIC SERVER
// ==========================================
async function startServer() {
  const server = http.createServer(app);
  attachWebSocketServer(server);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`ClassFocus V2.0 Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
