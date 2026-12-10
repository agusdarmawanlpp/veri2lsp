import {
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { IA03AssessmentData, IA03PertanyaanItem } from '../types';
import { sanitizeSafeId } from './ia01Firestore';

const COLLECTION_NAME = 'ia03_assessments';
const BOOTSTRAPPED_ADMIN_EMAIL = 'agusdarmawanlpp@gmail.com';

const clampString = (val: string | undefined, maxLen: number): string =>
  (val || '').trim().slice(0, maxLen);

const shortDeterministicHash = (input: string): string => {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36).toUpperCase();
};

export const buildIa03DocId = (
  asesiId: string,
  skemaId: string,
  jadwalId: string,
  unitId: string
): string => {
  const a = sanitizeSafeId(asesiId, 'ASI');
  const s = sanitizeSafeId(skemaId, 'SKM');
  const j = sanitizeSafeId(jadwalId, 'JDW');
  const u = sanitizeSafeId(unitId, 'UNIT');
  const raw = `IA03_${a}_${s}_${j}_${u}`;
  if (raw.length <= 128) return raw;
  const suffix = shortDeterministicHash(raw);
  return `${raw.slice(0, 118)}_${suffix}`.slice(0, 128);
};

const normalizePertanyaanItems = (items: IA03PertanyaanItem[]): IA03PertanyaanItem[] =>
  items.slice(0, 100).map((item, idx) => ({
    id: sanitizeSafeId(item.id, `q_${idx + 1}`),
    elemenId: sanitizeSafeId(item.elemenId, `el_${idx + 1}`),
    kodeElemen: clampString(item.kodeElemen, 32),
    namaElemen: clampString(item.namaElemen, 250),
    kukId: sanitizeSafeId(item.kukId, `kuk_${idx + 1}`),
    kodeKuk: clampString(item.kodeKuk, 32),
    deskripsiKuk: clampString(item.deskripsiKuk, 350),
    pertanyaan: clampString(item.pertanyaan, 600) || `Pertanyaan pendukung ${idx + 1}`,
    kunciJawaban: clampString(item.kunciJawaban, 600),
    tanggapanAsesi: clampString(item.tanggapanAsesi, 1000),
    catatanAsesor: clampString(item.catatanAsesor, 500),
    penilaian: item.penilaian === 'K' || item.penilaian === 'BK' ? item.penilaian : ''
  }));

const mapDocToIA03 = (docId: string, d: Record<string, unknown>): IA03AssessmentData => ({
  id: String(d.id || docId),
  asesiId: String(d.asesiId || ''),
  skemaId: String(d.skemaId || ''),
  jadwalId: String(d.jadwalId || ''),
  unitId: String(d.unitId || ''),
  kodeSkema: typeof d.kodeSkema === 'string' ? d.kodeSkema : '',
  namaSkema: String(d.namaSkema || ''),
  kodeJadwal: typeof d.kodeJadwal === 'string' ? d.kodeJadwal : '',
  namaJadwal: typeof d.namaJadwal === 'string' ? d.namaJadwal : '',
  tanggalJadwal: typeof d.tanggalJadwal === 'string' ? d.tanggalJadwal : '',
  tuk: typeof d.tuk === 'string' ? d.tuk : '',
  kodeUnit: String(d.kodeUnit || ''),
  judulUnit: String(d.judulUnit || ''),
  kodeMuk: typeof d.kodeMuk === 'string' ? d.kodeMuk : '',
  kodeInstrumen: typeof d.kodeInstrumen === 'string' ? d.kodeInstrumen : '',
  asesiName: String(d.asesiName || ''),
  asesorName: String(d.asesorName || ''),
  tanggalTanyaJawab: typeof d.tanggalTanyaJawab === 'string' ? d.tanggalTanyaJawab : '',
  pertanyaanItems: Array.isArray(d.pertanyaanItems)
    ? (d.pertanyaanItems as IA03PertanyaanItem[])
    : [],
  totalPertanyaan: Number(d.totalPertanyaan || 0),
  terjawabCount: Number(d.terjawabCount || 0),
  kompetenCount: Number(d.kompetenCount || 0),
  belumKompetenCount: Number(d.belumKompetenCount || 0),
  catatanUmumAsesor: typeof d.catatanUmumAsesor === 'string' ? d.catatanUmumAsesor : '',
  umpanBalik: typeof d.umpanBalik === 'string' ? d.umpanBalik : '',
  rekomendasi:
    d.rekomendasi === 'Kompeten' || d.rekomendasi === 'Belum Kompeten'
      ? d.rekomendasi
      : 'Proses',
  tandaTanganAsesor: typeof d.tandaTanganAsesor === 'string' ? d.tandaTanganAsesor : '',
  tandaTanganAsesi: typeof d.tandaTanganAsesi === 'string' ? d.tandaTanganAsesi : '',
  ownerUid: typeof d.ownerUid === 'string' ? d.ownerUid : ''
});

