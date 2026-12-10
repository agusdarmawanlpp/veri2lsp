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
import { IA02BuktiKompetensi, IA02TaskData, IA02UnitKukItem } from '../types';
import { sanitizeSafeId } from './ia01Firestore';

const COLLECTION_NAME = 'ia02_tasks';
const BOOTSTRAPPED_ADMIN_EMAIL = 'agusdarmawanlpp@gmail.com';

const clampString = (val: string | undefined, maxLen: number): string =>
  (val || '').trim().slice(0, maxLen);

const normalizeUnitKukItems = (items: IA02UnitKukItem[]): IA02UnitKukItem[] =>
  items.slice(0, 150).map((item, idx) => ({
    kukId: sanitizeSafeId(item.kukId, `kuk_${idx + 1}`),
    unitId: sanitizeSafeId(item.unitId, `unit_${idx + 1}`),
    kodeUnit: clampString(item.kodeUnit, 64),
    judulUnit: clampString(item.judulUnit, 200),
    elemenId: sanitizeSafeId(item.elemenId, `el_${idx + 1}`),
    kodeElemen: clampString(item.kodeElemen, 32),
    namaElemen: clampString(item.namaElemen, 250),
    kodeKuk: clampString(item.kodeKuk, 32),
    deskripsiKuk: clampString(item.deskripsiKuk, 350),
    buktiTarget: clampString(item.buktiTarget, 250),
    buktiTeramati: clampString(item.buktiTeramati, 350),
    penilaian: item.penilaian === 'K' || item.penilaian === 'BK' ? item.penilaian : '',
    catatanObservasi: clampString(item.catatanObservasi, 300)
  }));

const normalizeBuktiList = (items: IA02BuktiKompetensi[]): IA02BuktiKompetensi[] =>
  items.slice(0, 20).map((b, idx) => ({
    id: sanitizeSafeId(b.id, `bukti_${idx + 1}`),
    judulBukti: clampString(b.judulBukti, 150) || `Bukti Demonstrasi ${idx + 1}`,
    jenisBukti:
      b.jenisBukti === 'Repo / Tautan Aplikasi' ||
      b.jenisBukti === 'Dokumen / Laporan' ||
      b.jenisBukti === 'Video Demonstrasi' ||
      b.jenisBukti === 'Hasil Output / Screenshot'
        ? b.jenisBukti
        : 'Lainnya',
    tautanAtauBerkas: clampString(b.tautanAtauBerkas, 400),
    keterangan: clampString(b.keterangan, 300)
  }));

const normalizePerlengkapan = (list: string[]): string[] =>
  list
    .map((item) => clampString(item, 150))
    .filter(Boolean)
    .slice(0, 30);

