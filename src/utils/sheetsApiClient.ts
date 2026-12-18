import {
  Asesor,
  JadwalAsesiRecord,
  JadwalSesiRecord,
  JadwalUji,
  LspProfileConfig,
  Role,
  RoleMenuPermissions,
  SkemaSertifikasi,
  TUK,
  User
} from '../types';

export type SheetsTableName =
  | 'users'
  | 'asesi'
  | 'asesor'
  | 'skema'
  | 'tuk'
  | 'pendaftaran'
  | 'jadwal'
  | 'jadwal_asesor'
  | 'apl01'
  | 'apl02'
  | 'mapa'
  | 'asesmen'
  | 'dokumen'
  | 'log_aktivitas'
  | 'app_data';

export interface SheetsApiResponse<T = unknown> {
  ok?: boolean;
  success?: boolean;
  data?: T;
  error?: string;
  message?: string;
  code?: string;
  conflicts?: string[];
}

export interface SheetsHealthResult {
  service: string;
  spreadsheetName: string;
  tableCounts: Record<string, number>;
  serverTime: string;
}

export interface PublicLandingPayload {
  skema: SkemaSertifikasi[];
  tuk: TUK[];
  jadwal: JadwalUji[];
  asesorPublic: Asesor[];
  lspProfile: LspProfileConfig | null;
  rolePermissions: RoleMenuPermissions | null;
}

export interface ImpersonationOrigin {
  id: string;
  username: string;
  name: string;
  role: Role;
}

export interface LoginResponsePayload {
  token: string;
  expiresAt: string;
  user: User;
  mustChangePassword: boolean;
}

export interface ImpersonateResponsePayload {
  token: string;
  expiresAt: string;
  user: User;
  impersonatedBy: ImpersonationOrigin;
  exitedSimulation?: boolean;
}

export interface BootstrapDataPayload {
  user: User;
  spreadsheetName: string;
  tables: Record<SheetsTableName, Record<string, unknown>[]>;
}

const DEFAULT_API_URL = (import.meta.env?.VITE_API_URL || '').trim();

let runtimeApiUrlOverride: string | null = null;
let memorySessionToken: string | null = null;
let memoryCurrentUser: User | null = null;
let memorySessionExpiresAt: string | null = null;
let preservedAdminSession: {
  token: string;
  user: User;
  expiresAt: string | null;
} | null = null;
let memoryImpersonatedBy: ImpersonationOrigin | null = null;

// In-memory cache per tabel untuk memicu sinkronisasi komponen secara reaktif
const tableCache = new Map<string, Record<string, unknown>[]>();
const tableListeners = new Map<string, Set<(rows: Record<string, unknown>[]) => void>>();
const authListeners = new Set<(user: User | null) => void>();

export const setRuntimeApiUrlOverride = (url: string | null): void => {
  runtimeApiUrlOverride = url ? url.trim() : null;
};

export const getSheetsApiUrl = (): string => {
  if (runtimeApiUrlOverride) return runtimeApiUrlOverride;
  return DEFAULT_API_URL;
};

export const isSheetsApiConfigured = (): boolean => {
  const url = getSheetsApiUrl();
  return /^https:\/\/.+/i.test(url);
};

export const getApiSessionToken = (): string | null => memorySessionToken;

export const getAuthenticatedUser = (): User | null => memoryCurrentUser;

export const getSessionExpiresAt = (): string | null => memorySessionExpiresAt;

export const getImpersonationOrigin = (): ImpersonationOrigin | null => memoryImpersonatedBy;

export const isImpersonating = (): boolean => Boolean(memoryImpersonatedBy && preservedAdminSession);

export const isSheetsSessionActive = (): boolean => Boolean(memorySessionToken && memoryCurrentUser);

export const setMemoryAuthSession = (
  token: string | null,
  user: User | null,
  expiresAt: string | null = null
): void => {
  memorySessionToken = token;
  memoryCurrentUser = user;
  memorySessionExpiresAt = expiresAt;
  authListeners.forEach((cb) => cb(user));
};

export const subscribeAuthSession = (cb: (user: User | null) => void): (() => void) => {
  authListeners.add(cb);
  return () => {
    authListeners.delete(cb);
  };
};

