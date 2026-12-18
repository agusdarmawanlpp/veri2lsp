import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  CheckSquare,
  Clock,
  Download,
  Eye,
  FileCheck,
  Lock,
  PenTool,
  Printer,
  Save,
  ShieldCheck,
  Square,
  UserCheck,
  X
} from 'lucide-react';
import { INITIAL_SKEMA } from '../../data/mockData';
import {
  AK01Data,
  APL01Data,
  Asesi,
  JadwalUji,
  SkemaSertifikasi,
  User
} from '../../types';
import {
  AK01_BUKTI_OPTIONS,
  AK01ExportRecord,
  buildAk01ArchiveFilename,
  exportAk01ArchivePdf
} from '../../utils/ak01PdfExport';
import { SignaturePad } from '../common/SignaturePad';
import { SweetAlert } from '../common/SweetAlert';

interface FRAK01FormProps {
  currentUser?: User | null;
  submissions?: APL01Data[];
  skemaList?: SkemaSertifikasi[];
  asesiList?: Asesi[];
  jadwalList?: JadwalUji[];
  ak01Records?: AK01Data[];
  onSaveAk01?: (item: AK01Data) => Promise<void> | void;
  onDeleteAk01?: (id: string) => Promise<void> | void;
}

const AK01_STORAGE_PREFIX = 'lsp_unindra_ak01_v1_';

