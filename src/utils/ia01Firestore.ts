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
import { IA01ObservationData, IA01ObservasiItem } from '../types';

const COLLECTION_NAME = 'ia01_observations';
const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]+$/;
const BOOTSTRAPPED_ADMIN_EMAIL = 'agusdarmawanlpp@gmail.com';

export const sanitizeSafeId = (raw: string, fallback = 'doc'): string => {
  const cleaned = (raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .slice(0, 128);
  return cleaned && SAFE_ID_REGEX.test(cleaned) ? cleaned : fallback;
};

const clampString = (val: string | undefined, maxLen: number): string =>
  (val || '').trim().slice(0, maxLen);

const normalizeObservasiItems = (items: IA01ObservasiItem[]): IA01ObservasiItem[] =>
  items.slice(0, 150).map((item) => ({
    kukId: sanitizeSafeId(item.kukId, 'kuk'),
    kodeUnit: clampString(item.kodeUnit, 64),
    kodeKuk: clampString(item.kodeKuk, 32),
    benchmark: clampString(item.benchmark, 300),
    penilaian: item.penilaian === 'K' || item.penilaian === 'BK' ? item.penilaian : '',
    catatan: clampString(item.catatan, 300)
  }));

export const subscribeIA01Observations = (
  uid: string,
  userEmail: string | null | undefined,
  onData: (records: IA01ObservationData[]) => void,
  onError?: (err: Error) => void
): (() => void) => {
  const isBootstrappedAdmin = userEmail === BOOTSTRAPPED_ADMIN_EMAIL;
  const colRef = collection(db, COLLECTION_NAME);
  const q = isBootstrappedAdmin ? query(colRef) : query(colRef, where('ownerUid', '==', uid));

  return onSnapshot(
    q,
    (snapshot) => {
      const list: IA01ObservationData[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: String(d.id || docSnap.id),
          asesiId: String(d.asesiId || ''),
          skemaId: String(d.skemaId || ''),
          kodeSkema: typeof d.kodeSkema === 'string' ? d.kodeSkema : '',
          namaSkema: String(d.namaSkema || ''),
          asesiName: String(d.asesiName || ''),
          asesorName: String(d.asesorName || ''),
          tuk: typeof d.tuk === 'string' ? d.tuk : '',
          tanggalAsesmen: typeof d.tanggalAsesmen === 'string' ? d.tanggalAsesmen : '',
          rekomendasi:
            d.rekomendasi === 'Kompeten' || d.rekomendasi === 'Belum Kompeten'
              ? d.rekomendasi
              : 'Proses',
          umpanBalik: typeof d.umpanBalik === 'string' ? d.umpanBalik : '',
          totalKuk: Number(d.totalKuk || 0),
          kompetenCount: Number(d.kompetenCount || 0),
          belumKompetenCount: Number(d.belumKompetenCount || 0),
          observasiItems: Array.isArray(d.observasiItems)
            ? (d.observasiItems as IA01ObservasiItem[])
            : [],
          tandaTanganAsesor:
            typeof d.tandaTanganAsesor === 'string' ? d.tandaTanganAsesor : '',
          ownerUid: typeof d.ownerUid === 'string' ? d.ownerUid : ''
        };
      });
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

export const saveIA01ObservationToFirestore = async (
  data: IA01ObservationData,
  ownerUid: string,
  existsInFirestore: boolean
): Promise<IA01ObservationData> => {
  const safeDocId = sanitizeSafeId(data.id, `IA01_${Date.now()}`);
  const safeAsesiId = sanitizeSafeId(data.asesiId, 'asesi_default');
  const safeSkemaId = sanitizeSafeId(data.skemaId, 'skema_default');
  const safeOwnerUid = sanitizeSafeId(ownerUid, ownerUid);
  const boundedItems = normalizeObservasiItems(data.observasiItems || []);

  const kompetenCount = Math.min(
    150,
    boundedItems.filter((i) => i.penilaian === 'K').length
  );
  const belumKompetenCount = Math.min(
    150,
    boundedItems.filter((i) => i.penilaian === 'BK').length
  );
  const totalKuk = Math.min(150, boundedItems.length);

  const sanitizedSignature =
    data.tandaTanganAsesor && data.tandaTanganAsesor.length <= 65000
      ? data.tandaTanganAsesor
      : '';

  const docPath = `${COLLECTION_NAME}/${safeDocId}`;
  const docRef = doc(db, COLLECTION_NAME, safeDocId);

  const mutablePayload = {
    kodeSkema: clampString(data.kodeSkema, 64),
    namaSkema: clampString(data.namaSkema, 200) || 'Skema Sertifikasi',
    asesiName: clampString(data.asesiName, 150) || 'Asesi',
    asesorName: clampString(data.asesorName, 150) || 'Asesor',
    tuk: clampString(data.tuk, 200),
    tanggalAsesmen: clampString(data.tanggalAsesmen, 32),
    rekomendasi: data.rekomendasi,
    umpanBalik: clampString(data.umpanBalik, 2000),
    totalKuk,
    kompetenCount,
    belumKompetenCount,
    observasiItems: boundedItems,
    tandaTanganAsesor: sanitizedSignature,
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
    ownerUid: safeOwnerUid,
    totalKuk,
    kompetenCount,
    belumKompetenCount,
    observasiItems: boundedItems,
    tandaTanganAsesor: sanitizedSignature
  };
};

export const deleteIA01ObservationFromFirestore = async (id: string): Promise<void> => {
  const safeId = sanitizeSafeId(id, id);
  const path = `${COLLECTION_NAME}/${safeId}`;
  try {
    await deleteDoc(doc(db, COLLECTION_NAME, safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
};
