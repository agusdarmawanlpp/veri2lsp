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
import {
  deleteRecord,
  fetchTable,
  getCachedTableRows,
  subscribeTableCache,
  upsertRecord
} from './sheetsApiClient';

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

  const cloudApl02 = apl02Records.find((r) => r.asesiId === asesiId);
  if (cloudApl02) {
    const entries = Object.values(cloudApl02.assessments || {});
    const kSelf = entries.filter((e) => e.penilaian === 'K').length;
    const bkSelf = entries.filter((e) => e.penilaian === 'BK').length;
    evidence.push({
      sumber: 'FR.APL.02 (Asesmen Mandiri)',
      status: cloudApl02.status || 'Draft',
      ringkasan: `${entries.length} elemen diisi mandiri (K: ${kSelf}, BK: ${bkSelf})`
    });
  } else {
    evidence.push({
      sumber: 'FR.APL.02 (Asesmen Mandiri)',
      status: 'Belum Diisi',
      ringkasan: 'Belum ada rekaman asesmen mandiri APL-02.'
    });
  }

  const matchingAk01 = ak01Records.filter((item) => item.asesiId === asesiId);
  if (matchingAk01.length > 0) {
    const ak01 = matchingAk01[0];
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

  const uniqIa01 = ia01Records.filter(
    (r) => r.asesiId === asesiId && (!skemaId || r.skemaId === skemaId)
  );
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

  const uniqIa02 = ia02Records.filter(
    (r) => r.asesiId === asesiId && (!skemaId || r.skemaId === skemaId)
  );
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

  const uniqIa03 = ia03Records.filter(
    (r) => r.asesiId === asesiId && (!skemaId || r.skemaId === skemaId)
  );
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

  const uniqAk03 = ak03Records.filter(
    (r) => r.asesiId === asesiId && (!skemaId || r.skemaId === skemaId)
  );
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

const mapDocToAK02 = (d: Record<string, unknown>): AK02DecisionData => ({
  id: String(d.id || ''),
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
      : 'Draft',
  updatedAtLocal: typeof d.updatedAtLocal === 'string' ? d.updatedAtLocal : String(d.updatedAt || '')
});

export const subscribeAK02Decisions = (
  _uid: string,
  _userEmail: string | null | undefined,
  onData: (records: AK02DecisionData[]) => void,
  onError?: (err: Error) => void
): (() => void) => {
  const emitFromRows = (rows: Record<string, unknown>[]) => {
    onData(rows.filter((r) => r.jenisInstrumen === 'AK02').map(mapDocToAK02));
  };
  if (getCachedTableRows('asesmen').length === 0) {
    void fetchTable('asesmen').catch((e) => {
      if (onError && e instanceof Error) onError(e);
    });
  }
  return subscribeTableCache('asesmen', emitFromRows);
};

export const saveAK02DecisionAsAsesor = async (params: {
  data: AK02DecisionData;
  authUid: string;
  existsInFirestore: boolean;
}): Promise<AK02DecisionData> => {
  const { data, authUid } = params;
  const safeAsesiId = sanitizeSafeId(data.asesiId, 'ASI_DEFAULT');
  const safeSkemaId = sanitizeSafeId(data.skemaId, 'SKM_DEFAULT');
  const safeJadwalId = sanitizeSafeId(data.jadwalId || 'JDW_REG', 'JDW_REG');
  const safeDocId = sanitizeSafeId(
    data.id || buildAk02DocId(safeAsesiId, safeSkemaId, safeJadwalId),
    `AK02_${Date.now()}`
  );

  const boundedUnits = normalizeUnitDecisions(data.unitDecisions || []);
  const boundedEvidence = normalizeBuktiRingkasan(data.buktiRingkasan || []);
  const nextStatus: 'Draft' | 'Ditetapkan Asesor' =
    data.status === 'Ditetapkan Asesor' ? 'Ditetapkan Asesor' : 'Draft';
  const keputusan: AK02DecisionData['keputusan'] =
    data.keputusan === 'Kompeten' || data.keputusan === 'Belum Kompeten'
      ? data.keputusan
      : 'Belum Diputuskan';
  const today = new Date().toISOString().slice(0, 10);

  const payload: Record<string, unknown> = {
    ...data,
    id: safeDocId,
    jenisInstrumen: 'AK02',
    asesiId: safeAsesiId,
    skemaId: safeSkemaId,
    jadwalId: safeJadwalId,
    asesorUid: data.asesorUid || authUid,
    ownerId: data.asesorUid || authUid,
    unitDecisions: boundedUnits,
    buktiRingkasan: boundedEvidence,
    keputusan,
    tanggalKeputusan: data.tanggalKeputusan || today,
    status: nextStatus,
    rekomendasi: keputusan
  };

  const res = await upsertRecord('asesmen', payload);
  return mapDocToAK02(res.record);
};

export const acknowledgeAK02DecisionAsAsesi = async (params: {
  data: AK02DecisionData;
  authUid: string;
}): Promise<AK02DecisionData> => {
  const { data, authUid } = params;
  const safeDocId = sanitizeSafeId(data.id, data.id);
  const today = new Date().toISOString().slice(0, 10);

  const payload: Record<string, unknown> = {
    ...data,
    id: safeDocId,
    jenisInstrumen: 'AK02',
    asesiUid: authUid,
    ownerId: data.asesorUid || authUid,
    umpanBalikAsesi: clampString(data.umpanBalikAsesi, 2000),
    pernyataanAsesiDiterima: true,
    tanggalTandaTanganAsesi: clampString(data.tanggalTandaTanganAsesi || today, 32),
    status: 'Diterima Asesi'
  };

  const res = await upsertRecord('asesmen', payload);
  return mapDocToAK02(res.record);
};

export const deleteAK02DecisionFromFirestore = async (
  decisionId: string
): Promise<void> => {
  await deleteRecord('asesmen', sanitizeSafeId(decisionId, decisionId));
};
