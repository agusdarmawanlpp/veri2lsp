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
  APL01Data,
  APL02SubmissionData,
  MAPA01Data,
  MAPA02Data
} from '../types';
import { sanitizeSafeId } from './ia01Firestore';
import { BOOTSTRAPPED_ADMIN_EMAIL } from './masterFirestore';

export const WORKFLOW_COLLECTIONS = {
  APL01: 'apl01_submissions',
  APL02: 'apl02_submissions',
  AK01: 'ak01_agreements',
  MAPA01: 'mapa01_plans',
  MAPA02: 'mapa02_maps'
} as const;

const clampStr = (val: unknown, maxLen: number): string =>
  typeof val === 'string' ? val.trim().slice(0, maxLen) : '';

const clampSignature = (val: unknown): string =>
  typeof val === 'string' && val.length <= 65000 ? val : '';

// ==================== 1. FR.APL.01 ====================

export const buildApl01Payload = (
  item: APL01Data,
  ownerUid: string,
  asesorEmail = ''
) => {
  const id = sanitizeSafeId(item.id, `APL01_${Date.now()}`);
  const asesiId = sanitizeSafeId(item.asesiId || 'ASI_DEFAULT', 'ASI_DEFAULT');

  // Keep lightweight filePreviews so document never breaches Firestore 1MB limit
  const safePreviews: Record<string, Record<string, unknown>> = {};
  let totalPreviewBytes = 0;
  Object.entries(item.filePreviews || {}).forEach(([key, meta]) => {
    if (!meta || typeof meta !== 'object') return;
    const rawUrl = typeof meta.dataUrl === 'string' ? meta.dataUrl : '';
    const keepUrl =
      rawUrl.length <= 90000 && totalPreviewBytes + rawUrl.length <= 300000
        ? rawUrl
        : '';
    if (keepUrl) totalPreviewBytes += keepUrl.length;
    safePreviews[key] = {
      fileName: clampStr(meta.fileName, 200),
      fileSize: Number(meta.fileSize || 0),
      fileType: clampStr(meta.fileType, 100),
      uploadedAt: clampStr(meta.uploadedAt, 32),
      dataUrl: keepUrl
    };
  });

  const safeExtraDocs = (item.dokumenTambahan || []).slice(0, 15).map((d, idx) => {
    const rawUrl = typeof d.dataUrl === 'string' ? d.dataUrl : '';
    const keepUrl =
      rawUrl.length <= 60000 && totalPreviewBytes + rawUrl.length <= 360000
        ? rawUrl
        : '';
    if (keepUrl) totalPreviewBytes += keepUrl.length;
    return {
      id: sanitizeSafeId(d.id, `DOC_${idx + 1}`),
      judul: clampStr(d.judul, 150),
      kategori: clampStr(d.kategori, 80) || 'Dokumen Lainnya',
      fileName: clampStr(d.fileName, 200),
      fileSize: Number(d.fileSize || 0),
      fileType: clampStr(d.fileType, 100),
      dataUrl: keepUrl,
      uploadedAt: clampStr(d.uploadedAt, 32)
    };
  });

  return {
    id,
    noPermohonan: clampStr(item.noPermohonan, 120) || id,
    asesiId,
    namaLengkap: clampStr(item.namaLengkap, 150) || 'Pemohon',
    npmNik: clampStr(item.npmNik, 100),
    tempatTglLahir: clampStr(item.tempatTglLahir, 120),
    jenisKelamin: item.jenisKelamin === 'Perempuan' ? ('Perempuan' as const) : ('Laki-Laki' as const),
    kebangsaan: clampStr(item.kebangsaan, 64) || 'Indonesia',
    alamatRumah: clampStr(item.alamatRumah, 350),
    kodePos: clampStr(item.kodePos, 20),
    noHp: clampStr(item.noHp, 40),
    email: clampStr(item.email, 150),
    kualifikasiPendidikan: clampStr(item.kualifikasiPendidikan, 150),
    namaInstansi: clampStr(item.namaInstansi, 200),
    jabatan: clampStr(item.jabatan, 150),
    telpRumah: clampStr(item.telpRumah, 40),
    telpKantor: clampStr(item.telpKantor, 40),
    alamatKantor: clampStr(item.alamatKantor, 300),
    kodePosKantor: clampStr(item.kodePosKantor, 20),
    faxKantor: clampStr(item.faxKantor, 40),
    emailKantor: clampStr(item.emailKantor, 150),
    skemaId: sanitizeSafeId(item.skemaId || 'SKM-001', 'SKM-001'),
    namaSkema: clampStr(item.namaSkema, 220),
    tujuanAsesmen:
      item.tujuanAsesmen === 'Pengakuan Kompetensi Terkini (PKT)' ||
      item.tujuanAsesmen === 'Rekognisi Pembelajaran Lampau (RPL)' ||
      item.tujuanAsesmen === 'Lainnya'
        ? item.tujuanAsesmen
        : ('Sertifikasi' as const),
    dokumenPersyaratan: {
      ktpKtm: Boolean(item.dokumenPersyaratan?.ktpKtm),
      transkripNilai: Boolean(item.dokumenPersyaratan?.transkripNilai),
      pasFoto: Boolean(item.dokumenPersyaratan?.pasFoto),
      sertifikatPelatihan: Boolean(item.dokumenPersyaratan?.sertifikatPelatihan),
      portofolio: Boolean(item.dokumenPersyaratan?.portofolio)
    },
    fileUrls: {
      ktpKtm: clampStr(item.fileUrls?.ktpKtm, 200),
      transkripNilai: clampStr(item.fileUrls?.transkripNilai, 200),
      pasFoto: clampStr(item.fileUrls?.pasFoto, 200),
      sertifikatPelatihan: clampStr(item.fileUrls?.sertifikatPelatihan, 200),
      portofolio: clampStr(item.fileUrls?.portofolio, 200)
    },
    filePreviews: safePreviews,
    dokumenTambahan: safeExtraDocs,
    validasiDokumen: item.validasiDokumen || {},
    validasiDokumenTambahan: item.validasiDokumenTambahan || {},
    diteruskanKeAsesor: Boolean(item.diteruskanKeAsesor),
    asesorTujuanId: clampStr(item.asesorTujuanId, 128),
    asesorTujuanNama: clampStr(item.asesorTujuanNama, 150),
    asesorEmail: clampStr(item.asesorEmail || asesorEmail, 150),
    tanggalValidasiAdmin: clampStr(item.tanggalValidasiAdmin, 32),
    tanggalDiteruskan: clampStr(item.tanggalDiteruskan, 32),
    validatedBy: clampStr(item.validatedBy, 150),
    rekomendasiAsesor:
      item.rekomendasiAsesor === 'Diterima / Lanjut ke APL-02' ||
      item.rekomendasiAsesor === 'Tidak Memenuhi Syarat' ||
      item.rekomendasiAsesor === 'Menunggu Review'
        ? item.rekomendasiAsesor
        : '',
    catatanRekomendasiAsesor: clampStr(item.catatanRekomendasiAsesor, 2000),
    tandaTanganAsesor: clampSignature(item.tandaTanganAsesor),
    tanggalReviewAsesor: clampStr(item.tanggalReviewAsesor, 32),
    direviewOlehAsesor: clampStr(item.direviewOlehAsesor, 150),
    lanjutKeApl02: Boolean(item.lanjutKeApl02),
    tandaTanganAsesi: clampSignature(item.tandaTanganAsesi),
    statusVerifikasi:
      item.statusVerifikasi === 'Diterima' || item.statusVerifikasi === 'Ditolak'
        ? item.statusVerifikasi
        : ('Pending' as const),
    catatanVerifikator: clampStr(item.catatanVerifikator, 2000),
    tanggalPermohonan: clampStr(item.tanggalPermohonan, 32) || new Date().toISOString().slice(0, 10),
    ownerUid: sanitizeSafeId(item.ownerUid || ownerUid, ownerUid)
  };
};

