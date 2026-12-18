import React, { useState, useEffect } from 'react';
import {
  Cloud,
  RefreshCw,
  DownloadCloud,
  UploadCloud,
  CheckCircle2,
  AlertCircle,
  Database,
  Server
} from 'lucide-react';
import {
  AsesorSkemaRelation,
  Asesi,
  JadwalUji,
  SkemaDokumenRecord,
  SkemaSertifikasi,
  TUK
} from '../../types';
import {
  pullSkemaFromSheetsBackend,
  syncAllSkemaToSheetsBackend
} from '../../utils/skemaSheetsApiClient';
import {
  checkApiHealth,
  fetchBootstrapData,
  getSheetsApiUrl,
  isSheetsApiConfigured,
  SheetsHealthResult
} from '../../utils/sheetsApiClient';
import { ASESI_XLS_HEADERS } from '../../utils/excelAsesiJadwal';
import { SweetAlert } from '../common/SweetAlert';

export interface ConnectedDriveDb {
  file: {
    id: string;
    name: string;
    mimeType: string;
    kindLabel: string;
    webViewLink?: string;
  };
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
  skemaList?: SkemaSertifikasi[];
  asesorSkemaList?: AsesorSkemaRelation[];
  skemaDokumenList?: SkemaDokumenRecord[];
  onPullSkemaFromSheets?: (
    skemaList: SkemaSertifikasi[],
    skemaDokumenList: SkemaDokumenRecord[]
  ) => void;
  connectedDb: ConnectedDriveDb | null;
  setConnectedDb: React.Dispatch<React.SetStateAction<ConnectedDriveDb | null>>;
  onNavigateToAsesi: () => void;
  onNavigateToJadwal: () => void;
}

const SHEET_TABLE_LABELS: { key: string; label: string }[] = [
  { key: 'users', label: 'users' },
  { key: 'asesi', label: 'asesi' },
  { key: 'asesor', label: 'asesor' },
  { key: 'skema', label: 'skema' },
  { key: 'tuk', label: 'tuk' },
  { key: 'pendaftaran', label: 'pendaftaran' },
  { key: 'jadwal', label: 'jadwal' },
  { key: 'jadwal_asesor', label: 'jadwal_asesor' },
  { key: 'apl01', label: 'apl01' },
  { key: 'apl02', label: 'apl02' },
  { key: 'mapa', label: 'mapa' },
  { key: 'asesmen', label: 'asesmen' },
  { key: 'dokumen', label: 'dokumen' },
  { key: 'log_aktivitas', label: 'log_aktivitas' },
  { key: 'app_data', label: 'app_data' }
];

