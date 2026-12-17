import fs from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response } from 'express';
import dotenv from 'dotenv';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type UserRecord } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';

dotenv.config();

interface FirebaseClientConfig {
  projectId: string;
  apiKey: string;
  firestoreDatabaseId?: string;
}

type Role = 'admin' | 'adminTUK' | 'asesor' | 'asesi' | 'pimpinan';
type RoleId = 1 | 2 | 3 | 4 | 5;

const CONFIG_PATH = path.resolve(process.cwd(), 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8')) as FirebaseClientConfig;

const adminApp =
  getApps().length > 0
    ? getApp()
    : initializeApp({ projectId: firebaseConfig.projectId });

const adminDb =
  firebaseConfig.firestoreDatabaseId && firebaseConfig.firestoreDatabaseId !== '(default)'
    ? getFirestore(adminApp, firebaseConfig.firestoreDatabaseId)
    : getFirestore(adminApp);

const adminAuth = getAuth(adminApp);

const BOOTSTRAPPED_ADMIN_EMAIL = 'agusdarmawanlpp@gmail.com';
const DEFAULT_INITIAL_PASSWORD = 'lsp123';
const FIREBASE_WEB_API_KEY = process.env.FIREBASE_WEB_API_KEY || firebaseConfig.apiKey;
const EMAIL_REGEX = /^[a-z0-9_.+-]+@[a-z0-9.-]+\.[a-z]{2,}$/;

const normalizeEmail = (val: unknown): string =>
  typeof val === 'string' ? val.trim().toLowerCase().slice(0, 150) : '';

const normalizeRole = (rawRole: unknown, rawRoleId?: unknown): Role => {
  if (typeof rawRole === 'string') {
    const cleaned = rawRole.trim();
    const lower = cleaned.toLowerCase();
    if (lower === 'admin') return 'admin';
    if (lower === 'asesor') return 'asesor';
    if (lower === 'asesi') return 'asesi';
    if (
      lower === 'pimpinan' ||
      lower === 'adminlsp' ||
      lower === 'admin_lsp' ||
      lower === 'admin lsp'
    ) {
      return 'pimpinan';
    }
    if (lower === 'admintuk' || lower === 'admin_tuk' || lower === 'admin tuk') {
      return 'adminTUK';
    }
  }
  const num = Number(rawRoleId);
  if (num === 1) return 'admin';
  if (num === 2) return 'asesor';
  if (num === 3) return 'asesi';
  if (num === 4) return 'pimpinan';
  if (num === 5) return 'adminTUK';
  return 'asesi';
};

const getRoleId = (role: Role): RoleId => {
  switch (role) {
    case 'admin':
      return 1;
    case 'asesor':
      return 2;
    case 'asesi':
      return 3;
    case 'pimpinan':
      return 4;
    case 'adminTUK':
      return 5;
  }
};

const isDocActive = (data: Record<string, unknown>): boolean =>
  data.status !== 'Nonaktif' && data.is_active !== false;

const isPermissionDeniedError = (err: unknown): boolean => {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: string }).code)
      : '';
  const msg = err instanceof Error ? err.message : String(err);
  return (
    code === 'auth/insufficient-permission' ||
    msg.includes('PERMISSION_DENIED') ||
    msg.includes('Missing or insufficient permissions') ||
    msg.includes('insufficient permission') ||
    msg.includes('iam.serviceAccounts.signBlob') ||
    msg.includes('serviceAccounts.signBlob')
  );
};

// Lightweight in-memory rate limiter for login attempts per IP
const loginAttempts = new Map<string, { count: number; resetAt: number }>();
const checkLoginRateLimit = (ip: string): boolean => {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(ip, { count: 1, resetAt: now + 5 * 60 * 1000 });
    return true;
  }
  if (entry.count >= 25) return false;
  entry.count += 1;
  return true;
};

interface MasterUserDocResult {
  docId: string;
  data: Record<string, unknown>;
}

