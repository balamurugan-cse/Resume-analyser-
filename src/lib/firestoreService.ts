import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { deleteObject, getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import type {
  CareerRoadmapDocument,
  CareerRoadmapResult,
  ExtractedResumeData,
  JobMatchDocument,
  JobMatchResult,
  ReportRecord,
  ResumeAnalysisDocument,
  ResumeAnalysisResult,
  ResumeDocument,
  SupportedGeminiModel,
  UserProfile,
} from '../types/resume.ts';
import { db, handleFirestoreError, OperationType, storage } from './firebase.ts';

function toMillis(val: unknown): number {
  if (!val) return 0;
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'object' && val !== null && 'seconds' in val) {
    return Number((val as { seconds: number }).seconds) * 1000;
  }
  if (typeof val === 'string' || typeof val === 'number') {
    const t = new Date(val).getTime();
    return Number.isNaN(t) ? 0 : t;
  }
  return 0;
}

export function formatFirestoreDate(val: unknown): string {
  const ms = toMillis(val);
  if (!ms) return 'Just now';
  return new Date(ms).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function generateSafeDocId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
}

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  const docRef = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      const existing = snap.data() as UserProfile;
      // Sync verified flag if changed
      if (existing.emailVerified !== user.emailVerified && user.emailVerified) {
        await updateDoc(docRef, {
          emailVerified: true,
          email: (user.email || existing.email).slice(0, 200),
          updatedAt: serverTimestamp(),
        });
        return { ...existing, emailVerified: true };
      }
      return existing;
    }

    const defaultProfile: UserProfile = {
      userId: user.uid,
      displayName: (user.displayName || user.email?.split('@')[0] || 'ResumeIQ Member').slice(0, 120),
      email: (user.email || '').slice(0, 200),
      emailVerified: Boolean(user.emailVerified),
      preferredModel: 'gemini-4-hydrogen',
      themePreference: 'light',
      targetRole: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    if (user.emailVerified) {
      await setDoc(docRef, defaultProfile);
    }
    return defaultProfile;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateUserProfile(
  uid: string,
  updates: Partial<Pick<UserProfile, 'displayName' | 'preferredModel' | 'themePreference' | 'targetRole'>>,
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const cleanPayload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (typeof updates.displayName === 'string' && updates.displayName.trim()) {
      cleanPayload.displayName = updates.displayName.trim().slice(0, 120);
    }
    if (updates.preferredModel) {
      cleanPayload.preferredModel = updates.preferredModel;
    }
    if (updates.themePreference) {
      cleanPayload.themePreference = updates.themePreference;
    }
    if (typeof updates.targetRole === 'string') {
      cleanPayload.targetRole = updates.targetRole.trim().slice(0, 140);
    }
    await updateDoc(doc(db, 'users', uid), cleanPayload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function uploadResumeToStorage(
  uid: string,
  resumeId: string,
  file: File,
): Promise<{ storagePath: string; downloadUrl: string }> {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 140);
  const storagePath = `users/${uid}/resumes/${resumeId}/${safeName}`;
  const storageRef = ref(storage, storagePath);

  try {
    await uploadBytes(storageRef, file, {
      contentType:
        file.type ||
        (file.name.toLowerCase().endsWith('.pdf')
          ? 'application/pdf'
          : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'),
      customMetadata: {
        ownerId: uid,
        originalFileName: safeName,
      },
    });
    const downloadUrl = await getDownloadURL(storageRef);
    return { storagePath, downloadUrl };
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    const msg = err instanceof Error ? err.message : String(err);
    if (
      code.includes('storage/unauthorized') ||
      code.includes('storage/unknown') ||
      code.includes('storage/bucket-not-found') ||
      code.includes('storage/retry-limit-exceeded') ||
      msg.includes('404') ||
      msg.includes('CORS')
    ) {
      throw new Error(
        `FIREBASE_STORAGE_UNAVAILABLE: Could not upload raw document to Firebase Storage (${code || 'bucket/rules not enabled'}). Enable Firebase Storage in the Firebase Console and deploy storage.rules to allow private per-user uploads.`,
      );
    }
    throw err;
  }
}

export async function saveResumeRecord(
  uid: string,
  resumeId: string,
  data: {
    fileName: string;
    mimeType: string;
    fileSize: number;
    storagePath: string;
    downloadUrl: string;
    rawText: string;
    extractedData: ExtractedResumeData;
    verifiedByUser: boolean;
  },
): Promise<ResumeDocument> {
  const path = `users/${uid}/resumes/${resumeId}`;
  try {
    const payload = {
      userId: uid,
      fileName: data.fileName.slice(0, 240),
      mimeType: (data.mimeType || 'application/octet-stream').slice(0, 160),
      fileSize: Math.min(Math.max(1, Number(data.fileSize) || 1), 5242880),
      storagePath: data.storagePath.slice(0, 400),
      downloadUrl: data.downloadUrl.slice(0, 2000),
      rawText: data.rawText.slice(0, 50000),
      extractedData: data.extractedData,
      verifiedByUser: Boolean(data.verifiedByUser),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'users', uid, 'resumes', resumeId), payload);
    return {
      id: resumeId,
      ...payload,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateResumeExtractedData(
  uid: string,
  resumeId: string,
  extractedData: ExtractedResumeData,
  verifiedByUser: boolean,
): Promise<void> {
  const path = `users/${uid}/resumes/${resumeId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'resumes', resumeId), {
      extractedData,
      verifiedByUser,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteResumeRecord(uid: string, resume: ResumeDocument): Promise<void> {
  const path = `users/${uid}/resumes/${resume.id}`;
  try {
    if (resume.storagePath && !resume.storagePath.startsWith('firestore-only/')) {
      try {
        await deleteObject(ref(storage, resume.storagePath));
      } catch {
        // Ignore missing storage object during cleanup
      }
    }
    await deleteDoc(doc(db, 'users', uid, 'resumes', resume.id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveAnalysisRecord(
  uid: string,
  data: {
    resumeId: string;
    resumeFileName: string;
    modelUsed: string;
    result: ResumeAnalysisResult;
  },
): Promise<ResumeAnalysisDocument> {
  const analysisId = generateSafeDocId('an');
  const path = `users/${uid}/analyses/${analysisId}`;
  try {
    const payload = {
      userId: uid,
      resumeId: data.resumeId,
      resumeFileName: data.resumeFileName.slice(0, 240),
      modelUsed: data.modelUsed.slice(0, 64),
      result: data.result,
      createdAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'users', uid, 'analyses', analysisId), payload);
    return {
      id: analysisId,
      ...payload,
      createdAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function saveJobMatchRecord(
  uid: string,
  data: {
    resumeId: string;
    resumeFileName: string;
    jobTitle: string;
    companyName: string;
    jobDescription: string;
    modelUsed: string;
    result: JobMatchResult;
  },
): Promise<JobMatchDocument> {
  const matchId = generateSafeDocId('jm');
  const path = `users/${uid}/jobMatches/${matchId}`;
  try {
    const payload = {
      userId: uid,
      resumeId: data.resumeId,
      resumeFileName: data.resumeFileName.slice(0, 240),
      jobTitle: data.jobTitle.trim().slice(0, 160),
      companyName: data.companyName.trim().slice(0, 160),
      jobDescription: data.jobDescription.trim().slice(0, 30000),
      modelUsed: data.modelUsed.slice(0, 64),
      result: data.result,
      createdAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'users', uid, 'jobMatches', matchId), payload);
    return {
      id: matchId,
      ...payload,
      createdAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function saveRoadmapRecord(
  uid: string,
  data: {
    resumeId: string;
    resumeFileName: string;
    jobMatchId?: string;
    targetRole: string;
    modelUsed: string;
    result: CareerRoadmapResult;
  },
): Promise<CareerRoadmapDocument> {
  const roadmapId = generateSafeDocId('rm');
  const path = `users/${uid}/roadmaps/${roadmapId}`;
  try {
    const payload: Record<string, unknown> = {
      userId: uid,
      resumeId: data.resumeId,
      resumeFileName: data.resumeFileName.slice(0, 240),
      targetRole: data.targetRole.trim().slice(0, 160),
      modelUsed: data.modelUsed.slice(0, 64),
      result: data.result,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (data.jobMatchId) {
      payload.jobMatchId = data.jobMatchId.slice(0, 128);
    }
    await setDoc(doc(db, 'users', uid, 'roadmaps', roadmapId), payload);
    return {
      id: roadmapId,
      userId: uid,
      resumeId: data.resumeId,
      resumeFileName: data.resumeFileName,
      jobMatchId: data.jobMatchId,
      targetRole: data.targetRole,
      modelUsed: data.modelUsed,
      result: data.result,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateRoadmapMilestones(
  uid: string,
  roadmapId: string,
  updatedResult: CareerRoadmapResult,
): Promise<void> {
  const path = `users/${uid}/roadmaps/${roadmapId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'roadmaps', roadmapId), {
      result: updatedResult,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function saveReportRecord(
  uid: string,
  data: {
    resumeId: string;
    analysisId: string;
    jobMatchId?: string;
    roadmapId?: string;
    title: string;
    deliveryType: ReportRecord['deliveryType'];
    recipientEmail?: string;
    deliveryStatus: ReportRecord['deliveryStatus'];
    messageId?: string;
    errorMessage?: string;
  },
): Promise<ReportRecord> {
  const reportId = generateSafeDocId('rep');
  const path = `users/${uid}/reports/${reportId}`;
  try {
    const payload: Record<string, unknown> = {
      userId: uid,
      resumeId: data.resumeId.slice(0, 128),
      analysisId: (data.analysisId || '').slice(0, 128),
      title: data.title.slice(0, 200),
      deliveryType: data.deliveryType,
      deliveryStatus: data.deliveryStatus,
      createdAt: serverTimestamp(),
    };
    if (data.jobMatchId) payload.jobMatchId = data.jobMatchId.slice(0, 128);
    if (data.roadmapId) payload.roadmapId = data.roadmapId.slice(0, 128);
    if (data.recipientEmail) payload.recipientEmail = data.recipientEmail.slice(0, 200);
    if (data.messageId) payload.messageId = data.messageId.slice(0, 200);
    if (data.errorMessage) payload.errorMessage = data.errorMessage.slice(0, 500);

    await setDoc(doc(db, 'users', uid, 'reports', reportId), payload);
    return {
      id: reportId,
      userId: uid,
      resumeId: data.resumeId,
      analysisId: data.analysisId,
      jobMatchId: data.jobMatchId,
      roadmapId: data.roadmapId,
      title: data.title,
      deliveryType: data.deliveryType,
      recipientEmail: data.recipientEmail,
      deliveryStatus: data.deliveryStatus,
      messageId: data.messageId,
      errorMessage: data.errorMessage,
      createdAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

async function listUserSubcollection<T extends { id: string; createdAt?: unknown }>(
  uid: string,
  subcollection: string,
): Promise<T[]> {
  const path = `users/${uid}/${subcollection}`;
  try {
    const q = query(
      collection(db, 'users', uid, subcollection),
      where('userId', '==', uid),
      limit(50),
    );
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<T, 'id'>) }) as T);
    return items.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function loadUserWorkspaceData(uid: string): Promise<{
  resumes: ResumeDocument[];
  analyses: ResumeAnalysisDocument[];
  jobMatches: JobMatchDocument[];
  roadmaps: CareerRoadmapDocument[];
  reports: ReportRecord[];
}> {
  const [resumes, analyses, jobMatches, roadmaps, reports] = await Promise.all([
    listUserSubcollection<ResumeDocument>(uid, 'resumes'),
    listUserSubcollection<ResumeAnalysisDocument>(uid, 'analyses'),
    listUserSubcollection<JobMatchDocument>(uid, 'jobMatches'),
    listUserSubcollection<CareerRoadmapDocument>(uid, 'roadmaps'),
    listUserSubcollection<ReportRecord>(uid, 'reports'),
  ]);

  return { resumes, analyses, jobMatches, roadmaps, reports };
}

export async function deleteAllUserAccountData(
  uid: string,
  resumes: ResumeDocument[],
): Promise<void> {
  // 1. Remove raw files from Firebase Storage
  for (const r of resumes) {
    if (r.storagePath && !r.storagePath.startsWith('firestore-only/')) {
      try {
        await deleteObject(ref(storage, r.storagePath));
      } catch {
        // Continue deleting remaining records
      }
    }
  }

  // 2. Delete all subcollection documents before removing parent profile
  const subcollections = ['reports', 'roadmaps', 'jobMatches', 'analyses', 'resumes'] as const;
  for (const sub of subcollections) {
    const q = query(collection(db, 'users', uid, sub), where('userId', '==', uid), limit(100));
    const snap = await getDocs(q);
    for (const d of snap.docs) {
      try {
        await deleteDoc(d.ref);
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `users/${uid}/${sub}/${d.id}`);
      }
    }
  }

  // 3. Delete root user profile document
  try {
    await deleteDoc(doc(db, 'users', uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}`);
  }
}

export function isSupportedModel(val: string): val is SupportedGeminiModel {
  return val === 'gemini-4-hydrogen' || val === 'gemini-4-neon' || val === 'gemini-3.5-flash-lite';
}
