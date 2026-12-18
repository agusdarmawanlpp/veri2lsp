import {
  AK01Data,
  APL01Data,
  APL02SubmissionData,
  MAPA01Data,
  MAPA02Data
} from '../types';
import { sanitizeSafeId } from './ia01Firestore';
import {
  deleteRecord,
  fetchTable,
  getCachedTableRows,
  subscribeTableCache,
  upsertRecord
} from './sheetsApiClient';

export const WORKFLOW_COLLECTIONS = {
  APL01: 'apl01',
  APL02: 'apl02',
  AK01: 'asesmen',
  MAPA01: 'mapa',
  MAPA02: 'mapa'
} as const;

export const buildApl01Payload = (item: APL01Data, ownerUid: string) => ({
  ...item,
  id: sanitizeSafeId(item.id, `APL01_${Date.now()}`),
  ownerId: item.ownerUid || ownerUid,
  ownerUid: item.ownerUid || ownerUid
});

export const subscribeApl01Submissions = (
  _uid: string,
  _userEmail: string | null | undefined,
  onData: (records: APL01Data[]) => void,
  onError?: (err: Error) => void
): (() => void) => {
  const emit = (rows: Record<string, unknown>[]) => {
    onData(rows as unknown as APL01Data[]);
  };
  if (getCachedTableRows('apl01').length === 0) {
    void fetchTable('apl01').catch((e) => {
      if (onError && e instanceof Error) onError(e);
    });
  }
  return subscribeTableCache('apl01', emit);
};

export const saveApl01SubmissionToFirestore = async (
  item: APL01Data,
  ownerUid: string,
  _exists?: boolean
): Promise<APL01Data> => {
  const payload = buildApl01Payload(item, ownerUid);
  const res = await upsertRecord('apl01', payload);

  // Sinkronkan juga ke tabel relasional pendaftaran agar jejak registrasi asesi selalu utuh
  try {
    await upsertRecord('pendaftaran', {
      id: sanitizeSafeId(`PEND_${payload.id}`, `PEND_${Date.now()}`),
      asesiId: payload.asesiId,
      skemaId: payload.skemaId,
      noPendaftaran: payload.noPermohonan,
      namaPeserta: payload.namaLengkap,
      npm: payload.npmNik,
      nik: payload.npmNik,
      email: payload.email,
      phone: payload.noHp,
      namaSkema: payload.namaSkema,
      tanggalDaftar: payload.tanggalPermohonan,
      statusPendaftaran: payload.lanjutKeApl02 ? 'Siap Asesmen' : 'Terdaftar',
      statusVerifikasi: payload.statusVerifikasi,
      catatan: payload.catatanVerifikator || '',
      ownerId: payload.ownerId
    });
  } catch {
    // non-blocking sync ke tabel pendaftaran
  }

  return res.record as unknown as APL01Data;
};

export const deleteApl01SubmissionFromFirestore = async (id: string): Promise<void> => {
  await deleteRecord('apl01', sanitizeSafeId(id, id));
};

export const buildApl02Payload = (item: APL02SubmissionData, ownerUid: string) => ({
  ...item,
  id: sanitizeSafeId(item.id, `APL02_${Date.now()}`),
  ownerId: item.ownerUid || ownerUid,
  ownerUid: item.ownerUid || ownerUid
});

export const subscribeApl02Submissions = (
  _uid: string,
  _userEmail: string | null | undefined,
  onData: (records: APL02SubmissionData[]) => void,
  onError?: (err: Error) => void
): (() => void) => {
  const emit = (rows: Record<string, unknown>[]) => {
    onData(rows as unknown as APL02SubmissionData[]);
  };
  if (getCachedTableRows('apl02').length === 0) {
    void fetchTable('apl02').catch((e) => {
      if (onError && e instanceof Error) onError(e);
    });
  }
  return subscribeTableCache('apl02', emit);
};

export const saveApl02ToFirestore = async (
  item: APL02SubmissionData,
  ownerUid: string,
  _exists?: boolean
): Promise<APL02SubmissionData> => {
  const res = await upsertRecord('apl02', buildApl02Payload(item, ownerUid));
  return res.record as unknown as APL02SubmissionData;
};

