import type {
  AccessRequest,
  AIInsightAlert,
  ClassroomSession,
  DeviceCommand,
  LiveDevice,
  SessionReport,
  WebsiteCategory,
  WebsiteEvent,
  AIRecommendationLevel,
} from '../types';

const STUDENT_NAMES = [
  'Nguyễn Minh Anh', 'Trần Đức Bảo', 'Lê Ngọc Chi', 'Phạm Gia Huy', 'Hoàng Thảo Linh',
  'Vũ Tuấn Kiệt', 'Đặng Khánh Ly', 'Bùi Quang Minh', 'Đỗ Hải Nam', 'Ngô Phương Nhi',
  'Dương Quốc Phong', 'Lý Bảo Quyên', 'Trịnh Công Sơn', 'Mai Thanh Tâm', 'Vương Anh Thư',
  'Phan Trung Tín', 'Nguyễn Hoàng Trang', 'Trần Nhật Trường', 'Lê Bảo Uyên', 'Phạm Đình Vinh',
  'Hoàng Yến Vy', 'Vũ Khắc Việt', 'Đặng Minh Xuân', 'Bùi Hà Yên', 'Đỗ Gia An',
  'Ngô Tuấn Anh', 'Dương Thảo Nguyên', 'Lý Hoàng Phúc', 'Trịnh Mỹ Duyên', 'Mai Đức Thịnh',
];

const DEMO_SAMPLE_SITES: Array<{
  domain: string;
  category: WebsiteCategory;
  rec: AIRecommendationLevel;
  preview: LiveDevice['demoPreviewType'];
  needsReview?: boolean;
}> = [
  { domain: 'aistudio.google.com', category: 'Artificial Intelligence', rec: 'Recommended Allow', preview: 'aistudio' },
  { domain: 'scratch.mit.edu', category: 'Coding', rec: 'Recommended Allow', preview: 'scratch' },
  { domain: 'canva.com', category: 'Design', rec: 'Recommended Allow', preview: 'canva' },
  { domain: 'github.com', category: 'Coding', rec: 'Recommended Allow', preview: 'github' },
  { domain: 'google.com', category: 'Research', rec: 'Recommended Allow', preview: 'google' },
  { domain: 'aistudio.google.com', category: 'Artificial Intelligence', rec: 'Recommended Allow', preview: 'aistudio' },
  { domain: 'scratch.mit.edu', category: 'Coding', rec: 'Recommended Allow', preview: 'scratch' },
  { domain: 'canva.com', category: 'Design', rec: 'Recommended Allow', preview: 'canva' },
];

export function createDemoSession(): ClassroomSession {
  const now = Date.now();
  return {
    id: 'demo-sess-11a1',
    code: 'CF8A26',
    schoolId: 'fpt-schools-hanam',
    classroomId: 'room-11a1',
    className: '11A1',
    subject: 'Coding',
    topic: 'Vibe Coding – Môi trường xanh',
    goal: 'Học sinh sử dụng Google AI Studio, Scratch và Canva để thiết kế sản phẩm truyền thông Môi trường xanh.',
    teacherId: 'teacher-haan',
    teacherName: 'Nguyễn Thị Hà An',
    durationMinutes: 45,
    expectedDevices: 30,
    mode: 'RESTRICTED',
    policy: {
      id: 'demo-policy-1',
      name: 'Chính sách Coding – Môi trường xanh',
      mode: 'RESTRICTED',
      allowlist: ['aistudio.google.com', 'scratch.mit.edu', 'canva.com', 'github.com', 'google.com'],
      blocklist: ['poki.com', 'tiktok.com', 'facebook.com'],
      authExceptions: ['accounts.google.com', 'oauth2.googleapis.com'],
      version: 2,
      active: true,
      expiresAt: now + 35 * 60 * 1000,
      updatedAt: now - 5 * 60 * 1000,
    },
    lessonContext: {
      subject: 'Coding 11',
      gradeLevel: '11',
      topic: 'Vibe Coding – Môi trường xanh',
      goal: 'Học sinh sử dụng Google AI Studio để tạo website và tìm kiếm tài nguyên minh họa về bảo vệ môi trường.',
      tools: ['Google AI Studio', 'Scratch', 'Canva', 'GitHub'],
      plannedActivities: 'Thiết kế giao diện web, tìm ảnh minh họa, viết mã nguồn và chia sẻ sản phẩm.',
    },
    status: 'ACTIVE',
    broadcasting: false,
    startedAt: now - 14 * 60 * 1000,
    endsAt: now + 31 * 60 * 1000,
  };
}

