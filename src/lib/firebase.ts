import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { MitLessonPlanItem, OixAgentConfig, OixHarnessActionRecord } from './oixAgents';

export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/drive.file',
];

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

let appInstance: FirebaseApp | null = null;
let firestoreInstance: Firestore | null = null;
let cachedAccessToken: string | null = null;
let isSigningIn = false;
let connectionTested = false;

export function getFirebaseApp(): FirebaseApp {
  if (appInstance) return appInstance;
  const existing = getApps();
  appInstance = existing.length > 0 ? existing[0] : initializeApp(firebaseConfig);
  return appInstance;
}

export function getNamedFirestore(): Firestore {
  if (firestoreInstance) return firestoreInstance;
  const app = getFirebaseApp();
  const cfg = firebaseConfig as { firestoreDatabaseId?: string };
  const databaseId =
    cfg.firestoreDatabaseId || 'ai-studio-gbsarm64emulator-767b93e8-c23d-4266-8ca1-1b5ddf4e3b98';
  firestoreInstance = getFirestore(app, databaseId);
  return firestoreInstance;
}

export function getFirebaseAuth() {
  return getAuth(getFirebaseApp());
}

const googleProvider = new GoogleAuthProvider();
for (const scope of WORKSPACE_SCOPES) {
  googleProvider.addScope(scope);
}
googleProvider.setCustomParameters({
  prompt: 'select_account',
});

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  const auth = getFirebaseAuth();
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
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

export async function testFirestoreConnection(): Promise<{ ok: boolean; offline: boolean; message?: string }> {
  if (connectionTested) return { ok: true, offline: false };
  try {
    const db = getNamedFirestore();
    await getDocFromServer(doc(db, 'test', 'connection'));
    connectionTested = true;
    return { ok: true, offline: false };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('the client is offline')) {
      console.error('Please check your Firebase configuration (client is offline).');
      return { ok: false, offline: true, message: msg };
    }
    // Missing/insufficient permissions on unauthenticated ping is expected before login
    connectionTested = true;
    return { ok: true, offline: false, message: msg };
  }
}

export function initAuth(
  onAuthSuccess?: (user: User, token: string | null) => void,
  onAuthFailure?: () => void,
) {
  const auth = getFirebaseAuth();
  return onAuthStateChanged(auth, (user) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        // User signed into Firebase, Workspace OAuth token only cached in memory per session
        onAuthSuccess?.(user, null);
      }
    } else {
      cachedAccessToken = null;
      onAuthFailure?.();
    }
  });
}

export async function googleSignIn(): Promise<{ user: User; accessToken: string }> {
  const auth = getFirebaseAuth();
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, googleProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Token OAuth do Google Workspace não retornado pelo signInWithPopup.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export function getAccessToken(): string | null {
  return cachedAccessToken;
}

export async function logoutGoogle(): Promise<void> {
  const auth = getFirebaseAuth();
  await auth.signOut();
  cachedAccessToken = null;
}

export async function saveAgentToFirestore(agent: OixAgentConfig): Promise<void> {
  const auth = getFirebaseAuth();
  const user = auth.currentUser;
  if (!user) return;
  const db = getNamedFirestore();
  const path = `agents/${agent.agentId}`;
  const docRef = doc(db, 'agents', agent.agentId);
  try {
    const snap = await getDoc(docRef);
    const mutableFields = {
      name: agent.name,
      role: agent.role,
      mitStudentId: agent.mitStudentId,
      mitCourse: agent.mitCourse,
      googleEmail: agent.googleEmail,
      githubHandle: agent.githubHandle,
      gpuProfile: agent.gpuProfile,
      ...(agent.driveNotebookId ? { driveNotebookId: agent.driveNotebookId } : {}),
      ...(agent.colabUrl ? { colabUrl: agent.colabUrl } : {}),
      updatedAt: serverTimestamp(),
    };
    if (!snap.exists()) {
      await setDoc(docRef, {
        agentId: agent.agentId,
        ...mutableFields,
        ownerUid: user.uid,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(docRef, mutableFields);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveLessonPlanToFirestore(plan: MitLessonPlanItem): Promise<void> {
  const auth = getFirebaseAuth();
  const user = auth.currentUser;
  if (!user) return;
  const db = getNamedFirestore();
  const path = `lessonPlans/${plan.planId}`;
  const docRef = doc(db, 'lessonPlans', plan.planId);
  try {
    const snap = await getDoc(docRef);
    const mutableFields = {
      courseCode: plan.courseCode,
      title: plan.title,
      startIso: plan.startIso,
      endIso: plan.endIso,
      ...(plan.calendarEventId ? { calendarEventId: plan.calendarEventId } : {}),
      ...(plan.calendarLink ? { calendarLink: plan.calendarLink } : {}),
      updatedAt: serverTimestamp(),
    };
    if (!snap.exists()) {
      await setDoc(docRef, {
        planId: plan.planId,
        agentId: plan.agentId,
        ...mutableFields,
        ownerUid: user.uid,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(docRef, mutableFields);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveOixActionToFirestore(action: OixHarnessActionRecord): Promise<void> {
  const auth = getFirebaseAuth();
  const user = auth.currentUser;
  if (!user) return;
  const db = getNamedFirestore();
  const path = `oixActions/${action.actionId}`;
  const docRef = doc(db, 'oixActions', action.actionId);
  try {
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      await setDoc(docRef, {
        actionId: action.actionId,
        actionType: action.actionType,
        repo: action.repo,
        title: action.title,
        ...(action.referenceUrl ? { referenceUrl: action.referenceUrl } : {}),
        vucId: action.vucId,
        status: action.status,
        ownerUid: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function loadOwnerOixStateFromFirestore(): Promise<{
  agents: Partial<OixAgentConfig>[];
  plans: Partial<MitLessonPlanItem>[];
  actions: Partial<OixHarnessActionRecord>[];
}> {
  const auth = getFirebaseAuth();
  const user = auth.currentUser;
  if (!user) return { agents: [], plans: [], actions: [] };
  const db = getNamedFirestore();

  const agentsSnap = await getDocs(query(collection(db, 'agents'), where('ownerUid', '==', user.uid))).catch((err) =>
    handleFirestoreError(err, OperationType.LIST, 'agents'),
  );
  const plansSnap = await getDocs(
    query(collection(db, 'lessonPlans'), where('ownerUid', '==', user.uid)),
  ).catch((err) => handleFirestoreError(err, OperationType.LIST, 'lessonPlans'));
  const actionsSnap = await getDocs(
    query(collection(db, 'oixActions'), where('ownerUid', '==', user.uid)),
  ).catch((err) => handleFirestoreError(err, OperationType.LIST, 'oixActions'));

  return {
    agents: agentsSnap.docs.map((d) => d.data() as Partial<OixAgentConfig>),
    plans: plansSnap.docs.map((d) => d.data() as Partial<MitLessonPlanItem>),
    actions: actionsSnap.docs.map((d) => d.data() as Partial<OixHarnessActionRecord>),
  };
}