export const getCachedTableRows = <T = Record<string, unknown>>(tableName: SheetsTableName): T[] =>
  (tableCache.get(tableName) || []) as T[];

export const setCachedTableRows = (
  tableName: SheetsTableName,
  rows: Record<string, unknown>[]
): void => {
  tableCache.set(tableName, rows);
  const listeners = tableListeners.get(tableName);
  if (listeners) {
    listeners.forEach((cb) => cb(rows));
  }
};

export const upsertCachedRecord = (
  tableName: SheetsTableName,
  record: Record<string, unknown>
): void => {
  const prev = tableCache.get(tableName) || [];
  const recId = String(record.id || '');
  if (!recId) return;
  const idx = prev.findIndex((item) => String(item.id || '') === recId);
  const next =
    idx >= 0 ? prev.map((item, i) => (i === idx ? record : item)) : [record, ...prev];
  setCachedTableRows(tableName, next);
};

export const removeCachedRecord = (tableName: SheetsTableName, id: string): void => {
  const prev = tableCache.get(tableName) || [];
  const next = prev.filter((item) => String(item.id || '') !== id);
  setCachedTableRows(tableName, next);
};

export const subscribeTableCache = <T = Record<string, unknown>>(
  tableName: SheetsTableName,
  onData: (rows: T[]) => void
): (() => void) => {
  if (!tableListeners.has(tableName)) {
    tableListeners.set(tableName, new Set());
  }
  const set = tableListeners.get(tableName)!;
  const handler = (rows: Record<string, unknown>[]) => onData(rows as T[]);
  set.add(handler);
  if (tableCache.has(tableName)) {
    onData((tableCache.get(tableName) || []) as T[]);
  }
  return () => {
    set.delete(handler);
  };
};

export const clearAllTableCaches = (): void => {
  tableCache.clear();
};

const callGasPost = async <T = unknown>(
  action: string,
  payload: Record<string, unknown> = {},
  options?: { requireAuth?: boolean; tokenOverride?: string }
): Promise<T> => {
  const apiUrl = getSheetsApiUrl();
  if (!apiUrl) {
    throw new Error(
      'VITE_API_URL belum dikonfigurasi. Tambahkan URL Google Apps Script Web App pada Environment Variables aplikasi.'
    );
  }

  const effectiveToken = options?.tokenOverride ?? memorySessionToken;
  const requireAuth = options?.requireAuth !== false;
  if (requireAuth && !effectiveToken) {
    throw new Error('Sesi login belum aktif. Silakan login terlebih dahulu.');
  }

  const bodyPayload: Record<string, unknown> = {
    action,
    ...payload
  };
  if (effectiveToken) {
    bodyPayload.token = effectiveToken;
  }

  const response = await fetch(apiUrl, {
    method: 'POST',
    headers: {
      // Gunakan text/plain agar tidak memicu CORS preflight OPTIONS pada Google Apps Script Web App
      'Content-Type': 'text/plain;charset=utf-8'
    },
    body: JSON.stringify(bodyPayload),
    redirect: 'follow'
  });

  if (!response.ok) {
    throw new Error(`Permintaan API gagal dengan status HTTP ${response.status}.`);
  }

  const rawText = await response.text();
  let parsed: SheetsApiResponse<T>;
  try {
    parsed = JSON.parse(rawText) as SheetsApiResponse<T>;
  } catch {
    throw new Error('Respons server Google Apps Script tidak berformat JSON yang valid.');
  }

  const isLegacyEnvelope = parsed.ok === undefined && typeof parsed.success === 'boolean';
  const isSuccess = parsed.ok === true || (isLegacyEnvelope && parsed.success === true);

  if (!isSuccess) {
    if (parsed.code === 'UNAUTHORIZED' && !options?.tokenOverride) {
      preservedAdminSession = null;
      memoryImpersonatedBy = null;
      setMemoryAuthSession(null, null, null);
      clearAllTableCaches();
    }
    const serverDetail = parsed.error || parsed.message || 'Terjadi kesalahan pada Google Apps Script API.';
    const finalMessage = isLegacyEnvelope
      ? `${serverDetail} (Web App Apps Script Anda belum menggunakan kode terbaru dari google-apps-script/Code.gs — perbarui skrip, jalankan initializeDatabase() & createInitialAdmin(), lalu Deploy New version).`
      : serverDetail;
    const err = new Error(finalMessage);
    (err as Error & { code?: string; conflicts?: string[] }).code = parsed.code;
    (err as Error & { code?: string; conflicts?: string[] }).conflicts = parsed.conflicts;
    throw err;
  }

  return (parsed.data !== undefined ? parsed.data : parsed) as T;
};

