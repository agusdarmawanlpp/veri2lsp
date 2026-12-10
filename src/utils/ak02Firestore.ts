import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  AK01Data,
  AK02DecisionData,
  AK02EvidenceSummaryItem,
  AK02UnitDecisionItem,
  AK03FeedbackData,
  APL01Data,
  APL02SubmissionData,
  IA01ObservationData,
  IA02TaskData,
  IA03AssessmentData,
  IA05ExamAttempt,
  SkemaSertifikasi
} from '../types';
import { sanitizeSafeId } from './ia01Firestore';

const COLLECTION_NAME = 'ak02_decisions';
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

export const buildAk02DocId = (
  asesiId: string,
  skemaId: string,
  jadwalId: string
): string => {
  const a = sanitizeSafeId(asesiId, 'ASI');
  const s = sanitizeSafeId(skemaId, 'SKM');
  const j = sanitizeSafeId(jadwalId, 'JDW');
  const raw = `AK02_${a}_${s}_${j}`;
  if (raw.length <= 128) return raw;
  return `AK02_${a.slice(0, 40)}_${s.slice(0, 30)}_${shortHash(raw)}`.slice(0, 128);
};

export const buildUnitDecisionItemsFromSkema = (
  skema: SkemaSertifikasi | undefined
): AK02UnitDecisionItem[] => {
  const units = skema?.unitKompetensiList || [];
  return units.slice(0, 40).map((unit, idx) => ({
    unitId: sanitizeSafeId(unit.id, `UNIT_${idx + 1}`),
    kodeUnit: clampString(unit.kodeUnit, 64) || `UNIT-${idx + 1}`,
    judulUnit: clampString(unit.judulUnit, 220) || `Unit Kompetensi ${idx + 1}`,
    buktiObservasi: false,
    buktiPortofolio: false,
    buktiPihakKetiga: false,
    buktiPertanyaanLisan: false,
    buktiPertanyaanTertulis: false,
    buktiProyekKerja: false,
    buktiLainnya: false,
    keputusanUnit: '',
    catatanUnit: ''
  }));
};

const normalizeUnitDecisions = (
  items: AK02UnitDecisionItem[]
): AK02UnitDecisionItem[] =>
  items.slice(0, 40).map((u, idx) => ({
    unitId: sanitizeSafeId(u.unitId, `UNIT_${idx + 1}`),
    kodeUnit: clampString(u.kodeUnit, 64) || `UNIT-${idx + 1}`,
    judulUnit: clampString(u.judulUnit, 220) || `Unit Kompetensi ${idx + 1}`,
    buktiObservasi: Boolean(u.buktiObservasi),
    buktiPortofolio: Boolean(u.buktiPortofolio),
    buktiPihakKetiga: Boolean(u.buktiPihakKetiga),
    buktiPertanyaanLisan: Boolean(u.buktiPertanyaanLisan),
    buktiPertanyaanTertulis: Boolean(u.buktiPertanyaanTertulis),
    buktiProyekKerja: Boolean(u.buktiProyekKerja),
    buktiLainnya: Boolean(u.buktiLainnya),
    keputusanUnit:
      u.keputusanUnit === 'K' || u.keputusanUnit === 'BK' ? u.keputusanUnit : '',
    catatanUnit: clampString(u.catatanUnit, 400)
  }));

const normalizeBuktiRingkasan = (
  items: AK02EvidenceSummaryItem[]
): AK02EvidenceSummaryItem[] =>
  items.slice(0, 12).map((item) => ({
    sumber: clampString(item.sumber, 64),
    status: clampString(item.status, 80),
    ringkasan: clampString(item.ringkasan, 300)
  }));

const safeReadLocalJson = <T,>(key: string): T | null => {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
};

const findLocalByPrefix = <T,>(prefix: string): T[] => {
  const results: T[] = [];
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (k && k.startsWith(prefix)) {
        const parsed = safeReadLocalJson<T>(k);
        if (parsed) results.push(parsed);
      }
    }
  } catch {
    // ignore storage errors
  }
  return results;
};

/**
 * Mengumpulkan ringkasan bukti asesmen aktual yang tersimpan pada seluruh modul
 * (APL-01, APL-02, FR.AK.01, FR.IA.01, FR.IA.02, FR.IA.03, FR.IA.05, FR.AK.03).
 * Hanya menyajikan fakta bukti secara informasional — TIDAK PERNAH menghitung atau menetapkan keputusan K/BK secara otomatis.
 */
