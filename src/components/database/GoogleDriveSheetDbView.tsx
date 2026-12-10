import React, { useState, useEffect } from 'react';
import { User as FirebaseUser } from 'firebase/auth';
import {
  Cloud,
  FileSpreadsheet,
  Search,
  RefreshCw,
  DownloadCloud,
  UploadCloud,
  Plus,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  LogOut,
  Link2,
  CalendarPlus,
  Database,
  ShieldAlert,
  Sparkles
} from 'lucide-react';
import { Asesi, JadwalUji, TUK } from '../../types';
import {
  DriveDbFile,
  initWorkspaceAuth,
  googleSignInWorkspace,
  getWorkspaceAccessToken,
  workspaceLogout,
  listDriveSpreadsheetFiles,
  getDriveFileMetadata,
  extractGoogleFileId,
  fetchSpreadsheetMetadata,
  readAsesiFromGoogleSheetTab,
  readJadwalFromGoogleSheetTab,
  readAsesiFromDriveExcelFile,
  createDatabaseSpreadsheet,
  syncToGoogleSpreadsheet,
  uploadXlsToDrive
} from '../../utils/googleWorkspaceDb';
import {
  ASESI_XLS_HEADERS,
  generateAutoSchedulesFromAsesi
} from '../../utils/excelAsesiJadwal';
import { SweetAlert } from '../common/SweetAlert';

export interface ConnectedDriveDb {
  file: DriveDbFile;
  sheetTabs: string[];
  selectedTab: string;
  lastSyncedAt?: string;
}

interface GoogleDriveSheetDbViewProps {
  asesiList: Asesi[];
  setAsesiList: React.Dispatch<React.SetStateAction<Asesi[]>>;
  jadwalList: JadwalUji[];
  setJadwalList: React.Dispatch<React.SetStateAction<JadwalUji[]>>;
  tukList: TUK[];
  connectedDb: ConnectedDriveDb | null;
  setConnectedDb: React.Dispatch<React.SetStateAction<ConnectedDriveDb | null>>;
  onNavigateToAsesi: () => void;
  onNavigateToJadwal: () => void;
}

interface PendingAction {
  type: 'pull' | 'push-sheet' | 'create-sheet' | 'upload-xls';
  title: string;
  description: string;
  confirmLabel: string;
}

