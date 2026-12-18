import { IA01ObservationData, IA01ObservasiItem } from '../types';
import {
  deleteRecord,
  fetchTable,
  getCachedTableRows,
  subscribeTableCache,
  upsertRecord
} from './sheetsApiClient';

const clampString = (val: unknown, maxLen: number): string =>
  typeof val === 'string' ? val.trim().slice(0, maxLen) : '';

export const sanitizeSafeId = (raw: string, fallback = 'doc'): string => {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 120);
  return cleaned || fallback;
};

const normalizeObservasiItems = (items: IA01ObservasiItem[]): IA01ObservasiItem[] =>
  items.slice(0, 150).map((item, idx) => ({
    kukId: sanitizeSafeId(item.kukId || `kuk_${idx + 1}`, `kuk_${idx + 1}`),
    kodeUnit: clampString(item.kodeUnit, 64),
    kodeKuk: clampString(item.kodeKuk, 64),
    benchmark: clampString(item.benchmark, 500),
    penilaian: item.penilaian === 'K' || item.penilaian === 'BK' ? item.penilaian : '',
    catatan: clampString(item.catatan, 500)
  }));

const mapRowToIA01 = (d: Record<string, unknown>): IA01ObservationData => {
  const rawItems = Array.isArray(d.observasiItems)
    ? (d.observasiItems as IA01ObservasiItem[])
    : [];
  const kompetenCount = rawItems.filter((i) => i.penilaian === 'K').length;
  const belumKompetenCount = rawItems.filter((i) => i.penilaian === 'BK').length;

  return {
    id: String(d.id || ''),
    asesiId: String(d.asesiId || ''),
    skemaId: String(d.skemaId || ''),
    kodeSkema: String(d.kodeSkema || ''),
    namaSkema: String(d.namaSkema || ''),
    asesiName: String(d.asesiName || ''),
    asesorName: String(d.asesorName || ''),
    tuk: String(d.tuk || ''),
    tanggalAsesmen: String(d.tanggalAsesmen || ''),
    rekomendasi:
      d.rekomendasi === 'Kompeten' || d.rekomendasi === 'Belum Kompeten'
        ? d.rekomendasi
        : 'Proses',
    umpanBalik: String(d.umpanBalik || ''),
    totalKuk: Number(d.totalKuk ?? rawItems.length),
    kompetenCount: Number(d.kompetenCount ?? kompetenCount),
    belumKompetenCount: Number(d.belumKompetenCount ?? belumKompetenCount),
    observasiItems: rawItems,
    tandaTanganAsesor: String(d.tandaTanganAsesor || ''),
    ownerUid: String(d.ownerUid || d.ownerId || ''),
    updatedAtLocal: String(d.updatedAtLocal || d.updatedAt || '')
  };
};

export const subscribeIA01Observations = (
  _uid: string,
  _userEmail: string | null | undefined,
  onData: (records: IA01ObservationData[]) => void,
  onError?: (err: Error) => void
): (() => void) => {
  const emitFromRows = (rows: Record<string, unknown>[]) => {
    onData(rows.filter((r) => r.jenisInstrumen === 'IA01').map(mapRowToIA01));
  };

  if (getCachedTableRows('asesmen').length === 0) {
    void fetchTable('asesmen').catch((e) => {
      if (onError && e instanceof Error) onError(e);
    });
  }
  return subscribeTableCache('asesmen', emitFromRows);
};

export const saveIA01ObservationToFirestore = async (
  data: IA01ObservationData,
  ownerUid: string
): Promise<IA01ObservationData> => {
  const safeId = sanitizeSafeId(data.id || `IA01_${data.asesiId}`, `IA01_${Date.now()}`);
  const boundedItems = normalizeObservasiItems(data.observasiItems || []);
  const kompetenCount = boundedItems.filter((i) => i.penilaian === 'K').length;
  const belumKompetenCount = boundedItems.filter((i) => i.penilaian === 'BK').length;

  const payload: Record<string, unknown> = {
    id: safeId,
    jenisInstrumen: 'IA01',
    asesiId: sanitizeSafeId(data.asesiId, 'ASI_DEFAULT'),
    skemaId: sanitizeSafeId(data.skemaId, 'SKM_DEFAULT'),
    kodeSkema: clampString(data.kodeSkema, 64),
    namaSkema: clampString(data.namaSkema, 200) || 'Skema Sertifikasi',
    asesiName: clampString(data.asesiName, 150) || 'Asesi',
    asesorName: clampString(data.asesorName, 150) || 'Asesor',
    tuk: clampString(data.tuk, 200),
    tanggalAsesmen: clampString(data.tanggalAsesmen, 32),
    rekomendasi:
      data.rekomendasi === 'Kompeten' || data.rekomendasi === 'Belum Kompeten'
        ? data.rekomendasi
        : 'Proses',
    umpanBalik: clampString(data.umpanBalik, 2000),
    totalKuk: boundedItems.length,
    kompetenCount,
    belumKompetenCount,
    observasiItems: boundedItems,
    tandaTanganAsesor: data.tandaTanganAsesor || '',
    ownerId: ownerUid,
    ownerUid
  };

  const res = await upsertRecord('asesmen', payload);
  return mapRowToIA01(res.record);
};

export const deleteIA01ObservationFromFirestore = async (id: string): Promise<void> => {
  await deleteRecord('asesmen', sanitizeSafeId(id, id));
};
