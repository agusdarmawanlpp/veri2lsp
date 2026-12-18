import { IA02BuktiKompetensi, IA02TaskData, IA02UnitKukItem } from '../types';
import { sanitizeSafeId } from './ia01Firestore';
import {
  fetchTable,
  getCachedTableRows,
  subscribeTableCache,
  upsertRecord
} from './sheetsApiClient';

const clampString = (val: unknown, maxLen: number): string =>
  typeof val === 'string' ? val.trim().slice(0, maxLen) : '';

const normalizeUnitKukItems = (items: IA02UnitKukItem[]): IA02UnitKukItem[] =>
  items.slice(0, 150).map((item, idx) => ({
    kukId: sanitizeSafeId(item.kukId || `kuk_${idx + 1}`, `kuk_${idx + 1}`),
    unitId: sanitizeSafeId(item.unitId || `unit_${idx + 1}`, `unit_${idx + 1}`),
    kodeUnit: clampString(item.kodeUnit, 64),
    judulUnit: clampString(item.judulUnit, 250),
    elemenId: sanitizeSafeId(item.elemenId || `el_${idx + 1}`, `el_${idx + 1}`),
    kodeElemen: clampString(item.kodeElemen, 64),
    namaElemen: clampString(item.namaElemen, 250),
    kodeKuk: clampString(item.kodeKuk, 64),
    deskripsiKuk: clampString(item.deskripsiKuk, 500),
    buktiTarget: clampString(item.buktiTarget, 500),
    buktiTeramati: clampString(item.buktiTeramati, 500),
    penilaian: item.penilaian === 'K' || item.penilaian === 'BK' ? item.penilaian : '',
    catatanObservasi: clampString(item.catatanObservasi, 500)
  }));

const normalizeBuktiList = (items: IA02BuktiKompetensi[]): IA02BuktiKompetensi[] =>
  items.slice(0, 20).map((b, idx) => ({
    id: sanitizeSafeId(b.id || `bukti_${idx + 1}`, `bukti_${idx + 1}`),
    judulBukti: clampString(b.judulBukti, 200) || `Bukti Demonstrasi ${idx + 1}`,
    jenisBukti: b.jenisBukti || 'Hasil Output / Screenshot',
    tautanAtauBerkas: clampString(b.tautanAtauBerkas, 1000),
    keterangan: clampString(b.keterangan, 500)
  }));