const mapDocToIA02 = (docId: string, d: Record<string, unknown>): IA02TaskData => ({
  id: String(d.id || docId),
  asesiId: String(d.asesiId || ''),
  asesiEmail: typeof d.asesiEmail === 'string' ? d.asesiEmail : '',
  asesiName: String(d.asesiName || ''),
  asesorName: String(d.asesorName || ''),
  skemaId: String(d.skemaId || ''),
  kodeSkema: typeof d.kodeSkema === 'string' ? d.kodeSkema : '',
  namaSkema: String(d.namaSkema || ''),
  mukId: typeof d.mukId === 'string' ? d.mukId : '',
  kodeMuk: typeof d.kodeMuk === 'string' ? d.kodeMuk : '',
  namaMuk: typeof d.namaMuk === 'string' ? d.namaMuk : '',
  kodeInstrumen: typeof d.kodeInstrumen === 'string' ? d.kodeInstrumen : '',
  namaInstrumen: typeof d.namaInstrumen === 'string' ? d.namaInstrumen : '',
  tuk: typeof d.tuk === 'string' ? d.tuk : '',
  tanggalAsesmen: typeof d.tanggalAsesmen === 'string' ? d.tanggalAsesmen : '',
  durasiMenit: Number(d.durasiMenit || 90),
  judulTugas: String(d.judulTugas || 'Tugas Praktik Demonstrasi'),
  petunjukUmum: typeof d.petunjukUmum === 'string' ? d.petunjukUmum : '',
  skenarioTugas: typeof d.skenarioTugas === 'string' ? d.skenarioTugas : '',
  perlengkapanList: Array.isArray(d.perlengkapanList)
    ? d.perlengkapanList.filter((x): x is string => typeof x === 'string')
    : [],
  unitKukItems: Array.isArray(d.unitKukItems)
    ? (d.unitKukItems as IA02UnitKukItem[])
    : [],
  pelaksanaanCatatan:
    typeof d.pelaksanaanCatatan === 'string' ? d.pelaksanaanCatatan : '',
  buktiKompetensiList: Array.isArray(d.buktiKompetensiList)
    ? (d.buktiKompetensiList as IA02BuktiKompetensi[])
    : [],
  tanggalPelaksanaanAsesi:
    typeof d.tanggalPelaksanaanAsesi === 'string' ? d.tanggalPelaksanaanAsesi : '',
  waktuMulaiAsesi: typeof d.waktuMulaiAsesi === 'string' ? d.waktuMulaiAsesi : '',
  waktuSelesaiAsesi: typeof d.waktuSelesaiAsesi === 'string' ? d.waktuSelesaiAsesi : '',
  pernyataanAsesiDisetujui: Boolean(d.pernyataanAsesiDisetujui),
  tandaTanganAsesi: typeof d.tandaTanganAsesi === 'string' ? d.tandaTanganAsesi : '',
  rekomendasi:
    d.rekomendasi === 'Kompeten' || d.rekomendasi === 'Belum Kompeten'
      ? d.rekomendasi
      : 'Proses',
  umpanBalikAsesor: typeof d.umpanBalikAsesor === 'string' ? d.umpanBalikAsesor : '',
  tandaTanganAsesor: typeof d.tandaTanganAsesor === 'string' ? d.tandaTanganAsesor : '',
  tanggalObservasiAsesor:
    typeof d.tanggalObservasiAsesor === 'string' ? d.tanggalObservasiAsesor : '',
  totalKuk: Number(d.totalKuk || 0),
  kompetenCount: Number(d.kompetenCount || 0),
  belumKompetenCount: Number(d.belumKompetenCount || 0),
  status:
    d.status === 'Diterbitkan ke Asesi' ||
    d.status === 'Dikerjakan Asesi' ||
    d.status === 'Selesai Dinilai'
      ? d.status
      : 'Draft',
  ownerUid: typeof d.ownerUid === 'string' ? d.ownerUid : '',
  asesiUid: typeof d.asesiUid === 'string' ? d.asesiUid : ''
});

