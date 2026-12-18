import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Lock,
  Clock,
  FileCheck,
  Send,
  ArrowLeft,
  ShieldCheck,
  UserCheck,
  BookOpen,
  XCircle,
  CheckCheck,
  Printer,
  Eye,
  Download,
  CheckSquare,
  Square,
  X
} from 'lucide-react';
import {
  APL01Data,
  APL02ElemenAssessment,
  APL02SubmissionData,
  Asesi,
  SkemaSertifikasi,
  User
} from '../../types';
import {
  APL02ExportRecord,
  buildApl02ArchiveFilename,
  exportApl02ArchivePdf
} from '../../utils/apl02PdfExport';
import { SignaturePad } from '../common/SignaturePad';
import { SweetAlert } from '../common/SweetAlert';

interface APL02AsesmenMandiriViewProps {
  currentUser?: User | null;
  submissions: APL01Data[];
  skemaList: SkemaSertifikasi[];
  asesiList: Asesi[];
  apl02Records?: APL02SubmissionData[];
  onSaveApl02?: (item: APL02SubmissionData) => Promise<void> | void;
  onDeleteApl02?: (id: string) => Promise<void> | void;
  onNavigateToApl01: () => void;
  onUpdateAsesiApl02Status?: (asesiId: string, status: Asesi['statusAPL02']) => void;
}

const APL02_STORAGE_PREFIX = 'lsp_unindra_apl02_v1_';

const loadStoredApl02 = (asesiId: string): APL02SubmissionData | null => {
  try {
    const raw = localStorage.getItem(`${APL02_STORAGE_PREFIX}${asesiId}`);
    if (!raw) return null;
    return JSON.parse(raw) as APL02SubmissionData;
  } catch {
    return null;
  }
};

const saveStoredApl02 = (data: APL02SubmissionData): void => {
  try {
    localStorage.setItem(`${APL02_STORAGE_PREFIX}${data.asesiId}`, JSON.stringify(data));
  } catch {
    // ignore quota errors
  }
};

const loadStoredApl02Map = (
  submissions: APL01Data[],
  apl02Records: APL02SubmissionData[] = []
): Record<string, APL02SubmissionData> => {
  const map: Record<string, APL02SubmissionData> = {};
  submissions.forEach((s) => {
    const stored = loadStoredApl02(s.asesiId);
    if (stored) {
      map[s.asesiId] = stored;
    }
  });
  apl02Records.forEach((rec) => {
    if (rec.asesiId) {
      map[rec.asesiId] = rec;
    }
  });
  return map;
};