export const collectActualAsesiEvidence = (params: {
  asesiId: string;
  skemaId: string;
  apl01?: APL01Data;
  apl02Records?: APL02SubmissionData[];
  ak01Records?: AK01Data[];
  ia01Records: IA01ObservationData[];
  ia02Records: IA02TaskData[];
  ia03Records: IA03AssessmentData[];
  ia05Attempts: IA05ExamAttempt[];
  ak03Records: AK03FeedbackData[];
}): AK02EvidenceSummaryItem[] => {
  const {
    asesiId,
    skemaId,
    apl01,
    apl02Records = [],
    ak01Records = [],
    ia01Records,
    ia02Records,
    ia03Records,
    ia05Attempts,
    ak03Records
  } = params;

  const evidence: AK02EvidenceSummaryItem[] = [];

  // 1. APL-01
  if (apl01) {
    evidence.push({
      sumber: 'FR.APL.01 (Permohonan)',
      status: apl01.statusVerifikasi || 'Pending',
      ringkasan: `No: ${apl01.noPermohonan || '-'} • Rekomendasi Asesor: ${apl01.rekomendasiAsesor || 'Menunggu Review'}`
    });
  } else {
    evidence.push({
      sumber: 'FR.APL.01 (Permohonan)',
      status: 'Belum Tersedia',
      ringkasan: 'Belum ditemukan data permohonan APL-01 untuk asesi ini.'
    });
  }

  // 2. APL-02 (Firestore preferred + localStorage fallback)
  const cloudApl02 = apl02Records.find((r) => r.asesiId === asesiId);
  const localApl02 =
    cloudApl02 || safeReadLocalJson<APL02SubmissionData>(`lsp_unindra_apl02_v1_${asesiId}`);
  if (localApl02) {
    const entries = Object.values(localApl02.assessments || {});
    const kSelf = entries.filter((e) => e.penilaian === 'K').length;
    const bkSelf = entries.filter((e) => e.penilaian === 'BK').length;
    evidence.push({
      sumber: 'FR.APL.02 (Asesmen Mandiri)',
      status: localApl02.status || 'Draft',
      ringkasan: `${entries.length} elemen diisi mandiri (K: ${kSelf}, BK: ${bkSelf})`
    });
  } else {
    evidence.push({
      sumber: 'FR.APL.02 (Asesmen Mandiri)',
      status: 'Belum Diisi',
      ringkasan: 'Belum ada rekaman asesmen mandiri APL-02.'
    });
  }

  // 3. FR.AK.01 (Firestore preferred + localStorage fallback)
  const cloudAk01List = ak01Records.filter((item) => item.asesiId === asesiId);
  const localAk01List =
    cloudAk01List.length > 0
      ? cloudAk01List
      : findLocalByPrefix<AK01Data>('lsp_unindra_ak01_v1_').filter(
          (item) => item.asesiId === asesiId
        );
  if (localAk01List.length > 0) {
    const ak01 = localAk01List[0];
    evidence.push({
      sumber: 'FR.AK.01 (Persetujuan)',
      status: ak01.status || 'Draft',
      ringkasan: `Bukti direncanakan: ${(ak01.buktiYangAkanDikumpulkan || []).join(', ') || '-'}`
    });
  } else {
    evidence.push({
      sumber: 'FR.AK.01 (Persetujuan)',
      status: 'Belum Dibuat',
      ringkasan: 'Belum ada persetujuan kerahasiaan FR.AK.01 tersimpan.'
    });
  }

  // 4. FR.IA.01 (Firestore + local)
  const localIa01 = findLocalByPrefix<IA01ObservationData>('lsp_unindra_ia01_v1_');
  const mergedIa01 = [...ia01Records, ...localIa01].filter(
    (r) => r.asesiId === asesiId && (!skemaId || r.skemaId === skemaId)
  );
  const uniqIa01 = Array.from(new Map(mergedIa01.map((r) => [r.id, r])).values());
  if (uniqIa01.length > 0) {
    const rec = uniqIa01[0];
    evidence.push({
      sumber: 'FR.IA.01 (Ceklis Observasi)',
      status: rec.rekomendasi || 'Proses',
      ringkasan: `KUK terobservasi: ${rec.totalKuk} (Ya/K: ${rec.kompetenCount}, Tidak/BK: ${rec.belumKompetenCount})`
    });
  } else {
    evidence.push({
      sumber: 'FR.IA.01 (Ceklis Observasi)',
      status: 'Belum Ada Data',
      ringkasan: 'Belum terdapat lembar observasi FR.IA.01.'
    });
  }

  // 5. FR.IA.02 (Firestore + local)
  const localIa02 = findLocalByPrefix<IA02TaskData>('lsp_unindra_ia02_v1_');
  const mergedIa02 = [...ia02Records, ...localIa02].filter(
    (r) => r.asesiId === asesiId && (!skemaId || r.skemaId === skemaId)
  );
  const uniqIa02 = Array.from(new Map(mergedIa02.map((r) => [r.id, r])).values());
  if (uniqIa02.length > 0) {
    const rec = uniqIa02[0];
    evidence.push({
      sumber: 'FR.IA.02 (Tugas Praktik)',
      status: rec.status || 'Draft',
      ringkasan: `${rec.judulTugas} • Bukti diunggah: ${(rec.buktiKompetensiList || []).length} berkas • Catatan: ${rec.rekomendasi}`
    });
  } else {
    evidence.push({
      sumber: 'FR.IA.02 (Tugas Praktik)',
      status: 'Belum Ada Data',
      ringkasan: 'Belum ada penugasan praktik demonstrasi FR.IA.02.'
    });
  }

  // 6. FR.IA.03 (Firestore + local)
  const localIa03 = findLocalByPrefix<IA03AssessmentData>('lsp_unindra_ia03_v1_');
  const mergedIa03 = [...ia03Records, ...localIa03].filter(
    (r) => r.asesiId === asesiId && (!skemaId || r.skemaId === skemaId)
  );
  const uniqIa03 = Array.from(new Map(mergedIa03.map((r) => [r.id, r])).values());
  if (uniqIa03.length > 0) {
    const totalQ = uniqIa03.reduce((acc, r) => acc + (r.totalPertanyaan || 0), 0);
    const totalK = uniqIa03.reduce((acc, r) => acc + (r.kompetenCount || 0), 0);
    const totalBK = uniqIa03.reduce((acc, r) => acc + (r.belumKompetenCount || 0), 0);
    evidence.push({
      sumber: 'FR.IA.03 (Pertanyaan Pendukung)',
      status: `${uniqIa03.length} Unit Tercatat`,
      ringkasan: `Total pertanyaan: ${totalQ} (Memadai/K: ${totalK}, Perlu Penggalian/BK: ${totalBK})`
    });
  } else {
    evidence.push({
      sumber: 'FR.IA.03 (Pertanyaan Pendukung)',
      status: 'Belum Ada Data',
      ringkasan: 'Belum ada catatan tanya jawab lisan FR.IA.03.'
    });
  }

  // 7. FR.IA.05 (Firestore attempts)
  const matchingAttempts = ia05Attempts.filter(
    (a) => a.asesiId === asesiId && (!skemaId || a.skemaId === skemaId)
  );
  if (matchingAttempts.length > 0) {
    const latest = matchingAttempts[0];
    evidence.push({
      sumber: 'FR.IA.05 (Pertanyaan Tertulis)',
      status: latest.status,
      ringkasan: `${latest.judulUjian} • Skor: ${latest.skorTotal}/${latest.totalBobot} (${latest.nilaiPersen}%) • Catatan: ${latest.rekomendasi}`
    });
  } else {
    evidence.push({
      sumber: 'FR.IA.05 (Pertanyaan Tertulis)',
      status: 'Belum Ada Data',
      ringkasan: 'Belum terdapat rekaman ujian tertulis FR.IA.05.'
    });
  }

  // 8. FR.AK.03 (Firestore + local)
  const localAk03 = findLocalByPrefix<AK03FeedbackData>('lsp_unindra_ak03_v1_');
  const mergedAk03 = [...ak03Records, ...localAk03].filter(
    (r) => r.asesiId === asesiId && (!skemaId || r.skemaId === skemaId)
  );
  const uniqAk03 = Array.from(new Map(mergedAk03.map((r) => [r.id, r])).values());
  if (uniqAk03.length > 0) {
    const fb = uniqAk03[0];
    evidence.push({
      sumber: 'FR.AK.03 (Umpan Balik Asesi)',
      status: fb.status,
      ringkasan: `Rating: ${fb.ratingKepuasan}/5 • Ya: ${fb.yaCount}, Tidak: ${fb.tidakCount}`
    });
  } else {
    evidence.push({
      sumber: 'FR.AK.03 (Umpan Balik Asesi)',
      status: 'Belum Ada Data',
      ringkasan: 'Belum ada umpan balik asesi FR.AK.03.'
    });
  }

  return evidence;
};

