import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Info,
  KeyRound,
  LogIn,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
  Users,
  XCircle
} from 'lucide-react';
import { AuthSyncAccountStatus, AuthSyncHistoryRecord, User } from '../../types';
import { evaluateUserForAuthSync } from '../../utils/authProvisioning';
import { getRecentAuthDiagnostics } from '../../utils/authLogger';
import {
  adminResetUserPasswordViaSheetsApi,
  checkApiHealth,
  getSheetsApiUrl,
  isSheetsApiConfigured
} from '../../utils/sheetsApiClient';
import { saveAuthSyncLogToFirestore } from '../../utils/masterFirestore';
import { ROLE_META } from '../../utils/roleMenuConfig';

interface FirebaseAuthSyncViewProps {
  userList: User[];
  authSyncLogs: AuthSyncHistoryRecord[];
  currentActor: {
    uid: string;
    email: string;
    name: string;
  };
  onNavigateToUsers: () => void;
  onSimulateUser?: (user: User) => void;
  simulatingUserId?: string | null;
}

export const FirebaseAuthSyncView: React.FC<FirebaseAuthSyncViewProps> = ({
  userList,
  authSyncLogs,
  currentActor,
  onNavigateToUsers,
  onSimulateUser,
  simulatingUserId
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | AuthSyncAccountStatus>('ALL');
  const [checking, setChecking] = useState(false);
  const [checkMessage, setCheckMessage] = useState('');
  const [resettingUserId, setResettingUserId] = useState<string | null>(null);
  const [tempPasswordBanner, setTempPasswordBanner] = useState<{
    username: string;
    tempPassword: string;
  } | null>(null);
  const [diagnostics, setDiagnostics] = useState(() => getRecentAuthDiagnostics());

  const apiConfigured = isSheetsApiConfigured();

  const evaluated = useMemo(
    () =>
      userList.map((user) => ({
        user,
        evalState: evaluateUserForAuthSync(user)
      })),
    [userList]
  );

  const summary = useMemo(() => {
    let registered = 0;
    let unregistered = 0;
    let inactive = 0;
    let failed = 0;

    evaluated.forEach(({ evalState }) => {
      if (evalState.computedStatus === 'Terdaftar') registered += 1;
      else if (evalState.computedStatus === 'Belum Terdaftar') unregistered += 1;
      else if (evalState.computedStatus === 'Nonaktif') inactive += 1;
      else if (evalState.computedStatus === 'Gagal') failed += 1;
    });

    return {
      total: evaluated.length,
      registered,
      unregistered,
      inactive,
      failed
    };
  }, [evaluated]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return evaluated.filter(({ user, evalState }) => {
      if (statusFilter !== 'ALL' && evalState.computedStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        user.username.toLowerCase().includes(q) ||
        user.name.toLowerCase().includes(q) ||
        (user.nik || '').toLowerCase().includes(q) ||
        (user.npm || '').toLowerCase().includes(q) ||
        (user.met || '').toLowerCase().includes(q) ||
        (evalState.authEmail || '').toLowerCase().includes(q)
      );
    });
  }, [evaluated, search, statusFilter]);

  const handleCheckAllAccounts = async () => {
    setChecking(true);
    setCheckMessage('');
    setDiagnostics(getRecentAuthDiagnostics());

    try {
      let apiInfo = 'Apps Script API aktif';
      if (apiConfigured) {
        const health = await checkApiHealth();
        apiInfo = `Spreadsheet "${health.spreadsheetName}" terhubung (${health.tableCounts?.users ?? summary.total} akun users)`;
      }

      const record: AuthSyncHistoryRecord = {
        id: `SYNC_${Date.now()}`,
        actionType: 'CHECK_STATUS',
        actorUid: currentActor.uid || 'SYSTEM',
        actorEmail: currentActor.email || '',
        actorName: currentActor.name || 'Administrator LSP',
        providerEnabled: apiConfigured,
        totalProcessed: summary.total,
        createdCount: 0,
        alreadyRegisteredCount: summary.registered,
        skippedInactiveCount: summary.inactive,
        failedCount: summary.failed,
        summary: `Pemeriksaan status akun selesai (${apiInfo}): ${summary.registered} aktif & siap login, ${summary.inactive} nonaktif, ${summary.failed} perlu kelengkapan identifier.`,
        details: evaluated.slice(0, 100).map(({ user, evalState }) => ({
          userId: user.id,
          username: user.username,
          nama: user.name,
          email: evalState.authEmail,
          role: user.role,
          outcome:
            evalState.computedStatus === 'Terdaftar'
              ? 'Sudah Ada'
              : evalState.computedStatus === 'Nonaktif'
                ? 'Dilewati (Nonaktif)'
                : 'Gagal',
          reason: evalState.failureReason || undefined
        })),
        createdAtIso: new Date().toISOString()
      };

      if (currentActor.uid) {
        await saveAuthSyncLogToFirestore(record);
      }
      setCheckMessage(record.summary);
    } catch (err) {
      setCheckMessage(
        err instanceof Error
          ? `Pemeriksaan status akun: ${err.message}`
          : 'Pemeriksaan status akun selesai.'
      );
    } finally {
      setChecking(false);
    }
  };

  const handleResetUserPassword = async (user: User) => {
    setResettingUserId(user.id);
    setTempPasswordBanner(null);
    setCheckMessage('');
    try {
      const res = await adminResetUserPasswordViaSheetsApi({
        userId: user.id,
        mustChangePassword: true
      });
      if (res.temporaryPassword) {
        setTempPasswordBanner({
          username: user.username,
          tempPassword: res.temporaryPassword
        });
      }
      setCheckMessage(
        `Kata sandi sementara untuk akun "${user.username}" berhasil di-reset di Google Sheets (pengguna wajib mengganti kata sandi saat login berikutnya).`
      );
    } catch (err) {
      setCheckMessage(
        err instanceof Error ? `Gagal mereset kata sandi: ${err.message}` : 'Gagal mereset kata sandi.'
      );
    } finally {
      setResettingUserId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white p-6 rounded-xl border border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-medium text-slate-500">
            Manajemen Pengguna <span className="mx-1">/</span> Status Akun &amp; Log Aktivitas
          </p>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">
            Status Akun Autentikasi &amp; Log Aktivitas API
          </h2>
          <p className="text-xs text-slate-600">
            Pemantauan akun pada tabel <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">users</code> Google Sheets (<code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">DATABASE_LSP_UNINDRA</code>) dengan verifikasi hash PBKDF2-HMAC-SHA256 di Google Apps Script.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onNavigateToUsers}
            className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg inline-flex items-center gap-1.5"
          >
            <Users className="w-3.5 h-3.5" /> Kembali ke Data User
          </button>
          <button
            type="button"
            disabled={checking}
            onClick={() => void handleCheckAllAccounts()}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#0D6EFD] hover:bg-blue-700 disabled:opacity-60 rounded-lg inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} /> Periksa Status Akun &amp; API
          </button>
        </div>
      </div>

      {checkMessage && (
        <div className="p-4 bg-blue-50 border border-blue-200 rounded-xl text-xs text-blue-900 flex items-start gap-2.5">
          <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
          <p>{checkMessage}</p>
        </div>
      )}

      {tempPasswordBanner && (
        <div className="p-4 bg-amber-50 border border-amber-300 rounded-xl text-xs text-amber-950 space-y-1">
          <p className="font-bold flex items-center gap-1.5">
            <KeyRound className="w-4 h-4 text-amber-700" /> Kata Sandi Sementara (Ditampilkan Sekali)
          </p>
          <p>
            Username: <code className="font-mono font-bold bg-white px-1.5 py-0.5 rounded border">{tempPasswordBanner.username}</code> · Sandi Sementara:{' '}
            <code className="font-mono font-bold bg-white px-1.5 py-0.5 rounded border">{tempPasswordBanner.tempPassword}</code>
          </p>
          <p className="text-[11px] text-amber-800">
            Segera serahkan kepada pemilik akun. Hanya hash PBKDF2-HMAC-SHA256 yang tersimpan di Google Sheets.
          </p>
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <p className="text-xs text-slate-500">Total Akun Users</p>
          <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">{summary.total}</p>
        </div>
        <div className="bg-white p-4 rounded-xl border border-emerald-200">
          <p className="text-xs text-emerald-700 font-medium">Aktif &amp; Siap Login</p>
          <p className="text-2xl font-bold text-emerald-700 tabular-nums mt-1">{summary.registered}</p>
        </div>
        <div className="bg-white p-4 rounded-xl border border-amber-200">
          <p className="text-xs text-amber-700 font-medium">Wajib Ganti Sandi</p>
          <p className="text-2xl font-bold text-amber-700 tabular-nums mt-1">
            {userList.filter((u) => u.mustChangePassword).length}
          </p>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <p className="text-xs text-slate-500">Akun Nonaktif</p>
          <p className="text-2xl font-bold text-slate-600 tabular-nums mt-1">{summary.inactive}</p>
        </div>
        <div className="bg-white p-4 rounded-xl border border-rose-200">
          <p className="text-xs text-rose-700 font-medium">Data Belum Lengkap</p>
          <p className="text-2xl font-bold text-rose-700 tabular-nums mt-1">{summary.failed}</p>
        </div>
      </div>

      {/* Architecture & Apps Script API Readiness Banner */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-blue-50 text-[#0D6EFD] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <p className="font-bold text-slate-900">Verifikasi Hash PBKDF2 di Google Apps Script</p>
            <p className="text-slate-600 leading-relaxed">
              Setiap akun dapat masuk memakai <strong>Username, NIK, NPM, atau No. MET</strong>. Password hash dan salt hanya disimpan dan diverifikasi di server Apps Script, tidak pernah dikirim ke browser.
            </p>
          </div>
        </div>
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
            <Server className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <p className="font-bold text-slate-900">Status Endpoint REST API (VITE_API_URL)</p>
            <p className="text-slate-600 leading-relaxed break-all">
              Status:{' '}
              <span className={`font-semibold ${apiConfigured ? 'text-emerald-700' : 'text-amber-700'}`}>
                {apiConfigured ? getSheetsApiUrl() : 'Belum dikonfigurasi (VITE_API_URL kosong)'}
              </span>
            </p>
          </div>
        </div>
      </div>

      {/* Accounts Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari username, NIK, NPM, MET, nama..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0D6EFD]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(['ALL', 'Terdaftar', 'Nonaktif', 'Gagal'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                  statusFilter === st
                    ? 'bg-[#0D6EFD] text-white border-[#0D6EFD]'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {st === 'ALL' ? 'Semua' : st === 'Terdaftar' ? 'Aktif' : st}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase">
                <th className="py-3 px-4">Username &amp; ID</th>
                <th className="py-3 px-4">Nama Lengkap</th>
                <th className="py-3 px-4">NIK / NPM / MET</th>
                <th className="py-3 px-4">Role</th>
                <th className="py-3 px-4">Status Akun</th>
                <th className="py-3 px-4">Keamanan Sandi</th>
                <th className="py-3 px-4 text-right">Aksi Admin</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filtered.length > 0 ? (
                filtered.map(({ user, evalState }) => (
                  <tr key={user.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <p className="font-mono font-bold text-slate-900">{user.username}</p>
                      <p className="text-[11px] font-mono text-slate-400">{user.id}</p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900">{user.name}</p>
                      <p className="text-[11px] text-slate-500">{evalState.authEmail || '-'}</p>
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-700">
                      {[user.nik && `NIK: ${user.nik}`, user.npm && `NPM: ${user.npm}`, user.met && `MET: ${user.met}`]
                        .filter(Boolean)
                        .join(' · ') || user.npmNidn || '-'}
                    </td>
                    <td className="py-3 px-4 font-semibold uppercase text-[11px] text-slate-700">
                      {ROLE_META[user.role]?.shortLabel || user.role}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-semibold text-[11px] border ${
                          evalState.computedStatus === 'Terdaftar'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : evalState.computedStatus === 'Nonaktif'
                              ? 'bg-slate-100 text-slate-600 border-slate-200'
                              : 'bg-rose-50 text-rose-700 border-rose-200'
                        }`}
                      >
                        {evalState.computedStatus === 'Terdaftar' ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : evalState.computedStatus === 'Gagal' ? (
                          <XCircle className="w-3 h-3" />
                        ) : evalState.computedStatus === 'Nonaktif' ? (
                          <Info className="w-3 h-3" />
                        ) : (
                          <AlertTriangle className="w-3 h-3" />
                        )}
                        {evalState.computedStatus === 'Terdaftar' ? 'Aktif' : evalState.computedStatus}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-[11px] text-slate-600">
                      {user.mustChangePassword ? (
                        <span className="font-semibold text-amber-700">Wajib ganti sandi saat login</span>
                      ) : (
                        evalState.failureReason || 'Sandi aktif (hash server)'
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        {onSimulateUser &&
                          user.id !== currentActor.uid &&
                          evalState.computedStatus !== 'Nonaktif' && (
                            <button
                              type="button"
                              disabled={!apiConfigured || Boolean(simulatingUserId)}
                              onClick={() => onSimulateUser(user)}
                              className="px-2.5 py-1.5 text-[11px] font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg inline-flex items-center gap-1 disabled:opacity-50"
                              title="Masuk simulasi ke akun pengguna ini"
                            >
                              <LogIn className="w-3 h-3" />
                              {simulatingUserId === user.id ? 'Masuk...' : 'Simulasi'}
                            </button>
                          )}
                        <button
                          type="button"
                          disabled={!apiConfigured || resettingUserId === user.id}
                          onClick={() => void handleResetUserPassword(user)}
                          className="px-2.5 py-1.5 text-[11px] font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg inline-flex items-center gap-1 disabled:opacity-50"
                        >
                          <KeyRound className="w-3 h-3" />
                          {resettingUserId === user.id ? 'Mereset...' : 'Reset Sandi'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-xs text-slate-500">
                    Tidak ada akun yang cocok dengan filter saat ini.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Sync History & Safe Diagnostics */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white p-5 rounded-xl border border-slate-200 space-y-3">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#0D6EFD]" /> Riwayat Aktivitas &amp; Pemeriksaan
          </h3>
          {authSyncLogs.length > 0 ? (
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {authSyncLogs.map((log) => (
                <div
                  key={log.id}
                  className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span className="font-semibold text-slate-700">{log.actorName}</span>
                    <span>{log.createdAtIso ? new Date(log.createdAtIso).toLocaleString('id-ID') : '-'}</span>
                  </div>
                  <p className="text-slate-800">{log.summary}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500">
              Belum ada log aktivitas tersimpan. Klik &ldquo;Periksa Status Akun &amp; API&rdquo; untuk mencatat pemeriksaan.
            </p>
          )}
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600" /> Log Diagnostik Sesi (Tanpa Sandi)
            </h3>
            <button
              type="button"
              onClick={() => setDiagnostics(getRecentAuthDiagnostics())}
              className="text-[11px] font-semibold text-[#0D6EFD] hover:underline"
            >
              Segarkan Log
            </button>
          </div>
          {diagnostics.length > 0 ? (
            <div className="space-y-2 max-h-64 overflow-y-auto font-mono text-[11px]">
              {diagnostics.slice(0, 15).map((entry, idx) => (
                <div
                  key={`${entry.timestamp}-${idx}`}
                  className={`p-2.5 rounded-lg border ${
                    entry.level === 'error'
                      ? 'bg-rose-50 border-rose-200 text-rose-800'
                      : entry.level === 'warn'
                        ? 'bg-amber-50 border-amber-200 text-amber-800'
                        : 'bg-slate-50 border-slate-200 text-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 font-bold">
                    <span>[{entry.stage}]</span>
                    <span className="text-[10px] opacity-75">
                      {new Date(entry.timestamp).toLocaleTimeString('id-ID')}
                    </span>
                  </div>
                  <p className="mt-0.5 font-sans">{entry.message}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500">
              Log diagnostik sesi saat ini akan muncul di sini tanpa menampilkan kata sandi atau token.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
