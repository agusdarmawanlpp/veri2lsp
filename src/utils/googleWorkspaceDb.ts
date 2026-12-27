import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  User as FirebaseUser
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import { Asesi, JadwalUji } from '../types';
import {
  ASESI_XLS_HEADERS,
  buildAsesiJadwalXlsUint8Array,
  mapRawRowsToAsesi,
  parseAsesiArrayBuffer
} from './excelAsesiJadwal';

export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/drive.file'
];

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
WORKSPACE_SCOPES.forEach((scope) => provider.addScope(scope));

// In-memory only token caching (never persisted in localStorage/sessionStorage)
let isSigningIn = false;
let cachedAccessToken: string | null = null;

export const initWorkspaceAuth = (
  onAuthSuccess?: (user: FirebaseUser, token: string) => void,
  onAuthFailure?: () => void
) => {
  return onAuthStateChanged(auth, async (user: FirebaseUser | null) => {
    if (user) {
      if (cachedAccessToken) {
        if (onAuthSuccess) onAuthSuccess(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        if (onAuthFailure) onAuthFailure();
      }
    } else {
      cachedAccessToken = null;
      if (onAuthFailure) onAuthFailure();
    }
  });
};

export const googleSignInWorkspace = async (): Promise<{
  user: FirebaseUser;
  accessToken: string;
}> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Gagal mendapatkan akses token Google Workspace.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
};

export const getWorkspaceAccessToken = (): string | null => cachedAccessToken;

export const workspaceLogout = async () => {
  await auth.signOut();
  cachedAccessToken = null;
};

export interface DriveDbFile {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  webViewLink?: string;
  kindLabel: 'Google Sheet' | 'Excel (.xls/.xlsx)';
}

export const extractGoogleFileId = (input: string): string => {
  const trimmed = input.trim();
  if (!trimmed) return '';
  const matchD = trimmed.match(/\/d\/([a-zA-Z0-9-_]+)/);
  if (matchD?.[1]) return matchD[1];
  const matchId = trimmed.match(/[?&]id=([a-zA-Z0-9-_]+)/);
  if (matchId?.[1]) return matchId[1];
  return trimmed;
};

export const listDriveSpreadsheetFiles = async (
  accessToken: string,
  searchQuery = ''
): Promise<DriveDbFile[]> => {
  const mimeFilter = [
    "mimeType='application/vnd.google-apps.spreadsheet'",
    "mimeType='application/vnd.ms-excel'",
    "mimeType='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'"
  ].join(' or ');

  let q = `trashed=false and (${mimeFilter})`;
  if (searchQuery.trim()) {
    const escaped = searchQuery.trim().replace(/'/g, "\\'");
    q += ` and name contains '${escaped}'`;
  }

  const params = new URLSearchParams({
    q,
    pageSize: '30',
    orderBy: 'modifiedTime desc',
    fields: 'files(id,name,mimeType,modifiedTime,webViewLink)'
  });

  const res = await fetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, {
    headers: { Authorization: `Bearer ${accessToken}` }
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error?.message || `Gagal membaca daftar file Drive (${res.status}).`);
  }

  const data = await res.json();
  const files = (data.files || []) as any[];

  return files.map((f) => ({
    id: f.id,
    name: f.name,
    mimeType: f.mimeType,
    modifiedTime: f.modifiedTime,
    webViewLink: f.webViewLink,
    kindLabel:
      f.mimeType === 'application/vnd.google-apps.spreadsheet'
        ? 'Google Sheet'
        : 'Excel (.xls/.xlsx)'
  }));
};

export const getDriveFileMetadata = async (
  accessToken: string,
  fileId: string
): Promise<DriveDbFile> => {
  const params = new URLSearchParams({
    fields: 'id,name,mimeType,modifiedTime,webViewLink'
  });
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?${params.toString()}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` }
    }
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error?.message || `File tidak ditemukan di Google Drive (${res.status}).`);
  }
  const f = await res.json();
  return {
    id: f.id,
    name: f.name,
    mimeType: f.mimeType,
    modifiedTime: f.modifiedTime,
    webViewLink: f.webViewLink,
    kindLabel:
      f.mimeType === 'application/vnd.google-apps.spreadsheet'
        ? 'Google Sheet'
        : 'Excel (.xls/.xlsx)'
  };
};

export const fetchSpreadsheetMetadata = async (
  accessToken: string,
  spreadsheetId: string
): Promise<{ title: string; sheetTabs: string[] }> => {
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}?fields=properties.title,sheets.properties.title`,
    {
      headers: { Authorization: `Bearer ${accessToken}` }
    }
  );

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error?.message || `Gagal membaca metadata Google Sheet (${res.status}).`);
  }

  const data = await res.json();
  const sheetTabs: string[] = (data.sheets || [])
    .map((s: any) => s?.properties?.title)
    .filter(Boolean);

  return {
    title: data?.properties?.title || 'Spreadsheet Tanpa Judul',
    sheetTabs
  };
};

