import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDocFromServer,
  getFirestore,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { ClassroomSession, LiveDevice } from '../types';

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId ?? null,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
    return false;
  }
}

// Validate connection immediately on boot
testConnection();

export { onAuthStateChanged, signInWithPopup, signOut, type FirebaseUser };

export async function signInWithFirebaseGoogle(): Promise<FirebaseUser> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function syncUserProfileToFirestore(
  fbUser: FirebaseUser,
  role: 'TEACHER' | 'STUDENT'
): Promise<void> {
  const userPath = `users/${fbUser.uid}`;
  try {
    await setDoc(
      doc(db, 'users', fbUser.uid),
      {
        uid: fbUser.uid,
        displayName: fbUser.displayName || fbUser.email?.split('@')[0] || 'ClassFocus User',
        role,
        schoolId: 'fpt-schools-hanam',
        createdAt: serverTimestamp(),
      },
      { merge: false }
    );
  } catch (error) {
    // Profile may already exist; update displayName only when allowed
    try {
      await updateDoc(doc(db, 'users', fbUser.uid), {
        displayName: fbUser.displayName || fbUser.email?.split('@')[0] || 'ClassFocus User',
      });
    } catch {
      handleFirestoreError(error, OperationType.WRITE, userPath);
    }
  }

  if (fbUser.email) {
    const privatePath = `users/${fbUser.uid}/private/info`;
    try {
      await setDoc(doc(db, 'users', fbUser.uid, 'private', 'info'), {
        email: fbUser.email,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, privatePath);
    }
  }
}

export async function syncSessionToFirestore(session: ClassroomSession): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) return;
  const path = `sessions/${session.code}`;
  try {
    await setDoc(doc(db, 'sessions', session.code), {
      code: session.code,
      className: session.className.slice(0, 80),
      subject: session.subject.slice(0, 80),
      topic: session.topic.slice(0, 200),
      teacherUid: currentUser.uid,
      teacherName: session.teacherName.slice(0, 120),
      status: session.status,
      admissionLocked: Boolean(session.admissionLocked),
      mode: session.mode,
      durationMinutes: session.durationMinutes,
      expectedDevices: session.expectedDevices,
      allowlist: (session.policy.allowlist || []).slice(0, 50),
      blocklist: (session.policy.blocklist || []).slice(0, 50),
      startedAtMs: session.startedAt,
      endsAtMs: session.endsAt,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSessionInFirestore(
  sessionCode: string,
  patch: Partial<{
    status: 'ACTIVE' | 'ENDED';
    admissionLocked: boolean;
    mode: ClassroomSession['mode'];
    allowlist: string[];
    blocklist: string[];
    endsAtMs: number;
  }>
): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) return;
  const path = `sessions/${sessionCode}`;
  try {
    await updateDoc(doc(db, 'sessions', sessionCode), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeToSessionParticipants(
  sessionCode: string,
  onData: (participants: Partial<LiveDevice>[]) => void
): Unsubscribe {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) {
    return () => {};
  }
  const path = `sessions/${sessionCode}/participants`;
  return onSnapshot(
    collection(db, 'sessions', sessionCode, 'participants'),
    (snap) => {
      const list = snap.docs.map((d) => d.data() as Partial<LiveDevice>);
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}
