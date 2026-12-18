import { sanitizeSafeId } from './ia01Firestore';
import {
  deleteRecord,
  fetchTable,
  getCachedTableRows,
  subscribeTableCache,
  upsertRecord
} from './sheetsApiClient';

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

const mapRowToCbtAttempt = (d: Record<string, unknown>): CbtExamAttemptRecord => ({
  id: String(d.id || ''),
  schemeId: String(d.schemeId || ''),
  kodeSkema: String(d.kodeSkema || ''),
  namaSkema: String(d.namaSkema || ''),
  asesiUid: String(d.asesiUid || ''),
  asesiEmail: String(d.asesiEmail || ''),
  asesiName: String(d.asesiName || ''),
  npmNidn: String(d.npmNidn || ''),
  answers:
    d.answers && typeof d.answers === 'object' ? (d.answers as Record<string, string>) : {},
  correctCount: Number(d.correctCount || 0),
  totalQuestions: Number(d.totalQuestions || 0),
  score: Number(d.score || d.nilaiPersen || 0),
  passingGrade: Number(d.passingGrade || 75),
  passed: Boolean(d.passed),
  cheatWarningCount: Number(d.cheatWarningCount || 0),
  webcamActive: Boolean(d.webcamActive),
  status: d.status === 'Selesai' ? 'Selesai' : 'Sedang Mengerjakan',
  submittedAtStr: String(d.submittedAtStr || '')
});

export const subscribeCbtAttempts = (
  _uid: string,
  _userEmail: string | null | undefined,
  onData: (records: CbtExamAttemptRecord[]) => void,
  onError?: (err: Error) => void
): (() => void) => {
  const emitFromRows = (rows: Record<string, unknown>[]) => {
    onData(rows.filter((r) => r.jenisInstrumen === 'CBT_ATTEMPT').map(mapRowToCbtAttempt));
  };

  if (getCachedTableRows('asesmen').length === 0) {
    void fetchTable('asesmen').catch((e) => {
      if (onError && e instanceof Error) onError(e);
    });
  }
  return subscribeTableCache('asesmen', emitFromRows);
};

export const saveCbtAttemptToFirestore = async (
  record: CbtExamAttemptRecord,
  authUid: string
): Promise<CbtExamAttemptRecord> => {
  const id = sanitizeSafeId(record.id, `CBT_${Date.now()}`);
  const payload: Record<string, unknown> = {
    ...record,
    id,
    jenisInstrumen: 'CBT_ATTEMPT',
    asesiUid: authUid || record.asesiUid,
    ownerId: authUid || record.asesiUid,
    skorTotal: record.correctCount,
    nilaiPersen: record.score,
    submittedAtStr: record.submittedAtStr || new Date().toISOString().slice(0, 10)
  };
  const res = await upsertRecord('asesmen', payload);
  return mapRowToCbtAttempt(res.record);
};

export const deleteCbtAttemptFromFirestore = async (id: string): Promise<void> => {
  await deleteRecord('asesmen', sanitizeSafeId(id, id));
};