const valuesMatrixToObjects = (values: any[][]): Record<string, any>[] => {
  if (!values || values.length < 2) return [];
  const headers = values[0].map((h) => String(h ?? '').trim());
  const rows: Record<string, any>[] = [];

  for (let i = 1; i < values.length; i++) {
    const rowArr = values[i] || [];
    const obj: Record<string, any> = {};
    let hasValue = false;
    headers.forEach((header, colIdx) => {
      if (!header) return;
      const cellVal = rowArr[colIdx] !== undefined ? String(rowArr[colIdx]).trim() : '';
      if (cellVal !== '') hasValue = true;
      obj[header] = cellVal;
    });
    if (hasValue) rows.push(obj);
  }
  return rows;
};

export const readAsesiFromGoogleSheetTab = async (
  accessToken: string,
  spreadsheetId: string,
  tabName: string
): Promise<Asesi[]> => {
  const safeRange = `'${tabName.replace(/'/g, "''")}'!A:Z`;
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values/${encodeURIComponent(safeRange)}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` }
    }
  );

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error?.message || `Gagal membaca tab "${tabName}" (${res.status}).`);
  }

  const data = await res.json();
  const objects = valuesMatrixToObjects(data.values || []);
  return mapRawRowsToAsesi(objects);
};

export const readJadwalFromGoogleSheetTab = async (
  accessToken: string,
  spreadsheetId: string,
  tabName: string
): Promise<JadwalUji[]> => {
  const safeRange = `'${tabName.replace(/'/g, "''")}'!A:Z`;
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values/${encodeURIComponent(safeRange)}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` }
    }
  );

  if (!res.ok) return [];
  const data = await res.json();
  const objects = valuesMatrixToObjects(data.values || []);

  return objects
    .filter((r) => r['Kode Jadwal'] || r['Nama Kegiatan'])
    .map((r, idx) => {
      const waktuRaw = String(r['Waktu'] || '08:00 - 12:00');
      const [wStart, wEnd] = waktuRaw.split('-').map((s) => s.trim());
      return {
        id: `JDW-GS-${Date.now()}-${idx + 1}`,
        kodeJadwal: String(r['Kode Jadwal'] || `UK-GS-${idx + 1}`),
        namaKegiatan: String(r['Nama Kegiatan'] || 'Uji Kompetensi'),
        namaSkema: String(r['LSP / Skema'] || 'LSP P1 UNINDRA'),
        lsp: String(r['LSP / Skema'] || 'LSP P1 UNINDRA'),
        asesorName: String(r['Asesor Penguji'] || 'Tim Asesor'),
        tuk: String(r['TUK'] || 'TUK Mandiri Kampus A UNINDRA'),
        tanggalUji: String(r['Tanggal Uji'] || new Date().toISOString().slice(0, 10)),
        waktuMulai: wStart || '08:00',
        waktuSelesai: wEnd || '12:00',
        kuota: Number(r['Kuota']) || 20,
        terdaftar: Number(r['Terdaftar']) || 0,
        status: (r['Status'] as JadwalUji['status']) || 'Buka'
      };
    });
};

export const readAsesiFromDriveExcelFile = async (
  accessToken: string,
  fileId: string
): Promise<Asesi[]> => {
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
    {
      headers: { Authorization: `Bearer ${accessToken}` }
    }
  );

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error?.message || `Gagal mengunduh file Excel dari Drive (${res.status}).`);
  }

  const buffer = await res.arrayBuffer();
  return parseAsesiArrayBuffer(buffer);
};

const buildAsesiSheetMatrix = (asesiList: Asesi[]): any[][] => {
  const header = [...ASESI_XLS_HEADERS];
  const body = asesiList.map((a, idx) => [
    a.no ?? idx + 1,
    a.nama || '-',
    a.nik || a.npm || '-',
    a.phone || '-',
    a.email || '-',
    a.fotoUrl || '-',
    a.lsp || a.namaSkema || 'LSP P1 UNINDRA',
    a.statusVerifikasi || a.statusAPL01 || 'Pending',
    a.asesorPenguji || '-',
    a.pekerjaan || '-',
    a.pendidikan || a.prodi || '-',
    a.alamatKtp || '-',
    a.alamatTinggal || a.alamatKtp || '-'
  ]);
  return [header, ...body];
};

const buildJadwalSheetMatrix = (jadwalList: JadwalUji[]): any[][] => {
  const header = [
    'No',
    'Kode Jadwal',
    'Nama Kegiatan',
    'LSP / Skema',
    'Asesor Penguji',
    'TUK',
    'Tanggal Uji',
    'Waktu',
    'Kuota',
    'Terdaftar',
    'Status'
  ];
  const body = jadwalList.map((j, idx) => [
    idx + 1,
    j.kodeJadwal,
    j.namaKegiatan,
    j.lsp || j.namaSkema,
    j.asesorName,
    j.tuk,
    j.tanggalUji,
    j.waktuMulai && j.waktuSelesai ? `${j.waktuMulai} - ${j.waktuSelesai}` : '08:00 - 12:00',
    j.kuota,
    j.terdaftar,
    j.status
  ]);
  return [header, ...body];
};

export const createDatabaseSpreadsheet = async (
  accessToken: string,
  title: string,
  asesiList: Asesi[],
  jadwalList: JadwalUji[]
): Promise<{ spreadsheetId: string; spreadsheetUrl: string; title: string }> => {
  const createRes = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      properties: { title },
      sheets: [
        { properties: { title: 'Data Asesi' } },
        { properties: { title: 'Jadwal Uji' } }
      ]
    })
  });

  if (!createRes.ok) {
    const err = await createRes.json().catch(() => ({}));
    throw new Error(err?.error?.message || `Gagal membuat Google Sheet baru (${createRes.status}).`);
  }

  const created = await createRes.json();
  const spreadsheetId = created.spreadsheetId as string;
  const spreadsheetUrl = created.spreadsheetUrl as string;

  await syncToGoogleSpreadsheet(accessToken, spreadsheetId, 'Data Asesi', asesiList, jadwalList);

  return {
    spreadsheetId,
    spreadsheetUrl,
    title: created?.properties?.title || title
  };
};

export const syncToGoogleSpreadsheet = async (
  accessToken: string,
  spreadsheetId: string,
  asesiTabName: string,
  asesiList: Asesi[],
  jadwalList: JadwalUji[]
): Promise<void> => {
  // Verify metadata first and ensure tabs exist
  const meta = await fetchSpreadsheetMetadata(accessToken, spreadsheetId);
  const requests: any[] = [];

  if (!meta.sheetTabs.includes(asesiTabName)) {
    requests.push({ addSheet: { properties: { title: asesiTabName } } });
  }
  if (!meta.sheetTabs.includes('Jadwal Uji')) {
    requests.push({ addSheet: { properties: { title: 'Jadwal Uji' } } });
  }

  if (requests.length > 0) {
    await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ requests })
      }
    );
  }

  const safeAsesiTab = `'${asesiTabName.replace(/'/g, "''")}'`;
  const safeJadwalTab = `'Jadwal Uji'`;

  // Clear existing ranges first so stale rows don't linger
  await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values:batchClear`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        ranges: [`${safeAsesiTab}!A:Z`, `${safeJadwalTab}!A:Z`]
      })
    }
  );

  // Write updated matrices
  const writeRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values:batchUpdate`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: [
          {
            range: `${safeAsesiTab}!A1`,
            values: buildAsesiSheetMatrix(asesiList)
          },
          {
            range: `${safeJadwalTab}!A1`,
            values: buildJadwalSheetMatrix(jadwalList)
          }
        ]
      })
    }
  );

  if (!writeRes.ok) {
    const err = await writeRes.json().catch(() => ({}));
    throw new Error(
      err?.error?.message || `Gagal menyimpan data ke Google Sheet (${writeRes.status}).`
    );
  }
};

export const uploadXlsToDrive = async (
  accessToken: string,
  filename: string,
  asesiList: Asesi[],
  jadwalList: JadwalUji[]
): Promise<{ id: string; name: string; webViewLink?: string }> => {
  const bytes = buildAsesiJadwalXlsUint8Array(asesiList, jadwalList);
  const safeName = filename.toLowerCase().endsWith('.xls') ? filename : `${filename}.xls`;

  const metadata = {
    name: safeName,
    mimeType: 'application/vnd.ms-excel'
  };

  const form = new FormData();
  form.append(
    'metadata',
    new Blob([JSON.stringify(metadata)], { type: 'application/json' })
  );
  form.append(
    'file',
    new Blob([bytes.buffer as ArrayBuffer], { type: 'application/vnd.ms-excel' })
  );

  const res = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink',
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: form
    }
  );

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error?.message || `Gagal mengunggah file .xls ke Drive (${res.status}).`);
  }

  return await res.json();
};