export const checkApiHealth = async (): Promise<SheetsHealthResult> => {
  const apiUrl = getSheetsApiUrl();
  if (!apiUrl) {
    throw new Error('VITE_API_URL belum dikonfigurasi.');
  }
  const sep = apiUrl.includes('?') ? '&' : '?';
  const res = await fetch(`${apiUrl}${sep}action=health`, {
    method: 'GET',
    redirect: 'follow'
  });
  if (!res.ok) {
    throw new Error(`Health check gagal (HTTP ${res.status}).`);
  }
  const parsed = (await res.json()) as SheetsApiResponse<SheetsHealthResult & Record<string, unknown>> &
    SheetsHealthResult;
  const isLegacyEnvelope = parsed.ok === undefined && typeof parsed.success === 'boolean';
  const isSuccess = parsed.ok === true || (isLegacyEnvelope && parsed.success === true);
  if (!isSuccess) {
    throw new Error(parsed.error || parsed.message || 'Health check Apps Script gagal.');
  }
  const payload = (parsed.data || parsed) as Partial<SheetsHealthResult> & Record<string, unknown>;
  if (isLegacyEnvelope && payload.service !== 'lsp-unindra-gas-api') {
    throw new Error(
      `Endpoint aktif (${String(payload.application || 'Apps Script')} v${String(payload.version || '1.0.0')}), namun belum memakai kode terbaru google-apps-script/Code.gs. Salin file google-apps-script/Code.gs ke Apps Script Editor lalu Deploy New version.`
    );
  }
  return {
    service: String(payload.service || 'lsp-unindra-gas-api'),
    spreadsheetName: String(payload.spreadsheetName || 'DATABASE_LSP_UNINDRA'),
    tableCounts: (payload.tableCounts as Record<string, number>) || {},
    serverTime: String(payload.serverTime || new Date().toISOString())
  };
};

export const fetchPublicLandingData = async (): Promise<PublicLandingPayload> => {
  return callGasPost<PublicLandingPayload>('publicLanding', {}, { requireAuth: false });
};

export const loginWithSheetsApi = async (params: {
  identifier: string;
  password: string;
  expectedRole?: Role;
}): Promise<LoginResponsePayload> => {
  preservedAdminSession = null;
  memoryImpersonatedBy = null;
  const result = await callGasPost<LoginResponsePayload>(
    'login',
    {
      identifier: params.identifier.trim(),
      password: params.password,
      expectedRole: params.expectedRole
    },
    { requireAuth: false }
  );
  setMemoryAuthSession(result.token, result.user, result.expiresAt);
  return result;
};