export function createDemoDevices(): LiveDevice[] {
  const now = Date.now();
  return STUDENT_NAMES.map((studentName, idx) => {
    const num = String(idx + 1).padStart(2, '0');
    const code = `LAPTOP-${num}`;

    // 2 offline laptops (29, 30)
    if (idx >= 28) {
      return {
        deviceId: `demo-dev-${num}`,
        deviceCode: code,
        studentName,
        sessionId: 'demo-sess-11a1',
        sessionCode: 'CF8A26',
        status: 'Offline',
        online: false,
        lastSeen: now - (idx === 28 ? 180000 : 420000),
        currentDomain: '—',
        websiteCategory: 'Unknown',
        aiRecommendation: 'Unknown',
        browser: idx % 3 === 0 ? 'Edge' : 'Chrome',
        policyVersion: 1,
        policyAcknowledged: false,
        locked: false,
        screenSharing: false,
        receivingBroadcast: false,
        extensionConnected: false,
        demoPreviewType: 'offline',
        capabilities: {
          screenView: 'Not Supported',
          screenLock: 'Available',
          screenUnlock: 'Available',
          teacherBroadcast: 'Available',
          remoteAssistance: 'Available',
          browserControl: 'Available',
          sendMessage: 'Available',
        },
      };
    }

    // 4 laptops needing review (04, 11, 18, 25)
    let site = DEMO_SAMPLE_SITES[idx % DEMO_SAMPLE_SITES.length];
    let needsReview = false;
    if (idx === 3) {
      site = { domain: 'youtube.com', category: 'Video', rec: 'Conditional Access', preview: 'youtube', needsReview: true };
      needsReview = true;
    } else if (idx === 10) {
      site = { domain: 'poki.com', category: 'Gaming', rec: 'Recommended Restrict', preview: 'poki', needsReview: true };
      needsReview = true;
    } else if (idx === 17) {
      site = { domain: 'facebook.com', category: 'Social Media', rec: 'Recommended Restrict', preview: 'facebook', needsReview: true };
      needsReview = true;
    } else if (idx === 24) {
      site = { domain: 'tiktok.com', category: 'Social Media', rec: 'Recommended Restrict', preview: 'tiktok', needsReview: true };
      needsReview = true;
    }

    return {
      deviceId: `demo-dev-${num}`,
      deviceCode: code,
      studentName,
      sessionId: 'demo-sess-11a1',
      sessionCode: 'CF8A26',
      status: needsReview ? 'Needs Review' : 'Online',
      online: true,
      lastSeen: now - (idx % 5) * 3000,
      currentDomain: site.domain,
      websiteCategory: site.category,
      aiRecommendation: site.rec,
      browser: idx % 4 === 0 ? 'Edge' : 'Chrome',
      policyVersion: 2,
      policyAcknowledged: true,
      locked: false,
      screenSharing: true,
      receivingBroadcast: false,
      extensionConnected: true,
      demoPreviewType: site.preview,
      capabilities: {
        screenView: 'Available',
        screenLock: 'Available',
        screenUnlock: 'Available',
        teacherBroadcast: 'Available',
        remoteAssistance: 'Available',
        browserControl: 'Available',
        sendMessage: 'Available',
      },
    };
  });
}

export function createDemoEvents(devices: LiveDevice[]): WebsiteEvent[] {
  const now = Date.now();
  return devices
    .filter((d) => d.online)
    .map((d, i) => ({
      id: `demo-evt-${i}`,
      sessionId: 'demo-sess-11a1',
      deviceId: d.deviceId,
      deviceCode: d.deviceCode,
      studentName: d.studentName,
      domain: d.currentDomain,
      category: d.websiteCategory,
      status: d.status === 'Needs Review' ? ('Needs Review' as const) : ('Allowed' as const),
      aiRecommendation: d.aiRecommendation,
      timestamp: now - i * 12000,
    }));
}

export const DEMO_ACCESS_REQUESTS: AccessRequest[] = [
  {
    id: 'demo-req-1',
    sessionId: 'demo-sess-11a1',
    deviceId: 'demo-dev-04',
    deviceCode: 'LAPTOP-04',
    studentName: 'Phạm Gia Huy',
    domain: 'youtube.com',
    reason: 'Em cần xem video hướng dẫn lập trình hiệu ứng chuyển động trên Scratch.',
    status: 'Pending',
    aiEvaluation: {
      recommendation: 'Conditional Access',
      reason: 'YouTube có thể phục vụ xem hướng dẫn Coding, khuyến nghị cho phép tạm thời hoặc xác minh mục đích.',
    },
    createdAt: Date.now() - 95000,
  },
  {
    id: 'demo-req-2',
    sessionId: 'demo-sess-11a1',
    deviceId: 'demo-dev-09',
    deviceCode: 'LAPTOP-09',
    studentName: 'Đỗ Hải Nam',
    domain: 'unsplash.com',
    reason: 'Em tìm ảnh thiên nhiên xanh để chèn vào trang web dự án.',
    status: 'Pending',
    aiEvaluation: {
      recommendation: 'Recommended Allow',
      reason: 'Nguồn hình ảnh minh họa phù hợp với chủ đề "Vibe Coding – Môi trường xanh".',
    },
    createdAt: Date.now() - 45000,
  },
];

