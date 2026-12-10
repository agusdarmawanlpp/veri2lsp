import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { Role, SuratTugasAsesor } from '../types';
import { sanitizeSafeId } from './ia01Firestore';
import { BOOTSTRAPPED_ADMIN_EMAIL } from './masterFirestore';

export const SURAT_TUGAS_COLLECTION = 'surat_tugas_asesor';

export const DEFAULT_URAIAN_TUGAS = [
  '1. Melaksanakan asesmen sesuai skema sertifikasi dan perangkat asesmen yang berlaku.',
  '2. Melakukan verifikasi bukti kompetensi peserta.',
  '3. Melaksanakan proses asesmen secara profesional, objektif, dan sesuai pedoman BNSP.',
  '4. Mendokumentasikan hasil asesmen.',
  '5. Menyampaikan hasil asesmen sesuai prosedur dan ketentuan LSP P1 Universitas Indraprasta PGRI.'
].join('\n');

const clampStr = (val: unknown, maxLen: number): string =>
  typeof val === 'string' ? val.trim().slice(0, maxLen) : '';

const clampNum = (val: unknown, min: number, max: number, fallback = 0): number => {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
};

const timestampToIso = (val: unknown): string => {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    try {
      return (val as { toDate: () => Date }).toDate().toISOString();
    } catch {
      return '';
    }
  }
  return typeof val === 'string' ? val : '';
};

const ROMAN_MONTHS = [
  'I',
  'II',
  'III',
  'IV',
  'V',
  'VI',
  'VII',
  'VIII',
  'IX',
  'X',
  'XI',
  'XII'
];

const ID_MONTH_NAMES = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember'
];

const ID_DAY_NAMES = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

export const formatIndonesianDate = (dateStr?: string, withWeekday = false): string => {
  const raw = (dateStr || '').trim();
  if (!raw) return '-';
  const isoMatch = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!isoMatch) return raw;
  const year = Number(isoMatch[1]);
  const month = Number(isoMatch[2]) - 1;
  const day = Number(isoMatch[3]);
  const dt = new Date(year, month, day);
  if (Number.isNaN(dt.getTime())) return raw;
  const dateLabel = `${day} ${ID_MONTH_NAMES[month] || ''} ${year}`.trim();
  if (!withWeekday) return dateLabel;
  const dayName = ID_DAY_NAMES[dt.getDay()] || '';
  return dayName ? `${dayName}, ${dateLabel}` : dateLabel;
};