const mapDocToAK02 = (
  docId: string,
  d: Record<string, unknown>
): AK02DecisionData => ({
  id: String(d.id || docId),
  asesiId: String(d.asesiId || ''),
  asesiUid: typeof d.asesiUid === 'string' ? d.asesiUid : '',
  asesiEmail: typeof d.asesiEmail === 'string' ? d.asesiEmail : '',
  asesiName: String(d.asesiName || ''),
  asesorId: typeof d.asesorId === 'string' ? d.asesorId : '',
  asesorUid: String(d.asesorUid || ''),
  asesorEmail: typeof d.asesorEmail === 'string' ? d.asesorEmail : '',
  asesorName: String(d.asesorName || ''),
  asesorNoReg: typeof d.asesorNoReg === 'string' ? d.asesorNoReg : '',
  skemaId: String(d.skemaId || ''),
  kodeSkema: typeof d.kodeSkema === 'string' ? d.kodeSkema : '',
  namaSkema: String(d.namaSkema || ''),
  jadwalId: String(d.jadwalId || ''),
  kodeJadwal: typeof d.kodeJadwal === 'string' ? d.kodeJadwal : '',
  namaJadwal: typeof d.namaJadwal === 'string' ? d.namaJadwal : '',
  tuk: typeof d.tuk === 'string' ? d.tuk : '',
  tanggalAsesmen: typeof d.tanggalAsesmen === 'string' ? d.tanggalAsesmen : '',
  tanggalKeputusan: typeof d.tanggalKeputusan === 'string' ? d.tanggalKeputusan : '',
  unitDecisions: Array.isArray(d.unitDecisions)
    ? (d.unitDecisions as AK02UnitDecisionItem[])
    : [],
  buktiRingkasan: Array.isArray(d.buktiRingkasan)
    ? (d.buktiRingkasan as AK02EvidenceSummaryItem[])
    : [],
  keputusan:
    d.keputusan === 'Kompeten' || d.keputusan === 'Belum Kompeten'
      ? d.keputusan
      : 'Belum Diputuskan',
  catatanPertimbanganAsesor:
    typeof d.catatanPertimbanganAsesor === 'string' ? d.catatanPertimbanganAsesor : '',
  tindakLanjut: typeof d.tindakLanjut === 'string' ? d.tindakLanjut : '',
  identifikasiKesenjangan:
    typeof d.identifikasiKesenjangan === 'string' ? d.identifikasiKesenjangan : '',
  pernyataanAsesorDisetujui: Boolean(d.pernyataanAsesorDisetujui),
  tandaTanganAsesor:
    typeof d.tandaTanganAsesor === 'string' ? d.tandaTanganAsesor : '',
  tanggalTandaTanganAsesor:
    typeof d.tanggalTandaTanganAsesor === 'string' ? d.tanggalTandaTanganAsesor : '',
  umpanBalikAsesi:
    typeof d.umpanBalikAsesi === 'string' ? d.umpanBalikAsesi : '',
  pernyataanAsesiDiterima: Boolean(d.pernyataanAsesiDiterima),
  tandaTanganAsesi:
    typeof d.tandaTanganAsesi === 'string' ? d.tandaTanganAsesi : '',
  tanggalTandaTanganAsesi:
    typeof d.tanggalTandaTanganAsesi === 'string' ? d.tanggalTandaTanganAsesi : '',
  status:
    d.status === 'Ditetapkan Asesor' || d.status === 'Diterima Asesi'
      ? d.status
      : 'Draft'
});