const loadStoredAk01 = (key: string): AK01Data | null => {
  try {
    const raw = localStorage.getItem(`${AK01_STORAGE_PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AK01Data;
    return {
      ...parsed,
      status: computeAk01Status(parsed)
    };
  } catch {
    return null;
  }
};

const saveStoredAk01 = (key: string, data: AK01Data): void => {
  try {
    localStorage.setItem(`${AK01_STORAGE_PREFIX}${key}`, JSON.stringify(data));
  } catch {
    // ignore quota errors
  }
};

const computeAk01Status = (data: AK01Data): AK01Data['status'] => {
  const hasAsesi = Boolean(data.tandaTanganAsesi);
  const hasAsesor = Boolean(data.tandaTanganAsesor);
  if (hasAsesi && hasAsesor) return 'Tersertifikasi';
  if (hasAsesi) return 'Ditandatangani Asesi';
  if (hasAsesor) return 'Ditandatangani Asesor';
  return 'Draft';
};

const buildDefaultAk01 = (
  apl01: APL01Data | undefined,
  skemaList: SkemaSertifikasi[],
  jadwalList: JadwalUji[],
  currentUser?: User | null
): AK01Data => {
  const matchedSkema =
    skemaList.find(
      (s) =>
        (apl01?.skemaId && s.id === apl01.skemaId) ||
        (apl01?.namaSkema &&
          s.namaSkema.toLowerCase() === apl01.namaSkema.toLowerCase())
    ) || skemaList[0];

  const matchedJadwal = jadwalList.find(
    (j) =>
      j.namaSkema.toLowerCase() === (matchedSkema?.namaSkema || '').toLowerCase() ||
      j.asesiList?.some((a) => a.id === apl01?.asesiId)
  );

  const today = new Date().toISOString().slice(0, 10);
  const namaAsesor =
    apl01?.direviewOlehAsesor ||
    apl01?.asesorTujuanNama ||
    matchedJadwal?.asesorName ||
    (currentUser?.role === 'asesor' ? currentUser.name : 'Dr. Ir. Hendra Saputra, M.T.');

  const namaAsesi =
    apl01?.namaLengkap ||
    (currentUser?.role === 'asesi' ? currentUser.name : 'Rizky Pratama Kurniawan');

  const tandaTanganAsesi = apl01?.tandaTanganAsesi || '';
  const tandaTanganAsesor = apl01?.tandaTanganAsesor || '';

  const draft: AK01Data = {
    id: `AK01-${apl01?.asesiId || 'default'}`,
    asesiId: apl01?.asesiId || 'default',
    apl01Id: apl01?.id,
    skemaId: matchedSkema?.id || apl01?.skemaId,
    kodeSkema: matchedSkema?.kodeSkema || 'SKM-LSP-001',
    judulSkema: matchedSkema?.namaSkema || apl01?.namaSkema || 'Pemrogram Web (Junior Web Developer)',
    namaTuk: matchedJadwal?.tuk || 'TUK Komputer Lab A3 Kampus A UNINDRA',
    jenisTuk: 'Sewaktu',
    namaAsesor,
    namaAsesi,
    buktiYangAkanDikumpulkan: [
      'Hasil Verifikasi Portofolio',
      'Hasil Observasi Langsung',
      'Hasil Pertanyaan Tertulis',
      'Hasil Pertanyaan Wawancara'
    ],
    buktiLainnya: '',
    hariTanggal: matchedJadwal?.tanggalUji || today,
    waktu: matchedJadwal?.waktuMulai
      ? `${matchedJadwal.waktuMulai} - ${matchedJadwal.waktuSelesai || '12:00'} WIB`
      : '08:00 - 12:00 WIB',
    tempatTUK: matchedJadwal?.tuk || 'TUK Komputer Lab A3 Kampus A UNINDRA',
    pernyataanAsesiDisetujui: Boolean(tandaTanganAsesi),
    pernyataanAsesorDisetujui: Boolean(tandaTanganAsesor),
    tandaTanganAsesi,
    tanggalTandaTanganAsesi: tandaTanganAsesi ? apl01?.tanggalPermohonan || today : '',
    tandaTanganAsesor,
    tanggalTandaTanganAsesor: tandaTanganAsesor ? apl01?.tanggalReviewAsesor || today : '',
    catatanTambahan: '',
    status: 'Draft'
  };
  draft.status = computeAk01Status(draft);
  return draft;
};

export const FRAK01Form: React.FC<FRAK01FormProps> = ({
  currentUser,
  submissions = [],
  skemaList = INITIAL_SKEMA,
  asesiList = [],
  jadwalList = [],
  ak01Records = [],
  onSaveAk01
}) => {
  const isAsesiRole = currentUser?.role === 'asesi';
  const isAsesorRole = currentUser?.role === 'asesor';
  const isAdminRole = !isAsesiRole && !isAsesorRole;

  const asesiOwnApl01 = useMemo(() => {
    if (!isAsesiRole || !currentUser) return undefined;
    const matchedAsesi = asesiList.find(
      (a) =>
        (currentUser.asesiId && a.id === currentUser.asesiId) ||
        (currentUser.npmNidn &&
          (a.npm === currentUser.npmNidn || a.nik === currentUser.npmNidn)) ||
        (currentUser.email && a.email.toLowerCase() === currentUser.email.toLowerCase()) ||
        a.nama.toLowerCase() === currentUser.name.toLowerCase()
    );
    return submissions.find(
      (s) =>
        (matchedAsesi && s.asesiId === matchedAsesi.id) ||
        (currentUser.asesiId && s.asesiId === currentUser.asesiId) ||
        (currentUser.email && s.email.toLowerCase() === currentUser.email.toLowerCase())
    );
  }, [isAsesiRole, currentUser, asesiList, submissions]);

  const poolKeyList = useMemo(() => {
    if (isAsesiRole) {
      return [asesiOwnApl01?.asesiId || currentUser?.asesiId || 'default'];
    }
    return submissions.length > 0 ? submissions.map((s) => s.asesiId) : ['default'];
  }, [isAsesiRole, asesiOwnApl01, currentUser, submissions]);

  const [storedMap, setStoredMap] = useState<Record<string, AK01Data>>(() => {
    const map: Record<string, AK01Data> = {};
    poolKeyList.forEach((key) => {
      const saved = loadStoredAk01(key);
      if (saved) map[key] = saved;
    });
    ak01Records.forEach((rec) => {
      map[rec.asesiId || 'default'] = { ...rec, status: computeAk01Status(rec) };
    });
    return map;
  });

  useEffect(() => {
    const map: Record<string, AK01Data> = {};
    poolKeyList.forEach((key) => {
      const saved = loadStoredAk01(key);
      if (saved) map[key] = saved;
    });
    ak01Records.forEach((rec) => {
      map[rec.asesiId || 'default'] = { ...rec, status: computeAk01Status(rec) };
    });
    setStoredMap(map);
  }, [poolKeyList, ak01Records]);

  const [selectedAsesiId, setSelectedAsesiId] = useState<string>(
    () =>
      submissions.find((s) => s.lanjutKeApl02 || s.statusVerifikasi === 'Diterima')
        ?.asesiId ||
      submissions[0]?.asesiId ||
      'default'
  );

  const activeApl01 = useMemo(() => {
    if (isAsesiRole) return asesiOwnApl01 || submissions[0];
    return (
      submissions.find((s) => s.asesiId === selectedAsesiId) ||
      submissions[0] ||
      undefined
    );
  }, [isAsesiRole, asesiOwnApl01, submissions, selectedAsesiId]);

  const activeKey = activeApl01?.asesiId || currentUser?.asesiId || 'default';

  const [ak01Data, setAk01Data] = useState<AK01Data>(() => {
    const cloudSaved = ak01Records.find((r) => (r.asesiId || 'default') === activeKey);
    if (cloudSaved) return { ...cloudSaved, status: computeAk01Status(cloudSaved) };
    const saved = loadStoredAk01(activeKey);
    if (saved) return saved;
    return buildDefaultAk01(activeApl01, skemaList, jadwalList, currentUser);
  });

  useEffect(() => {
    const cloudSaved = ak01Records.find((r) => (r.asesiId || 'default') === activeKey);
    if (cloudSaved) {
      setAk01Data({ ...cloudSaved, status: computeAk01Status(cloudSaved) });
      return;
    }
    const saved = loadStoredAk01(activeKey);
    if (saved) {
      setAk01Data(saved);
    } else {
      setAk01Data(buildDefaultAk01(activeApl01, skemaList, jadwalList, currentUser));
    }
  }, [activeKey, activeApl01, skemaList, jadwalList, currentUser, ak01Records]);

  const [selectedArchiveIds, setSelectedArchiveIds] = useState<string[]>([]);
  const [hasSavedInSession, setHasSavedInSession] = useState(false);
  const [lastSavedRecord, setLastSavedRecord] = useState<AK01ExportRecord | null>(null);
  const [printPreviewRecords, setPrintPreviewRecords] = useState<AK01ExportRecord[] | null>(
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

  const canSignAsesi = isAdminRole || isAsesiRole;
  const canSignAsesor = isAdminRole || isAsesorRole;

  const handleToggleBukti = (label: string) => {
    setAk01Data((prev) => {
      const exists = prev.buktiYangAkanDikumpulkan.includes(label);
      return {
        ...prev,
        buktiYangAkanDikumpulkan: exists
          ? prev.buktiYangAkanDikumpulkan.filter((b) => b !== label)
          : [...prev.buktiYangAkanDikumpulkan, label]
      };
    });
  };

  const handleSaveAsesiSignature = (dataUrl: string) => {
    const today = new Date().toISOString().slice(0, 10);
    setAk01Data((prev) => {
      const next: AK01Data = {
        ...prev,
        asesiId: activeKey,
        asesiEmail: activeApl01?.email || prev.asesiEmail || '',
        asesorEmail: activeApl01?.asesorEmail || prev.asesorEmail || '',
        tandaTanganAsesi: dataUrl,
        tanggalTandaTanganAsesi: dataUrl ? prev.tanggalTandaTanganAsesi || today : '',
        pernyataanAsesiDisetujui: dataUrl ? true : prev.pernyataanAsesiDisetujui
      };
      next.status = computeAk01Status(next);
      saveStoredAk01(activeKey, next);
      setStoredMap((prevMap) => ({ ...prevMap, [activeKey]: next }));
      if (onSaveAk01) void onSaveAk01(next);
      return next;
    });
  };

  const handleSaveAsesorSignature = (dataUrl: string) => {
    const today = new Date().toISOString().slice(0, 10);
    setAk01Data((prev) => {
      const next: AK01Data = {
        ...prev,
        asesiId: activeKey,
        asesiEmail: activeApl01?.email || prev.asesiEmail || '',
        asesorEmail: activeApl01?.asesorEmail || prev.asesorEmail || '',
        tandaTanganAsesor: dataUrl,
        tanggalTandaTanganAsesor: dataUrl ? prev.tanggalTandaTanganAsesor || today : '',
        pernyataanAsesorDisetujui: dataUrl ? true : prev.pernyataanAsesorDisetujui
      };
      next.status = computeAk01Status(next);
      saveStoredAk01(activeKey, next);
      setStoredMap((prevMap) => ({ ...prevMap, [activeKey]: next }));
      if (onSaveAk01) void onSaveAk01(next);
      return next;
    });
  };

  const handleSaveAk01 = async (e: React.FormEvent) => {
    e.preventDefault();

    if (isAsesiRole && !ak01Data.pernyataanAsesiDisetujui) {
      setAlertState({
        isOpen: true,
        type: 'warning',
        title: 'Persetujuan Asesi Diperlukan',
        message:
          'Silakan centang pernyataan pemahaman hak banding dan kerahasiaan Asesi sebelum menyimpan FR.AK.01.'
      });
      return;
    }

    if (isAsesorRole && !ak01Data.pernyataanAsesorDisetujui) {
      setAlertState({
        isOpen: true,
        type: 'warning',
        title: 'Pernyataan Kerahasiaan Asesor Diperlukan',
        message:
          'Silakan centang pernyataan kerahasiaan Asesor sebelum menyimpan FR.AK.01.'
      });
      return;
    }

    const today = new Date().toISOString().slice(0, 10);
    const updated: AK01Data = {
      ...ak01Data,
      asesiId: activeKey,
      apl01Id: activeApl01?.id || ak01Data.apl01Id,
      asesiEmail: activeApl01?.email || ak01Data.asesiEmail || '',
      asesorEmail: activeApl01?.asesorEmail || ak01Data.asesorEmail || '',
      tanggalTandaTanganAsesi: ak01Data.tandaTanganAsesi
        ? ak01Data.tanggalTandaTanganAsesi || today
        : '',
      tanggalTandaTanganAsesor: ak01Data.tandaTanganAsesor
        ? ak01Data.tanggalTandaTanganAsesor || today
        : ''
    };
    updated.status = computeAk01Status(updated);

    saveStoredAk01(activeKey, updated);
    if (onSaveAk01) {
      await onSaveAk01(updated);
    }
    setAk01Data(updated);
    setStoredMap((prev) => ({ ...prev, [activeKey]: updated }));

    const recId = activeApl01?.id || updated.id;
    const savedRec: AK01ExportRecord = { apl01: activeApl01, ak01: updated };
    setLastSavedRecord(savedRec);
    setHasSavedInSession(true);
    setSelectedArchiveIds((prev) => (prev.includes(recId) ? prev : [...prev, recId]));

    setAlertState({
      isOpen: true,
      type: 'success',
      title: 'FR.AK.01 Persetujuan Asesmen Tersimpan!',
      message: `Dokumen Persetujuan Asesmen dan Kerahasiaan untuk ${updated.namaAsesi} (${updated.status}) telah disimpan ke database Google Sheets. Anda dapat mencetak atau mengunduh PDF FR.AK.01.`
    });
  };

  // Build exportable list
  const exportablePool: AK01ExportRecord[] = useMemo(() => {
    const baseList = isAsesiRole
      ? activeApl01
        ? [activeApl01]
        : []
      : submissions;

    if (baseList.length === 0) {
      return [{ apl01: activeApl01, ak01: ak01Data }];
    }

    return baseList.map((apl01) => {
      const isCurrent = activeApl01?.id === apl01.id;
      const saved = storedMap[apl01.asesiId];
      const effectiveAk01 = isCurrent
        ? ak01Data
        : saved || buildDefaultAk01(apl01, skemaList, jadwalList, currentUser);
      return { apl01, ak01: effectiveAk01 };
    });
  }, [
    isAsesiRole,
    activeApl01,
    submissions,
    storedMap,
    ak01Data,
    skemaList,
    jadwalList,
    currentUser
  ]);

  const getRecordId = (rec: AK01ExportRecord) => rec.apl01?.id || rec.ak01.id;

  const isRecordReadyToPrint = (rec: AK01ExportRecord) =>
    Boolean(
      storedMap[rec.ak01.asesiId] ||
        rec.ak01.tandaTanganAsesi ||
        rec.ak01.tandaTanganAsesor ||
        rec.apl01?.lanjutKeApl02 ||
        rec.apl01?.statusVerifikasi === 'Diterima'
    );

  const readyRecords = useMemo(
    () => exportablePool.filter(isRecordReadyToPrint),
    [exportablePool, storedMap]
  );

  const bulkTargetRecords = useMemo(() => {
    if (selectedArchiveIds.length > 0) {
      return exportablePool.filter((rec) =>
        selectedArchiveIds.includes(getRecordId(rec))
      );
    }
    if (readyRecords.length > 0) return readyRecords;
    return lastSavedRecord ? [lastSavedRecord] : [];
  }, [selectedArchiveIds, exportablePool, readyRecords, lastSavedRecord]);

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

  const handleExportPdfArchive = async (targetRecords: AK01ExportRecord[]) => {
    if (targetRecords.length === 0 || isExportingPdf) return;
    setIsExportingPdf(true);
    try {
      const exportedFilename = await exportAk01ArchivePdf(targetRecords);
      setAlertState({
        isOpen: true,
        type: 'success',
        title: 'Arsip PDF FR.AK.01 Berhasil Diunduh',
        message: `File ${exportedFilename} (${targetRecords.length} pemohon) telah diekspor dan diunduh.`
      });
    } catch (err) {
      setAlertState({
        isOpen: true,
        type: 'error',
        title: 'Gagal Mengekspor PDF',
        message:
          err instanceof Error
            ? err.message
            : 'Terjadi kesalahan saat membuat file PDF FR.AK.01.'
      });
    } finally {
      setIsExportingPdf(false);
    }
  };

  const showPrintControls =
    hasSavedInSession ||
    Boolean(storedMap[activeKey]) ||
    Boolean(ak01Data.tandaTanganAsesi || ak01Data.tandaTanganAsesor) ||
    readyRecords.length > 0;

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Header Banner */}
      <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-bold text-[#0D6EFD] bg-blue-50 px-2.5 py-0.5 rounded border border-blue-200">
              FR.AK.01
            </span>
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded font-bold text-[11px] border ${
                ak01Data.status === 'Tersertifikasi'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : ak01Data.status === 'Draft'
                    ? 'bg-gray-100 text-gray-700 border-gray-200'
                    : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}
            >
              {ak01Data.status === 'Tersertifikasi' ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <Clock className="w-3.5 h-3.5 opacity-75" />
              )}
              {ak01Data.status}
            </span>
          </div>
          <h2 className="text-xl font-bold text-gray-900">
            Persetujuan Asesmen dan Kerahasiaan (FR.AK.01)
          </h2>
          <p className="text-xs text-gray-500">
            Penandatanganan digital ringkas antara <strong>Asesi</strong> dan{' '}
            <strong>Asesor</strong> terkait rencana asesmen, jenis bukti, dan ketentuan kerahasiaan.
          </p>
        </div>

        <div className="flex flex-col sm:items-end gap-2.5 shrink-0">
          {!isAsesiRole && submissions.length > 0 && (
            <select
              value={activeKey}
              onChange={(e) => setSelectedAsesiId(e.target.value)}
              className="px-3 py-2 text-xs bg-gray-50 border border-gray-200 rounded-xl font-semibold text-gray-800 focus:outline-none focus:border-[#0D6EFD]"
            >
              {submissions.map((s) => (
                <option key={s.id} value={s.asesiId}>
                  {s.namaLengkap} ({s.namaSkema})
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
                      ? `Cetak FR.AK.01 (${selectedArchiveIds.length} Terpilih)`
                      : `Cetak FR.AK.01 (${bulkTargetRecords.length})`}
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
                Persetujuan FR.AK.01 Tersimpan ({lastSavedRecord.ak01.status})
              </p>
              <p className="text-[11px] text-emerald-800">
                Dokumen untuk <strong>{lastSavedRecord.ak01.namaAsesi}</strong> siap dicetak ke{' '}
                <code className="bg-white/80 px-1.5 py-0.5 rounded border border-emerald-200 font-mono text-[10px]">
                  {buildAk01ArchiveFilename([lastSavedRecord])}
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
              <span>Cetak FR.AK.01</span>
            </button>
          </div>
        </div>
      )}

      {/* Main Concise FR.AK.01 Form */}
      <form onSubmit={handleSaveAk01} className="space-y-6">
        {/* Section 1: Informasi Skema, TUK & Jadwal */}
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 space-y-4 text-xs">
          <div className="flex items-center justify-between border-b border-gray-100 pb-2.5">
            <h3 className="font-bold text-sm text-gray-900 flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[#0D6EFD]" />
              Informasi Skema &amp; Kesepakatan Pelaksanaan
            </h3>
            <span className="text-[11px] font-mono text-gray-500">
              {ak01Data.kodeSkema || 'SKM-LSP'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="md:col-span-2 lg:col-span-1">
              <label className="block font-semibold text-gray-700 mb-1">
                Skema Sertifikasi
              </label>
              <input
                type="text"
                value={ak01Data.judulSkema}
                onChange={(e) => setAk01Data({ ...ak01Data, judulSkema: e.target.value })}
                readOnly={isAsesiRole}
                className="w-full p-2.5 bg-blue-50/70 border border-blue-200 rounded-xl font-bold text-blue-900"
              />
            </div>

            <div>
              <label className="block font-semibold text-gray-700 mb-1">Nama Asesi</label>
              <input
                type="text"
                value={ak01Data.namaAsesi}
                onChange={(e) => setAk01Data({ ...ak01Data, namaAsesi: e.target.value })}
                readOnly={isAsesiRole}
                className="w-full p-2.5 bg-gray-50 border border-gray-300 rounded-xl font-semibold text-gray-900"
              />
            </div>

            <div>
              <label className="block font-semibold text-gray-700 mb-1">Nama Asesor</label>
              <input
                type="text"
                value={ak01Data.namaAsesor}
                onChange={(e) => setAk01Data({ ...ak01Data, namaAsesor: e.target.value })}
                readOnly={isAsesiRole}
                className="w-full p-2.5 bg-gray-50 border border-gray-300 rounded-xl font-semibold text-gray-900"
              />
            </div>

            <div>
              <label className="block font-semibold text-gray-700 mb-1">Jenis TUK</label>
              <select
                value={ak01Data.jenisTuk}
                onChange={(e) =>
                  setAk01Data({
                    ...ak01Data,
                    jenisTuk: e.target.value as AK01Data['jenisTuk']
                  })
                }
                disabled={isAsesiRole}
                className="w-full p-2.5 bg-gray-50 border border-gray-300 rounded-xl font-medium disabled:opacity-75"
              >
                <option value="Sewaktu">TUK Sewaktu</option>
                <option value="Tempat Kerja">TUK Tempat Kerja</option>
                <option value="Mandiri">TUK Mandiri</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-gray-700 mb-1">
                Hari / Tanggal Disepakati
              </label>
              <input
                type="date"
                value={ak01Data.hariTanggal}
                onChange={(e) => setAk01Data({ ...ak01Data, hariTanggal: e.target.value })}
                readOnly={isAsesiRole}
                className="w-full p-2.5 bg-gray-50 border border-gray-300 rounded-xl"
              />
            </div>

            <div>
              <label className="block font-semibold text-gray-700 mb-1">Waktu &amp; Tempat TUK</label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={ak01Data.waktu}
                  onChange={(e) => setAk01Data({ ...ak01Data, waktu: e.target.value })}
                  readOnly={isAsesiRole}
                  placeholder="08:00 - 12:00 WIB"
                  className="w-full p-2.5 bg-gray-50 border border-gray-300 rounded-xl"
                />
                <input
                  type="text"
                  value={ak01Data.tempatTUK}
                  onChange={(e) => setAk01Data({ ...ak01Data, tempatTUK: e.target.value })}
                  readOnly={isAsesiRole}
                  placeholder="Nama TUK"
                  className="w-full p-2.5 bg-gray-50 border border-gray-300 rounded-xl"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Section 2: Bukti yang Akan Dikumpulkan */}
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 space-y-4 text-xs">
          <h3 className="font-bold text-sm text-gray-900 border-b border-gray-100 pb-2.5 flex items-center gap-2">
            <FileCheck className="w-4 h-4 text-emerald-600" />
            Bukti yang Akan Dikumpulkan
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {AK01_BUKTI_OPTIONS.map((opt) => {
              const checked = ak01Data.buktiYangAkanDikumpulkan.includes(opt);
              return (
                <label
                  key={opt}
                  className={`flex items-center gap-2 p-2.5 rounded-xl border transition-colors ${
                    checked
                      ? 'bg-emerald-50/70 border-emerald-300 text-emerald-950 font-semibold'
                      : 'bg-slate-50 border-gray-200 text-gray-700'
                  } ${isAsesiRole ? 'cursor-default' : 'cursor-pointer hover:border-emerald-300'}`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={isAsesiRole}
                    onChange={() => handleToggleBukti(opt)}
                    className="rounded text-emerald-600"
                  />
                  <span>{opt}</span>
                </label>
              );
            })}
            <input
              type="text"
              value={ak01Data.buktiLainnya || ''}
              onChange={(e) => setAk01Data({ ...ak01Data, buktiLainnya: e.target.value })}
              readOnly={isAsesiRole}
              placeholder="Lainnya (opsional)..."
              className="p-2.5 bg-gray-50 border border-gray-300 rounded-xl"
            />
          </div>
        </div>

        {/* Section 3: Penandatanganan Digital Asesi & Asesor (Ringkas) */}
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 space-y-5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-3">
            <h3 className="font-bold text-sm text-gray-900 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#0D6EFD]" />
              Persetujuan, Kerahasiaan &amp; Tanda Tangan Digital
            </h3>
            <span className="text-[11px] text-gray-500">
              Goreskan tanda tangan pada kanvas lalu klik <strong>Simpan Tanda Tangan</strong> &amp; simpan formulir.
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Panel Tanda Tangan ASESI */}
            <div
              className={`rounded-2xl border p-4 sm:p-5 space-y-4 ${
                canSignAsesi
                  ? 'border-blue-200 bg-blue-50/30'
                  : 'border-gray-200 bg-slate-50/60'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-blue-100 text-[#0D6EFD] flex items-center justify-center">
                    <PenTool className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="font-extrabold text-gray-900 text-xs">
                      Pihak 1 — Asesi (Peserta)
                    </p>
                    <p className="text-[11px] text-gray-500">{ak01Data.namaAsesi}</p>
                  </div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                    ak01Data.tandaTanganAsesi
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {ak01Data.tandaTanganAsesi ? 'Sudah Ditandatangani' : 'Belum TTD'}
                </span>
              </div>

              <div className="p-3 bg-white rounded-xl border border-gray-200 text-[11px] text-gray-700 leading-relaxed space-y-2">
                <p>
                  <strong>Hak &amp; Kerahasiaan Asesi:</strong> Saya telah mendapat penjelasan terkait hak dan prosedur banding asesmen, serta menyetujui informasi yang dikumpulkan hanya digunakan untuk keperluan sertifikasi dan diakses pihak berwenang.
                </p>
                <label className="flex items-start gap-2 pt-1 cursor-pointer font-semibold text-gray-900">
                  <input
                    type="checkbox"
                    checked={ak01Data.pernyataanAsesiDisetujui}
                    disabled={!canSignAsesi}
                    onChange={(e) =>
                      setAk01Data({
                        ...ak01Data,
                        pernyataanAsesiDisetujui: e.target.checked
                      })
                    }
                    className="mt-0.5 rounded text-[#0D6EFD]"
                  />
                  <span>Saya menyetujui pernyataan persetujuan &amp; kerahasiaan Asesi.</span>
                </label>
              </div>

              {canSignAsesi ? (
                <div className="space-y-2">
                  {activeApl01?.tandaTanganAsesi && !ak01Data.tandaTanganAsesi && (
                    <button
                      type="button"
                      onClick={() => handleSaveAsesiSignature(activeApl01.tandaTanganAsesi || '')}
                      className="text-[11px] font-bold text-[#0D6EFD] hover:underline"
                    >
                      + Gunakan tanda tangan Asesi tersimpan dari APL-01
                    </button>
                  )}
                  <SignaturePad
                    key={`ak01-asesi-${activeKey}`}
                    initialValue={ak01Data.tandaTanganAsesi}
                    onSave={handleSaveAsesiSignature}
                    label="Tanda Tangan Digital Asesi"
                  />
                </div>
              ) : (
                <div className="p-4 bg-white rounded-xl border border-dashed border-gray-300 flex flex-col items-center justify-center min-h-[140px] text-center gap-2">
                  {ak01Data.tandaTanganAsesi ? (
                    <>
                      <img
                        src={ak01Data.tandaTanganAsesi}
                        alt="Tanda Tangan Asesi"
                        className="h-20 object-contain"
                      />
                      <span className="text-[11px] text-emerald-700 font-semibold">
                        Ditandatangani pada {ak01Data.tanggalTandaTanganAsesi || '-'}
                      </span>
                    </>
                  ) : (
                    <>
                      <Lock className="w-5 h-5 text-gray-400" />
                      <span className="text-[11px] text-gray-500">
                        Menunggu tanda tangan digital dari akun <strong>Asesi</strong>.
                      </span>
                    </>
                  )}
                </div>
              )}

              <div className="flex items-center justify-between text-[11px] text-gray-600 pt-1 border-t border-gray-200/70">
                <span>Tanggal TTD Asesi:</span>
                <input
                  type="date"
                  value={ak01Data.tanggalTandaTanganAsesi || ''}
                  disabled={!canSignAsesi}
                  onChange={(e) =>
                    setAk01Data({ ...ak01Data, tanggalTandaTanganAsesi: e.target.value })
                  }
                  className="px-2 py-1 bg-white border border-gray-300 rounded-lg text-[11px]"
                />
              </div>
            </div>

            {/* Panel Tanda Tangan ASESOR */}
            <div
              className={`rounded-2xl border p-4 sm:p-5 space-y-4 ${
                canSignAsesor
                  ? 'border-emerald-200 bg-emerald-50/30'
                  : 'border-gray-200 bg-slate-50/60'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                    <UserCheck className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="font-extrabold text-gray-900 text-xs">
                      Pihak 2 — Asesor Kompetensi
                    </p>
                    <p className="text-[11px] text-gray-500">{ak01Data.namaAsesor}</p>
                  </div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                    ak01Data.tandaTanganAsesor
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {ak01Data.tandaTanganAsesor ? 'Sudah Ditandatangani' : 'Belum TTD'}
                </span>
              </div>

              <div className="p-3 bg-white rounded-xl border border-gray-200 text-[11px] text-gray-700 leading-relaxed space-y-2">
                <p>
                  <strong>Kerahasiaan Asesor:</strong> Menyatakan tidak akan membuka hasil pekerjaan yang diperoleh karena penugasan sebagai Asesor kepada siapapun selain pihak yang berwenang sehubungan kewajiban LSP.
                </p>
                <label className="flex items-start gap-2 pt-1 cursor-pointer font-semibold text-gray-900">
                  <input
                    type="checkbox"
                    checked={ak01Data.pernyataanAsesorDisetujui}
                    disabled={!canSignAsesor}
                    onChange={(e) =>
                      setAk01Data({
                        ...ak01Data,
                        pernyataanAsesorDisetujui: e.target.checked
                      })
                    }
                    className="mt-0.5 rounded text-emerald-600"
                  />
                  <span>Saya menyetujui pernyataan kerahasiaan Asesor Kompetensi.</span>
                </label>
              </div>

              {canSignAsesor ? (
                <div className="space-y-2">
                  {activeApl01?.tandaTanganAsesor && !ak01Data.tandaTanganAsesor && (
                    <button
                      type="button"
                      onClick={() => handleSaveAsesorSignature(activeApl01.tandaTanganAsesor || '')}
                      className="text-[11px] font-bold text-emerald-700 hover:underline"
                    >
                      + Gunakan tanda tangan Asesor tersimpan dari APL-01
                    </button>
                  )}
                  <SignaturePad
                    key={`ak01-asesor-${activeKey}`}
                    initialValue={ak01Data.tandaTanganAsesor}
                    onSave={handleSaveAsesorSignature}
                    label="Tanda Tangan Digital Asesor"
                  />
                </div>
              ) : (
                <div className="p-4 bg-white rounded-xl border border-dashed border-gray-300 flex flex-col items-center justify-center min-h-[140px] text-center gap-2">
                  {ak01Data.tandaTanganAsesor ? (
                    <>
                      <img
                        src={ak01Data.tandaTanganAsesor}
                        alt="Tanda Tangan Asesor"
                        className="h-20 object-contain"
                      />
                      <span className="text-[11px] text-emerald-700 font-semibold">
                        Ditandatangani pada {ak01Data.tanggalTandaTanganAsesor || '-'}
                      </span>
                    </>
                  ) : (
                    <>
                      <Lock className="w-5 h-5 text-gray-400" />
                      <span className="text-[11px] text-gray-500">
                        Menunggu tanda tangan digital dari akun <strong>Asesor</strong>.
                      </span>
                    </>
                  )}
                </div>
              )}

              <div className="flex items-center justify-between text-[11px] text-gray-600 pt-1 border-t border-gray-200/70">
                <span>Tanggal TTD Asesor:</span>
                <input
                  type="date"
                  value={ak01Data.tanggalTandaTanganAsesor || ''}
                  disabled={!canSignAsesor}
                  onChange={(e) =>
                    setAk01Data({ ...ak01Data, tanggalTandaTanganAsesor: e.target.value })
                  }
                  className="px-2 py-1 bg-white border border-gray-300 rounded-lg text-[11px]"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 pt-3 border-t border-gray-100">
            <button
              type="button"
              onClick={() => setPrintPreviewRecords([{ apl01: activeApl01, ak01: ak01Data }])}
              className="px-4 py-2.5 text-xs font-bold text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-xl inline-flex items-center gap-1.5"
            >
              <Eye className="w-4 h-4 text-[#0D6EFD]" /> Pratinjau Dokumen
            </button>
            <button
              type="submit"
              className="px-6 py-2.5 text-xs font-bold text-white bg-[#0D6EFD] hover:bg-blue-700 rounded-xl shadow-md transition-all inline-flex items-center gap-2"
            >
              <Save className="w-4 h-4" /> Simpan Persetujuan FR.AK.01
            </button>
          </div>
        </div>
      </form>

      {/* Daftar Status & Pengarsipan FR.AK.01 */}
      {exportablePool.length > 0 && (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 bg-slate-50 border-b border-gray-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-bold text-xs text-gray-900 uppercase tracking-wider">
                Daftar Persetujuan FR.AK.01 &amp; Pengarsipan PDF
              </h3>
              <p className="text-[11px] text-gray-500">
                Pantau kelengkapan tanda tangan Asesi dan Asesor serta ekspor arsip FR.AK.01.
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
                      title="Pilih Semua"
                    >
                      {allPoolSelected ? (
                        <CheckSquare className="w-4 h-4 text-[#0D6EFD]" />
                      ) : (
                        <Square className="w-4 h-4" />
                      )}
                    </button>
                  </th>
                  <th className="py-2.5 px-4">Asesi</th>
                  <th className="py-2.5 px-4">Skema</th>
                  <th className="py-2.5 px-4 text-center">TTD Asesi</th>
                  <th className="py-2.5 px-4 text-center">TTD Asesor</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-center">Aksi Cetak</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {exportablePool.map((rec) => {
                  const recId = getRecordId(rec);
                  const isRowSelected = selectedArchiveIds.includes(recId);
                  const ready = isRecordReadyToPrint(rec);
                  return (
                    <tr
                      key={recId}
                      className={`hover:bg-blue-50/30 ${
                        activeKey === rec.ak01.asesiId ? 'bg-blue-50/40' : ''
                      }`}
                    >
                      <td className="py-3 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => toggleSelectArchiveItem(recId)}
                          className="inline-flex items-center justify-center text-gray-400 hover:text-[#0D6EFD]"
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
                          <p className="font-bold text-gray-900">{rec.ak01.namaAsesi}</p>
                          <p className="text-[11px] text-gray-500">{rec.ak01.namaAsesor}</p>
                        </button>
                      </td>
                      <td className="py-3 px-4 text-gray-800">{rec.ak01.judulSkema}</td>
                      <td className="py-3 px-4 text-center">
                        <span
                          className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                            rec.ak01.tandaTanganAsesi
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-gray-100 text-gray-500'
                          }`}
                        >
                          {rec.ak01.tandaTanganAsesi ? 'Sudah' : 'Belum'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span
                          className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                            rec.ak01.tandaTanganAsesor
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-gray-100 text-gray-500'
                          }`}
                        >
                          {rec.ak01.tandaTanganAsesor ? 'Sudah' : 'Belum'}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        {(() => {
                          const effectiveStatus = computeAk01Status(rec.ak01);
                          return (
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded font-bold text-[10px] border ${
                                effectiveStatus === 'Tersertifikasi'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : effectiveStatus === 'Draft'
                                    ? 'bg-gray-100 text-gray-600 border-gray-200'
                                    : 'bg-amber-50 text-amber-800 border-amber-200'
                              }`}
                            >
                              {effectiveStatus === 'Tersertifikasi' ? (
                                <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                              ) : (
                                <Clock className="w-3 h-3 shrink-0 opacity-75" />
                              )}
                              <span>{effectiveStatus}</span>
                            </span>
                          );
                        })()}
                      </td>
                      <td className="py-3 px-4 text-center">
                        {ready ? (
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setPrintPreviewRecords([rec])}
                              className="p-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200"
                              title="Pratinjau Cetak FR.AK.01"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleExportPdfArchive([rec])}
                              disabled={isExportingPdf}
                              className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] inline-flex items-center gap-1 shadow-xs whitespace-nowrap disabled:opacity-50"
                            >
                              <Printer className="w-3.5 h-3.5" />
                              <span>Cetak FR.AK.01</span>
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-gray-400 italic">Menunggu Simpan</span>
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

      {/* PRINT PREVIEW MODAL FR.AK.01 */}
      {printPreviewRecords && printPreviewRecords.length > 0 && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setPrintPreviewRecords(null);
          }}
          className="fixed inset-0 z-[55] bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
        >
          <div className="bg-slate-100 rounded-2xl max-w-4xl w-full shadow-2xl border border-gray-300 overflow-hidden my-auto max-h-[94vh] flex flex-col">
            <div className="px-5 py-3.5 bg-white border-b border-gray-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-[#0D6EFD] uppercase tracking-wider">
                  Pratinjau Cetak FR.AK.01 (Persetujuan Asesmen dan Kerahasiaan)
                </p>
                <p className="text-xs font-mono text-gray-600 truncate">
                  {buildAk01ArchiveFilename(printPreviewRecords)} · {printPreviewRecords.length}{' '}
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
                  <span>{isExportingPdf ? 'Mengekspor PDF...' : 'Cetak FR.AK.01'}</span>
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

            <div className="p-4 sm:p-6 overflow-y-auto space-y-8 text-xs">
              {printPreviewRecords.map((rec, idx) => {
                const a = rec.ak01;
                return (
                  <div
                    key={a.id || idx}
                    className="bg-white border border-gray-400 shadow-sm p-6 sm:p-8 text-black space-y-3"
                  >
                    <p className="font-bold text-sm">
                      FR.AK.01. PERSETUJUAN ASESMEN DAN KERAHASIAAN
                    </p>

                    <table className="w-full border-collapse border border-black text-[11px]">
                      <tbody>
                        <tr>
                          <td colSpan={4} className="border border-black p-2">
                            Persetujuan Asesmen ini untuk menjamin bahwa Asesi telah diberi arahan secara rinci tentang perencanaan dan proses asesmen
                          </td>
                        </tr>
                        <tr>
                          <td rowSpan={2} className="border border-black p-2 w-[28%]">
                            Skema Sertifikasi
                            <br />
                            (KKNI/Okupasi/Klaster)
                          </td>
                          <td className="border border-black p-1.5 w-[13%]">Judul</td>
                          <td className="border border-black p-1.5 w-[4%] text-center">:</td>
                          <td className="border border-black p-1.5 font-bold">{a.judulSkema}</td>
                        </tr>
                        <tr>
                          <td className="border border-black p-1.5">Nomor</td>
                          <td className="border border-black p-1.5 text-center">:</td>
                          <td className="border border-black p-1.5 font-mono">
                            {a.kodeSkema || '-'}
                          </td>
                        </tr>
                        <tr>
                          <td className="border border-black p-1.5">TUK</td>
                          <td className="border border-black p-1.5 text-center">:</td>
                          <td colSpan={2} className="border border-black p-1.5 space-x-4">
                            {(['Sewaktu', 'Tempat Kerja', 'Mandiri'] as const).map((t) => (
                              <span key={t}>
                                {a.jenisTuk === t ? '☑' : '☐'} {t}
                              </span>
                            ))}
                          </td>
                        </tr>
                        <tr>
                          <td className="border border-black p-1.5">Nama Asesor</td>
                          <td className="border border-black p-1.5 text-center">:</td>
                          <td colSpan={2} className="border border-black p-1.5">
                            {a.namaAsesor}
                          </td>
                        </tr>
                        <tr>
                          <td className="border border-black p-1.5">Nama Asesi</td>
                          <td className="border border-black p-1.5 text-center">:</td>
                          <td colSpan={2} className="border border-black p-1.5 font-semibold">
                            {a.namaAsesi}
                          </td>
                        </tr>
                      </tbody>
                    </table>

                    <table className="w-full border-collapse border border-black text-[11px]">
                      <tbody>
                        <tr>
                          <td rowSpan={4} className="border border-black p-2 w-[28%] align-top">
                            Bukti yang akan dikumpulkan :
                          </td>
                          <td className="border border-black p-1.5 w-[36%]">
                            {a.buktiYangAkanDikumpulkan.includes(AK01_BUKTI_OPTIONS[0]) ? '☑' : '☐'}{' '}
                            {AK01_BUKTI_OPTIONS[0]}
                          </td>
                          <td className="border border-black p-1.5 w-[36%]">
                            {a.buktiYangAkanDikumpulkan.includes(AK01_BUKTI_OPTIONS[4]) ? '☑' : '☐'}{' '}
                            {AK01_BUKTI_OPTIONS[4]}
                          </td>
                        </tr>
                        <tr>
                          <td className="border border-black p-1.5">
                            {a.buktiYangAkanDikumpulkan.includes(AK01_BUKTI_OPTIONS[1]) ? '☑' : '☐'}{' '}
                            {AK01_BUKTI_OPTIONS[1]}
                          </td>
                          <td className="border border-black p-1.5">
                            {a.buktiYangAkanDikumpulkan.includes(AK01_BUKTI_OPTIONS[5]) ? '☑' : '☐'}{' '}
                            {AK01_BUKTI_OPTIONS[5]}
                          </td>
                        </tr>
                        <tr>
                          <td className="border border-black p-1.5">
                            {a.buktiYangAkanDikumpulkan.includes(AK01_BUKTI_OPTIONS[2]) ? '☑' : '☐'}{' '}
                            {AK01_BUKTI_OPTIONS[2]}
                          </td>
                          <td className="border border-black p-1.5">
                            {a.buktiYangAkanDikumpulkan.includes(AK01_BUKTI_OPTIONS[6]) ? '☑' : '☐'}{' '}
                            {AK01_BUKTI_OPTIONS[6]}
                          </td>
                        </tr>
                        <tr>
                          <td className="border border-black p-1.5">
                            {a.buktiYangAkanDikumpulkan.includes(AK01_BUKTI_OPTIONS[3]) ? '☑' : '☐'}{' '}
                            {AK01_BUKTI_OPTIONS[3]}
                          </td>
                          <td className="border border-black p-1.5">
                            {a.buktiLainnya ? `☑ Lainnya: ${a.buktiLainnya}` : '☐ Lainnya : ................'}
                          </td>
                        </tr>
                      </tbody>
                    </table>

                    <table className="w-full border-collapse border border-black text-[11px]">
                      <tbody>
                        <tr>
                          <td rowSpan={3} className="border border-black p-2 w-[28%] align-top">
                            Pelaksanaan asesmen disepakati pada:
                          </td>
                          <td className="border border-black p-1.5 w-[18%]">Hari / Tanggal</td>
                          <td className="border border-black p-1.5 w-[4%] text-center">:</td>
                          <td className="border border-black p-1.5">{a.hariTanggal}</td>
                        </tr>
                        <tr>
                          <td className="border border-black p-1.5">Waktu</td>
                          <td className="border border-black p-1.5 text-center">:</td>
                          <td className="border border-black p-1.5">{a.waktu}</td>
                        </tr>
                        <tr>
                          <td className="border border-black p-1.5">TUK</td>
                          <td className="border border-black p-1.5 text-center">:</td>
                          <td className="border border-black p-1.5">{a.tempatTUK}</td>
                        </tr>
                        <tr>
                          <td colSpan={4} className="border border-black p-2">
                            <strong>Asesi :</strong>
                            <br />
                            Bahwa saya telah mendapatkan penjelasan terkait hak dan prosedur banding asesmen dari Asesor.
                          </td>
                        </tr>
                        <tr>
                          <td colSpan={4} className="border border-black p-2">
                            <strong>Asesor :</strong>
                            <br />
                            Menyatakan tidak akan membuka hasil pekerjaan yang saya peroleh karena penugasan saya sebagai Asesor dalam pekerjaan Asesmen kepada siapapun atau organisasi apapun selain kepada pihak yang berwenang sehubungan dengan kewajiban saya sebagai Asesor yang ditugaskan oleh LSP.
                          </td>
                        </tr>
                        <tr>
                          <td colSpan={4} className="border border-black p-2">
                            <strong>Asesi :</strong>
                            <br />
                            Saya setuju mengikuti asesmen dengan pemahaman bahwa informasi yang dikumpulkan hanya digunakan untuk pengembangan profesional dan hanya dapat diakses oleh orang tertentu saja.
                          </td>
                        </tr>
                      </tbody>
                    </table>

                    <table className="w-full border-collapse border border-black text-[11px]">
                      <tbody>
                        <tr>
                          <td className="border border-black p-3 w-1/2 align-top">
                            <p className="font-semibold mb-2">Tanda tangan Asesi :</p>
                            <div className="h-16 flex items-center justify-center">
                              {a.tandaTanganAsesi ? (
                                <img
                                  src={a.tandaTanganAsesi}
                                  alt="TTD Asesi"
                                  className="h-14 object-contain"
                                />
                              ) : (
                                <span className="text-gray-400 italic">(Belum ditandatangani)</span>
                              )}
                            </div>
                            <p className="mt-1">Nama: {a.namaAsesi}</p>
                            <p>Tanggal : {a.tanggalTandaTanganAsesi || '-'}</p>
                          </td>
                          <td className="border border-black p-3 w-1/2 align-top">
                            <p className="font-semibold mb-2">Tanda tangan Asesor :</p>
                            <div className="h-16 flex items-center justify-center">
                              {a.tandaTanganAsesor ? (
                                <img
                                  src={a.tandaTanganAsesor}
                                  alt="TTD Asesor"
                                  className="h-14 object-contain"
                                />
                              ) : (
                                <span className="text-gray-400 italic">(Belum ditandatangani)</span>
                              )}
                            </div>
                            <p className="mt-1">Nama: {a.namaAsesor}</p>
                            <p>Tanggal : {a.tanggalTandaTanganAsesor || '-'}</p>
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
