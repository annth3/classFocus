import assert from 'node:assert/strict';

/**
 * ClassFocus V2.0 — Dirty Dozen Firestore Security Rules Verification Suite
 * Mirrors the exact invariants enforced by /firestore.rules.
 */

interface MockAuth {
  uid: string;
  email: string;
  email_verified: boolean;
}

const VALID_ID_RE = /^[a-zA-Z0-9_\-]+$/;
const VALID_SESSION_CODE_RE = /^[A-Z0-9]{6}$/;

function isSignedIn(auth: MockAuth | null): boolean {
  return auth !== null && auth.email_verified === true;
}

function isAdmin(auth: MockAuth | null): boolean {
  return isSignedIn(auth) && auth?.email === 'annth3@fpt.edu.vn';
}

function canCreateUser(auth: MockAuth | null, userId: string, data: Record<string, unknown>): boolean {
  if (!isSignedIn(auth) || !VALID_ID_RE.test(userId) || auth!.uid !== userId) return false;
  const required = ['uid', 'displayName', 'role', 'schoolId', 'createdAt'];
  const keys = Object.keys(data);
  if (!required.every((k) => keys.includes(k))) return false;
  if (!keys.every((k) => required.includes(k))) return false;
  if (data.uid !== auth!.uid) return false;
  if (data.role !== 'TEACHER' && data.role !== 'STUDENT') return false;
  if (data.createdAt !== 'SERVER_TIME') return false;
  return true;
}

function canReadPrivate(auth: MockAuth | null, userId: string): boolean {
  return isSignedIn(auth) && (auth!.uid === userId || isAdmin(auth));
}

function canCreateSession(
  auth: MockAuth | null,
  sessionCode: string,
  data: Record<string, unknown>
): boolean {
  if (!isSignedIn(auth) || !VALID_SESSION_CODE_RE.test(sessionCode)) return false;
  const required = [
    'code', 'className', 'subject', 'topic', 'teacherUid', 'teacherName',
    'status', 'admissionLocked', 'mode', 'startedAtMs', 'endsAtMs', 'createdAt', 'updatedAt',
  ];
  const allowed = [
    ...required, 'durationMinutes', 'expectedDevices', 'allowlist', 'blocklist',
  ];
  const keys = Object.keys(data);
  if (!required.every((k) => keys.includes(k))) return false;
  if (!keys.every((k) => allowed.includes(k))) return false;
  if (data.code !== sessionCode || data.teacherUid !== auth!.uid) return false;
  if (data.status !== 'ACTIVE') return false;
  if (data.createdAt !== 'SERVER_TIME' || data.updatedAt !== 'SERVER_TIME') return false;
  if (Array.isArray(data.allowlist)) {
    if (data.allowlist.length > 50) return false;
    if (data.allowlist.length > 0 && typeof data.allowlist[0] !== 'string') return false;
  }
  return true;
}

function canUpdateSession(
  auth: MockAuth | null,
  existing: Record<string, unknown>,
  incoming: Record<string, unknown>
): boolean {
  if (!isSignedIn(auth)) return false;
  if (existing.status === 'ENDED' && !isAdmin(auth)) return false;
  if (incoming.updatedAt !== 'SERVER_TIME') return false;
  return existing.teacherUid === auth!.uid || isAdmin(auth);
}

function canCreateParticipant(
  auth: MockAuth | null,
  deviceId: string,
  parentSession: { status: string; admissionLocked: boolean; teacherUid: string },
  data: Record<string, unknown>
): boolean {
  if (!isSignedIn(auth) || !VALID_ID_RE.test(deviceId)) return false;
  if (data.studentUid !== auth!.uid) return false;
  if (data.approvalStatus !== 'PENDING_APPROVAL') return false;
  if (parentSession.status !== 'ACTIVE' || parentSession.admissionLocked) return false;
  if (data.teacherUid !== parentSession.teacherUid) return false;
  if (data.createdAt !== 'SERVER_TIME' || data.updatedAt !== 'SERVER_TIME') return false;
  return true;
}

function canUpdateParticipant(
  auth: MockAuth | null,
  existing: Record<string, unknown>,
  incoming: Record<string, unknown>
): boolean {
  if (!isSignedIn(auth)) return false;
  if (isAdmin(auth)) return true;
  if (existing.teacherUid === auth!.uid) return true;
  if (existing.studentUid === auth!.uid) {
    return incoming.approvalStatus === existing.approvalStatus;
  }
  return false;
}