export const subscribeAK02Decisions = (
  uid: string,
  userEmail: string | null | undefined,
  onData: (records: AK02DecisionData[]) => void,
  onError?: (err: Error) => void
): (() => void) => {
  const isBootstrappedAdmin = userEmail === BOOTSTRAPPED_ADMIN_EMAIL;
  const colRef = collection(db, COLLECTION_NAME);

  if (isBootstrappedAdmin) {
    return onSnapshot(
      query(colRef),
      (snapshot) => {
        onData(
          snapshot.docs.map((snap) =>
            mapDocToAK02(snap.id, snap.data() as Record<string, unknown>)
          )
        );
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, COLLECTION_NAME);
        } catch (wrappedErr) {
          if (onError && wrappedErr instanceof Error) onError(wrappedErr);
        }
      }
    );
  }

  const buckets: Record<string, Record<string, AK02DecisionData>> = {
    asesorUid: {},
    asesorEmail: {},
    asesiUid: {},
    asesiEmail: {}
  };

  const emitMerged = () => {
    const merged: Record<string, AK02DecisionData> = {
      ...buckets.asesiEmail,
      ...buckets.asesiUid,
      ...buckets.asesorEmail,
      ...buckets.asesorUid
    };
    onData(Object.values(merged));
  };

  const handleErr = (error: unknown) => {
    try {
      handleFirestoreError(error, OperationType.LIST, COLLECTION_NAME);
    } catch (wrappedErr) {
      if (onError && wrappedErr instanceof Error) onError(wrappedErr);
    }
  };

  const unsubs: (() => void)[] = [
    onSnapshot(
      query(colRef, where('asesorUid', '==', uid)),
      (snap) => {
        const next: Record<string, AK02DecisionData> = {};
        snap.docs.forEach((docSnap) => {
          const item = mapDocToAK02(docSnap.id, docSnap.data() as Record<string, unknown>);
          next[item.id] = item;
        });
        buckets.asesorUid = next;
        emitMerged();
      },
      handleErr
    ),
    onSnapshot(
      query(colRef, where('asesiUid', '==', uid)),
      (snap) => {
        const next: Record<string, AK02DecisionData> = {};
        snap.docs.forEach((docSnap) => {
          const item = mapDocToAK02(docSnap.id, docSnap.data() as Record<string, unknown>);
          next[item.id] = item;
        });
        buckets.asesiUid = next;
        emitMerged();
      },
      handleErr
    )
  ];

  if (userEmail) {
    unsubs.push(
      onSnapshot(
        query(colRef, where('asesorEmail', '==', userEmail)),
        (snap) => {
          const next: Record<string, AK02DecisionData> = {};
          snap.docs.forEach((docSnap) => {
            const item = mapDocToAK02(docSnap.id, docSnap.data() as Record<string, unknown>);
            next[item.id] = item;
          });
          buckets.asesorEmail = next;
          emitMerged();
        },
        handleErr
      ),
      onSnapshot(
        query(colRef, where('asesiEmail', '==', userEmail)),
        (snap) => {
          const next: Record<string, AK02DecisionData> = {};
          snap.docs.forEach((docSnap) => {
            const item = mapDocToAK02(docSnap.id, docSnap.data() as Record<string, unknown>);
            next[item.id] = item;
          });
          buckets.asesiEmail = next;
          emitMerged();
        },
        handleErr
      )
    );
  }

  return () => {
    unsubs.forEach((u) => u());
  };
};

