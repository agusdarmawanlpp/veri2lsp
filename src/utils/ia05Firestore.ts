import {
  IA05AnswerItem,
  IA05BankQuestion,
  IA05ExamAttempt,
  IA05ExamKeyBundle,
  IA05ExamKeyItem,
  IA05ExamPackage,
  IA05QuestionType,
  IA05SafeExamQuestion
} from '../types';
import { sanitizeSafeId } from './ia01Firestore';
import {
  deleteRecord,
  fetchTable,
  getCachedTableRows,
  submitIa05AttemptViaApi,
  subscribeTableCache,
  upsertRecord
} from './sheetsApiClient';

const clampString = (val: unknown, maxLen: number): string =>
  typeof val === 'string' ? val.trim().slice(0, maxLen) : '';

export const buildIa05AttemptId = (
  examId: string,
  asesiId: string,
  asesiUid: string
): string => {
  const e = sanitizeSafeId(examId, 'EXM');
  const a = sanitizeSafeId(asesiId || asesiUid, 'ASI');
  return sanitizeSafeId(`ATT_${e}_${a}`, `ATT_${Date.now()}`);
};

const mapRowToBankQuestion = (d: Record<string, unknown>): IA05BankQuestion => ({
  id: String(d.id || ''),
  skemaId: String(d.skemaId || ''),
  kodeSkema: String(d.kodeSkema || ''),
  namaSkema: String(d.namaSkema || ''),
  unitId: String(d.unitId || ''),
  kodeUnit: String(d.kodeUnit || ''),
  judulUnit: String(d.judulUnit || ''),
  elemenId: String(d.elemenId || ''),
  kodeElemen: String(d.kodeElemen || ''),
  kukId: String(d.kukId || ''),
  kodeKuk: String(d.kodeKuk || ''),
  deskripsiKuk: String(d.deskripsiKuk || ''),
  kodeMuk: String(d.kodeMuk || ''),
  tipe: (d.tipe as IA05QuestionType) || 'Pilihan Ganda',
  pertanyaan: String(d.pertanyaan || ''),
  opsiList: Array.isArray(d.opsiList) ? (d.opsiList as string[]) : [],
  kunciJawaban: typeof d.kunciJawaban === 'string' ? d.kunciJawaban : '',
  rubrikUraian: typeof d.rubrikUraian === 'string' ? d.rubrikUraian : '',
  bobot: Number(d.bobot || 10),
  tingkatKesulitan:
    d.tingkatKesulitan === 'Menengah' || d.tingkatKesulitan === 'Lanjut'
      ? d.tingkatKesulitan
      : 'Dasar',
  ownerUid: String(d.ownerUid || d.ownerId || ''),
  updatedAtLocal: String(d.updatedAtLocal || d.updatedAt || '')
});

const mapRowToExamPackage = (d: Record<string, unknown>): IA05ExamPackage => ({
  id: String(d.id || ''),
  skemaId: String(d.skemaId || ''),
  kodeSkema: String(d.kodeSkema || ''),
  namaSkema: String(d.namaSkema || ''),
  kodeMuk: String(d.kodeMuk || ''),
  kodeInstrumen: String(d.kodeInstrumen || 'FR.IA.05'),
  jadwalId: String(d.jadwalId || ''),
  kodeJadwal: String(d.kodeJadwal || ''),
  namaJadwal: String(d.namaJadwal || ''),
  tuk: String(d.tuk || ''),
  asesorName: String(d.asesorName || ''),
  judulUjian: String(d.judulUjian || ''),
  petunjukUjian: String(d.petunjukUjian || ''),
  durasiMenit: Number(d.durasiMenit || 60),
  passingGrade: Number(d.passingGrade || 70),
  acakSoal: Boolean(d.acakSoal),
  status:
    d.status === 'Diterbitkan' || d.status === 'Ditutup' ? d.status : 'Draft',
  questions: Array.isArray(d.questions)
    ? (d.questions as IA05SafeExamQuestion[])
    : [],
  totalSoal: Number(d.totalSoal || 0),
  totalBobot: Number(d.totalBobot || 0),
  ownerUid: String(d.ownerUid || d.ownerId || ''),
  updatedAtLocal: String(d.updatedAtLocal || d.updatedAt || '')
});

