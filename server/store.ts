import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type {
  AccessPolicy,
  AccessRequest,
  AuditLog,
  Classroom,
  ClassroomSession,
  DeviceCommand,
  DeviceConnectorConfig,
  EnrolledDevice,
  ImpactMeasurement,
  LiveDeviceState,
  SessionNotification,
  SessionReport,
  TestResultRecord,
  UserAccount,
  UserRole,
  WebsiteCategory,
  WebsiteEvent,
  AIRecommendationLevel,
} from './types.js';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'classfocus-db.json');

// Ephemeral fallback secret per process if SESSION_SECRET isn't provided
const SESSION_SECRET =
  process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

export interface DatabaseState {
  users: UserAccount[];
  adminClaimed: boolean;
  classrooms: Classroom[];
  devices: EnrolledDevice[];
  sessions: ClassroomSession[];
  liveDevices: Record<string, LiveDeviceState>;
  websiteEvents: WebsiteEvent[];
  accessRequests: AccessRequest[];
  commands: DeviceCommand[];
  notifications: SessionNotification[];
  reports: SessionReport[];
  impactMeasurements: ImpactMeasurement[];
  auditLogs: AuditLog[];
  testResults: TestResultRecord[];
  connector: DeviceConnectorConfig;
}

const DEFAULT_CAPABILITIES = {
  screenView: 'Permission Required' as const,
  screenLock: 'Not Configured' as const,
  screenUnlock: 'Not Configured' as const,
  teacherBroadcast: 'Available' as const,
  remoteAssistance: 'Not Configured' as const,
  browserControl: 'Available' as const,
  sendMessage: 'Available' as const,
};

export const POLICY_LIBRARY: Array<{
  id: string;
  name: string;
  mode: AccessPolicy['mode'];
  description: string;
  allowlist: string[];
  blocklist: string[];
}> = [
  {
    id: 'coding-mode',
    name: 'Coding Mode',
    mode: 'FOCUS',
    description: 'Cho phép nền tảng lập trình trực quan, AI Studio và lưu trữ mã nguồn.',
    allowlist: ['scratch.mit.edu', 'aistudio.google.com', 'github.com', 'replit.com', 'developer.mozilla.org'],
    blocklist: ['poki.com', 'y8.com', 'tiktok.com', 'facebook.com'],
  },
  {
    id: 'robotics-mode',
    name: 'Robotics Mode',
    mode: 'FOCUS',
    description: 'Cho phép tài liệu VEX Robotics, lập trình CodeIQ và tài liệu kỹ thuật.',
    allowlist: ['vexrobotics.com', 'codeiq.vex.com', 'vr.vex.com', 'arduino.cc', 'tinkercad.com'],
    blocklist: ['poki.com', 'tiktok.com', 'facebook.com', 'roblox.com'],
  },
  {
    id: 'ai-mode',
    name: 'AI Mode',
    mode: 'FOCUS',
    description: 'Cho phép Google AI Studio, Gemini, Canva và công cụ thiết kế AI được phê duyệt.',
    allowlist: ['aistudio.google.com', 'gemini.google.com', 'canva.com', 'colab.research.google.com'],
    blocklist: ['poki.com', 'tiktok.com', 'facebook.com'],
  },
  {
    id: 'stem-research-mode',
    name: 'STEM Research Mode',
    mode: 'RESTRICTED',
    description: 'Mở rộng tìm kiếm học thuật và Wikipedia, chặn mạng xã hội & trò chơi.',
    allowlist: ['google.com', 'wikipedia.org', 'scholar.google.com', 'khanacademy.org', 'nasa.gov'],
    blocklist: ['poki.com', 'y8.com', 'tiktok.com', 'facebook.com', 'instagram.com'],
  },
  {
    id: 'assessment-mode',
    name: 'Assessment Mode',
    mode: 'ASSESSMENT',
    description: 'Chỉ cho phép cổng kiểm tra và dịch vụ xác thực kỹ thuật cần thiết.',
    allowlist: ['forms.google.com', 'docs.google.com'],
    blocklist: ['youtube.com', 'facebook.com', 'tiktok.com', 'poki.com', 'gemini.google.com'],
  },
];

