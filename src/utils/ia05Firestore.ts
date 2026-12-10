import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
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

const BANK_COLLECTION = 'ia05_question_bank';
const EXAMS_COLLECTION = 'ia05_exams';
const KEYS_COLLECTION = 'ia05_exam_keys';
const ATTEMPTS_COLLECTION = 'ia05_attempts';
const BOOTSTRAPPED_ADMIN_EMAIL = 'agusdarmawanlpp@gmail.com';

const clampString = (val: string | undefined, maxLen: number): string =>
  (val || '').trim().slice(0, maxLen);

const shortHash = (input: string): string => {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36).toUpperCase();
};

const toMillis = (val: unknown): number | undefined => {
  if (val instanceof Timestamp) return val.toMillis();
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  return undefined;
};

const VALID_TYPES: IA05QuestionType[] = [
  'Pilihan Ganda',
  'Benar / Salah',
  'Isian Singkat',
  'Uraian'
];

const normalizeQuestionType = (val: unknown): IA05QuestionType =>
  VALID_TYPES.includes(val as IA05QuestionType)
    ? (val as IA05QuestionType)
    : 'Pilihan Ganda';

const normalizeOpsiList = (tipe: IA05QuestionType, opsiList: string[] | undefined): string[] => {
  if (tipe === 'Benar / Salah') {
    return ['Benar', 'Salah'];
  }
  if (tipe === 'Isian Singkat' || tipe === 'Uraian') {
    return [];
  }
  return (opsiList || [])
    .map((o) => clampString(o, 250))
    .filter(Boolean)
    .slice(0, 6);
};

export const buildIa05AttemptId = (
  examId: string,
  asesiId: string,
  asesiUid: string
): string => {
  const e = sanitizeSafeId(examId, 'EXM');
  const a = sanitizeSafeId(asesiId, 'ASI');
  const u = sanitizeSafeId(asesiUid, 'USR').slice(0, 12);
  const raw = `ATT_${e}_${a}_${u}`;
  if (raw.length <= 128) return raw;
  return `ATT_${shortHash(raw)}_${u}`.slice(0, 128);
};

const mapDocToBankQuestion = (
  docId: string,
  d: Record<string, unknown>
): IA05BankQuestion => {
  const tipe = normalizeQuestionType(d.tipe);
  return {
    id: String(d.id || docId),
    skemaId: String(d.skemaId || ''),
    kodeSkema: typeof d.kodeSkema === 'string' ? d.kodeSkema : '',
    namaSkema: String(d.namaSkema || ''),
    unitId: String(d.unitId || ''),
    kodeUnit: String(d.kodeUnit || ''),
    judulUnit: String(d.judulUnit || ''),
    elemenId: String(d.elemenId || ''),
    kodeElemen: typeof d.kodeElemen === 'string' ? d.kodeElemen : '',
    kukId: String(d.kukId || ''),
    kodeKuk: typeof d.kodeKuk === 'string' ? d.kodeKuk : '',
    deskripsiKuk: typeof d.deskripsiKuk === 'string' ? d.deskripsiKuk : '',
    kodeMuk: typeof d.kodeMuk === 'string' ? d.kodeMuk : '',
    tipe,
    pertanyaan: String(d.pertanyaan || ''),
    opsiList: Array.isArray(d.opsiList)
      ? d.opsiList.filter((x): x is string => typeof x === 'string')
      : [],
    kunciJawaban: typeof d.kunciJawaban === 'string' ? d.kunciJawaban : '',
    rubrikUraian: typeof d.rubrikUraian === 'string' ? d.rubrikUraian : '',
    bobot: Math.max(1, Math.min(100, Number(d.bobot || 10))),
    tingkatKesulitan:
      d.tingkatKesulitan === 'Dasar' ||
      d.tingkatKesulitan === 'Lanjut'
        ? d.tingkatKesulitan
        : 'Menengah',
    ownerUid: typeof d.ownerUid === 'string' ? d.ownerUid : ''
  };
};