const findMasterUserByIdentifier = async (
  identifier: string
): Promise<MasterUserDocResult | null> => {
  const trimmed = identifier.trim();
  const lower = trimmed.toLowerCase();
  const usersCol = adminDb.collection('master_users');

  // 1. Exact username lookup
  const byUsername = await usersCol.where('username', '==', trimmed).limit(1).get();
  if (!byUsername.empty) {
    const doc = byUsername.docs[0];
    return { docId: doc.id, data: doc.data() };
  }

  // 2. Exact email lookup if identifier looks like email
  if (EMAIL_REGEX.test(lower)) {
    const byEmail = await usersCol.where('email', '==', lower).limit(1).get();
    if (!byEmail.empty) {
      const doc = byEmail.docs[0];
      return { docId: doc.id, data: doc.data() };
    }
  }

  // 3. Case-insensitive exact match on username or email (for mixed-case input)
  const snapshot = await usersCol.limit(2000).get();
  for (const doc of snapshot.docs) {
    const data = doc.data();
    const uName = typeof data.username === 'string' ? data.username.trim().toLowerCase() : '';
    const uEmail = normalizeEmail(data.email);
    if ((uName && uName === lower) || (uEmail && uEmail === lower)) {
      return { docId: doc.id, data };
    }
  }

  return null;
};

const findMasterUserByUidOrEmail = async (
  uid: string,
  email: string
): Promise<MasterUserDocResult | null> => {
  const usersCol = adminDb.collection('master_users');
  const cleanEmail = normalizeEmail(email);

  if (uid) {
    const byUidField = await usersCol.where('uid', '==', uid).limit(1).get();
    if (!byUidField.empty) {
      const doc = byUidField.docs[0];
      return { docId: doc.id, data: doc.data() };
    }

    const byUidDoc = await usersCol.doc(uid).get();
    if (byUidDoc.exists) {
      const docData = byUidDoc.data() || {};
      const docEmail = normalizeEmail(docData.email);
      if (!docEmail || !cleanEmail || docEmail === cleanEmail) {
        return { docId: byUidDoc.id, data: docData };
      }
    }
  }

  if (cleanEmail) {
    const byEmail = await usersCol.where('email', '==', cleanEmail).limit(1).get();
    if (!byEmail.empty) {
      const doc = byEmail.docs[0];
      return { docId: doc.id, data: doc.data() };
    }

    const idxDoc = await adminDb.collection('user_email_index').doc(cleanEmail).get();
    if (idxDoc.exists) {
      const idxData = idxDoc.data() || {};
      const targetUserId = typeof idxData.userId === 'string' ? idxData.userId : '';
      if (targetUserId) {
        const targetSnap = await usersCol.doc(targetUserId).get();
        if (targetSnap.exists) {
          return { docId: targetSnap.id, data: targetSnap.data() || {} };
        }
      }
    }
  }

  return null;
};

const buildPublicUserResponse = async (
  docId: string,
  data: Record<string, unknown>,
  uid: string,
  fallbackEmail?: string,
  overrideMustChangePassword?: boolean
) => {
  const role = normalizeRole(data.role, data.role_id);
  const roleId = getRoleId(role);
  const active = isDocActive(data);
  const email = normalizeEmail(data.email) || normalizeEmail(fallbackEmail);
  const asesiId = typeof data.asesiId === 'string' && data.asesiId ? data.asesiId : undefined;
  const asesorId = typeof data.asesorId === 'string' && data.asesorId ? data.asesorId : undefined;

  let idPendaftaran =
    typeof data.id_pendaftaran === 'string' && data.id_pendaftaran
      ? data.id_pendaftaran
      : asesiId || undefined;

  // Enrich id_pendaftaran from apl01_submissions for Asesi when available
  if (!idPendaftaran && role === 'asesi' && email) {
    try {
      const aplSnap = await adminDb
        .collection('apl01_submissions')
        .where('email', '==', email)
        .limit(1)
        .get();
      if (!aplSnap.empty) {
        const aplData = aplSnap.docs[0].data();
        idPendaftaran =
          (typeof aplData.noPermohonan === 'string' && aplData.noPermohonan) || aplSnap.docs[0].id;
      }
    } catch {
      // Optional enrichment failure does not block login
    }
  }

  const mustChangePassword =
    typeof overrideMustChangePassword === 'boolean'
      ? overrideMustChangePassword
      : Boolean(data.mustChangePassword);

  return {
    id: String(data.id || docId),
    uid,
    name: String(data.name || ''),
    username: String(data.username || ''),
    email,
    role,
    role_id: roleId,
    is_active: active,
    id_pendaftaran: idPendaftaran,
    asesiId,
    asesorId,
    autoGenerated: Boolean(data.autoGenerated),
    usernameCustomized: Boolean(data.usernameCustomized),
    mustChangePassword,
    status: active ? ('Aktif' as const) : ('Nonaktif' as const),
    avatar: typeof data.avatar === 'string' && data.avatar ? data.avatar : undefined,
    npmNidn: typeof data.npmNidn === 'string' && data.npmNidn ? data.npmNidn : undefined,
    prodi: typeof data.prodi === 'string' && data.prodi ? data.prodi : undefined
  };
};