export const impersonateUserViaSheetsApi = async (params: {
  targetUserId?: string;
  targetRole?: Role;
  identifier?: string;
}): Promise<ImpersonateResponsePayload> => {
  if (!memorySessionToken || !memoryCurrentUser) {
    throw new Error('Sesi Administrator belum aktif.');
  }

  const adminSess =
    preservedAdminSession ||
    (memoryCurrentUser.role === 'admin'
      ? {
          token: memorySessionToken,
          user: memoryCurrentUser,
          expiresAt: memorySessionExpiresAt
        }
      : null);

  if (!adminSess) {
    throw new Error('Hanya Administrator yang dapat melakukan simulasi masuk ke akun pengguna lain.');
  }

  if (params.targetUserId && params.targetUserId === adminSess.user.id) {
    const restored = await exitImpersonationViaSheetsApi();
    if (restored) {
      return {
        token: adminSess.token,
        expiresAt: adminSess.expiresAt || '',
        user: restored,
        impersonatedBy: {
          id: adminSess.user.id,
          username: adminSess.user.username,
          name: adminSess.user.name,
          role: adminSess.user.role
        },
        exitedSimulation: true
      };
    }
    throw new Error('Anda sudah sedang login menggunakan akun Administrator ini.');
  }

  const result = await callGasPost<ImpersonateResponsePayload>(
    'impersonateUser',
    {
      targetUserId: params.targetUserId,
      targetRole: params.targetRole,
      identifier: params.identifier
    },
    { tokenOverride: adminSess.token }
  );

  const prevSimToken = preservedAdminSession ? memorySessionToken : null;
  preservedAdminSession = adminSess;
  const origin: ImpersonationOrigin = result.impersonatedBy || {
    id: adminSess.user.id,
    username: adminSess.user.username,
    name: adminSess.user.name,
    role: adminSess.user.role
  };
  memoryImpersonatedBy = origin;

  const simUser: User = {
    ...result.user,
    mustChangePassword: false,
    impersonatedBy: origin
  };

  clearAllTableCaches();
  setMemoryAuthSession(result.token, simUser, result.expiresAt);

  if (prevSimToken && prevSimToken !== adminSess.token && isSheetsApiConfigured()) {
    void callGasPost('logout', {}, { requireAuth: false, tokenOverride: prevSimToken }).catch(() => {});
  }

  return {
    ...result,
    user: simUser,
    impersonatedBy: origin
  };
};

export const exitImpersonationViaSheetsApi = async (): Promise<User | null> => {
  if (!preservedAdminSession) return null;
  const adminSess = preservedAdminSession;
  const prevSimToken = memorySessionToken;

  try {
    const res = await callGasPost<{ user: User }>(
      'validateSession',
      {},
      { tokenOverride: adminSess.token }
    );
    preservedAdminSession = null;
    memoryImpersonatedBy = null;
    clearAllTableCaches();
    setMemoryAuthSession(adminSess.token, res.user, adminSess.expiresAt);

    if (prevSimToken && prevSimToken !== adminSess.token && isSheetsApiConfigured()) {
      void callGasPost('logout', {}, { requireAuth: false, tokenOverride: prevSimToken }).catch(() => {});
    }
    return res.user;
  } catch (err) {
    preservedAdminSession = null;
    memoryImpersonatedBy = null;
    clearAllTableCaches();
    setMemoryAuthSession(null, null, null);
    throw err;
  }
};

export const logoutFromSheetsApi = async (): Promise<void> => {
  const activeToken = memorySessionToken;
  const adminToken = preservedAdminSession?.token || null;
  try {
    if (activeToken && isSheetsApiConfigured()) {
      await callGasPost('logout', {}, { requireAuth: false, tokenOverride: activeToken });
    }
    if (adminToken && adminToken !== activeToken && isSheetsApiConfigured()) {
      await callGasPost('logout', {}, { requireAuth: false, tokenOverride: adminToken }).catch(() => {});
    }
  } finally {
    preservedAdminSession = null;
    memoryImpersonatedBy = null;
    setMemoryAuthSession(null, null, null);
    clearAllTableCaches();
  }
};

export const validateSheetsSession = async (): Promise<User | null> => {
  if (!memorySessionToken || !isSheetsApiConfigured()) return null;
  try {
    const res = await callGasPost<{ user: User; mustChangePassword: boolean }>('validateSession');
    if (res.user?.impersonatedBy) {
      memoryImpersonatedBy = res.user.impersonatedBy;
    }
    setMemoryAuthSession(memorySessionToken, res.user, memorySessionExpiresAt);
    return res.user;
  } catch {
    preservedAdminSession = null;
    memoryImpersonatedBy = null;
    setMemoryAuthSession(null, null, null);
    return null;
  }
};

export const changePasswordViaSheetsApi = async (params: {
  currentPassword: string;
  newPassword: string;
}): Promise<User> => {
  const res = await callGasPost<{ user: User }>('changePassword', {
    currentPassword: params.currentPassword,
    newPassword: params.newPassword
  });
  setMemoryAuthSession(memorySessionToken, res.user, memorySessionExpiresAt);
  upsertCachedRecord('users', res.user as unknown as Record<string, unknown>);
  return res.user;
};

