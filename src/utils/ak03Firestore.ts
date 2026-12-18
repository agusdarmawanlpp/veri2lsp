import { AK03FeedbackData, AK03KomponenItem } from '../types';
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

export const AK03_DEFAULT_KOMPONEN: string[] = [
  'Saya mendapatkan penjelasan yang cukup memadai mengenai proses asesmen/uji kompetensi',
  'Saya diberikan kesempatan untuk mempelajari standar kompetensi yang akan diujikan dan menilai diri sendiri',
  'Asesor memberikan kesempatan untuk mendiskusikan/menegosiasikan metoda, instrumen dan sumber asesmen serta jadwal asesmen',
  'Asesor berusaha menggali seluruh bukti pendukung yang sesuai dengan latar belakang pelatihan dan pengalaman yang saya miliki',
  'Saya sepenuhnya diberikan kesempatan untuk mendemonstrasikan kompetensi yang saya miliki selama asesmen',
  'Saya mendapatkan penjelasan yang memadai mengenai keputusan asesmen',
  'Asesor memberikan umpan balik yang mendukung setelah asesmen serta tindak lanjutnya',
  'Asesor bersama saya mempelajari semua dokumen asesmen serta menandatanganinya',
  'Saya mendapatkan jaminan kerahasiaan hasil asesmen serta penjelasan penanganan dokumen asesmen',
  'Asesor menggunakan keterampilan komunikasi yang efektif selama asesmen'
];

export const buildAk03DocId = (
  asesiId: string,
  skemaId: string,
  jadwalId: string
): string => {
  const a = sanitizeSafeId(asesiId, 'ASI');
  const s = sanitizeSafeId(skemaId, 'SKM');
  const j = sanitizeSafeId(jadwalId, 'JDW');
  return sanitizeSafeId(`AK03_${a}_${s}_${j}`, `AK03_${Date.now()}`);
};

export const buildDefaultKomponenItems = (): AK03KomponenItem[] =>
  AK03_DEFAULT_KOMPONEN.map((komponen, idx) => ({
    id: `KOMP_${idx + 1}`,
    no: idx + 1,
    komponen,
    hasil: '',
    catatan: ''
  }));

const normalizeKomponenItems = (items: AK03KomponenItem[]): AK03KomponenItem[] =>
  items.slice(0, 25).map((item, idx) => ({
    id: sanitizeSafeId(item.id || `KOMP_${idx + 1}`, `KOMP_${idx + 1}`),
    no: Number(item.no || idx + 1),
    komponen: clampString(item.komponen, 400),
    hasil: item.hasil === 'Ya' || item.hasil === 'Tidak' ? item.hasil : '',
    catatan: clampString(item.catatan, 400)
  }));

const mapDocToAK03 = (d: Record<string, unknown>): AK03FeedbackData => ({
  id: String(d.id || ''),
  asesiId: String(d.asesiId || ''),
  asesiUid: String(d.asesiUid || ''),
  asesiEmail: String(d.asesiEmail || ''),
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
    : [],
  yaCount: Number(d.yaCount || 0),
  tidakCount: Number(d.tidakCount || 0),
  ratingKepuasan: Number(d.ratingKepuasan || 5),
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
      : 'Draft',
  updatedAtLocal: String(d.updatedAtLocal || d.updatedAt || '')
});

export const subscribeAK03Feedbacks = (
  _uid: string,
  _userEmail: string | null | undefined,
  onData: (records: AK03FeedbackData[]) => void,
  onError?: (err: Error) => void
): (() => void) => {
  const emitFromRows = (rows: Record<string, unknown>[]) => {
    onData(rows.filter((r) => r.jenisInstrumen === 'AK03').map(mapDocToAK03));
  };
  if (getCachedTableRows('asesmen').length === 0) {
    void fetchTable('asesmen').catch((e) => {
      if (onError && e instanceof Error) onError(e);
    });
  }
  return subscribeTableCache('asesmen', emitFromRows);
};

export const saveAK03FeedbackAsAsesi = async (params: {
  data: AK03FeedbackData;
  authUid: string;
  existsInFirestore: boolean;
}): Promise<AK03FeedbackData> => {
  const { data, authUid } = params;
  const safeAsesiId = sanitizeSafeId(data.asesiId, 'ASI_DEFAULT');
  const safeSkemaId = sanitizeSafeId(data.skemaId, 'SKM_DEFAULT');
  const safeJadwalId = sanitizeSafeId(data.jadwalId || 'JDW_REG', 'JDW_REG');
  const safeDocId = sanitizeSafeId(
    data.id || buildAk03DocId(safeAsesiId, safeSkemaId, safeJadwalId),
    `AK03_${Date.now()}`
  );
  const boundedItems = normalizeKomponenItems(data.komponenItems || []);
  const yaCount = boundedItems.filter((i) => i.hasil === 'Ya').length;
  const tidakCount = boundedItems.filter((i) => i.hasil === 'Tidak').length;
  const nextStatus: 'Draft' | 'Dikirim Asesi' =
    data.status === 'Dikirim Asesi' ? 'Dikirim Asesi' : 'Draft';

  const payload: Record<string, unknown> = {
    ...data,
    id: safeDocId,
    jenisInstrumen: 'AK03',
    asesiId: safeAsesiId,
    skemaId: safeSkemaId,
    jadwalId: safeJadwalId,
    asesiUid: data.asesiUid || authUid,
    ownerId: data.asesiUid || authUid,
    komponenItems: boundedItems,
    yaCount,
    tidakCount,
    status: nextStatus
  };

  const res = await upsertRecord('asesmen', payload);
  return mapDocToAK03(res.record);
};

export const acknowledgeAK03FeedbackAsAsesor = async (params: {
  data: AK03FeedbackData;
  authUid: string;
}): Promise<AK03FeedbackData> => {
  const { data, authUid } = params;
  const safeDocId = sanitizeSafeId(data.id, data.id);
  const today = new Date().toISOString().slice(0, 10);

  const payload: Record<string, unknown> = {
    ...data,
    id: safeDocId,
    jenisInstrumen: 'AK03',
    asesorUid: authUid,
    tanggapanAsesor: clampString(data.tanggapanAsesor, 2000),
    tanggalTanggapanAsesor: clampString(data.tanggalTanggapanAsesor || today, 32),
    status: 'Ditindaklanjuti Asesor'
  };

  const res = await upsertRecord('asesmen', payload);
  return mapDocToAK03(res.record);
};

export const deleteAK03FeedbackFromFirestore = async (feedbackId: string): Promise<void> => {
  await deleteRecord('asesmen', sanitizeSafeId(feedbackId, feedbackId));
};
