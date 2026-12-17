import { User } from '../types';

export interface UsernameLoginResult {
  ok: boolean;
  customToken?: string;
  user?: User;
  status?: number;
  code?: string;
  message?: string;
}

export type GoogleBackendVerifyResult =
  | { status: 'ok'; user: User }
  | { status: 'not_registered'; message?: string }
  | { status: 'inactive'; message?: string }
  | { status: 'bootstrap_needed' }
  | { status: 'unavailable' };

export interface ProvisionAuthUserResult {
  ok: boolean;
  uid?: string;
  email?: string;
  code?: string;
  message?: string;
}

export const loginWithUsernameApi = async (
  identifier: string,
  password: string
): Promise<UsernameLoginResult> => {
  try {
    const resp = await fetch('/api/auth/login-username', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier, password })
    });

    const data = (await resp.json().catch(() => ({}))) as {
      customToken?: string;
      user?: User;
      error?: string;
      code?: string;
    };

    if (resp.ok && data.customToken && data.user) {
      return {
        ok: true,
        customToken: data.customToken,
        user: data.user
      };
    }

    return {
      ok: false,
      status: resp.status || 500,
      code: data.code,
      message: data.error || 'Login dengan username dan password gagal.'
    };
  } catch {
    return {
      ok: false,
      status: 503,
      code: 'NETWORK_UNAVAILABLE',
      message: 'Server autentikasi tidak dapat dijangkau.'
    };
  }
};

export const verifyGoogleAccountWithBackend = async (
  idToken: string
): Promise<GoogleBackendVerifyResult> => {
  try {
    const resp = await fetch('/api/auth/verify-google', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`
      }
    });

    const data = (await resp.json().catch(() => ({}))) as {
      status?: string;
      user?: User;
      error?: string;
      code?: string;
    };

    if (resp.ok && data.status === 'ok' && data.user) {
      return { status: 'ok', user: data.user };
    }
    if (resp.status === 404 && data.status === 'bootstrap_needed') {
      return { status: 'bootstrap_needed' };
    }
    if (resp.status === 404 && data.status === 'not_registered') {
      return { status: 'not_registered', message: data.error };
    }
    if (resp.status === 403 && data.status === 'inactive') {
      return { status: 'inactive', message: data.error };
    }
    return { status: 'unavailable' };
  } catch {
    return { status: 'unavailable' };
  }
};

export interface ChangePasswordResult {
  ok: boolean;
  user?: User;
  status?: number;
  code?: string;
  message?: string;
}

export const changePasswordViaBackend = async (
  idToken: string,
  payload: {
    newPassword: string;
    currentPassword?: string;
  }
): Promise<ChangePasswordResult> => {
  try {
    const resp = await fetch('/api/auth/change-password', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`
      },
      body: JSON.stringify(payload)
    });

    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      user?: User;
      error?: string;
      code?: string;
    };

    if (resp.ok && data.ok && data.user) {
      return { ok: true, user: data.user };
    }

    return {
      ok: false,
      status: resp.status || 500,
      code: data.code,
      message: data.error || 'Gagal memperbarui kata sandi.'
    };
  } catch {
    return {
      ok: false,
      status: 503,
      code: 'NETWORK_UNAVAILABLE',
      message: 'Server autentikasi tidak dapat dijangkau.'
    };
  }
};

export const provisionAuthUserViaBackend = async (
  idToken: string,
  payload: {
    userId?: string;
    email: string;
    password?: string;
    name?: string;
    status?: 'Aktif' | 'Nonaktif';
    mustChangePassword?: boolean;
  }
): Promise<ProvisionAuthUserResult> => {
  try {
    const resp = await fetch('/api/auth/admin/provision-user', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`
      },
      body: JSON.stringify(payload)
    });

    const data = (await resp.json().catch(() => ({}))) as {
      uid?: string;
      email?: string;
      error?: string;
      code?: string;
    };

    if (resp.ok && data.uid && data.email) {
      return { ok: true, uid: data.uid, email: data.email };
    }

    return {
      ok: false,
      code: data.code,
      message: data.error || 'Gagal menyinkronkan akun ke Firebase Authentication.'
    };
  } catch {
    return {
      ok: false,
      code: 'NETWORK_UNAVAILABLE',
      message: 'Server provisioning Firebase Auth tidak dapat dijangkau.'
    };
  }
};

export const provisionAuthBatchViaBackend = async (
  idToken: string,
  users: Array<{
    userId: string;
    email: string;
    password: string;
    name: string;
    status?: 'Aktif' | 'Nonaktif';
  }>
): Promise<Array<{ userId: string; uid: string; email: string }>> => {
  if (users.length === 0) return [];
  try {
    const resp = await fetch('/api/auth/admin/provision-batch', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`
      },
      body: JSON.stringify({ users })
    });
    if (!resp.ok) return [];
    const data = (await resp.json().catch(() => ({}))) as {
      provisioned?: Array<{ userId: string; uid: string; email: string }>;
    };
    return Array.isArray(data.provisioned) ? data.provisioned : [];
  } catch {
    return [];
  }
};
