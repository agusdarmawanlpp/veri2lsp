import { getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  sendEmailVerification,
  signOut
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export interface ProvisionAuthUserResult {
  ok: boolean;
  uid?: string;
  email?: string;
  code?: string;
  message?: string;
}

const SECONDARY_APP_NAME = 'lsp-user-provisioning';

const getSecondaryProvisionAuth = () => {
  const existingApp: FirebaseApp | undefined = getApps().find(
    (app) => app.name === SECONDARY_APP_NAME
  );
  const secondaryApp = existingApp || initializeApp(firebaseConfig, SECONDARY_APP_NAME);
  return getAuth(secondaryApp);
};

/**
 * Client-side Firebase Auth Email/Password provisioning for Starter Tier projects
 * using an isolated secondary FirebaseApp instance so the active Admin session is preserved.
 */
export const provisionEmailAuthUserWithSecondaryApp = async (payload: {
  email: string;
  password: string;
}): Promise<ProvisionAuthUserResult> => {
  const email = payload.email.trim().toLowerCase();
  const password = payload.password;

  if (!email || !email.includes('@')) {
    return {
      ok: false,
      code: 'auth/invalid-email',
      message: 'Format alamat email tidak valid untuk Firebase Authentication.'
    };
  }
  if (!password || password.length < 6) {
    return {
      ok: false,
      code: 'auth/weak-password',
      message: 'Kata sandi minimal 6 karakter.'
    };
  }

  const secondaryAuth = getSecondaryProvisionAuth();
  try {
    const cred = await createUserWithEmailAndPassword(secondaryAuth, email, password);
    try {
      await sendEmailVerification(cred.user);
    } catch {
      // Verification email dispatch is best-effort
    }
    const uid = cred.user.uid;
    await signOut(secondaryAuth).catch(() => {});
    return { ok: true, uid, email };
  } catch (err) {
    await signOut(secondaryAuth).catch(() => {});
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: string }).code)
        : '';
    const msg = err instanceof Error ? err.message : String(err);

    if (
      code === 'auth/operation-not-allowed' ||
      code === 'auth/configuration-not-found' ||
      msg.includes('PASSWORD_LOGIN_DISABLED')
    ) {
      return {
        ok: false,
        code: 'auth/operation-not-allowed',
        message:
          'Provider Email/Password belum diaktifkan di Firebase Console (Authentication -> Sign-in method).'
      };
    }
    if (code === 'auth/email-already-in-use') {
      return {
        ok: false,
        code: 'auth/email-already-in-use',
        message:
          'Email ini sudah memiliki akun di Firebase Authentication. Akun akan ditautkan otomatis saat pengguna masuk.'
      };
    }
    if (code === 'auth/weak-password') {
      return {
        ok: false,
        code,
        message: 'Kata sandi terlalu lemah. Gunakan minimal 6 karakter.'
      };
    }
    return {
      ok: false,
      code: code || 'auth/unknown',
      message: msg || 'Gagal mendaftarkan akun ke Firebase Authentication.'
    };
  }
};