export const saveAK02DecisionAsAsesor = async (params: {
  data: AK02DecisionData;
  authUid: string;
  existsInFirestore: boolean;
}): Promise<AK02DecisionData> => {
  const { data, authUid, existsInFirestore } = params;
  const safeAsesiId = sanitizeSafeId(data.asesiId, 'ASI_DEFAULT');
  const safeSkemaId = sanitizeSafeId(data.skemaId, 'SKM_DEFAULT');
  const safeJadwalId = sanitizeSafeId(data.jadwalId, 'JDW_DEFAULT');
  const safeDocId = sanitizeSafeId(
    data.id || buildAk02DocId(safeAsesiId, safeSkemaId, safeJadwalId),
    `AK02_${Date.now()}`
  );
  const safeAuthUid = sanitizeSafeId(authUid, authUid);

  const boundedUnits = normalizeUnitDecisions(data.unitDecisions || []);
  const boundedEvidence = normalizeBuktiRingkasan(data.buktiRingkasan || []);
  const safeAsesorSig =
    data.tandaTanganAsesor && data.tandaTanganAsesor.length <= 65000
      ? data.tandaTanganAsesor
      : '';

  const nextStatus: 'Draft' | 'Ditetapkan Asesor' =
    data.status === 'Ditetapkan Asesor' ? 'Ditetapkan Asesor' : 'Draft';

  const keputusan: AK02DecisionData['keputusan'] =
    data.keputusan === 'Kompeten' || data.keputusan === 'Belum Kompeten'
      ? data.keputusan
      : 'Belum Diputuskan';

  const today = new Date().toISOString().slice(0, 10);
  const docPath = `${COLLECTION_NAME}/${safeDocId}`;
  const docRef = doc(db, COLLECTION_NAME, safeDocId);

  const mutableAsesorFields = {
    asesiEmail: clampString(data.asesiEmail, 150),
    asesiName: clampString(data.asesiName, 150) || 'Asesi',
    asesorId: clampString(data.asesorId, 128),
    asesorEmail: clampString(data.asesorEmail, 150),
    asesorName: clampString(data.asesorName, 150) || 'Asesor Kompetensi',
    asesorNoReg: clampString(data.asesorNoReg, 64),
    kodeSkema: clampString(data.kodeSkema, 64),
    namaSkema: clampString(data.namaSkema, 200) || 'Skema Sertifikasi',
    kodeJadwal: clampString(data.kodeJadwal, 64),
    namaJadwal: clampString(data.namaJadwal, 200),
    tuk: clampString(data.tuk, 200),
    tanggalAsesmen: clampString(data.tanggalAsesmen, 32),
    tanggalKeputusan: clampString(data.tanggalKeputusan || today, 32),
    unitDecisions: boundedUnits,
    buktiRingkasan: boundedEvidence,
    keputusan,
    catatanPertimbanganAsesor: clampString(data.catatanPertimbanganAsesor, 3000),
    tindakLanjut: clampString(data.tindakLanjut, 2000),
    identifikasiKesenjangan: clampString(data.identifikasiKesenjangan, 2000),
    pernyataanAsesorDisetujui: Boolean(data.pernyataanAsesorDisetujui),
    tandaTanganAsesor: safeAsesorSig,
    tanggalTandaTanganAsesor: clampString(
      data.tanggalTandaTanganAsesor || (safeAsesorSig ? today : ''),
      32
    ),
    status: nextStatus,
    updatedAt: serverTimestamp()
  };

  if (existsInFirestore) {
    try {
      await updateDoc(docRef, mutableAsesorFields);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, docPath);
    }
  } else {
    try {
      await setDoc(docRef, {
        id: safeDocId,
        asesiId: safeAsesiId,
        asesiUid: '',
        asesorUid: safeAuthUid,
        skemaId: safeSkemaId,
        jadwalId: safeJadwalId,
        umpanBalikAsesi: '',
        pernyataanAsesiDiterima: false,
        tandaTanganAsesi: '',
        tanggalTandaTanganAsesi: '',
        ...mutableAsesorFields,
        createdAt: serverTimestamp()
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, docPath);
    }
  }

  return {
    ...data,
    id: safeDocId,
    asesiId: safeAsesiId,
    asesiUid: existsInFirestore ? data.asesiUid || '' : '',
    asesorUid: existsInFirestore ? data.asesorUid || safeAuthUid : safeAuthUid,
    skemaId: safeSkemaId,
    jadwalId: safeJadwalId,
    unitDecisions: boundedUnits,
    buktiRingkasan: boundedEvidence,
    keputusan,
    tandaTanganAsesor: safeAsesorSig,
    status: nextStatus
  };
};

