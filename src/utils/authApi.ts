import { getApps, initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  inMemoryPersistence,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signOut,
  updateProfile
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import { auth } from '../firebase';
import { DEFAULT_INITIAL_PASSWORD } from './asesiUserSync';

const EMAIL_REGEX = /^[a-z0-9_.+-]+@[a-z0-9.-]+\.[a-z]{2,}$/;
const PROVISIONER_APP_NAME = 'lsp-auth-provisioner';

export interface ProvisionAuthUserResult {
  ok: boolean;
  uid?: string;
  authEmail?: string;
  verificationSent?: boolean;
  code?: string;
  message?: string;
}

const getProvisionerAuth = async () => {
  const existing = getApps().find((app) => app.name === PROVISIONER_APP_NAME);
  const workerApp = existing || initializeApp(firebaseConfig, PROVISIONER_APP_NAME);
  const workerAuth = getAuth(workerApp);
  await setPersistence(workerAuth, inMemoryPersistence);
  return workerAuth;
};

/**
 * Provisions a Firebase Authentication Email/Password account using an isolated
 * secondary FirebaseApp instance so the signed-in Administrator session is preserved.
 * Never fabricates authEmail or claims success if Firebase Auth rejects creation.
 */
export const provisionAuthUserViaClient = async (payload: {
  email: string;
  password?: string;
  displayName?: string;
}): Promise<ProvisionAuthUserResult> => {
  const cleanEmail = payload.email.trim().toLowerCase();
  if (!EMAIL_REGEX.test(cleanEmail)) {
    return {
      ok: false,
      code: 'INVALID_EMAIL',
      message: 'Alamat email tidak valid untuk provisioning Firebase Authentication.'
    };
  }

  const effectivePassword = (payload.password || DEFAULT_INITIAL_PASSWORD).trim();
  if (effectivePassword.length < 6 || effectivePassword.length > 120) {
    return {
      ok: false,
      code: 'WEAK_PASSWORD',
      message: 'Kata sandi Firebase Authentication minimal 6 karakter.'
    };
  }

  let workerAuth: ReturnType<typeof getAuth> | null = null;
  try {
    workerAuth = await getProvisionerAuth();
    const cred = await createUserWithEmailAndPassword(
      workerAuth,
      cleanEmail,
      effectivePassword
    );

    if (payload.displayName?.trim()) {
      await updateProfile(cred.user, {
        displayName: payload.displayName.trim().slice(0, 150)
      });
    }

    let verificationSent = false;
    try {
      await sendEmailVerification(cred.user);
      verificationSent = true;
    } catch {
      verificationSent = false;
    }

    const createdUid = cred.user.uid;
    await signOut(workerAuth);

    return {
      ok: true,
      uid: createdUid,
      authEmail: cleanEmail,
      verificationSent
    };
  } catch (err) {
    if (workerAuth) {
      try {
        await signOut(workerAuth);
      } catch {
        // ignore secondary signOut failure
      }
    }

    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: string }).code)
        : '';
    const message = err instanceof Error ? err.message : String(err);

    if (
      code === 'auth/operation-not-allowed' ||
      code === 'auth/configuration-not-found' ||
      message.includes('PASSWORD_LOGIN_DISABLED')
    ) {
      return {
        ok: false,
        code: 'PASSWORD_LOGIN_DISABLED',
        message:
          'Provider Email/Password belum diaktifkan di Firebase Console -> Authentication -> Sign-in method. Aktivasi akun Firebase Auth belum dapat dijalankan.'
      };
    }

    if (code === 'auth/email-already-in-use') {
      return {
        ok: false,
        code: 'EMAIL_ALREADY_IN_USE',
        message: `Email ${cleanEmail} sudah terdaftar di Firebase Authentication. Pada project Starter Tier, password akun yang sudah ada hanya dapat diubah oleh pengguna sendiri atau melalui tautan Reset Password.`
      };
    }

    if (code === 'auth/weak-password') {
      return {
        ok: false,
        code: 'WEAK_PASSWORD',
        message: 'Kata sandi terlalu lemah menurut kebijakan Firebase Authentication.'
      };
    }

    return {
      ok: false,
      code: code || 'PROVISION_FAILED',
      message: `Gagal membuat akun Firebase Authentication: ${message}`
    };
  }
};

export const sendPasswordResetViaClient = async (
  rawEmail: string
): Promise<{ ok: boolean; code?: string; message?: string }> => {
  const cleanEmail = rawEmail.trim().toLowerCase();
  if (!EMAIL_REGEX.test(cleanEmail)) {
    return {
      ok: false,
      code: 'INVALID_EMAIL',
      message: 'Alamat email tidak valid untuk pengiriman tautan reset kata sandi.'
    };
  }
  try {
    await sendPasswordResetEmail(auth, cleanEmail);
    return { ok: true };
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: string }).code)
        : '';
    const message = err instanceof Error ? err.message : String(err);
    if (code === 'auth/operation-not-allowed' || message.includes('PASSWORD_LOGIN_DISABLED')) {
      return {
        ok: false,
        code: 'PASSWORD_LOGIN_DISABLED',
        message:
          'Provider Email/Password belum diaktifkan di Firebase Console sehingga reset password email belum aktif.'
      };
    }
    return {
      ok: false,
      code: code || 'RESET_FAILED',
      message: `Gagal mengirim tautan reset password: ${message}`
    };
  }
};