const syncMasterUserAuthLink = async (params: {
  docId: string;
  data: Record<string, unknown>;
  uid: string;
  email: string;
  mustChangePassword?: boolean;
}) => {
  const { docId, data, uid, email, mustChangePassword } = params;
  const role = normalizeRole(data.role, data.role_id);
  const roleId = getRoleId(role);
  const active = isDocActive(data);

  const updates: Record<string, unknown> = {};
  if (data.uid !== uid) updates.uid = uid;
  if (data.role_id !== roleId) updates.role_id = roleId;
  if (data.is_active !== active) updates.is_active = active;
  if (typeof mustChangePassword === 'boolean' && data.mustChangePassword !== mustChangePassword) {
    updates.mustChangePassword = mustChangePassword;
  }
  if ('password' in data) updates.password = FieldValue.delete();

  if (Object.keys(updates).length > 0) {
    updates.updatedAt = FieldValue.serverTimestamp();
    await adminDb.collection('master_users').doc(docId).update(updates);
  }

  if (EMAIL_REGEX.test(email)) {
    const idxRef = adminDb.collection('user_email_index').doc(email);
    const idxSnap = await idxRef.get();
    const statusStr = active ? 'Aktif' : 'Nonaktif';
    if (idxSnap.exists) {
      const idxData = idxSnap.data() || {};
      if (idxData.userId !== docId || idxData.role !== role || idxData.status !== statusStr) {
        await idxRef.update({
          userId: docId,
          role,
          status: statusStr,
          updatedAt: FieldValue.serverTimestamp()
        });
      }
    } else {
      await idxRef.set({
        id: email,
        userId: docId,
        email,
        role,
        status: statusStr,
        ownerUid: typeof data.ownerUid === 'string' && data.ownerUid ? data.ownerUid : uid,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp()
      });
    }
  }
};

const verifyPasswordWithFirebaseAuth = async (
  email: string,
  password: string
): Promise<{ ok: boolean; localId?: string; code?: string }> => {
  const endpoint = `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(FIREBASE_WEB_API_KEY)}`;
  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email,
      password,
      returnSecureToken: true
    })
  });

  const body = (await resp.json().catch(() => ({}))) as {
    localId?: string;
    error?: { message?: string };
  };

  if (resp.ok && body.localId) {
    return { ok: true, localId: body.localId };
  }

  return {
    ok: false,
    code: body.error?.message || 'INVALID_LOGIN_CREDENTIALS'
  };
};

const verifyBearerCaller = async (
  req: Request
): Promise<{ uid: string; email: string; emailVerified: boolean } | null> => {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  const idToken = authHeader.slice(7).trim();
  if (!idToken) return null;
  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    return {
      uid: decoded.uid,
      email: normalizeEmail(decoded.email),
      emailVerified: Boolean(decoded.email_verified)
    };
  } catch {
    return null;
  }
};