export const subscribeIA03Assessments = (
  uid: string,
  userEmail: string | null | undefined,
  onData: (records: IA03AssessmentData[]) => void,
  onError?: (err: Error) => void
): (() => void) => {
  const isBootstrappedAdmin = userEmail === BOOTSTRAPPED_ADMIN_EMAIL;
  const colRef = collection(db, COLLECTION_NAME);
  const q = isBootstrappedAdmin ? query(colRef) : query(colRef, where('ownerUid', '==', uid));

  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((docSnap) =>
        mapDocToIA03(docSnap.id, docSnap.data() as Record<string, unknown>)
      );
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, COLLECTION_NAME);
      } catch (wrappedErr) {
        if (onError && wrappedErr instanceof Error) {
          onError(wrappedErr);
        }
      }
    }
  );
};

export const saveIA03AssessmentToFirestore = async (
  data: IA03AssessmentData,
  ownerUid: string,
  existsInFirestore: boolean
): Promise<IA03AssessmentData> => {
  const safeAsesiId = sanitizeSafeId(data.asesiId, 'ASI_DEFAULT');
  const safeSkemaId = sanitizeSafeId(data.skemaId, 'SKM_DEFAULT');
  const safeJadwalId = sanitizeSafeId(data.jadwalId, 'JDW_DEFAULT');
  const safeUnitId = sanitizeSafeId(data.unitId, 'UNIT_DEFAULT');
  const safeDocId = sanitizeSafeId(
    data.id || buildIa03DocId(safeAsesiId, safeSkemaId, safeJadwalId, safeUnitId),
    `IA03_${Date.now()}`
  );
  const safeOwnerUid = sanitizeSafeId(ownerUid, ownerUid);

  const boundedItems = normalizePertanyaanItems(data.pertanyaanItems || []);
  const totalPertanyaan = Math.min(100, boundedItems.length);
  const terjawabCount = Math.min(
    100,
    boundedItems.filter((it) => it.tanggapanAsesi.trim().length > 0).length
  );
  const kompetenCount = Math.min(
    100,
    boundedItems.filter((it) => it.penilaian === 'K').length
  );
  const belumKompetenCount = Math.min(
    100,
    boundedItems.filter((it) => it.penilaian === 'BK').length
  );

  const safeAsesorSig =
    data.tandaTanganAsesor && data.tandaTanganAsesor.length <= 65000
      ? data.tandaTanganAsesor
      : '';
  const safeAsesiSig =
    data.tandaTanganAsesi && data.tandaTanganAsesi.length <= 65000
      ? data.tandaTanganAsesi
      : '';

  const docPath = `${COLLECTION_NAME}/${safeDocId}`;
  const docRef = doc(db, COLLECTION_NAME, safeDocId);

  const mutablePayload = {
    kodeSkema: clampString(data.kodeSkema, 64),
    namaSkema: clampString(data.namaSkema, 200) || 'Skema Sertifikasi',
    kodeJadwal: clampString(data.kodeJadwal, 64),
    namaJadwal: clampString(data.namaJadwal, 200),
    tanggalJadwal: clampString(data.tanggalJadwal, 32),
    tuk: clampString(data.tuk, 200),
    kodeUnit: clampString(data.kodeUnit, 64) || 'UNIT',
    judulUnit: clampString(data.judulUnit, 250) || 'Unit Kompetensi',
    kodeMuk: clampString(data.kodeMuk, 64),
    kodeInstrumen: clampString(data.kodeInstrumen, 64),
    asesiName: clampString(data.asesiName, 150) || 'Asesi',
    asesorName: clampString(data.asesorName, 150) || 'Asesor',
    tanggalTanyaJawab: clampString(data.tanggalTanyaJawab, 32),
    pertanyaanItems: boundedItems,
    totalPertanyaan,
    terjawabCount,
    kompetenCount,
    belumKompetenCount,
    catatanUmumAsesor: clampString(data.catatanUmumAsesor, 3000),
    umpanBalik: clampString(data.umpanBalik, 2000),
    rekomendasi: data.rekomendasi,
    tandaTanganAsesor: safeAsesorSig,
    tandaTanganAsesi: safeAsesiSig,
    updatedAt: serverTimestamp()
  };

  if (existsInFirestore) {
    try {
      await updateDoc(docRef, mutablePayload);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, docPath);
    }
  } else {
    try {
      await setDoc(docRef, {
        id: safeDocId,
        asesiId: safeAsesiId,
        skemaId: safeSkemaId,
        jadwalId: safeJadwalId,
        unitId: safeUnitId,
        ownerUid: safeOwnerUid,
        ...mutablePayload,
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
    skemaId: safeSkemaId,
    jadwalId: safeJadwalId,
    unitId: safeUnitId,
    ownerUid: safeOwnerUid,
    pertanyaanItems: boundedItems,
    totalPertanyaan,
    terjawabCount,
    kompetenCount,
    belumKompetenCount,
    tandaTanganAsesor: safeAsesorSig,
    tandaTanganAsesi: safeAsesiSig
  };
};