const INITIAL_TEST_RESULTS: TestResultRecord[] = [
  { id: 'tc-01', testCase: 'Đăng nhập & Phân quyền (Teacher / Student / Admin)', expectedResult: 'Người dùng chỉ truy cập đúng chức năng theo vai trò, không tự nâng quyền Admin.', actualResult: '', status: 'Not Tested', notes: '', updatedAt: Date.now() },
  { id: 'tc-02', testCase: 'Tạo phòng học & Đăng ký thiết bị', expectedResult: 'Tạo phòng học thành công, gán mã laptop và lưu cấu hình.', actualResult: '', status: 'Not Tested', notes: '', updatedAt: Date.now() },
  { id: 'tc-03', testCase: 'Tạo phiên học & Sinh mã QR', expectedResult: 'Sinh mã phiên 6 ký tự, QR Code và liên kết tham gia hợp lệ.', actualResult: '', status: 'Not Tested', notes: '', updatedAt: Date.now() },
  { id: 'tc-04', testCase: 'Kết nối Chrome Extension Student Connect', expectedResult: 'Extension trên Laptop 2 kết nối phiên học, trạng thái chuyển Online.', actualResult: '', status: 'Not Tested', notes: '', updatedAt: Date.now() },
  { id: 'tc-05', testCase: 'Đồng bộ tên miền thời gian thực', expectedResult: 'Khi học sinh mở scratch.mit.edu, Dashboard hiển thị đúng tên miền.', actualResult: '', status: 'Not Tested', notes: '', updatedAt: Date.now() },
  { id: 'tc-06', testCase: 'Thực thi Allowlist / Blocklist / Focus Mode', expectedResult: 'Extension chặn trang ngoài danh sách và hiển thị trang thông báo thân thiện.', actualResult: '', status: 'Not Tested', notes: '', updatedAt: Date.now() },
  { id: 'tc-07', testCase: 'Mở website đồng loạt & Gửi thông báo', expectedResult: 'Laptop học sinh mở URL hợp lệ và nhận thông báo với xác nhận Executed.', actualResult: '', status: 'Not Tested', notes: '', updatedAt: Date.now() },
  { id: 'tc-08', testCase: 'Yêu cầu truy cập website từ học sinh', expectedResult: 'Học sinh gửi lý do, giáo viên phê duyệt hoặc từ chối theo thời gian thực.', actualResult: '', status: 'Not Tested', notes: '', updatedAt: Date.now() },
  { id: 'tc-09', testCase: 'AI phân loại website & tạo chính sách (Gemini)', expectedResult: 'Gemini phân tích theo ngữ cảnh bài học và trả về JSON có cấu trúc.', actualResult: '', status: 'Not Tested', notes: '', updatedAt: Date.now() },
  { id: 'tc-10', testCase: 'Chia sẻ màn hình WebRTC giữa 2 laptop', expectedResult: 'Học sinh chia sẻ màn hình qua Screen Capture API, giáo viên xem trực tiếp.', actualResult: '', status: 'Not Tested', notes: '', updatedAt: Date.now() },
  { id: 'tc-11', testCase: 'Kết thúc phiên học & Khôi phục trạng thái', expectedResult: 'Extension gỡ bỏ toàn bộ quy tắc tạm thời, dừng thu thập và tạo báo cáo.', actualResult: '', status: 'Not Tested', notes: '', updatedAt: Date.now() },
];