export const adminResetUserPasswordViaSheetsApi = async (params: {
  userId: string;
  newPassword?: string;
  mustChangePassword?: boolean;
}): Promise<{ user: User; temporaryPassword?: string }> => {
  const res = await callGasPost<{ user: User; temporaryPassword?: string }>(
    'adminResetUserPassword',
    params
  );
  upsertCachedRecord('users', res.user as unknown as Record<string, unknown>);
  return res;
};

export const fetchBootstrapData = async (): Promise<BootstrapDataPayload> => {
  const data = await callGasPost<BootstrapDataPayload>('getBootstrapData');
  if (data.user) {
    setMemoryAuthSession(memorySessionToken, data.user, memorySessionExpiresAt);
  }
  if (data.tables) {
    (Object.keys(data.tables) as SheetsTableName[]).forEach((tbl) => {
      setCachedTableRows(tbl, data.tables[tbl] || []);
    });
  }
  return data;
};

export const fetchTable = async <T = Record<string, unknown>>(
  tableName: SheetsTableName
): Promise<T[]> => {
  const rows = await callGasPost<T[]>('getTable', { tableName });
  setCachedTableRows(tableName, rows as unknown as Record<string, unknown>[]);
  return rows;
};

export const upsertRecord = async <T = Record<string, unknown>>(
  tableName: SheetsTableName,
  record: T
): Promise<{ record: T; temporaryPassword?: string }> => {
  const res = await callGasPost<{ record: T; temporaryPassword?: string }>('upsertRecord', {
    tableName,
    record
  });
  upsertCachedRecord(tableName, res.record as unknown as Record<string, unknown>);
  return res;
};

export const createRecord = async <T = Record<string, unknown>>(
  tableName: SheetsTableName,
  record: T
): Promise<{ record: T; temporaryPassword?: string }> => {
  const res = await callGasPost<{ record: T; temporaryPassword?: string }>('createRecord', {
    tableName,
    record
  });
  upsertCachedRecord(tableName, res.record as unknown as Record<string, unknown>);
  return res;
};

export const updateRecord = async <T = Record<string, unknown>>(
  tableName: SheetsTableName,
  record: T
): Promise<{ record: T; temporaryPassword?: string }> => {
  const res = await callGasPost<{ record: T; temporaryPassword?: string }>('updateRecord', {
    tableName,
    record
  });
  upsertCachedRecord(tableName, res.record as unknown as Record<string, unknown>);
  return res;
};

export const deleteRecord = async (tableName: SheetsTableName, id: string): Promise<void> => {
  await callGasPost('deleteRecord', { tableName, id });
  removeCachedRecord(tableName, id);
};

export const syncTableRecords = async <T = Record<string, unknown>>(
  tableName: SheetsTableName,
  records: T[],
  options?: { allowDeletes?: boolean; recordType?: string }
): Promise<{
  records: T[];
  temporaryPasswords?: { id: string; username: string; temporaryPassword: string }[];
}> => {
  const res = await callGasPost<{
    records: T[];
    temporaryPasswords?: { id: string; username: string; temporaryPassword: string }[];
  }>('syncTable', {
    tableName,
    records,
    allowDeletes: options?.allowDeletes !== false,
    recordType: options?.recordType
  });
  setCachedTableRows(tableName, res.records as unknown as Record<string, unknown>[]);
  return res;
};

export const saveScheduleBatchViaApi = async (params: {
  jadwals: JadwalUji[];
  sesiItems: JadwalSesiRecord[];
  jadwalAsesiItems: JadwalAsesiRecord[];
  skipConflictCheck?: boolean;
}): Promise<{
  ok: boolean;
  savedJadwalCount: number;
  savedSesiCount: number;
  savedAsesiCount: number;
}> => {
  const res = await callGasPost<{
    ok: boolean;
    savedJadwalCount: number;
    savedSesiCount: number;
    savedAsesiCount: number;
  }>('saveScheduleBatch', params);
  await Promise.all([fetchTable('jadwal'), fetchTable('jadwal_asesor')]);
  return res;
};

export const submitIa05AttemptViaApi = async <T = Record<string, unknown>>(
  attempt: T
): Promise<T> => {
  const res = await callGasPost<{ record: T }>('submitIa05Attempt', { attempt });
  upsertCachedRecord('asesmen', res.record as unknown as Record<string, unknown>);
  return res.record;
};