const mapDocToExamPackage = (
  docId: string,
  d: Record<string, unknown>
): IA05ExamPackage => ({
  id: String(d.id || docId),
  skemaId: String(d.skemaId || ''),
  kodeSkema: typeof d.kodeSkema === 'string' ? d.kodeSkema : '',
  namaSkema: String(d.namaSkema || ''),
  kodeMuk: typeof d.kodeMuk === 'string' ? d.kodeMuk : '',
  kodeInstrumen: typeof d.kodeInstrumen === 'string' ? d.kodeInstrumen : '',
  jadwalId: String(d.jadwalId || ''),
  kodeJadwal: typeof d.kodeJadwal === 'string' ? d.kodeJadwal : '',
  namaJadwal: typeof d.namaJadwal === 'string' ? d.namaJadwal : '',
  tuk: typeof d.tuk === 'string' ? d.tuk : '',
  asesorName: String(d.asesorName || ''),
  judulUjian: String(d.judulUjian || ''),
  petunjukUjian: typeof d.petunjukUjian === 'string' ? d.petunjukUjian : '',
  durasiMenit: Math.max(1, Math.min(300, Number(d.durasiMenit || 60))),
  passingGrade: Math.max(0, Math.min(100, Number(d.passingGrade ?? 70))),
  acakSoal: Boolean(d.acakSoal),
  status:
    d.status === 'Diterbitkan' || d.status === 'Ditutup' ? d.status : 'Draft',
  questions: Array.isArray(d.questions)
    ? (d.questions as IA05SafeExamQuestion[])
    : [],
  totalSoal: Number(d.totalSoal || 0),
  totalBobot: Number(d.totalBobot || 0),
  ownerUid: typeof d.ownerUid === 'string' ? d.ownerUid : ''
});

const mapDocToAttempt = (
  docId: string,
  d: Record<string, unknown>
): IA05ExamAttempt => ({
  id: String(d.id || docId),
  examId: String(d.examId || ''),
  examOwnerUid: String(d.examOwnerUid || ''),
  asesiUid: String(d.asesiUid || ''),
  asesiId: String(d.asesiId || ''),
  asesiName: String(d.asesiName || ''),
  asesorName: typeof d.asesorName === 'string' ? d.asesorName : '',
  skemaId: String(d.skemaId || ''),
  namaSkema: String(d.namaSkema || ''),
  judulUjian: String(d.judulUjian || ''),
  durasiMenit: Math.max(1, Math.min(300, Number(d.durasiMenit || 60))),
  passingGrade: Math.max(0, Math.min(100, Number(d.passingGrade ?? 70))),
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
  umpanBalikAsesor:
    typeof d.umpanBalikAsesor === 'string' ? d.umpanBalikAsesor : '',
  tandaTanganAsesor:
    typeof d.tandaTanganAsesor === 'string' ? d.tandaTanganAsesor : '',
  status:
    d.status === 'Terkirim' ||
    d.status === 'Menunggu Koreksi Uraian' ||
    d.status === 'Selesai Dinilai'
      ? d.status
      : 'Sedang Mengerjakan',
  startedAtMs: toMillis(d.startedAt),
  lastSavedAtMs: toMillis(d.lastSavedAt),
  submittedAtMs: toMillis(d.submittedAt),
  gradedAtMs: toMillis(d.gradedAt)
});

export const subscribeIA05BankQuestions = (
  uid: string,
  userEmail: string | null | undefined,
  onData: (records: IA05BankQuestion[]) => void,
  onError?: (err: Error) => void
): (() => void) => {
  const isBootstrappedAdmin = userEmail === BOOTSTRAPPED_ADMIN_EMAIL;
  const colRef = collection(db, BANK_COLLECTION);
  const q = isBootstrappedAdmin
    ? query(colRef)
    : query(colRef, where('ownerUid', '==', uid));

  return onSnapshot(
    q,
    (snapshot) => {
      onData(
        snapshot.docs.map((snap) =>
          mapDocToBankQuestion(snap.id, snap.data() as Record<string, unknown>)
        )
      );
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, BANK_COLLECTION);
      } catch (wrappedErr) {
        if (onError && wrappedErr instanceof Error) onError(wrappedErr);
      }
    }
  );
};

