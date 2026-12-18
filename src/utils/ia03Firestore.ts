import { IA03AssessmentData, IA03PertanyaanItem } from '../types';
import { sanitizeSafeId } from './ia01Firestore';
import {
  fetchTable,
  getCachedTableRows,
  subscribeTableCache,
  upsertRecord
} from './sheetsApiClient';

const clampString = (val: unknown, maxLen: number): string =>
  typeof val === 'string' ? val.trim().slice(0, maxLen) : '';

export const buildIa03DocId = (
  asesiId: string,
  skemaId: string,
  jadwalId: string,
  unitId: string
): string => {
  const a = sanitizeSafeId(asesiId || 'ASI_DEFAULT', 'ASI_DEFAULT');
  const s = sanitizeSafeId(skemaId || 'SKM_DEFAULT', 'SKM_DEFAULT');
  const j = sanitizeSafeId(jadwalId || 'JDW_DEFAULT', 'JDW_DEFAULT');
  const u = sanitizeSafeId(unitId || 'UNIT_DEFAULT', 'UNIT_DEFAULT');
  return sanitizeSafeId(`IA03_${a}_${s}_${j}_${u}`, `IA03_${Date.now()}`);
};

const normalizePertanyaanItems = (items: IA03PertanyaanItem[]): IA03PertanyaanItem[] =>
  items.slice(0, 60).map((item, idx) => ({
    id: sanitizeSafeId(item.id || `q_${idx + 1}`, `q_${idx + 1}`),
    elemenId: sanitizeSafeId(item.elemenId || `el_${idx + 1}`, `el_${idx + 1}`),
    kodeElemen: clampString(item.kodeElemen, 64),
    namaElemen: clampString(item.namaElemen, 250),
    kukId: sanitizeSafeId(item.kukId || `kuk_${idx + 1}`, `kuk_${idx + 1}`),
    kodeKuk: clampString(item.kodeKuk, 64),
    deskripsiKuk: clampString(item.deskripsiKuk, 400),
    pertanyaan: clampString(item.pertanyaan, 1000),
    kunciJawaban: clampString(item.kunciJawaban, 1000),
    tanggapanAsesi: clampString(item.tanggapanAsesi, 1500),
    catatanAsesor: clampString(item.catatanAsesor, 500),
    penilaian: item.penilaian === 'K' || item.penilaian === 'BK' ? item.penilaian : ''
  }));

const mapRowToIA03 = (d: Record<string, unknown>): IA03AssessmentData => {
  const items = Array.isArray(d.pertanyaanItems)
    ? (d.pertanyaanItems as IA03PertanyaanItem[])
    : [];
  const terjawabCount = items.filter((i) => Boolean(i.tanggapanAsesi?.trim())).length;
  const kompetenCount = items.filter((i) => i.penilaian === 'K').length;
  const belumKompetenCount = items.filter((i) => i.penilaian === 'BK').length;

  return {
    id: String(d.id || ''),
    asesiId: String(d.asesiId || ''),
    skemaId: String(d.skemaId || ''),
    jadwalId: String(d.jadwalId || ''),
    unitId: String(d.unitId || ''),
    kodeSkema: String(d.kodeSkema || ''),
    namaSkema: String(d.namaSkema || ''),
    kodeJadwal: String(d.kodeJadwal || ''),
    namaJadwal: String(d.namaJadwal || ''),
    tanggalJadwal: String(d.tanggalJadwal || ''),
    tuk: String(d.tuk || ''),
    kodeUnit: String(d.kodeUnit || ''),
    judulUnit: String(d.judulUnit || ''),
    kodeMuk: String(d.kodeMuk || ''),
    kodeInstrumen: String(d.kodeInstrumen || 'FR.IA.03'),
    asesiName: String(d.asesiName || ''),
    asesorName: String(d.asesorName || ''),
    tanggalTanyaJawab: String(d.tanggalTanyaJawab || ''),
    pertanyaanItems: items,
    totalPertanyaan: Number(d.totalPertanyaan ?? items.length),
    terjawabCount: Number(d.terjawabCount ?? terjawabCount),
    kompetenCount: Number(d.kompetenCount ?? kompetenCount),
    belumKompetenCount: Number(d.belumKompetenCount ?? belumKompetenCount),
    catatanUmumAsesor: String(d.catatanUmumAsesor || ''),
    umpanBalik: String(d.umpanBalik || ''),
    rekomendasi:
      d.rekomendasi === 'Kompeten' || d.rekomendasi === 'Belum Kompeten'
        ? d.rekomendasi
        : 'Proses',
    tandaTanganAsesor: String(d.tandaTanganAsesor || ''),
    tandaTanganAsesi: String(d.tandaTanganAsesi || ''),
    ownerUid: String(d.ownerUid || d.ownerId || ''),
    updatedAtLocal: String(d.updatedAtLocal || d.updatedAt || '')
  };
};

export const subscribeIA03Assessments = (
  _uid: string,
  _userEmail: string | null | undefined,
  onData: (records: IA03AssessmentData[]) => void,
  onError?: (err: Error) => void
): (() => void) => {
  const emitFromRows = (rows: Record<string, unknown>[]) => {
    onData(rows.filter((r) => r.jenisInstrumen === 'IA03').map(mapRowToIA03));
  };

  if (getCachedTableRows('asesmen').length === 0) {
    void fetchTable('asesmen').catch((e) => {
      if (onError && e instanceof Error) onError(e);
    });
  }
  return subscribeTableCache('asesmen', emitFromRows);
};

export const saveIA03AssessmentToFirestore = async (
  data: IA03AssessmentData,
  ownerUid: string
): Promise<IA03AssessmentData> => {
  const safeDocId = sanitizeSafeId(
    data.id || buildIa03DocId(data.asesiId, data.skemaId, data.jadwalId, data.unitId),
    `IA03_${Date.now()}`
  );
  const boundedItems = normalizePertanyaanItems(data.pertanyaanItems || []);
  const terjawabCount = boundedItems.filter((i) => Boolean(i.tanggapanAsesi?.trim())).length;
  const kompetenCount = boundedItems.filter((i) => i.penilaian === 'K').length;
  const belumKompetenCount = boundedItems.filter((i) => i.penilaian === 'BK').length;

  const payload: Record<string, unknown> = {
    ...data,
    id: safeDocId,
    jenisInstrumen: 'IA03',
    pertanyaanItems: boundedItems,
    totalPertanyaan: boundedItems.length,
    terjawabCount,
    kompetenCount,
    belumKompetenCount,
    ownerId: ownerUid,
    ownerUid
  };

  const res = await upsertRecord('asesmen', payload);
  return mapRowToIA03(res.record);
};
