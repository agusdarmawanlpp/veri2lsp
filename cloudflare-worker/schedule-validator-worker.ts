/**
 * Cloudflare Worker — LSP UNINDRA Schedule Validator & Atomic Commit API
 *
 * Responsibilities:
 * 1. Verifies caller Firebase Authentication ID Token (RS256 via Google JWKS + Web Crypto API).
 * 2. Reads caller role from Firestore (`master_users` / `user_email_index`) and enforces Admin / Admin TUK / Admin LSP access.
 * 3. Queries Firestore (`asesor_skema`, `master_asesor`, `master_asesi`, `master_skema`, `master_tuk`, `jadwal_sesi`, `jadwal_asesi`)
 *    via Firestore REST API using the caller's Firebase Bearer token (zero service account key stored in client/repo).
 * 4. Validates:
 *    - Assessor <-> Skema relation in `asesor_skema` (status Aktif & valid certificate date)
 *    - Verified Asesi eligibility (`Terverifikasi`)
 *    - Capacity bounds (`terdaftar <= kuota` & `kuota <= tuk.kapasitas`)
 *    - Time-slot conflicts for Assessors, TUK rooms, and Asesi
 * 5. On `POST /api/schedule/commit`, executes batch commit to Firestore (`jadwal_uji`, `jadwal_sesi`, `jadwal_asesi`).
 */

export interface Env {
  FIREBASE_PROJECT_ID?: string;
  FIRESTORE_DATABASE_ID?: string;
  ALLOWED_ORIGIN?: string;
  APPS_SCRIPT_WEBHOOK_URL?: string;
  APPS_SCRIPT_API_SECRET?: string;
}

const DEFAULT_PROJECT_ID = 'gen-lang-client-0808739002';
const DEFAULT_DATABASE_ID = 'ai-studio-versi2remixlspun-87e6e57f-9e85-4482-955b-21c66126def0';
const GOOGLE_JWKS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

interface JwkKey {
  kid: string;
  kty: string;
  alg?: string;
  use?: string;
  n?: string;
  e?: string;
  x5c?: string[];
}

interface VerifiedFirebaseToken {
  uid: string;
  email: string;
  claims: Record<string, unknown>;
}

const jwksCache: { keys: Record<string, JwkKey>; expiresAt: number } = {
  keys: {},
  expiresAt: 0
};

const base64UrlToUint8Array = (input: string): Uint8Array => {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(input.length / 4) * 4, '=');
  const raw = atob(padded);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) {
    bytes[i] = raw.charCodeAt(i);
  }
  return bytes;
};

const decodeJsonSegment = <T>(segment: string): T => {
  const bytes = base64UrlToUint8Array(segment);
  const text = new TextDecoder().decode(bytes);
  return JSON.parse(text) as T;
};

const fetchGoogleJwks = async (): Promise<Record<string, JwkKey>> => {
  if (Date.now() < jwksCache.expiresAt && Object.keys(jwksCache.keys).length > 0) {
    return jwksCache.keys;
  }
  const resp = await fetch(GOOGLE_JWKS_URL);
  if (!resp.ok) {
    throw new Error(`Gagal mengambil Google JWKS (${resp.status})`);
  }
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = /max-age=(\d+)/i.exec(cacheControl);
  const ttlMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 300_000;

  const data = (await resp.json()) as { keys?: JwkKey[] };
  const map: Record<string, JwkKey> = {};
  (data.keys || []).forEach((k) => {
    if (k.kid) map[k.kid] = k;
  });

  jwksCache.keys = map;
  jwksCache.expiresAt = Date.now() + ttlMs;
  return map;
};