export const subscribeIA02Tasks = (
  uid: string,
  userEmail: string | null | undefined,
  onData: (records: IA02TaskData[]) => void,
  onError?: (err: Error) => void
): (() => void) => {
  const isBootstrappedAdmin = userEmail === BOOTSTRAPPED_ADMIN_EMAIL;
  const colRef = collection(db, COLLECTION_NAME);

  if (isBootstrappedAdmin) {
    return onSnapshot(
      query(colRef),
      (snapshot) => {
        const list = snapshot.docs.map((docSnap) =>
          mapDocToIA02(docSnap.id, docSnap.data() as Record<string, unknown>)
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
  }

  const buckets: Record<string, Record<string, IA02TaskData>> = {
    owner: {},
    asesiUid: {},
    asesiEmail: {}
  };

  const emitMerged = () => {
    const merged: Record<string, IA02TaskData> = {
      ...buckets.asesiEmail,
      ...buckets.asesiUid,
      ...buckets.owner
    };
    onData(Object.values(merged));
  };

  const handleErr = (error: unknown) => {
    try {
      handleFirestoreError(error, OperationType.LIST, COLLECTION_NAME);
    } catch (wrappedErr) {
      if (onError && wrappedErr instanceof Error) {
        onError(wrappedErr);
      }
    }
  };

  const unsubs: (() => void)[] = [
    onSnapshot(
      query(colRef, where('ownerUid', '==', uid)),
      (snap) => {
        const next: Record<string, IA02TaskData> = {};
        snap.docs.forEach((docSnap) => {
          const item = mapDocToIA02(docSnap.id, docSnap.data() as Record<string, unknown>);
          next[item.id] = item;
        });
        buckets.owner = next;
        emitMerged();
      },
      handleErr
    ),
    onSnapshot(
      query(colRef, where('asesiUid', '==', uid)),
      (snap) => {
        const next: Record<string, IA02TaskData> = {};
        snap.docs.forEach((docSnap) => {
          const item = mapDocToIA02(docSnap.id, docSnap.data() as Record<string, unknown>);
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
        query(colRef, where('asesiEmail', '==', userEmail)),
        (snap) => {
          const next: Record<string, IA02TaskData> = {};
          snap.docs.forEach((docSnap) => {
            const item = mapDocToIA02(docSnap.id, docSnap.data() as Record<string, unknown>);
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

export interface SaveIA02Options {
  data: IA02TaskData;
  mode: 'create' | 'asesor' | 'asesi' | 'admin';
  authUid: string;
  existsInFirestore: boolean;
}

export const saveIA02TaskToFirestore = async ({
  data,
  mode,
  authUid,
  existsInFirestore
}: SaveIA02Options): Promise<IA02TaskData> => {
  const safeDocId = sanitizeSafeId(data.id, `IA02_${Date.now()}`);
  const safeAsesiId = sanitizeSafeId(data.asesiId, 'asesi_default');
  const safeSkemaId = sanitizeSafeId(data.skemaId, 'skema_default');
  const safeAuthUid = sanitizeSafeId(authUid, authUid);

  const boundedItems = normalizeUnitKukItems(data.unitKukItems || []);
  const boundedBukti = normalizeBuktiList(data.buktiKompetensiList || []);
  const boundedPerlengkapan = normalizePerlengkapan(data.perlengkapanList || []);

  const kompetenCount = Math.min(
    150,
    boundedItems.filter((i) => i.penilaian === 'K').length
  );
  const belumKompetenCount = Math.min(
    150,
    boundedItems.filter((i) => i.penilaian === 'BK').length
  );
  const totalKuk = Math.min(150, boundedItems.length);
  const clampedDurasi = Math.max(1, Math.min(600, Math.round(Number(data.durasiMenit) || 90)));

  const safeAsesiSig =
    data.tandaTanganAsesi && data.tandaTanganAsesi.length <= 65000
      ? data.tandaTanganAsesi
      : '';
  const safeAsesorSig =
    data.tandaTanganAsesor && data.tandaTanganAsesor.length <= 65000
      ? data.tandaTanganAsesor
      : '';

  const docPath = `${COLLECTION_NAME}/${safeDocId}`;
  const docRef = doc(db, COLLECTION_NAME, safeDocId);

  if (!existsInFirestore || mode === 'create') {
    const initialStatus: IA02TaskData['status'] =
      data.status === 'Diterbitkan ke Asesi' ? 'Diterbitkan ke Asesi' : 'Draft';

    const createPayload = {
      id: safeDocId,
      asesiId: safeAsesiId,
      asesiEmail: clampString(data.asesiEmail, 150),
      asesiName: clampString(data.asesiName, 150) || 'Asesi',
      asesorName: clampString(data.asesorName, 150) || 'Asesor',
      skemaId: safeSkemaId,
      kodeSkema: clampString(data.kodeSkema, 64),
      namaSkema: clampString(data.namaSkema, 200) || 'Skema Sertifikasi',
      mukId: clampString(data.mukId, 128),
      kodeMuk: clampString(data.kodeMuk, 64),
      namaMuk: clampString(data.namaMuk, 200),
      kodeInstrumen: clampString(data.kodeInstrumen, 64),
      namaInstrumen: clampString(data.namaInstrumen, 200),
      tuk: clampString(data.tuk, 200),
      tanggalAsesmen: clampString(data.tanggalAsesmen, 32),
      durasiMenit: clampedDurasi,
      judulTugas: clampString(data.judulTugas, 250) || 'Tugas Praktik Demonstrasi',
      petunjukUmum: clampString(data.petunjukUmum, 3000),
      skenarioTugas: clampString(data.skenarioTugas, 5000),
      perlengkapanList: boundedPerlengkapan,
      unitKukItems: boundedItems,
      pelaksanaanCatatan: clampString(data.pelaksanaanCatatan, 4000),
      buktiKompetensiList: boundedBukti,
      tanggalPelaksanaanAsesi: clampString(data.tanggalPelaksanaanAsesi, 32),
      waktuMulaiAsesi: clampString(data.waktuMulaiAsesi, 16),
      waktuSelesaiAsesi: clampString(data.waktuSelesaiAsesi, 16),
      pernyataanAsesiDisetujui: Boolean(data.pernyataanAsesiDisetujui),
      tandaTanganAsesi: safeAsesiSig,
      rekomendasi: data.rekomendasi,
      umpanBalikAsesor: clampString(data.umpanBalikAsesor, 2000),
      tandaTanganAsesor: safeAsesorSig,
      tanggalObservasiAsesor: clampString(data.tanggalObservasiAsesor, 32),
      totalKuk,
      kompetenCount,
      belumKompetenCount,
      status: initialStatus,
      ownerUid: safeAuthUid,
      asesiUid: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };

    try {
      await setDoc(docRef, createPayload);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, docPath);
    }

    return {
      ...data,
      id: safeDocId,
      asesiId: safeAsesiId,
      skemaId: safeSkemaId,
      ownerUid: safeAuthUid,
      asesiUid: '',
      status: initialStatus,
      durasiMenit: clampedDurasi,
      perlengkapanList: boundedPerlengkapan,
      unitKukItems: boundedItems,
      buktiKompetensiList: boundedBukti,
      totalKuk,
      kompetenCount,
      belumKompetenCount,
      tandaTanganAsesi: safeAsesiSig,
      tandaTanganAsesor: safeAsesorSig
    };
  }

  if (mode === 'asesi') {
    const asesiUpdatePayload = {
      asesiUid: safeAuthUid,
      pelaksanaanCatatan: clampString(data.pelaksanaanCatatan, 4000),
      buktiKompetensiList: boundedBukti,
      tanggalPelaksanaanAsesi: clampString(data.tanggalPelaksanaanAsesi, 32),
      waktuMulaiAsesi: clampString(data.waktuMulaiAsesi, 16),
      waktuSelesaiAsesi: clampString(data.waktuSelesaiAsesi, 16),
      pernyataanAsesiDisetujui: Boolean(data.pernyataanAsesiDisetujui),
      tandaTanganAsesi: safeAsesiSig,
      status: 'Dikerjakan Asesi' as const,
      updatedAt: serverTimestamp()
    };

    try {
      await updateDoc(docRef, asesiUpdatePayload);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, docPath);
    }

    return {
      ...data,
      id: safeDocId,
      asesiUid: safeAuthUid,
      buktiKompetensiList: boundedBukti,
      tandaTanganAsesi: safeAsesiSig,
      status: 'Dikerjakan Asesi'
    };
  }

  // 'asesor' or 'admin' update branch (matches affectedKeys in firestore.rules)
  const asesorUpdatePayload = {
    asesiEmail: clampString(data.asesiEmail, 150),
    asesiName: clampString(data.asesiName, 150) || 'Asesi',
    asesorName: clampString(data.asesorName, 150) || 'Asesor',
    kodeSkema: clampString(data.kodeSkema, 64),
    namaSkema: clampString(data.namaSkema, 200) || 'Skema Sertifikasi',
    mukId: clampString(data.mukId, 128),
    kodeMuk: clampString(data.kodeMuk, 64),
    namaMuk: clampString(data.namaMuk, 200),
    kodeInstrumen: clampString(data.kodeInstrumen, 64),
    namaInstrumen: clampString(data.namaInstrumen, 200),
    tuk: clampString(data.tuk, 200),
    tanggalAsesmen: clampString(data.tanggalAsesmen, 32),
    durasiMenit: clampedDurasi,
    judulTugas: clampString(data.judulTugas, 250) || 'Tugas Praktik Demonstrasi',
    petunjukUmum: clampString(data.petunjukUmum, 3000),
    skenarioTugas: clampString(data.skenarioTugas, 5000),
    perlengkapanList: boundedPerlengkapan,
    unitKukItems: boundedItems,
    rekomendasi: data.rekomendasi,
    umpanBalikAsesor: clampString(data.umpanBalikAsesor, 2000),
    tandaTanganAsesor: safeAsesorSig,
    tanggalObservasiAsesor: clampString(data.tanggalObservasiAsesor, 32),
    totalKuk,
    kompetenCount,
    belumKompetenCount,
    status: data.status,
    updatedAt: serverTimestamp()
  };

  try {
    await updateDoc(docRef, asesorUpdatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }

  return {
    ...data,
    id: safeDocId,
    durasiMenit: clampedDurasi,
    perlengkapanList: boundedPerlengkapan,
    unitKukItems: boundedItems,
    totalKuk,
    kompetenCount,
    belumKompetenCount,
    tandaTanganAsesor: safeAsesorSig
  };
};