export const subscribeIA05Exams = (
  uid: string,
  userEmail: string | null | undefined,
  onData: (records: IA05ExamPackage[]) => void,
  onError?: (err: Error) => void
): (() => void) => {
  const isBootstrappedAdmin = userEmail === BOOTSTRAPPED_ADMIN_EMAIL;
  const colRef = collection(db, EXAMS_COLLECTION);

  if (isBootstrappedAdmin) {
    return onSnapshot(
      query(colRef),
      (snapshot) => {
        onData(
          snapshot.docs.map((snap) =>
            mapDocToExamPackage(snap.id, snap.data() as Record<string, unknown>)
          )
        );
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, EXAMS_COLLECTION);
        } catch (wrappedErr) {
          if (onError && wrappedErr instanceof Error) onError(wrappedErr);
        }
      }
    );
  }

  const buckets: Record<string, Record<string, IA05ExamPackage>> = {
    owner: {},
    published: {}
  };

  const emitMerged = () => {
    const merged: Record<string, IA05ExamPackage> = {
      ...buckets.published,
      ...buckets.owner
    };
    onData(Object.values(merged));
  };

  const handleErr = (error: unknown) => {
    try {
      handleFirestoreError(error, OperationType.LIST, EXAMS_COLLECTION);
    } catch (wrappedErr) {
      if (onError && wrappedErr instanceof Error) onError(wrappedErr);
    }
  };

  const unsubs = [
    onSnapshot(
      query(colRef, where('ownerUid', '==', uid)),
      (snap) => {
        const next: Record<string, IA05ExamPackage> = {};
        snap.docs.forEach((docSnap) => {
          const item = mapDocToExamPackage(
            docSnap.id,
            docSnap.data() as Record<string, unknown>
          );
          next[item.id] = item;
        });
        buckets.owner = next;
        emitMerged();
      },
      handleErr
    ),
    onSnapshot(
      query(colRef, where('status', '==', 'Diterbitkan')),
      (snap) => {
        const next: Record<string, IA05ExamPackage> = {};
        snap.docs.forEach((docSnap) => {
          const item = mapDocToExamPackage(
            docSnap.id,
            docSnap.data() as Record<string, unknown>
          );
          next[item.id] = item;
        });
        buckets.published = next;
        emitMerged();
      },
      handleErr
    )
  ];

  return () => {
    unsubs.forEach((u) => u());
  };
};

export const subscribeIA05Attempts = (
  uid: string,
  userEmail: string | null | undefined,
  onData: (records: IA05ExamAttempt[]) => void,
  onError?: (err: Error) => void
): (() => void) => {
  const isBootstrappedAdmin = userEmail === BOOTSTRAPPED_ADMIN_EMAIL;
  const colRef = collection(db, ATTEMPTS_COLLECTION);

  if (isBootstrappedAdmin) {
    return onSnapshot(
      query(colRef),
      (snapshot) => {
        onData(
          snapshot.docs.map((snap) =>
            mapDocToAttempt(snap.id, snap.data() as Record<string, unknown>)
          )
        );
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, ATTEMPTS_COLLECTION);
        } catch (wrappedErr) {
          if (onError && wrappedErr instanceof Error) onError(wrappedErr);
        }
      }
    );
  }

  const buckets: Record<string, Record<string, IA05ExamAttempt>> = {
    asesiUid: {},
    examOwnerUid: {}
  };

  const emitMerged = () => {
    const merged: Record<string, IA05ExamAttempt> = {
      ...buckets.asesiUid,
      ...buckets.examOwnerUid
    };
    onData(Object.values(merged));
  };

  const handleErr = (error: unknown) => {
    try {
      handleFirestoreError(error, OperationType.LIST, ATTEMPTS_COLLECTION);
    } catch (wrappedErr) {
      if (onError && wrappedErr instanceof Error) onError(wrappedErr);
    }
  };

  const unsubs = [
    onSnapshot(
      query(colRef, where('asesiUid', '==', uid)),
      (snap) => {
        const next: Record<string, IA05ExamAttempt> = {};
        snap.docs.forEach((docSnap) => {
          const item = mapDocToAttempt(
            docSnap.id,
            docSnap.data() as Record<string, unknown>
          );
          next[item.id] = item;
        });
        buckets.asesiUid = next;
        emitMerged();
      },
      handleErr
    ),
    onSnapshot(
      query(colRef, where('examOwnerUid', '==', uid)),
      (snap) => {
        const next: Record<string, IA05ExamAttempt> = {};
        snap.docs.forEach((docSnap) => {
          const item = mapDocToAttempt(
            docSnap.id,
            docSnap.data() as Record<string, unknown>
          );
          next[item.id] = item;
        });
        buckets.examOwnerUid = next;
        emitMerged();
      },
      handleErr
    )
  ];

  return () => {
    unsubs.forEach((u) => u());
  };
};