export const GoogleDriveSheetDbView: React.FC<GoogleDriveSheetDbViewProps> = ({
  asesiList,
  setAsesiList,
  jadwalList,
  setJadwalList,
  tukList,
  connectedDb,
  setConnectedDb,
  onNavigateToAsesi,
  onNavigateToJadwal
}) => {
  const [needsAuth, setNeedsAuth] = useState<boolean>(!getWorkspaceAccessToken());
  const [googleUser, setGoogleUser] = useState<FirebaseUser | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(getWorkspaceAccessToken());
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  // Drive browser state
  const [driveFiles, setDriveFiles] = useState<DriveDbFile[]>([]);
  const [driveSearch, setDriveSearch] = useState('');
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [directUrlInput, setDirectUrlInput] = useState('');

  // Create/Upload names
  const [newSheetTitle, setNewSheetTitle] = useState('Database_Asesi_Jadwal_LSP_UNINDRA');
  const [newXlsFilename, setNewXlsFilename] = useState(
    `Database_LSP_UNINDRA_${new Date().toISOString().slice(0, 10)}.xls`
  );

  // Pull options
  const [autoScheduleOnPull, setAutoScheduleOnPull] = useState(true);
  const [pullScheduleDate, setPullScheduleDate] = useState(
    new Date(Date.now() + 86400000 * 3).toISOString().slice(0, 10)
  );
  const [pullScheduleQuota, setPullScheduleQuota] = useState(20);

  // Execution & Feedback State
  const [isBusy, setIsBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [successAlertOpen, setSuccessAlertOpen] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');

  useEffect(() => {
    const unsubscribe = initWorkspaceAuth(
      (user, token) => {
        setGoogleUser(user);
        setAccessToken(token);
        setNeedsAuth(false);
      },
      () => {
        setAccessToken(null);
        setNeedsAuth(true);
      }
    );
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (accessToken) {
      handleRefreshDriveFiles(accessToken);
    }
  }, [accessToken]);

  const handleGoogleSignIn = async () => {
    setErrorMsg('');
    setIsLoggingIn(true);
    try {
      const { user, accessToken: token } = await googleSignInWorkspace();
      setGoogleUser(user);
      setAccessToken(token);
      setNeedsAuth(false);
    } catch (err: any) {
      setErrorMsg(
        err?.message || 'Gagal masuk dengan Google. Pastikan pop-up browser tidak diblokir.'
      );
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleSignOut = async () => {
    await workspaceLogout();
    setGoogleUser(null);
    setAccessToken(null);
    setNeedsAuth(true);
    setDriveFiles([]);
  };

  const handleRefreshDriveFiles = async (tokenOverride?: string) => {
    const token = tokenOverride || accessToken || getWorkspaceAccessToken();
    if (!token) {
      setNeedsAuth(true);
      return;
    }
    setLoadingFiles(true);
    setErrorMsg('');
    try {
      const files = await listDriveSpreadsheetFiles(token, driveSearch);
      setDriveFiles(files);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal memuat file dari Google Drive.');
    } finally {
      setLoadingFiles(false);
    }
  };

  const handleSelectDriveFile = async (file: DriveDbFile) => {
    const token = accessToken || getWorkspaceAccessToken();
    if (!token) {
      setNeedsAuth(true);
      return;
    }
    setIsBusy(true);
    setErrorMsg('');
    try {
      if (file.mimeType === 'application/vnd.google-apps.spreadsheet') {
        const meta = await fetchSpreadsheetMetadata(token, file.id);
        const preferredTab =
          meta.sheetTabs.find((t) => t.toLowerCase().includes('asesi')) ||
          meta.sheetTabs[0] ||
          '';
        setConnectedDb({
          file: { ...file, name: meta.title || file.name },
          sheetTabs: meta.sheetTabs,
          selectedTab: preferredTab
        });
      } else {
        setConnectedDb({
          file,
          sheetTabs: ['Sheet Pertama (.xls/.xlsx)'],
          selectedTab: 'Sheet Pertama (.xls/.xlsx)'
        });
      }
      setSuccessMessage(`Berhasil terhubung ke "${file.name}".`);
      setSuccessAlertOpen(true);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal membaca struktur file Drive.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleConnectByUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = accessToken || getWorkspaceAccessToken();
    if (!token) {
      setNeedsAuth(true);
      return;
    }
    const fileId = extractGoogleFileId(directUrlInput);
    if (!fileId) {
      setErrorMsg('Masukkan URL Google Sheet / Google Drive atau File ID yang valid.');
      return;
    }
    setIsBusy(true);
    setErrorMsg('');
    try {
      const file = await getDriveFileMetadata(token, fileId);
      await handleSelectDriveFile(file);
      setDirectUrlInput('');
    } catch (err: any) {
      setErrorMsg(err?.message || 'File ID/URL tidak dapat diakses.');
    } finally {
      setIsBusy(false);
    }
  };

  const executePendingAction = async () => {
    if (!pendingAction) return;
    const actionType = pendingAction.type;
    setPendingAction(null);

    const token = accessToken || getWorkspaceAccessToken();
    if (!token) {
      setNeedsAuth(true);
      return;
    }

    setIsBusy(true);
    setErrorMsg('');
    try {
      if (actionType === 'pull' && connectedDb) {
        let pulledAsesi: Asesi[] = [];
        let pulledJadwal: JadwalUji[] = [];

        if (connectedDb.file.mimeType === 'application/vnd.google-apps.spreadsheet') {
          pulledAsesi = await readAsesiFromGoogleSheetTab(
            token,
            connectedDb.file.id,
            connectedDb.selectedTab
          );
          const jadwalTab = connectedDb.sheetTabs.find((t) =>
            t.toLowerCase().includes('jadwal')
          );
          if (jadwalTab) {
            pulledJadwal = await readJadwalFromGoogleSheetTab(
              token,
              connectedDb.file.id,
              jadwalTab
            );
          }
        } else {
          pulledAsesi = await readAsesiFromDriveExcelFile(token, connectedDb.file.id);
        }

        setAsesiList(pulledAsesi);

        let extraMsg = '';
        if (pulledJadwal.length > 0) {
          setJadwalList(pulledJadwal);
          extraMsg = ` beserta ${pulledJadwal.length} jadwal dari tab Jadwal`;
        } else if (autoScheduleOnPull) {
          const autoGenerated = generateAutoSchedulesFromAsesi(pulledAsesi, {
            tanggalMulai: pullScheduleDate,
            kuotaPerSesi: pullScheduleQuota,
            tukList,
            onlyVerified: true,
            groupByLsp: true,
            namaKegiatanPrefix: 'Uji Kompetensi (Sync Drive)'
          });
          if (autoGenerated.length > 0) {
            setJadwalList((prev) => [
              ...autoGenerated,
              ...prev.filter((j) => !j.autoGenerated)
            ]);
            extraMsg = ` dan membuat ${autoGenerated.length} jadwal otomatis`;
          }
        }

        setConnectedDb((prev) =>
          prev ? { ...prev, lastSyncedAt: new Date().toLocaleTimeString('id-ID') } : prev
        );
        setSuccessMessage(
          `Berhasil menarik ${pulledAsesi.length} data asesi dari "${connectedDb.file.name}"${extraMsg}!`
        );
        setSuccessAlertOpen(true);
      } else if (actionType === 'push-sheet' && connectedDb) {
        await syncToGoogleSpreadsheet(
          token,
          connectedDb.file.id,
          connectedDb.selectedTab || 'Data Asesi',
          asesiList,
          jadwalList
        );
        const meta = await fetchSpreadsheetMetadata(token, connectedDb.file.id);
        setConnectedDb((prev) =>
          prev
            ? {
                ...prev,
                sheetTabs: meta.sheetTabs,
                lastSyncedAt: new Date().toLocaleTimeString('id-ID')
              }
            : prev
        );
        setSuccessMessage(
          `Berhasil menyimpan ${asesiList.length} asesi dan ${jadwalList.length} jadwal ke Google Sheet "${connectedDb.file.name}"!`
        );
        setSuccessAlertOpen(true);
      } else if (actionType === 'create-sheet') {
        const created = await createDatabaseSpreadsheet(
          token,
          newSheetTitle.trim() || 'Database_LSP_UNINDRA',
          asesiList,
          jadwalList
        );
        const newDriveFile: DriveDbFile = {
          id: created.spreadsheetId,
          name: created.title,
          mimeType: 'application/vnd.google-apps.spreadsheet',
          webViewLink: created.spreadsheetUrl,
          kindLabel: 'Google Sheet'
        };
        setConnectedDb({
          file: newDriveFile,
          sheetTabs: ['Data Asesi', 'Jadwal Uji'],
          selectedTab: 'Data Asesi',
          lastSyncedAt: new Date().toLocaleTimeString('id-ID')
        });
        await handleRefreshDriveFiles(token);
        setSuccessMessage(
          `Database Google Sheet baru "${created.title}" berhasil dibuat di Google Drive Anda!`
        );
        setSuccessAlertOpen(true);
      } else if (actionType === 'upload-xls') {
        const uploaded = await uploadXlsToDrive(
          token,
          newXlsFilename.trim() || 'Database_LSP_UNINDRA.xls',
          asesiList,
          jadwalList
        );
        await handleRefreshDriveFiles(token);
        setSuccessMessage(
          `File "${uploaded.name}" (${asesiList.length} asesi & ${jadwalList.length} jadwal) berhasil diunggah ke Google Drive!`
        );
        setSuccessAlertOpen(true);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Terjadi kesalahan saat berkomunikasi dengan Google Drive/Sheets.');
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Top Banner */}
      <div className="bg-gradient-to-r from-[#1e2d3b] via-slate-800 to-emerald-800 text-white rounded-2xl p-6 shadow-xl flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <span className="inline-flex items-center gap-1.5 bg-emerald-500/20 text-emerald-200 border border-emerald-400/30 text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase">
            <Cloud className="w-3.5 h-3.5" /> Integrasi Google Drive & Google Sheets
          </span>
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">
            Database XLS & Google Sheets di Google Drive
          </h1>
          <p className="text-xs text-slate-300 max-w-2xl">
            Hubungkan aplikasi LSP UNINDRA langsung ke file <code>.xls</code> / <code>.xlsx</code> atau <strong>Google Sheet</strong> di Google Drive Anda untuk membaca &amp; menyinkronkan data Asesi (13 header standar) dan Jadwal Uji Kompetensi.
          </p>
        </div>

        {/* Auth Status / Official Sign in with Google */}
        <div className="shrink-0">
          {needsAuth || !accessToken ? (
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={isLoggingIn}
              className="inline-flex items-center gap-3 bg-white hover:bg-gray-50 text-[#1f1f1f] font-medium text-sm px-4 py-2.5 rounded-full border border-[#747775] shadow-md transition-all disabled:opacity-60"
            >
              <svg
                version="1.1"
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 48 48"
                width="20"
                height="20"
                className="shrink-0 block"
              >
                <path
                  fill="#EA4335"
                  d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                />
                <path
                  fill="#4285F4"
                  d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                />
                <path
                  fill="#FBBC05"
                  d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                />
                <path
                  fill="#34A853"
                  d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                />
                <path fill="none" d="M0 0h48v48H0z" />
              </svg>
              <span>{isLoggingIn ? 'Menghubungkan...' : 'Sign in with Google'}</span>
            </button>
          ) : (
            <div className="bg-white/10 backdrop-blur-md border border-white/20 rounded-2xl p-3 flex items-center gap-3">
              {googleUser?.photoURL ? (
                <img
                  src={googleUser.photoURL}
                  alt={googleUser.displayName || 'Google User'}
                  className="w-9 h-9 rounded-full border border-white/30"
                />
              ) : (
                <div className="w-9 h-9 rounded-full bg-emerald-500 text-white font-bold flex items-center justify-center text-xs">
                  {googleUser?.email?.charAt(0).toUpperCase() || 'G'}
                </div>
              )}
              <div className="text-xs min-w-0">
                <p className="font-bold text-white truncate">
                  {googleUser?.displayName || 'Akun Google Terhubung'}
                </p>
                <p className="text-[11px] text-emerald-200 truncate">{googleUser?.email}</p>
              </div>
              <button
                onClick={handleSignOut}
                className="p-2 bg-rose-500/20 hover:bg-rose-500/40 text-rose-100 rounded-xl text-xs transition-colors"
                title="Putuskan Koneksi Google"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 px-4 py-3 rounded-xl text-xs flex items-center gap-2 font-medium">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Unauthenticated Guide */}
      {(needsAuth || !accessToken) && (
        <div className="bg-white rounded-2xl border border-gray-200 p-8 text-center space-y-4 shadow-sm">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <Database className="w-8 h-8" />
          </div>
          <div className="max-w-lg mx-auto space-y-1.5">
            <h2 className="text-lg font-bold text-gray-900">
              Hubungkan Akun Google Drive &amp; Sheets Anda
            </h2>
            <p className="text-xs text-gray-500 leading-relaxed">
              Klik tombol <strong>Sign in with Google</strong> di atas untuk mengakses daftar file <code>.xls</code> / <code>.xlsx</code> dan Google Sheets di Google Drive Anda, membaca data Asesi (13 header), membuat spreadsheet database baru, maupun menyimpan pembaruan jadwal secara langsung.
            </p>
          </div>
          <div className="text-[11px] text-gray-500 bg-slate-50 p-3 rounded-xl border border-gray-200 max-w-2xl mx-auto">
            <strong>Header Kolom Database:</strong> {ASESI_XLS_HEADERS.join(' • ')}
          </div>
        </div>
      )}

      {/* Authenticated Workspace */}
      {!needsAuth && accessToken && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* LEFT: Drive File Browser & New Database Creator */}
          <div className="lg:col-span-6 space-y-6">
            {/* Drive Browser Card */}
            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-gray-900">
                    Pilih File Sheet / XLS dari Google Drive
                  </h3>
                  <p className="text-[11px] text-gray-500">
                    Menampilkan Google Sheets &amp; file Excel (.xls / .xlsx) di Drive Anda
                  </p>
                </div>
                <button
                  onClick={() => handleRefreshDriveFiles()}
                  disabled={loadingFiles}
                  className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold flex items-center gap-1.5"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingFiles ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
              </div>

              {/* Search in Drive */}
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={driveSearch}
                    onChange={(e) => setDriveSearch(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleRefreshDriveFiles()}
                    placeholder="Cari nama file spreadsheet / .xls di Drive..."
                    className="w-full pl-9 pr-3 py-2 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:border-[#0D6EFD]"
                  />
                </div>
                <button
                  onClick={() => handleRefreshDriveFiles()}
                  className="px-4 py-2 bg-[#0D6EFD] hover:bg-blue-700 text-white text-xs font-bold rounded-xl"
                >
                  Cari
                </button>
              </div>

              {/* Connect by URL */}
              <form onSubmit={handleConnectByUrl} className="flex gap-2">
                <div className="relative flex-1">
                  <Link2 className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={directUrlInput}
                    onChange={(e) => setDirectUrlInput(e.target.value)}
                    placeholder="Atau tempel Link / ID Google Sheet atau File XLS Drive..."
                    className="w-full pl-9 pr-3 py-2 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:border-emerald-600"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isBusy || !directUrlInput.trim()}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl"
                >
                  Hubungkan
                </button>
              </form>

              {/* Drive File List */}
              <div className="border border-gray-100 rounded-xl divide-y divide-gray-100 max-h-80 overflow-y-auto">
                {loadingFiles ? (
                  <div className="p-6 text-center text-xs text-gray-500">
                    Memuat daftar file dari Google Drive...
                  </div>
                ) : driveFiles.length === 0 ? (
                  <div className="p-6 text-center text-xs text-gray-400">
                    Tidak ada Google Sheet atau file .xls/.xlsx ditemukan. Anda dapat membuat database baru di bawah.
                  </div>
                ) : (
                  driveFiles.map((file) => {
                    const isSelected = connectedDb?.file.id === file.id;
                    return (
                      <div
                        key={file.id}
                        className={`p-3 flex items-center justify-between gap-3 hover:bg-slate-50 transition-colors ${
                          isSelected ? 'bg-emerald-50/60' : ''
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                              file.kindLabel === 'Google Sheet'
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-indigo-100 text-indigo-700'
                            }`}
                          >
                            <FileSpreadsheet className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-gray-900 truncate">{file.name}</p>
                            <div className="flex items-center gap-2 text-[10px] text-gray-500">
                              <span className="font-semibold">{file.kindLabel}</span>
                              {file.modifiedTime && (
                                <span>
                                  • {new Date(file.modifiedTime).toLocaleDateString('id-ID')}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <button
                          onClick={() => handleSelectDriveFile(file)}
                          disabled={isBusy}
                          className={`px-3 py-1.5 rounded-lg text-[11px] font-bold shrink-0 transition-colors ${
                            isSelected
                              ? 'bg-emerald-600 text-white'
                              : 'bg-blue-50 hover:bg-blue-100 text-[#0D6EFD]'
                          }`}
                        >
                          {isSelected ? 'Terhubung' : 'Pilih'}
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Create New Database / Upload XLS to Drive */}
            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5 space-y-4">
              <h3 className="text-sm font-bold text-gray-900 border-b border-gray-100 pb-2">
                Buat Database Baru di Google Drive
              </h3>

              <div className="space-y-3 text-xs">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    1. Buat Google Sheet Database Baru (Tab Data Asesi &amp; Jadwal Uji)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newSheetTitle}
                      onChange={(e) => setNewSheetTitle(e.target.value)}
                      className="flex-1 px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl"
                    />
                    <button
                      onClick={() =>
                        setPendingAction({
                          type: 'create-sheet',
                          title: 'Buat Google Sheet Database Baru?',
                          description: `Aplikasi akan membuat Google Sheet baru bernama "${newSheetTitle}" di Google Drive Anda dan mengisi ${asesiList.length} data asesi (13 header) serta ${jadwalList.length} jadwal uji.`,
                          confirmLabel: 'Ya, Buat Google Sheet'
                        })
                      }
                      disabled={isBusy}
                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl flex items-center gap-1.5 shrink-0"
                    >
                      <Plus className="w-4 h-4" /> Buat Sheet
                    </button>
                  </div>
                </div>

                <div className="pt-2 border-t border-gray-100">
                  <label className="block font-semibold text-gray-700 mb-1">
                    2. Simpan Snapshot File Excel (.xls) ke Google Drive
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newXlsFilename}
                      onChange={(e) => setNewXlsFilename(e.target.value)}
                      className="flex-1 px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl"
                    />
                    <button
                      onClick={() =>
                        setPendingAction({
                          type: 'upload-xls',
                          title: 'Simpan File .xls ke Google Drive?',
                          description: `Aplikasi akan membuat dan mengunggah file Excel "${newXlsFilename}" berisi ${asesiList.length} asesi dan ${jadwalList.length} jadwal uji ke Google Drive Anda.`,
                          confirmLabel: 'Ya, Upload .xls'
                        })
                      }
                      disabled={isBusy}
                      className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl flex items-center gap-1.5 shrink-0"
                    >
                      <UploadCloud className="w-4 h-4" /> Upload .xls
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT: Connected Database Sync Controls */}
          <div className="lg:col-span-6 space-y-6">
            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 space-y-5">
              <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                  <Database className="w-4 h-4 text-emerald-600" /> Status Database Terhubung
                </h3>
                {connectedDb?.lastSyncedAt && (
                  <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                    Sinkron terakhir: {connectedDb.lastSyncedAt}
                  </span>
                )}
              </div>

              {!connectedDb ? (
                <div className="p-8 bg-slate-50 rounded-2xl border border-dashed border-gray-300 text-center space-y-2">
                  <FileSpreadsheet className="w-8 h-8 text-gray-400 mx-auto" />
                  <p className="text-xs font-bold text-gray-700">
                    Belum ada file Sheet / XLS Drive yang dipilih
                  </p>
                  <p className="text-[11px] text-gray-500">
                    Pilih salah satu file di panel kiri, tempel link Google Sheet, atau klik <strong>Buat Sheet</strong> untuk membuat database baru.
                  </p>
                </div>
              ) : (
                <div className="space-y-5">
                  <div className="p-4 bg-emerald-50/70 border border-emerald-200 rounded-2xl flex items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span className="text-[10px] font-bold uppercase px-2 py-0.5 bg-white text-emerald-700 rounded border border-emerald-200">
                          {connectedDb.file.kindLabel}
                        </span>
                      </div>
                      <p className="text-sm font-extrabold text-gray-900 truncate">
                        {connectedDb.file.name}
                      </p>
                      <p className="text-[11px] text-gray-500 font-mono truncate">
                        ID: {connectedDb.file.id}
                      </p>
                    </div>
                    {connectedDb.file.webViewLink && (
                      <a
                        href={connectedDb.file.webViewLink}
                        target="_blank"
                        rel="noreferrer"
                        className="px-3 py-1.5 bg-white hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-xl text-[11px] font-bold flex items-center gap-1 shrink-0"
                      >
                        Buka <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>

                  {/* Sheet Tab Selector */}
                  {connectedDb.file.mimeType === 'application/vnd.google-apps.spreadsheet' && (
                    <div className="text-xs space-y-1.5">
                      <label className="block font-bold text-gray-700">
                        Pilih Tab Sheet Asesi (dari Metadata Spreadsheet):
                      </label>
                      <select
                        value={connectedDb.selectedTab}
                        onChange={(e) =>
                          setConnectedDb({ ...connectedDb, selectedTab: e.target.value })
                        }
                        className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl font-semibold text-gray-800"
                      >
                        {connectedDb.sheetTabs.map((tab) => (
                          <option key={tab} value={tab}>
                            {tab}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {/* Auto-Schedule Option when Pulling */}
                  <div className="p-4 bg-slate-50 rounded-xl border border-gray-200 space-y-3 text-xs">
                    <label className="flex items-center gap-2 font-bold text-gray-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={autoScheduleOnPull}
                        onChange={(e) => setAutoScheduleOnPull(e.target.checked)}
                        className="rounded text-[#0D6EFD]"
                      />
                      <Sparkles className="w-4 h-4 text-amber-500" />
                      Otomatis buat Jadwal Uji saat menarik data Asesi
                    </label>
                    {autoScheduleOnPull && (
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <span className="text-[10px] text-gray-500 font-semibold block">
                            Tanggal Mulai Uji
                          </span>
                          <input
                            type="date"
                            value={pullScheduleDate}
                            onChange={(e) => setPullScheduleDate(e.target.value)}
                            className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded-lg"
                          />
                        </div>
                        <div>
                          <span className="text-[10px] text-gray-500 font-semibold block">
                            Kuota Maks / Sesi
                          </span>
                          <input
                            type="number"
                            min={1}
                            max={100}
                            value={pullScheduleQuota}
                            onChange={(e) =>
                              setPullScheduleQuota(Number(e.target.value) || 20)
                            }
                            className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded-lg"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Action Buttons */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      onClick={() =>
                        setPendingAction({
                          type: 'pull',
                          title: 'Tarik Data dari Drive / Sheet?',
                          description: `Data Asesi di aplikasi (${asesiList.length} baris saat ini) akan diganti dengan data terbaru dari "${connectedDb.file.name}" (tab: ${connectedDb.selectedTab}).`,
                          confirmLabel: 'Ya, Tarik Data Sekarang'
                        })
                      }
                      disabled={isBusy}
                      className="py-3 px-4 bg-[#0D6EFD] hover:bg-blue-700 disabled:opacity-50 text-white font-bold rounded-xl text-xs shadow-md flex items-center justify-center gap-2"
                    >
                      <DownloadCloud className="w-4 h-4" />
                      Tarik Data ke Aplikasi
                    </button>

                    {connectedDb.file.mimeType === 'application/vnd.google-apps.spreadsheet' ? (
                      <button
                        onClick={() =>
                          setPendingAction({
                            type: 'push-sheet',
                            title: 'Simpan & Timpa Data ke Google Sheet?',
                            description: `Aplikasi akan memperbarui tab "${connectedDb.selectedTab}" dan tab "Jadwal Uji" pada Google Sheet "${connectedDb.file.name}" dengan ${asesiList.length} data asesi dan ${jadwalList.length} jadwal uji.`,
                            confirmLabel: 'Ya, Simpan ke Google Sheet'
                          })
                        }
                        disabled={isBusy}
                        className="py-3 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold rounded-xl text-xs shadow-md flex items-center justify-center gap-2"
                      >
                        <UploadCloud className="w-4 h-4" />
                        Simpan ke Google Sheet
                      </button>
                    ) : (
                      <button
                        onClick={() =>
                          setPendingAction({
                            type: 'upload-xls',
                            title: 'Simpan File .xls Baru ke Google Drive?',
                            description: `File Excel (.xls) tidak diedit langsung secara in-place; aplikasi akan mengunggah versi terbaru "${newXlsFilename}" berisi ${asesiList.length} asesi dan ${jadwalList.length} jadwal ke Google Drive Anda.`,
                            confirmLabel: 'Ya, Upload Versi .xls Baru'
                          })
                        }
                        disabled={isBusy}
                        className="py-3 px-4 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold rounded-xl text-xs shadow-md flex items-center justify-center gap-2"
                      >
                        <UploadCloud className="w-4 h-4" />
                        Simpan .xls Baru ke Drive
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Quick Navigation to Local Tables */}
              <div className="pt-4 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-gray-500">
                  Data di memori aplikasi: <strong>{asesiList.length} Asesi</strong> •{' '}
                  <strong>{jadwalList.length} Jadwal</strong>
                </span>
                <div className="flex gap-2">
                  <button
                    onClick={onNavigateToAsesi}
                    className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-[#0D6EFD] font-bold rounded-lg"
                  >
                    Lihat Tabel Asesi
                  </button>
                  <button
                    onClick={onNavigateToJadwal}
                    className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 font-bold rounded-lg flex items-center gap-1"
                  >
                    <CalendarPlus className="w-3.5 h-3.5" /> Lihat Jadwal
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MANDATORY CONFIRMATION DIALOG FOR MUTATING OPERATIONS */}
      {pendingAction && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4 border border-gray-100">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div className="text-center space-y-1.5">
              <h3 className="text-base font-bold text-gray-900">{pendingAction.title}</h3>
              <p className="text-xs text-gray-600 leading-relaxed">{pendingAction.description}</p>
            </div>
            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setPendingAction(null)}
                className="w-1/2 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold rounded-xl text-xs"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={executePendingAction}
                className="w-1/2 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs shadow-md"
              >
                {pendingAction.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}

      <SweetAlert
        isOpen={successAlertOpen}
        type="success"
        title="Berhasil!"
        message={successMessage}
        onClose={() => setSuccessAlertOpen(false)}
      />
    </div>
  );
};