const verifyFirebaseIdToken = async (
  idToken: string,
  projectId: string
): Promise<VerifiedFirebaseToken> => {
  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Format Bearer token tidak valid.');
  }
  const [headerSeg, payloadSeg, sigSeg] = parts;
  const header = decodeJsonSegment<{ alg?: string; kid?: string }>(headerSeg);
  const payload = decodeJsonSegment<Record<string, unknown>>(payloadSeg);

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Algoritma atau KID token Firebase tidak valid.');
  }

  const keys = await fetchGoogleJwks();
  const jwk = keys[header.kid];
  if (!jwk) {
    throw new Error('Kunci publik Firebase tidak ditemukan pada JWKS.');
  }

  const cryptoKey = await crypto.subtle.importKey(
    'jwk',
    { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: 'RS256', ext: true },
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['verify']
  );

  const signedBytes = new TextEncoder().encode(`${headerSeg}.${payloadSeg}`);
  const signatureBytes = base64UrlToUint8Array(sigSeg);
  const verified = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', cryptoKey, signatureBytes, signedBytes);
  if (!verified) {
    throw new Error('Tanda tangan token Firebase tidak valid.');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const exp = Number(payload.exp || 0);
  const iat = Number(payload.iat || 0);
  const iss = String(payload.iss || '');
  const aud = String(payload.aud || '');
  const sub = String(payload.sub || '');

  if (exp <= nowSec) throw new Error('Token Firebase sudah kedaluwarsa.');
  if (iat > nowSec + 300) throw new Error('Timestamp token Firebase tidak valid.');
  if (aud !== projectId) throw new Error('Audience token Firebase tidak cocok.');
  if (iss !== `https://securetoken.google.com/${projectId}`) {
    throw new Error('Issuer token Firebase tidak cocok.');
  }
  if (!sub) throw new Error('Subject UID token kosong.');

  return {
    uid: sub,
    email: typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '',
    claims: payload
  };
};

// Minimal Firestore REST value decoder
const fromFirestoreValue = (val: Record<string, unknown> | undefined): unknown => {
  if (!val) return undefined;
  if ('stringValue' in val) return String(val.stringValue);
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('nullValue' in val) return null;
  if ('timestampValue' in val) return String(val.timestampValue);
  if ('arrayValue' in val) {
    const arr = val.arrayValue as { values?: Record<string, unknown>[] };
    return (arr.values || []).map((v) => fromFirestoreValue(v));
  }
  if ('mapValue' in val) {
    const map = val.mapValue as { fields?: Record<string, Record<string, unknown>> };
    const out: Record<string, unknown> = {};
    Object.entries(map.fields || {}).forEach(([k, v]) => {
      out[k] = fromFirestoreValue(v);
    });
    return out;
  }
  return undefined;
};

const toFirestoreValue = (val: unknown): Record<string, unknown> => {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'string') return { stringValue: val };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
  }
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map((item) => toFirestoreValue(item)) } };
  }
  if (typeof val === 'object') {
    const fields: Record<string, Record<string, unknown>> = {};
    Object.entries(val as Record<string, unknown>).forEach(([k, v]) => {
      if (v !== undefined) fields[k] = toFirestoreValue(v);
    });
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
};

const decodeFirestoreDoc = (docObj: {
  name?: string;
  fields?: Record<string, Record<string, unknown>>;
}): Record<string, unknown> => {
  const out: Record<string, unknown> = {};
  if (docObj.name) {
    const parts = docObj.name.split('/');
    out.__docId = parts[parts.length - 1];
  }
  Object.entries(docObj.fields || {}).forEach(([k, v]) => {
    out[k] = fromFirestoreValue(v);
  });
  return out;
};

const firestoreBaseUrl = (projectId: string, dbId: string) =>
  `https://firestore.googleapis.com/v1/projects/${projectId}/databases/${dbId}/documents`;