export const saveIA05BankQuestion = async (
  qData: IA05BankQuestion,
  ownerUid: string,
  existsInFirestore: boolean
): Promise<IA05BankQuestion> => {
  const safeId = sanitizeSafeId(qData.id, `QIA05_${Date.now()}`);
  const safeSkemaId = sanitizeSafeId(qData.skemaId, 'SKM_DEFAULT');
  const safeUnitId = sanitizeSafeId(qData.unitId, 'UNIT_DEFAULT');
  const safeElemenId = sanitizeSafeId(qData.elemenId, 'EL_DEFAULT');
  const safeKukId = sanitizeSafeId(qData.kukId, 'KUK_DEFAULT');
  const safeOwnerUid = sanitizeSafeId(ownerUid, ownerUid);
  const tipe = normalizeQuestionType(qData.tipe);
  const opsiList = normalizeOpsiList(tipe, qData.opsiList);
  const bobot = Math.max(1, Math.min(100, Math.round(Number(qData.bobot) || 10)));
  const tingkatKesulitan =
    qData.tingkatKesulitan === 'Dasar' || qData.tingkatKesulitan === 'Lanjut'
      ? qData.tingkatKesulitan
      : 'Menengah';

  const mutablePayload = {
    skemaId: safeSkemaId,
    kodeSkema: clampString(qData.kodeSkema, 64),
    namaSkema: clampString(qData.namaSkema, 200) || 'Skema Sertifikasi',
    unitId: safeUnitId,
    kodeUnit: clampString(qData.kodeUnit, 64) || 'UNIT',
    judulUnit: clampString(qData.judulUnit, 250) || 'Unit Kompetensi',
    elemenId: safeElemenId,
    kodeElemen: clampString(qData.kodeElemen, 32),
    kukId: safeKukId,
    kodeKuk: clampString(qData.kodeKuk, 32),
    deskripsiKuk: clampString(qData.deskripsiKuk, 350),
    kodeMuk: clampString(qData.kodeMuk, 64),
    tipe,
    pertanyaan: clampString(qData.pertanyaan, 1000) || 'Pertanyaan Tertulis',
    opsiList,
    kunciJawaban: clampString(qData.kunciJawaban, 600),
    rubrikUraian: clampString(qData.rubrikUraian, 1000),
    bobot,
    tingkatKesulitan,
    updatedAt: serverTimestamp()
  };

  const docPath = `${BANK_COLLECTION}/${safeId}`;
  const docRef = doc(db, BANK_COLLECTION, safeId);

  if (existsInFirestore) {
    try {
      await updateDoc(docRef, mutablePayload);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, docPath);
    }
  } else {
    try {
      await setDoc(docRef, {
        id: safeId,
        ownerUid: safeOwnerUid,
        ...mutablePayload,
        createdAt: serverTimestamp()
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, docPath);
    }
  }

  return {
    ...qData,
    id: safeId,
    skemaId: safeSkemaId,
    unitId: safeUnitId,
    elemenId: safeElemenId,
    kukId: safeKukId,
    ownerUid: safeOwnerUid,
    tipe,
    opsiList,
    bobot,
    tingkatKesulitan
  };
};