function createInitialState(): DatabaseState {
  const now = Date.now();
  const schoolId = 'fpt-schools-hanam';
  const classrooms: Classroom[] = [
    { id: 'room-ep102', name: 'Phòng Robotics EP102', code: 'EP102', schoolId, assignedTeacherIds: ['teacher-haan'], expectedLaptops: 24, active: true, createdAt: now, updatedAt: now },
    { id: 'room-ep108', name: 'Phòng STEM EP108', code: 'EP108', schoolId, assignedTeacherIds: ['teacher-haan'], expectedLaptops: 30, active: true, createdAt: now, updatedAt: now },
    { id: 'room-ep109', name: 'Phòng STEM EP109', code: 'EP109', schoolId, assignedTeacherIds: ['teacher-haan'], expectedLaptops: 30, active: true, createdAt: now, updatedAt: now },
    { id: 'room-coding', name: 'Phòng Coding', code: 'CODING-01', schoolId, assignedTeacherIds: ['teacher-haan'], expectedLaptops: 30, active: true, createdAt: now, updatedAt: now },
    { id: 'room-11a1', name: 'Lớp 11A1', code: '11A1', schoolId, assignedTeacherIds: ['teacher-haan'], expectedLaptops: 30, active: true, createdAt: now, updatedAt: now },
    { id: 'room-8a1', name: 'Lớp 8A1', code: '8A1', schoolId, assignedTeacherIds: ['teacher-haan'], expectedLaptops: 28, active: true, createdAt: now, updatedAt: now },
  ];

  const users: UserAccount[] = [
    {
      id: 'teacher-haan',
      email: 'annth3@fpt.edu.vn',
      name: 'Nguyễn Thị Hà An',
      role: 'TEACHER',
      schoolId,
      provider: 'google',
      createdAt: now,
      updatedAt: now,
    },
  ];

  return {
    users,
    adminClaimed: false,
    classrooms,
    devices: [],
    sessions: [],
    liveDevices: {},
    websiteEvents: [],
    accessRequests: [],
    commands: [],
    notifications: [],
    reports: [],
    impactMeasurements: [],
    auditLogs: [],
    testResults: INITIAL_TEST_RESULTS,
    connector: {
      toolName: process.env.VEYON_CONNECTOR_URL ? 'Veyon' : 'None',
      version: process.env.VEYON_CONNECTOR_URL ? '4.9.x Adapter' : 'Chưa cấu hình',
      endpointUrl: process.env.VEYON_CONNECTOR_URL || '',
      status: process.env.VEYON_CONNECTOR_URL ? 'Disconnected' : 'Not Configured',
      notes: 'Veyon hoặc Local Device Connector chạy trong mạng nội bộ nhà trường. Chỉ kích hoạt khóa màn hình OS khi đã kết nối chính thức.',
    },
  };
}

let db: DatabaseState = loadDb();

function loadDb(): DatabaseState {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(DB_PATH)) {
      const raw = fs.readFileSync(DB_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<DatabaseState>;
      const base = createInitialState();
      return {
        ...base,
        ...parsed,
        classrooms: parsed.classrooms?.length ? parsed.classrooms : base.classrooms,
        testResults: parsed.testResults?.length ? parsed.testResults : base.testResults,
        liveDevices: parsed.liveDevices || {},
      };
    }
  } catch (err) {
    console.error('Failed to load DB, initializing fresh state:', err);
  }
  const initial = createInitialState();
  saveDb(initial);
  return initial;
}