export const DEMO_AI_INSIGHTS: AIInsightAlert[] = [
  {
    id: 'ins-1',
    severity: 'warning',
    title: '4 laptop đang mở tên miền cần xác minh',
    timestamp: Date.now() - 60000,
    relatedDevices: ['LAPTOP-04', 'LAPTOP-11', 'LAPTOP-18', 'LAPTOP-25'],
    description: 'Phát hiện truy cập youtube.com, poki.com, facebook.com và tiktok.com trong phiên Coding.',
    suggestedAction: 'Xem xét bật Focus Mode hoặc gửi lời nhắc quay lại Google AI Studio / Scratch.',
  },
  {
    id: 'ins-2',
    severity: 'info',
    title: 'Website YouTube cần xác minh ngữ cảnh',
    timestamp: Date.now() - 120000,
    relatedDevices: ['LAPTOP-04'],
    description: 'Website YouTube có thể phục vụ học tập hoặc giải trí. Học sinh đã gửi lý do xem video hướng dẫn Scratch.',
    suggestedAction: 'Phê duyệt tạm thời cho LAPTOP-04 hoặc từ chối nếu không cần thiết.',
  },
  {
    id: 'ins-3',
    severity: 'alert',
    title: '2 thiết bị ngoại tuyến trong phiên học',
    timestamp: Date.now() - 180000,
    relatedDevices: ['LAPTOP-29', 'LAPTOP-30'],
    description: 'LAPTOP-29 và LAPTOP-30 chưa ghi nhận tín hiệu heartbeat từ Extension.',
    suggestedAction: 'Kiểm tra kết nối Wi-Fi hoặc trạng thái ClassFocus Student Connect.',
  },
];

export const DEMO_INITIAL_COMMANDS: DeviceCommand[] = [
  {
    id: 'demo-cmd-1',
    teacherId: 'teacher-haan',
    sessionId: 'demo-sess-11a1',
    targetDeviceId: 'ALL',
    targetDeviceCode: 'Toàn lớp (28 thiết bị)',
    commandType: 'OPEN_URL',
    payload: { url: 'https://aistudio.google.com' },
    status: 'Executed',
    createdAt: Date.now() - 600000,
    expiresAt: Date.now() - 540000,
    executionResult: '28/28 thiết bị trực tuyến đã mở URL',
  },
];

export const DEMO_INITIAL_REPORT: SessionReport = {
  id: 'demo-rep-prev',
  sessionId: 'demo-sess-prev',
  className: '11A1',
  subject: 'Coding',
  topic: 'Vibe Coding – Môi trường xanh (Tiết mẫu)',
  teacherName: 'Nguyễn Thị Hà An',
  durationMinutes: 45,
  startedAt: Date.now() - 45 * 60 * 1000,
  endedAt: Date.now(),
  totalDevices: 30,
  connectedDevices: 28,
  disconnectedDevices: 2,
  totalCommands: 4,
  executedCommands: 4,
  failedCommands: 0,
  blockedAttempts: 6,
  accessRequestsTotal: 2,
  accessRequestsApproved: 1,
  topDomains: [
    { domain: 'aistudio.google.com', count: 14, category: 'Artificial Intelligence' },
    { domain: 'scratch.mit.edu', count: 9, category: 'Coding' },
    { domain: 'canva.com', count: 6, category: 'Design' },
    { domain: 'github.com', count: 4, category: 'Coding' },
    { domain: 'youtube.com', count: 2, category: 'Video' },
  ],
  aiSummary: {
    deviceUsageSummary: '28/30 laptop duy trì kết nối ổn định; phần lớn tập trung trên Google AI Studio, Scratch và Canva.',
    policyEffectiveness: 'Chính sách giới hạn đã ngăn 6 lượt truy cập trò chơi/mạng xã hội và phê duyệt 1 yêu cầu học tập hợp lệ.',
    incidents: '2 thiết bị (LAPTOP-29, LAPTOP-30) mất kết nối giữa tiết do tắt trình duyệt.',
    nextLessonRecommendations: [
      'Bật Focus Mode ngay từ phút thứ 5 khi học sinh bắt đầu thực hành cá nhân.',
      'Bổ sung unsplash.com vào danh sách cho phép cho chủ đề thiết kế web.',
    ],
  },
  teacherNotes: 'Tiết học diễn ra tích cực, học sinh tạo được sản phẩm giao diện đầu tiên trong 25 phút.',
  createdAt: Date.now(),
};
