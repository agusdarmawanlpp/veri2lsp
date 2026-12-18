import {
  Asesor,
  AsesorSkemaRelation,
  SkemaDokumenRecord,
  SkemaSertifikasi
} from '../types';
import {
  fetchTable,
  getSheetsApiUrl,
  isSheetsApiConfigured,
  syncTableRecords
} from './sheetsApiClient';

export interface SheetsSyncStatusResponse {
  ok: boolean;
  mode: 'google_apps_script' | 'unconfigured';
  spreadsheetName?: string;
  counts?: {
    skema: number;
    dokumen: number;
    jadwal_asesor: number;
  };
  message: string;
}

export interface SheetsPullPayload {
  ok: boolean;
  spreadsheetName?: string;
  skema: SkemaSertifikasi[];
  dokumen: SkemaDokumenRecord[];
  asesorSkema: AsesorSkemaRelation[];
  message?: string;
}

export function getApiEndpointDisplay(): string {
  return getSheetsApiUrl();
}

export const buildSheetsRelationalRows = (params: {
  skemaList: SkemaSertifikasi[];
  asesorSkemaList: AsesorSkemaRelation[];
  skemaDokumenList: SkemaDokumenRecord[];
  asesorList?: Asesor[];
}) => {
  const { skemaList, asesorSkemaList, skemaDokumenList } = params;
  return {
    skema: skemaList,
    jadwal_asesor: asesorSkemaList.map((rel) => ({
      ...rel,
      recordType: 'ASESOR_SKEMA'
    })),
    dokumen: skemaDokumenList.map((doc) => ({
      ...doc,
      kategori: 'SKEMA_DOKUMEN'
    }))
  };
};

export async function syncAllSkemaToSheetsBackend(params: {
  skemaList: SkemaSertifikasi[];
  asesorSkemaList: AsesorSkemaRelation[];
  skemaDokumenList: SkemaDokumenRecord[];
  asesorList?: Asesor[];
}): Promise<SheetsSyncStatusResponse> {
  if (!isSheetsApiConfigured()) {
    return {
      ok: false,
      mode: 'unconfigured',
      message: 'VITE_API_URL belum dikonfigurasi. Pasang URL Google Apps Script Web App untuk menyinkronkan ke Google Sheets.'
    };
  }

  const built = buildSheetsRelationalRows(params);
  await syncTableRecords('skema', built.skema as unknown as Record<string, unknown>[]);
  await syncTableRecords(
    'jadwal_asesor',
    built.jadwal_asesor as unknown as Record<string, unknown>[],
    { recordType: 'ASESOR_SKEMA' }
  );
  await syncTableRecords(
    'dokumen',
    built.dokumen as unknown as Record<string, unknown>[],
    { allowDeletes: false }
  );

  return {
    ok: true,
    mode: 'google_apps_script',
    spreadsheetName: 'DATABASE_LSP_UNINDRA',
    counts: {
      skema: built.skema.length,
      dokumen: built.dokumen.length,
      jadwal_asesor: built.jadwal_asesor.length
    },
    message: 'Master skema, relasi asesor-skema, dan dokumen skema berhasil disinkronkan ke Google Sheets.'
  };
}

export async function pullSkemaFromSheetsBackend(): Promise<SheetsPullPayload> {
  if (!isSheetsApiConfigured()) {
    return {
      ok: false,
      skema: [],
      dokumen: [],
      asesorSkema: [],
      message: 'VITE_API_URL belum dikonfigurasi.'
    };
  }

  const [skema, dokumenRaw, relRaw] = await Promise.all([
    fetchTable<SkemaSertifikasi>('skema'),
    fetchTable<Record<string, unknown>>('dokumen'),
    fetchTable<Record<string, unknown>>('jadwal_asesor')
  ]);

  const dokumen = dokumenRaw.filter(
    (d) => !d.kategori || d.kategori === 'SKEMA_DOKUMEN'
  ) as unknown as SkemaDokumenRecord[];
  const asesorSkema = relRaw.filter(
    (r) => !r.recordType || r.recordType === 'ASESOR_SKEMA'
  ) as unknown as AsesorSkemaRelation[];

  return {
    ok: true,
    spreadsheetName: 'DATABASE_LSP_UNINDRA',
    skema,
    dokumen,
    asesorSkema,
    message: 'Data skema berhasil diambil dari Google Sheets melalui Google Apps Script API.'
  };
}