export const generateNextNomorSurat = (
  existingList: SuratTugasAsesor[],
  dateStr?: string,
  offset = 0
): string => {
  const rawDate = (dateStr || '').trim() || new Date().toISOString().slice(0, 10);
  const isoMatch = rawDate.match(/^(\d{4})-(\d{2})/);
  const now = new Date();
  const year = isoMatch ? isoMatch[1] : String(now.getFullYear());
  const monthIdx = isoMatch ? Math.max(0, Math.min(11, Number(isoMatch[2]) - 1)) : now.getMonth();
  const romanMonth = ROMAN_MONTHS[monthIdx] || 'I';

  const usedNumbers = new Set(
    existingList.map((item) => (item.nomor_surat || '').trim().toLowerCase()).filter(Boolean)
  );

  let maxSeq = 0;
  existingList.forEach((item) => {
    const num = (item.nomor_surat || '').trim();
    if (!num) return;
    if (num.includes(`/${year}`) || num.includes(`-${year}-`)) {
      const prefixMatch = num.match(/^(\d{1,4})\s*\//);
      const suffixMatch = num.match(/\/(\d{1,4})$/);
      const parsed = prefixMatch
        ? Number(prefixMatch[1])
        : suffixMatch
          ? Number(suffixMatch[1])
          : 0;
      if (Number.isFinite(parsed) && parsed > maxSeq) {
        maxSeq = parsed;
      }
    }
  });

  let seq = maxSeq + 1 + offset;
  let candidate = `${String(seq).padStart(3, '0')}/ST-LSP/UNINDRA/${romanMonth}/${year}`;
  while (usedNumbers.has(candidate.toLowerCase())) {
    seq += 1;
    candidate = `${String(seq).padStart(3, '0')}/ST-LSP/UNINDRA/${romanMonth}/${year}`;
  }
  return candidate;
};

export const buildSuratTugasPayload = (item: SuratTugasAsesor, ownerUid: string) => {
  const id_surat_tugas = sanitizeSafeId(item.id_surat_tugas, `ST_${Date.now()}`);
  const id_jadwal = sanitizeSafeId(item.id_jadwal, 'JAD_UNKNOWN');
  const id_asesor = sanitizeSafeId(item.id_asesor, 'ASR_UNKNOWN');

  return {
    id_surat_tugas,
    id_jadwal,
    id_asesor,
    nomor_surat: clampStr(item.nomor_surat, 120) || `ST-${Date.now()}`,
    tanggal_surat: clampStr(item.tanggal_surat, 32) || new Date().toISOString().slice(0, 10),
    nama_asesor: clampStr(item.nama_asesor, 150) || 'Asesor Kompetensi',
    nomor_registrasi: clampStr(item.nomor_registrasi, 100),
    nama_skema: clampStr(item.nama_skema, 220) || 'Skema Sertifikasi',
    tanggal_asesmen: clampStr(item.tanggal_asesmen, 64) || new Date().toISOString().slice(0, 10),
    waktu_asesmen: clampStr(item.waktu_asesmen, 64),
    nama_tuk: clampStr(item.nama_tuk, 200) || 'TUK LSP P1 UNINDRA',
    alamat_tuk: clampStr(item.alamat_tuk, 350),
    dasar_penugasan: clampStr(item.dasar_penugasan, 1000),
    uraian_tugas: clampStr(item.uraian_tugas, 3000) || DEFAULT_URAIAN_TUGAS,
    nama_penandatangan: clampStr(item.nama_penandatangan, 150) || 'Dr. Anna Nurfarhana',
    jabatan_penandatangan:
      clampStr(item.jabatan_penandatangan, 200) ||
      'Ketua Lembaga Sertifikasi Profesi P1 Universitas Indraprasta PGRI',
    status: item.status === 'Diterbitkan' ? ('Diterbitkan' as const) : ('Draft' as const),
    kodeJadwal: clampStr(item.kodeJadwal, 64),
    jumlahPeserta: clampNum(item.jumlahPeserta, 0, 500, 0),
    asesorEmail: clampStr(item.asesorEmail, 150).toLowerCase(),
    ownerUid: sanitizeSafeId(ownerUid, ownerUid)
  };
};

export const mapDocToSuratTugas = (
  docId: string,
  d: Record<string, unknown>
): SuratTugasAsesor => ({
  id_surat_tugas: String(d.id_surat_tugas || docId),
  id_jadwal: String(d.id_jadwal || ''),
  id_asesor: String(d.id_asesor || ''),
  nomor_surat: String(d.nomor_surat || ''),
  tanggal_surat: String(d.tanggal_surat || ''),
  nama_asesor: String(d.nama_asesor || ''),
  nomor_registrasi: String(d.nomor_registrasi || ''),
  nama_skema: String(d.nama_skema || ''),
  tanggal_asesmen: String(d.tanggal_asesmen || ''),
  waktu_asesmen: String(d.waktu_asesmen || ''),
  nama_tuk: String(d.nama_tuk || ''),
  alamat_tuk: String(d.alamat_tuk || ''),
  dasar_penugasan: String(d.dasar_penugasan || ''),
  uraian_tugas: String(d.uraian_tugas || DEFAULT_URAIAN_TUGAS),
  nama_penandatangan: String(d.nama_penandatangan || ''),
  jabatan_penandatangan: String(d.jabatan_penandatangan || ''),
  status: d.status === 'Diterbitkan' ? 'Diterbitkan' : 'Draft',
  created_at: timestampToIso(d.created_at),
  updated_at: timestampToIso(d.updated_at),
  kodeJadwal: typeof d.kodeJadwal === 'string' ? d.kodeJadwal : '',
  jumlahPeserta: typeof d.jumlahPeserta === 'number' ? d.jumlahPeserta : 0,
  asesorEmail: typeof d.asesorEmail === 'string' ? d.asesorEmail : '',
  ownerUid: typeof d.ownerUid === 'string' ? d.ownerUid : ''
});

const sortSuratTugasDesc = (items: SuratTugasAsesor[]): SuratTugasAsesor[] =>
  [...items].sort((a, b) => {
    const aTime = a.updated_at || a.created_at || a.tanggal_surat || '';
    const bTime = b.updated_at || b.created_at || b.tanggal_surat || '';
    return bTime.localeCompare(aTime);
  });

export const subscribeSuratTugasAsesor = (
  uid: string,
  userEmail: string | null | undefined,
  role: Role | undefined,
  onData: (items: SuratTugasAsesor[]) => void,
  onError?: (err: Error) => void
): (() => void) => {
  const colRef = collection(db, SURAT_TUGAS_COLLECTION);
  const lowerEmail = (userEmail || '').trim().toLowerCase();
  const isPrivilegedViewer =
    lowerEmail === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase() ||
    role === 'admin' ||
    role === 'pimpinan';

  const handleErr = (error: unknown) => {
    try {
      handleFirestoreError(error, OperationType.LIST, SURAT_TUGAS_COLLECTION);
    } catch (e) {
      if (onError && e instanceof Error) onError(e);
    }
  };

  if (isPrivilegedViewer) {
    return onSnapshot(
      query(colRef, limit(500)),
      (snap) => {
        const items = snap.docs.map((s) =>
          mapDocToSuratTugas(s.id, s.data() as Record<string, unknown>)
        );
        onData(sortSuratTugasDesc(items));
      },
      handleErr
    );
  }

  const buckets: { owner: Record<string, SuratTugasAsesor>; email: Record<string, SuratTugasAsesor> } = {
    owner: {},
    email: {}
  };

  const emit = () => {
    const merged: Record<string, SuratTugasAsesor> = {
      ...buckets.owner,
      ...buckets.email
    };
    onData(sortSuratTugasDesc(Object.values(merged)));
  };

  const unsubs: (() => void)[] = [
    onSnapshot(
      query(colRef, where('ownerUid', '==', uid), limit(250)),
      (snap) => {
        const next: Record<string, SuratTugasAsesor> = {};
        snap.docs.forEach((s) => {
          next[s.id] = mapDocToSuratTugas(s.id, s.data() as Record<string, unknown>);
        });
        buckets.owner = next;
        emit();
      },
      handleErr
    )
  ];

  if (lowerEmail) {
    unsubs.push(
      onSnapshot(
        query(colRef, where('asesorEmail', '==', lowerEmail), limit(250)),
        (snap) => {
          const next: Record<string, SuratTugasAsesor> = {};
          snap.docs.forEach((s) => {
            next[s.id] = mapDocToSuratTugas(s.id, s.data() as Record<string, unknown>);
          });
          buckets.email = next;
          emit();
        },
        handleErr
      )
    );
  }

  return () => unsubs.forEach((fn) => fn());
};

export const saveSuratTugasToFirestore = async (
  item: SuratTugasAsesor,
  ownerUid: string
): Promise<SuratTugasAsesor> => {
  const payload = buildSuratTugasPayload(item, ownerUid);
  const path = `${SURAT_TUGAS_COLLECTION}/${payload.id_surat_tugas}`;
  const ref = doc(db, SURAT_TUGAS_COLLECTION, payload.id_surat_tugas);

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        nomor_surat: payload.nomor_surat,
        tanggal_surat: payload.tanggal_surat,
        nama_asesor: payload.nama_asesor,
        nomor_registrasi: payload.nomor_registrasi,
        nama_skema: payload.nama_skema,
        tanggal_asesmen: payload.tanggal_asesmen,
        waktu_asesmen: payload.waktu_asesmen,
        nama_tuk: payload.nama_tuk,
        alamat_tuk: payload.alamat_tuk,
        dasar_penugasan: payload.dasar_penugasan,
        uraian_tugas: payload.uraian_tugas,
        nama_penandatangan: payload.nama_penandatangan,
        jabatan_penandatangan: payload.jabatan_penandatangan,
        status: payload.status,
        kodeJadwal: payload.kodeJadwal,
        jumlahPeserta: payload.jumlahPeserta,
        asesorEmail: payload.asesorEmail,
        updated_at: serverTimestamp()
      });
    } else {
      await setDoc(ref, {
        ...payload,
        created_at: serverTimestamp(),
        updated_at: serverTimestamp()
      });
    }
    return {
      ...item,
      ...payload
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
};

export const saveBatchSuratTugasToFirestore = async (
  items: SuratTugasAsesor[],
  ownerUid: string
): Promise<SuratTugasAsesor[]> => {
  return Promise.all(items.map((item) => saveSuratTugasToFirestore(item, ownerUid)));
};

export const deleteSuratTugasFromFirestore = async (idSuratTugas: string): Promise<void> => {
  const safeId = sanitizeSafeId(idSuratTugas, idSuratTugas);
  const path = `${SURAT_TUGAS_COLLECTION}/${safeId}`;
  try {
    await deleteDoc(doc(db, SURAT_TUGAS_COLLECTION, safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
};
