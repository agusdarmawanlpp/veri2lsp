import React, { useState } from 'react';
import {
  Lock,
  User,
  Eye,
  EyeOff,
  ShieldCheck,
  ArrowLeft,
  KeyRound,
  Loader2,
  CheckCircle2,
  BookOpen,
  AlertCircle
} from 'lucide-react';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut
} from 'firebase/auth';
import { auth, googleAuthProvider } from '../../firebase';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  logAuthDebug,
  maskEmailForLog,
  verifyRegisteredUserInFirestore
} from '../../utils/masterFirestore';
import { User as UserType } from '../../types';
import { LSP_LOGO_URL } from '../../utils/brandAssets';

interface LoginPageProps {
  onLoginSuccess: (user: UserType) => void;
  onBackToLanding: () => void;
  onOpenManualBook?: () => void;
  users?: UserType[];
}

export const LoginPage: React.FC<LoginPageProps> = ({
  onLoginSuccess,
  onBackToLanding,
  onOpenManualBook
}) => {
  const [identifierInput, setIdentifierInput] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [rememberMe, setRememberMe] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [infoMsg, setInfoMsg] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [needsVerification, setNeedsVerification] = useState<boolean>(false);

  const mapFirebaseAuthError = (err: unknown): string => {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: string }).code)
        : '';
    const message = err instanceof Error ? err.message : String(err);

    logAuthDebug('firebase_auth_error', {
      code: code || 'unknown',
      providerDisabledHint: message.includes('PASSWORD_LOGIN_DISABLED')
    });

    if (
      code === 'auth/operation-not-allowed' ||
      code === 'auth/configuration-not-found' ||
      message.includes('PASSWORD_LOGIN_DISABLED')
    ) {
      return 'Provider Email/Password saat ini NONAKTIF di Firebase Console (Authentication -> Sign-in method). Aktifkan provider Email/Password pada project Firebase atau gunakan tombol "Masuk dengan Google" di bawah.';
    }
    if (code === 'auth/user-not-found') {
      return 'Akun email tersebut belum terdaftar di Firebase Authentication. Hubungi Administrator LSP untuk provisi akun atau gunakan Login Google.';
    }
    if (code === 'auth/wrong-password') {
      return 'Kata sandi yang Anda masukkan salah. Periksa kembali penulisan kata sandi atau klik "Lupa Password?".';
    }
    if (code === 'auth/invalid-credential') {
      return 'Kredensial tidak cocok di Firebase Authentication: pastikan email dan kata sandi benar, atau gunakan tombol "Masuk dengan Google" jika akun Anda terhubung dengan Google.';
    }
    if (code === 'auth/user-disabled') {
      return 'Akun ini dinonaktifkan pada Firebase Authentication. Hubungi Administrator LSP UNINDRA.';
    }
    if (code === 'auth/invalid-email') {
      return 'Format alamat email tidak valid.';
    }
    if (code === 'auth/too-many-requests') {
      return 'Terlalu banyak percobaan login gagal. Silakan tunggu beberapa menit sebelum mencoba lagi atau reset kata sandi.';
    }
    if (code === 'auth/network-request-failed') {
      return 'Gagal menghubungi server Firebase Authentication. Periksa koneksi internet atau pemblokir jaringan Anda.';
    }
    if (code === 'auth/popup-closed-by-user') {
      return 'Jendela login Google ditutup sebelum proses masuk selesai.';
    }
    if (code === 'auth/popup-blocked') {
      return 'Popup login Google diblokir browser. Izinkan popup untuk melanjutkan.';
    }
    if (code === 'auth/unauthorized-domain') {
      return 'Domain aplikasi ini belum ditambahkan ke Authorized Domains di Firebase Console Authentication.';
    }
    return `Autentikasi gagal (${code || 'unknown'}): ${message}`;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    setNeedsVerification(false);

    const identifier = identifierInput.trim();
    if (!identifier || !password) {
      setErrorMsg('Username (NIK/NPM/MET) atau Email dan kata sandi wajib diisi.');
      return;
    }

    logAuthDebug('password_login_attempt', {
      hasAtSymbol: identifier.includes('@'),
      email: identifier.includes('@') ? maskEmailForLog(identifier) : '(non-email-username)'
    });

    if (!identifier.includes('@')) {
      logAuthDebug('password_login_blocked_starter_tier_username_lookup', {
        reason: 'non_email_identifier_requires_backend_admin_iam'
      });
      setErrorMsg(
        `Login dengan username non-email ("${identifier}") tidak dapat mencari email ke server karena project Firebase saat ini berada di Starter Tier (Firebase Admin SDK IAM & Custom Token dibatasi platform). Gunakan alamat email terdaftar + kata sandi atau tombol "Masuk dengan Google", atau tingkatkan project Firebase ke paket standar (Cloud Billing) untuk mengaktifkan lookup NIK/NPM/MET di backend.`
      );
      return;
    }

    setIsLoading(true);
    try {
      await setPersistence(
        auth,
        rememberMe ? browserLocalPersistence : browserSessionPersistence
      );

      const normalizedEmail = identifier.toLowerCase();
      const cred = await signInWithEmailAndPassword(auth, normalizedEmail, password);

      if (!cred.user.emailVerified) {
        logAuthDebug('password_login_email_unverified', {
          uidPrefix: cred.user.uid.slice(0, 8),
          email: maskEmailForLog(cred.user.email)
        });
        setNeedsVerification(true);
        setInfoMsg(
          `Email ${cred.user.email} belum diverifikasi. Aturan keamanan Firestore mewajibkan verifikasi email terlebih dahulu sebelum mengakses data.`
        );
        return;
      }

      const verifyRes = await verifyRegisteredUserInFirestore({
        firebaseUser: cred.user
      });

      if (verifyRes.status === 'not_registered') {
        logAuthDebug('password_login_rejected_not_registered', {
          uidPrefix: cred.user.uid.slice(0, 8),
          email: maskEmailForLog(normalizedEmail)
        });
        await signOut(auth);
        setErrorMsg(
          `Akses ditolak: Email ${normalizedEmail} terautentikasi di Firebase Auth, tetapi belum terdaftar pada database Master User (master_users) LSP UNINDRA. Hubungi Administrator LSP.`
        );
        return;
      }

      if (verifyRes.status === 'inactive') {
        logAuthDebug('password_login_rejected_inactive', {
          uidPrefix: cred.user.uid.slice(0, 8),
          role: verifyRes.user.role
        });
        await signOut(auth);
        setErrorMsg(
          'Akun Anda berstatus Nonaktif di sistem LSP UNINDRA. Hubungi Administrator LSP untuk mengaktifkan kembali.'
        );
        return;
      }

      logAuthDebug('password_login_success', {
        uidPrefix: cred.user.uid.slice(0, 8),
        role: verifyRes.user.role
      });
      onLoginSuccess(verifyRes.user);
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setIsLoading(false);
    }
  };

  /**
   * METHOD 1: Google Account Sign-In
   * - Authenticates with Firebase Auth GoogleAuthProvider.
   * - Checks Firestore master_users by uid/email and enforces active status.
   * - STRICTLY rejects unregistered Google accounts (NEVER auto-creates an LSP account).
   */
  const handleGoogleSignIn = async () => {
    setErrorMsg('');
    setInfoMsg('');
    setNeedsVerification(false);
    setIsLoading(true);

    logAuthDebug('google_login_attempt', {});
    try {
      await setPersistence(
        auth,
        rememberMe ? browserLocalPersistence : browserSessionPersistence
      );
      const cred = await signInWithPopup(auth, googleAuthProvider);
      const blockedEmail = (cred.user.email || '').toLowerCase();

      const verifyRes = await verifyRegisteredUserInFirestore({
        firebaseUser: cred.user
      });

      if (verifyRes.status === 'not_registered') {
        logAuthDebug('google_login_rejected_not_registered', {
          uidPrefix: cred.user.uid.slice(0, 8),
          email: maskEmailForLog(blockedEmail)
        });
        await signOut(auth);
        setErrorMsg(
          `Akun Google Anda (${blockedEmail}) belum terdaftar di sistem LSP UNINDRA. Silakan hubungi administrator.`
        );
        return;
      }

      if (verifyRes.status === 'inactive') {
        logAuthDebug('google_login_rejected_inactive', {
          uidPrefix: cred.user.uid.slice(0, 8),
          role: verifyRes.user.role
        });
        await signOut(auth);
        setErrorMsg(
          'Akun Anda berstatus Nonaktif di sistem LSP UNINDRA. Hubungi Administrator LSP untuk mengaktifkan kembali.'
        );
        return;
      }

      logAuthDebug('google_login_success', {
        uidPrefix: cred.user.uid.slice(0, 8),
        role: verifyRes.user.role
      });
      onLoginSuccess(verifyRes.user);
    } catch (err) {
      try {
        if (
          auth.currentUser &&
          auth.currentUser.email?.toLowerCase() !== BOOTSTRAPPED_ADMIN_EMAIL
        ) {
          await signOut(auth);
        }
      } catch {
        // ignore secondary signOut failure
      }
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setIsLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.MouseEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    const candidate = identifierInput.trim().toLowerCase();
    if (!candidate || !candidate.includes('@')) {
      setErrorMsg(
        'Masukkan alamat email terdaftar Anda pada kolom di atas terlebih dahulu, lalu klik Lupa Password.'
      );
      return;
    }
    setIsLoading(true);
    try {
      await sendPasswordResetEmail(auth, candidate);
      logAuthDebug('password_reset_sent', { email: maskEmailForLog(candidate) });
      setInfoMsg(
        `Tautan reset kata sandi telah dikirimkan melalui Firebase ke ${candidate}. Silakan periksa inbox/spam Anda.`
      );
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setIsLoading(false);
    }
  };

  const handleResendVerification = async () => {
    if (!auth.currentUser) return;
    setIsLoading(true);
    setErrorMsg('');
    try {
      await sendEmailVerification(auth.currentUser);
      setInfoMsg(
        `Email verifikasi ulang telah dikirim ke ${auth.currentUser.email}. Setelah verifikasi selesai, klik tombol "Masuk Sistem".`
      );
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#1e2d3b] flex items-center justify-center p-4 relative overflow-hidden font-sans">
      {/* Background Ornaments */}
      <div className="absolute top-0 left-0 w-96 h-96 bg-[#0D6EFD]/20 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 right-0 w-96 h-96 bg-emerald-600/20 rounded-full blur-3xl pointer-events-none" />

      <div className="max-w-md w-full relative z-10">
        {/* Back Link */}
        <button
          onClick={onBackToLanding}
          className="inline-flex items-center gap-2 text-xs font-semibold text-gray-300 hover:text-white mb-6 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" /> Kembali ke Portal Beranda
        </button>

        {/* Main Card Container */}
        <div className="bg-white rounded-3xl p-8 shadow-2xl border border-gray-100 space-y-6">
          {/* Header Branding */}
          <div className="text-center space-y-2">
            <div className="w-24 h-24 mx-auto rounded-2xl bg-slate-50 border border-gray-200/80 flex items-center justify-center p-2 shadow-sm overflow-hidden">
              <img
                src={LSP_LOGO_URL}
                alt="Logo LSP UNINDRA"
                className="w-full h-full object-contain"
              />
            </div>
            <h2 className="text-2xl font-extrabold text-gray-900 tracking-tight">
              Sistem Informasi LSP
            </h2>
            <p className="text-xs text-gray-500">
              Lembaga Sertifikasi Profesi Universitas Indraprasta PGRI
            </p>
          </div>

          {/* Login Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            {errorMsg && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium rounded-xl flex items-start gap-2 leading-relaxed">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <p>{errorMsg}</p>
              </div>
            )}

            {infoMsg && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium rounded-xl space-y-2">
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{infoMsg}</span>
                </div>
                {needsVerification && auth.currentUser && (
                  <button
                    type="button"
                    onClick={handleResendVerification}
                    disabled={isLoading}
                    className="text-[11px] font-bold text-[#0D6EFD] hover:underline"
                  >
                    Kirim Ulang Email Verifikasi
                  </button>
                )}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Username (NIK/NPM/MET) / Email Terdaftar
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-gray-400 absolute left-3.5 top-3.5" />
                <input
                  type="text"
                  value={identifierInput}
                  onChange={(e) => setIdentifierInput(e.target.value)}
                  placeholder="nama@unindra.ac.id / gmail.com atau Username"
                  autoComplete="username"
                  className="w-full pl-10 pr-4 py-2.5 text-xs bg-gray-50 border border-gray-300 rounded-xl focus:outline-none focus:border-[#0D6EFD] focus:bg-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Kata Sandi (Password)
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-gray-400 absolute left-3.5 top-3.5" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimal 6 karakter"
                  autoComplete="current-password"
                  className="w-full pl-10 pr-10 py-2.5 text-xs bg-gray-50 border border-gray-300 rounded-xl focus:outline-none focus:border-[#0D6EFD] focus:bg-white"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 top-3.5 text-gray-400 hover:text-gray-600"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs pt-1">
              <label className="flex items-center gap-2 cursor-pointer text-gray-600">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="rounded text-[#0D6EFD] focus:ring-[#0D6EFD]"
                />
                Ingat Saya (Persist Sesi)
              </label>
              <a
                href="#reset-password"
                onClick={handleForgotPassword}
                className="text-[#0D6EFD] hover:underline font-semibold"
              >
                Lupa Password?
              </a>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3 text-xs font-bold text-white bg-[#0D6EFD] hover:bg-blue-700 disabled:opacity-60 rounded-xl shadow-md transition-all flex items-center justify-center gap-2"
            >
              {isLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <KeyRound className="w-4 h-4" />
              )}
              Masuk Sistem LSP
            </button>

            <div className="relative flex py-1 items-center">
              <div className="flex-grow border-t border-gray-200" />
              <span className="flex-shrink mx-3 text-[11px] font-semibold text-gray-400 uppercase">
                Atau
              </span>
              <div className="flex-grow border-t border-gray-200" />
            </div>

            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={isLoading}
              className="w-full py-2.5 text-xs font-bold text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-60 border border-gray-300 rounded-xl shadow-sm transition-all flex items-center justify-center gap-2.5"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
                />
              </svg>
              Masuk dengan Google (Akun Terdaftar)
            </button>
          </form>

          {/* Dual Auth Info Box */}
          <div className="p-3 bg-blue-50/80 border border-blue-200 rounded-xl text-[11px] text-blue-900 space-y-1.5">
            <p className="font-bold flex items-center gap-1 text-blue-800">
              <ShieldCheck className="w-3.5 h-3.5 text-blue-600" /> Autentikasi Terintegrasi Firebase:
            </p>
            <p className="text-blue-700 leading-relaxed">
              Hak akses dan role (Admin, Admin TUK, Asesor, Asesi, Admin LSP) ditentukan otomatis dari data akun aktif Anda di Firestore{' '}
              <code className="px-1 py-0.5 bg-white/80 rounded font-mono font-bold">master_users</code>. Gunakan <strong>Akun Google</strong> atau <strong>Email + Password</strong> yang terdaftar aktif.
            </p>
            {onOpenManualBook && (
              <button
                type="button"
                onClick={onOpenManualBook}
                className="inline-flex items-center gap-1.5 font-bold text-[#0D6EFD] hover:underline pt-0.5"
              >
                <BookOpen className="w-3.5 h-3.5" />
                Baca &amp; Unduh Manual Book Operasional (PDF)
              </button>
            )}
          </div>
        </div>

        {/* Footer info */}
        <p className="text-center text-xs text-slate-400 mt-6">
          © 2026 Lembaga Sertifikasi Profesi Universitas Indraprasta PGRI
        </p>
      </div>
    </div>
  );
};