export const GoogleDriveSheetDbView: React.FC<GoogleDriveSheetDbViewProps> = ({
  asesiList,
  jadwalList,
  skemaList = [],
  asesorSkemaList = [],
  skemaDokumenList = [],
  onPullSkemaFromSheets,
  onNavigateToAsesi,
  onNavigateToJadwal
}) => {
  const [health, setHealth] = useState<SheetsHealthResult | null>(null);
  const [isCheckingHealth, setIsCheckingHealth] = useState(false);
  const [isSyncingBootstrap, setIsSyncingBootstrap] = useState(false);
  const [isBackendBusy, setIsBackendBusy] = useState(false);
  const [backendStatusMsg, setBackendStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [successAlertOpen, setSuccessAlertOpen] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');

  const apiConfigured = isSheetsApiConfigured();
  const apiUrlDisplay = getSheetsApiUrl();

  const handleTestConnection = async () => {
    if (!apiConfigured) {
      setErrorMsg(
        'VITE_API_URL belum dikonfigurasi. Tambahkan URL Web App Google Apps Script di Environment Variables.'
      );
      return;
    }
    setIsCheckingHealth(true);
    setErrorMsg('');
    try {
      const res = await checkApiHealth();
      setHealth(res);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menghubungi endpoint Google Apps Script.'
      );
    } finally {
      setIsCheckingHealth(false);
    }
  };

  useEffect(() => {
    if (apiConfigured) {
      void handleTestConnection();
    }
  }, [apiConfigured]);

  const handleRefreshBootstrap = async () => {
    setIsSyncingBootstrap(true);
    setErrorMsg('');
    try {
      const data = await fetchBootstrapData();
      setSuccessMessage(
        `Berhasil menyinkronkan ulang seluruh tabel dari "${data.spreadsheetName || 'DATABASE_LSP_UNINDRA'}" melalui Google Apps Script REST API.`
      );
      setSuccessAlertOpen(true);
      await handleTestConnection();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menyinkronkan ulang data dari Google Sheets.'
      );
    } finally {
      setIsSyncingBootstrap(false);
    }
  };

  const handlePushMasterSkemaBackend = async () => {
    setIsBackendBusy(true);
    setErrorMsg('');
    setBackendStatusMsg('');
    try {
      const res = await syncAllSkemaToSheetsBackend({
        skemaList,
        asesorSkemaList,
        skemaDokumenList
      });
      if (!res.ok) {
        setBackendStatusMsg(res.message || 'Sinkronisasi Master Skema ke Google Sheets belum aktif.');
        return;
      }
      const counts = res.counts;
      setSuccessMessage(
        `Berhasil menyinkronkan ke Google Sheets (${res.spreadsheetName || 'DATABASE_LSP_UNINDRA'}): ${counts?.skema ?? skemaList.length} skema, ${counts?.jadwal_asesor ?? asesorSkemaList.length} pemetaan asesor, ${counts?.dokumen ?? skemaDokumenList.length} dokumen.`
      );
      setSuccessAlertOpen(true);
      await handleTestConnection();
    } finally {
      setIsBackendBusy(false);
    }
  };

  const handlePullMasterSkemaBackend = async () => {
    setIsBackendBusy(true);
    setErrorMsg('');
    setBackendStatusMsg('');
    try {
      const res = await pullSkemaFromSheetsBackend();
      if (!res.ok) {
        setBackendStatusMsg(res.message || 'Gagal menarik Master Skema dari Google Sheets API.');
        return;
      }
      if (onPullSkemaFromSheets && res.skema.length > 0) {
        onPullSkemaFromSheets(res.skema, res.dokumen);
        setSuccessMessage(
          `Berhasil menarik ${res.skema.length} Skema & ${res.dokumen.length} Dokumen Skema dari ${res.spreadsheetName || 'DATABASE_LSP_UNINDRA'}.`
        );
        setSuccessAlertOpen(true);
      } else {
        setBackendStatusMsg('Tabel skema di Google Sheets masih kosong.');
      }
    } finally {
      setIsBackendBusy(false);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Top Banner */}
      <div className="bg-gradient-to-r from-[#1e2d3b] via-slate-800 to-emerald-800 text-white rounded-2xl p-6 shadow-xl flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <span className="inline-flex items-center gap-1.5 bg-emerald-500/20 text-emerald-200 border border-emerald-400/30 text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase">
            <Cloud className="w-3.5 h-3.5" /> Database Terpusat Google Sheets
          </span>
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">
            Database Google Sheets (DATABASE_LSP_UNINDRA)
          </h1>
          <p className="text-xs text-slate-300 max-w-2xl">
            Seluruh modul aplikasi terhubung melalui <strong>Google Apps Script Web App REST API</strong> dengan relasi ID tabel pada 15 sheet Google Sheets tanpa akses klien langsung.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleTestConnection()}
            disabled={isCheckingHealth}
            className="px-4 py-2.5 bg-white/15 hover:bg-white/25 text-white border border-white/25 rounded-xl text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${isCheckingHealth ? 'animate-spin' : ''}`} />
            Tes Koneksi API
          </button>
          <button
            type="button"
            onClick={() => void handleRefreshBootstrap()}
            disabled={isSyncingBootstrap || !apiConfigured}
            className="px-4 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-md disabled:opacity-50"
          >
            <DownloadCloud className="w-4 h-4" />
            {isSyncingBootstrap ? 'Menyinkronkan...' : 'Muat Ulang Semua Tabel'}
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 px-4 py-3 rounded-xl text-xs flex items-center gap-2 font-medium">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Connection Status Card */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-gray-100 pb-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <Server className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-gray-900">
                Status Koneksi Google Apps Script Web App
              </h2>
              <p className="text-xs text-gray-500 font-mono break-all mt-0.5">
                {apiConfigured ? apiUrlDisplay : 'VITE_API_URL belum dikonfigurasi'}
              </p>
            </div>
          </div>
          <span
            className={`px-3 py-1 rounded-full text-[11px] font-bold border self-start md:self-center inline-flex items-center gap-1.5 ${
              health
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : apiConfigured
                  ? 'bg-amber-50 text-amber-700 border-amber-200'
                  : 'bg-rose-50 text-rose-700 border-rose-200'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            {health
              ? `Terhubung: ${health.spreadsheetName}`
              : apiConfigured
                ? 'Menunggu Respons API'
                : 'Endpoint Belum Dikonfigurasi'}
          </span>
        </div>

        {/* 15 Tables Overview */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 text-xs">
          {SHEET_TABLE_LABELS.map((tbl) => (
            <div key={tbl.key} className="p-3 rounded-xl bg-slate-50 border border-gray-200">
              <span className="text-[11px] font-mono text-gray-500 block">{tbl.label}</span>
              <strong className="text-base text-gray-900 tabular-nums">
                {health?.tableCounts?.[tbl.key] !== undefined
                  ? `${health.tableCounts[tbl.key]} baris`
                  : '-'}
              </strong>
            </div>
          ))}
        </div>

        <div className="pt-2 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-gray-500">
            Data aktif di sesi aplikasi: <strong>{asesiList.length} Asesi</strong> •{' '}
            <strong>{jadwalList.length} Jadwal</strong> • <strong>{skemaList.length} Skema</strong>
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onNavigateToAsesi}
              className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-[#0D6EFD] font-bold rounded-lg"
            >
              Buka Data Asesi
            </button>
            <button
              type="button"
              onClick={onNavigateToJadwal}
              className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 font-bold rounded-lg"
            >
              Buka Jadwal Uji
            </button>
          </div>
        </div>
      </div>

      {/* Master Skema Sync */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-gray-100 pb-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#0D6EFD] flex items-center justify-center shrink-0">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-gray-900">
                Sinkronisasi Master Skema &amp; Relasi Asesor (Google Sheets API)
              </h3>
              <p className="text-xs text-gray-500 mt-0.5">
                Menyelaraskan tabel <code className="bg-gray-100 px-1 rounded">skema</code>, pemetaan <code className="bg-gray-100 px-1 rounded">jadwal_asesor</code> (ASESOR_SKEMA), dan lampiran <code className="bg-gray-100 px-1 rounded">dokumen</code>.
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-slate-50 border border-gray-200">
            <span className="text-gray-500 block">Tabel skema</span>
            <strong className="text-base text-gray-900">{skemaList.length} skema</strong>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 border border-gray-200">
            <span className="text-gray-500 block">Unit Kompetensi</span>
            <strong className="text-base text-gray-900">
              {skemaList.reduce((acc, s) => acc + (s.unitKompetensiList?.length || 0), 0)} unit
            </strong>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 border border-gray-200">
            <span className="text-gray-500 block">Relasi Asesor-Skema</span>
            <strong className="text-base text-gray-900">{asesorSkemaList.length} relasi</strong>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 border border-gray-200">
            <span className="text-gray-500 block">Dokumen Skema</span>
            <strong className="text-base text-gray-900">{skemaDokumenList.length} dokumen</strong>
          </div>
        </div>

        {backendStatusMsg && (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
            <span>{backendStatusMsg}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={isBackendBusy || !apiConfigured}
            onClick={handlePushMasterSkemaBackend}
            className="px-4 py-2.5 bg-[#0D6EFD] hover:bg-blue-700 disabled:opacity-50 text-white font-bold rounded-xl text-xs shadow-sm flex items-center gap-1.5"
          >
            <UploadCloud className="w-4 h-4" />
            {isBackendBusy ? 'Menyinkronkan...' : 'Simpan Master Skema & Relasi ke Google Sheets'}
          </button>
          <button
            type="button"
            disabled={isBackendBusy || !apiConfigured}
            onClick={handlePullMasterSkemaBackend}
            className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold rounded-xl text-xs shadow-sm flex items-center gap-1.5"
          >
            <DownloadCloud className="w-4 h-4" />
            Tarik Master Skema dari Google Sheets API
          </button>
        </div>

        <div className="text-[11px] text-gray-500 bg-slate-50 p-3 rounded-xl border border-gray-200">
          <strong>Standar Header Import/Export Excel Asesi (13 Kolom):</strong> {ASESI_XLS_HEADERS.join(' • ')}
        </div>
      </div>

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
