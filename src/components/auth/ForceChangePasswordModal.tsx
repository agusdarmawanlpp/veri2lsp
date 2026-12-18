import React, { useState } from 'react';
import { Eye, EyeOff, KeyRound, Loader2, LogOut, ShieldAlert } from 'lucide-react';
import { User } from '../../types';
import { logAuthEvent } from '../../utils/authLogger';
import { changePasswordViaSheetsApi } from '../../utils/sheetsApiClient';

interface ForceChangePasswordModalProps {
  currentUser: User;
  onPasswordUpdated: (updatedUser?: User) => void;
  onLogout: () => void;
}

export const ForceChangePasswordModal: React.FC<ForceChangePasswordModalProps> = ({
  currentUser,
  onPasswordUpdated,
  onLogout
}) => {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!currentPassword) {
      setErrorMsg('Kata sandi saat ini wajib diisi.');
      return;
    }
    if (newPassword.length < 8) {
      setErrorMsg('Kata sandi baru minimal terdiri dari 8 karakter.');
      return;
    }
    if (newPassword === currentPassword) {
      setErrorMsg('Kata sandi baru harus berbeda dengan kata sandi saat ini.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('Konfirmasi kata sandi baru tidak cocok.');
      return;
    }

    setIsSubmitting(true);
    try {
      const updatedUser = await changePasswordViaSheetsApi({
        currentPassword,
        newPassword
      });
      logAuthEvent('info', 'must_change_password_completed', 'Pengguna berhasil mengganti kata sandi awal', {
        userId: currentUser.id
      });
      onPasswordUpdated(updatedUser);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal memperbarui kata sandi. Silakan coba lagi.'
      );
      logAuthEvent('warn', 'must_change_password_failed', 'Gagal mengganti kata sandi wajib', {
        userId: currentUser.id
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-5">
        <div className="flex items-start gap-3 border-b border-slate-100 pb-4">
          <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center shrink-0">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-bold text-slate-900">
              Wajib Ganti Kata Sandi Awal
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Demi keamanan akun <strong>{currentUser.username}</strong>, Anda wajib mengganti kata sandi sementara sebelum menggunakan sistem LSP UNINDRA.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl font-medium">
              {errorMsg}
            </div>
          )}

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Kata Sandi Saat Ini
            </label>
            <div className="relative">
              <input
                type={showPasswords ? 'text' : 'password'}
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Masukkan kata sandi saat ini"
                className="w-full px-3 py-2.5 pr-9 bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:border-[#0D6EFD] focus:bg-white"
              />
              <button
                type="button"
                onClick={() => setShowPasswords((s) => !s)}
                className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
              >
                {showPasswords ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Kata Sandi Baru (Min. 8 Karakter)
            </label>
            <input
              type={showPasswords ? 'text' : 'password'}
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimal 8 karakter"
              className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:border-[#0D6EFD] focus:bg-white"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Konfirmasi Kata Sandi Baru
            </label>
            <input
              type={showPasswords ? 'text' : 'password'}
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Ulangi kata sandi baru"
              className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:border-[#0D6EFD] focus:bg-white"
            />
          </div>

          <div className="pt-2 flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              onClick={onLogout}
              disabled={isSubmitting}
              className="sm:w-1/3 py-2.5 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl inline-flex items-center justify-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" /> Keluar
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="sm:w-2/3 py-2.5 px-4 bg-[#0D6EFD] hover:bg-blue-700 disabled:opacity-60 text-white font-bold rounded-xl shadow-md inline-flex items-center justify-center gap-1.5"
            >
              {isSubmitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <KeyRound className="w-4 h-4" />
              )}
              Simpan Kata Sandi Baru
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