export const deleteIA05BankQuestion = async (questionId: string): Promise<void> => {
  const safeId = sanitizeSafeId(questionId, questionId);
  const docPath = `${BANK_COLLECTION}/${safeId}`;
  try {
    await deleteDoc(doc(db, BANK_COLLECTION, safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
};

export const saveIA05ExamPackageWithKeys = async (
  exam: IA05ExamPackage,
  selectedBankQuestions: IA05BankQuestion[],
  ownerUid: string,
  existsInFirestore: boolean
): Promise<IA05ExamPackage> => {
  const safeExamId = sanitizeSafeId(exam.id, `EXAM_IA05_${Date.now()}`);
  const safeSkemaId = sanitizeSafeId(exam.skemaId, 'SKM_DEFAULT');
  const safeJadwalId = sanitizeSafeId(exam.jadwalId, 'JDW_DEFAULT');
  const safeOwnerUid = sanitizeSafeId(ownerUid, ownerUid);

  const boundedQuestions: IA05SafeExamQuestion[] = selectedBankQuestions
    .slice(0, 100)
    .map((q, idx) => {
      const tipe = normalizeQuestionType(q.tipe);
      return {
        id: sanitizeSafeId(q.id, `q_${idx + 1}`),
        unitId: sanitizeSafeId(q.unitId, 'UNIT_DEFAULT'),
        kodeUnit: clampString(q.kodeUnit, 64) || 'UNIT',
        judulUnit: clampString(q.judulUnit, 250) || 'Unit Kompetensi',
        elemenId: sanitizeSafeId(q.elemenId, 'EL_DEFAULT'),
        kodeElemen: clampString(q.kodeElemen, 32),
        kukId: sanitizeSafeId(q.kukId, 'KUK_DEFAULT'),
        kodeKuk: clampString(q.kodeKuk, 32),
        deskripsiKuk: clampString(q.deskripsiKuk, 350),
        tipe,
        pertanyaan: clampString(q.pertanyaan, 1000) || `Soal ${idx + 1}`,
        opsiList: normalizeOpsiList(tipe, q.opsiList),
        bobot: Math.max(1, Math.min(100, Math.round(Number(q.bobot) || 10))),
        tingkatKesulitan: q.tingkatKesulitan || 'Menengah'
      };
    });

  const boundedKeys: IA05ExamKeyItem[] = selectedBankQuestions
    .slice(0, 100)
    .map((q, idx) => ({
      questionId: sanitizeSafeId(q.id, `q_${idx + 1}`),
      tipe: normalizeQuestionType(q.tipe),
      kunciJawaban: clampString(q.kunciJawaban, 600),
      rubrikUraian: clampString(q.rubrikUraian, 1000),
      bobot: Math.max(1, Math.min(100, Math.round(Number(q.bobot) || 10)))
    }));

  const totalSoal = Math.min(100, boundedQuestions.length);
  const totalBobot = Math.min(
    5000,
    boundedQuestions.reduce((acc, q) => acc + q.bobot, 0)
  );
  const durasiMenit = Math.max(1, Math.min(300, Math.round(Number(exam.durasiMenit) || 60)));
  const passingGrade = Math.max(0, Math.min(100, Math.round(Number(exam.passingGrade) || 70)));

  const mutableExamPayload = {
    skemaId: safeSkemaId,
    kodeSkema: clampString(exam.kodeSkema, 64),
    namaSkema: clampString(exam.namaSkema, 200) || 'Skema Sertifikasi',
    kodeMuk: clampString(exam.kodeMuk, 64),
    kodeInstrumen: clampString(exam.kodeInstrumen, 64) || 'FR.IA.05-01',
    jadwalId: safeJadwalId,
    kodeJadwal: clampString(exam.kodeJadwal, 64),
    namaJadwal: clampString(exam.namaJadwal, 200),
    tuk: clampString(exam.tuk, 200),
    asesorName: clampString(exam.asesorName, 150) || 'Asesor',
    judulUjian: clampString(exam.judulUjian, 250) || 'Ujian Tertulis FR.IA.05',
    petunjukUjian: clampString(exam.petunjukUjian, 3000),
    durasiMenit,
    passingGrade,
    acakSoal: Boolean(exam.acakSoal),
    status: exam.status,
    questions: boundedQuestions,
    totalSoal,
    totalBobot,
    updatedAt: serverTimestamp()
  };

  const examPath = `${EXAMS_COLLECTION}/${safeExamId}`;
  const examRef = doc(db, EXAMS_COLLECTION, safeExamId);

  if (existsInFirestore) {
    try {
      await updateDoc(examRef, mutableExamPayload);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, examPath);
    }
  } else {
    try {
      await setDoc(examRef, {
        id: safeExamId,
        ownerUid: safeOwnerUid,
        ...mutableExamPayload,
        createdAt: serverTimestamp()
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, examPath);
    }
  }

  // Write key bundle AFTER exam exists so Firestore security rules `exists(.../ia05_exams/$(examId))` succeeds
  const keysPath = `${KEYS_COLLECTION}/${safeExamId}`;
  const keysRef = doc(db, KEYS_COLLECTION, safeExamId);
  let keysExist = false;
  if (existsInFirestore) {
    try {
      const snap = await getDoc(keysRef);
      keysExist = snap.exists();
    } catch {
      keysExist = false;
    }
  }

  if (keysExist) {
    try {
      await updateDoc(keysRef, {
        keys: boundedKeys,
        updatedAt: serverTimestamp()
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, keysPath);
    }
  } else {
    try {
      await setDoc(keysRef, {
        id: safeExamId,
        examId: safeExamId,
        keys: boundedKeys,
        ownerUid: safeOwnerUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, keysPath);
    }
  }

  return {
    ...exam,
    id: safeExamId,
    skemaId: safeSkemaId,
    jadwalId: safeJadwalId,
    ownerUid: safeOwnerUid,
    durasiMenit,
    passingGrade,
    questions: boundedQuestions,
    totalSoal,
    totalBobot
  };
};

export const getIA05ExamKeys = async (
  examId: string
): Promise<IA05ExamKeyBundle | null> => {
  const safeExamId = sanitizeSafeId(examId, examId);
  const keysPath = `${KEYS_COLLECTION}/${safeExamId}`;
  try {
    const snap = await getDoc(doc(db, KEYS_COLLECTION, safeExamId));
    if (!snap.exists()) return null;
    const d = snap.data() as Record<string, unknown>;
    return {
      id: String(d.id || safeExamId),
      examId: String(d.examId || safeExamId),
      keys: Array.isArray(d.keys) ? (d.keys as IA05ExamKeyItem[]) : [],
      ownerUid: typeof d.ownerUid === 'string' ? d.ownerUid : ''
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, keysPath);
    return null;
  }
};

export const startIA05AttemptWithServerTimer = async (params: {
  exam: IA05ExamPackage;
  asesiId: string;
  asesiName: string;
  asesiUid: string;
  existingAttempt?: IA05ExamAttempt;
}): Promise<IA05ExamAttempt> => {
  const { exam, asesiId, asesiName, asesiUid, existingAttempt } = params;
  const safeExamId = sanitizeSafeId(exam.id, 'EXM_DEFAULT');
  const safeAsesiId = sanitizeSafeId(asesiId, 'ASI_DEFAULT');
  const safeAsesiUid = sanitizeSafeId(asesiUid, asesiUid);
  const safeOwnerUid = sanitizeSafeId(exam.ownerUid || asesiUid, asesiUid);
  const attemptId = existingAttempt?.id || buildIa05AttemptId(safeExamId, safeAsesiId, safeAsesiUid);
  const attemptPath = `${ATTEMPTS_COLLECTION}/${attemptId}`;
  const attemptRef = doc(db, ATTEMPTS_COLLECTION, attemptId);

  const initialAnswers: IA05AnswerItem[] = existingAttempt?.answers?.length
    ? existingAttempt.answers
    : exam.questions.map((q) => ({
        questionId: q.id,
        jawabanAsesi: '',
        skorDiperoleh: 0,
        bobotMaksimal: q.bobot,
        isAutoGraded: q.tipe !== 'Uraian',
        isBenar: false,
        catatanAsesor: '',
        sudahDinilai: false
      }));

  if (!existingAttempt) {
    const createPayload = {
      id: attemptId,
      examId: safeExamId,
      examOwnerUid: safeOwnerUid,
      asesiUid: safeAsesiUid,
      asesiId: safeAsesiId,
      asesiName: clampString(asesiName, 150) || 'Asesi',
      asesorName: clampString(exam.asesorName, 150) || 'Asesor',
      skemaId: sanitizeSafeId(exam.skemaId, 'SKM_DEFAULT'),
      namaSkema: clampString(exam.namaSkema, 200) || 'Skema Sertifikasi',
      judulUjian: clampString(exam.judulUjian, 250) || 'Ujian Tertulis FR.IA.05',
      durasiMenit: exam.durasiMenit,
      passingGrade: exam.passingGrade,
      answers: initialAnswers,
      skorObjektif: 0,
      skorUraian: 0,
      skorTotal: 0,
      totalBobot: Math.min(5000, exam.totalBobot),
      nilaiPersen: 0,
      rekomendasi: 'Proses',
      umpanBalikAsesor: '',
      tandaTanganAsesor: '',
      status: 'Sedang Mengerjakan',
      startedAt: serverTimestamp(),
      lastSavedAt: serverTimestamp(),
      submittedAt: serverTimestamp(),
      gradedAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };

    try {
      await setDoc(attemptRef, createPayload);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, attemptPath);
    }
  } else if (existingAttempt.status === 'Sedang Mengerjakan') {
    try {
      await updateDoc(attemptRef, {
        lastSavedAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    } catch (error) {
      // If grace period already expired on server, let getDocFromServer read actual timestamps
      console.warn('Resume heartbeat skipped (possible server deadline reached):', error);
    }
  }

  let serverSnapshotData: Record<string, unknown> | undefined;
  try {
    const serverSnap = await getDocFromServer(attemptRef);
    if (serverSnap.exists()) {
      serverSnapshotData = serverSnap.data() as Record<string, unknown>;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, attemptPath);
  }

  const mapped = serverSnapshotData
    ? mapDocToAttempt(attemptId, serverSnapshotData)
    : {
        id: attemptId,
        examId: safeExamId,
        examOwnerUid: safeOwnerUid,
        asesiUid: safeAsesiUid,
        asesiId: safeAsesiId,
        asesiName: clampString(asesiName, 150) || 'Asesi',
        asesorName: clampString(exam.asesorName, 150) || 'Asesor',
        skemaId: sanitizeSafeId(exam.skemaId, 'SKM_DEFAULT'),
        namaSkema: clampString(exam.namaSkema, 200),
        judulUjian: clampString(exam.judulUjian, 250),
        durasiMenit: exam.durasiMenit,
        passingGrade: exam.passingGrade,
        answers: initialAnswers,
        skorObjektif: 0,
        skorUraian: 0,
        skorTotal: 0,
        totalBobot: exam.totalBobot,
        nilaiPersen: 0,
        rekomendasi: 'Proses' as const,
        status: 'Sedang Mengerjakan' as const,
        startedAtMs: Date.now(),
        lastSavedAtMs: Date.now()
      };

  const serverRefMs = mapped.lastSavedAtMs || mapped.startedAtMs || Date.now();
  return {
    ...mapped,
    serverOffsetMs: serverRefMs - Date.now()
  };
};

const clampAnswersForAsesi = (answers: IA05AnswerItem[]): IA05AnswerItem[] =>
  answers.slice(0, 100).map((a, idx) => ({
    questionId: sanitizeSafeId(a.questionId, `q_${idx + 1}`),
    jawabanAsesi: clampString(a.jawabanAsesi, 3000),
    skorDiperoleh: Math.max(0, Math.min(100, Number(a.skorDiperoleh || 0))),
    bobotMaksimal: Math.max(0, Math.min(100, Number(a.bobotMaksimal || 0))),
    isAutoGraded: Boolean(a.isAutoGraded),
    isBenar: Boolean(a.isBenar),
    catatanAsesor: clampString(a.catatanAsesor, 500),
    sudahDinilai: Boolean(a.sudahDinilai)
  }));

export const autosaveOrSubmitIA05Attempt = async (params: {
  attempt: IA05ExamAttempt;
  answers: IA05AnswerItem[];
  submit: boolean;
}): Promise<IA05ExamAttempt> => {
  const { attempt, answers, submit } = params;
  const attemptPath = `${ATTEMPTS_COLLECTION}/${attempt.id}`;
  const attemptRef = doc(db, ATTEMPTS_COLLECTION, attempt.id);
  const boundedAnswers = clampAnswersForAsesi(answers);
  const nextStatus: IA05ExamAttempt['status'] = submit
    ? 'Terkirim'
    : 'Sedang Mengerjakan';

  const updatePayload = {
    answers: boundedAnswers,
    lastSavedAt: serverTimestamp(),
    submittedAt: submit
      ? serverTimestamp()
      : Timestamp.fromMillis(attempt.submittedAtMs || attempt.startedAtMs || Date.now()),
    status: nextStatus,
    updatedAt: serverTimestamp()
  };

  try {
    await updateDoc(attemptRef, updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, attemptPath);
  }

  let refreshed: IA05ExamAttempt | null = null;
  try {
    const snap = await getDocFromServer(attemptRef);
    if (snap.exists()) {
      refreshed = mapDocToAttempt(attempt.id, snap.data() as Record<string, unknown>);
    }
  } catch {
    // non-fatal fallback to local calculated values
  }

  if (refreshed) {
    const serverRefMs = refreshed.lastSavedAtMs || Date.now();
    return {
      ...refreshed,
      serverOffsetMs: serverRefMs - Date.now()
    };
  }

  return {
    ...attempt,
    answers: boundedAnswers,
    status: nextStatus,
    lastSavedAtMs: Date.now(),
    submittedAtMs: submit ? Date.now() : attempt.submittedAtMs
  };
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
  const {
    attempt,
    answers,
    exam,
    rekomendasi,
    umpanBalikAsesor,
    tandaTanganAsesor,
    status
  } = params;

  const qTypeMap = new Map<string, IA05QuestionType>();
  exam.questions.forEach((q) => qTypeMap.set(q.id, q.tipe));

  const boundedAnswers = clampAnswersForAsesi(answers);
  let skorObjektif = 0;
  let skorUraian = 0;
  let totalBobot = 0;

  boundedAnswers.forEach((a) => {
    totalBobot += a.bobotMaksimal;
    if (qTypeMap.get(a.questionId) === 'Uraian' || !a.isAutoGraded) {
      skorUraian += a.skorDiperoleh;
    } else {
      skorObjektif += a.skorDiperoleh;
    }
  });

  const skorTotal = Math.min(5000, skorObjektif + skorUraian);
  const clampedTotalBobot = Math.min(5000, totalBobot || attempt.totalBobot);
  const nilaiPersen =
    clampedTotalBobot > 0
      ? Math.min(100, Math.round((skorTotal / clampedTotalBobot) * 100))
      : 0;

  const safeSig =
    tandaTanganAsesor && tandaTanganAsesor.length <= 65000
      ? tandaTanganAsesor
      : '';

  const attemptPath = `${ATTEMPTS_COLLECTION}/${attempt.id}`;
  const attemptRef = doc(db, ATTEMPTS_COLLECTION, attempt.id);

  const payload = {
    answers: boundedAnswers,
    skorObjektif: Math.min(5000, skorObjektif),
    skorUraian: Math.min(5000, skorUraian),
    skorTotal,
    totalBobot: clampedTotalBobot,
    nilaiPersen,
    rekomendasi,
    umpanBalikAsesor: clampString(umpanBalikAsesor, 2000),
    tandaTanganAsesor: safeSig,
    status,
    gradedAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  };

  try {
    await updateDoc(attemptRef, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, attemptPath);
  }

  return {
    ...attempt,
    answers: boundedAnswers,
    skorObjektif,
    skorUraian,
    skorTotal,
    totalBobot: clampedTotalBobot,
    nilaiPersen,
    rekomendasi,
    umpanBalikAsesor: payload.umpanBalikAsesor,
    tandaTanganAsesor: safeSig,
    status,
    gradedAtMs: Date.now()
  };
};