export const APL02AsesmenMandiriView: React.FC<APL02AsesmenMandiriViewProps> = ({
  currentUser,
  submissions,
  skemaList,
  asesiList,
  apl02Records = [],
  onSaveApl02,
  onDeleteApl02,
  onNavigateToApl01,
  onUpdateAsesiApl02Status
}) => {
  const isAsesiRole = currentUser?.role === 'asesi';

  const eligibleForApl02 = useMemo(
    () => submissions.filter((s) => s.lanjutKeApl02 === true),
    [submissions]
  );

  // Determine active APL-01 record for current user (or selected Asesi for Admin/Asesor)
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

  const [selectedAsesiId, setSelectedAsesiId] = useState<string>(
    () => eligibleForApl02[0]?.asesiId || submissions[0]?.asesiId || ''
  );

  const activeApl01 = useMemo(() => {
    if (isAsesiRole) return asesiOwnApl01;
    return (
      submissions.find((s) => s.asesiId === selectedAsesiId) ||
      eligibleForApl02[0] ||
      submissions[0]
    );
  }, [isAsesiRole, asesiOwnApl01, submissions, selectedAsesiId, eligibleForApl02]);

  const activeSkema = useMemo(() => {
    if (!activeApl01) return skemaList[0];
    return (
      skemaList.find(
        (s) =>
          s.id === activeApl01.skemaId ||
          s.namaSkema.toLowerCase() === activeApl01.namaSkema.toLowerCase()
      ) || skemaList[0]
    );
  }, [activeApl01, skemaList]);

  const evidenceOptions = useMemo(() => {
    if (!activeApl01) return [];
    const opts: string[] = [];
    Object.values(activeApl01.fileUrls || {}).forEach((fname) => {
      if (typeof fname === 'string' && fname) opts.push(fname);
    });
    (activeApl01.dokumenTambahan || []).forEach((d) => {
      if (d.fileName) opts.push(`${d.judul} (${d.fileName})`);
    });
    return opts;
  }, [activeApl01]);

  const [assessments, setAssessments] = useState<Record<string, APL02ElemenAssessment>>({});
  const [tandaTangan, setTandaTangan] = useState<string>('');
  const [apl02Status, setApl02Status] = useState<APL02SubmissionData['status']>('Draft');
  const [storedMap, setStoredMap] = useState<Record<string, APL02SubmissionData>>(() =>
    loadStoredApl02Map(submissions, apl02Records)
  );
  const [selectedArchiveIds, setSelectedArchiveIds] = useState<string[]>([]);
  const [hasSavedInSession, setHasSavedInSession] = useState(false);
  const [lastSavedRecord, setLastSavedRecord] = useState<APL02ExportRecord | null>(null);
  const [printPreviewRecords, setPrintPreviewRecords] = useState<APL02ExportRecord[] | null>(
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

  useEffect(() => {
    setStoredMap(loadStoredApl02Map(submissions, apl02Records));
  }, [submissions, apl02Records]);

  useEffect(() => {
    if (!activeApl01) return;
    const saved =
      apl02Records.find((r) => r.asesiId === activeApl01.asesiId) ||
      loadStoredApl02(activeApl01.asesiId);
    if (saved) {
      setAssessments(saved.assessments || {});
      setTandaTangan(saved.tandaTanganAsesi || activeApl01.tandaTanganAsesi || '');
      setApl02Status(saved.status || 'Draft');
    } else {
      // Pre-populate evidence note if available
      const defaultBukti = evidenceOptions[0] || 'Portofolio & Dokumen APL-01 Tervalidasi';
      const initialMap: Record<string, APL02ElemenAssessment> = {};
      (activeSkema?.unitKompetensiList || []).forEach((unit) => {
        (unit.elemenList || []).forEach((el) => {
          initialMap[el.id] = {
            elemenId: el.id,
            penilaian: '',
            buktiRelevan: defaultBukti
          };
        });
      });
      setAssessments(initialMap);
      setTandaTangan(activeApl01.tandaTanganAsesi || '');
      setApl02Status('Draft');
    }
  }, [activeApl01?.asesiId, activeSkema?.id, apl02Records]);

  // Gate view for ASESI when APL-01 has not yet been recommended by Asesor
  if (isAsesiRole && (!activeApl01 || !activeApl01.lanjutKeApl02)) {
    const step1Done = Boolean(activeApl01);
    const step2Done = Boolean(activeApl01?.diteruskanKeAsesor);
    const step2Rejected = activeApl01?.statusVerifikasi === 'Ditolak';
    const step3Rejected = activeApl01?.rekomendasiAsesor === 'Tidak Memenuhi Syarat';

    return (
      <div className="max-w-3xl mx-auto space-y-6 animate-in fade-in duration-300">
        <div className="bg-white rounded-2xl border border-amber-200 shadow-sm p-6 sm:p-8 space-y-6">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 border border-amber-200 flex items-center justify-center shrink-0">
              <Lock className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <span className="inline-block text-[11px] font-bold px-2.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                Tahap Prasyarat FR.APL.01 Diperlukan
              </span>
              <h2 className="text-lg font-extrabold text-gray-900">
                Menu FR.APL.02 (Asesmen Mandiri) Menunggu Rekomendasi Asesor
              </h2>
              <p className="text-xs text-gray-600 leading-relaxed">
                Sesuai alur sertifikasi BNSP, Anda dapat mengisi <strong>APL 02 (Asesmen Mandiri)</strong> setelah dokumen bukti pada <strong>APL 01</strong> divalidasi Admin LSP dan memperoleh <strong>Rekomendasi Review dari Asesor</strong> bahwa bukti APL-01 sudah sesuai.
              </p>
            </div>
          </div>

          {/* 3-Step Approval Status */}
          <div className="space-y-3 bg-slate-50 border border-gray-200 rounded-xl p-4 text-xs">
            <div className="flex items-center justify-between gap-3 p-2.5 bg-white rounded-lg border border-gray-200">
              <div className="flex items-center gap-2.5">
                {step1Done ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                )}
                <div>
                  <p className="font-bold text-gray-900">
                    1. Pengisian &amp; Unggah Dokumen Bukti APL-01 (Asesi)
                  </p>
                  <p className="text-[11px] text-gray-500">
                    {step1Done
                      ? `Permohonan ${activeApl01?.noPermohonan} telah terdaftar.`
                      : 'Silakan lengkapi dan ajukan formulir APL-01 beserta dokumen persyaratan.'}
                  </p>
                </div>
              </div>
              <span
                className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                  step1Done
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-amber-50 text-amber-700'
                }`}
              >
                {step1Done ? 'Selesai' : 'Belum'}
              </span>
            </div>

            <div className="flex items-center justify-between gap-3 p-2.5 bg-white rounded-lg border border-gray-200">
              <div className="flex items-center gap-2.5">
                {step2Done ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : step2Rejected ? (
                  <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                ) : (
                  <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                )}
                <div>
                  <p className="font-bold text-gray-900">
                    2. Validasi Dokumen Bukti &amp; Penerusan ke Asesor (Admin LSP)
                  </p>
                  <p className="text-[11px] text-gray-500">
                    {step2Done
                      ? `Dokumen valid dan telah diteruskan ke Asesor ${activeApl01?.asesorTujuanNama || ''}.`
                      : step2Rejected
                        ? activeApl01?.catatanVerifikator || 'Terdapat dokumen yang perlu diperbaiki.'
                        : 'Sedang menunggu pemeriksaan kelengkapan berkas oleh Admin LSP.'}
                  </p>
                </div>
              </div>
              <span
                className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                  step2Done
                    ? 'bg-emerald-50 text-emerald-700'
                    : step2Rejected
                      ? 'bg-rose-50 text-rose-700'
                      : 'bg-amber-50 text-amber-700'
                }`}
              >
                {step2Done ? 'Diteruskan' : step2Rejected ? 'Revisi' : 'Menunggu'}
              </span>
            </div>

            <div className="flex items-center justify-between gap-3 p-2.5 bg-white rounded-lg border border-gray-200">
              <div className="flex items-center gap-2.5">
                {step3Rejected ? (
                  <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                ) : (
                  <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                )}
                <div>
                  <p className="font-bold text-gray-900">
                    3. Rekomendasi Review dari Asesor Penguji
                  </p>
                  <p className="text-[11px] text-gray-500">
                    {step3Rejected
                      ? activeApl01?.catatanRekomendasiAsesor ||
                        'Bukti APL-01 dinyatakan belum memenuhi syarat.'
                      : 'Menunggu review Asesor pada menu Daftar Asesi yang Ditugaskan.'}
                  </p>
                </div>
              </div>
              <span
                className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                  step3Rejected
                    ? 'bg-rose-50 text-rose-700'
                    : 'bg-amber-50 text-amber-700'
                }`}
              >
                {step3Rejected ? 'Belum Memenuhi' : 'Menunggu'}
              </span>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={onNavigateToApl01}
              className="px-5 py-2.5 rounded-xl bg-[#0D6EFD] hover:bg-blue-700 text-white font-bold text-xs inline-flex items-center gap-2 shadow-sm"
            >
              <ArrowLeft className="w-4 h-4" /> Kembali ke APL 01 (Permohonan)
            </button>
          </div>
        </div>
      </div>
    );
  }

  const units = activeSkema?.unitKompetensiList || [];
  const allElemenIds = units.flatMap((u) => (u.elemenList || []).map((e) => e.id));
  const completedCount = allElemenIds.filter(
    (id) => assessments[id]?.penilaian === 'K' || assessments[id]?.penilaian === 'BK'
  ).length;

  const handleSetAssessment = (
    elemenId: string,
    patch: Partial<APL02ElemenAssessment>
  ) => {
    setAssessments((prev) => ({
      ...prev,
      [elemenId]: {
        elemenId,
        penilaian: prev[elemenId]?.penilaian || '',
        buktiRelevan:
          prev[elemenId]?.buktiRelevan ||
          evidenceOptions[0] ||
          'Portofolio & Bukti APL-01 Tervalidasi',
        ...patch
      }
    }));
  };

  const handleMarkAllKompeten = () => {
    const defaultBukti = evidenceOptions[0] || 'Portofolio & Bukti APL-01 Tervalidasi';
    const next: Record<string, APL02ElemenAssessment> = { ...assessments };
    allElemenIds.forEach((id) => {
      next[id] = {
        elemenId: id,
        penilaian: 'K',
        buktiRelevan: next[id]?.buktiRelevan || defaultBukti
      };
    });
    setAssessments(next);
  };

  const handleSubmitApl02 = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeApl01 || !activeSkema) return;

    if (allElemenIds.length > 0 && completedCount < allElemenIds.length) {
      setAlertState({
        isOpen: true,
        type: 'warning',
        title: 'Asesmen Mandiri Belum Lengkap',
        message: `Mohon lengkapi penilaian K / BK pada seluruh elemen kompetensi (${completedCount}/${allElemenIds.length} terisi).`
      });
      return;
    }

    const nextStatus: APL02SubmissionData['status'] =
      currentUser?.role === 'asesor' || currentUser?.role === 'admin'
        ? 'Terverifikasi'
        : 'Dikirim ke Asesor';

    const payload: APL02SubmissionData = {
      id: `APL02-${activeApl01.asesiId}`,
      apl01Id: activeApl01.id,
      asesiId: activeApl01.asesiId,
      namaAsesi: activeApl01.namaLengkap,
      asesiEmail: activeApl01.email || '',
      skemaId: activeSkema.id,
      namaSkema: activeSkema.namaSkema,
      asesorNama: activeApl01.direviewOlehAsesor || activeApl01.asesorTujuanNama,
      asesorEmail: activeApl01.asesorEmail || '',
      assessments,
      tandaTanganAsesi: tandaTangan,
      status: nextStatus,
      tanggalSubmit: new Date().toISOString().slice(0, 10)
    };

    saveStoredApl02(payload);
    if (onSaveApl02) {
      await onSaveApl02(payload);
    }
    setStoredMap((prev) => ({ ...prev, [activeApl01.asesiId]: payload }));
    setApl02Status(nextStatus);
    const savedExportRec: APL02ExportRecord = { apl01: activeApl01, apl02: payload };
    setLastSavedRecord(savedExportRec);
    setHasSavedInSession(true);
    setSelectedArchiveIds((prev) =>
      prev.includes(activeApl01.id) ? prev : [...prev, activeApl01.id]
    );

    if (onUpdateAsesiApl02Status) {
      onUpdateAsesiApl02Status(
        activeApl01.asesiId,
        nextStatus === 'Terverifikasi' ? 'Terverifikasi' : 'Mandiri Kompeten'
      );
    }

    setAlertState({
      isOpen: true,
      type: 'success',
      title:
        nextStatus === 'Terverifikasi'
          ? 'Verifikasi APL-02 Disimpan!'
          : 'FR.APL.02 Berhasil Dikirim ke Asesor!',
      message:
        nextStatus === 'Terverifikasi'
          ? `Asesmen Mandiri APL-02 untuk ${activeApl01.namaLengkap} telah diverifikasi ke database Google Sheets. Tombol Cetak APL.02 kini aktif untuk mengunduh PDF.`
          : `Formulir Asesmen Mandiri FR.APL.02 Anda (${completedCount} elemen) telah tersimpan di Google Sheets dan diteruskan ke Asesor ${activeApl01.asesorTujuanNama || ''}. Tombol Cetak APL.02 kini tersedia.`
    });
  };

  // Build exportable records list
  const exportablePool: APL02ExportRecord[] = useMemo(() => {
    const baseList = isAsesiRole
      ? activeApl01
        ? [activeApl01]
        : []
      : submissions;

    return baseList.map((apl01) => {
      const isCurrentActive = activeApl01?.id === apl01.id;
      const saved = storedMap[apl01.asesiId];
      const liveOrStored: APL02SubmissionData | null =
        isCurrentActive && Object.keys(assessments).length > 0
          ? {
              id: saved?.id || `APL02-${apl01.asesiId}`,
              apl01Id: apl01.id,
              asesiId: apl01.asesiId,
              namaAsesi: apl01.namaLengkap,
              skemaId: apl01.skemaId,
              namaSkema: apl01.namaSkema,
              asesorNama: apl01.direviewOlehAsesor || apl01.asesorTujuanNama,
              assessments,
              tandaTanganAsesi: tandaTangan || apl01.tandaTanganAsesi,
              status: apl02Status,
              tanggalSubmit: saved?.tanggalSubmit || new Date().toISOString().slice(0, 10)
            }
          : saved || null;
      return { apl01, apl02: liveOrStored };
    });
  }, [
    isAsesiRole,
    activeApl01,
    submissions,
    storedMap,
    assessments,
    tandaTangan,
    apl02Status
  ]);

  const acceptedRecords = useMemo(
    () =>
      exportablePool.filter(
        (rec) =>
          rec.apl01.lanjutKeApl02 === true ||
          rec.apl01.statusVerifikasi === 'Diterima' ||
          rec.apl02?.status === 'Terverifikasi' ||
          rec.apl02?.status === 'Dikirim ke Asesor'
      ),
    [exportablePool]
  );

  const bulkTargetRecords = useMemo(() => {
    if (selectedArchiveIds.length > 0) {
      return exportablePool.filter((rec) => selectedArchiveIds.includes(rec.apl01.id));
    }
    if (acceptedRecords.length > 0) {
      return acceptedRecords;
    }
    return lastSavedRecord ? [lastSavedRecord] : [];
  }, [selectedArchiveIds, exportablePool, acceptedRecords, lastSavedRecord]);

  const allPoolSelected =
    exportablePool.length > 0 &&
    exportablePool.every((rec) => selectedArchiveIds.includes(rec.apl01.id));

  const toggleSelectArchiveItem = (apl01Id: string) => {
    setSelectedArchiveIds((prev) =>
      prev.includes(apl01Id) ? prev.filter((id) => id !== apl01Id) : [...prev, apl01Id]
    );
  };

  const toggleSelectAllPool = () => {
    if (allPoolSelected) {
      setSelectedArchiveIds([]);
    } else {
      setSelectedArchiveIds(exportablePool.map((r) => r.apl01.id));
    }
  };

  const handleExportPdfArchive = async (targetRecords: APL02ExportRecord[]) => {
    if (targetRecords.length === 0 || isExportingPdf) return;
    setIsExportingPdf(true);
    try {
      const exportedFilename = await exportApl02ArchivePdf(targetRecords, skemaList);
      setAlertState({
        isOpen: true,
        type: 'success',
        title: 'Arsip PDF FR.APL.02 Berhasil Diunduh',
        message: `File ${exportedFilename} (${targetRecords.length} pemohon, multi-halaman resmi FR.APL.02) telah diekspor dan diunduh.`
      });
    } catch (err) {
      setAlertState({
        isOpen: true,
        type: 'error',
        title: 'Gagal Mengekspor PDF',
        message:
          err instanceof Error
            ? err.message
            : 'Terjadi kesalahan saat membuat file arsip PDF FR.APL.02.'
      });
    } finally {
      setIsExportingPdf(false);
    }
  };

  const showPrintControls =
    hasSavedInSession ||
    acceptedRecords.length > 0 ||
    (activeApl01 ? Boolean(storedMap[activeApl01.asesiId]) : false);

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Header Banner */}
      <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-bold text-[#0D6EFD]">FR.APL.02</span>
            <span className="text-gray-400">·</span>
            <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-[11px] inline-flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" /> APL-01 Sudah Sesuai (Rekomendasi Asesor)
            </span>
          </div>
          <h2 className="text-xl font-extrabold text-gray-900">
            Asesmen Mandiri Kompetensi (APL-02)
          </h2>
          <p className="text-xs text-gray-500">
            Skema: <strong className="text-gray-800">{activeSkema?.namaSkema}</strong> · Pemohon:{' '}
            <strong className="text-gray-800">{activeApl01?.namaLengkap}</strong>
          </p>
        </div>

        <div className="flex flex-col sm:items-end gap-2.5 shrink-0">
          <div className="flex flex-wrap items-center gap-3">
            {!isAsesiRole && (
              <select
                value={activeApl01?.asesiId || ''}
                onChange={(e) => setSelectedAsesiId(e.target.value)}
                className="px-3 py-2 text-xs bg-gray-50 border border-gray-200 rounded-xl font-semibold text-gray-800 focus:outline-none focus:border-[#0D6EFD]"
              >
                {submissions.map((s) => (
                  <option key={s.id} value={s.asesiId}>
                    {s.namaLengkap} ({s.lanjutKeApl02 ? 'Lanjut APL-02' : 'Menunggu APL-01'})
                  </option>
                ))}
              </select>
            )}

            <div className="px-3 py-2 rounded-xl bg-slate-50 border border-gray-200 text-xs font-bold text-gray-800 tabular-nums">
              Progress: {completedCount}/{allElemenIds.length} Elemen
            </div>
          </div>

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
                      ? `Cetak APL.02 (${selectedArchiveIds.length} Terpilih)`
                      : `Cetak APL.02 (${bulkTargetRecords.length} Diterima)`}
                </span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Post-Save Quick Print & Archive Banner */}
      {hasSavedInSession && lastSavedRecord && (
        <div className="bg-emerald-50/80 border border-emerald-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div className="space-y-0.5">
              <p className="font-extrabold text-emerald-950">
                Data Asesmen Mandiri Tersimpan — Arsip PDF FR.APL.02 Siap Dicetak
              </p>
              <p className="text-[11px] text-emerald-800">
                Pembaruan untuk{' '}
                <strong>
                  {lastSavedRecord.apl02?.namaAsesi || lastSavedRecord.apl01.namaLengkap}
                </strong>{' '}
                telah disimpan. Unduh arsip PDF multi-halaman berformat{' '}
                <code className="bg-white/80 px-1.5 py-0.5 rounded border border-emerald-200 font-mono text-[10px]">
                  {buildApl02ArchiveFilename([lastSavedRecord])}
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
              <span>Cetak APL.02</span>
            </button>
          </div>
        </div>
      )}

      {/* Asesor Recommendation Verification Banner */}
      {activeApl01 && (
        <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-start gap-3">
            <UserCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-emerald-900">
                Rekomendasi Review Asesor:{' '}
                {activeApl01.rekomendasiAsesor || 'Diterima / Lanjut ke APL-02'}
              </p>
              <p className="text-emerald-800 text-[11px] mt-0.5">
                Direview oleh{' '}
                <strong>{activeApl01.direviewOlehAsesor || activeApl01.asesorTujuanNama || 'Asesor'}</strong>{' '}
                {activeApl01.tanggalReviewAsesor ? `pada ${activeApl01.tanggalReviewAsesor}` : ''} —{' '}
                {activeApl01.catatanRekomendasiAsesor ||
                  'Bukti APL-01 sudah sesuai dan dapat dilanjutkan ke APL-02.'}
              </p>
            </div>
          </div>
          <span className="px-3 py-1 rounded-lg bg-white border border-emerald-200 text-emerald-700 font-bold text-[11px] shrink-0">
            Status APL-02: {apl02Status}
          </span>
        </div>
      )}

      {/* Daftar Pemohon APL-02 & Pengarsipan / Cetak Per Baris */}
      {showPrintControls && exportablePool.length > 0 && (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 bg-slate-50 border-b border-gray-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-bold text-xs text-gray-900 uppercase tracking-wider">
                Daftar Pemohon FR.APL.02 &amp; Pengarsipan PDF
              </h3>
              <p className="text-[11px] text-gray-500">
                Pilih beberapa pemohon untuk cetak massal atau gunakan tombol Cetak APL.02 pada tiap baris pemohon yang diterima.
              </p>
            </div>
            {selectedArchiveIds.length > 0 && (
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-blue-50 text-[#0D6EFD] border border-blue-200">
                {selectedArchiveIds.length} Pemohon Terpilih
              </span>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs min-w-[780px]">
              <thead>
                <tr className="bg-white border-b border-gray-200 text-[11px] font-bold text-gray-600 uppercase">
                  <th className="py-2.5 px-3 w-10 text-center">
                    <button
                      type="button"
                      onClick={toggleSelectAllPool}
                      className="inline-flex items-center justify-center text-gray-500 hover:text-[#0D6EFD]"
                      title="Pilih Semua untuk Pengarsipan Massal PDF APL.02"
                    >
                      {allPoolSelected ? (
                        <CheckSquare className="w-4 h-4 text-[#0D6EFD]" />
                      ) : (
                        <Square className="w-4 h-4" />
                      )}
                    </button>
                  </th>
                  <th className="py-2.5 px-4">Nama Pemohon</th>
                  <th className="py-2.5 px-4">Skema Sertifikasi</th>
                  <th className="py-2.5 px-4">Status APL-01 / Asesor</th>
                  <th className="py-2.5 px-4">Status APL-02</th>
                  <th className="py-2.5 px-4 text-center">Aksi Cetak</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {exportablePool.map((rec) => {
                  const isAccepted =
                    rec.apl01.lanjutKeApl02 === true ||
                    rec.apl01.statusVerifikasi === 'Diterima' ||
                    rec.apl02?.status === 'Terverifikasi' ||
                    rec.apl02?.status === 'Dikirim ke Asesor';
                  const isRowSelected = selectedArchiveIds.includes(rec.apl01.id);
                  const rowStatus = rec.apl02?.status || 'Draft';

                  return (
                    <tr
                      key={rec.apl01.id}
                      className={`hover:bg-blue-50/30 transition-colors ${
                        activeApl01?.id === rec.apl01.id ? 'bg-blue-50/40' : ''
                      }`}
                    >
                      <td className="py-3 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => toggleSelectArchiveItem(rec.apl01.id)}
                          className="inline-flex items-center justify-center text-gray-400 hover:text-[#0D6EFD]"
                          title="Pilih untuk Cetak Massal APL.02"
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
                          onClick={() => !isAsesiRole && setSelectedAsesiId(rec.apl01.asesiId)}
                          className={`text-left ${!isAsesiRole ? 'hover:text-[#0D6EFD]' : ''}`}
                        >
                          <p className="font-bold text-gray-900">{rec.apl01.namaLengkap}</p>
                          <p className="text-[11px] text-gray-500 font-mono">
                            {rec.apl01.noPermohonan}
                          </p>
                        </button>
                      </td>
                      <td className="py-3 px-4 font-medium text-gray-800">
                        {rec.apl01.namaSkema}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-bold text-[10px] ${
                            rec.apl01.lanjutKeApl02
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : rec.apl01.statusVerifikasi === 'Diterima'
                                ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                : 'bg-amber-50 text-amber-800 border border-amber-200'
                          }`}
                        >
                          {rec.apl01.lanjutKeApl02
                            ? 'Lanjut APL-02'
                            : rec.apl01.statusVerifikasi}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-bold text-[10px] ${
                            rowStatus === 'Terverifikasi'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : rowStatus === 'Dikirim ke Asesor'
                                ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                : 'bg-gray-100 text-gray-600'
                          }`}
                        >
                          {rowStatus}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        {isAccepted ? (
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setPrintPreviewRecords([rec])}
                              className="p-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 transition-colors"
                              title="Pratinjau Cetak FR.APL.02"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleExportPdfArchive([rec])}
                              disabled={isExportingPdf}
                              className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] inline-flex items-center gap-1 shadow-xs transition-colors whitespace-nowrap disabled:opacity-50"
                              title={`Unduh ${buildApl02ArchiveFilename([rec])}`}
                            >
                              <Printer className="w-3.5 h-3.5" />
                              <span>Cetak APL.02</span>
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

      {/* Main Self-Assessment Form */}
      <form onSubmit={handleSubmitApl02} className="space-y-6">
        <div className="flex items-center justify-between bg-white px-5 py-3.5 rounded-2xl border border-gray-200 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-bold text-gray-800">
            <BookOpen className="w-4 h-4 text-[#0D6EFD]" />
            <span>Daftar Unit &amp; Elemen Kompetensi ({units.length} Unit)</span>
          </div>
          <button
            type="button"
            onClick={handleMarkAllKompeten}
            className="px-3.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-[11px] font-bold inline-flex items-center gap-1.5"
          >
            <CheckCheck className="w-3.5 h-3.5" /> Tandai Semua Kompeten (K)
          </button>
        </div>

        {units.map((unit, uIdx) => (
          <div
            key={unit.id}
            className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden"
          >
            <div className="px-5 py-3.5 bg-slate-50 border-b border-gray-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <span className="text-[11px] font-mono font-bold text-[#0D6EFD]">
                  Unit {uIdx + 1} · {unit.kodeUnit}
                </span>
                <h3 className="font-bold text-sm text-gray-900">{unit.judulUnit}</h3>
              </div>
              <span className="text-[11px] font-semibold text-gray-500">
                {unit.standarSkkni}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-white border-b border-gray-200 text-[11px] font-bold text-gray-600 uppercase">
                    <th className="py-2.5 px-4 w-16">No</th>
                    <th className="py-2.5 px-4">Elemen Kompetensi &amp; Kriteria Unjuk Kerja (KUK)</th>
                    <th className="py-2.5 px-4 w-36 text-center">Penilaian Mandiri</th>
                    <th className="py-2.5 px-4 w-64">Bukti yang Relevan (dari APL-01)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {(unit.elemenList || []).map((el, eIdx) => {
                    const current = assessments[el.id] || {
                      elemenId: el.id,
                      penilaian: '',
                      buktiRelevan: ''
                    };
                    return (
                      <tr key={el.id} className="hover:bg-blue-50/20">
                        <td className="py-3 px-4 font-mono font-bold text-gray-500 align-top">
                          {el.kodeElemen || eIdx + 1}
                        </td>
                        <td className="py-3 px-4 align-top space-y-1.5">
                          <p className="font-bold text-gray-900">
                            Dapatkah saya {el.namaElemen.toLowerCase()}?
                          </p>
                          {(el.kukList || []).length > 0 && (
                            <ul className="list-disc list-inside text-[11px] text-gray-600 space-y-0.5 pl-1">
                              {el.kukList.map((kuk) => (
                                <li key={kuk.id}>
                                  <span className="font-mono text-gray-500">{kuk.kodeKuk}</span>{' '}
                                  {kuk.deskripsi}
                                </li>
                              ))}
                            </ul>
                          )}
                        </td>
                        <td className="py-3 px-4 align-top text-center">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleSetAssessment(el.id, { penilaian: 'K' })}
                              className={`px-3 py-1.5 rounded-lg border font-bold text-xs transition-colors ${
                                current.penilaian === 'K'
                                  ? 'bg-emerald-600 text-white border-emerald-600'
                                  : 'bg-white text-gray-600 border-gray-300 hover:bg-emerald-50'
                              }`}
                            >
                              K
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSetAssessment(el.id, { penilaian: 'BK' })}
                              className={`px-3 py-1.5 rounded-lg border font-bold text-xs transition-colors ${
                                current.penilaian === 'BK'
                                  ? 'bg-rose-600 text-white border-rose-600'
                                  : 'bg-white text-gray-600 border-gray-300 hover:bg-rose-50'
                              }`}
                            >
                              BK
                            </button>
                          </div>
                        </td>
                        <td className="py-3 px-4 align-top space-y-1.5">
                          {evidenceOptions.length > 0 && (
                            <select
                              value={
                                evidenceOptions.includes(current.buktiRelevan)
                                  ? current.buktiRelevan
                                  : '__custom__'
                              }
                              onChange={(e) => {
                                if (e.target.value !== '__custom__') {
                                  handleSetAssessment(el.id, { buktiRelevan: e.target.value });
                                }
                              }}
                              className="w-full p-1.5 text-[11px] bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:border-[#0D6EFD]"
                            >
                              {evidenceOptions.map((opt) => (
                                <option key={opt} value={opt}>
                                  {opt}
                                </option>
                              ))}
                              <option value="__custom__">-- Tulis Bukti Lainnya --</option>
                            </select>
                          )}
                          <input
                            type="text"
                            value={current.buktiRelevan}
                            onChange={(e) =>
                              handleSetAssessment(el.id, { buktiRelevan: e.target.value })
                            }
                            placeholder="Nama dokumen bukti relevan..."
                            className="w-full p-1.5 text-[11px] bg-white border border-gray-300 rounded-lg focus:outline-none focus:border-[#0D6EFD]"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ))}

        {/* Signature & Submit */}
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 space-y-5">
          <div className="flex items-center gap-2 border-b border-gray-100 pb-3">
            <ShieldCheck className="w-5 h-5 text-[#0D6EFD]" />
            <h3 className="font-bold text-sm text-gray-900">
              Pengesahan Asesmen Mandiri (FR.APL.02)
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
            <SignaturePad
              initialValue={tandaTangan}
              onSave={(url) => setTandaTangan(url)}
              label="Tanda Tangan Pemohon (Asesi)"
            />

            <div className="p-4 bg-slate-50 border border-gray-200 rounded-xl text-xs space-y-2">
              <p className="font-bold text-gray-900 flex items-center gap-1.5">
                <FileCheck className="w-4 h-4 text-emerald-600" />
                Ringkasan Asesmen Mandiri
              </p>
              <p className="text-gray-600">
                Total Elemen Dinilai:{' '}
                <strong className="text-gray-900 tabular-nums">
                  {completedCount} / {allElemenIds.length}
                </strong>
              </p>
              <p className="text-gray-600">
                Asesor Penguji:{' '}
                <strong className="text-gray-900">
                  {activeApl01?.direviewOlehAsesor || activeApl01?.asesorTujuanNama || '-'}
                </strong>
              </p>
              <p className="text-[11px] text-gray-500">
                Setelah dikirim, Asesor akan meninjau kecukupan bukti asesmen mandiri Anda untuk menentukan kesiapan uji kompetensi.
              </p>
            </div>
          </div>

          <div className="flex justify-end pt-3 border-t border-gray-100">
            <button
              type="submit"
              className="px-6 py-2.5 rounded-xl bg-[#0D6EFD] hover:bg-blue-700 text-white font-bold text-xs shadow-md inline-flex items-center gap-2"
            >
              <Send className="w-4 h-4" />
              {isAsesiRole
                ? 'Simpan & Kirim APL-02 ke Asesor'
                : 'Simpan & Verifikasi APL-02'}
            </button>
          </div>
        </div>
      </form>

      {/* PRINT PREVIEW MODAL ARSIP FR.APL.02 MULTI-HALAMAN */}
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
                  Pratinjau Cetak Arsip Multi-Halaman FR.APL.02
                </p>
                <p className="text-xs font-mono text-gray-600 truncate">
                  {buildApl02ArchiveFilename(printPreviewRecords)} · {printPreviewRecords.length} Pemohon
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
                  <span>{isExportingPdf ? 'Mengekspor PDF...' : 'Cetak APL.02'}</span>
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

            {/* Print Preview Pages — Format Resmi FR.APL.02 */}
            <div className="p-4 sm:p-6 overflow-y-auto space-y-8 text-xs">
              {printPreviewRecords.map((rec, rIdx) => {
                const { apl01, apl02 } = rec;
                const skemaObj =
                  skemaList.find((s) => s.id === (apl02?.skemaId || apl01.skemaId)) ||
                  skemaList.find(
                    (s) =>
                      s.namaSkema.toLowerCase() ===
                      (apl02?.namaSkema || apl01.namaSkema).toLowerCase()
                  ) ||
                  skemaList[0];
                const recUnits = skemaObj?.unitKompetensiList || [];
                const recAssessments = apl02?.assessments || {};
                const isVerifiedOrSubmitted =
                  apl02?.status === 'Terverifikasi' ||
                  apl02?.status === 'Dikirim ke Asesor' ||
                  apl01.lanjutKeApl02 === true;
                const asesorSig = apl01.tandaTanganAsesor || apl02?.tandaTanganAsesi || apl01.tandaTanganAsesi;

                return (
                  <div
                    key={apl01.id}
                    className="bg-white border border-gray-400 shadow-sm p-6 sm:p-8 text-black space-y-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-bold text-sm">FR. APL-02. ASESMEN MANDIRI</p>
                      <p className="text-[11px] text-gray-700">
                        {printPreviewRecords.length > 1 ? `(${rIdx + 1}/${printPreviewRecords.length}) ` : ''}
                        Pemohon: <strong>{apl02?.namaAsesi || apl01.namaLengkap}</strong> ({apl01.npmNik})
                      </p>
                    </div>

                    {recUnits.map((unit, uIdx) => (
                      <div key={unit.id} className="space-y-2">
                        {/* Unit Header Box */}
                        <table className="w-full border-collapse border-2 border-black text-[11px]">
                          <tbody>
                            <tr>
                              <td rowSpan={2} className="border border-black p-2 w-[30%] align-middle">
                                Skema Sertifikasi<br />(KKNI/Okupasi/Klaster)
                              </td>
                              <td className="border border-black p-1.5 w-[13%]">Judul</td>
                              <td className="border border-black p-1.5 w-[4%] text-center">:</td>
                              <td className="border border-black p-1.5 font-semibold">{unit.judulUnit}</td>
                            </tr>
                            <tr>
                              <td className="border border-black p-1.5">Nomor</td>
                              <td className="border border-black p-1.5 text-center">:</td>
                              <td className="border border-black p-1.5 font-mono">{unit.kodeUnit}</td>
                            </tr>
                          </tbody>
                        </table>

                        {/* Panduan only before Unit 1 */}
                        {uIdx === 0 && (
                          <table className="w-full border-collapse border border-black text-[11px]">
                            <thead>
                              <tr>
                                <th className="border border-black p-1.5 text-left font-bold">
                                  PANDUAN ASESMEN MANDIRI
                                </th>
                              </tr>
                            </thead>
                            <tbody>
                              <tr>
                        <td className="border border-black p-3 align-top text-sm leading-relaxed">
  <p className="font-bold mb-2">Instruksi:</p>
  <ul className="list-disc pl-5 space-y-1">
    <li>
      Baca setiap pertanyaan pada kolom sebelah kiri dengan saksama.
    </li>
    <li>
      Beri tanda centang (✓) pada kotak yang tersedia apabila Anda yakin
      dapat melakukan tugas yang dijelaskan.
    </li>
    <li>
      Isi kolom sebelah kanan dengan mencantumkan bukti yang Anda miliki
      untuk menunjukkan bahwa Anda mampu melaksanakan tugas-tugas tersebut.
    </li>
  </ul>
</td>
                              </tr>
                            </tbody>
                          </table>
                        )}

                        {/* Elemen & KUK Grid */}
                        <table className="w-full border-collapse border border-black text-[11px]">
                          <thead>
                            <tr>
                              <th className="border border-black p-1.5 text-left">
                                Apakah saya dapat ?
                              </th>
                              <th className="border border-black p-1.5 text-center w-10">K</th>
                              <th className="border border-black p-1.5 text-center w-10">BK</th>
                              <th className="border border-black p-1.5 text-left w-52">Bukti</th>
                            </tr>
                          </thead>
                          <tbody>
                            {(unit.elemenList || []).map((el, eIdx) => {
                              const assess = recAssessments[el.id];
                              return (
                                <tr key={el.id}>
                                  <td className="border border-black p-2 align-top space-y-1">
                                    <p className="font-semibold">
                                      {eIdx + 1}. Elemen : {el.namaElemen}
                                    </p>
                                    {(el.kukList || []).map((kuk, kIdx) => (
                                      <p key={kuk.id} className="pl-4 text-[10.5px]">
                                        {kuk.kodeKuk || `${eIdx + 1}.${kIdx + 1}`} {kuk.deskripsi}
                                      </p>
                                    ))}
                                  </td>
                                  <td className="border border-black p-2 text-center align-top">
                                    <span className="inline-flex items-center justify-center w-3.5 h-3.5 border border-black text-[10px]">
                                      {assess?.penilaian === 'K' ? '✓' : ''}
                                    </span>
                                  </td>
                                  <td className="border border-black p-2 text-center align-top">
                                    <span className="inline-flex items-center justify-center w-3.5 h-3.5 border border-black text-[10px]">
                                      {assess?.penilaian === 'BK' ? '✓' : ''}
                                    </span>
                                  </td>
                                  <td className="border border-black p-2 align-top text-[10.5px]">
                                    {assess?.buktiRelevan || ''}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    ))}

                    {/* Ditinjau oleh Pelatih / Asesor */}
                    <div className="space-y-1.5 pt-2">
                      <table className="w-full border-collapse border border-black text-[11px]">
                        <thead>
                          <tr>
                            <th colSpan={3} className="border border-black p-1.5 text-left font-bold">
                              Ditinjau oleh Pelatih / Asesor
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr>
                            <td className="border border-black p-2 align-top w-[26%]">
                              <p className="font-bold">1. Nama Pelatih /Asesor:</p>
                              <p className="mt-2">
                                {apl02?.asesorNama ||
                                  apl01.direviewOlehAsesor ||
                                  apl01.asesorTujuanNama ||
                                  '-'}
                              </p>
                            </td>
                            <td className="border border-black p-2 align-top w-[46%] space-y-1.5">
                              <p className="font-bold">Rekomendasi:</p>
                              <p>
                                Asesmen{' '}
                                <span
                                  className={
                                    apl01.rekomendasiAsesor === 'Tidak Memenuhi Syarat'
                                      ? 'line-through'
                                      : ''
                                  }
                                >
                                  dapat
                                </span>
                                /
                                <span className={isVerifiedOrSubmitted ? 'line-through' : ''}>
                                  tidak dapat
                                </span>{' '}
                                dilanjutkan *)
                              </p>
                              <p className="font-bold pt-1">Asesmen dilanjutkan melalui :</p>
                              <p className="flex items-center gap-1.5 font-semibold text-[10.5px]">
                                <span className="inline-flex items-center justify-center w-3 h-3 border border-black text-[9px]">
                                  {isVerifiedOrSubmitted ? '✓' : ''}
                                </span>
                                <span>Uji Kompetensi praktek , uji tulis/uji Lisan *)</span>
                              </p>
                              <p className="flex items-center gap-1.5 font-semibold text-[10.5px]">
                                <span className="inline-flex items-center justify-center w-3 h-3 border border-black text-[9px]">
                                  {isVerifiedOrSubmitted ? '✓' : ''}
                                </span>
                                <span>Verifikasi Portofolio dan wawancara</span>
                              </p>
                            </td>
                            <td className="border border-black p-2 align-top w-[28%] text-center">
                              <p className="font-bold text-left">Tanda Tangan dan Tanggal:</p>
                              {asesorSig && (
                                <img
                                  src={asesorSig}
                                  alt="Tanda tangan"
                                  referrerPolicy="no-referrer"
                                  className="h-10 mx-auto my-1.5 object-contain"
                                />
                              )}
                              <p className="text-[10px]">
                                {apl02?.tanggalSubmit || apl01.tanggalReviewAsesor || ''}
                              </p>
                            </td>
                          </tr>
                        </tbody>
                      </table>
                      <p className="text-[10px] italic text-gray-700">
                        Diadaptasi dari templat yang disediakan di Departemen Pendidikan dan Pelatihan, Australia. Merancang instrumen asesmen dalam VET. 2008
                      </p>
                    </div>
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
