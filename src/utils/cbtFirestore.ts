import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { sanitizeSafeId } from './ia01Firestore';
import { BOOTSTRAPPED_ADMIN_EMAIL } from './masterFirestore';

export const CBT_ATTEMPTS_COLLECTION = 'cbt_attempts';

export interface CbtExamAttemptRecord {
  id: string;
  schemeId: string;
  kodeSkema: string;
  namaSkema: string;
  asesiUid: string;
  asesiEmail: string;
  asesiName: string;
  npmNidn: string;
  answers: Record<string, string>;
  correctCount: number;
  totalQuestions: number;
  score: number;
  passingGrade: number;
  passed: boolean;
  cheatWarningCount: number;
  webcamActive: boolean;
  status: 'Sedang Mengerjakan' | 'Selesai';
  submittedAtStr: string;
}

const clampStr = (val: unknown, maxLen: number): string =>
  typeof val === 'string' ? val.trim().slice(0, maxLen) : '';

const clampNum = (val: unknown, min: number, max: number, fallback = 0): number => {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
};

const mapDocToCbtAttempt = (
  docId: string,
  d: Record<string, unknown>
): CbtExamAttemptRecord => ({
  id: String(d.id || docId),
  schemeId: String(d.schemeId || ''),
  kodeSkema: String(d.kodeSkema || ''),
  namaSkema: String(d.namaSkema || ''),
  asesiUid: String(d.asesiUid || ''),
  asesiEmail: String(d.asesiEmail || ''),
  asesiName: String(d.asesiName || ''),
  npmNidn: String(d.npmNidn || ''),
  answers:
    d.answers && typeof d.answers === 'object'
      ? (d.answers as Record<string, string>)
      : {},
  correctCount: Number(d.correctCount || 0),
  totalQuestions: Number(d.totalQuestions || 0),
  score: Number(d.score || 0),
  passingGrade: Number(d.passingGrade || 75),
  passed: Boolean(d.passed),
  cheatWarningCount: Number(d.cheatWarningCount || 0),
  webcamActive: Boolean(d.webcamActive),
  status: d.status === 'Selesai' ? 'Selesai' : 'Sedang Mengerjakan',
  submittedAtStr: String(d.submittedAtStr || '')
});

export const subscribeCbtAttempts = (
  uid: string,
  userEmail: string | null | undefined,
  onData: (records: CbtExamAttemptRecord[]) => void,
  onError?: (err: Error) => void
): (() => void) => {
  const colRef = collection(db, CBT_ATTEMPTS_COLLECTION);
  const q =
    userEmail === BOOTSTRAPPED_ADMIN_EMAIL
      ? query(colRef)
      : query(colRef, where('asesiUid', '==', uid));

  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((s) =>
          mapDocToCbtAttempt(s.id, s.data() as Record<string, unknown>)
        )
      );
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, CBT_ATTEMPTS_COLLECTION);
      } catch (e) {
        if (onError && e instanceof Error) onError(e);
      }
    }
  );
};

export const saveCbtAttemptToFirestore = async (
  record: CbtExamAttemptRecord,
  authUid: string
): Promise<CbtExamAttemptRecord> => {
  const id = sanitizeSafeId(record.id, `CBT_${Date.now()}`);
  const safeUid = sanitizeSafeId(authUid, authUid);
  const safeAnswers: Record<string, string> = {};
  Object.entries(record.answers || {})
    .slice(0, 100)
    .forEach(([k, v]) => {
      safeAnswers[sanitizeSafeId(k, k)] = clampStr(v, 32);
    });

  const payload = {
    id,
    schemeId: sanitizeSafeId(record.schemeId, 'EXAM_DEFAULT'),
    kodeSkema: clampStr(record.kodeSkema, 64),
    namaSkema: clampStr(record.namaSkema, 220) || 'Skema Ujian CBT',
    asesiUid: safeUid,
    asesiEmail: clampStr(record.asesiEmail, 150),
    asesiName: clampStr(record.asesiName, 150) || 'Peserta Ujian',
    npmNidn: clampStr(record.npmNidn, 100),
    answers: safeAnswers,
    correctCount: clampNum(record.correctCount, 0, 200, 0),
    totalQuestions: clampNum(record.totalQuestions, 0, 200, 0),
    score: clampNum(record.score, 0, 100, 0),
    passingGrade: clampNum(record.passingGrade, 0, 100, 75),
    passed: Boolean(record.passed),
    cheatWarningCount: clampNum(record.cheatWarningCount, 0, 100, 0),
    webcamActive: Boolean(record.webcamActive),
    status: record.status === 'Selesai' ? ('Selesai' as const) : ('Sedang Mengerjakan' as const),
    submittedAtStr: clampStr(record.submittedAtStr, 32) || new Date().toISOString().slice(0, 10)
  };

  const path = `${CBT_ATTEMPTS_COLLECTION}/${id}`;
  try {
    await setDoc(doc(db, CBT_ATTEMPTS_COLLECTION, id), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
  return { ...record, ...payload };
};

export const deleteCbtAttemptFromFirestore = async (id: string): Promise<void> => {
  const safeId = sanitizeSafeId(id, id);
  const path = `${CBT_ATTEMPTS_COLLECTION}/${safeId}`;
  try {
    await deleteDoc(doc(db, CBT_ATTEMPTS_COLLECTION, safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
};