const mapRowToAttempt = (d: Record<string, unknown>): IA05ExamAttempt => ({
  id: String(d.id || ''),
  examId: String(d.examId || ''),
  examOwnerUid: String(d.examOwnerUid || ''),
  asesiUid: String(d.asesiUid || ''),
  asesiId: String(d.asesiId || ''),
  asesiName: String(d.asesiName || ''),
  asesorName: String(d.asesorName || ''),
  skemaId: String(d.skemaId || ''),
  namaSkema: String(d.namaSkema || ''),
  judulUjian: String(d.judulUjian || ''),
  durasiMenit: Number(d.durasiMenit || 60),
  passingGrade: Number(d.passingGrade || 70),
  answers: Array.isArray(d.answers) ? (d.answers as IA05AnswerItem[]) : [],
  skorObjektif: Number(d.skorObjektif || 0),
  skorUraian: Number(d.skorUraian || 0),
  skorTotal: Number(d.skorTotal || 0),
  totalBobot: Number(d.totalBobot || 0),
  nilaiPersen: Number(d.nilaiPersen || 0),
  rekomendasi:
    d.rekomendasi === 'Kompeten' || d.rekomendasi === 'Belum Kompeten'
      ? d.rekomendasi
      : 'Proses',
  umpanBalikAsesor: String(d.umpanBalikAsesor || ''),
  tandaTanganAsesor: String(d.tandaTanganAsesor || ''),
  status:
    d.status === 'Terkirim' ||
    d.status === 'Menunggu Koreksi Uraian' ||
    d.status === 'Selesai Dinilai'
      ? d.status
      : 'Sedang Mengerjakan',
  startedAtMs: typeof d.startedAtMs === 'number' ? d.startedAtMs : undefined,
  lastSavedAtMs: typeof d.lastSavedAtMs === 'number' ? d.lastSavedAtMs : undefined,
  submittedAtMs: typeof d.submittedAtMs === 'number' ? d.submittedAtMs : undefined,
  gradedAtMs: typeof d.gradedAtMs === 'number' ? d.gradedAtMs : undefined,
  serverOffsetMs: 0
});

export const subscribeIA05BankQuestions = (
  _uid: string,
  _userEmail: string | null | undefined,
  onData: (records: IA05BankQuestion[]) => void,
  onError?: (err: Error) => void
): (() => void) => {
  const emit = (rows: Record<string, unknown>[]) => {
    onData(rows.filter((r) => r.jenisInstrumen === 'IA05_BANK').map(mapRowToBankQuestion));
  };
  if (getCachedTableRows('asesmen').length === 0) {
    void fetchTable('asesmen').catch((e) => {
      if (onError && e instanceof Error) onError(e);
    });
  }
  return subscribeTableCache('asesmen', emit);
};

export const subscribeIA05Exams = (
  _uid: string,
  _userEmail: string | null | undefined,
  onData: (records: IA05ExamPackage[]) => void,
  onError?: (err: Error) => void
): (() => void) => {
  const emit = (rows: Record<string, unknown>[]) => {
    onData(rows.filter((r) => r.jenisInstrumen === 'IA05_EXAM').map(mapRowToExamPackage));
  };
  if (getCachedTableRows('asesmen').length === 0) {
    void fetchTable('asesmen').catch((e) => {
      if (onError && e instanceof Error) onError(e);
    });
  }
  return subscribeTableCache('asesmen', emit);
};