const teacherAuth: MockAuth = { uid: 'teacher_1', email: 'gv@fpt.edu.vn', email_verified: true };
const studentAuth: MockAuth = { uid: 'student_1', email: 'hs@fpt.edu.vn', email_verified: true };
const otherAuth: MockAuth = { uid: 'other_1', email: 'other@fpt.edu.vn', email_verified: true };

const baseSession = {
  code: 'CF8A26',
  className: '7A1',
  subject: 'Tin hoc',
  topic: 'IoT',
  teacherUid: 'teacher_1',
  teacherName: 'Nguyen Thi Ha An',
  status: 'ACTIVE',
  admissionLocked: false,
  mode: 'RESTRICTED',
  startedAtMs: 1000,
  endsAtMs: 2000,
  createdAt: 'SERVER_TIME',
  updatedAt: 'SERVER_TIME',
};

// 1. Unauthenticated access denied
assert.equal(isSignedIn(null), false, 'Dirty #1 failed');
// 2. Role self-escalation to ADMIN denied
assert.equal(
  canCreateUser(studentAuth, 'student_1', {
    uid: 'student_1', displayName: 'HS', role: 'ADMIN', schoolId: 'fpt', createdAt: 'SERVER_TIME',
  }),
  false,
  'Dirty #2 failed'
);
// 3. Reading another user private PII denied
assert.equal(canReadPrivate(otherAuth, 'student_1'), false, 'Dirty #3 failed');
// 4. Invalid session code rejected
assert.equal(
  canCreateSession(teacherAuth, 'invalid-code-too-long', { ...baseSession, code: 'invalid-code-too-long' }),
  false,
  'Dirty #4 failed'
);
// 5. Spoofing teacherUid rejected
assert.equal(
  canCreateSession(otherAuth, 'CF8A26', { ...baseSession, teacherUid: 'teacher_1' }),
  false,
  'Dirty #5 failed'
);
// 6. Shadow field injection rejected
assert.equal(
  canCreateSession(teacherAuth, 'CF8A26', { ...baseSession, isAdmin: true }),
  false,
  'Dirty #6 failed'
);
// 7. Terminal state ENDED session update rejected
assert.equal(
  canUpdateSession(teacherAuth, { ...baseSession, status: 'ENDED' }, { ...baseSession, status: 'ACTIVE', updatedAt: 'SERVER_TIME' }),
  false,
  'Dirty #7 failed'
);
// 8. Student bypassing Waiting Room with APPROVED on create rejected
assert.equal(
  canCreateParticipant(
    studentAuth,
    'dev_1',
    { status: 'ACTIVE', admissionLocked: false, teacherUid: 'teacher_1' },
    { studentUid: 'student_1', teacherUid: 'teacher_1', approvalStatus: 'APPROVED', createdAt: 'SERVER_TIME', updatedAt: 'SERVER_TIME' }
  ),
  false,
  'Dirty #8 failed'
);
// 9. Student self-approving via update rejected
assert.equal(
  canUpdateParticipant(
    studentAuth,
    { studentUid: 'student_1', teacherUid: 'teacher_1', approvalStatus: 'PENDING_APPROVAL' },
    { studentUid: 'student_1', teacherUid: 'teacher_1', approvalStatus: 'APPROVED' }
  ),
  false,
  'Dirty #9 failed'
);
// 10. Non-teacher approving participant in another teacher session rejected
assert.equal(
  canUpdateParticipant(
    otherAuth,
    { studentUid: 'student_1', teacherUid: 'teacher_1', approvalStatus: 'PENDING_APPROVAL' },
    { studentUid: 'student_1', teacherUid: 'teacher_1', approvalStatus: 'APPROVED' }
  ),
  false,
  'Dirty #10 failed'
);
// 11. Oversized allowlist (>50) or non-string array rejected
assert.equal(
  canCreateSession(teacherAuth, 'CF8A26', { ...baseSession, allowlist: Array.from({ length: 51 }, (_, i) => `s${i}.edu.vn`) }),
  false,
  'Dirty #11a failed'
);
assert.equal(
  canCreateSession(teacherAuth, 'CF8A26', { ...baseSession, allowlist: [12345] }),
  false,
  'Dirty #11b failed'
);
// 12. Forged timestamp rejected
assert.equal(
  canCreateSession(teacherAuth, 'CF8A26', { ...baseSession, createdAt: '2026-01-01T00:00:00Z' }),
  false,
  'Dirty #12 failed'
);

console.log('All 12 Dirty Dozen security assertions passed.');
