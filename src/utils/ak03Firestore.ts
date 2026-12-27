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
import { AK03FeedbackData, AK03KomponenItem } from '../types';
import { sanitizeSafeId } from './ia01Firestore';

const COLLECTION_NAME = 'ak03_feedbacks';
const BOOTSTRAPPED_ADMIN_EMAIL = 'agusdarmawanlpp@gmail.com';

export const AK03_DEFAULT_KOMPONEN: string[] = [
  'Saya mendapatkan penjelasan yang cukup mengenai proses asesmen/uji kompetensi.',
  'Saya diberikan kesempatan untuk mempelajari standar kompetensi yang akan diujikan dan menilai diri sendiri terhadap pencapaiannya.',
  'Asesor memberikan kesempatan untuk mendiskusikan/menegosiasikan metoda, instrumen dan sumber-sumber asesmen serta jadwal asesmen.',
  'Asesor berusaha menggali seluruh bukti pendukung yang sesuai dengan latar belakang pelatihan dan pengalaman yang saya miliki.',
  'Saya sepenuhnya diberikan kesempatan untuk mendemonstrasikan kompetensi yang saya miliki selama asesmen.',
  'Saya mendapatkan penjelasan yang memadai mengenai keputusan asesmen.',
  'Asesor memberikan umpan balik yang mendukung setelah asesmen serta tindak lanjutnya.',
  'Asesor bersama saya mempelajari semua dokumen asesmen serta menandatanganinya.',
  'Saya mendapatkan jaminan kerahasiaan hasil asesmen serta penjelasan penanganan dokumen asesmen.',
  'Asesor menggunakan keterampilan komunikasi yang efektif selama asesmen.'
];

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

export const buildAk03DocId = (
  asesiId: string,
  skemaId: string,
  jadwalId: string
): string => {
  const a = sanitizeSafeId(asesiId, 'ASI');
  const s = sanitizeSafeId(skemaId, 'SKM');
  const j = sanitizeSafeId(jadwalId, 'JDW');
  const raw = `AK03_${a}_${s}_${j}`;
  if (raw.length <= 128) return raw;
  return `AK03_${a.slice(0, 40)}_${s.slice(0, 30)}_${shortHash(raw)}`.slice(0, 128);
};

export const buildDefaultKomponenItems = (): AK03KomponenItem[] =>
  AK03_DEFAULT_KOMPONEN.map((text, idx) => ({
    id: `AK03_K_${idx + 1}`,
    no: idx + 1,
    komponen: text,
    hasil: '',
    catatan: ''
  }));

const normalizeKomponenItems = (items: AK03KomponenItem[]): AK03KomponenItem[] =>
  items.slice(0, 15).map((item, idx) => ({
    id: sanitizeSafeId(item.id, `AK03_K_${idx + 1}`),
    no: Number(item.no || idx + 1),
    komponen: clampString(item.komponen, 400) || AK03_DEFAULT_KOMPONEN[idx] || `Komponen ${idx + 1}`,
    hasil: item.hasil === 'Ya' || item.hasil === 'Tidak' ? item.hasil : '',
    catatan: clampString(item.catatan, 400)
  }));

const mapDocToAK03 = (
  docId: string,
  d: Record<string, unknown>
): AK03FeedbackData => ({
  id: String(d.id || docId),
  asesiId: String(d.asesiId || ''),
  asesiUid: String(d.asesiUid || ''),
  asesiEmail: typeof d.asesiEmail === 'string' ? d.asesiEmail : '',
  asesiName: String(d.asesiName || ''),
  asesorId: typeof d.asesorId === 'string' ? d.asesorId : '',
  asesorUid: typeof d.asesorUid === 'string' ? d.asesorUid : '',
  asesorEmail: typeof d.asesorEmail === 'string' ? d.asesorEmail : '',
  asesorName: String(d.asesorName || ''),
  skemaId: String(d.skemaId || ''),
  kodeSkema: typeof d.kodeSkema === 'string' ? d.kodeSkema : '',
  namaSkema: String(d.namaSkema || ''),
  jadwalId: String(d.jadwalId || ''),
  kodeJadwal: typeof d.kodeJadwal === 'string' ? d.kodeJadwal : '',
  namaJadwal: typeof d.namaJadwal === 'string' ? d.namaJadwal : '',
  tuk: typeof d.tuk === 'string' ? d.tuk : '',
  tanggalAsesmen: typeof d.tanggalAsesmen === 'string' ? d.tanggalAsesmen : '',
  komponenItems: Array.isArray(d.komponenItems)
    ? (d.komponenItems as AK03KomponenItem[])
    : buildDefaultKomponenItems(),
  yaCount: Number(d.yaCount || 0),
  tidakCount: Number(d.tidakCount || 0),
  ratingKepuasan: Math.max(1, Math.min(5, Number(d.ratingKepuasan || 5))),
  catatanTambahanAsesi:
    typeof d.catatanTambahanAsesi === 'string' ? d.catatanTambahanAsesi : '',
  tandaTanganAsesi:
    typeof d.tandaTanganAsesi === 'string' ? d.tandaTanganAsesi : '',
  tanggalTandaTanganAsesi:
    typeof d.tanggalTandaTanganAsesi === 'string' ? d.tanggalTandaTanganAsesi : '',
  tanggapanAsesor:
    typeof d.tanggapanAsesor === 'string' ? d.tanggapanAsesor : '',
  tandaTanganAsesor:
    typeof d.tandaTanganAsesor === 'string' ? d.tandaTanganAsesor : '',
  tanggalTanggapanAsesor:
    typeof d.tanggalTanggapanAsesor === 'string' ? d.tanggalTanggapanAsesor : '',
  status:
    d.status === 'Dikirim Asesi' || d.status === 'Ditindaklanjuti Asesor'
      ? d.status
      : 'Draft'
});