const mapDocToApl01 = (docId: string, d: Record<string, unknown>): APL01Data => ({
  id: String(d.id || docId),
  noPermohonan: String(d.noPermohonan || ''),
  asesiId: String(d.asesiId || ''),
  namaLengkap: String(d.namaLengkap || ''),
  npmNik: String(d.npmNik || ''),
  tempatTglLahir: String(d.tempatTglLahir || ''),
  jenisKelamin: d.jenisKelamin === 'Perempuan' ? 'Perempuan' : 'Laki-Laki',
  kebangsaan: String(d.kebangsaan || 'Indonesia'),
  alamatRumah: String(d.alamatRumah || ''),
  kodePos: String(d.kodePos || ''),
  noHp: String(d.noHp || ''),
  email: String(d.email || ''),
  kualifikasiPendidikan: String(d.kualifikasiPendidikan || ''),
  namaInstansi: String(d.namaInstansi || ''),
  jabatan: String(d.jabatan || ''),
  telpRumah: typeof d.telpRumah === 'string' && d.telpRumah ? d.telpRumah : undefined,
  telpKantor: typeof d.telpKantor === 'string' && d.telpKantor ? d.telpKantor : undefined,
  alamatKantor: typeof d.alamatKantor === 'string' && d.alamatKantor ? d.alamatKantor : undefined,
  kodePosKantor:
    typeof d.kodePosKantor === 'string' && d.kodePosKantor ? d.kodePosKantor : undefined,
  faxKantor: typeof d.faxKantor === 'string' && d.faxKantor ? d.faxKantor : undefined,
  emailKantor: typeof d.emailKantor === 'string' && d.emailKantor ? d.emailKantor : undefined,
  skemaId: String(d.skemaId || 'SKM-001'),
  namaSkema: String(d.namaSkema || ''),
  tujuanAsesmen:
    d.tujuanAsesmen === 'Pengakuan Kompetensi Terkini (PKT)' ||
    d.tujuanAsesmen === 'Rekognisi Pembelajaran Lampau (RPL)' ||
    d.tujuanAsesmen === 'Lainnya'
      ? d.tujuanAsesmen
      : 'Sertifikasi',
  dokumenPersyaratan: (d.dokumenPersyaratan as APL01Data['dokumenPersyaratan']) || {
    ktpKtm: false,
    transkripNilai: false,
    pasFoto: false,
    sertifikatPelatihan: false,
    portofolio: false
  },
  fileUrls: (d.fileUrls as APL01Data['fileUrls']) || {},
  filePreviews: (d.filePreviews as APL01Data['filePreviews']) || {},
  dokumenTambahan: Array.isArray(d.dokumenTambahan)
    ? (d.dokumenTambahan as APL01Data['dokumenTambahan'])
    : [],
  validasiDokumen: (d.validasiDokumen as APL01Data['validasiDokumen']) || {},
  validasiDokumenTambahan:
    (d.validasiDokumenTambahan as APL01Data['validasiDokumenTambahan']) || {},
  diteruskanKeAsesor: Boolean(d.diteruskanKeAsesor),
  asesorTujuanId:
    typeof d.asesorTujuanId === 'string' && d.asesorTujuanId ? d.asesorTujuanId : undefined,
  asesorTujuanNama:
    typeof d.asesorTujuanNama === 'string' && d.asesorTujuanNama ? d.asesorTujuanNama : undefined,
  asesorEmail: typeof d.asesorEmail === 'string' && d.asesorEmail ? d.asesorEmail : undefined,
  tanggalValidasiAdmin:
    typeof d.tanggalValidasiAdmin === 'string' && d.tanggalValidasiAdmin
      ? d.tanggalValidasiAdmin
      : undefined,
  tanggalDiteruskan:
    typeof d.tanggalDiteruskan === 'string' && d.tanggalDiteruskan ? d.tanggalDiteruskan : undefined,
  validatedBy: typeof d.validatedBy === 'string' && d.validatedBy ? d.validatedBy : undefined,
  rekomendasiAsesor:
    d.rekomendasiAsesor === 'Diterima / Lanjut ke APL-02' ||
    d.rekomendasiAsesor === 'Tidak Memenuhi Syarat' ||
    d.rekomendasiAsesor === 'Menunggu Review'
      ? d.rekomendasiAsesor
      : undefined,
  catatanRekomendasiAsesor:
    typeof d.catatanRekomendasiAsesor === 'string' && d.catatanRekomendasiAsesor
      ? d.catatanRekomendasiAsesor
      : undefined,
  tandaTanganAsesor:
    typeof d.tandaTanganAsesor === 'string' && d.tandaTanganAsesor
      ? d.tandaTanganAsesor
      : undefined,
  tanggalReviewAsesor:
    typeof d.tanggalReviewAsesor === 'string' && d.tanggalReviewAsesor
      ? d.tanggalReviewAsesor
      : undefined,
  direviewOlehAsesor:
    typeof d.direviewOlehAsesor === 'string' && d.direviewOlehAsesor
      ? d.direviewOlehAsesor
      : undefined,
  lanjutKeApl02: Boolean(d.lanjutKeApl02),
  tandaTanganAsesi:
    typeof d.tandaTanganAsesi === 'string' && d.tandaTanganAsesi ? d.tandaTanganAsesi : undefined,
  statusVerifikasi:
    d.statusVerifikasi === 'Diterima' || d.statusVerifikasi === 'Ditolak'
      ? d.statusVerifikasi
      : 'Pending',
  catatanVerifikator:
    typeof d.catatanVerifikator === 'string' && d.catatanVerifikator
      ? d.catatanVerifikator
      : undefined,
  tanggalPermohonan: String(d.tanggalPermohonan || ''),
  ownerUid: typeof d.ownerUid === 'string' ? d.ownerUid : undefined
});

