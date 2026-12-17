import React, { useState } from 'react';
import { updatePassword } from 'firebase/auth';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  ShieldCheck
} from 'lucide-react';
import { auth } from '../../firebase';
import { User } from '../../types';
import { DEFAULT_INITIAL_PASSWORD } from '../../utils/asesiUserSync';
import { changePasswordViaBackend } from '../../utils/authApi';
import { LSP_LOGO_URL } from '../../utils/brandAssets';
import { markUserPasswordChangedInFirestore } from '../../utils/masterFirestore';
import { getRoleIdFromRole, ROLE_META } from '../../utils/roleMenuConfig';

interface ForceChangePasswordModalProps {
  user: User;
  onPasswordChanged: (updatedUser: User) => void;
  onLogout: () => void;
}

export const ForceChangePasswordModal: React.FC<ForceChangePasswordModalProps> = ({
  user,
  onPasswordChanged,
  onLogout
}) => {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const roleMeta = ROLE_META[user.role];
  const roleId = user.role_id || getRoleIdFromRole(user.role);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (newPassword.length < 6) {
      setErrorMsg('Kata sandi baru minimal 6 karakter.');
      return;
    }
    if (newPassword.length > 120) {
      setErrorMsg('Kata sandi maksimal 120 karakter.');
      return;
    }
    if (newPassword === DEFAULT_INITIAL_PASSWORD) {
      setErrorMsg(
        `Kata sandi baru tidak boleh sama dengan password awal "${DEFAULT_INITIAL_PASSWORD}".`
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('Konfirmasi kata sandi baru tidak cocok.');
      return;
    }

    const fbUser = auth.currentUser;
    if (!fbUser) {
      setErrorMsg('Sesi autentikasi tidak ditemukan. Silakan login kembali.');
      return;
    }

    setSubmitting(true);
    try {
      const idToken = await fbUser.getIdToken();
      const res = await changePasswordViaBackend(idToken, { newPassword });
      if (res.ok && res.user) {
        onPasswordChanged({ ...res.user, mustChangePassword: false });
        return;
      }

      // Fallback when backend Admin IAM is not yet enabled on preview host
      if (res.code === 'ADMIN_IAM_REQUIRED' || (res.status ?? 500) >= 500) {
        await updatePassword(fbUser, newPassword);
        await markUserPasswordChangedInFirestore(user.id);
        onPasswordChanged({ ...user, mustChangePassword: false });
        return;
      }

      setErrorMsg(res.message || 'Gagal memperbarui kata sandi. Silakan coba lagi.');
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: string }).code)
          : '';
      if (code === 'auth/requires-recent-login') {
        setErrorMsg(
          'Sesi autentikasi perlu diperbarui. Silakan keluar lalu masuk kembali untuk mengganti kata sandi.'
        );
      } else if (code === 'auth/weak-password') {
        setErrorMsg('Kata sandi terlalu lemah. Gunakan minimal 6 karakter yang lebih kuat.');
      } else {
        setErrorMsg(
          err instanceof Error ? err.message : 'Terjadi kendala saat menyimpan kata sandi baru.'
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#1e2d3b] flex items-center justify-center p-4 relative overflow-hidden font-sans">
      <div className="absolute top-0 left-0 w-96 h-96 bg-[#0D6EFD]/20 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 right-0 w-96 h-96 bg-emerald-600/20 rounded-full blur-3xl pointer-events-none" />

      <div className="max-w-md w-full relative z-10">
        <div className="bg-white rounded-3xl p-8 shadow-2xl border border-gray-100 space-y-6">
          <div className="text-center space-y-2">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-slate-50 border border-gray-200/80 flex items-center justify-center p-2 shadow-sm overflow-hidden">
              <img
                src={LSP_LOGO_URL}
                alt="Logo LSP UNINDRA"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold">
              <KeyRound className="w-3.5 h-3.5" /> Aktivasi Login Pertama Wajib Ganti Sandi
            </div>
            <h2 className="text-xl font-extrabold text-gray-900 tracking-tight">
              Buat Kata Sandi Baru
            </h2>
            <p className="text-xs text-gray-500 leading-relaxed">
              Demi keamanan akun, pengguna dengan password awal{' '}
              <code className="px-1.5 py-0.5 bg-gray-100 rounded font-mono font-bold text-gray-800">
                {DEFAULT_INITIAL_PASSWORD}
              </code>{' '}
              wajib mengganti kata sandi sebelum mengakses dashboard.
            </p>
          </div>

          {/* Account Summary */}
          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-slate-900 truncate">{user.name}</span>
              <span
                className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                  roleMeta?.badgeClass || 'bg-blue-50 text-blue-700 border-blue-200'
                }`}
              >
                {roleMeta?.shortLabel || user.role} (Role {roleId})
              </span>
            </div>
            <p className="text-[11px] text-slate-600 font-mono">
              Username: <strong className="text-slate-900">{user.username}</strong>
            </p>
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            {errorMsg && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium rounded-xl">
                {errorMsg}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Kata Sandi Baru
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-gray-400 absolute left-3.5 top-3.5" />
                <input
                  type={showNew ? 'text' : 'password'}
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimal 6 karakter (bukan lsp123)"
                  autoComplete="new-password"
                  className="w-full pl-10 pr-10 py-2.5 text-xs bg-gray-50 border border-gray-300 rounded-xl focus:outline-none focus:border-[#0D6EFD] focus:bg-white"
                />
                <button
                  type="button"
                  onClick={() => setShowNew(!showNew)}
                  className="absolute right-3.5 top-3.5 text-gray-400 hover:text-gray-600"
                >
                  {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Konfirmasi Kata Sandi Baru
              </label>
              <div className="relative">
                <CheckCircle2 className="w-4 h-4 text-gray-400 absolute left-3.5 top-3.5" />
                <input
                  type={showConfirm ? 'text' : 'password'}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Ulangi kata sandi baru"
                  autoComplete="new-password"
                  className="w-full pl-10 pr-10 py-2.5 text-xs bg-gray-50 border border-gray-300 rounded-xl focus:outline-none focus:border-[#0D6EFD] focus:bg-white"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm(!showConfirm)}
                  className="absolute right-3.5 top-3.5 text-gray-400 hover:text-gray-600"
                >
                  {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 text-xs font-bold text-white bg-[#0D6EFD] hover:bg-blue-700 disabled:opacity-60 rounded-xl shadow-md transition-all flex items-center justify-center gap-2"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ShieldCheck className="w-4 h-4" />
              )}
              Simpan Kata Sandi &amp; Masuk Dashboard
            </button>

            <button
              type="button"
              onClick={onLogout}
              disabled={submitting}
              className="w-full py-2.5 text-xs font-semibold text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-xl transition-colors flex items-center justify-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" /> Keluar / Ganti Akun
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