const mapRowToIA02 = (d: Record<string, unknown>): IA02TaskData => {
  const unitKukItems = Array.isArray(d.unitKukItems)
    ? (d.unitKukItems as IA02UnitKukItem[])
    : [];
  const buktiKompetensiList = Array.isArray(d.buktiKompetensiList)
    ? (d.buktiKompetensiList as IA02BuktiKompetensi[])
    : [];
  const perlengkapanList = Array.isArray(d.perlengkapanList)
    ? (d.perlengkapanList as string[])
    : [];
  const kompetenCount = unitKukItems.filter((i) => i.penilaian === 'K').length;
  const belumKompetenCount = unitKukItems.filter((i) => i.penilaian === 'BK').length;

  return {
    id: String(d.id || ''),
    asesiId: String(d.asesiId || ''),
    asesiEmail: String(d.asesiEmail || ''),
    asesiName: String(d.asesiName || ''),
    asesorName: String(d.asesorName || ''),
    skemaId: String(d.skemaId || ''),
    kodeSkema: String(d.kodeSkema || ''),
    namaSkema: String(d.namaSkema || ''),
    mukId: String(d.mukId || ''),
    kodeMuk: String(d.kodeMuk || ''),
    namaMuk: String(d.namaMuk || ''),
    kodeInstrumen: String(d.kodeInstrumen || ''),
    namaInstrumen: String(d.namaInstrumen || ''),
    tuk: String(d.tuk || ''),
    tanggalAsesmen: String(d.tanggalAsesmen || ''),
    durasiMenit: Number(d.durasiMenit || 90),
    judulTugas: String(d.judulTugas || 'Tugas Praktik Demonstrasi'),
    petunjukUmum: String(d.petunjukUmum || ''),
    skenarioTugas: String(d.skenarioTugas || ''),
    perlengkapanList,
    unitKukItems,
    pelaksanaanCatatan: String(d.pelaksanaanCatatan || ''),
    buktiKompetensiList,
    tanggalPelaksanaanAsesi: String(d.tanggalPelaksanaanAsesi || ''),
    waktuMulaiAsesi: String(d.waktuMulaiAsesi || ''),
    waktuSelesaiAsesi: String(d.waktuSelesaiAsesi || ''),
    pernyataanAsesiDisetujui: Boolean(d.pernyataanAsesiDisetujui),
    tandaTanganAsesi: String(d.tandaTanganAsesi || ''),
    rekomendasi:
      d.rekomendasi === 'Kompeten' || d.rekomendasi === 'Belum Kompeten'
        ? d.rekomendasi
        : 'Proses',
    umpanBalikAsesor: String(d.umpanBalikAsesor || ''),
    tandaTanganAsesor: String(d.tandaTanganAsesor || ''),
    tanggalObservasiAsesor: String(d.tanggalObservasiAsesor || ''),
    totalKuk: Number(d.totalKuk ?? unitKukItems.length),
    kompetenCount: Number(d.kompetenCount ?? kompetenCount),
    belumKompetenCount: Number(d.belumKompetenCount ?? belumKompetenCount),
    status:
      d.status === 'Diterbitkan ke Asesi' ||
      d.status === 'Dikerjakan Asesi' ||
      d.status === 'Selesai Dinilai'
        ? d.status
        : 'Draft',
    ownerUid: String(d.ownerUid || d.ownerId || ''),
    asesiUid: String(d.asesiUid || ''),
    updatedAtLocal: String(d.updatedAtLocal || d.updatedAt || '')
  };
};

export const subscribeIA02Tasks = (
  _uid: string,
  _userEmail: string | null | undefined,
  onData: (records: IA02TaskData[]) => void,
  onError?: (err: Error) => void
): (() => void) => {
  const emitFromRows = (rows: Record<string, unknown>[]) => {
    onData(rows.filter((r) => r.jenisInstrumen === 'IA02').map(mapRowToIA02));
  };

  if (getCachedTableRows('asesmen').length === 0) {
    void fetchTable('asesmen').catch((e) => {
      if (onError && e instanceof Error) onError(e);
    });
  }
  return subscribeTableCache('asesmen', emitFromRows);
};

export interface SaveIA02Options {
  data: IA02TaskData;
  authUid: string;
  mode: 'asesor-full' | 'asesi-submit';
  existsInFirestore: boolean;
}

export const saveIA02TaskToFirestore = async ({
  data,
  authUid,
  mode
}: SaveIA02Options): Promise<IA02TaskData> => {
  const safeDocId = sanitizeSafeId(data.id || `IA02_${data.asesiId}`, `IA02_${Date.now()}`);
  const boundedKuk = normalizeUnitKukItems(data.unitKukItems || []);
  const boundedBukti = normalizeBuktiList(data.buktiKompetensiList || []);
  const kompetenCount = boundedKuk.filter((i) => i.penilaian === 'K').length;
  const belumKompetenCount = boundedKuk.filter((i) => i.penilaian === 'BK').length;

  const payload: Record<string, unknown> = {
    ...data,
    id: safeDocId,
    jenisInstrumen: 'IA02',
    unitKukItems: boundedKuk,
    buktiKompetensiList: boundedBukti,
    totalKuk: boundedKuk.length,
    kompetenCount,
    belumKompetenCount,
    asesiUid: mode === 'asesi-submit' ? authUid : data.asesiUid || '',
    ownerId: data.ownerUid || authUid,
    ownerUid: data.ownerUid || authUid
  };

  const res = await upsertRecord('asesmen', payload);
  return mapRowToIA02(res.record);
};
