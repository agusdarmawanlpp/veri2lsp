import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  CheckSquare,
  Download,
  Eye,
  Printer,
  Save,
  Square,
  X
} from 'lucide-react';
import { INITIAL_MAPA01, INITIAL_SKEMA } from '../../data/mockData';
import {
  APL01Data,
  Asesi,
  MAPA01Data,
  SkemaSertifikasi,
  User
} from '../../types';
import {
  buildMapa01ArchiveFilename,
  exportMapa01ArchivePdf,
  MAPA01ExportRecord
} from '../../utils/mapa01PdfExport';
import { SweetAlert } from '../common/SweetAlert';

interface FRMAPA01FormProps {
  submissions?: APL01Data[];
  skemaList?: SkemaSertifikasi[];
  asesiList?: Asesi[];
  currentUser?: User | null;
  mapa01Records?: MAPA01Data[];
  onSaveMapa01?: (item: MAPA01Data) => Promise<void> | void;
  onDeleteMapa01?: (id: string) => Promise<void> | void;
}

const MAPA01_STORAGE_PREFIX = 'lsp_unindra_mapa01_v1_';

const loadStoredMapa01 = (key: string): MAPA01Data | null => {
  try {
    const raw = localStorage.getItem(`${MAPA01_STORAGE_PREFIX}${key}`);
    if (!raw) return null;
    return JSON.parse(raw) as MAPA01Data;
  } catch {
    return null;
  }
};

const saveStoredMapa01 = (key: string, data: MAPA01Data): void => {
  try {
    localStorage.setItem(`${MAPA01_STORAGE_PREFIX}${key}`, JSON.stringify(data));
  } catch {
    // ignore quota errors
  }
};

const buildDefaultMapa01FromApl01 = (
  apl01: APL01Data,
  skemaList: SkemaSertifikasi[],
  asesiList: Asesi[],
  currentUser?: User | null
): MAPA01Data => {
  const matchedSkema =
    skemaList.find(
      (s) =>
        s.id === apl01.skemaId ||
        s.namaSkema.toLowerCase() === apl01.namaSkema.toLowerCase()
    ) || skemaList[0];
  const matchedAsesi = asesiList.find((a) => a.id === apl01.asesiId);
  const asesorName =
    apl01.direviewOlehAsesor ||
    apl01.asesorTujuanNama ||
    (currentUser?.role === 'asesor' ? currentUser.name : '') ||
    INITIAL_MAPA01.asesorName;

  return {
    ...INITIAL_MAPA01,
    id: `MAPA01-${apl01.asesiId}`,
    asesiId: apl01.asesiId,
    apl01Id: apl01.id,
    skemaId: matchedSkema?.id || apl01.skemaId,
    kodeSkema: matchedSkema?.kodeSkema || '',
    asesiName: apl01.namaLengkap,
    asesorName,
    skemaName: matchedSkema?.namaSkema || apl01.namaSkema,
    tujuanAsesmen: apl01.tujuanAsesmen || 'Sertifikasi',
    lokasiAsesmen: INITIAL_MAPA01.lokasiAsesmen,
    tanggalAsesmen:
      apl01.tanggalReviewAsesor ||
      matchedAsesi?.tanggalDaftar ||
      apl01.tanggalPermohonan ||
      INITIAL_MAPA01.tanggalAsesmen,
    status:
      apl01.lanjutKeApl02 || apl01.statusVerifikasi === 'Diterima'
        ? 'Disetujui'
        : 'Draft',
    lingkunganAsesmen: 'Tempat kerja simulasi',
    peluangBukti: 'Tersedia',
    hubunganStandar: ['Bukti untuk mendukung asesmen'],
    pelaksanaAsesmen: ['Lembaga Sertifikasi UNINDRA'],
    konfirmasiRelevan: ['Manajer sertifikasi LSP'],
    standarIndustri: ['Standar Kompetensi'],
    modifikasiDetail: {
      karakteristikKandidat: 'Tidak Ada',
      kebutuhanKontekstualisasi: 'Tidak Ada',
      saranPelatihan: 'Tidak Ada',
      penyesuaianPerangkat: 'Tidak Ada',
      peluangTerintegrasi: 'Tidak Ada'
    },
    penyusunNama: asesorName,
    penyusunMet: 'MET.000.001234 2024',
    validatorNama: 'Manajer Sertifikasi LSP UNINDRA',
    validatorMet: 'MET.000.000812 2024',
    tanggalDisusun: new Date().toISOString().slice(0, 10)
  };
};