export const subscribeIA05Attempts = (
  _uid: string,
  _userEmail: string | null | undefined,
  onData: (records: IA05ExamAttempt[]) => void,
  onError?: (err: Error) => void
): (() => void) => {
  const emit = (rows: Record<string, unknown>[]) => {
    onData(rows.filter((r) => r.jenisInstrumen === 'IA05_ATTEMPT').map(mapRowToAttempt));
  };
  if (getCachedTableRows('asesmen').length === 0) {
    void fetchTable('asesmen').catch((e) => {
      if (onError && e instanceof Error) onError(e);
    });
  }
  return subscribeTableCache('asesmen', emit);
};

export const saveIA05BankQuestion = async (
  q: IA05BankQuestion,
  ownerUid: string
): Promise<IA05BankQuestion> => {
  const id = sanitizeSafeId(q.id || `IA05Q_${Date.now()}`, `IA05Q_${Date.now()}`);
  const res = await upsertRecord('asesmen', {
    ...q,
    id,
    jenisInstrumen: 'IA05_BANK',
    ownerId: ownerUid,
    ownerUid
  });
  return mapRowToBankQuestion(res.record);
};

export const deleteIA05BankQuestion = async (questionId: string): Promise<void> => {
  await deleteRecord('asesmen', sanitizeSafeId(questionId, questionId));
};

export const saveIA05ExamPackageWithKeys = async (params: {
  exam: IA05ExamPackage;
  keys: IA05ExamKeyItem[];
  ownerUid: string;
}): Promise<IA05ExamPackage> => {
  const { exam, keys, ownerUid } = params;
  const examId = sanitizeSafeId(exam.id || `IA05EXM_${Date.now()}`, `IA05EXM_${Date.now()}`);

  const examRes = await upsertRecord('asesmen', {
    ...exam,
    id: examId,
    jenisInstrumen: 'IA05_EXAM',
    ownerId: ownerUid,
    ownerUid
  });

  await upsertRecord('asesmen', {
    id: sanitizeSafeId(`IA05KEY_${examId}`, `IA05KEY_${Date.now()}`),
    jenisInstrumen: 'IA05_KEY',
    examId,
    keys,
    ownerId: ownerUid,
    ownerUid
  });

  return mapRowToExamPackage(examRes.record);
};

export const getIA05ExamKeys = async (
  examId: string
): Promise<IA05ExamKeyBundle | null> => {
  const safeExamId = sanitizeSafeId(examId, examId);
  const keyId = sanitizeSafeId(`IA05KEY_${safeExamId}`, safeExamId);
  let rows = getCachedTableRows('asesmen');
  if (rows.length === 0) {
    rows = await fetchTable('asesmen');
  }
  const found = rows.find((r) => r.id === keyId || (r.jenisInstrumen === 'IA05_KEY' && r.examId === safeExamId));
  if (!found) return null;
  return {
    id: String(found.id || keyId),
    examId: String(found.examId || safeExamId),
    keys: Array.isArray(found.keys) ? (found.keys as IA05ExamKeyItem[]) : [],
    ownerUid: String(found.ownerUid || found.ownerId || '')
  };
};