export const deleteApl02FromFirestore = async (id: string): Promise<void> => {
  await deleteRecord('apl02', sanitizeSafeId(id, id));
};

export const buildAk01Payload = (item: AK01Data, authUid: string) => ({
  ...item,
  id: sanitizeSafeId(item.id, `AK01_${Date.now()}`),
  jenisInstrumen: 'AK01',
  ownerId: item.ownerUid || authUid,
  ownerUid: item.ownerUid || authUid
});

export const subscribeAk01Agreements = (
  _uid: string,
  _userEmail: string | null | undefined,
  onData: (records: AK01Data[]) => void,
  onError?: (err: Error) => void
): (() => void) => {
  const emit = (rows: Record<string, unknown>[]) => {
    onData(rows.filter((r) => r.jenisInstrumen === 'AK01') as unknown as AK01Data[]);
  };
  if (getCachedTableRows('asesmen').length === 0) {
    void fetchTable('asesmen').catch((e) => {
      if (onError && e instanceof Error) onError(e);
    });
  }
  return subscribeTableCache('asesmen', emit);
};

export const saveAk01ToFirestore = async (
  item: AK01Data,
  ownerUid: string,
  _exists?: boolean
): Promise<AK01Data> => {
  const res = await upsertRecord('asesmen', buildAk01Payload(item, ownerUid));
  return res.record as unknown as AK01Data;
};

export const deleteAk01FromFirestore = async (id: string): Promise<void> => {
  await deleteRecord('asesmen', sanitizeSafeId(id, id));
};

export const buildMapa01Payload = (item: MAPA01Data, authUid: string) => ({
  ...item,
  id: sanitizeSafeId(item.id, `MAPA01_${Date.now()}`),
  jenis: 'MAPA-01',
  ownerId: item.ownerUid || authUid,
  ownerUid: item.ownerUid || authUid
});

export const subscribeMapa01Plans = (
  _uid: string,
  _userEmail: string | null | undefined,
  onData: (records: MAPA01Data[]) => void,
  onError?: (err: Error) => void
): (() => void) => {
  const emit = (rows: Record<string, unknown>[]) => {
    onData(rows.filter((r) => r.jenis === 'MAPA-01') as unknown as MAPA01Data[]);
  };
  if (getCachedTableRows('mapa').length === 0) {
    void fetchTable('mapa').catch((e) => {
      if (onError && e instanceof Error) onError(e);
    });
  }
  return subscribeTableCache('mapa', emit);
};

export const saveMapa01ToFirestore = async (
  item: MAPA01Data,
  ownerUid: string,
  _exists?: boolean
): Promise<MAPA01Data> => {
  const res = await upsertRecord('mapa', buildMapa01Payload(item, ownerUid));
  return res.record as unknown as MAPA01Data;
};

export const deleteMapa01FromFirestore = async (id: string): Promise<void> => {
  await deleteRecord('mapa', sanitizeSafeId(id, id));
};

export const buildMapa02Payload = (item: MAPA02Data, authUid: string) => ({
  ...item,
  id: sanitizeSafeId(item.id, `MAPA02_${Date.now()}`),
  jenis: 'MAPA-02',
  ownerId: item.ownerUid || authUid,
  ownerUid: item.ownerUid || authUid
});

export const subscribeMapa02Maps = (
  _uid: string,
  _userEmail: string | null | undefined,
  onData: (records: MAPA02Data[]) => void,
  onError?: (err: Error) => void
): (() => void) => {
  const emit = (rows: Record<string, unknown>[]) => {
    onData(rows.filter((r) => r.jenis === 'MAPA-02') as unknown as MAPA02Data[]);
  };
  if (getCachedTableRows('mapa').length === 0) {
    void fetchTable('mapa').catch((e) => {
      if (onError && e instanceof Error) onError(e);
    });
  }
  return subscribeTableCache('mapa', emit);
};

export const saveMapa02ToFirestore = async (
  item: MAPA02Data,
  ownerUid: string,
  _exists?: boolean
): Promise<MAPA02Data> => {
  const res = await upsertRecord('mapa', buildMapa02Payload(item, ownerUid));
  return res.record as unknown as MAPA02Data;
};

export const deleteMapa02FromFirestore = async (id: string): Promise<void> => {
  await deleteRecord('mapa', sanitizeSafeId(id, id));
};
