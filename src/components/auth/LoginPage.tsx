import React, { useState } from 'react';
import {
  Award,
  Lock,
  User,
  Eye,
  EyeOff,
  ShieldCheck,
  ArrowLeft,
  KeyRound,
  Mail,
  UserPlus,
  Loader2,
  CheckCircle2
} from 'lucide-react';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile
} from 'firebase/auth';
import { auth, googleAuthProvider } from '../../firebase';
import {
  getPendingSelfRegistration,
  registerAuthUserToMasterUsers,
  savePendingSelfRegistration,
  setAuthRegisterIntent,
  verifyRegisteredUserInFirestore
} from '../../utils/masterFirestore';
import { Role, User as UserType } from '../../types';
import { LSP_LOGO_URL } from '../../utils/brandAssets';

interface LoginPageProps {
  onLoginSuccess: (user: UserType) => void;
  onBackToLanding: () => void;
  users?: UserType[];
}

export const LoginPage: React.FC<LoginPageProps> = ({
  onLoginSuccess,
  onBackToLanding,
  users = []
}) => {
  const [selectedRole, setSelectedRole] = useState<Role>('admin');
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState<string>('');
  const [emailInput, setEmailInput] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [rememberMe, setRememberMe] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [infoMsg, setInfoMsg] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [needsVerification, setNeedsVerification] = useState<boolean>(false);
  const [unregisteredEmail, setUnregisteredEmail] = useState<string>('');

  const roleLabels: Record<Role, string> = {
    admin: 'Administrator',
    adminTUK: 'Admin TUK',
    asesor: 'Asesor',
    asesi: 'Asesi',
    pimpinan: 'Pimpinan'
  };

  const handleRoleSelect = (role: Role) => {
    setSelectedRole(role);
    setErrorMsg('');
    setInfoMsg('');
    setUnregisteredEmail('');
  };

  const mapFirebaseAuthError = (err: unknown): string => {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: string }).code)
        : '';
    const message = err instanceof Error ? err.message : String(err);

    if (code === 'auth/operation-not-allowed' || code === 'auth/configuration-not-found') {
      return 'Provider Email/Password belum diaktifkan di Firebase Console → Authentication → Sign-in method. Silakan aktifkan Email/Password atau gunakan tombol "Masuk dengan Google" di bawah.';
    }
    if (
      code === 'auth/invalid-credential' ||
      code === 'auth/wrong-password' ||
      code === 'auth/user-not-found'
    ) {
      return 'Email atau kata sandi tidak valid. Periksa kembali kredensial Firebase Anda atau gunakan Login Google.';
    }
    if (code === 'auth/email-already-in-use') {
      return 'Email ini sudah terdaftar di Firebase Authentication. Silakan masuk menggunakan mode Login.';
    }
    if (code === 'auth/weak-password') {
      return 'Kata sandi terlalu lemah. Gunakan minimal 6 karakter.';
    }
    if (code === 'auth/invalid-email') {
      return 'Format alamat email tidak valid.';
    }
    if (code === 'auth/too-many-requests') {
      return 'Terlalu banyak percobaan login. Silakan tunggu beberapa saat sebelum mencoba lagi.';
    }
    if (code === 'auth/popup-closed-by-user') {
      return 'Jendela login Google ditutup sebelum selesai.';
    }
    if (code === 'auth/popup-blocked') {
      return 'Popup login diblokir oleh browser. Mohon izinkan popup untuk melanjutkan login Google.';
    }
    return `Autentikasi gagal: ${message}`;
  };

  const resolveEmailFromInput = (raw: string): string => {
    const trimmed = raw.trim();
    if (trimmed.includes('@')) return trimmed.toLowerCase();
    const q = trimmed.toLowerCase();
    const matched = users.find(
      (u) =>
        u.username.toLowerCase() === q ||
        u.email.toLowerCase() === q ||
        (u.npmNidn &&
          u.npmNidn
            .toLowerCase()
            .split('/')
            .some((part) => part.trim() === q))
    );
    return matched?.email ? matched.email.toLowerCase() : trimmed;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    setNeedsVerification(false);
    setUnregisteredEmail('');

    const resolvedEmail = resolveEmailFromInput(emailInput);
    if (!resolvedEmail || !password) {
      setErrorMsg('Email dan kata sandi wajib diisi.');
      return;
    }
    if (!resolvedEmail.includes('@')) {
      setErrorMsg('Masukkan alamat email yang valid untuk autentikasi Firebase.');
      return;
    }
    if (authMode === 'register' && !fullName.trim()) {
      setErrorMsg('Nama lengkap wajib diisi saat pendaftaran akun baru.');
      return;
    }

    setIsLoading(true);
    try {
      await setPersistence(
        auth,
        rememberMe ? browserLocalPersistence : browserSessionPersistence
      );

      if (authMode === 'register') {
        const cred = await createUserWithEmailAndPassword(auth, resolvedEmail, password);
        if (fullName.trim()) {
          await updateProfile(cred.user, { displayName: fullName.trim() });
        }
        savePendingSelfRegistration(resolvedEmail, fullName.trim());
        await sendEmailVerification(cred.user);
        setNeedsVerification(true);
        setInfoMsg(
          `Akun berhasil didaftarkan! Email verifikasi telah dikirim ke ${resolvedEmail}. Silakan klik tautan verifikasi di inbox/spam email Anda lalu login kembali untuk melengkapi pendaftaran ke Master User (atau gunakan Daftar dengan Google untuk akses instan).`
        );
        setAuthMode('login');
        return;
      }

      const cred = await signInWithEmailAndPassword(auth, resolvedEmail, password);
      if (!cred.user.emailVerified) {
        setNeedsVerification(true);
        setInfoMsg(
          `Email ${cred.user.email} belum terverifikasi. Aturan keamanan Firestore mewajibkan verifikasi email terlebih dahulu. Periksa kotak masuk/spam Anda atau gunakan Login Google.`
        );
        return;
      }

      const verifyRes = await verifyRegisteredUserInFirestore({
        firebaseUser: cred.user
      });

      if (verifyRes.status === 'not_registered') {
        const pendingReg = getPendingSelfRegistration(cred.user.email);
        if (pendingReg) {
          const regRes = await registerAuthUserToMasterUsers({
            firebaseUser: cred.user,
            fullName: pendingReg.name
          });
          if (regRes.status === 'inactive') {
            await signOut(auth);
            setErrorMsg(
              'Akun ini berstatus Nonaktif di sistem LSP. Hubungi Administrator LSP untuk mengaktifkan kembali.'
            );
            return;
          }
          onLoginSuccess(regRes.user);
          return;
        }

        await signOut(auth);
        const blockedEmail = (cred.user.email || resolvedEmail).toLowerCase();
        setUnregisteredEmail(blockedEmail);
        setErrorMsg(
          `Akses ditolak: Email ${blockedEmail} belum terdaftar di database Master User (master_users). Silakan daftar terlebih dahulu pada tab "Daftar Akun Baru" atau hubungi Administrator LSP.`
        );
        return;
      }

      if (verifyRes.status === 'inactive') {
        await signOut(auth);
        setErrorMsg(
          'Akun ini berstatus Nonaktif di sistem LSP. Hubungi Administrator LSP untuk mengaktifkan kembali.'
        );
        return;
      }

      if (verifyRes.user.role !== 'pimpinan') {
        setSelectedRole(verifyRes.user.role);
      }
      onLoginSuccess(verifyRes.user);
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg('');
    setInfoMsg('');
    setNeedsVerification(false);
    setUnregisteredEmail('');
    setIsLoading(true);
    const isRegisterTab = authMode === 'register';
    if (isRegisterTab) {
      setAuthRegisterIntent(true);
    }
    try {
      await setPersistence(
        auth,
        rememberMe ? browserLocalPersistence : browserSessionPersistence
      );
      const cred = await signInWithPopup(auth, googleAuthProvider);

      if (isRegisterTab) {
        const regRes = await registerAuthUserToMasterUsers({
          firebaseUser: cred.user,
          fullName: fullName.trim() || cred.user.displayName || undefined
        });
        if (regRes.status === 'inactive') {
          await signOut(auth);
          setErrorMsg(
            'Akun ini berstatus Nonaktif di sistem LSP. Hubungi Administrator LSP untuk mengaktifkan kembali.'
          );
          return;
        }
        if (regRes.user.role !== 'pimpinan') {
          setSelectedRole(regRes.user.role);
        }
        onLoginSuccess(regRes.user);
        return;
      }

      const verifyRes = await verifyRegisteredUserInFirestore({
        firebaseUser: cred.user
      });

      if (verifyRes.status === 'not_registered') {
        await signOut(auth);
        const blockedEmail = (cred.user.email || '').toLowerCase();
        setUnregisteredEmail(blockedEmail);
        setErrorMsg(
          `Akses ditolak: Email ${blockedEmail} belum terdaftar di database Master User (master_users). Anda tidak dapat masuk — silakan daftar terlebih dahulu pada tab "Daftar Akun Baru".`
        );
        return;
      }

      if (verifyRes.status === 'inactive') {
        await signOut(auth);
        setErrorMsg(
          'Akun ini berstatus Nonaktif di sistem LSP. Hubungi Administrator LSP untuk mengaktifkan kembali.'
        );
        return;
      }

      if (verifyRes.user.role !== 'pimpinan') {
        setSelectedRole(verifyRes.user.role);
      }
      onLoginSuccess(verifyRes.user);
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      if (isRegisterTab) {
        setAuthRegisterIntent(false);
      }
      setIsLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.MouseEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    const resolvedEmail = resolveEmailFromInput(emailInput);
    if (!resolvedEmail || !resolvedEmail.includes('@')) {
      setErrorMsg('Masukkan alamat email akun Anda terlebih dahulu pada kolom Email, lalu klik Lupa Password.');
      return;
    }
    setIsLoading(true);
    try {
      await sendPasswordResetEmail(auth, resolvedEmail);
      setInfoMsg(
        `Tautan reset kata sandi telah dikirimkan melalui Firebase ke ${resolvedEmail}. Silakan periksa inbox/spam Anda.`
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

          {/* Role Context Switcher */}
          <div className="bg-gray-100 p-1 rounded-2xl grid grid-cols-4 gap-1">
            {(['admin', 'adminTUK', 'asesor', 'asesi'] as Role[]).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => handleRoleSelect(r)}
                className={`py-2 text-[11px] font-bold rounded-xl transition-all ${
                  selectedRole === r
                    ? 'bg-[#0D6EFD] text-white shadow-sm'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                {r === 'adminTUK' ? 'Admin TUK' : roleLabels[r] === 'Administrator' ? 'Admin' : roleLabels[r]}
              </button>
            ))}
          </div>

          {/* Auth Mode Tabs (Login / Daftar) */}
          <div className="flex items-center justify-between border-b border-gray-100 pb-2 text-xs">
            <button
              type="button"
              onClick={() => {
                setAuthMode('login');
                setErrorMsg('');
                setInfoMsg('');
              }}
              className={`font-bold pb-1 transition-colors ${
                authMode === 'login'
                  ? 'text-[#0D6EFD] border-b-2 border-[#0D6EFD]'
                  : 'text-gray-400 hover:text-gray-700'
              }`}
            >
              Masuk Akun Terdaftar
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode('register');
                setErrorMsg('');
                setInfoMsg('');
              }}
              className={`font-bold pb-1 flex items-center gap-1 transition-colors ${
                authMode === 'register'
                  ? 'text-[#0D6EFD] border-b-2 border-[#0D6EFD]'
                  : 'text-gray-400 hover:text-gray-700'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" /> Daftar Akun Baru
            </button>
          </div>

          {/* Login / Register Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            {errorMsg && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium rounded-xl space-y-2">
                <p>{errorMsg}</p>
                {unregisteredEmail && authMode === 'login' && (
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('register');
                      setEmailInput(unregisteredEmail);
                      setErrorMsg('');
                      setUnregisteredEmail('');
                    }}
                    className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#0D6EFD] hover:underline"
                  >
                    <UserPlus className="w-3.5 h-3.5" /> Daftar Sekarang dengan {unregisteredEmail}
                  </button>
                )}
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

            {authMode === 'register' && (
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Nama Lengkap Sesuai Identitas
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-gray-400 absolute left-3.5 top-3.5" />
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Contoh: Rizky Pratama Kurniawan"
                    className="w-full pl-10 pr-4 py-2.5 text-xs bg-gray-50 border border-gray-300 rounded-xl focus:outline-none focus:border-[#0D6EFD] focus:bg-white"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                {selectedRole === 'asesi'
                  ? 'Email Asesi Terdaftar'
                  : selectedRole === 'asesor'
                    ? 'Email Asesor Kompetensi'
                    : selectedRole === 'adminTUK'
                      ? 'Email Admin TUK'
                      : 'Email Administrator LSP'}
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-gray-400 absolute left-3.5 top-3.5" />
                <input
                  type="text"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="nama@unindra.ac.id / gmail.com"
                  autoComplete="email"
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
                  autoComplete={authMode === 'register' ? 'new-password' : 'current-password'}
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
              {authMode === 'register'
                ? 'Daftar Akun Firebase'
                : `Masuk Sistem ${roleLabels[selectedRole]}`}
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
              {authMode === 'register'
                ? 'Daftar dengan Google (Firebase Auth)'
                : 'Masuk dengan Google (Firebase Auth)'}
            </button>
          </form>

          {/* Firebase Auth Info Box */}
          <div className="p-3 bg-blue-50/80 border border-blue-200 rounded-xl text-[11px] text-blue-900 space-y-1">
            <p className="font-bold flex items-center gap-1 text-blue-800">
              <ShieldCheck className="w-3.5 h-3.5 text-blue-600" /> Autentikasi Terintegrasi Firebase &amp; Master User:
            </p>
            <p className="text-blue-700">
              Hanya email yang terdaftar pada <strong>Master User (master_users)</strong> yang diizinkan masuk dan hak akses ditentukan otomatis sesuai <strong>role</strong> akun. Jika belum terdaftar, silakan lakukan pendaftaran pada tab <strong>Daftar Akun Baru</strong>.
            </p>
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