export const subscribeAK03Feedbacks = (
  uid: string,
  userEmail: string | null | undefined,
  onData: (records: AK03FeedbackData[]) => void,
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
            mapDocToAK03(snap.id, snap.data() as Record<string, unknown>)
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

  const buckets: Record<string, Record<string, AK03FeedbackData>> = {
    asesiUid: {},
    asesorUid: {},
    asesiEmail: {},
    asesorEmail: {}
  };

  const emitMerged = () => {
    const merged: Record<string, AK03FeedbackData> = {
      ...buckets.asesorEmail,
      ...buckets.asesiEmail,
      ...buckets.asesorUid,
      ...buckets.asesiUid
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
      query(colRef, where('asesiUid', '==', uid)),
      (snap) => {
        const next: Record<string, AK03FeedbackData> = {};
        snap.docs.forEach((docSnap) => {
          const item = mapDocToAK03(docSnap.id, docSnap.data() as Record<string, unknown>);
          next[item.id] = item;
        });
        buckets.asesiUid = next;
        emitMerged();
      },
      handleErr
    ),
    onSnapshot(
      query(colRef, where('asesorUid', '==', uid)),
      (snap) => {
        const next: Record<string, AK03FeedbackData> = {};
        snap.docs.forEach((docSnap) => {
          const item = mapDocToAK03(docSnap.id, docSnap.data() as Record<string, unknown>);
          next[item.id] = item;
        });
        buckets.asesorUid = next;
        emitMerged();
      },
      handleErr
    )
  ];

  if (userEmail) {
    unsubs.push(
      onSnapshot(
        query(colRef, where('asesiEmail', '==', userEmail)),
        (snap) => {
          const next: Record<string, AK03FeedbackData> = {};
          snap.docs.forEach((docSnap) => {
            const item = mapDocToAK03(docSnap.id, docSnap.data() as Record<string, unknown>);
            next[item.id] = item;
          });
          buckets.asesiEmail = next;
          emitMerged();
        },
        handleErr
      ),
      onSnapshot(
        query(colRef, where('asesorEmail', '==', userEmail)),
        (snap) => {
          const next: Record<string, AK03FeedbackData> = {};
          snap.docs.forEach((docSnap) => {
            const item = mapDocToAK03(docSnap.id, docSnap.data() as Record<string, unknown>);
            next[item.id] = item;
          });
          buckets.asesorEmail = next;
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

export const saveAK03FeedbackAsAsesi = async (params: {
  data: AK03FeedbackData;
  authUid: string;
  existsInFirestore: boolean;
}): Promise<AK03FeedbackData> => {
  const { data, authUid, existsInFirestore } = params;
  const safeAsesiId = sanitizeSafeId(data.asesiId, 'ASI_DEFAULT');
  const safeSkemaId = sanitizeSafeId(data.skemaId, 'SKM_DEFAULT');
  const safeJadwalId = sanitizeSafeId(data.jadwalId, 'JDW_DEFAULT');
  const safeDocId = sanitizeSafeId(
    data.id || buildAk03DocId(safeAsesiId, safeSkemaId, safeJadwalId),
    `AK03_${Date.now()}`
  );
  const safeAuthUid = sanitizeSafeId(authUid, authUid);

  const boundedKomponen = normalizeKomponenItems(data.komponenItems || []);
  const yaCount = Math.min(
    15,
    boundedKomponen.filter((k) => k.hasil === 'Ya').length
  );
  const tidakCount = Math.min(
    15,
    boundedKomponen.filter((k) => k.hasil === 'Tidak').length
  );
  const ratingKepuasan = Math.max(1, Math.min(5, Math.round(Number(data.ratingKepuasan) || 5)));

  const safeAsesiSig =
    data.tandaTanganAsesi && data.tandaTanganAsesi.length <= 65000
      ? data.tandaTanganAsesi
      : '';
  const nextStatus: 'Draft' | 'Dikirim Asesi' =
    data.status === 'Dikirim Asesi' ? 'Dikirim Asesi' : 'Draft';

  const docPath = `${COLLECTION_NAME}/${safeDocId}`;
  const docRef = doc(db, COLLECTION_NAME, safeDocId);

  const mutableAsesiFields = {
    asesiEmail: clampString(data.asesiEmail, 150),
    asesiName: clampString(data.asesiName, 150) || 'Asesi',
    asesorId: clampString(data.asesorId, 128),
    asesorEmail: clampString(data.asesorEmail, 150),
    asesorName: clampString(data.asesorName, 150) || 'Asesor Kompetensi',
    kodeSkema: clampString(data.kodeSkema, 64),
    namaSkema: clampString(data.namaSkema, 200) || 'Skema Sertifikasi',
    kodeJadwal: clampString(data.kodeJadwal, 64),
    namaJadwal: clampString(data.namaJadwal, 200),
    tuk: clampString(data.tuk, 200),
    tanggalAsesmen: clampString(data.tanggalAsesmen, 32),
    komponenItems: boundedKomponen,
    yaCount,
    tidakCount,
    ratingKepuasan,
    catatanTambahanAsesi: clampString(data.catatanTambahanAsesi, 2000),
    tandaTanganAsesi: safeAsesiSig,
    tanggalTandaTanganAsesi: clampString(
      data.tanggalTandaTanganAsesi || new Date().toISOString().slice(0, 10),
      32
    ),
    status: nextStatus,
    updatedAt: serverTimestamp()
  };

  if (existsInFirestore) {
    try {
      await updateDoc(docRef, mutableAsesiFields);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, docPath);
    }
  } else {
    try {
      await setDoc(docRef, {
        id: safeDocId,
        asesiId: safeAsesiId,
        asesiUid: safeAuthUid,
        asesorUid: '',
        skemaId: safeSkemaId,
        jadwalId: safeJadwalId,
        tanggapanAsesor: '',
        tandaTanganAsesor: '',
        tanggalTanggapanAsesor: '',
        ...mutableAsesiFields,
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
    asesiUid: existsInFirestore ? data.asesiUid || safeAuthUid : safeAuthUid,
    asesorUid: existsInFirestore ? data.asesorUid || '' : '',
    skemaId: safeSkemaId,
    jadwalId: safeJadwalId,
    komponenItems: boundedKomponen,
    yaCount,
    tidakCount,
    ratingKepuasan,
    tandaTanganAsesi: safeAsesiSig,
    status: nextStatus
  };
};

export const acknowledgeAK03FeedbackAsAsesor = async (params: {
  data: AK03FeedbackData;
  authUid: string;
}): Promise<AK03FeedbackData> => {
  const { data, authUid } = params;
  const safeDocId = sanitizeSafeId(data.id, data.id);
  const safeAuthUid = sanitizeSafeId(authUid, authUid);
  const safeAsesorSig =
    data.tandaTanganAsesor && data.tandaTanganAsesor.length <= 65000
      ? data.tandaTanganAsesor
      : '';
  const today = new Date().toISOString().slice(0, 10);
  const tanggapan = clampString(data.tanggapanAsesor, 2000);
  const tglTanggapan = clampString(data.tanggalTanggapanAsesor || today, 32);

  const docPath = `${COLLECTION_NAME}/${safeDocId}`;
  const docRef = doc(db, COLLECTION_NAME, safeDocId);

  try {
    await updateDoc(docRef, {
      asesorUid: safeAuthUid,
      tanggapanAsesor: tanggapan,
      tandaTanganAsesor: safeAsesorSig,
      tanggalTanggapanAsesor: tglTanggapan,
      status: 'Ditindaklanjuti Asesor',
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }

  return {
    ...data,
    asesorUid: safeAuthUid,
    tanggapanAsesor: tanggapan,
    tandaTanganAsesor: safeAsesorSig,
    tanggalTanggapanAsesor: tglTanggapan,
    status: 'Ditindaklanjuti Asesor'
  };
};

export const deleteAK03FeedbackFromFirestore = async (
  feedbackId: string
): Promise<void> => {
  const safeId = sanitizeSafeId(feedbackId, feedbackId);
  const docPath = `${COLLECTION_NAME}/${safeId}`;
  try {
    await deleteDoc(doc(db, COLLECTION_NAME, safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
};