const isCallerActiveAdmin = async (uid: string, email: string): Promise<boolean> => {
  if (email === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) return true;

  const adminDoc = await adminDb.collection('admins').doc(uid).get();
  if (adminDoc.exists && adminDoc.data()?.role === 'admin') return true;

  const matched = await findMasterUserByUidOrEmail(uid, email);
  if (matched && isDocActive(matched.data)) {
    const role = normalizeRole(matched.data.role, matched.data.role_id);
    if (role === 'admin') return true;
  }

  if (EMAIL_REGEX.test(email)) {
    const idxSnap = await adminDb.collection('user_email_index').doc(email).get();
    if (idxSnap.exists) {
      const d = idxSnap.data() || {};
      if (d.status === 'Aktif' && normalizeRole(d.role) === 'admin') return true;
    }
  }

  return false;
};

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '512kb' }));

  // Method B: Username + Password Dual Auth Login via Firebase Authentication
  app.post('/api/auth/login-username', async (req: Request, res: Response) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkLoginRateLimit(clientIp)) {
      return res.status(429).json({
        error: 'Terlalu banyak percobaan login. Silakan tunggu beberapa menit sebelum mencoba lagi.'
      });
    }

    const body = req.body as { identifier?: unknown; password?: unknown };
    const identifier = typeof body.identifier === 'string' ? body.identifier.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!identifier || !password || identifier.length > 150 || password.length > 200) {
      return res.status(400).json({ error: 'Username dan password wajib diisi.' });
    }

    try {
      const matched = await findMasterUserByIdentifier(identifier);
      if (!matched) {
        return res.status(401).json({
          error: 'Username atau kata sandi tidak ditemukan di database sistem LSP.'
        });
      }

      const { docId, data } = matched;
      const userEmail = normalizeEmail(data.email);
      if (!EMAIL_REGEX.test(userEmail)) {
        return res.status(400).json({
          error: 'Akun belum memiliki alamat email valid untuk autentikasi Firebase.'
        });
      }

      if (!isDocActive(data)) {
        return res.status(403).json({
          status: 'inactive',
          error:
            'Akun ini berstatus Nonaktif di sistem LSP. Hubungi Administrator LSP untuk mengaktifkan kembali.'
        });
      }

      let authUser: UserRecord | null = null;
      const storedUid = typeof data.uid === 'string' ? data.uid.trim() : '';

      if (storedUid) {
        try {
          authUser = await adminAuth.getUser(storedUid);
        } catch {
          authUser = null;
        }
      }
      if (!authUser) {
        try {
          authUser = await adminAuth.getUserByEmail(userEmail);
        } catch {
          authUser = null;
        }
      }

      // First-time lazy Firebase Auth provisioning for active admin-created accounts that have not changed initial password yet
      let effectiveMustChangePassword: boolean | undefined =
        typeof data.mustChangePassword === 'boolean' ? data.mustChangePassword : undefined;

      if (!authUser) {
        const legacyPassword = typeof data.password === 'string' ? data.password : '';
        const allowInitialPassword =
          data.mustChangePassword !== false && password === DEFAULT_INITIAL_PASSWORD;
        const allowLegacyPassword = Boolean(legacyPassword && legacyPassword === password);

        if (allowLegacyPassword || allowInitialPassword) {
          authUser = await adminAuth.createUser({
            email: userEmail,
            password,
            displayName: String(data.name || data.username || 'Pengguna LSP'),
            emailVerified: true,
            disabled: false
          });
          if (effectiveMustChangePassword === undefined && password === DEFAULT_INITIAL_PASSWORD) {
            effectiveMustChangePassword = true;
          }
        } else {
          return res.status(401).json({
            error: 'Username atau kata sandi salah.'
          });
        }
      } else {
        // If user previously authenticated via Google only (same single UID, no password provider yet)
        const hasPasswordProvider = authUser.providerData.some(
          (provider) => provider.providerId === 'password'
        );
        if (
          !hasPasswordProvider &&
          data.mustChangePassword !== false &&
          password === DEFAULT_INITIAL_PASSWORD
        ) {
          authUser = await adminAuth.updateUser(authUser.uid, {
            password: DEFAULT_INITIAL_PASSWORD,
            emailVerified: true
          });
          effectiveMustChangePassword = true;
        }
      }

      const authEmail = normalizeEmail(authUser.email) || userEmail;
      const pwCheck = await verifyPasswordWithFirebaseAuth(authEmail, password);
      if (!pwCheck.ok) {
        if (pwCheck.code === 'OPERATION_NOT_ALLOWED') {
          return res.status(503).json({
            error:
              'Provider Email/Password belum diaktifkan pada Firebase Console Authentication -> Sign-in method.'
          });
        }
        return res.status(401).json({ error: 'Username atau kata sandi salah.' });
      }

      if (effectiveMustChangePassword === undefined && password === DEFAULT_INITIAL_PASSWORD) {
        effectiveMustChangePassword = true;
      }

      // Ensure emailVerified is true on provisioned/verified LSP accounts for Firestore security rules
      if (!authUser.emailVerified) {
        authUser = await adminAuth.updateUser(authUser.uid, { emailVerified: true });
      }

      await syncMasterUserAuthLink({
        docId,
        data,
        uid: authUser.uid,
        email: authEmail,
        mustChangePassword: effectiveMustChangePassword
      });

      const customToken = await adminAuth.createCustomToken(authUser.uid);
      const userProfile = await buildPublicUserResponse(
        docId,
        data,
        authUser.uid,
        authEmail,
        effectiveMustChangePassword
      );

      return res.json({
        customToken,
        user: userProfile
      });
    } catch (err) {
      if (isPermissionDeniedError(err)) {
        return res.status(503).json({
          code: 'ADMIN_IAM_REQUIRED',
          error:
            'Layanan autentikasi server memerlukan izin akses IAM Firestore dan Firebase Auth pada project pemilik.'
        });
      }
      console.error('Error in /api/auth/login-username:', err);
      return res.status(500).json({ error: 'Gagal memproses login username di server.' });
    }
  });

  // Method A helper: Verify Google Auth ID token against registered Firestore master_users & link single UID
  app.post('/api/auth/verify-google', async (req: Request, res: Response) => {
    const caller = await verifyBearerCaller(req);
    if (!caller) {
      return res.status(401).json({ error: 'Token Firebase tidak valid atau tidak ditemukan.' });
    }
    if (!caller.email || !caller.emailVerified) {
      return res.status(403).json({ error: 'Akun Google harus memiliki email yang terverifikasi.' });
    }

    try {
      const matched = await findMasterUserByUidOrEmail(caller.uid, caller.email);
      if (!matched) {
        if (caller.email === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
          return res.status(404).json({ status: 'bootstrap_needed' });
        }
        return res.status(404).json({
          status: 'not_registered',
          error: `Akses ditolak: Email ${caller.email} belum terdaftar pada akun sistem LSP UNINDRA.`
        });
      }

      const { docId, data } = matched;
      if (!isDocActive(data)) {
        return res.status(403).json({
          status: 'inactive',
          error:
            'Akun ini berstatus Nonaktif di sistem LSP. Hubungi Administrator LSP untuk mengaktifkan kembali.'
        });
      }

      await syncMasterUserAuthLink({
        docId,
        data,
        uid: caller.uid,
        email: caller.email
      });

      const userProfile = await buildPublicUserResponse(docId, data, caller.uid, caller.email);
      return res.json({ status: 'ok', user: userProfile });
    } catch (err) {
      if (isPermissionDeniedError(err)) {
        return res.status(503).json({
          code: 'ADMIN_IAM_REQUIRED',
          error: 'Backend belum memiliki izin akses Firestore.'
        });
      }
      console.error('Error in /api/auth/verify-google:', err);
      return res.status(500).json({ error: 'Gagal memverifikasi akun Google.' });
    }
  });

  // Authenticated user endpoint: Change password in Firebase Auth (same UID) and clear mustChangePassword
  app.post('/api/auth/change-password', async (req: Request, res: Response) => {
    const caller = await verifyBearerCaller(req);
    if (!caller) {
      return res.status(401).json({ error: 'Autentikasi diperlukan untuk mengubah kata sandi.' });
    }

    const body = req.body as { currentPassword?: unknown; newPassword?: unknown };
    const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
    const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';

    if (!newPassword || newPassword.length < 6 || newPassword.length > 120) {
      return res.status(400).json({ error: 'Kata sandi baru minimal 6 karakter.' });
    }
    if (newPassword === DEFAULT_INITIAL_PASSWORD) {
      return res.status(400).json({
        error: `Kata sandi baru tidak boleh sama dengan password awal "${DEFAULT_INITIAL_PASSWORD}".`
      });
    }

    try {
      const matched = await findMasterUserByUidOrEmail(caller.uid, caller.email);
      if (!matched) {
        return res.status(404).json({ error: 'Profil pengguna tidak ditemukan di database.' });
      }
      const { docId, data } = matched;
      if (!isDocActive(data)) {
        return res.status(403).json({ error: 'Akun ini berstatus Nonaktif di sistem LSP.' });
      }

      const authUser = await adminAuth.getUser(caller.uid);
      const authEmail = normalizeEmail(authUser.email) || normalizeEmail(data.email) || caller.email;
      const hasPasswordProvider = authUser.providerData.some((p) => p.providerId === 'password');

      if (currentPassword && hasPasswordProvider && authEmail) {
        const pwCheck = await verifyPasswordWithFirebaseAuth(authEmail, currentPassword);
        if (!pwCheck.ok) {
          return res.status(401).json({ error: 'Kata sandi lama tidak sesuai.' });
        }
      }

      await adminAuth.updateUser(caller.uid, {
        password: newPassword,
        emailVerified: true
      });

      await syncMasterUserAuthLink({
        docId,
        data,
        uid: caller.uid,
        email: authEmail,
        mustChangePassword: false
      });

      const updatedProfile = await buildPublicUserResponse(
        docId,
        data,
        caller.uid,
        authEmail,
        false
      );
      return res.json({ ok: true, user: updatedProfile });
    } catch (err) {
      if (isPermissionDeniedError(err)) {
        return res.status(503).json({
          code: 'ADMIN_IAM_REQUIRED',
          error: 'Backend belum memiliki izin akses IAM Firestore / Firebase Auth.'
        });
      }
      console.error('Error in /api/auth/change-password:', err);
      return res.status(500).json({ error: 'Gagal memperbarui kata sandi.' });
    }
  });

  // Admin-only endpoint: Provision / Update a single Firebase Auth user password without storing plaintext in Firestore
  app.post('/api/auth/admin/provision-user', async (req: Request, res: Response) => {
    const caller = await verifyBearerCaller(req);
    if (!caller || !caller.emailVerified) {
      return res.status(401).json({ error: 'Autentikasi diperlukan.' });
    }

    try {
      const allowed = await isCallerActiveAdmin(caller.uid, caller.email);
      if (!allowed) {
        return res.status(403).json({ error: 'Hanya Administrator LSP aktif yang diizinkan.' });
      }

      const body = req.body as {
        userId?: unknown;
        email?: unknown;
        password?: unknown;
        name?: unknown;
        status?: unknown;
        mustChangePassword?: unknown;
      };

      const userId = typeof body.userId === 'string' ? body.userId.trim() : '';
      const email = normalizeEmail(body.email);
      const password = typeof body.password === 'string' ? body.password : '';
      const name = typeof body.name === 'string' ? body.name.trim().slice(0, 150) : '';
      const disabled = body.status === 'Nonaktif';

      if (!EMAIL_REGEX.test(email)) {
        return res.status(400).json({ error: 'Format email pengguna tidak valid.' });
      }
      if (password && (password.length < 6 || password.length > 120)) {
        return res.status(400).json({ error: 'Kata sandi minimal 6 karakter.' });
      }

      let authUser: UserRecord | null = null;
      try {
        authUser = await adminAuth.getUserByEmail(email);
      } catch {
        authUser = null;
      }

      if (!authUser) {
        const effectivePass = password || DEFAULT_INITIAL_PASSWORD;
        authUser = await adminAuth.createUser({
          email,
          password: effectivePass,
          displayName: name || email.split('@')[0],
          emailVerified: true,
          disabled
        });
      } else {
        const updatePayload: {
          password?: string;
          displayName?: string;
          emailVerified: boolean;
          disabled: boolean;
        } = {
          emailVerified: true,
          disabled
        };
        if (password) updatePayload.password = password;
        if (name) updatePayload.displayName = name;
        authUser = await adminAuth.updateUser(authUser.uid, updatePayload);
      }

      const resolvedMustChange =
        typeof body.mustChangePassword === 'boolean'
          ? body.mustChangePassword
          : password === DEFAULT_INITIAL_PASSWORD
            ? true
            : undefined;

      if (userId) {
        const docRef = adminDb.collection('master_users').doc(userId);
        const snap = await docRef.get();
        if (snap.exists) {
          await syncMasterUserAuthLink({
            docId: snap.id,
            data: snap.data() || {},
            uid: authUser.uid,
            email,
            mustChangePassword: resolvedMustChange
          });
        }
      }

      return res.json({ uid: authUser.uid, email });
    } catch (err) {
      if (isPermissionDeniedError(err)) {
        return res.status(503).json({
          code: 'ADMIN_IAM_REQUIRED',
          error: 'Backend belum memiliki izin akses IAM Firestore / Firebase Auth.'
        });
      }
      console.error('Error in /api/auth/admin/provision-user:', err);
      return res.status(500).json({ error: 'Gagal memprovisikan akun Firebase Auth.' });
    }
  });

  // Admin-only endpoint: Batch provision missing Firebase Auth accounts for existing/synced users
  app.post('/api/auth/admin/provision-batch', async (req: Request, res: Response) => {
    const caller = await verifyBearerCaller(req);
    if (!caller || !caller.emailVerified) {
      return res.status(401).json({ error: 'Autentikasi diperlukan.' });
    }

    try {
      const allowed = await isCallerActiveAdmin(caller.uid, caller.email);
      if (!allowed) {
        return res.status(403).json({ error: 'Hanya Administrator LSP aktif yang diizinkan.' });
      }

      const body = req.body as {
        users?: Array<{
          userId?: unknown;
          email?: unknown;
          password?: unknown;
          name?: unknown;
          status?: unknown;
        }>;
      };

      const items = Array.isArray(body.users) ? body.users.slice(0, 200) : [];
      const provisioned: Array<{ userId: string; uid: string; email: string }> = [];

      for (const item of items) {
        const userId = typeof item.userId === 'string' ? item.userId.trim() : '';
        const email = normalizeEmail(item.email);
        const password =
          typeof item.password === 'string' && item.password.length >= 6
            ? item.password
            : DEFAULT_INITIAL_PASSWORD;
        const name = typeof item.name === 'string' ? item.name.trim().slice(0, 150) : '';
        const disabled = item.status === 'Nonaktif';

        if (!userId || !EMAIL_REGEX.test(email)) continue;

        let authUser: UserRecord | null = null;
        try {
          authUser = await adminAuth.getUserByEmail(email);
        } catch {
          authUser = null;
        }

        if (!authUser) {
          authUser = await adminAuth.createUser({
            email,
            password,
            displayName: name || email.split('@')[0],
            emailVerified: true,
            disabled
          });
        }

        const docRef = adminDb.collection('master_users').doc(userId);
        const snap = await docRef.get();
        if (snap.exists) {
          const existingData = snap.data() || {};
          const resolvedMustChange =
            typeof existingData.mustChangePassword === 'boolean'
              ? undefined
              : password === DEFAULT_INITIAL_PASSWORD
                ? true
                : undefined;

          await syncMasterUserAuthLink({
            docId: snap.id,
            data: existingData,
            uid: authUser.uid,
            email,
            mustChangePassword: resolvedMustChange
          });
        }

        provisioned.push({ userId, uid: authUser.uid, email });
      }

      return res.json({ count: provisioned.length, provisioned });
    } catch (err) {
      if (isPermissionDeniedError(err)) {
        return res.status(503).json({
          code: 'ADMIN_IAM_REQUIRED',
          error: 'Backend belum memiliki izin akses IAM Firestore / Firebase Auth.'
        });
      }
      console.error('Error in /api/auth/admin/provision-batch:', err);
      return res.status(500).json({ error: 'Gagal memprovisikan batch akun Firebase Auth.' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response, next) => {
      if (req.path.startsWith('/api/')) return next();
      return res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`LSP UNINDRA server listening on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