const listFirestoreCollection = async (
  projectId: string,
  dbId: string,
  colName: string,
  bearerToken: string
): Promise<Record<string, unknown>[]> => {
  const url = `${firestoreBaseUrl(projectId, dbId)}/${colName}?pageSize=300`;
  const resp = await fetch(url, {
    headers: { Authorization: `Bearer ${bearerToken}` }
  });
  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Firestore read ${colName} failed (${resp.status}): ${errText}`);
  }
  const json = (await resp.json()) as {
    documents?: { name?: string; fields?: Record<string, Record<string, unknown>> }[];
  };
  return (json.documents || []).map(decodeFirestoreDoc);
};

const getFirestoreDoc = async (
  projectId: string,
  dbId: string,
  path: string,
  bearerToken: string
): Promise<Record<string, unknown> | null> => {
  const url = `${firestoreBaseUrl(projectId, dbId)}/${path}`;
  const resp = await fetch(url, {
    headers: { Authorization: `Bearer ${bearerToken}` }
  });
  if (resp.status === 404) return null;
  if (!resp.ok) return null;
  const json = (await resp.json()) as {
    name?: string;
    fields?: Record<string, Record<string, unknown>>;
  };
  return decodeFirestoreDoc(json);
};

interface ProposedSesiPayload {
  id: string;
  jadwalId: string;
  kodeJadwal: string;
  skemaId: string;
  namaSkema: string;
  tukId?: string;
  tukNama: string;
  tanggalUji: string;
  sesiKe: number;
  waktuMulai: string;
  waktuSelesai: string;
  durasiMenit: number;
  kuota: number;
  terdaftar: number;
  asesorId?: string;
  asesorName: string;
  status: string;
}

interface ProposedPesertaPayload {
  id: string;
  jadwalId: string;
  jadwalSesiId: string;
  kodeJadwal: string;
  asesiId: string;
  asesiName: string;
  skemaId: string;
  namaSkema: string;
  asesorId?: string;
  asesorName: string;
  tukId?: string;
  tukNama: string;
  tanggalUji: string;
  waktuMulai: string;
  waktuSelesai: string;
  sesiKe: number;
  statusVerifikasi: string;
  statusPenjadwalan: string;
}

const toMin = (hhmm: string): number => {
  const m = /^(\d{1,2}):(\d{2})$/.exec((hhmm || '').trim());
  if (!m) return 480;
  return Number(m[1]) * 60 + Number(m[2]);
};

const overlap = (a1: number, a2: number, b1: number, b2: number): boolean => a1 < b2 && b1 < a2;

const validateProposalAgainstFirestore = async (params: {
  projectId: string;
  dbId: string;
  bearerToken: string;
  skemaId: string;
  replaceAutoIds: string[];
  sesiList: ProposedSesiPayload[];
  pesertaList: ProposedPesertaPayload[];
}): Promise<{ valid: boolean; errors: string[]; warnings: string[] }> => {
  const { projectId, dbId, bearerToken, skemaId, replaceAutoIds, sesiList, pesertaList } = params;
  const errors: string[] = [];
  const warnings: string[] = [];

  const [asesorSkemaDocs, asesorDocs, asesiDocs, tukDocs, existingSesiDocs, existingPesertaDocs] =
    await Promise.all([
      listFirestoreCollection(projectId, dbId, 'asesor_skema', bearerToken),
      listFirestoreCollection(projectId, dbId, 'master_asesor', bearerToken),
      listFirestoreCollection(projectId, dbId, 'master_asesi', bearerToken),
      listFirestoreCollection(projectId, dbId, 'master_tuk', bearerToken),
      listFirestoreCollection(projectId, dbId, 'jadwal_sesi', bearerToken),
      listFirestoreCollection(projectId, dbId, 'jadwal_asesi', bearerToken)
    ]);

  const replaceSet = new Set(replaceAutoIds);
  const activeSesi = existingSesiDocs.filter((s) => !replaceSet.has(String(s.jadwalId || '')));
  const activePeserta = existingPesertaDocs.filter(
    (p) => !replaceSet.has(String(p.jadwalId || '')) && String(p.statusPenjadwalan || '') !== 'Dibatalkan'
  );

  const asesorById = new Map<string, Record<string, unknown>>();
  asesorDocs.forEach((a) => asesorById.set(String(a.id || a.__docId), a));

  const asesiById = new Map<string, Record<string, unknown>>();
  asesiDocs.forEach((a) => asesiById.set(String(a.id || a.__docId), a));

  const tukById = new Map<string, Record<string, unknown>>();
  tukDocs.forEach((t) => tukById.set(String(t.id || t.__docId), t));

  sesiList.forEach((sesi) => {
    if (sesi.terdaftar > sesi.kuota) {
      errors.push(`Sesi ${sesi.kodeJadwal}: terdaftar (${sesi.terdaftar}) melebihi kuota (${sesi.kuota}).`);
    }

    const tuk = sesi.tukId ? tukById.get(sesi.tukId) : undefined;
    if (tuk && sesi.kuota > Number(tuk.kapasitas || sesi.kuota)) {
      errors.push(
        `Sesi ${sesi.kodeJadwal}: kuota (${sesi.kuota}) melebihi kapasitas TUK ${tuk.namaTUK} (${tuk.kapasitas}).`
      );
    }

    // Check assessor competence relation & expiry in asesor_skema
    const rel = asesorSkemaDocs.find(
      (r) =>
        String(r.asesorId || '') === String(sesi.asesorId || '') &&
        String(r.skemaId || '') === String(sesi.skemaId || skemaId) &&
        String(r.status || 'Aktif') === 'Aktif'
    );
    const asr = sesi.asesorId ? asesorById.get(sesi.asesorId) : undefined;

    if (!rel) {
      errors.push(
        `Sesi ${sesi.kodeJadwal}: Asesor ${sesi.asesorName} tidak memiliki relasi aktif di asesor_skema untuk skema ${sesi.namaSkema}.`
      );
    } else {
      const exp = String(rel.tanggalSertifikatBerakhir || asr?.kompetensiTeknisTanggalBerakhir || '');
      if (exp && /^\d{4}-\d{2}-\d{2}$/.test(exp) && exp < sesi.tanggalUji) {
        errors.push(
          `Sesi ${sesi.kodeJadwal}: Sertifikat kompetensi asesor ${sesi.asesorName} kedaluwarsa (${exp} < ${sesi.tanggalUji}).`
        );
      }
    }

    if (asr && String(asr.status || '') !== 'Aktif') {
      errors.push(`Sesi ${sesi.kodeJadwal}: Status asesor ${sesi.asesorName} bukan Aktif.`);
    }

    // Overlap checks against existing active sessions
    const sStart = toMin(sesi.waktuMulai);
    const sEnd = toMin(sesi.waktuSelesai);
    activeSesi.forEach((other) => {
      if (String(other.tanggalUji || '') !== sesi.tanggalUji) return;
      const oStart = toMin(String(other.waktuMulai || '08:00'));
      const oEnd = toMin(String(other.waktuSelesai || '12:00'));
      if (!overlap(sStart, sEnd, oStart, oEnd)) return;

      if (sesi.asesorId && String(other.asesorId || '') === sesi.asesorId) {
        errors.push(
          `Bentrok asesor ${sesi.asesorName} pada ${sesi.tanggalUji} ${sesi.waktuMulai}–${sesi.waktuSelesai} dengan ${other.kodeJadwal}.`
        );
      }
      if (
        (sesi.tukId && String(other.tukId || '') === sesi.tukId) ||
        String(other.tukNama || '').toLowerCase() === sesi.tukNama.toLowerCase()
      ) {
        errors.push(
          `Bentrok TUK ${sesi.tukNama} pada ${sesi.tanggalUji} ${sesi.waktuMulai}–${sesi.waktuSelesai} dengan ${other.kodeJadwal}.`
        );
      }
    });
  });

  // Verify every asesi in pesertaList is Terverifikasi & non-overlapping
  pesertaList.forEach((p) => {
    const asesiDoc = asesiById.get(p.asesiId);
    if (!asesiDoc) {
      errors.push(`Asesi ${p.asesiName} (${p.asesiId}) tidak ditemukan di master_asesi.`);
      return;
    }
    const apl01 = String(asesiDoc.statusAPL01 || '').toLowerCase();
    const verif = String(asesiDoc.statusVerifikasi || '').toLowerCase();
    const isVerified =
      apl01 === 'terverifikasi' ||
      (!apl01.includes('tolak') &&
        !apl01.includes('pending') &&
        !apl01.includes('draft') &&
        (verif.includes('verif') || verif.includes('terima') || verif.includes('valid')));
    if (!isVerified) {
      errors.push(`Asesi ${p.asesiName} berstatus "${asesiDoc.statusAPL01}" (belum Terverifikasi).`);
    }

    const pStart = toMin(p.waktuMulai);
    const pEnd = toMin(p.waktuSelesai);
    activePeserta.forEach((other) => {
      if (String(other.asesiId || '') !== p.asesiId) return;
      if (String(other.tanggalUji || '') !== p.tanggalUji) return;
      const oStart = toMin(String(other.waktuMulai || '08:00'));
      const oEnd = toMin(String(other.waktuSelesai || '12:00'));
      if (overlap(pStart, pEnd, oStart, oEnd)) {
        errors.push(
          `Bentrok jadwal asesi ${p.asesiName} pada ${p.tanggalUji} ${p.waktuMulai}–${p.waktuSelesai}.`
        );
      }
    });
  });

  return {
    valid: errors.length === 0,
    errors,
    warnings
  };
};

const corsHeaders = (origin: string) => ({
  'Access-Control-Allow-Origin': origin,
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Content-Type': 'application/json'
});

const isSafeUrlOrPdf = (val: unknown): boolean => {
  if (typeof val !== 'string') return false;
  if (val.length > 700_000) return false;
  return (
    val === '' ||
    val.startsWith('https://') ||
    val.startsWith('data:application/pdf;base64,')
  );
};

const callAppsScript = async (
  env: Env,
  payload: Record<string, unknown>
): Promise<{ ok: boolean; status: number; data: Record<string, unknown> }> => {
  const webhookUrl = (env.APPS_SCRIPT_WEBHOOK_URL || '').trim();
  const apiSecret = (env.APPS_SCRIPT_API_SECRET || '').trim();
  if (!webhookUrl || !apiSecret) {
    return {
      ok: false,
      status: 503,
      data: {
        configured: false,
        ok: false,
        error:
          'Google Apps Script API (APPS_SCRIPT_WEBHOOK_URL / APPS_SCRIPT_API_SECRET) belum dikonfigurasi pada Cloudflare Worker.'
      }
    };
  }

  const resp = await fetch(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...payload, secret: apiSecret })
  });

  const text = await resp.text();
  let parsed: Record<string, unknown> = {};
  try {
    parsed = JSON.parse(text) as Record<string, unknown>;
  } catch {
    parsed = { ok: false, error: `Respons Apps Script bukan JSON valid (${resp.status}).` };
  }

  if (!resp.ok || parsed.ok === false) {
    return {
      ok: false,
      status: resp.ok ? 400 : resp.status,
      data: { configured: true, ok: false, error: String(parsed.error || 'Gagal menghubungi Google Apps Script.') }
    };
  }

  return { ok: true, status: 200, data: { configured: true, ...parsed } };
};

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const allowedOrigin = env.ALLOWED_ORIGIN || '*';
    const headers = corsHeaders(allowedOrigin);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers });
    }

    const url = new URL(request.url);
    if (request.method === 'GET' && url.pathname === '/health') {
      return new Response(
        JSON.stringify({
          ok: true,
          service: 'lsp-unindra-schedule-validator',
          sheetsApiConfigured: Boolean(env.APPS_SCRIPT_WEBHOOK_URL && env.APPS_SCRIPT_API_SECRET)
        }),
        { status: 200, headers }
      );
    }

    const isScheduleRoute =
      request.method === 'POST' &&
      (url.pathname === '/api/schedule/validate' || url.pathname === '/api/schedule/commit');
    const isSheetsRoute = url.pathname.startsWith('/api/sheets/');

    if (!isScheduleRoute && !isSheetsRoute) {
      return new Response(JSON.stringify({ error: 'Endpoint tidak ditemukan.' }), {
        status: 404,
        headers
      });
    }

    const authHeader = request.headers.get('Authorization') || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      return new Response(JSON.stringify({ error: 'Authorization Bearer ID token wajib disertakan.' }), {
        status: 401,
        headers
      });
    }

    const projectId = env.FIREBASE_PROJECT_ID || DEFAULT_PROJECT_ID;
    const dbId = env.FIRESTORE_DATABASE_ID || DEFAULT_DATABASE_ID;

    try {
      const verified = await verifyFirebaseIdToken(token, projectId);

      // Verify caller role in Firestore
      const callerDoc =
        (await getFirestoreDoc(projectId, dbId, `master_users/${verified.uid}`, token)) ||
        (verified.email
          ? await getFirestoreDoc(projectId, dbId, `user_email_index/${verified.email}`, token)
          : null);

      const callerRole = String(callerDoc?.role || '');
      const callerStatus = String(callerDoc?.status || 'Aktif');
      const isActiveAccount = callerStatus !== 'Nonaktif';
      const isAuthorizedStaff =
        isActiveAccount &&
        (callerRole === 'admin' ||
          callerRole === 'adminTUK' ||
          callerRole === 'pimpinan' ||
          verified.email === 'agusdarmawanlpp@gmail.com');

      if (isSheetsRoute) {
        if (!isActiveAccount) {
          return new Response(JSON.stringify({ error: 'Akun Anda berstatus Nonaktif.' }), {
            status: 403,
            headers
          });
        }

        if (request.method === 'GET' && url.pathname === '/api/sheets/skema') {
          const res = await callAppsScript(env, { action: 'listAll' });
          if (!res.ok) {
            return new Response(JSON.stringify(res.data), { status: res.status, headers });
          }

          const allSkema = Array.isArray(res.data.skema_sertifikasi)
            ? (res.data.skema_sertifikasi as Record<string, unknown>[])
            : [];
          const allUnits = Array.isArray(res.data.skema_unit_kompetensi)
            ? (res.data.skema_unit_kompetensi as Record<string, unknown>[])
            : [];
          const allRelasi = Array.isArray(res.data.skema_asesor)
            ? (res.data.skema_asesor as Record<string, unknown>[])
            : [];
          const allDokumen = Array.isArray(res.data.skema_dokumen)
            ? (res.data.skema_dokumen as Record<string, unknown>[])
            : [];

          let filteredSkema = allSkema;
          if (!isAuthorizedStaff) {
            if (callerRole === 'asesor') {
              const asesorSkemaDocs = await listFirestoreCollection(projectId, dbId, 'asesor_skema', token);
              const allowedIds = new Set(
                asesorSkemaDocs
                  .filter(
                    (r) =>
                      String(r.status || 'Aktif') === 'Aktif' &&
                      (String(r.asesorEmail || '').toLowerCase() === verified.email ||
                        String(r.asesorId || '') === String(callerDoc?.asesorId || ''))
                  )
                  .map((r) => String(r.skemaId || ''))
              );
              filteredSkema = allSkema.filter((s) => allowedIds.has(String(s.skema_id || '')));
            } else {
              filteredSkema = allSkema.filter((s) => String(s.status || '') === 'Aktif');
            }
          }

          const allowedSkemaSet = new Set(filteredSkema.map((s) => String(s.skema_id || '')));
          return new Response(
            JSON.stringify({
              ok: true,
              configured: true,
              spreadsheetName: res.data.spreadsheetName || '',
              skema_sertifikasi: filteredSkema,
              skema_unit_kompetensi: allUnits.filter((u) => allowedSkemaSet.has(String(u.skema_id || ''))),
              skema_asesor: allRelasi.filter((r) => allowedSkemaSet.has(String(r.skema_id || ''))),
              skema_dokumen: allDokumen.filter((d) => allowedSkemaSet.has(String(d.skema_id || '')))
            }),
            { status: 200, headers }
          );
        }

        if (!isAuthorizedStaff) {
          return new Response(
            JSON.stringify({ error: 'Hanya Admin / Admin TUK / Admin LSP yang diizinkan mengubah Master Skema.' }),
            { status: 403, headers }
          );
        }

        const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;

        if (url.pathname === '/api/sheets/skema' && request.method === 'POST') {
          const skema = (body.skema || {}) as Record<string, unknown>;
          if (!String(skema.skema_id || '').trim() || !String(skema.nama_skema || '').trim()) {
            return new Response(JSON.stringify({ error: 'skema_id dan nama_skema wajib diisi.' }), {
              status: 400,
              headers
            });
          }
          if (skema.dokumen_skema_pdf && !isSafeUrlOrPdf(skema.dokumen_skema_pdf)) {
            return new Response(JSON.stringify({ error: 'Format dokumen PDF skema tidak diizinkan.' }), {
              status: 400,
              headers
            });
          }
          const res = await callAppsScript(env, { action: 'upsertSkema', skema });
          return new Response(JSON.stringify(res.data), { status: res.status, headers });
        }

        if (url.pathname === '/api/sheets/skema' && request.method === 'DELETE') {
          const skemaId = String(body.skema_id || url.searchParams.get('skema_id') || '').trim();
          if (!skemaId) {
            return new Response(JSON.stringify({ error: 'skema_id wajib diisi.' }), {
              status: 400,
              headers
            });
          }
          const res = await callAppsScript(env, { action: 'deleteSkema', skema_id: skemaId });
          return new Response(JSON.stringify(res.data), { status: res.status, headers });
        }

        if (url.pathname === '/api/sheets/unit' && request.method === 'POST') {
          const res = await callAppsScript(env, {
            action: 'syncUnitsBySkema',
            skema_id: String(body.skema_id || ''),
            units: Array.isArray(body.units) ? body.units : []
          });
          return new Response(JSON.stringify(res.data), { status: res.status, headers });
        }

        if (url.pathname === '/api/sheets/asesor-skema' && request.method === 'POST') {
          const action = body.action === 'deleteRelasi' ? 'deleteRelasi' : 'upsertRelasi';
          const res = await callAppsScript(env, {
            action,
            relasi_id: body.relasi_id,
            relasi: body.relasi
          });
          return new Response(JSON.stringify(res.data), { status: res.status, headers });
        }

        if (url.pathname === '/api/sheets/dokumen' && request.method === 'POST') {
          const action = body.action === 'deleteDokumen' ? 'deleteDokumen' : 'upsertDokumen';
          const dok = (body.dokumen || {}) as Record<string, unknown>;
          if (action === 'upsertDokumen' && dok.file_url && !isSafeUrlOrPdf(dok.file_url)) {
            return new Response(JSON.stringify({ error: 'Format file_url dokumen tidak valid.' }), {
              status: 400,
              headers
            });
          }
          const res = await callAppsScript(env, {
            action,
            dokumen_id: body.dokumen_id,
            dokumen: dok
          });
          return new Response(JSON.stringify(res.data), { status: res.status, headers });
        }

        if (url.pathname === '/api/sheets/sync-all' && request.method === 'POST') {
          const res = await callAppsScript(env, {
            action: 'syncAll',
            skema_sertifikasi: Array.isArray(body.skema_sertifikasi) ? body.skema_sertifikasi : [],
            skema_unit_kompetensi: Array.isArray(body.skema_unit_kompetensi) ? body.skema_unit_kompetensi : [],
            skema_asesor: Array.isArray(body.skema_asesor) ? body.skema_asesor : [],
            skema_dokumen: Array.isArray(body.skema_dokumen) ? body.skema_dokumen : []
          });
          return new Response(JSON.stringify(res.data), { status: res.status, headers });
        }

        return new Response(JSON.stringify({ error: 'Metode atau endpoint Sheets tidak valid.' }), {
          status: 405,
          headers
        });
      }

      if (!isAuthorizedStaff) {
        return new Response(
          JSON.stringify({ error: 'Hanya Admin / Admin TUK / Admin LSP aktif yang diizinkan.' }),
          { status: 403, headers }
        );
      }

      const body = (await request.json()) as {
        skemaId?: string;
        replaceAutoIds?: string[];
        jadwals?: Record<string, unknown>[];
        sesiList?: ProposedSesiPayload[];
        pesertaList?: ProposedPesertaPayload[];
      };

      const validation = await validateProposalAgainstFirestore({
        projectId,
        dbId,
        bearerToken: token,
        skemaId: String(body.skemaId || ''),
        replaceAutoIds: Array.isArray(body.replaceAutoIds) ? body.replaceAutoIds : [],
        sesiList: Array.isArray(body.sesiList) ? body.sesiList : [],
        pesertaList: Array.isArray(body.pesertaList) ? body.pesertaList : []
      });

      if (url.pathname === '/api/schedule/validate') {
        return new Response(JSON.stringify(validation), {
          status: validation.valid ? 200 : 422,
          headers
        });
      }

      if (!validation.valid) {
        return new Response(JSON.stringify({ committed: false, ...validation }), {
          status: 409,
          headers
        });
      }

      // Commit via Firestore REST API documents:commit
      const docRoot = `projects/${projectId}/databases/${dbId}/documents`;
      const writes: Record<string, unknown>[] = [];
      const nowIso = new Date().toISOString();

      (body.jadwals || []).forEach((j) => {
        const id = String(j.id || '');
        if (!id) return;
        const payload = { ...j, ownerUid: verified.uid, updatedAtIso: nowIso };
        const fields: Record<string, Record<string, unknown>> = {};
        Object.entries(payload).forEach(([k, v]) => {
          if (v !== undefined) fields[k] = toFirestoreValue(v);
        });
        writes.push({ update: { name: `${docRoot}/jadwal_uji/${id}`, fields } });
      });

      (body.sesiList || []).forEach((s) => {
        const payload = { ...s, ownerUid: verified.uid, updatedAtIso: nowIso };
        const fields: Record<string, Record<string, unknown>> = {};
        Object.entries(payload).forEach(([k, v]) => {
          if (v !== undefined) fields[k] = toFirestoreValue(v);
        });
        writes.push({ update: { name: `${docRoot}/jadwal_sesi/${s.id}`, fields } });
      });

      (body.pesertaList || []).forEach((p) => {
        const payload = { ...p, ownerUid: verified.uid, updatedAtIso: nowIso };
        const fields: Record<string, Record<string, unknown>> = {};
        Object.entries(payload).forEach(([k, v]) => {
          if (v !== undefined) fields[k] = toFirestoreValue(v);
        });
        writes.push({ update: { name: `${docRoot}/jadwal_asesi/${p.id}`, fields } });
      });

      if (writes.length > 0) {
        const commitResp = await fetch(
          `https://firestore.googleapis.com/v1/projects/${projectId}/databases/${dbId}/documents:commit`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({ writes })
          }
        );
        if (!commitResp.ok) {
          const errText = await commitResp.text();
          return new Response(
            JSON.stringify({ committed: false, error: `Firestore commit error: ${errText}` }),
            { status: 500, headers }
          );
        }
      }

      return new Response(
        JSON.stringify({ committed: true, writesCount: writes.length, ...validation }),
        { status: 200, headers }
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gagal memproses validasi jadwal.';
      return new Response(JSON.stringify({ error: message }), { status: 400, headers });
    }
  }
};