export function saveDb(state: DatabaseState = db): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmp = `${DB_PATH}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf-8');
    fs.renameSync(tmp, DB_PATH);
  } catch (err) {
    console.error('Failed to persist DB:', err);
  }
}

export function getDb(): DatabaseState {
  return db;
}

// Password & Token Utilities (scrypt + HMAC-SHA256)
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, key] = storedHash.split(':');
  if (!salt || !key) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(key, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export interface AuthTokenPayload {
  userId: string;
  role: UserRole;
  name: string;
  email: string;
  schoolId: string;
  exp: number;
}

export function signAuthToken(payload: Omit<AuthTokenPayload, 'exp'>): string {
  const full: AuthTokenPayload = {
    ...payload,
    exp: Date.now() + 1000 * 60 * 60 * 12, // 12 hours
  };
  const encoded = Buffer.from(JSON.stringify(full)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyAuthToken(token?: string | null): AuthTokenPayload | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as AuthTokenPayload;
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export interface DeviceTokenPayload {
  deviceId: string;
  sessionCode: string;
  exp: number;
}

export function signDeviceToken(deviceId: string, sessionCode: string): string {
  const full: DeviceTokenPayload = {
    deviceId,
    sessionCode,
    exp: Date.now() + 1000 * 60 * 60 * 6,
  };
  const encoded = Buffer.from(JSON.stringify(full)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyDeviceToken(token?: string | null): DeviceTokenPayload | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as DeviceTokenPayload;
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function appendAuditLog(
  actor: { id: string; name: string; role: UserRole },
  action: string,
  target: string,
  details: string
): void {
  db.auditLogs.unshift({
    id: `audit-${crypto.randomUUID().slice(0, 8)}`,
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action,
    target,
    details,
    timestamp: Date.now(),
  });
  if (db.auditLogs.length > 300) {
    db.auditLogs = db.auditLogs.slice(0, 300);
  }
  saveDb();
}

export function categorizeDomainHeuristic(domain: string): {
  category: WebsiteCategory;
  recommendation: AIRecommendationLevel;
} {
  const d = domain.toLowerCase();
  if (['scratch.mit.edu', 'github.com', 'replit.com', 'codepen.io', 'developer.mozilla.org', 'w3schools.com'].some((k) => d.includes(k))) {
    return { category: 'Coding', recommendation: 'Recommended Allow' };
  }
  if (['aistudio.google.com', 'gemini.google.com', 'colab.research.google.com'].some((k) => d.includes(k))) {
    return { category: 'Artificial Intelligence', recommendation: 'Recommended Allow' };
  }
  if (['vexrobotics.com', 'codeiq.vex.com', 'vr.vex.com', 'arduino.cc', 'tinkercad.com'].some((k) => d.includes(k))) {
    return { category: 'Robotics', recommendation: 'Recommended Allow' };
  }
  if (['canva.com', 'figma.com'].some((k) => d.includes(k))) {
    return { category: 'Design', recommendation: 'Recommended Allow' };
  }
  if (['google.com', 'wikipedia.org', 'scholar.google.com', 'nasa.gov'].some((k) => d.includes(k))) {
    return { category: 'Research', recommendation: 'Recommended Allow' };
  }
  if (['docs.google.com', 'forms.google.com', 'classroom.google.com', 'khanacademy.org'].some((k) => d.includes(k))) {
    return { category: 'Education', recommendation: 'Recommended Allow' };
  }
  if (['youtube.com', 'vimeo.com'].some((k) => d.includes(k))) {
    return { category: 'Video', recommendation: 'Conditional Access' };
  }
  if (['facebook.com', 'tiktok.com', 'instagram.com', 'threads.net', 'x.com'].some((k) => d.includes(k))) {
    return { category: 'Social Media', recommendation: 'Recommended Restrict' };
  }
  if (['poki.com', 'y8.com', 'roblox.com', 'crazygames.com', 'friv.com'].some((k) => d.includes(k))) {
    return { category: 'Gaming', recommendation: 'Recommended Restrict' };
  }
  return { category: 'Unknown', recommendation: 'Unknown' };
}

export function evaluateDomainAgainstPolicy(
  domain: string,
  policy: AccessPolicy
): 'Allowed' | 'Blocked' | 'Needs Review' {
  const clean = domain.toLowerCase().replace(/^www\./, '');
  if (!policy.active || policy.mode === 'FREE') {
    const h = categorizeDomainHeuristic(clean);
    return h.recommendation === 'Recommended Restrict' ? 'Needs Review' : 'Allowed';
  }
  const matches = (list: string[]) =>
    list.some((item) => {
      const n = item.toLowerCase().replace(/^www\./, '');
      return clean === n || clean.endsWith(`.${n}`);
    });

  if (matches(policy.blocklist)) return 'Blocked';
  if (policy.mode === 'RESTRICTED') {
    const h = categorizeDomainHeuristic(clean);
    return h.recommendation === 'Conditional Access' ? 'Needs Review' : 'Allowed';
  }
  if (matches(policy.allowlist) || matches(policy.authExceptions)) {
    return 'Allowed';
  }
  return 'Blocked';
}