export const FRMAPA01Form: React.FC<FRMAPA01FormProps> = ({
  submissions = [],
  skemaList = INITIAL_SKEMA,
  asesiList = [],
  currentUser,
  mapa01Records = [],
  onSaveMapa01
}) => {
  const poolKeyList = useMemo(
    () => (submissions.length > 0 ? submissions.map((s) => s.asesiId) : ['default']),
    [submissions]
  );

  const [storedMap, setStoredMap] = useState<Record<string, MAPA01Data>>(() => {
    const map: Record<string, MAPA01Data> = {};
    poolKeyList.forEach((key) => {
      const saved = loadStoredMapa01(key);
      if (saved) map[key] = saved;
    });
    mapa01Records.forEach((rec) => {
      const key = rec.asesiId || 'default';
      map[key] = rec;
    });
    return map;
  });

  useEffect(() => {
    const map: Record<string, MAPA01Data> = {};
    poolKeyList.forEach((key) => {
      const saved = loadStoredMapa01(key);
      if (saved) map[key] = saved;
    });
    mapa01Records.forEach((rec) => {
      const key = rec.asesiId || 'default';
      map[key] = rec;
    });
    setStoredMap(map);
  }, [poolKeyList, mapa01Records]);

  const [selectedAsesiId, setSelectedAsesiId] = useState<string>(
    () =>
      submissions.find((s) => s.lanjutKeApl02 || s.statusVerifikasi === 'Diterima')
        ?.asesiId ||
      submissions[0]?.asesiId ||
      'default'
  );

  const activeApl01 = useMemo(
    () =>
      submissions.find((s) => s.asesiId === selectedAsesiId) ||
      submissions[0] ||
      undefined,
    [submissions, selectedAsesiId]
  );

  const activeStorageKey = activeApl01?.asesiId || 'default';

  const [mapaData, setMapaData] = useState<MAPA01Data>(() => {
    const cloudSaved = mapa01Records.find((r) => (r.asesiId || 'default') === activeStorageKey);
    if (cloudSaved) return cloudSaved;
    const saved = loadStoredMapa01(activeStorageKey);
    if (saved) return saved;
    if (activeApl01) {
      return buildDefaultMapa01FromApl01(activeApl01, skemaList, asesiList, currentUser);
    }
    return {
      ...INITIAL_MAPA01,
      lingkunganAsesmen: 'Tempat kerja simulasi',
      peluangBukti: 'Tersedia',
      hubunganStandar: ['Bukti untuk mendukung asesmen'],
      pelaksanaAsesmen: ['Lembaga Sertifikasi UNINDRA'],
      konfirmasiRelevan: ['Manajer sertifikasi LSP'],
      standarIndustri: ['Standar Kompetensi'],
      modifikasiDetail: {
        karakteristikKandidat: 'Tidak Ada',
        kebutuhanKontekstualisasi: 'Tidak Ada',
        saranPelatihan: 'Tidak Ada',
        penyesuaianPerangkat: 'Tidak Ada',
        peluangTerintegrasi: 'Tidak Ada'
      },
      penyusunNama: INITIAL_MAPA01.asesorName,
      tanggalDisusun: new Date().toISOString().slice(0, 10)
    };
  });

  useEffect(() => {
    const cloudSaved = mapa01Records.find((r) => (r.asesiId || 'default') === activeStorageKey);
    if (cloudSaved) {
      setMapaData(cloudSaved);
      return;
    }
    const saved = loadStoredMapa01(activeStorageKey);
    if (saved) {
      setMapaData(saved);
    } else if (activeApl01) {
      setMapaData(
        buildDefaultMapa01FromApl01(activeApl01, skemaList, asesiList, currentUser)
      );
    }
  }, [activeStorageKey, activeApl01, skemaList, asesiList, currentUser, mapa01Records]);

  const [selectedArchiveIds, setSelectedArchiveIds] = useState<string[]>([]);
  const [hasSavedInSession, setHasSavedInSession] = useState(false);
  const [lastSavedRecord, setLastSavedRecord] = useState<MAPA01ExportRecord | null>(null);
  const [printPreviewRecords, setPrintPreviewRecords] = useState<MAPA01ExportRecord[] | null>(
    null
  );
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  const [alertState, setAlertState] = useState<{
    isOpen: boolean;
    type: 'success' | 'info' | 'warning' | 'error';
    title: string;
    message: string;
  }>({
    isOpen: false,
    type: 'success',
    title: '',
    message: ''
  });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const updated: MAPA01Data = {
      ...mapaData,
      asesiId: activeApl01?.asesiId || mapaData.asesiId || 'default',
      apl01Id: activeApl01?.id || mapaData.apl01Id,
      asesiEmail: activeApl01?.email || mapaData.asesiEmail || '',
      asesorEmail: activeApl01?.asesorEmail || mapaData.asesorEmail || '',
      status: 'Disetujui',
      tanggalDisusun: mapaData.tanggalDisusun || new Date().toISOString().slice(0, 10)
    };
    saveStoredMapa01(activeStorageKey, updated);
    if (onSaveMapa01) {
      await onSaveMapa01(updated);
    }
    setMapaData(updated);
    setStoredMap((prev) => ({ ...prev, [activeStorageKey]: updated }));

    const recordId = activeApl01?.id || updated.id;
    const savedRec: MAPA01ExportRecord = { apl01: activeApl01, mapa01: updated };
    setLastSavedRecord(savedRec);
    setHasSavedInSession(true);
    setSelectedArchiveIds((prev) =>
      prev.includes(recordId) ? prev : [...prev, recordId]
    );

    setAlertState({
      isOpen: true,
      type: 'success',
      title: 'Rencana Asesmen FR.MAPA.01 Tersimpan!',
      message: `Dokumen perencanaan aktivitas dan proses asesmen untuk ${updated.asesiName} telah disimpan ke Google Sheets. Tombol Cetak FR.MAPA.01 kini aktif untuk mengunduh PDF.`
    });
  };

  // Build export pool
  const exportablePool: MAPA01ExportRecord[] = useMemo(() => {
    if (submissions.length === 0) {
      return [{ apl01: undefined, mapa01: mapaData }];
    }
    return submissions.map((apl01) => {
      const isCurrent = activeApl01?.id === apl01.id;
      const saved = storedMap[apl01.asesiId];
      const effectiveMapa = isCurrent
        ? mapaData
        : saved || buildDefaultMapa01FromApl01(apl01, skemaList, asesiList, currentUser);
      return { apl01, mapa01: effectiveMapa };
    });
  }, [submissions, activeApl01, storedMap, mapaData, skemaList, asesiList, currentUser]);

  const getRecordId = (rec: MAPA01ExportRecord) => rec.apl01?.id || rec.mapa01.id;

  const isRecordAccepted = (rec: MAPA01ExportRecord) =>
    Boolean(
      rec.apl01?.lanjutKeApl02 ||
        rec.apl01?.statusVerifikasi === 'Diterima' ||
        rec.mapa01.status === 'Disetujui' ||
        storedMap[rec.apl01?.asesiId || 'default']
    );

  const acceptedRecords = useMemo(
    () => exportablePool.filter(isRecordAccepted),
    [exportablePool, storedMap]
  );

  const bulkTargetRecords = useMemo(() => {
    if (selectedArchiveIds.length > 0) {
      return exportablePool.filter((rec) =>
        selectedArchiveIds.includes(getRecordId(rec))
      );
    }
    if (acceptedRecords.length > 0) {
      return acceptedRecords;
    }
    return lastSavedRecord ? [lastSavedRecord] : [];
  }, [selectedArchiveIds, exportablePool, acceptedRecords, lastSavedRecord]);

  const allPoolSelected =
    exportablePool.length > 0 &&
    exportablePool.every((rec) => selectedArchiveIds.includes(getRecordId(rec)));

  const toggleSelectArchiveItem = (id: string) => {
    setSelectedArchiveIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAllPool = () => {
    if (allPoolSelected) {
      setSelectedArchiveIds([]);
    } else {
      setSelectedArchiveIds(exportablePool.map(getRecordId));
    }
  };

  const handleExportPdfArchive = async (targetRecords: MAPA01ExportRecord[]) => {
    if (targetRecords.length === 0 || isExportingPdf) return;
    setIsExportingPdf(true);
    try {
      const exportedFilename = await exportMapa01ArchivePdf(targetRecords, skemaList);
      setAlertState({
        isOpen: true,
        type: 'success',
        title: 'Arsip PDF FR.MAPA.01 Berhasil Diunduh',
        message: `File ${exportedFilename} (${targetRecords.length} pemohon, multi-halaman resmi FR.MAPA.01) telah diekspor dan diunduh.`
      });
    } catch (err) {
      setAlertState({
        isOpen: true,
        type: 'error',
        title: 'Gagal Mengekspor PDF',
        message:
          err instanceof Error
            ? err.message
            : 'Terjadi kesalahan saat membuat file arsip PDF FR.MAPA.01.'
      });
    } finally {
      setIsExportingPdf(false);
    }
  };

  const showPrintControls =
    hasSavedInSession ||
    Boolean(storedMap[activeStorageKey]) ||
    acceptedRecords.length > 0;

  const toggleArrayValue = (
    currentArr: string[] | undefined,
    value: string
  ): string[] => {
    const arr = currentArr || [];
    return arr.includes(value) ? arr.filter((v) => v !== value) : [...arr, value];
  };

  const mod = mapaData.modifikasiDetail || {};

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Header Banner */}
      <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded border border-emerald-200">
              FR.MAPA.01
            </span>
            <span className="text-gray-400">·</span>
            <span className="text-[11px] font-semibold text-gray-600">
              Pemohon: <strong className="text-gray-900">{mapaData.asesiName}</strong>
            </span>
          </div>
          <h2 className="text-xl font-bold text-gray-900">
            Merencanakan Aktivitas dan Proses Asesmen
          </h2>
          <p className="text-xs text-gray-500">
            Penetapan pendekatan, metode, bukti, serta perangkat asesmen yang akan digunakan oleh Asesor.
          </p>
        </div>

        <div className="flex flex-col sm:items-end gap-2.5 shrink-0">
          {submissions.length > 0 && (
            <select
              value={activeStorageKey}
              onChange={(e) => setSelectedAsesiId(e.target.value)}
              className="px-3 py-2 text-xs bg-gray-50 border border-gray-200 rounded-xl font-semibold text-gray-800 focus:outline-none focus:border-[#0D6EFD]"
            >
              {submissions.map((s) => (
                <option key={s.id} value={s.asesiId}>
                  {s.namaLengkap} ({s.statusVerifikasi === 'Diterima' || s.lanjutKeApl02 ? 'Diterima' : s.statusVerifikasi})
                </option>
              ))}
            </select>
          )}

          {showPrintControls && bulkTargetRecords.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setPrintPreviewRecords(bulkTargetRecords)}
                className="px-3.5 py-2 text-xs font-bold text-gray-700 bg-slate-100 hover:bg-slate-200 border border-gray-300 rounded-xl inline-flex items-center gap-1.5 transition-colors"
              >
                <Eye className="w-3.5 h-3.5 text-[#0D6EFD]" />
                <span>Pratinjau Cetak ({bulkTargetRecords.length})</span>
              </button>

              <button
                type="button"
                onClick={() => handleExportPdfArchive(bulkTargetRecords)}
                disabled={isExportingPdf}
                className="px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-sm inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 whitespace-nowrap"
              >
                <Printer className="w-4 h-4" />
                <span>
                  {isExportingPdf
                    ? 'Mengekspor PDF...'
                    : selectedArchiveIds.length > 0
                      ? `Cetak FR.MAPA.01 (${selectedArchiveIds.length} Terpilih)`
                      : `Cetak FR.MAPA.01 (${bulkTargetRecords.length} Diterima)`}
                </span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Post-Save Quick Print Banner */}
      {hasSavedInSession && lastSavedRecord && (
        <div className="bg-emerald-50/80 border border-emerald-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div className="space-y-0.5">
              <p className="font-extrabold text-emerald-950">
                Data FR.MAPA.01 Tersimpan — Arsip PDF Siap Dicetak
              </p>
              <p className="text-[11px] text-emerald-800">
                Perencanaan asesmen untuk <strong>{lastSavedRecord.mapa01.asesiName}</strong> telah disimpan. Unduh arsip PDF multi-halaman berformat{' '}
                <code className="bg-white/80 px-1.5 py-0.5 rounded border border-emerald-200 font-mono text-[10px]">
                  {buildMapa01ArchiveFilename([lastSavedRecord])}
                </code>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setPrintPreviewRecords([lastSavedRecord])}
              className="px-3.5 py-2 rounded-xl bg-white hover:bg-emerald-50 text-emerald-800 border border-emerald-300 font-bold text-xs inline-flex items-center gap-1.5"
            >
              <Eye className="w-3.5 h-3.5" /> Pratinjau Cetak
            </button>
            <button
              type="button"
              onClick={() => handleExportPdfArchive([lastSavedRecord])}
              disabled={isExportingPdf}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs inline-flex items-center gap-1.5 shadow-sm"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Cetak FR.MAPA.01</span>
            </button>
          </div>
        </div>
      )}

      {/* Daftar Pemohon FR.MAPA.01 & Pengarsipan / Cetak Per Baris */}
      {showPrintControls && exportablePool.length > 0 && (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 bg-slate-50 border-b border-gray-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-bold text-xs text-gray-900 uppercase tracking-wider">
                Daftar Pemohon FR.MAPA.01 &amp; Pengarsipan PDF
              </h3>
              <p className="text-[11px] text-gray-500">
                Pilih beberapa pemohon untuk pengarsipan massal atau klik Cetak FR.MAPA.01 pada tiap baris pemohon yang diterima.
              </p>
            </div>
            {selectedArchiveIds.length > 0 && (
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-blue-50 text-[#0D6EFD] border border-blue-200">
                {selectedArchiveIds.length} Pemohon Terpilih
              </span>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs min-w-[760px]">
              <thead>
                <tr className="bg-white border-b border-gray-200 text-[11px] font-bold text-gray-600 uppercase">
                  <th className="py-2.5 px-3 w-10 text-center">
                    <button
                      type="button"
                      onClick={toggleSelectAllPool}
                      className="inline-flex items-center justify-center text-gray-500 hover:text-[#0D6EFD]"
                      title="Pilih Semua untuk Pengarsipan Massal PDF FR.MAPA.01"
                    >
                      {allPoolSelected ? (
                        <CheckSquare className="w-4 h-4 text-[#0D6EFD]" />
                      ) : (
                        <Square className="w-4 h-4" />
                      )}
                    </button>
                  </th>
                  <th className="py-2.5 px-4">Nama Pemohon (Asesi)</th>
                  <th className="py-2.5 px-4">Skema Sertifikasi</th>
                  <th className="py-2.5 px-4">Asesor Kompetensi</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-center">Aksi Cetak</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {exportablePool.map((rec) => {
                  const recId = getRecordId(rec);
                  const accepted = isRecordAccepted(rec);
                  const isRowSelected = selectedArchiveIds.includes(recId);
                  const isCurrentRow = activeStorageKey === (rec.apl01?.asesiId || 'default');

                  return (
                    <tr
                      key={recId}
                      className={`hover:bg-blue-50/30 transition-colors ${
                        isCurrentRow ? 'bg-blue-50/40' : ''
                      }`}
                    >
                      <td className="py-3 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => toggleSelectArchiveItem(recId)}
                          className="inline-flex items-center justify-center text-gray-400 hover:text-[#0D6EFD]"
                          title="Pilih untuk Pengarsipan Massal"
                        >
                          {isRowSelected ? (
                            <CheckSquare className="w-4 h-4 text-[#0D6EFD]" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                        </button>
                      </td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() =>
                            rec.apl01?.asesiId && setSelectedAsesiId(rec.apl01.asesiId)
                          }
                          className="text-left hover:text-[#0D6EFD]"
                        >
                          <p className="font-bold text-gray-900">{rec.mapa01.asesiName}</p>
                          <p className="text-[11px] text-gray-500 font-mono">
                            {rec.apl01?.noPermohonan || rec.mapa01.id}
                          </p>
                        </button>
                      </td>
                      <td className="py-3 px-4 font-medium text-gray-800">
                        {rec.mapa01.skemaName}
                      </td>
                      <td className="py-3 px-4 text-gray-700">{rec.mapa01.asesorName}</td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-bold text-[10px] ${
                            accepted
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-amber-50 text-amber-800 border border-amber-200'
                          }`}
                        >
                          {accepted ? 'Diterima / Disetujui' : 'Draft'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        {accepted ? (
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setPrintPreviewRecords([rec])}
                              className="p-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 transition-colors"
                              title="Pratinjau Cetak FR.MAPA.01"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleExportPdfArchive([rec])}
                              disabled={isExportingPdf}
                              className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] inline-flex items-center gap-1 shadow-xs transition-colors whitespace-nowrap disabled:opacity-50"
                              title={`Unduh ${buildMapa01ArchiveFilename([rec])}`}
                            >
                              <Printer className="w-3.5 h-3.5" />
                              <span>Cetak FR.MAPA.01</span>
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-gray-400 italic">Menunggu Diterima</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-6">
        {/* Detail Identitas */}
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 space-y-4 text-xs">
          <h3 className="font-bold text-sm text-gray-900 border-b border-gray-100 pb-2">
            Informasi Skema &amp; Penguji
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Nama Asesi (Peserta)</label>
              <input
                type="text"
                value={mapaData.asesiName}
                onChange={(e) => setMapaData({ ...mapaData, asesiName: e.target.value })}
                className="w-full p-2 bg-gray-50 border border-gray-300 rounded-xl"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Nama Asesor Kompetensi</label>
              <input
                type="text"
                value={mapaData.asesorName}
                onChange={(e) => setMapaData({ ...mapaData, asesorName: e.target.value })}
                className="w-full p-2 bg-gray-50 border border-gray-300 rounded-xl"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Skema Sertifikasi</label>
              <input
                type="text"
                value={mapaData.skemaName}
                onChange={(e) => setMapaData({ ...mapaData, skemaName: e.target.value })}
                className="w-full p-2 bg-blue-50/80 border border-blue-200 font-bold text-blue-900 rounded-xl"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">TUK &amp; Tanggal Asesmen</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  aria-label="Lokasi Asesmen (TUK)"
                  value={mapaData.lokasiAsesmen}
                  onChange={(e) => setMapaData({ ...mapaData, lokasiAsesmen: e.target.value })}
                  className="w-full p-2 bg-gray-50 border border-gray-300 rounded-xl"
                />
                <input
                  type="text"
                  aria-label="Tanggal Asesmen"
                  value={mapaData.tanggalAsesmen}
                  onChange={(e) => setMapaData({ ...mapaData, tanggalAsesmen: e.target.value })}
                  className="w-full p-2 bg-gray-50 border border-gray-300 rounded-xl"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Bagian 1 & 2: Pendekatan, Konteks & Metode Asesmen */}
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 space-y-5 text-xs">
          <h3 className="font-bold text-sm text-gray-900 border-b border-gray-100 pb-2">
            1. Pendekatan, Konteks &amp; 2. Metode Asesmen
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold text-gray-700 mb-1">
                1.1 Kategori Asesi / Pendekatan Asesmen
              </label>
              <select
                value={mapaData.pendekatanAsesmen}
                onChange={(e) => setMapaData({ ...mapaData, pendekatanAsesmen: e.target.value })}
                className="w-full p-2 bg-gray-50 border border-gray-300 rounded-xl font-medium"
              >
                <option value="Hasil pelatihan dan / atau pendidikan, dimana Kurikulum dan fasilitaspraktek mampu telusur terhadap standar kompetensi">
                  Hasil pelatihan/pendidikan (Kurikulum telusur standar kompetensi)
                </option>
                <option value="Hasil pelatihan dan / atau pendidikan, dimana kurikulum belum berbasiskompetensi.">
                  Hasil pelatihan/pendidikan (Kurikulum belum berbasis kompetensi)
                </option>
                <option value="Pekerja berpengalaman, dimana berasal dari industri/tempat kerja yangdalamoperasionalnya mampu telusur dengan standar kompetensi">
                  Pekerja berpengalaman (Mampu telusur standar kompetensi)
                </option>
                <option value="Pekerja berpengalaman, dimana berasal dari industri/tempat kerja yangdalamoperasionalnya belum berbasis kompetensi.">
                  Pekerja berpengalaman (Belum berbasis kompetensi)
                </option>
                <option value="Pelatihan / belajar mandiri atau otodidak.">
                  Pelatihan / belajar mandiri atau otodidak
                </option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-gray-700 mb-1">Tujuan Asesmen</label>
              <select
                value={mapaData.tujuanAsesmen}
                onChange={(e) => setMapaData({ ...mapaData, tujuanAsesmen: e.target.value })}
                className="w-full p-2 bg-gray-50 border border-gray-300 rounded-xl font-medium"
              >
                <option value="Sertifikasi">Sertifikasi</option>
                <option value="Pengakuan Kompetensi Terkini (PKT)">
                  Pengakuan Kompetensi Terkini (PKT)
                </option>
                <option value="Rekognisi Pembelajaran Lampau (RPL)">
                  Rekognisi Pembelajaran Lampau (RPL)
                </option>
                <option value="Lainnya">Lainnya</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-gray-700 mb-1">Lingkungan Asesmen</label>
              <select
                value={mapaData.lingkunganAsesmen || 'Tempat kerja simulasi'}
                onChange={(e) =>
                  setMapaData({
                    ...mapaData,
                    lingkunganAsesmen: e.target.value as 'Tempat kerja nyata' | 'Tempat kerja simulasi'
                  })
                }
                className="w-full p-2 bg-gray-50 border border-gray-300 rounded-xl font-medium"
              >
                <option value="Tempat kerja simulasi">Tempat kerja simulasi</option>
                <option value="Tempat kerja nyata">Tempat kerja nyata</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-gray-700 mb-1">
                Peluang Pengumpulan Bukti
              </label>
              <select
                value={mapaData.peluangBukti || 'Tersedia'}
                onChange={(e) =>
                  setMapaData({
                    ...mapaData,
                    peluangBukti: e.target.value as 'Tersedia' | 'Terbatas'
                  })
                }
                className="w-full p-2 bg-gray-50 border border-gray-300 rounded-xl font-medium"
              >
                <option value="Tersedia">Tersedia</option>
                <option value="Terbatas">Terbatas</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-gray-700 mb-2">
              Metode &amp; Perangkat Asesmen yang Ditetapkan:
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {[
                'Observasi Langsung / Demo Praktik (CL)',
                'Kegiatan Terstruktur / Tugas Praktik (DIT)',
                'Tanya Jawab / Tes Tulis (DPT)',
                'Tanya Jawab Lisan / Wawancara (DPL)',
                'Verifikasi Portofolio Produk (CVP)',
                'Reviu Produk / Studi Kasus (CRP)'
              ].map((metode) => {
                const isChecked = mapaData.metodeAsesmen.some(
                  (m) =>
                    m === metode ||
                    m.toLowerCase().includes(metode.split(' / ')[0].toLowerCase())
                );
                return (
                  <label
                    key={metode}
                    className="flex items-center gap-2 p-2 bg-slate-50 border border-gray-200 rounded-xl cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() =>
                        setMapaData({
                          ...mapaData,
                          metodeAsesmen: toggleArrayValue(mapaData.metodeAsesmen, metode)
                        })
                      }
                      className="rounded text-emerald-600"
                    />
                    <span className="font-medium text-gray-800">{metode}</span>
                  </label>
                );
              })}
            </div>
          </div>
        </div>

        {/* Bagian 3: Modifikasi, Penyusun & Validator */}
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 space-y-4 text-xs">
          <h3 className="font-bold text-sm text-gray-900 border-b border-gray-100 pb-2">
            3. Modifikasi, Kontekstualisasi &amp; Tim Penyusun / Validator
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold text-gray-700 mb-1">
                3.1 Karakteristik Khusus Kandidat
              </label>
              <select
                value={mod.karakteristikKandidat || 'Tidak Ada'}
                onChange={(e) =>
                  setMapaData({
                    ...mapaData,
                    modifikasiDetail: {
                      ...mod,
                      karakteristikKandidat: e.target.value as 'Ada' | 'Tidak Ada'
                    }
                  })
                }
                className="w-full p-2 bg-gray-50 border border-gray-300 rounded-xl"
              >
                <option value="Tidak Ada">Tidak Ada</option>
                <option value="Ada">Ada</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">
                3.3 Penyesuaian Perangkat Asesmen
              </label>
              <select
                value={mod.penyesuaianPerangkat || 'Tidak Ada'}
                onChange={(e) =>
                  setMapaData({
                    ...mapaData,
                    modifikasiDetail: {
                      ...mod,
                      penyesuaianPerangkat: e.target.value as 'Ada' | 'Tidak Ada'
                    }
                  })
                }
                className="w-full p-2 bg-gray-50 border border-gray-300 rounded-xl"
              >
                <option value="Tidak Ada">Tidak Ada</option>
                <option value="Ada">Ada</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Nama Penyusun</label>
              <input
                type="text"
                value={mapaData.penyusunNama || mapaData.asesorName}
                onChange={(e) => setMapaData({ ...mapaData, penyusunNama: e.target.value })}
                className="w-full p-2 bg-gray-50 border border-gray-300 rounded-xl"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">No. MET Penyusun</label>
              <input
                type="text"
                value={mapaData.penyusunMet || ''}
                onChange={(e) => setMapaData({ ...mapaData, penyusunMet: e.target.value })}
                placeholder="MET.000.001234 2024"
                className="w-full p-2 bg-gray-50 border border-gray-300 rounded-xl"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Nama Validator</label>
              <input
                type="text"
                value={mapaData.validatorNama || ''}
                onChange={(e) => setMapaData({ ...mapaData, validatorNama: e.target.value })}
                placeholder="Manajer Sertifikasi LSP UNINDRA"
                className="w-full p-2 bg-gray-50 border border-gray-300 rounded-xl"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">No. MET Validator</label>
              <input
                type="text"
                value={mapaData.validatorMet || ''}
                onChange={(e) => setMapaData({ ...mapaData, validatorMet: e.target.value })}
                placeholder="MET.000.000812 2024"
                className="w-full p-2 bg-gray-50 border border-gray-300 rounded-xl"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-gray-700 mb-1">
              Catatan Asesor &amp; Persetujuan
            </label>
            <textarea
              rows={3}
              value={mapaData.catatanAsesor}
              onChange={(e) => setMapaData({ ...mapaData, catatanAsesor: e.target.value })}
              className="w-full p-3 bg-gray-50 border border-gray-300 rounded-xl focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
            <button
              type="submit"
              className="px-6 py-2.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-md transition-all flex items-center gap-2"
            >
              <Save className="w-4 h-4" /> Simpan FR.MAPA.01
            </button>
          </div>
        </div>
      </form>

      {/* PRINT PREVIEW MODAL ARSIP MULTI-HALAMAN FR.MAPA.01 */}
      {printPreviewRecords && printPreviewRecords.length > 0 && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setPrintPreviewRecords(null);
          }}
          className="fixed inset-0 z-[55] bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
        >
          <div className="bg-slate-100 rounded-2xl max-w-5xl w-full shadow-2xl border border-gray-300 overflow-hidden my-auto max-h-[94vh] flex flex-col">
            {/* Print Preview Toolbar */}
            <div className="px-5 py-3.5 bg-white border-b border-gray-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-[#0D6EFD] uppercase tracking-wider">
                  Pratinjau Cetak Arsip Multi-Halaman FR.MAPA.01
                </p>
                <p className="text-xs font-mono text-gray-600 truncate">
                  {buildMapa01ArchiveFilename(printPreviewRecords)} · {printPreviewRecords.length}{' '}
                  Pemohon
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleExportPdfArchive(printPreviewRecords)}
                  disabled={isExportingPdf}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs inline-flex items-center gap-1.5 shadow-sm disabled:opacity-50"
                >
                  <Printer className="w-4 h-4" />
                  <span>{isExportingPdf ? 'Mengekspor PDF...' : 'Cetak FR.MAPA.01'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPrintPreviewRecords(null)}
                  className="px-3.5 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold text-xs inline-flex items-center gap-1"
                >
                  <X className="w-4 h-4" /> Tutup
                </button>
              </div>
            </div>

            {/* Print Preview Pages — Format Resmi FR.MAPA.01 */}
            <div className="p-4 sm:p-6 overflow-y-auto space-y-8 text-xs">
              {printPreviewRecords.map((rec, rIdx) => {
                const { apl01, mapa01: m } = rec;
                const skemaObj =
                  skemaList.find((s) => s.id === (m.skemaId || apl01?.skemaId)) ||
                  skemaList.find(
                    (s) =>
                      s.namaSkema.toLowerCase() ===
                      (m.skemaName || apl01?.namaSkema || '').toLowerCase()
                  ) ||
                  skemaList[0];
                const recUnits = skemaObj?.unitKompetensiList || [];
                const recMod = m.modifikasiDetail || {};

                return (
                  <div
                    key={apl01?.id || m.id || rIdx}
                    className="bg-white border border-gray-400 shadow-sm p-6 sm:p-8 text-black space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-bold text-sm">
                        FR.MAPA.01- MERENCANAKAN AKTIVITAS DAN PROSES ASESMEN
                      </p>
                      <p className="text-[11px] text-gray-700">
                        {printPreviewRecords.length > 1
                          ? `(${rIdx + 1}/${printPreviewRecords.length}) `
                          : ''}
                        Asesi: <strong>{m.asesiName}</strong>
                      </p>
                    </div>

                    {/* Skema Box */}
                    <table className="w-full border-collapse border-2 border-black text-[11px]">
                      <tbody>
                        <tr>
                          <td rowSpan={2} className="border border-black p-2 w-[30%] align-middle">
                            Skema Sertifikasi
                            <br />
                            (KKNI/Okupasi/Klaster)
                          </td>
                          <td className="border border-black p-1.5 w-[13%]">Judul</td>
                          <td className="border border-black p-1.5 w-[4%] text-center">:</td>
                          <td className="border border-black p-1.5 font-bold">
                            {m.skemaName || skemaObj?.namaSkema}
                          </td>
                        </tr>
                        <tr>
                          <td className="border border-black p-1.5">Nomor</td>
                          <td className="border border-black p-1.5 text-center">:</td>
                          <td className="border border-black p-1.5 font-mono">
                            {m.kodeSkema || skemaObj?.kodeSkema || ''}
                          </td>
                        </tr>
                      </tbody>
                    </table>

                    {/* Bagian 1 */}
                    <table className="w-full border-collapse border border-black text-[11px]">
                      <thead>
                        <tr>
                          <th className="border border-black p-1.5 text-left w-10">1.</th>
                          <th colSpan={2} className="border border-black p-1.5 text-left font-bold">
                            Menentukan Pendekatan Asesmen
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr>
                          <td rowSpan={4} className="border border-black p-1.5 align-top">
                            1.1.
                          </td>
                          <td className="border border-black p-1.5 align-top w-36">Asesi</td>
                          <td className="border border-black p-2 space-y-1">
                            <p>
                              <span className="inline-block w-3.5 font-bold">
                                {!m.pendekatanAsesmen.toLowerCase().includes('berpengalaman')
                                  ? '☑'
                                  : '☐'}
                              </span>{' '}
                              Hasil pelatihan dan / atau pendidikan, dimana Kurikulum dan fasilitaspraktek mampu telusur terhadap standar kompetensi
                            </p>
                            <p>
                              <span className="inline-block w-3.5 font-bold">
                                {m.pendekatanAsesmen.toLowerCase().includes('pekerja berpengalaman')
                                  ? '☑'
                                  : '☐'}
                              </span>{' '}
                              Pekerja berpengalaman (industri/tempat kerja)
                            </p>
                          </td>
                        </tr>
                        <tr>
                          <td className="border border-black p-1.5 align-top">Tujuan Asesmen</td>
                          <td className="border border-black p-2">
                            ☑ <strong>{m.tujuanAsesmen || 'Sertifikasi'}</strong>
                          </td>
                        </tr>
                        <tr>
                          <td className="border border-black p-1.5 align-top">Konteks Asesmen:</td>
                          <td className="border border-black p-2 space-y-1">
                            <p>
                              <strong>Lingkungan:</strong>{' '}
                              {m.lingkunganAsesmen || 'Tempat kerja simulasi'} ({m.lokasiAsesmen})
                            </p>
                            <p>
                              <strong>Peluang bukti:</strong> {m.peluangBukti || 'Tersedia'}
                            </p>
                            <p>
                              <strong>Pelaksana asesmen:</strong>{' '}
                              {(m.pelaksanaAsesmen || ['Lembaga Sertifikasi UNINDRA']).join(', ')}
                            </p>
                          </td>
                        </tr>
                        <tr>
                          <td className="border border-black p-1.5 align-top">
                            Konfirmasi relevan
                          </td>
                          <td className="border border-black p-2">
                            {(m.konfirmasiRelevan || ['Manajer sertifikasi LSP']).join(', ')}
                          </td>
                        </tr>
                        <tr>
                          <td className="border border-black p-1.5">1.2</td>
                          <td className="border border-black p-1.5">
                            Standar Industri / Tempat Kerja
                          </td>
                          <td className="border border-black p-2">
                            ☑ {(m.standarIndustri || ['Standar Kompetensi']).join(', ')}
                          </td>
                        </tr>
                      </tbody>
                    </table>

                    {/* Bagian 2 */}
                    <div className="border border-black p-1.5 font-bold text-[11px]">
                      2. Mempersiapkan Rencana Asesmen
                    </div>
                    <table className="w-full border-collapse border border-black text-[11px]">
                      <thead>
                        <tr>
                          <th className="border border-black p-1.5 text-left w-[34%]">
                            Kelompok Pekerjaan
                          </th>
                          <th className="border border-black p-1.5 text-center w-10">No</th>
                          <th className="border border-black p-1.5 text-left w-36">Kode Unit</th>
                          <th className="border border-black p-1.5 text-left">Judul Unit</th>
                        </tr>
                      </thead>
                      <tbody>
                        {recUnits.map((u, uIdx) => (
                          <tr key={u.id}>
                            {uIdx === 0 && (
                              <td
                                rowSpan={recUnits.length}
                                className="border border-black p-2 align-middle"
                              >
                                <p className="font-bold">Kelompok Pekerjaan 1</p>
                                <p>{m.skemaName}</p>
                              </td>
                            )}
                            <td className="border border-black p-1.5 text-center">{uIdx + 1}.</td>
                            <td className="border border-black p-1.5 font-mono">{u.kodeUnit}</td>
                            <td className="border border-black p-1.5">{u.judulUnit}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>

                    {/* Bagian 3 */}
                    <table className="w-full border-collapse border border-black text-[11px]">
                      <thead>
                        <tr>
                          <th colSpan={2} className="border border-black p-1.5 text-left font-bold">
                            3. Mengidentifikasi Persyaratan Modifikasi dan Kontekstualisasi:
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr>
                          <td className="border border-black p-1.5 w-1/2">
                            3.1. a. Karakteristik Kandidat
                          </td>
                          <td className="border border-black p-1.5">
                            <span
                              className={
                                recMod.karakteristikKandidat === 'Ada' ? '' : 'line-through'
                              }
                            >
                              Ada
                            </span>{' '}
                            /{' '}
                            <span
                              className={
                                recMod.karakteristikKandidat === 'Ada' ? 'line-through' : ''
                              }
                            >
                              tidak ada*
                            </span>{' '}
                            karakteristik khusus Kandidat
                          </td>
                        </tr>
                        <tr>
                          <td className="border border-black p-1.5">
                            3.3. Penyesuaian perangkat asesmen
                          </td>
                          <td className="border border-black p-1.5">
                            <span
                              className={
                                recMod.penyesuaianPerangkat === 'Ada' ? '' : 'line-through'
                              }
                            >
                              Ada
                            </span>{' '}
                            /{' '}
                            <span
                              className={
                                recMod.penyesuaianPerangkat === 'Ada' ? 'line-through' : ''
                              }
                            >
                              tidak ada*
                            </span>{' '}
                            penyesuaian perangkat
                          </td>
                        </tr>
                      </tbody>
                    </table>

                    {/* Penyusun dan Validator */}
                    <table className="w-full border-collapse border border-black text-[11px]">
                      <thead>
                        <tr>
                          <th className="border border-black p-1.5">STATUS</th>
                          <th className="border border-black p-1.5 w-10">NO</th>
                          <th className="border border-black p-1.5">NAMA</th>
                          <th className="border border-black p-1.5">NOMOR MET</th>
                          <th className="border border-black p-1.5">TANDA TANGAN &amp; TANGGAL</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr>
                          <td className="border border-black p-1.5 font-semibold">PENYUSUN</td>
                          <td className="border border-black p-1.5 text-center">1</td>
                          <td className="border border-black p-1.5">
                            {m.penyusunNama || m.asesorName}
                          </td>
                          <td className="border border-black p-1.5 font-mono">
                            {m.penyusunMet || '-'}
                          </td>
                          <td className="border border-black p-1.5 text-center">
                            {m.tanggalDisusun || m.tanggalAsesmen}
                          </td>
                        </tr>
                        <tr>
                          <td className="border border-black p-1.5 font-semibold">VALIDATOR</td>
                          <td className="border border-black p-1.5 text-center">1</td>
                          <td className="border border-black p-1.5">
                            {m.validatorNama || 'Manajer Sertifikasi LSP UNINDRA'}
                          </td>
                          <td className="border border-black p-1.5 font-mono">
                            {m.validatorMet || '-'}
                          </td>
                          <td className="border border-black p-1.5 text-center">
                            {m.tanggalDisusun || m.tanggalAsesmen}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <SweetAlert
        isOpen={alertState.isOpen}
        type={alertState.type}
        title={alertState.title}
        message={alertState.message}
        onClose={() => setAlertState((prev) => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
};