export const startIA05AttemptWithServerTimer = async (params: {
  exam: IA05ExamPackage;
  asesiId: string;
  asesiName: string;
  asesiUid: string;
  existingAttempt?: IA05ExamAttempt;
}): Promise<IA05ExamAttempt> => {
  const { exam, asesiId, asesiName, asesiUid, existingAttempt } = params;
  const now = Date.now();
  if (existingAttempt) {
    return existingAttempt;
  }
  const attemptId = buildIa05AttemptId(exam.id, asesiId, asesiUid);
  const initialAnswers: IA05AnswerItem[] = exam.questions.map((q) => ({
    questionId: q.id,
    jawabanAsesi: '',
    skorDiperoleh: 0,
    bobotMaksimal: q.bobot,
    isAutoGraded: q.tipe !== 'Uraian',
    isBenar: false,
    catatanAsesor: '',
    sudahDinilai: false
  }));

  const payload: Record<string, unknown> = {
    id: attemptId,
    jenisInstrumen: 'IA05_ATTEMPT',
    examId: exam.id,
    examOwnerUid: exam.ownerUid || asesiUid,
    asesiUid,
    asesiId,
    asesiName: clampString(asesiName, 150) || 'Asesi',
    asesorName: clampString(exam.asesorName, 150) || 'Asesor',
    skemaId: exam.skemaId,
    namaSkema: exam.namaSkema,
    judulUjian: exam.judulUjian,
    durasiMenit: exam.durasiMenit,
    passingGrade: exam.passingGrade,
    answers: initialAnswers,
    skorObjektif: 0,
    skorUraian: 0,
    skorTotal: 0,
    totalBobot: exam.totalBobot,
    nilaiPersen: 0,
    rekomendasi: 'Proses',
    status: 'Sedang Mengerjakan',
    startedAtMs: now,
    lastSavedAtMs: now,
    ownerId: asesiUid
  };

  const res = await upsertRecord('asesmen', payload);
  return mapRowToAttempt(res.record);
};

export const autosaveOrSubmitIA05Attempt = async (params: {
  attempt: IA05ExamAttempt;
  answers: IA05AnswerItem[];
  submit: boolean;
}): Promise<IA05ExamAttempt> => {
  const { attempt, answers, submit } = params;
  const now = Date.now();
  const nextPayload: IA05ExamAttempt = {
    ...attempt,
    answers,
    status: submit ? 'Terkirim' : 'Sedang Mengerjakan',
    lastSavedAtMs: now,
    submittedAtMs: submit ? now : attempt.submittedAtMs
  };

  if (submit) {
    const saved = await submitIa05AttemptViaApi<Record<string, unknown>>({
      ...nextPayload,
      jenisInstrumen: 'IA05_ATTEMPT',
      ownerId: attempt.asesiUid
    });
    return mapRowToAttempt(saved);
  }

  const res = await upsertRecord('asesmen', {
    ...nextPayload,
    jenisInstrumen: 'IA05_ATTEMPT',
    ownerId: attempt.asesiUid
  });
  return mapRowToAttempt(res.record);
};

const normalizeTextForMatch = (val: string): string =>
  val.trim().toLowerCase().replace(/\s+/g, ' ');

