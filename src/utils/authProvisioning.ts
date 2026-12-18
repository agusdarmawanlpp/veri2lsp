import { AuthSyncAccountStatus, User } from '../types';

export const INITIAL_AUTH_PASSWORD = '';

const EMAIL_FORMAT_REGEX = /^[a-z0-9_.+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i;

export interface AuthSyncEvaluation {
  computedStatus: AuthSyncAccountStatus;
  boundUid: string;
  authEmail: string;
  eligibleForSync: boolean;
  failureReason: string;
}

export const isUserAccountActive = (
  user: Pick<User, 'status' | 'is_active' | 'isActive'>
): boolean => {
  if (user.status === 'Nonaktif') return false;
  if (user.is_active === false) return false;
  if (user.isActive === false) return false;
  return true;
};

export const evaluateUserForAuthSync = (user: User): AuthSyncEvaluation => {
  const boundUid = (user.id || '').trim();
  const authEmail = (user.email || '').trim().toLowerCase();
  const identifier = (user.username || user.nik || user.npm || user.met || '').trim();
  const active = isUserAccountActive(user);

  if (!active) {
    return {
      computedStatus: 'Nonaktif',
      boundUid,
      authEmail,
      eligibleForSync: false,
      failureReason: 'Akun berstatus Nonaktif pada tabel users Google Sheets.'
    };
  }

  if (!identifier) {
    return {
      computedStatus: 'Gagal',
      boundUid,
      authEmail,
      eligibleForSync: false,
      failureReason: 'Username / NIK / NPM / MET belum diisi.'
    };
  }

  if (authEmail && !EMAIL_FORMAT_REGEX.test(authEmail)) {
    return {
      computedStatus: 'Gagal',
      boundUid,
      authEmail,
      eligibleForSync: false,
      failureReason: `Format email tidak valid (${authEmail}).`
    };
  }

  return {
    computedStatus: 'Terdaftar',
    boundUid,
    authEmail,
    eligibleForSync: true,
    failureReason: ''
  };
};
