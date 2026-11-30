export type UserRole = 'TEACHER' | 'STUDENT' | 'ADMIN';

export type AccessMode = 'FREE' | 'RESTRICTED' | 'FOCUS' | 'ASSESSMENT';

export type ApprovalStatus = 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED';

export type DeviceStatus =
  | 'Online'
  | 'Offline'
  | 'Locked'
  | 'Focus Mode'
  | 'Broadcasting'
  | 'Needs Review';

export type CapabilityStatus =
  | 'Available'
  | 'Not Configured'
  | 'Not Supported'
  | 'Permission Required'
  | 'Connection Error';

export type CommandStatus =
  | 'Pending'
  | 'Sent'
  | 'Acknowledged'
  | 'Executed'
  | 'Failed'
  | 'Expired';

export type CommandType =
  | 'LOCK_SCREEN'
  | 'UNLOCK_SCREEN'
  | 'OPEN_URL'
  | 'SEND_MESSAGE'
  | 'REFRESH_POLICY'
  | 'REQUEST_SCREEN_SHARE'
  | 'START_BROADCAST'
  | 'STOP_BROADCAST'
  | 'REMOTE_ASSISTANCE';

export type WebsiteCategory =
  | 'Education'
  | 'Coding'
  | 'Artificial Intelligence'
  | 'Robotics'
  | 'Research'
  | 'Productivity'
  | 'Design'
  | 'Video'
  | 'Social Media'
  | 'Gaming'
  | 'Entertainment'
  | 'Unknown';

export type AIRecommendationLevel =
  | 'Recommended Allow'
  | 'Conditional Access'
  | 'Recommended Restrict'
  | 'Unknown';

export interface UserAccount {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  schoolId: string;
  passwordHash?: string;
  provider: 'local' | 'google';
  createdAt: number;
  updatedAt: number;
}

export interface DeviceCapabilities {
  screenView: CapabilityStatus;
  screenLock: CapabilityStatus;
  screenUnlock: CapabilityStatus;
  teacherBroadcast: CapabilityStatus;
  remoteAssistance: CapabilityStatus;
  browserControl: CapabilityStatus;
  sendMessage: CapabilityStatus;
}

export interface EnrolledDevice {
  id: string;
  deviceCode: string;
  classroomId: string;
  schoolId: string;
  studentName?: string;
  browser: 'Chrome' | 'Edge' | 'Other';
  extensionInstalled: boolean;
  enrolledAt: number;
  updatedAt: number;
  capabilities: DeviceCapabilities;
}

export interface Classroom {
  id: string;
  name: string;
  code: string;
  schoolId: string;
  assignedTeacherIds: string[];
  expectedLaptops: number;
  active: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface AccessPolicy {
  id: string;
  name: string;
  mode: AccessMode;
  allowlist: string[];
  blocklist: string[];
  authExceptions: string[];
  version: number;
  active: boolean;
  expiresAt?: number;
  updatedAt: number;
}

export interface LessonContext {
  subject: string;
  gradeLevel: string;
  topic: string;
  goal: string;
  tools: string[];
  plannedActivities: string;
}

export interface ClassroomSession {
  id: string;
  code: string;
  schoolId: string;
  classroomId: string;
  className: string;
  subject: string;
  topic: string;
  goal: string;
  teacherId: string;
  teacherName: string;
  durationMinutes: number;
  expectedDevices: number;
  mode: AccessMode;
  policy: AccessPolicy;
  lessonContext: LessonContext;
  status: 'ACTIVE' | 'ENDED';
  admissionLocked: boolean;
  broadcasting: boolean;
  startedAt: number;
  endsAt: number;
  endedAt?: number;
}

export interface LiveDeviceState {
  deviceId: string;
  deviceCode: string;
  studentName?: string;
  sessionId: string;
  sessionCode: string;
  approvalStatus: ApprovalStatus;
  status: DeviceStatus;
  online: boolean;
  joinedSession: boolean;
  lastSeen: number;
  currentDomain: string;
  websiteCategory: WebsiteCategory;
  aiRecommendation: AIRecommendationLevel;
  browser: 'Chrome' | 'Edge' | 'Other';
  policyVersion: number;
  policyAcknowledged: boolean;
  policyApplied: boolean;
  locked: boolean;
  lockExpiresAt?: number;
  screenSharing: boolean;
  receivingBroadcast: boolean;
  extensionConnected: boolean;
  deviceConnectorConnected: boolean;
  capabilities: DeviceCapabilities;
}

export interface WebsiteEvent {
  id: string;
  sessionId: string;
  deviceId: string;
  deviceCode: string;
  studentName?: string;
  domain: string;
  category: WebsiteCategory;
  status: 'Allowed' | 'Blocked' | 'Needs Review';
  aiRecommendation: AIRecommendationLevel;
  timestamp: number;
}

export interface AccessRequest {
  id: string;
  sessionId: string;
  deviceId: string;
  deviceCode: string;
  studentName?: string;
  domain: string;
  reason: string;
  status: 'Pending' | 'ApprovedTemp' | 'ApprovedSession' | 'ApprovedDevice' | 'ApprovedClass' | 'Rejected' | 'NeedsClarification';
  aiEvaluation?: {
    recommendation: AIRecommendationLevel;
    reason: string;
  };
  createdAt: number;
  resolvedAt?: number;
  resolvedBy?: string;
}

export interface DeviceCommand {
  id: string;
  teacherId: string;
  sessionId: string;
  targetDeviceId: string;
  targetDeviceCode: string;
  commandType: CommandType;
  payload: Record<string, unknown>;
  status: CommandStatus;
  createdAt: number;
  expiresAt: number;
  executionResult?: string;
}

export interface SessionNotification {
  id: string;
  sessionId: string;
  targetDeviceIds: string[] | 'ALL';
  message: string;
  createdAt: number;
  senderName: string;
}

export interface SessionReport {
  id: string;
  sessionId: string;
  className: string;
  subject: string;
  topic: string;
  teacherName: string;
  durationMinutes: number;
  startedAt: number;
  endedAt: number;
  totalDevices: number;
  connectedDevices: number;
  disconnectedDevices: number;
  totalCommands: number;
  executedCommands: number;
  failedCommands: number;
  blockedAttempts: number;
  accessRequestsTotal: number;
  accessRequestsApproved: number;
  topDomains: Array<{ domain: string; count: number; category: WebsiteCategory }>;
  aiSummary?: {
    deviceUsageSummary: string;
    policyEffectiveness: string;
    incidents: string;
    nextLessonRecommendations: string[];
  };
  teacherNotes: string;
  createdAt: number;
}

export interface ImpactMeasurement {
  id: string;
  label: string;
  className: string;
  recordedAt: string;
  phase: 'Before' | 'After';
  teacherManagementMinutes: number;
  websiteReminderCount: number;
  classOpenUrlSeconds: number;
  outOfPolicyVisits: number;
  commandSuccessRate: number;
  teacherSatisfaction: number;
  studentConvenience: number;
}

export interface AuditLog {
  id: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  target: string;
  details: string;
  timestamp: number;
}

export interface TestResultRecord {
  id: string;
  testCase: string;
  expectedResult: string;
  actualResult: string;
  status: 'Not Tested' | 'Passed' | 'Failed' | 'Blocked';
  notes: string;
  updatedAt: number;
}

export interface DeviceConnectorConfig {
  toolName: 'Veyon' | 'None';
  version: string;
  endpointUrl: string;
  status: 'Connected' | 'Disconnected' | 'Not Configured' | 'Error';
  lastCheckedAt?: number;
  notes: string;
}
