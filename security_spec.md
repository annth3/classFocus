# ClassFocus V2.0 Firestore Security Specification

## 1. Data Invariants
1. Users can only create their own profile with `role` in `['TEACHER', 'STUDENT']` (never self-escalate to Admin).
2. Private PII (`email`) is isolated under `/users/{userId}/private/info` readable only by the owner or an Admin.
3. A `/sessions/{sessionCode}` document can only be created by a verified signed-in user setting `teacherUid == request.auth.uid` and valid 6-character code `^[A-Z0-9]{6}$`.
4. Once a session reaches `status == 'ENDED'`, updates are blocked (terminal state locking) except by Admins.
5. Students joining `/sessions/{sessionCode}/participants/{deviceId}` MUST start in `approvalStatus == 'PENDING_APPROVAL'`, with `studentUid == request.auth.uid`, and cannot self-approve (`APPROVED`) or edit `teacherUid`.
6. Only the session's `teacherUid` (fetched via parent `get()`) can change `approvalStatus` (`APPROVED`/`REJECTED`).
7. All `createdAt` / `updatedAt` timestamps must match `request.time`, and `createdAt` is immutable on updates.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read/write to `/sessions/CF8A26`.
2. User creating `/users/{uid}` with `role: "ADMIN"`.
3. User reading another user's `/users/{otherUid}/private/info`.
4. User creating `/sessions/invalid-code-too-long` (fails `isValidSessionCode` / `isValidId`).
5. User creating `/sessions/CF8A26` with `teacherUid` spoofed to another UID.
6. Shadow field injection (`isAdmin: true`) in `/sessions/CF8A26`.
7. Updating `/sessions/CF8A26` after `status == 'ENDED'`.
8. Student creating participant doc with `approvalStatus: "APPROVED"` directly (bypassing Waiting Room).
9. Student updating own participant doc to set `approvalStatus: "APPROVED"`.
10. Non-teacher user approving a participant in another teacher's session.
11. Oversized `allowlist` (> 50 domains) or non-string array element injection.
12. Forged `createdAt` or `updatedAt` not equal to `request.time`.