export const acknowledgeAK02DecisionAsAsesi = async (params: {
  data: AK02DecisionData;
  authUid: string;
}): Promise<AK02DecisionData> => {
  const { data, authUid } = params;
  const safeDocId = sanitizeSafeId(data.id, data.id);
  const safeAuthUid = sanitizeSafeId(authUid, authUid);
  const safeAsesiSig =
    data.tandaTanganAsesi && data.tandaTanganAsesi.length <= 65000
      ? data.tandaTanganAsesi
      : '';
  const today = new Date().toISOString().slice(0, 10);
  const umpanBalikAsesi = clampString(data.umpanBalikAsesi, 2000);
  const tglAsesi = clampString(data.tanggalTandaTanganAsesi || today, 32);

  const docPath = `${COLLECTION_NAME}/${safeDocId}`;
  const docRef = doc(db, COLLECTION_NAME, safeDocId);

  try {
    await updateDoc(docRef, {
      asesiUid: safeAuthUid,
      umpanBalikAsesi,
      pernyataanAsesiDiterima: true,
      tandaTanganAsesi: safeAsesiSig,
      tanggalTandaTanganAsesi: tglAsesi,
      status: 'Diterima Asesi',
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }

  return {
    ...data,
    asesiUid: safeAuthUid,
    umpanBalikAsesi,
    pernyataanAsesiDiterima: true,
    tandaTanganAsesi: safeAsesiSig,
    tanggalTandaTanganAsesi: tglAsesi,
    status: 'Diterima Asesi'
  };
};

export const deleteAK02DecisionFromFirestore = async (
  decisionId: string
): Promise<void> => {
  const safeId = sanitizeSafeId(decisionId, decisionId);
  const docPath = `${COLLECTION_NAME}/${safeId}`;
  try {
    await deleteDoc(doc(db, COLLECTION_NAME, safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
};