export const subscribeApl01Submissions = (
  uid: string,
  userEmail: string | null | undefined,
  onData: (items: APL01Data[]) => void,
  onError?: (err: Error) => void
): (() => void) => {
  const colRef = collection(db, WORKFLOW_COLLECTIONS.APL01);
  if (userEmail === BOOTSTRAPPED_ADMIN_EMAIL) {
    return onSnapshot(
      query(colRef),
      (snap) => onData(snap.docs.map((s) => mapDocToApl01(s.id, s.data() as Record<string, unknown>))),
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, WORKFLOW_COLLECTIONS.APL01);
        } catch (e) {
          if (onError && e instanceof Error) onError(e);
        }
      }
    );
  }
  return subscribeMultiScoped(colRef, WORKFLOW_COLLECTIONS.APL01, uid, userEmail, mapDocToApl01, onData, onError, ['email', 'asesorEmail']);
};

export const saveApl01SubmissionToFirestore = async (
  item: APL01Data,
  authUid: string,
  existsInFirestore: boolean,
  asesorEmail = ''
): Promise<void> => {
  const payload = buildApl01Payload(item, authUid, asesorEmail);
  const path = `${WORKFLOW_COLLECTIONS.APL01}/${payload.id}`;
  const ref = doc(db, WORKFLOW_COLLECTIONS.APL01, payload.id);
  if (existsInFirestore) {
    try {
      const { id: _id, ownerUid: _owner, ...mutable } = payload;
      await updateDoc(ref, { ...mutable, updatedAt: serverTimestamp() });
      return;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (!msg.includes('No document to update') && !msg.includes('not-found')) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    }
  }
  try {
    await setDoc(ref, { ...payload, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
};

export const deleteApl01SubmissionFromFirestore = async (id: string): Promise<void> => {
  const safeId = sanitizeSafeId(id, id);
  const path = `${WORKFLOW_COLLECTIONS.APL01}/${safeId}`;
  try {
    await deleteDoc(doc(db, WORKFLOW_COLLECTIONS.APL01, safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
};

// ==================== 2. FR.APL.02 ====================

export const buildApl02Payload = (item: APL02SubmissionData, ownerUid: string) => {
  const id = sanitizeSafeId(item.id || `APL02_${item.asesiId}`, `APL02_${Date.now()}`);
  const safeAssessments: Record<string, { elemenId: string; penilaian: string; buktiRelevan: string }> = {};
  Object.entries(item.assessments || {})
    .slice(0, 120)
    .forEach(([key, val]) => {
      if (!val || typeof val !== 'object') return;
      safeAssessments[sanitizeSafeId(key, key)] = {
        elemenId: sanitizeSafeId(val.elemenId || key, key),
        penilaian: val.penilaian === 'K' || val.penilaian === 'BK' ? val.penilaian : '',
        buktiRelevan: clampStr(val.buktiRelevan, 300)
      };
    });

  return {
    id,
    apl01Id: sanitizeSafeId(item.apl01Id || 'APL01_DEFAULT', 'APL01_DEFAULT'),
    asesiId: sanitizeSafeId(item.asesiId || 'ASI_DEFAULT', 'ASI_DEFAULT'),
    namaAsesi: clampStr(item.namaAsesi, 150) || 'Asesi',
    asesiEmail: clampStr(item.asesiEmail, 150),
    skemaId: sanitizeSafeId(item.skemaId || 'SKM-001', 'SKM-001'),
    namaSkema: clampStr(item.namaSkema, 220),
    asesorNama: clampStr(item.asesorNama, 150),
    asesorEmail: clampStr(item.asesorEmail, 150),
    assessments: safeAssessments,
    tandaTanganAsesi: clampSignature(item.tandaTanganAsesi),
    status:
      item.status === 'Dikirim ke Asesor' || item.status === 'Terverifikasi'
        ? item.status
        : ('Draft' as const),
    tanggalSubmit: clampStr(item.tanggalSubmit, 32) || new Date().toISOString().slice(0, 10),
    ownerUid: sanitizeSafeId(item.ownerUid || ownerUid, ownerUid)
  };
};

const mapDocToApl02 = (docId: string, d: Record<string, unknown>): APL02SubmissionData => ({
  id: String(d.id || docId),
  apl01Id: String(d.apl01Id || ''),
  asesiId: String(d.asesiId || ''),
  namaAsesi: String(d.namaAsesi || ''),
  asesiEmail: typeof d.asesiEmail === 'string' ? d.asesiEmail : undefined,
  skemaId: String(d.skemaId || ''),
  namaSkema: String(d.namaSkema || ''),
  asesorNama: typeof d.asesorNama === 'string' ? d.asesorNama : undefined,
  asesorEmail: typeof d.asesorEmail === 'string' ? d.asesorEmail : undefined,
  assessments: (d.assessments as APL02SubmissionData['assessments']) || {},
  tandaTanganAsesi: typeof d.tandaTanganAsesi === 'string' ? d.tandaTanganAsesi : '',
  status:
    d.status === 'Dikirim ke Asesor' || d.status === 'Terverifikasi' ? d.status : 'Draft',
  tanggalSubmit: String(d.tanggalSubmit || ''),
  ownerUid: typeof d.ownerUid === 'string' ? d.ownerUid : undefined
});

export const subscribeApl02Submissions = (
  uid: string,
  userEmail: string | null | undefined,
  onData: (items: APL02SubmissionData[]) => void,
  onError?: (err: Error) => void
): (() => void) => {
  const colRef = collection(db, WORKFLOW_COLLECTIONS.APL02);
  if (userEmail === BOOTSTRAPPED_ADMIN_EMAIL) {
    return onSnapshot(
      query(colRef),
      (snap) => onData(snap.docs.map((s) => mapDocToApl02(s.id, s.data() as Record<string, unknown>))),
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, WORKFLOW_COLLECTIONS.APL02);
        } catch (e) {
          if (onError && e instanceof Error) onError(e);
        }
      }
    );
  }
  return subscribeMultiScoped(colRef, WORKFLOW_COLLECTIONS.APL02, uid, userEmail, mapDocToApl02, onData, onError, ['asesiEmail', 'asesorEmail']);
};

export const saveApl02ToFirestore = async (
  item: APL02SubmissionData,
  authUid: string,
  existsInFirestore: boolean
): Promise<APL02SubmissionData> => {
  const payload = buildApl02Payload(item, authUid);
  const path = `${WORKFLOW_COLLECTIONS.APL02}/${payload.id}`;
  const ref = doc(db, WORKFLOW_COLLECTIONS.APL02, payload.id);
  if (existsInFirestore) {
    try {
      const { id: _id, ownerUid: _owner, ...mutable } = payload;
      await updateDoc(ref, { ...mutable, updatedAt: serverTimestamp() });
      return { ...item, id: payload.id, ownerUid: payload.ownerUid };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (!msg.includes('No document to update') && !msg.includes('not-found')) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    }
  }
  try {
    await setDoc(ref, { ...payload, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
  return { ...item, id: payload.id, ownerUid: payload.ownerUid };
};

export const deleteApl02FromFirestore = async (id: string): Promise<void> => {
  const safeId = sanitizeSafeId(id, id);
  const path = `${WORKFLOW_COLLECTIONS.APL02}/${safeId}`;
  try {
    await deleteDoc(doc(db, WORKFLOW_COLLECTIONS.APL02, safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
};

// ==================== 3. FR.AK.01 ====================

export const buildAk01Payload = (item: AK01Data, authUid: string) => {
  const id = sanitizeSafeId(item.id || `AK01_${item.asesiId}`, `AK01_${Date.now()}`);
  const hasAsesi = Boolean(item.tandaTanganAsesi);
  const hasAsesor = Boolean(item.tandaTanganAsesor);
  const computedStatus: AK01Data['status'] =
    hasAsesi && hasAsesor
      ? 'Tersertifikasi'
      : hasAsesi
        ? 'Ditandatangani Asesi'
        : hasAsesor
          ? 'Ditandatangani Asesor'
          : 'Draft';

  return {
    id,
    asesiId: sanitizeSafeId(item.asesiId || 'default', 'default'),
    apl01Id: clampStr(item.apl01Id, 128),
    skemaId: clampStr(item.skemaId, 128),
    kodeSkema: clampStr(item.kodeSkema, 64),
    judulSkema: clampStr(item.judulSkema, 220) || 'Skema Sertifikasi',
    namaTuk: clampStr(item.namaTuk, 200),
    jenisTuk:
      item.jenisTuk === 'Tempat Kerja' || item.jenisTuk === 'Mandiri'
        ? item.jenisTuk
        : ('Sewaktu' as const),
    namaAsesor: clampStr(item.namaAsesor, 150) || 'Asesor Kompetensi',
    asesorEmail: clampStr(item.asesorEmail, 150),
    namaAsesi: clampStr(item.namaAsesi, 150) || 'Asesi',
    asesiEmail: clampStr(item.asesiEmail, 150),
    buktiYangAkanDikumpulkan: (item.buktiYangAkanDikumpulkan || [])
      .map((b) => clampStr(b, 150))
      .filter(Boolean)
      .slice(0, 20),
    buktiLainnya: clampStr(item.buktiLainnya, 300),
    hariTanggal: clampStr(item.hariTanggal, 32),
    waktu: clampStr(item.waktu, 64),
    tempatTUK: clampStr(item.tempatTUK, 200),
    pernyataanAsesiDisetujui: Boolean(item.pernyataanAsesiDisetujui),
    pernyataanAsesorDisetujui: Boolean(item.pernyataanAsesorDisetujui),
    tandaTanganAsesi: clampSignature(item.tandaTanganAsesi),
    tanggalTandaTanganAsesi: clampStr(item.tanggalTandaTanganAsesi, 32),
    tandaTanganAsesor: clampSignature(item.tandaTanganAsesor),
    tanggalTandaTanganAsesor: clampStr(item.tanggalTandaTanganAsesor, 32),
    catatanTambahan: clampStr(item.catatanTambahan, 1000),
    status: computedStatus,
    ownerUid: sanitizeSafeId(item.ownerUid || authUid, authUid),
    asesiUid: clampStr(item.asesiUid, 128),
    asesorUid: clampStr(item.asesorUid, 128)
  };
};

const mapDocToAk01 = (docId: string, d: Record<string, unknown>): AK01Data => ({
  id: String(d.id || docId),
  asesiId: String(d.asesiId || 'default'),
  apl01Id: typeof d.apl01Id === 'string' && d.apl01Id ? d.apl01Id : undefined,
  skemaId: typeof d.skemaId === 'string' && d.skemaId ? d.skemaId : undefined,
  kodeSkema: typeof d.kodeSkema === 'string' && d.kodeSkema ? d.kodeSkema : undefined,
  judulSkema: String(d.judulSkema || ''),
  namaTuk: String(d.namaTuk || ''),
  jenisTuk:
    d.jenisTuk === 'Tempat Kerja' || d.jenisTuk === 'Mandiri' ? d.jenisTuk : 'Sewaktu',
  namaAsesor: String(d.namaAsesor || ''),
  asesorEmail: typeof d.asesorEmail === 'string' ? d.asesorEmail : undefined,
  namaAsesi: String(d.namaAsesi || ''),
  asesiEmail: typeof d.asesiEmail === 'string' ? d.asesiEmail : undefined,
  buktiYangAkanDikumpulkan: Array.isArray(d.buktiYangAkanDikumpulkan)
    ? d.buktiYangAkanDikumpulkan.filter((x): x is string => typeof x === 'string')
    : [],
  buktiLainnya: typeof d.buktiLainnya === 'string' ? d.buktiLainnya : '',
  hariTanggal: String(d.hariTanggal || ''),
  waktu: String(d.waktu || ''),
  tempatTUK: String(d.tempatTUK || ''),
  pernyataanAsesiDisetujui: Boolean(d.pernyataanAsesiDisetujui),
  pernyataanAsesorDisetujui: Boolean(d.pernyataanAsesorDisetujui),
  tandaTanganAsesi: typeof d.tandaTanganAsesi === 'string' ? d.tandaTanganAsesi : '',
  tanggalTandaTanganAsesi:
    typeof d.tanggalTandaTanganAsesi === 'string' ? d.tanggalTandaTanganAsesi : '',
  tandaTanganAsesor: typeof d.tandaTanganAsesor === 'string' ? d.tandaTanganAsesor : '',
  tanggalTandaTanganAsesor:
    typeof d.tanggalTandaTanganAsesor === 'string' ? d.tanggalTandaTanganAsesor : '',
  catatanTambahan: typeof d.catatanTambahan === 'string' ? d.catatanTambahan : '',
  status:
    d.status === 'Tersertifikasi' ||
    d.status === 'Ditandatangani Asesi' ||
    d.status === 'Ditandatangani Asesor'
      ? d.status
      : 'Draft',
  ownerUid: typeof d.ownerUid === 'string' ? d.ownerUid : undefined,
  asesiUid: typeof d.asesiUid === 'string' ? d.asesiUid : undefined,
  asesorUid: typeof d.asesorUid === 'string' ? d.asesorUid : undefined
});

export const subscribeAk01Agreements = (
  uid: string,
  userEmail: string | null | undefined,
  onData: (items: AK01Data[]) => void,
  onError?: (err: Error) => void
): (() => void) => {
  const colRef = collection(db, WORKFLOW_COLLECTIONS.AK01);
  if (userEmail === BOOTSTRAPPED_ADMIN_EMAIL) {
    return onSnapshot(
      query(colRef),
      (snap) => onData(snap.docs.map((s) => mapDocToAk01(s.id, s.data() as Record<string, unknown>))),
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, WORKFLOW_COLLECTIONS.AK01);
        } catch (e) {
          if (onError && e instanceof Error) onError(e);
        }
      }
    );
  }
  return subscribeMultiScoped(colRef, WORKFLOW_COLLECTIONS.AK01, uid, userEmail, mapDocToAk01, onData, onError, ['asesiEmail', 'asesorEmail']);
};

export const saveAk01ToFirestore = async (
  item: AK01Data,
  authUid: string,
  existsInFirestore: boolean
): Promise<AK01Data> => {
  const payload = buildAk01Payload(item, authUid);
  const path = `${WORKFLOW_COLLECTIONS.AK01}/${payload.id}`;
  const ref = doc(db, WORKFLOW_COLLECTIONS.AK01, payload.id);
  if (existsInFirestore) {
    try {
      const { id: _id, ownerUid: _owner, ...mutable } = payload;
      await updateDoc(ref, { ...mutable, updatedAt: serverTimestamp() });
      return { ...item, ...payload };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (!msg.includes('No document to update') && !msg.includes('not-found')) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    }
  }
  try {
    await setDoc(ref, { ...payload, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
  return { ...item, ...payload };
};

export const deleteAk01FromFirestore = async (id: string): Promise<void> => {
  const safeId = sanitizeSafeId(id, id);
  const path = `${WORKFLOW_COLLECTIONS.AK01}/${safeId}`;
  try {
    await deleteDoc(doc(db, WORKFLOW_COLLECTIONS.AK01, safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
};

// ==================== 4. FR.MAPA.01 ====================

export const buildMapa01Payload = (item: MAPA01Data, authUid: string) => {
  const id = sanitizeSafeId(item.id || `MAPA01_${item.asesiId || 'default'}`, `MAPA01_${Date.now()}`);
  return {
    id,
    asesiId: clampStr(item.asesiId, 128),
    apl01Id: clampStr(item.apl01Id, 128),
    skemaId: clampStr(item.skemaId, 128),
    kodeSkema: clampStr(item.kodeSkema, 64),
    asesiName: clampStr(item.asesiName, 150) || 'Asesi',
    asesiEmail: clampStr(item.asesiEmail, 150),
    asesorName: clampStr(item.asesorName, 150) || 'Asesor Kompetensi',
    asesorEmail: clampStr(item.asesorEmail, 150),
    skemaName: clampStr(item.skemaName, 220),
    pendekatanAsesmen: clampStr(item.pendekatanAsesmen, 300),
    metodeAsesmen: (item.metodeAsesmen || []).map((m) => clampStr(m, 150)).filter(Boolean).slice(0, 20),
    perangkatAsesmen: (item.perangkatAsesmen || []).map((p) => clampStr(p, 150)).filter(Boolean).slice(0, 20),
    tujuanAsesmen: clampStr(item.tujuanAsesmen, 200),
    lokasiAsesmen: clampStr(item.lokasiAsesmen, 200),
    tanggalAsesmen: clampStr(item.tanggalAsesmen, 32),
    catatanAsesor: clampStr(item.catatanAsesor, 2000),
    status: item.status === 'Disetujui' ? ('Disetujui' as const) : ('Draft' as const),
    lingkunganAsesmen:
      item.lingkunganAsesmen === 'Tempat kerja nyata'
        ? ('Tempat kerja nyata' as const)
        : ('Tempat kerja simulasi' as const),
    peluangBukti: item.peluangBukti === 'Terbatas' ? ('Terbatas' as const) : ('Tersedia' as const),
    hubunganStandar: (item.hubunganStandar || []).map((s) => clampStr(s, 150)).filter(Boolean).slice(0, 15),
    pelaksanaAsesmen: (item.pelaksanaAsesmen || []).map((s) => clampStr(s, 150)).filter(Boolean).slice(0, 15),
    konfirmasiRelevan: (item.konfirmasiRelevan || []).map((s) => clampStr(s, 150)).filter(Boolean).slice(0, 15),
    standarIndustri: (item.standarIndustri || []).map((s) => clampStr(s, 150)).filter(Boolean).slice(0, 15),
    modifikasiDetail: {
      karakteristikKandidat: clampStr(item.modifikasiDetail?.karakteristikKandidat, 32) || 'Tidak Ada',
      catatanKarakteristik: clampStr(item.modifikasiDetail?.catatanKarakteristik, 400),
      kebutuhanKontekstualisasi:
        clampStr(item.modifikasiDetail?.kebutuhanKontekstualisasi, 32) || 'Tidak Ada',
      catatanKontekstualisasi: clampStr(item.modifikasiDetail?.catatanKontekstualisasi, 400),
      saranPelatihan: clampStr(item.modifikasiDetail?.saranPelatihan, 32) || 'Tidak Ada',
      catatanSaran: clampStr(item.modifikasiDetail?.catatanSaran, 400),
      penyesuaianPerangkat: clampStr(item.modifikasiDetail?.penyesuaianPerangkat, 32) || 'Tidak Ada',
      catatanPenyesuaian: clampStr(item.modifikasiDetail?.catatanPenyesuaian, 400),
      peluangTerintegrasi: clampStr(item.modifikasiDetail?.peluangTerintegrasi, 32) || 'Tidak Ada',
      catatanIntegrasi: clampStr(item.modifikasiDetail?.catatanIntegrasi, 400)
    },
    penyusunNama: clampStr(item.penyusunNama, 150),
    penyusunMet: clampStr(item.penyusunMet, 80),
    validatorNama: clampStr(item.validatorNama, 150),
    validatorMet: clampStr(item.validatorMet, 80),
    tanggalDisusun: clampStr(item.tanggalDisusun, 32),
    ownerUid: sanitizeSafeId(item.ownerUid || authUid, authUid)
  };
};

const mapDocToMapa01 = (docId: string, d: Record<string, unknown>): MAPA01Data => ({
  id: String(d.id || docId),
  asesiId: typeof d.asesiId === 'string' && d.asesiId ? d.asesiId : undefined,
  apl01Id: typeof d.apl01Id === 'string' && d.apl01Id ? d.apl01Id : undefined,
  skemaId: typeof d.skemaId === 'string' && d.skemaId ? d.skemaId : undefined,
  kodeSkema: typeof d.kodeSkema === 'string' && d.kodeSkema ? d.kodeSkema : undefined,
  asesiName: String(d.asesiName || ''),
  asesiEmail: typeof d.asesiEmail === 'string' ? d.asesiEmail : undefined,
  asesorName: String(d.asesorName || ''),
  asesorEmail: typeof d.asesorEmail === 'string' ? d.asesorEmail : undefined,
  skemaName: String(d.skemaName || ''),
  pendekatanAsesmen: String(d.pendekatanAsesmen || ''),
  metodeAsesmen: Array.isArray(d.metodeAsesmen)
    ? d.metodeAsesmen.filter((x): x is string => typeof x === 'string')
    : [],
  perangkatAsesmen: Array.isArray(d.perangkatAsesmen)
    ? d.perangkatAsesmen.filter((x): x is string => typeof x === 'string')
    : [],
  tujuanAsesmen: String(d.tujuanAsesmen || ''),
  lokasiAsesmen: String(d.lokasiAsesmen || ''),
  tanggalAsesmen: String(d.tanggalAsesmen || ''),
  catatanAsesor: String(d.catatanAsesor || ''),
  status: d.status === 'Disetujui' ? 'Disetujui' : 'Draft',
  lingkunganAsesmen:
    d.lingkunganAsesmen === 'Tempat kerja nyata'
      ? 'Tempat kerja nyata'
      : 'Tempat kerja simulasi',
  peluangBukti: d.peluangBukti === 'Terbatas' ? 'Terbatas' : 'Tersedia',
  hubunganStandar: Array.isArray(d.hubunganStandar)
    ? d.hubunganStandar.filter((x): x is string => typeof x === 'string')
    : [],
  pelaksanaAsesmen: Array.isArray(d.pelaksanaAsesmen)
    ? d.pelaksanaAsesmen.filter((x): x is string => typeof x === 'string')
    : [],
  konfirmasiRelevan: Array.isArray(d.konfirmasiRelevan)
    ? d.konfirmasiRelevan.filter((x): x is string => typeof x === 'string')
    : [],
  standarIndustri: Array.isArray(d.standarIndustri)
    ? d.standarIndustri.filter((x): x is string => typeof x === 'string')
    : [],
  modifikasiDetail: (d.modifikasiDetail as MAPA01Data['modifikasiDetail']) || undefined,
  penyusunNama: typeof d.penyusunNama === 'string' ? d.penyusunNama : undefined,
  penyusunMet: typeof d.penyusunMet === 'string' ? d.penyusunMet : undefined,
  validatorNama: typeof d.validatorNama === 'string' ? d.validatorNama : undefined,
  validatorMet: typeof d.validatorMet === 'string' ? d.validatorMet : undefined,
  tanggalDisusun: typeof d.tanggalDisusun === 'string' ? d.tanggalDisusun : undefined,
  ownerUid: typeof d.ownerUid === 'string' ? d.ownerUid : undefined
});

export const subscribeMapa01Plans = (
  uid: string,
  userEmail: string | null | undefined,
  onData: (items: MAPA01Data[]) => void,
  onError?: (err: Error) => void
): (() => void) => {
  const colRef = collection(db, WORKFLOW_COLLECTIONS.MAPA01);
  if (userEmail === BOOTSTRAPPED_ADMIN_EMAIL) {
    return onSnapshot(
      query(colRef),
      (snap) => onData(snap.docs.map((s) => mapDocToMapa01(s.id, s.data() as Record<string, unknown>))),
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, WORKFLOW_COLLECTIONS.MAPA01);
        } catch (e) {
          if (onError && e instanceof Error) onError(e);
        }
      }
    );
  }
  return subscribeMultiScoped(colRef, WORKFLOW_COLLECTIONS.MAPA01, uid, userEmail, mapDocToMapa01, onData, onError, ['asesiEmail', 'asesorEmail']);
};

export const saveMapa01ToFirestore = async (
  item: MAPA01Data,
  authUid: string,
  existsInFirestore: boolean
): Promise<MAPA01Data> => {
  const payload = buildMapa01Payload(item, authUid);
  const path = `${WORKFLOW_COLLECTIONS.MAPA01}/${payload.id}`;
  const ref = doc(db, WORKFLOW_COLLECTIONS.MAPA01, payload.id);
  if (existsInFirestore) {
    try {
      const { id: _id, ownerUid: _owner, ...mutable } = payload;
      await updateDoc(ref, { ...mutable, updatedAt: serverTimestamp() });
      return { ...item, id: payload.id, ownerUid: payload.ownerUid };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (!msg.includes('No document to update') && !msg.includes('not-found')) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    }
  }
  try {
    await setDoc(ref, { ...payload, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
  return { ...item, id: payload.id, ownerUid: payload.ownerUid };
};

export const deleteMapa01FromFirestore = async (id: string): Promise<void> => {
  const safeId = sanitizeSafeId(id, id);
  const path = `${WORKFLOW_COLLECTIONS.MAPA01}/${safeId}`;
  try {
    await deleteDoc(doc(db, WORKFLOW_COLLECTIONS.MAPA01, safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
};

// ==================== 5. FR.MAPA.02 ====================

export const buildMapa02Payload = (item: MAPA02Data, authUid: string) => {
  const id = sanitizeSafeId(item.id || `MAPA02_${Date.now()}`, `MAPA02_${Date.now()}`);
  const units = (item.units || []).slice(0, 40).map((u, uIdx) => ({
    kodeUnit: clampStr(u.kodeUnit, 64) || `UNIT-${uIdx + 1}`,
    judulUnit: clampStr(u.judulUnit, 220) || `Unit ${uIdx + 1}`,
    mukList: (u.mukList || []).slice(0, 30).map((m, mIdx) => ({
      kodeMUK: clampStr(m.kodeMUK, 64) || `MUK-${mIdx + 1}`,
      deskripsi: clampStr(m.deskripsi, 400),
      status: m.status === 'BK' ? ('BK' as const) : ('K' as const)
    }))
  }));

  return {
    id,
    skemaId: clampStr(item.skemaId, 128),
    asesiId: clampStr(item.asesiId, 128),
    asesiName: clampStr(item.asesiName, 150),
    asesiEmail: clampStr(item.asesiEmail, 150),
    asesorName: clampStr(item.asesorName, 150),
    asesorEmail: clampStr(item.asesorEmail, 150),
    skemaName: clampStr(item.skemaName, 220) || 'Skema Sertifikasi',
    kelompokKerja: clampStr(item.kelompokKerja, 220),
    units,
    rekomendasi: item.rekomendasi === 'BK' ? ('BK' as const) : ('K' as const),
    catatan: clampStr(item.catatan, 2000),
    ownerUid: sanitizeSafeId(item.ownerUid || authUid, authUid)
  };
};

const mapDocToMapa02 = (docId: string, d: Record<string, unknown>): MAPA02Data => ({
  id: String(d.id || docId),
  skemaId: typeof d.skemaId === 'string' && d.skemaId ? d.skemaId : undefined,
  asesiId: typeof d.asesiId === 'string' && d.asesiId ? d.asesiId : undefined,
  asesiName: typeof d.asesiName === 'string' && d.asesiName ? d.asesiName : undefined,
  asesiEmail: typeof d.asesiEmail === 'string' ? d.asesiEmail : undefined,
  asesorName: typeof d.asesorName === 'string' && d.asesorName ? d.asesorName : undefined,
  asesorEmail: typeof d.asesorEmail === 'string' ? d.asesorEmail : undefined,
  skemaName: String(d.skemaName || ''),
  kelompokKerja: String(d.kelompokKerja || ''),
  units: Array.isArray(d.units) ? (d.units as MAPA02Data['units']) : [],
  rekomendasi: d.rekomendasi === 'BK' ? 'BK' : 'K',
  catatan: String(d.catatan || ''),
  ownerUid: typeof d.ownerUid === 'string' ? d.ownerUid : undefined
});

export const subscribeMapa02Maps = (
  uid: string,
  userEmail: string | null | undefined,
  onData: (items: MAPA02Data[]) => void,
  onError?: (err: Error) => void
): (() => void) => {
  const colRef = collection(db, WORKFLOW_COLLECTIONS.MAPA02);
  if (userEmail === BOOTSTRAPPED_ADMIN_EMAIL) {
    return onSnapshot(
      query(colRef),
      (snap) => onData(snap.docs.map((s) => mapDocToMapa02(s.id, s.data() as Record<string, unknown>))),
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, WORKFLOW_COLLECTIONS.MAPA02);
        } catch (e) {
          if (onError && e instanceof Error) onError(e);
        }
      }
    );
  }
  return subscribeMultiScoped(colRef, WORKFLOW_COLLECTIONS.MAPA02, uid, userEmail, mapDocToMapa02, onData, onError, ['asesiEmail', 'asesorEmail']);
};

export const saveMapa02ToFirestore = async (
  item: MAPA02Data,
  authUid: string,
  existsInFirestore: boolean
): Promise<MAPA02Data> => {
  const payload = buildMapa02Payload(item, authUid);
  const path = `${WORKFLOW_COLLECTIONS.MAPA02}/${payload.id}`;
  const ref = doc(db, WORKFLOW_COLLECTIONS.MAPA02, payload.id);
  if (existsInFirestore) {
    try {
      const { id: _id, ownerUid: _owner, ...mutable } = payload;
      await updateDoc(ref, { ...mutable, updatedAt: serverTimestamp() });
      return { ...item, id: payload.id, ownerUid: payload.ownerUid };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (!msg.includes('No document to update') && !msg.includes('not-found')) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    }
  }
  try {
    await setDoc(ref, { ...payload, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
  return { ...item, id: payload.id, ownerUid: payload.ownerUid };
};

export const deleteMapa02FromFirestore = async (id: string): Promise<void> => {
  const safeId = sanitizeSafeId(id, id);
  const path = `${WORKFLOW_COLLECTIONS.MAPA02}/${safeId}`;
  try {
    await deleteDoc(doc(db, WORKFLOW_COLLECTIONS.MAPA02, safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
};

// ---------------- SHARED SCOPED SUBSCRIPTION HELPER ----------------

function subscribeMultiScoped<T>(
  colRef: ReturnType<typeof collection>,
  collectionName: string,
  uid: string,
  userEmail: string | null | undefined,
  mapper: (id: string, data: Record<string, unknown>) => T,
  onData: (items: T[]) => void,
  onError: ((err: Error) => void) | undefined,
  emailFields: string[]
): () => void {
  const buckets: Record<string, Record<string, T>> = { owner: {} };
  emailFields.forEach((f) => {
    buckets[f] = {};
  });

  const emit = () => {
    const merged: Record<string, T> = {};
    Object.values(buckets).forEach((b) => Object.assign(merged, b));
    onData(Object.values(merged));
  };

  const handleErr = (error: unknown) => {
    try {
      handleFirestoreError(error, OperationType.LIST, collectionName);
    } catch (e) {
      if (onError && e instanceof Error) onError(e);
    }
  };

  const unsubs: (() => void)[] = [
    onSnapshot(
      query(colRef, where('ownerUid', '==', uid)),
      (snap) => {
        const next: Record<string, T> = {};
        snap.docs.forEach((s) => {
          next[s.id] = mapper(s.id, s.data() as Record<string, unknown>);
        });
        buckets.owner = next;
        emit();
      },
      handleErr
    )
  ];

  if (userEmail) {
    emailFields.forEach((field) => {
      unsubs.push(
        onSnapshot(
          query(colRef, where(field, '==', userEmail)),
          (snap) => {
            const next: Record<string, T> = {};
            snap.docs.forEach((s) => {
              next[s.id] = mapper(s.id, s.data() as Record<string, unknown>);
            });
            buckets[field] = next;
            emit();
          },
          handleErr
        )
      );
    });
  }

  return () => unsubs.forEach((u) => u());
}
