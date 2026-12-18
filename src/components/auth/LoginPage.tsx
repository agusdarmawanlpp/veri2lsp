import React, { useState } from 'react';
import {
  Lock,
  Eye,
  EyeOff,
  ShieldCheck,
  ArrowLeft,
  KeyRound,
  User as UserIcon,
  Loader2,
  AlertCircle
} from 'lucide-react';
import { logAuthEvent } from '../../utils/authLogger';
import { isSheetsApiConfigured, loginWithSheetsApi } from '../../utils/sheetsApiClient';
import { Role, User as UserType } from '../../types';
import { LSP_LOGO_URL } from '../../utils/brandAssets';

interface LoginPageProps {
  onLoginSuccess: (user: UserType) => void;
  onBackToLanding: () => void;
  users?: UserType[];
}

export const LoginPage: React.FC<LoginPageProps> = ({
  onLoginSuccess,
  onBackToLanding
}) => {
  const [selectedRole, setSelectedRole] = useState<Role>('admin');
  const [identifierInput, setIdentifierInput] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const apiConfigured = isSheetsApiConfigured();

  const roleLabels: Record<Role, string> = {
    admin: 'Administrator',
    adminTUK: 'Admin TUK',
    asesor: 'Asesor',
    asesi: 'Asesi',
    pimpinan: 'Admin LSP / Pimpinan'
  };

  const handleRoleSelect = (role: Role) => {
    setSelectedRole(role);
    setErrorMsg('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const rawIdentifier = identifierInput.trim();
    if (!rawIdentifier || !password) {
      setErrorMsg('Username / NIK / NPM / MET serta kata sandi wajib diisi.');
      return;
    }

    if (!apiConfigured) {
      setErrorMsg(
        'Endpoint Google Apps Script API (VITE_API_URL) belum dikonfigurasi. Atur URL Web App Google Apps Script terlebih dahulu sebelum melakukan autentikasi.'
      );
      return;
    }

    logAuthEvent('info', 'sheets_login_attempt', 'Memulai autentikasi melalui Google Apps Script API', {
      identifier: rawIdentifier,
      selectedRoleHint: selectedRole
    });

    setIsLoading(true);
    try {
      const result = await loginWithSheetsApi({
        identifier: rawIdentifier,
        password,
        expectedRole: selectedRole
      });

      const loggedUser: UserType = {
        ...result.user,
        mustChangePassword: result.mustChangePassword
      };

      setSelectedRole(loggedUser.role);
      logAuthEvent('info', 'sheets_login_success', 'Login berhasil melalui Google Apps Script API', {
        userId: loggedUser.id,
        role: loggedUser.role
      });
      onLoginSuccess(loggedUser);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Autentikasi gagal. Periksa kembali kredensial Anda.';
      logAuthEvent('warn', 'sheets_login_failed', 'Login gagal melalui Google Apps Script API', {
        identifier: rawIdentifier,
        errorMessage: msg
      });
      setErrorMsg(msg);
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
          <div className="bg-gray-100 p-1 rounded-2xl grid grid-cols-5 gap-1">
            {(['admin', 'asesor', 'asesi', 'pimpinan', 'adminTUK'] as Role[]).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => handleRoleSelect(r)}
                className={`py-2 px-1 text-[10px] font-bold rounded-xl transition-all ${
                  selectedRole === r
                    ? 'bg-[#0D6EFD] text-white shadow-sm'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                {r === 'admin'
                  ? 'Admin'
                  : r === 'adminTUK'
                    ? 'Admin TUK'
                    : r === 'pimpinan'
                      ? 'Admin LSP'
                      : roleLabels[r]}
              </button>
            ))}
          </div>

          {!apiConfigured && (
            <div className="p-3 bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium rounded-xl flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                Konfigurasi <code className="font-mono font-bold">VITE_API_URL</code> belum diatur. Hubungi Administrator untuk menghubungkan URL Web App Google Apps Script.
              </span>
            </div>
          )}

          {/* Login Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            {errorMsg && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium rounded-xl">
                <p>{errorMsg}</p>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                {selectedRole === 'asesi'
                  ? 'Username / NPM / NIK Asesi'
                  : selectedRole === 'asesor'
                    ? 'Username / No. MET Asesor'
                    : selectedRole === 'adminTUK'
                      ? 'Username / NIK Admin TUK'
                      : selectedRole === 'pimpinan'
                        ? 'Username / NIK Admin LSP / Pimpinan'
                        : 'Username / NIK Administrator LSP'}
              </label>
              <div className="relative">
                <UserIcon className="w-4 h-4 text-gray-400 absolute left-3.5 top-3.5" />
                <input
                  type="text"
                  value={identifierInput}
                  onChange={(e) => setIdentifierInput(e.target.value)}
                  placeholder="Masukkan Username / NIK / NPM / MET"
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
                  placeholder="Masukkan kata sandi"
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

            <button
              type="submit"
              disabled={isLoading || !apiConfigured}
              className="w-full py-3 text-xs font-bold text-white bg-[#0D6EFD] hover:bg-blue-700 disabled:opacity-60 rounded-xl shadow-md transition-all flex items-center justify-center gap-2"
            >
              {isLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <KeyRound className="w-4 h-4" />
              )}
              Masuk Sistem {roleLabels[selectedRole]}
            </button>
          </form>

          {/* Info Box */}
          <div className="p-3 bg-blue-50/80 border border-blue-200 rounded-xl text-[11px] text-blue-900 space-y-1">
            <p className="font-bold flex items-center gap-1 text-blue-800">
              <ShieldCheck className="w-3.5 h-3.5 text-blue-600" /> Autentikasi Terpusat Google Sheets API:
            </p>
            <p className="text-blue-700">
              Gunakan <strong>Username, NIK, NPM, atau No. MET</strong> yang aktif pada tabel{' '}
              <code className="font-mono bg-white/80 px-1 rounded">users</code>. Tidak ada pembuatan akun otomatis saat login; lupa kata sandi dapat direset oleh Administrator.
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