export const autoGradeObjectiveAnswers = (
  exam: IA05ExamPackage,
  keyBundle: IA05ExamKeyBundle,
  existingAnswers: IA05AnswerItem[]
): {
  gradedAnswers: IA05AnswerItem[];
  skorObjektif: number;
  skorUraian: number;
  skorTotal: number;
  totalBobot: number;
  nilaiPersen: number;
  hasEssay: boolean;
  allEssaysGraded: boolean;
} => {
  const keyMap = new Map<string, IA05ExamKeyItem>();
  keyBundle.keys.forEach((k) => keyMap.set(k.questionId, k));

  const ansMap = new Map<string, IA05AnswerItem>();
  existingAnswers.forEach((a) => ansMap.set(a.questionId, a));

  let hasEssay = false;
  let allEssaysGraded = true;
  let skorObjektif = 0;
  let skorUraian = 0;
  let totalBobot = 0;

  const gradedAnswers: IA05AnswerItem[] = exam.questions.map((q) => {
    const prev = ansMap.get(q.id);
    const key = keyMap.get(q.id);
    const bobot = q.bobot;
    totalBobot += bobot;
    const rawAnswer = prev?.jawabanAsesi || '';

    if (q.tipe === 'Uraian') {
      hasEssay = true;
      const essayScored = Boolean(prev?.sudahDinilai);
      if (!essayScored) allEssaysGraded = false;
      const pts = Math.max(0, Math.min(bobot, Number(prev?.skorDiperoleh || 0)));
      skorUraian += pts;
      return {
        questionId: q.id,
        jawabanAsesi: rawAnswer,
        skorDiperoleh: pts,
        bobotMaksimal: bobot,
        isAutoGraded: false,
        isBenar: pts >= bobot * 0.6,
        catatanAsesor: prev?.catatanAsesor || '',
        sudahDinilai: essayScored
      };
    }

    const expectedRaw = key?.kunciJawaban || '';
    const normAns = normalizeTextForMatch(rawAnswer);
    let isBenar = false;

    if (normAns.length > 0 && expectedRaw.trim().length > 0) {
      if (q.tipe === 'Isian Singkat') {
        const accepted = expectedRaw
          .split(/[|;]+/)
          .map((x) => normalizeTextForMatch(x))
          .filter(Boolean);
        isBenar = accepted.includes(normAns);
      } else if (q.tipe === 'Pilihan Ganda') {
        const normExp = normalizeTextForMatch(expectedRaw);
        if (normAns === normExp) {
          isBenar = true;
        } else if (normExp.length === 1 && /^[a-f]$/.test(normExp)) {
          const idx = normExp.charCodeAt(0) - 97;
          const optAtIdx = q.opsiList[idx];
          isBenar = Boolean(optAtIdx && normalizeTextForMatch(optAtIdx) === normAns);
        }
      } else {
        isBenar = normAns === normalizeTextForMatch(expectedRaw);
      }
    }

    const pts = isBenar ? bobot : 0;
    skorObjektif += pts;

    return {
      questionId: q.id,
      jawabanAsesi: rawAnswer,
      skorDiperoleh: pts,
      bobotMaksimal: bobot,
      isAutoGraded: true,
      isBenar,
      catatanAsesor: prev?.catatanAsesor || '',
      sudahDinilai: true
    };
  });

  const skorTotal = skorObjektif + skorUraian;
  const nilaiPersen =
    totalBobot > 0 ? Math.min(100, Math.round((skorTotal / totalBobot) * 100)) : 0;

  return {
    gradedAnswers,
    skorObjektif,
    skorUraian,
    skorTotal,
    totalBobot,
    nilaiPersen,
    hasEssay,
    allEssaysGraded
  };
};

export const gradeIA05Attempt = async (params: {
  attempt: IA05ExamAttempt;
  answers: IA05AnswerItem[];
  exam: IA05ExamPackage;
  rekomendasi: 'Proses' | 'Kompeten' | 'Belum Kompeten';
  umpanBalikAsesor: string;
  tandaTanganAsesor: string;
  status: 'Menunggu Koreksi Uraian' | 'Selesai Dinilai';
}): Promise<IA05ExamAttempt> => {
  const { attempt, answers, exam, rekomendasi, umpanBalikAsesor, tandaTanganAsesor, status } = params;
  const qTypeMap = new Map<string, IA05QuestionType>();
  exam.questions.forEach((q) => qTypeMap.set(q.id, q.tipe));

  let skorObjektif = 0;
  let skorUraian = 0;
  answers.forEach((a) => {
    const tipe = qTypeMap.get(a.questionId);
    if (tipe === 'Uraian') skorUraian += Number(a.skorDiperoleh || 0);
    else skorObjektif += Number(a.skorDiperoleh || 0);
  });

  const skorTotal = skorObjektif + skorUraian;
  const totalBobot = exam.totalBobot || attempt.totalBobot || 100;
  const nilaiPersen = totalBobot > 0 ? Math.min(100, Math.round((skorTotal / totalBobot) * 100)) : 0;

  const res = await upsertRecord('asesmen', {
    ...attempt,
    jenisInstrumen: 'IA05_ATTEMPT',
    answers,
    skorObjektif,
    skorUraian,
    skorTotal,
    totalBobot,
    nilaiPersen,
    rekomendasi,
    umpanBalikAsesor,
    tandaTanganAsesor,
    status,
    gradedAtMs: Date.now()
  });

  return mapRowToAttempt(res.record);
};
