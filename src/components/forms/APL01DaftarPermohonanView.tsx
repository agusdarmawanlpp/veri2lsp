import React, { useMemo, useState } from 'react';
import {
  FileCheck,
  Search,
  CheckCircle2,
  Clock,
  AlertCircle,
  Send,
  Eye,
  FileText,
  X,
  UserCheck,
  ShieldCheck,
  ArrowRight,
  RotateCcw,
  CheckCheck,
  XCircle,
  Printer,
  Download,
  CheckSquare,
  Square,
  Trash2
} from 'lucide-react';
import {
  APL01Data,
  APL01DocValidationItem,
  APL01MainDocKey,
  Asesor,
  DocValidationStatus,
  SkemaSertifikasi,
  User
} from '../../types';
import {
  APL01_MAIN_DOC_DEFS,
  findMatchingAsesorForSkema
} from '../../utils/apl01Storage';
import {
  buildApl01ArchiveFilename,
  exportApl01ArchivePdf
} from '../../utils/apl01PdfExport';
import { SweetAlert } from '../common/SweetAlert';
import { getSkemasForRole } from '../../utils/skemaAccess';
import type { AsesorSkemaRelation } from '../../types';

interface APL01DaftarPermohonanViewProps {
  submissions: APL01Data[];
  skemaList: SkemaSertifikasi[];
  asesorList: Asesor[];
  asesorSkemaList?: AsesorSkemaRelation[];
  currentUser?: User | null;
  onSaveValidation: (updated: APL01Data) => void;
  onDeleteSubmission?: (id: string) => void;
}

type StatusFilter =
  | 'all'
  | 'pending'
  | 'forwarded'
  | 'verified_not_forwarded'
  | 'rejected';

interface PreviewDocState {
  fileName: string;
  dataUrl?: string;
  fileType?: string;
  fileSize?: number;
  label?: string;
}

const formatBytes = (bytes?: number): string => {
  if (!bytes || bytes <= 0) return '-';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const getUploadedCount = (item: APL01Data): number =>
  APL01_MAIN_DOC_DEFS.filter((d) => Boolean(item.fileUrls?.[d.key])).length;

const getDocValidationSummary = (item: APL01Data) => {
  let valid = 0;
  let revisi = 0;
  let unchecked = 0;
  let uploaded = 0;

  APL01_MAIN_DOC_DEFS.forEach((def) => {
    if (item.fileUrls?.[def.key]) {
      uploaded += 1;
      const st = item.validasiDokumen?.[def.key]?.status || 'Belum Diperiksa';
      if (st === 'Valid') valid += 1;
      else if (st === 'Perlu Revisi') revisi += 1;
      else unchecked += 1;
    }
  });

  (item.dokumenTambahan || []).forEach((extra) => {
    uploaded += 1;
    const st = item.validasiDokumenTambahan?.[extra.id]?.status || 'Belum Diperiksa';
    if (st === 'Valid') valid += 1;
    else if (st === 'Perlu Revisi') revisi += 1;
    else unchecked += 1;
  });

  return { valid, revisi, unchecked, uploaded };
};

export const APL01DaftarPermohonanView: React.FC<APL01DaftarPermohonanViewProps> = ({
  submissions,
  skemaList,
  asesorList,
  asesorSkemaList = [],
  currentUser,
  onSaveValidation,
  onDeleteSubmission
}) => {
  const scopedSkemaList = useMemo(
    () => getSkemasForRole(skemaList, currentUser, asesorList, asesorSkemaList),
    [skemaList, currentUser, asesorList, asesorSkemaList]
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [skemaFilter, setSkemaFilter] = useState<string>('all');

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draftRecord, setDraftRecord] = useState<APL01Data | null>(null);
  const [formError, setFormError] = useState<string>('');
  const [previewDoc, setPreviewDoc] = useState<PreviewDocState | null>(null);

  const [selectedArchiveIds, setSelectedArchiveIds] = useState<string[]>([]);
  const [lastSavedRecord, setLastSavedRecord] = useState<APL01Data | null>(null);
  const [hasSavedInSession, setHasSavedInSession] = useState(false);
  const [printPreviewItems, setPrintPreviewItems] = useState<APL01Data[] | null>(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  const [alertState, setAlertState] = useState<{
    isOpen: boolean;
    type: 'success' | 'warning' | 'error' | 'info';
    title: string;
    message: string;
  }>({
    isOpen: false,
    type: 'success',
    title: '',
    message: ''
  });

  const stats = useMemo(() => {
    const total = submissions.length;
    const pending = submissions.filter((s) => s.statusVerifikasi === 'Pending').length;
    const forwarded = submissions.filter(
      (s) => s.statusVerifikasi === 'Diterima' && s.diteruskanKeAsesor
    ).length;
    const rejected = submissions.filter((s) => s.statusVerifikasi === 'Ditolak').length;
    return { total, pending, forwarded, rejected };
  }, [submissions]);

  const filteredSubmissions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return submissions.filter((item) => {
      if (statusFilter === 'pending' && item.statusVerifikasi !== 'Pending') return false;
      if (
        statusFilter === 'forwarded' &&
        !(item.statusVerifikasi === 'Diterima' && item.diteruskanKeAsesor)
      ) {
        return false;
      }
      if (
        statusFilter === 'verified_not_forwarded' &&
        !(item.statusVerifikasi === 'Diterima' && !item.diteruskanKeAsesor)
      ) {
        return false;
      }
      if (statusFilter === 'rejected' && item.statusVerifikasi !== 'Ditolak') return false;

      if (skemaFilter !== 'all' && item.skemaId !== skemaFilter && item.namaSkema !== skemaFilter) {
        return false;
      }

      if (q) {
        const hay = `${item.noPermohonan} ${item.namaLengkap} ${item.npmNik} ${item.namaSkema} ${item.asesorTujuanNama || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [submissions, searchQuery, statusFilter, skemaFilter]);

  const acceptedSubmissions = useMemo(
    () => submissions.filter((s) => s.statusVerifikasi === 'Diterima'),
    [submissions]
  );

  const bulkTargetItems = useMemo(() => {
    if (selectedArchiveIds.length > 0) {
      return submissions.filter((s) => selectedArchiveIds.includes(s.id));
    }
    if (acceptedSubmissions.length > 0) {
      return acceptedSubmissions;
    }
    return lastSavedRecord ? [lastSavedRecord] : [];
  }, [selectedArchiveIds, submissions, acceptedSubmissions, lastSavedRecord]);

  const allFilteredSelected =
    filteredSubmissions.length > 0 &&
    filteredSubmissions.every((item) => selectedArchiveIds.includes(item.id));

  const toggleSelectArchiveItem = (id: string) => {
    setSelectedArchiveIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAllFiltered = () => {
    if (allFilteredSelected) {
      const filteredSet = new Set(filteredSubmissions.map((f) => f.id));
      setSelectedArchiveIds((prev) => prev.filter((id) => !filteredSet.has(id)));
    } else {
      const merged = new Set([
        ...selectedArchiveIds,
        ...filteredSubmissions.map((f) => f.id)
      ]);
      setSelectedArchiveIds(Array.from(merged));
    }
  };

  const handleExportPdfArchive = async (targetItems: APL01Data[]) => {
    if (targetItems.length === 0 || isExportingPdf) return;
    setIsExportingPdf(true);
    try {
      const exportedFilename = await exportApl01ArchivePdf(
        targetItems,
        skemaList,
        asesorList,
        currentUser?.name || 'Administrator LSP'
      );
      setAlertState({
        isOpen: true,
        type: 'success',
        title: 'Arsip PDF FR.APL.01 Berhasil Diunduh',
        message: `File ${exportedFilename} (${targetItems.length} pemohon, multi-halaman lengkap) telah diekspor dan diunduh.`
      });
    } catch (err) {
      setAlertState({
        isOpen: true,
        type: 'error',
        title: 'Gagal Mengekspor PDF',
        message:
          err instanceof Error
            ? err.message
            : 'Terjadi kesalahan saat membuat file arsip PDF FR.APL.01.'
      });
    } finally {
      setIsExportingPdf(false);
    }
  };

  const openReviewModal = (item: APL01Data) => {
    const suggestedAsesor =
      asesorList.find(
        (a) => a.id === item.asesorTujuanId || a.nama === item.asesorTujuanNama
      ) || findMatchingAsesorForSkema(item.skemaId, item.namaSkema, asesorList, skemaList);

    const initializedMainValidations: Partial<
      Record<APL01MainDocKey, APL01DocValidationItem>
    > = { ...(item.validasiDokumen || {}) };

    APL01_MAIN_DOC_DEFS.forEach(({ key }) => {
      if (item.fileUrls?.[key] && !initializedMainValidations[key]) {
        initializedMainValidations[key] = {
          status: item.statusVerifikasi === 'Diterima' ? 'Valid' : 'Belum Diperiksa'
        };
      }
    });

    const initializedExtraValidations: Record<string, APL01DocValidationItem> = {
      ...(item.validasiDokumenTambahan || {})
    };
    (item.dokumenTambahan || []).forEach((doc) => {
      if (!initializedExtraValidations[doc.id]) {
        initializedExtraValidations[doc.id] = {
          status: item.statusVerifikasi === 'Diterima' ? 'Valid' : 'Belum Diperiksa'
        };
      }
    });

    setDraftRecord({
      ...item,
      validasiDokumen: initializedMainValidations,
      validasiDokumenTambahan: initializedExtraValidations,
      asesorTujuanId: item.asesorTujuanId || suggestedAsesor?.id || '',
      asesorTujuanNama: item.asesorTujuanNama || suggestedAsesor?.nama || ''
    });
    setSelectedId(item.id);
    setFormError('');
  };

  const closeReviewModal = () => {
    setSelectedId(null);
    setDraftRecord(null);
    setFormError('');
  };

  const updateMainDocValidation = (
    key: APL01MainDocKey,
    patch: Partial<APL01DocValidationItem>
  ) => {
    setDraftRecord((prev) => {
      if (!prev) return prev;
      const current = prev.validasiDokumen?.[key] || { status: 'Belum Diperiksa' };
      return {
        ...prev,
        validasiDokumen: {
          ...(prev.validasiDokumen || {}),
          [key]: { ...current, ...patch }
        }
      };
    });
    setFormError('');
  };

  const updateExtraDocValidation = (
    docId: string,
    patch: Partial<APL01DocValidationItem>
  ) => {
    setDraftRecord((prev) => {
      if (!prev) return prev;
      const current = prev.validasiDokumenTambahan?.[docId] || { status: 'Belum Diperiksa' };
      return {
        ...prev,
        validasiDokumenTambahan: {
          ...(prev.validasiDokumenTambahan || {}),
          [docId]: { ...current, ...patch }
        }
      };
    });
    setFormError('');
  };

  const handleMarkAllUploadedValid = () => {
    if (!draftRecord) return;
    const nextMain: Partial<Record<APL01MainDocKey, APL01DocValidationItem>> = {
      ...(draftRecord.validasiDokumen || {})
    };
    APL01_MAIN_DOC_DEFS.forEach(({ key }) => {
      if (draftRecord.fileUrls?.[key]) {
        nextMain[key] = {
          status: 'Valid',
          catatan: nextMain[key]?.catatan || ''
        };
      }
    });

    const nextExtra: Record<string, APL01DocValidationItem> = {
      ...(draftRecord.validasiDokumenTambahan || {})
    };
    (draftRecord.dokumenTambahan || []).forEach((doc) => {
      nextExtra[doc.id] = {
        status: 'Valid',
        catatan: nextExtra[doc.id]?.catatan || ''
      };
    });

    setDraftRecord({
      ...draftRecord,
      validasiDokumen: nextMain,
      validasiDokumenTambahan: nextExtra
    });
    setFormError('');
  };

  const handleBuildRevisionSummaryNote = () => {
    if (!draftRecord) return;
    const notes: string[] = [];
    APL01_MAIN_DOC_DEFS.forEach(({ key, shortLabel }) => {
      const val = draftRecord.validasiDokumen?.[key];
      if (!draftRecord.fileUrls?.[key]) {
        if (APL01_MAIN_DOC_DEFS.find((d) => d.key === key)?.required) {
          notes.push(`${shortLabel}: belum diunggah`);
        }
      } else if (val?.status === 'Perlu Revisi') {
        notes.push(`${shortLabel}: ${val.catatan?.trim() || 'perlu perbaikan / unggah ulang'}`);
      }
    });
    (draftRecord.dokumenTambahan || []).forEach((doc) => {
      const val = draftRecord.validasiDokumenTambahan?.[doc.id];
      if (val?.status === 'Perlu Revisi') {
        notes.push(`${doc.judul}: ${val.catatan?.trim() || 'perlu perbaikan'}`);
      }
    });

    const summary =
      notes.length > 0
        ? `Mohon lengkapi/perbaiki dokumen berikut: ${notes.join('; ')}.`
        : 'Dokumen bukti belum memenuhi syarat. Mohon periksa kembali kelengkapan berkas APL-01.';

    setDraftRecord({
      ...draftRecord,
      catatanVerifikator: summary
    });
  };

  const handleSelectAsesor = (asesorId: string) => {
    const found = asesorList.find((a) => a.id === asesorId);
    setDraftRecord((prev) =>
      prev
        ? {
            ...prev,
            asesorTujuanId: found?.id || '',
            asesorTujuanNama: found?.nama || ''
          }
        : prev
    );
    setFormError('');
  };

  const handleCommitDecision = (decision: 'forward' | 'reject' | 'draft') => {
    if (!draftRecord) return;
    const today = new Date().toISOString().slice(0, 10);
    const adminName = currentUser?.name || 'Administrator LSP';

    const missingRequired = APL01_MAIN_DOC_DEFS.filter(
      (def) => def.required && !draftRecord.fileUrls?.[def.key]
    );
    const hasRevisionMain = APL01_MAIN_DOC_DEFS.some(
      (def) =>
        draftRecord.fileUrls?.[def.key] &&
        draftRecord.validasiDokumen?.[def.key]?.status === 'Perlu Revisi'
    );
    const hasRevisionExtra = (draftRecord.dokumenTambahan || []).some(
      (doc) => draftRecord.validasiDokumenTambahan?.[doc.id]?.status === 'Perlu Revisi'
    );

    if (decision === 'forward') {
      if (missingRequired.length > 0) {
        setFormError(
          `Dokumen wajib belum lengkap (${missingRequired.map((m) => m.shortLabel).join(', ')}). Gunakan "Tolak / Minta Revisi" agar Asesi melengkapi berkas terlebih dahulu.`
        );
        return;
      }
      if (hasRevisionMain || hasRevisionExtra) {
        setFormError(
          'Masih ada dokumen bukti yang berstatus "Perlu Revisi". Ubah status dokumen menjadi Valid atau pilih "Tolak / Minta Revisi".'
        );
        return;
      }
      if (!draftRecord.asesorTujuanNama) {
        setFormError(
          'Pilih Asesor Penguji tujuan terlebih dahulu sebelum meneruskan permohonan APL-01.'
        );
        return;
      }

      // Ensure all uploaded docs are marked Valid when Admin forwards
      const finalizedMain: Partial<Record<APL01MainDocKey, APL01DocValidationItem>> = {
        ...(draftRecord.validasiDokumen || {})
      };
      APL01_MAIN_DOC_DEFS.forEach(({ key }) => {
        if (draftRecord.fileUrls?.[key]) {
          finalizedMain[key] = {
            ...finalizedMain[key],
            status: 'Valid'
          };
        }
      });

      const finalizedExtra: Record<string, APL01DocValidationItem> = {
        ...(draftRecord.validasiDokumenTambahan || {})
      };
      (draftRecord.dokumenTambahan || []).forEach((doc) => {
        finalizedExtra[doc.id] = {
          ...finalizedExtra[doc.id],
          status: 'Valid'
        };
      });

      const updated: APL01Data = {
        ...draftRecord,
        validasiDokumen: finalizedMain,
        validasiDokumenTambahan: finalizedExtra,
        statusVerifikasi: 'Diterima',
        diteruskanKeAsesor: true,
        tanggalValidasiAdmin: today,
        tanggalDiteruskan: today,
        validatedBy: adminName,
        rekomendasiAsesor:
          draftRecord.rekomendasiAsesor === 'Diterima / Lanjut ke APL-02'
            ? 'Diterima / Lanjut ke APL-02'
            : 'Menunggu Review',
        lanjutKeApl02: draftRecord.rekomendasiAsesor === 'Diterima / Lanjut ke APL-02',
        catatanVerifikator:
          draftRecord.catatanVerifikator?.trim() ||
          `Dokumen bukti APL-01 dinyatakan valid oleh Admin dan diteruskan ke Asesor ${draftRecord.asesorTujuanNama}.`
      };

      onSaveValidation(updated);
      setHasSavedInSession(true);
      setLastSavedRecord(updated);
      setSelectedArchiveIds((prev) =>
        prev.includes(updated.id) ? prev : [updated.id, ...prev]
      );
      closeReviewModal();
      setAlertState({
        isOpen: true,
        type: 'success',
        title: 'Validasi Sah & Diteruskan ke Asesor',
        message: `Permohonan ${updated.namaLengkap} (${updated.noPermohonan}) telah divalidasi dan diteruskan kepada Asesor ${updated.asesorTujuanNama}. Tombol Cetak APL.01 siap digunakan untuk mengunduh arsip PDF.`
      });
      return;
    }

    if (decision === 'reject') {
      const updated: APL01Data = {
        ...draftRecord,
        statusVerifikasi: 'Ditolak',
        diteruskanKeAsesor: false,
        rekomendasiAsesor: undefined,
        lanjutKeApl02: false,
        tanggalValidasiAdmin: today,
        tanggalDiteruskan: undefined,
        validatedBy: adminName,
        catatanVerifikator:
          draftRecord.catatanVerifikator?.trim() ||
          'Terdapat dokumen bukti yang perlu diperbaiki. Silakan unggah ulang pada menu APL 01 (Permohonan).'
      };
      onSaveValidation(updated);
      setHasSavedInSession(true);
      setLastSavedRecord(updated);
      closeReviewModal();
      setAlertState({
        isOpen: true,
        type: 'warning',
        title: 'Permohonan Dikembalikan untuk Revisi',
        message: `Catatan revisi untuk ${updated.namaLengkap} telah disimpan dan dikirimkan ke portal Asesi.`
      });
      return;
    }

    // Save draft validation
    const updated: APL01Data = {
      ...draftRecord,
      statusVerifikasi: 'Pending',
      diteruskanKeAsesor: false,
      tanggalValidasiAdmin: today,
      validatedBy: adminName
    };
    onSaveValidation(updated);
    setHasSavedInSession(true);
    setLastSavedRecord(updated);
    closeReviewModal();
    setAlertState({
      isOpen: true,
      type: 'info',
      title: 'Progress Validasi Tersimpan',
      message: `Hasil pemeriksaan sementara untuk ${updated.namaLengkap} berhasil disimpan.`
    });
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Header & Workflow Banner */}
      <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200 text-[#0D6EFD] text-[11px] font-bold">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Validasi Admin LSP — Pra-Asesmen APL-01</span>
          </div>
          <h2 className="text-xl font-extrabold text-gray-900 tracking-tight">
            APL 01 — Daftar Permohonan &amp; Validasi Dokumen Bukti
          </h2>
          <p className="text-xs text-gray-600 max-w-3xl">
            Periksa keabsahan dokumen bukti persyaratan yang diunggah Asesi (KTP/KTM, Transkrip/Ijazah, Pas Foto, Sertifikat Pelatihan, Portofolio, &amp; Dokumen Tambahan) sebelum meneruskan permohonan ke Asesor Penguji.
          </p>
        </div>

        <div className="flex flex-col sm:items-end gap-2.5 shrink-0">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold bg-slate-50 border border-gray-200 px-3.5 py-2 rounded-xl">
            <span className="px-2 py-0.5 rounded-md bg-white border border-gray-200 text-gray-700">
              1. Unggahan Asesi
            </span>
            <ArrowRight className="w-3.5 h-3.5 text-gray-400" />
            <span className="px-2 py-0.5 rounded-md bg-blue-600 text-white">
              2. Validasi Admin
            </span>
            <ArrowRight className="w-3.5 h-3.5 text-gray-400" />
            <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700">
              3. Teruskan ke Asesor
            </span>
          </div>

          {(hasSavedInSession || bulkTargetItems.length > 0) && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setPrintPreviewItems(bulkTargetItems)}
                disabled={bulkTargetItems.length === 0}
                className="px-3.5 py-2 text-xs font-bold text-gray-700 bg-slate-100 hover:bg-slate-200 border border-gray-300 rounded-xl inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
              >
                <Eye className="w-3.5 h-3.5 text-[#0D6EFD]" />
                <span>Pratinjau Cetak ({bulkTargetItems.length})</span>
              </button>

              <button
                type="button"
                onClick={() => handleExportPdfArchive(bulkTargetItems)}
                disabled={bulkTargetItems.length === 0 || isExportingPdf}
                className="px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-sm inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 whitespace-nowrap"
              >
                <Printer className="w-4 h-4" />
                <span>
                  {isExportingPdf
                    ? 'Mengekspor PDF...'
                    : selectedArchiveIds.length > 0
                      ? `Cetak APL.01 (${selectedArchiveIds.length} Terpilih)`
                      : `Cetak APL.01 (${bulkTargetItems.length} Diterima)`}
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
                Data Validasi Tersimpan — Arsip PDF FR.APL.01 Siap Dicetak
              </p>
              <p className="text-[11px] text-emerald-800">
                Pembaruan untuk <strong>{lastSavedRecord.namaLengkap}</strong> ({lastSavedRecord.noPermohonan}) telah disimpan. Unduh arsip PDF multi-halaman berformat{' '}
                <code className="bg-white/80 px-1.5 py-0.5 rounded border border-emerald-200 font-mono text-[10px]">
                  {buildApl01ArchiveFilename([lastSavedRecord])}
                </code>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setPrintPreviewItems([lastSavedRecord])}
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
              <span>Cetak APL.01</span>
            </button>
          </div>
        </div>
      )}

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => setStatusFilter('all')}
          className={`text-left bg-white p-4 rounded-2xl border transition-all shadow-sm ${
            statusFilter === 'all'
              ? 'border-[#0D6EFD] ring-2 ring-blue-100'
              : 'border-gray-200 hover:border-blue-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">
              Total Permohonan
            </span>
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-[#0D6EFD] flex items-center justify-center">
              <FileCheck className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-gray-900 mt-2 tabular-nums">
            {stats.total}
          </p>
          <p className="text-[11px] text-gray-500 mt-0.5">Seluruh berkas APL-01 masuk</p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('pending')}
          className={`text-left bg-white p-4 rounded-2xl border transition-all shadow-sm ${
            statusFilter === 'pending'
              ? 'border-amber-500 ring-2 ring-amber-100'
              : 'border-gray-200 hover:border-amber-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">
              Menunggu Validasi
            </span>
            <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-amber-700 mt-2 tabular-nums">
            {stats.pending}
          </p>
          <p className="text-[11px] text-gray-500 mt-0.5">Perlu diperiksa dokumen bukti</p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('forwarded')}
          className={`text-left bg-white p-4 rounded-2xl border transition-all shadow-sm ${
            statusFilter === 'forwarded'
              ? 'border-emerald-600 ring-2 ring-emerald-100'
              : 'border-gray-200 hover:border-emerald-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">
              Diteruskan ke Asesor
            </span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <UserCheck className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-emerald-700 mt-2 tabular-nums">
            {stats.forwarded}
          </p>
          <p className="text-[11px] text-gray-500 mt-0.5">Dokumen sah &amp; siap asesmen</p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('rejected')}
          className={`text-left bg-white p-4 rounded-2xl border transition-all shadow-sm ${
            statusFilter === 'rejected'
              ? 'border-rose-500 ring-2 ring-rose-100'
              : 'border-gray-200 hover:border-rose-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">
              Perlu Revisi / Ditolak
            </span>
            <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
              <AlertCircle className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-rose-700 mt-2 tabular-nums">
            {stats.rejected}
          </p>
          <p className="text-[11px] text-gray-500 mt-0.5">Dikembalikan ke Asesi</p>
        </button>
      </div>

      {/* Filter Toolbar & Table */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-gray-100 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama asesi, NPM/NIK, nomor permohonan, skema..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:border-[#0D6EFD] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
              className="px-3 py-2 text-xs bg-gray-50 border border-gray-200 rounded-xl font-semibold text-gray-700 focus:outline-none focus:border-[#0D6EFD]"
            >
              <option value="all">Semua Status Validasi</option>
              <option value="pending">Menunggu Validasi Admin</option>
              <option value="forwarded">Sudah Diteruskan ke Asesor</option>
              <option value="verified_not_forwarded">Valid (Belum Diteruskan)</option>
              <option value="rejected">Perlu Revisi / Ditolak</option>
            </select>

            <select
              value={skemaFilter}
              onChange={(e) => setSkemaFilter(e.target.value)}
              className="px-3 py-2 text-xs bg-gray-50 border border-gray-200 rounded-xl font-semibold text-gray-700 focus:outline-none focus:border-[#0D6EFD] max-w-[240px]"
            >
              <option value="all">Semua Skema Sertifikasi</option>
              {scopedSkemaList.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.namaSkema}
                </option>
              ))}
            </select>

            {(searchQuery || statusFilter !== 'all' || skemaFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('all');
                  setSkemaFilter('all');
                }}
                className="px-3 py-2 text-xs font-semibold text-gray-600 hover:text-gray-900 bg-gray-100 hover:bg-gray-200 rounded-xl flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs min-w-[980px]">
            <thead>
              <tr className="bg-slate-50 border-b border-gray-200 text-[11px] font-bold text-gray-600 uppercase">
                <th className="py-3 px-3 w-10 text-center">
                  <button
                    type="button"
                    onClick={toggleSelectAllFiltered}
                    className="inline-flex items-center justify-center text-gray-500 hover:text-[#0D6EFD]"
                    title="Pilih Semua untuk Pengarsipan Massal PDF"
                  >
                    {allFilteredSelected ? (
                      <CheckSquare className="w-4 h-4 text-[#0D6EFD]" />
                    ) : (
                      <Square className="w-4 h-4" />
                    )}
                  </button>
                </th>
                <th className="py-3 px-4">No. Permohonan &amp; Tgl</th>
                <th className="py-3 px-4">Pemohon (Asesi)</th>
                <th className="py-3 px-4">Skema Sertifikasi</th>
                <th className="py-3 px-4">Kelengkapan Bukti</th>
                <th className="py-3 px-4">Status Validasi Admin</th>
                <th className="py-3 px-4">Penerusan ke Asesor</th>
                <th className="py-3 px-4 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredSubmissions.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-gray-500">
                    Tidak ada permohonan APL-01 yang sesuai dengan filter pencarian.
                  </td>
                </tr>
              ) : (
                filteredSubmissions.map((item) => {
                  const mainCount = getUploadedCount(item);
                  const extraCount = (item.dokumenTambahan || []).length;
                  const docSummary = getDocValidationSummary(item);
                  const isRowSelected = selectedArchiveIds.includes(item.id);

                  return (
                    <tr
                      key={item.id}
                      className={`hover:bg-blue-50/30 transition-colors ${
                        isRowSelected ? 'bg-blue-50/40' : ''
                      }`}
                    >
                      <td className="py-3.5 px-3 align-top text-center">
                        <button
                          type="button"
                          onClick={() => toggleSelectArchiveItem(item.id)}
                          className="inline-flex items-center justify-center text-gray-400 hover:text-[#0D6EFD] mt-0.5"
                          title="Pilih untuk Cetak Massal APL.01"
                        >
                          {isRowSelected ? (
                            <CheckSquare className="w-4 h-4 text-[#0D6EFD]" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                        </button>
                      </td>
                      <td className="py-3.5 px-4 align-top">
                        <p className="font-mono font-bold text-[11px] text-gray-900">
                          {item.noPermohonan}
                        </p>
                        <p className="text-[11px] text-gray-500 tabular-nums mt-0.5">
                          Tgl: {item.tanggalPermohonan}
                        </p>
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        <p className="font-bold text-gray-900">{item.namaLengkap}</p>
                        <p className="text-[11px] text-gray-500 tabular-nums">
                          {item.npmNik}
                        </p>
                        <p className="text-[11px] text-gray-400 truncate max-w-[200px]">
                          {item.email}
                        </p>
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        <p className="font-semibold text-gray-800 max-w-[210px]">
                          {item.namaSkema}
                        </p>
                        <span className="inline-block mt-1 text-[10px] font-medium text-gray-500 bg-gray-100 px-2 py-0.5 rounded">
                          {item.tujuanAsesmen}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5 text-[11px] font-bold text-gray-800 tabular-nums">
                            <span>{mainCount}/5 Utama</span>
                            {extraCount > 0 && (
                              <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 text-[10px]">
                                +{extraCount} Tambahan
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 text-[10px] tabular-nums">
                            {docSummary.valid > 0 && (
                              <span className="text-emerald-700 font-semibold">
                                {docSummary.valid} Valid
                              </span>
                            )}
                            {docSummary.revisi > 0 && (
                              <span className="text-rose-600 font-semibold">
                                • {docSummary.revisi} Revisi
                              </span>
                            )}
                            {docSummary.unchecked > 0 && (
                              <span className="text-amber-700 font-semibold">
                                {docSummary.valid > 0 || docSummary.revisi > 0 ? '• ' : ''}
                                {docSummary.unchecked} Belum Diperiksa
                              </span>
                            )}
                            {docSummary.uploaded === 0 && (
                              <span className="text-gray-400">Belum ada unggahan</span>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        {item.statusVerifikasi === 'Diterima' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-[11px]">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Valid / Diterima
                          </span>
                        ) : item.statusVerifikasi === 'Ditolak' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 font-bold text-[11px]">
                            <XCircle className="w-3.5 h-3.5" /> Perlu Revisi
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 font-bold text-[11px]">
                            <Clock className="w-3.5 h-3.5" /> Menunggu Validasi
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        {item.diteruskanKeAsesor && item.asesorTujuanNama ? (
                          <div className="space-y-0.5">
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 text-[#0D6EFD] border border-blue-200 font-bold text-[11px]">
                              <UserCheck className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate max-w-[160px]">
                                {item.asesorTujuanNama}
                              </span>
                            </span>
                            {item.tanggalDiteruskan && (
                              <p className="text-[10px] text-gray-500 tabular-nums pl-0.5">
                                Diteruskan: {item.tanggalDiteruskan}
                              </p>
                            )}
                          </div>
                        ) : (
                          <span className="inline-block px-2.5 py-1 rounded-lg bg-gray-100 text-gray-500 font-semibold text-[11px]">
                            Belum Diteruskan
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 align-top text-center">
                        <div className="flex flex-wrap items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openReviewModal(item)}
                            className={`px-3 py-1.5 rounded-xl font-bold text-[11px] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                              item.statusVerifikasi === 'Pending'
                                ? 'bg-[#0D6EFD] hover:bg-blue-700 text-white shadow-sm'
                                : 'bg-slate-100 hover:bg-slate-200 text-gray-800 border border-gray-200'
                            }`}
                          >
                            <ShieldCheck className="w-3.5 h-3.5" />
                            {item.statusVerifikasi === 'Pending'
                              ? 'Periksa & Validasi'
                              : 'Detail Validasi'}
                          </button>

                          {item.statusVerifikasi === 'Diterima' && (
                            <>
                              <button
                                type="button"
                                onClick={() => setPrintPreviewItems([item])}
                                className="p-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 transition-colors"
                                title="Pratinjau Cetak FR.APL.01"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleExportPdfArchive([item])}
                                disabled={isExportingPdf}
                                className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] inline-flex items-center gap-1 shadow-xs transition-colors whitespace-nowrap disabled:opacity-50"
                                title={`Unduh ${buildApl01ArchiveFilename([item])}`}
                              >
                                <Printer className="w-3.5 h-3.5" />
                                <span>Cetak APL.01</span>
                              </button>
                            </>
                          )}

                          {onDeleteSubmission && currentUser?.role === 'admin' && (
                            <button
                              type="button"
                              onClick={() => onDeleteSubmission(item.id)}
                              className="p-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 transition-colors"
                              title="Hapus Permohonan APL-01"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL DETAIL & VALIDASI DOKUMEN BUKTI */}
      {selectedId && draftRecord && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) closeReviewModal();
          }}
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
        >
          <div className="bg-white rounded-2xl max-w-5xl w-full shadow-2xl border border-gray-200 overflow-hidden my-auto max-h-[92vh] flex flex-col">
            {/* Modal Header */}
            <div className="px-6 py-4 bg-slate-50 border-b border-gray-200 flex items-start justify-between gap-4 shrink-0">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-blue-50 text-[#0D6EFD] border border-blue-200">
                    {draftRecord.noPermohonan}
                  </span>
                  {draftRecord.diteruskanKeAsesor && draftRecord.asesorTujuanNama ? (
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                      Diteruskan ke {draftRecord.asesorTujuanNama}
                    </span>
                  ) : (
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                      {draftRecord.statusVerifikasi === 'Ditolak'
                        ? 'Status: Perlu Revisi'
                        : 'Status: Menunggu Validasi Admin'}
                    </span>
                  )}
                </div>
                <h3 className="text-base sm:text-lg font-extrabold text-gray-900 mt-1">
                  Validasi Dokumen Bukti APL-01 — {draftRecord.namaLengkap}
                </h3>
                <p className="text-xs text-gray-500">
                  NPM/NIK: <span className="font-semibold text-gray-700">{draftRecord.npmNik}</span> · Skema:{' '}
                  <span className="font-semibold text-gray-700">{draftRecord.namaSkema}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={closeReviewModal}
                className="p-2 text-gray-400 hover:text-gray-700 hover:bg-gray-200/60 rounded-xl"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Scrollable Body */}
            <div className="p-6 overflow-y-auto space-y-6 text-xs">
              {/* Applicant Compact Summary + Digital Signature */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 bg-slate-50/70 border border-gray-200 rounded-xl p-4">
                <div className="space-y-1">
                  <p className="text-[10px] font-bold uppercase text-gray-400 tracking-wider">
                    Identitas &amp; Kontak Pemohon
                  </p>
                  <p className="font-bold text-gray-900">{draftRecord.namaLengkap}</p>
                  <p className="text-gray-600">{draftRecord.email}</p>
                  <p className="text-gray-600 tabular-nums">HP: {draftRecord.noHp}</p>
                  <p className="text-gray-500 text-[11px]">{draftRecord.alamatRumah}</p>
                </div>

                <div className="space-y-1">
                  <p className="text-[10px] font-bold uppercase text-gray-400 tracking-wider">
                    Pendidikan &amp; Tujuan Asesmen
                  </p>
                  <p className="font-semibold text-gray-900">
                    {draftRecord.kualifikasiPendidikan}
                  </p>
                  <p className="text-gray-600">{draftRecord.namaInstansi}</p>
                  <p className="text-gray-600">Tujuan: {draftRecord.tujuanAsesmen}</p>
                  <p className="text-gray-500 tabular-nums">
                    Tgl Permohonan: {draftRecord.tanggalPermohonan}
                  </p>
                </div>

                <div className="space-y-1">
                  <p className="text-[10px] font-bold uppercase text-gray-400 tracking-wider">
                    Tanda Tangan Asesi
                  </p>
                  {draftRecord.tandaTanganAsesi ? (
                    <div className="bg-white border border-gray-200 rounded-lg p-2 flex items-center justify-center h-20">
                      <img
                        src={draftRecord.tandaTanganAsesi}
                        alt="Tanda tangan asesi"
                        referrerPolicy="no-referrer"
                        className="max-h-16 object-contain"
                      />
                    </div>
                  ) : (
                    <div className="bg-white border border-dashed border-gray-300 rounded-lg p-3 h-20 flex items-center justify-center text-[11px] text-gray-400">
                      Belum ada tanda tangan digital
                    </div>
                  )}
                </div>
              </div>

              {/* Section A: Main Evidence Documents */}
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h4 className="font-bold text-sm text-gray-900">
                      1. Validasi Dokumen Bukti Persyaratan Utama
                    </h4>
                    <p className="text-[11px] text-gray-500">
                      Periksa file unggahan dan tandai status validasi masing-masing bukti sebelum diteruskan ke Asesor.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleMarkAllUploadedValid}
                    className="px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 font-bold text-[11px] inline-flex items-center gap-1.5 shrink-0"
                  >
                    <CheckCheck className="w-4 h-4" /> Tandai Semua Terunggah Valid
                  </button>
                </div>

                <div className="overflow-x-auto border border-gray-200 rounded-xl">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-gray-200 text-[11px] font-bold text-gray-700 uppercase">
                        <th className="py-2.5 px-3">Dokumen Persyaratan</th>
                        <th className="py-2.5 px-3">Berkas Unggahan Asesi</th>
                        <th className="py-2.5 px-3 w-56">Status Validasi Admin</th>
                        <th className="py-2.5 px-3 w-56">Catatan Pemeriksaan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {APL01_MAIN_DOC_DEFS.map((def) => {
                        const fileName = draftRecord.fileUrls?.[def.key];
                        const meta = draftRecord.filePreviews?.[def.key];
                        const valState = draftRecord.validasiDokumen?.[def.key] || {
                          status: 'Belum Diperiksa' as DocValidationStatus,
                          catatan: ''
                        };

                        return (
                          <tr key={def.key} className="hover:bg-slate-50/60">
                            <td className="py-3 px-3 align-top">
                              <p className="font-bold text-gray-900">{def.label}</p>
                              <span
                                className={`inline-block mt-1 text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                                  def.required
                                    ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                    : 'bg-gray-100 text-gray-600'
                                }`}
                              >
                                {def.required ? 'Wajib' : 'Opsional'}
                              </span>
                            </td>

                            <td className="py-3 px-3 align-top">
                              {fileName ? (
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <p className="font-semibold text-gray-800 flex items-center gap-1.5">
                                      <FileText className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                                      <span className="truncate max-w-[190px]">{fileName}</span>
                                    </p>
                                    {meta?.fileSize && (
                                      <p className="text-[10px] text-gray-500 tabular-nums mt-0.5">
                                        {formatBytes(meta.fileSize)} · {meta.uploadedAt || '-'}
                                      </p>
                                    )}
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPreviewDoc({
                                        fileName,
                                        dataUrl: meta?.dataUrl,
                                        fileType: meta?.fileType,
                                        fileSize: meta?.fileSize,
                                        label: def.label
                                      })
                                    }
                                    className="px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 font-semibold text-[11px] inline-flex items-center gap-1 shrink-0"
                                  >
                                    <Eye className="w-3.5 h-3.5" /> Pratinjau
                                  </button>
                                </div>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-semibold">
                                  <AlertCircle className="w-3.5 h-3.5" /> Belum Diunggah Asesi
                                </span>
                              )}
                            </td>

                            <td className="py-3 px-3 align-top">
                              {fileName ? (
                                <div className="flex items-center gap-1">
                                  {(['Valid', 'Perlu Revisi', 'Belum Diperiksa'] as DocValidationStatus[]).map(
                                    (st) => {
                                      const active = valState.status === st;
                                      const activeClass =
                                        st === 'Valid'
                                          ? 'bg-emerald-600 text-white border-emerald-600'
                                          : st === 'Perlu Revisi'
                                            ? 'bg-rose-600 text-white border-rose-600'
                                            : 'bg-slate-700 text-white border-slate-700';
                                      return (
                                        <button
                                          key={st}
                                          type="button"
                                          onClick={() =>
                                            updateMainDocValidation(def.key, { status: st })
                                          }
                                          className={`px-2 py-1 rounded-lg border text-[10px] font-bold transition-colors whitespace-nowrap ${
                                            active
                                              ? activeClass
                                              : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-100'
                                          }`}
                                        >
                                          {st === 'Belum Diperiksa' ? 'Belum' : st}
                                        </button>
                                      );
                                    }
                                  )}
                                </div>
                              ) : (
                                <span className="text-[11px] text-gray-400 italic">
                                  Menunggu unggahan
                                </span>
                              )}
                            </td>

                            <td className="py-3 px-3 align-top">
                              <input
                                type="text"
                                value={valState.catatan || ''}
                                onChange={(e) =>
                                  updateMainDocValidation(def.key, { catatan: e.target.value })
                                }
                                placeholder={
                                  fileName
                                    ? 'Catatan validasi dokumen...'
                                    : 'Catatan kekurangan berkas...'
                                }
                                className="w-full px-2.5 py-1.5 text-[11px] bg-white border border-gray-300 rounded-lg focus:outline-none focus:border-[#0D6EFD]"
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Section B: Extra Supporting Documents (if any) */}
              {(draftRecord.dokumenTambahan || []).length > 0 && (
                <div className="space-y-2.5">
                  <h4 className="font-bold text-sm text-gray-900">
                    2. Validasi Dokumen Pendukung Tambahan ({draftRecord.dokumenTambahan?.length})
                  </h4>
                  <div className="overflow-x-auto border border-gray-200 rounded-xl">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-gray-200 text-[11px] font-bold text-gray-700 uppercase">
                          <th className="py-2.5 px-3">Judul &amp; Kategori</th>
                          <th className="py-2.5 px-3">File Bukti</th>
                          <th className="py-2.5 px-3 w-56">Status Validasi</th>
                          <th className="py-2.5 px-3 w-56">Catatan</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {(draftRecord.dokumenTambahan || []).map((doc) => {
                          const valState = draftRecord.validasiDokumenTambahan?.[doc.id] || {
                            status: 'Belum Diperiksa' as DocValidationStatus,
                            catatan: ''
                          };
                          return (
                            <tr key={doc.id} className="hover:bg-slate-50/60">
                              <td className="py-2.5 px-3 align-top">
                                <p className="font-bold text-gray-900">{doc.judul}</p>
                                <span className="text-[10px] text-gray-500">{doc.kategori}</span>
                              </td>
                              <td className="py-2.5 px-3 align-top">
                                <div className="flex items-center justify-between gap-2">
                                  <div className="min-w-0">
                                    <p className="font-semibold text-gray-800 truncate max-w-[190px]">
                                      {doc.fileName}
                                    </p>
                                    <p className="text-[10px] text-gray-500 tabular-nums">
                                      {formatBytes(doc.fileSize)} · {doc.uploadedAt}
                                    </p>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPreviewDoc({
                                        fileName: doc.fileName,
                                        dataUrl: doc.dataUrl,
                                        fileType: doc.fileType,
                                        fileSize: doc.fileSize,
                                        label: `${doc.kategori} — ${doc.judul}`
                                      })
                                    }
                                    className="px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 font-semibold text-[11px] inline-flex items-center gap-1 shrink-0"
                                  >
                                    <Eye className="w-3.5 h-3.5" /> Pratinjau
                                  </button>
                                </div>
                              </td>
                              <td className="py-2.5 px-3 align-top">
                                <div className="flex items-center gap-1">
                                  {(['Valid', 'Perlu Revisi', 'Belum Diperiksa'] as DocValidationStatus[]).map(
                                    (st) => {
                                      const active = valState.status === st;
                                      const activeClass =
                                        st === 'Valid'
                                          ? 'bg-emerald-600 text-white border-emerald-600'
                                          : st === 'Perlu Revisi'
                                            ? 'bg-rose-600 text-white border-rose-600'
                                            : 'bg-slate-700 text-white border-slate-700';
                                      return (
                                        <button
                                          key={st}
                                          type="button"
                                          onClick={() =>
                                            updateExtraDocValidation(doc.id, { status: st })
                                          }
                                          className={`px-2 py-1 rounded-lg border text-[10px] font-bold transition-colors whitespace-nowrap ${
                                            active
                                              ? activeClass
                                              : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-100'
                                          }`}
                                        >
                                          {st === 'Belum Diperiksa' ? 'Belum' : st}
                                        </button>
                                      );
                                    }
                                  )}
                                </div>
                              </td>
                              <td className="py-2.5 px-3 align-top">
                                <input
                                  type="text"
                                  value={valState.catatan || ''}
                                  onChange={(e) =>
                                    updateExtraDocValidation(doc.id, { catatan: e.target.value })
                                  }
                                  placeholder="Catatan dokumen tambahan..."
                                  className="w-full px-2.5 py-1.5 text-[11px] bg-white border border-gray-300 rounded-lg focus:outline-none focus:border-[#0D6EFD]"
                                />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Section C: Target Asesor Assignment & Admin Decision */}
              <div className="bg-blue-50/50 border border-blue-200 rounded-2xl p-5 space-y-4">
                <div className="flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-[#0D6EFD]" />
                  <h4 className="font-bold text-sm text-gray-900">
                    Keputusan Validasi &amp; Penerusan ke Asesor Penguji
                  </h4>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-bold text-gray-700 mb-1">
                      Pilih Asesor Penguji Tujuan (Penerima Berkas APL-01)
                    </label>
                    <select
                      value={draftRecord.asesorTujuanId || ''}
                      onChange={(e) => handleSelectAsesor(e.target.value)}
                      className="w-full p-2.5 text-xs bg-white border border-gray-300 rounded-xl font-semibold text-gray-900 focus:outline-none focus:border-[#0D6EFD]"
                    >
                      <option value="">-- Pilih Asesor Penguji --</option>
                      {asesorList.map((asr) => {
                        const isMatch =
                          (asr.kompetensiTeknisSkema || '')
                            .toLowerCase()
                            .includes(draftRecord.namaSkema.toLowerCase()) ||
                          draftRecord.namaSkema
                            .toLowerCase()
                            .includes((asr.kompetensiTeknisSkema || '').toLowerCase());
                        return (
                          <option key={asr.id} value={asr.id}>
                            {asr.nama} ({asr.noReg})
                            {asr.kompetensiTeknisSkema
                              ? ` — ${isMatch ? '✓ Sesuai Skema: ' : 'Skema: '}${asr.kompetensiTeknisSkema}`
                              : ''}
                          </option>
                        );
                      })}
                    </select>
                    <p className="text-[11px] text-gray-500 mt-1">
                      Setelah divalidasi sah, berkas APL-01 &amp; daftar dokumen bukti akan diteruskan ke Asesor terpilih.
                    </p>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-[11px] font-bold text-gray-700">
                        Catatan Resmi Admin LSP untuk Asesi / Asesor
                      </label>
                      <button
                        type="button"
                        onClick={handleBuildRevisionSummaryNote}
                        className="text-[11px] font-bold text-[#0D6EFD] hover:underline"
                      >
                        Rangkum Catatan Dokumen
                      </button>
                    </div>
                    <textarea
                      rows={3}
                      value={draftRecord.catatanVerifikator || ''}
                      onChange={(e) =>
                        setDraftRecord({
                          ...draftRecord,
                          catatanVerifikator: e.target.value
                        })
                      }
                      placeholder="Tuliskan catatan hasil pemeriksaan bukti atau arahan untuk Asesi/Asesor..."
                      className="w-full p-2.5 text-xs bg-white border border-gray-300 rounded-xl focus:outline-none focus:border-[#0D6EFD]"
                    />
                  </div>
                </div>

                {formError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <span>{formError}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Modal Footer Actions */}
            <div className="px-6 py-4 bg-slate-50 border-t border-gray-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <button
                type="button"
                onClick={closeReviewModal}
                className="px-4 py-2 text-xs font-semibold text-gray-700 bg-white border border-gray-300 hover:bg-gray-100 rounded-xl"
              >
                Tutup
              </button>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleCommitDecision('reject')}
                  className="px-4 py-2 text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl inline-flex items-center gap-1.5"
                >
                  <XCircle className="w-4 h-4" /> Tolak / Minta Revisi
                </button>

                <button
                  type="button"
                  onClick={() => handleCommitDecision('draft')}
                  className="px-4 py-2 text-xs font-bold text-gray-700 bg-white hover:bg-gray-100 border border-gray-300 rounded-xl inline-flex items-center gap-1.5"
                >
                  <Clock className="w-4 h-4 text-amber-600" /> Simpan Progress (Pending)
                </button>

                <button
                  type="button"
                  onClick={() => handleCommitDecision('forward')}
                  className="px-5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-md inline-flex items-center gap-1.5"
                >
                  <Send className="w-4 h-4" /> Validasi Sah &amp; Teruskan ke Asesor
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PREVIEW DOCUMENT MODAL */}
      {previewDoc && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewDoc(null);
          }}
          className="fixed inset-0 z-[60] bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3 gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-blue-700">
                  {previewDoc.label || 'Pratinjau Dokumen Bukti APL-01'}
                </p>
                <h3 className="font-bold text-gray-900 text-sm truncate">
                  {previewDoc.fileName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-slate-50 border border-gray-200 rounded-xl p-4 min-h-[240px] flex flex-col items-center justify-center">
              {previewDoc.dataUrl &&
              (previewDoc.fileType?.startsWith('image/') ||
                /\.(png|jpe?g|gif|webp)$/i.test(previewDoc.fileName)) ? (
                <img
                  src={previewDoc.dataUrl}
                  alt={previewDoc.fileName}
                  referrerPolicy="no-referrer"
                  className="max-h-[420px] rounded-lg object-contain border border-gray-200 bg-white"
                />
              ) : previewDoc.dataUrl &&
                (previewDoc.fileType === 'application/pdf' ||
                  /\.pdf$/i.test(previewDoc.fileName)) ? (
                <iframe
                  src={previewDoc.dataUrl}
                  title={previewDoc.fileName}
                  className="w-full h-[420px] rounded-lg border border-gray-200 bg-white"
                />
              ) : (
                <div className="text-center space-y-2 py-6">
                  <FileText className="w-12 h-12 text-blue-600 mx-auto" />
                  <p className="text-xs font-bold text-gray-900">{previewDoc.fileName}</p>
                  <p className="text-[11px] text-gray-500 max-w-md">
                    {previewDoc.fileSize
                      ? `Ukuran file: ${formatBytes(previewDoc.fileSize)} — `
                      : ''}
                    Berkas terdaftar pada permohonan APL-01 Asesi dan siap divalidasi Admin.
                  </p>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
              {previewDoc.dataUrl && (
                <a
                  href={previewDoc.dataUrl}
                  download={previewDoc.fileName}
                  className="px-4 py-2 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-xl transition-colors"
                >
                  Unduh File
                </a>
              )}
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="px-4 py-2 text-xs font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-xl"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PRINT PREVIEW MODAL ARSIP FR.APL.01 MULTI-HALAMAN */}
      {printPreviewItems && printPreviewItems.length > 0 && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setPrintPreviewItems(null);
          }}
          className="fixed inset-0 z-[55] bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
        >
          <div className="bg-slate-100 rounded-2xl max-w-5xl w-full shadow-2xl border border-gray-300 overflow-hidden my-auto max-h-[94vh] flex flex-col">
            {/* Print Preview Toolbar */}
            <div className="px-5 py-3.5 bg-white border-b border-gray-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-[#0D6EFD] uppercase tracking-wider">
                  Pratinjau Cetak Arsip Multi-Halaman FR.APL.01
                </p>
                <p className="text-xs font-mono text-gray-600 truncate">
                  {buildApl01ArchiveFilename(printPreviewItems)} · {printPreviewItems.length} Pemohon
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleExportPdfArchive(printPreviewItems)}
                  disabled={isExportingPdf}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs inline-flex items-center gap-1.5 shadow-sm disabled:opacity-50"
                >
                  <Printer className="w-4 h-4" />
                  <span>{isExportingPdf ? 'Mengekspor PDF...' : 'Cetak APL.01'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPrintPreviewItems(null)}
                  className="px-3.5 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold text-xs inline-flex items-center gap-1"
                >
                  <X className="w-4 h-4" /> Tutup
                </button>
              </div>
            </div>

            {/* Print Preview Pages — Format Resmi FR.APL.01 (3 Halaman per Pemohon) */}
            <div className="p-4 sm:p-6 overflow-y-auto space-y-8 text-xs">
              {printPreviewItems.map((item, idx) => {
                const skemaObj = skemaList.find(
                  (s) =>
                    s.id === item.skemaId ||
                    s.namaSkema.toLowerCase() === item.namaSkema.toLowerCase()
                );
                const units = skemaObj?.unitKompetensiList || [];
                const kodeSkema = skemaObj?.kodeSkema || item.skemaId || '-';

                return (
                  <div key={item.id} className="space-y-4">
                    {printPreviewItems.length > 1 && (
                      <div className="flex items-center justify-between px-1">
                        <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                          Pemohon {idx + 1} dari {printPreviewItems.length}: {item.namaLengkap}
                        </span>
                        <span className="text-[11px] font-mono text-slate-500">
                          {item.noPermohonan}
                        </span>
                      </div>
                    )}

                    {/* HALAMAN 1 */}
                    <div className="bg-white border border-gray-400 shadow-sm p-6 sm:p-8 text-black space-y-4">
                      <p className="font-bold text-sm">
                        FR.APL.01. PERMOHONAN SERTIFIKASI KOMPETENSI
                      </p>
                      <div className="space-y-1">
                        <p className="font-bold text-xs">
                          Bagian 1 : Rincian Data Pemohon Sertifikasi
                        </p>
                        <p className="text-[11px] text-gray-800">
                          Pada bagian ini, cantumkan data pribadi, data pendidikan formal serta data pekerjaan anda pada saat ini.
                        </p>
                      </div>

                      <div className="space-y-2 text-[11px]">
                        <p className="font-bold">a. Data Pribadi</p>
                        <div className="grid grid-cols-[170px_12px_1fr] gap-y-1.5 items-baseline">
                          <span>Nama lengkap</span>
                          <span>:</span>
                          <span className="border-b border-gray-800 pb-0.5">{item.namaLengkap || '\u00A0'}</span>

                          <span>No. KTP/NIK/Paspor</span>
                          <span>:</span>
                          <span className="border-b border-gray-800 pb-0.5">{item.npmNik || '\u00A0'}</span>

                          <span>Tempat / tgl. Lahir</span>
                          <span>:</span>
                          <span className="border-b border-gray-800 pb-0.5">{item.tempatTglLahir || '\u00A0'}</span>

                          <span>Jenis kelamin</span>
                          <span>:</span>
                          <span>
                            <span className={item.jenisKelamin === 'Perempuan' ? 'line-through' : ''}>
                              Laki-laki
                            </span>{' '}
                            /{' '}
                            <span className={item.jenisKelamin === 'Laki-Laki' ? 'line-through' : ''}>
                              Wanita
                            </span>{' '}
                            *)
                          </span>

                          <span>Kebangsaan</span>
                          <span>:</span>
                          <span className="border-b border-gray-800 pb-0.5">{item.kebangsaan || 'Indonesia'}</span>

                          <span>Alamat rumah</span>
                          <span>:</span>
                          <div className="border-b-2 border-gray-900 pb-0.5 flex justify-between gap-4">
                            <span>{item.alamatRumah || '\u00A0'}</span>
                            <span className="shrink-0">Kode pos : {item.kodePos || '\u00A0'}</span>
                          </div>

                          <span>No. Telepon/E-mail</span>
                          <span>:</span>
                          <div className="space-y-1">
                            <div className="border-b border-gray-800 pb-0.5 grid grid-cols-2 gap-3">
                              <span>Rumah : {item.telpRumah || ''}</span>
                              <span>Kantor : {item.telpKantor || ''}</span>
                            </div>
                            <div className="border-b border-gray-800 pb-0.5 grid grid-cols-2 gap-3">
                              <span>HP : {item.noHp || ''}</span>
                              <span>E-mail : {item.email || ''}</span>
                            </div>
                          </div>

                          <span>Kualifikasi Pendidikan</span>
                          <span>:</span>
                          <span className="border-b-2 border-gray-900 pb-0.5">
                            {item.kualifikasiPendidikan || '\u00A0'}
                          </span>
                        </div>
                        <p className="text-[10px] pt-0.5">*Coret yang tidak perlu</p>
                      </div>

                      <div className="space-y-2 text-[11px] pt-1">
                        <p className="font-bold">b. Data Pekerjaan Sekarang</p>
                        <div className="grid grid-cols-[170px_12px_1fr] gap-y-1.5 items-baseline">
                          <span>Nama Institusi / Perusahaan</span>
                          <span>:</span>
                          <span className="border-b border-gray-800 pb-0.5">{item.namaInstansi || '\u00A0'}</span>

                          <span>Jabatan</span>
                          <span>:</span>
                          <span className="border-b border-gray-800 pb-0.5">{item.jabatan || '\u00A0'}</span>

                          <span>Alamat Kantor</span>
                          <span>:</span>
                          <div className="border-b border-gray-800 pb-0.5 flex justify-between gap-4">
                            <span>{item.alamatKantor || '\u00A0'}</span>
                            <span className="shrink-0">Kode pos : {item.kodePosKantor || '\u00A0'}</span>
                          </div>

                          <span>No. Telp/Fax/E-mail</span>
                          <span>:</span>
                          <div className="space-y-1">
                            <div className="border-b-2 border-gray-900 pb-0.5 grid grid-cols-2 gap-3">
                              <span>Telp : {item.telpKantor || ''}</span>
                              <span>Fax : {item.faxKantor || ''}</span>
                            </div>
                            <div className="border-b-2 border-gray-900 pb-0.5">
                              E-mail : {item.emailKantor || ''}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* HALAMAN 2 */}
                    <div className="bg-white border border-gray-400 shadow-sm p-6 sm:p-8 text-black space-y-4">
                      <div className="space-y-1">
                        <p className="font-bold text-xs">Bagian 2 : Data Sertifikasi</p>
                        <p className="text-[11px] text-gray-800">
                          Tuliskan Judul dan Nomor Skema Sertifikasi yang anda ajukan berikut Daftar Unit Kompetensi sesuai kemasan pada skema sertifikasi.
                        </p>
                      </div>

                      <table className="w-full border-collapse border border-black text-[11px]">
                        <tbody>
                          <tr>
                            <td rowSpan={6} className="border border-black p-2 w-[34%] align-middle">
                              Skema Sertifikasi<br />(KKNI/Okupasi/Klaster)
                            </td>
                            <td className="border border-black p-1.5 w-[15%]">Judul</td>
                            <td className="border border-black p-1.5 w-[4%] text-center">:</td>
                            <td className="border border-black p-1.5 font-bold">{item.namaSkema}</td>
                          </tr>
                          <tr>
                            <td className="border border-black p-1.5">Nomor</td>
                            <td className="border border-black p-1.5 text-center">:</td>
                            <td className="border border-black p-1.5">{kodeSkema}</td>
                          </tr>
                          {[
                            'Sertifikasi',
                            'Pengakuan Kompetensi Terkini (PKT)',
                            'Rekognisi Pembelajaran Lampau (RPL)',
                            'Lainnya'
                          ].map((optLabel, oIdx) => (
                            <tr key={optLabel}>
                              {oIdx === 0 && (
                                <>
                                  <td rowSpan={4} className="border border-black p-1.5 align-top">
                                    Tujuan Asesmen
                                  </td>
                                  <td rowSpan={4} className="border border-black p-1.5 text-center align-top">
                                    :
                                  </td>
                                </>
                              )}
                              <td className="border border-black p-1.5">
                                <span className="inline-flex items-center gap-2">
                                  <span className="inline-flex items-center justify-center w-3.5 h-3.5 border border-black text-[10px] leading-none">
                                    {item.tujuanAsesmen === optLabel ? '✓' : ''}
                                  </span>
                                  <span>{optLabel}</span>
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>

                      <div className="space-y-1.5">
                        <p className="font-bold text-[11px]">Daftar Unit Kompetensi sesuai kemasan:</p>
                        <table className="w-full border-collapse border border-black text-[11px]">
                          <thead>
                            <tr>
                              <th className="border border-black p-1.5 text-center w-10">No.</th>
                              <th className="border border-black p-1.5 text-center w-32">Kode Unit</th>
                              <th className="border border-black p-1.5 text-center">Judul Unit</th>
                              <th className="border border-black p-1.5 text-center w-36">
                                Standar Kompetensi Kerja
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {units.length > 0 ? (
                              units.map((u, uIdx) => (
                                <tr key={u.id}>
                                  <td className="border border-black p-1.5 text-center tabular-nums">
                                    {uIdx + 1}.
                                  </td>
                                  <td className="border border-black p-1.5 font-mono">{u.kodeUnit}</td>
                                  <td className="border border-black p-1.5">{u.judulUnit}</td>
                                  <td className="border border-black p-1.5">{u.standarSkkni || 'SKKNI'}</td>
                                </tr>
                              ))
                            ) : (
                              <tr>
                                <td className="border border-black p-1.5 text-center">1.</td>
                                <td className="border border-black p-1.5">-</td>
                                <td className="border border-black p-1.5">
                                  Unit kompetensi sesuai skema {item.namaSkema}
                                </td>
                                <td className="border border-black p-1.5">SKKNI</td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>

                      <div className="space-y-2 pt-1">
                        <p className="font-bold text-xs">Bagian 3 : Bukti Kelengkapan Pemohon</p>
                        <p className="font-bold text-[11px]">3.1 Bukti Persyaratan Dasar Pemohon</p>
                        <table className="w-full border-collapse border border-black text-[11px]">
                          <thead>
                            <tr>
                              <th rowSpan={2} className="border border-black p-1.5 w-10 text-center">
                                No.
                              </th>
                              <th rowSpan={2} className="border border-black p-1.5 text-center">
                                Bukti Persyaratan Dasar
                              </th>
                              <th colSpan={2} className="border border-black p-1 text-center">
                                Ada
                              </th>
                              <th rowSpan={2} className="border border-black p-1.5 w-20 text-center">
                                Tidak Ada
                              </th>
                            </tr>
                            <tr>
                              <th className="border border-black p-1 w-24 text-center">
                                Memenuhi Syarat
                              </th>
                              <th className="border border-black p-1 w-24 text-center">
                                Tidak Memenuhi Syarat
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {[
                              {
                                no: '1.',
                                label: `Fotokopi KTP / KTM / Identitas Diri${item.fileUrls.ktpKtm ? ` (${item.fileUrls.ktpKtm})` : ''}`,
                                uploaded: Boolean(item.fileUrls.ktpKtm),
                                revisi: item.validasiDokumen?.ktpKtm?.status === 'Perlu Revisi'
                              },
                              {
                                no: '2.',
                                label: `Fotokopi Ijazah / Transkrip Nilai Terakhir${item.fileUrls.transkripNilai ? ` (${item.fileUrls.transkripNilai})` : ''}`,
                                uploaded: Boolean(item.fileUrls.transkripNilai),
                                revisi: item.validasiDokumen?.transkripNilai?.status === 'Perlu Revisi'
                              },
                              {
                                no: '3.',
                                label: `Sertifikat Pelatihan / Surat Pengalaman Kerja${item.fileUrls.sertifikatPelatihan ? ` (${item.fileUrls.sertifikatPelatihan})` : ''}`,
                                uploaded: Boolean(item.fileUrls.sertifikatPelatihan),
                                revisi: item.validasiDokumen?.sertifikatPelatihan?.status === 'Perlu Revisi'
                              }
                            ].map((r) => (
                              <tr key={r.no}>
                                <td className="border border-black p-1.5 text-center">{r.no}</td>
                                <td className="border border-black p-1.5">{r.label}</td>
                                <td className="border border-black p-1.5 text-center">
                                  <span className="inline-flex items-center justify-center w-3.5 h-3.5 border border-black text-[10px]">
                                    {r.uploaded && !r.revisi ? '✓' : ''}
                                  </span>
                                </td>
                                <td className="border border-black p-1.5 text-center">
                                  <span className="inline-flex items-center justify-center w-3.5 h-3.5 border border-black text-[10px]">
                                    {r.revisi ? '✓' : ''}
                                  </span>
                                </td>
                                <td className="border border-black p-1.5 text-center">
                                  {!r.uploaded ? '✓' : ''}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>

                        <p className="font-bold text-[11px] pt-1">3.2 Bukti Administratif</p>
                        <table className="w-full border-collapse border border-black text-[11px]">
                          <thead>
                            <tr>
                              <th rowSpan={2} className="border border-black p-1.5 w-10 text-center">
                                No.
                              </th>
                              <th rowSpan={2} className="border border-black p-1.5 text-center">
                                Bukti Administratif
                              </th>
                              <th colSpan={2} className="border border-black p-1 text-center">
                                Ada
                              </th>
                              <th rowSpan={2} className="border border-black p-1.5 w-20 text-center">
                                Tidak Ada
                              </th>
                            </tr>
                            <tr>
                              <th className="border border-black p-1 w-24 text-center">
                                Memenuhi Syarat
                              </th>
                              <th className="border border-black p-1 w-24 text-center">
                                Tidak Memenuhi Syarat
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {[
                              {
                                no: '1.',
                                label: `Pas Foto Berwarna Terbaru 3x4${item.fileUrls.pasFoto ? ` (${item.fileUrls.pasFoto})` : ''}`,
                                uploaded: Boolean(item.fileUrls.pasFoto),
                                revisi: item.validasiDokumen?.pasFoto?.status === 'Perlu Revisi'
                              },
                              {
                                no: '2.',
                                label: `Portofolio / Bukti Hasil Kerja Kompetensi${item.fileUrls.portofolio ? ` (${item.fileUrls.portofolio})` : ''}`,
                                uploaded: Boolean(item.fileUrls.portofolio),
                                revisi: item.validasiDokumen?.portofolio?.status === 'Perlu Revisi'
                              },
                              ...((item.dokumenTambahan || []).length > 0
                                ? (item.dokumenTambahan || []).map((ext, eIdx) => ({
                                    no: `${eIdx + 3}.`,
                                    label: `${ext.kategori}: ${ext.judul} (${ext.fileName})`,
                                    uploaded: true,
                                    revisi:
                                      item.validasiDokumenTambahan?.[ext.id]?.status ===
                                      'Perlu Revisi'
                                  }))
                                : [
                                    {
                                      no: '3.',
                                      label: 'Dokumen Pendukung Tambahan (Jika Ada)',
                                      uploaded: false,
                                      revisi: false,
                                      blank: true
                                    }
                                  ])
                            ].map((r) => (
                              <tr key={r.no + r.label}>
                                <td className="border border-black p-1.5 text-center">{r.no}</td>
                                <td className="border border-black p-1.5">{r.label}</td>
                                <td className="border border-black p-1.5 text-center">
                                  <span className="inline-flex items-center justify-center w-3.5 h-3.5 border border-black text-[10px]">
                                    {r.uploaded && !r.revisi ? '✓' : ''}
                                  </span>
                                </td>
                                <td className="border border-black p-1.5 text-center">
                                  <span className="inline-flex items-center justify-center w-3.5 h-3.5 border border-black text-[10px]">
                                    {r.revisi ? '✓' : ''}
                                  </span>
                                </td>
                                <td className="border border-black p-1.5 text-center">
                                  {!r.uploaded && !('blank' in r && r.blank) ? '✓' : ''}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* HALAMAN 3 */}
                    <div className="bg-white border border-gray-400 shadow-sm p-6 sm:p-8 text-black">
                      <table className="w-full border-collapse border border-black text-[11px]">
                        <tbody>
                          <tr>
                            <td rowSpan={3} className="border border-black p-2.5 w-1/2 align-top space-y-1">
                              <p className="font-bold">Rekomendasi (diisi oleh LSP):</p>
                              <p>Berdasarkan ketentuan persyaratan dasar, maka pemohon:</p>
                              <p>
                                <strong className={item.statusVerifikasi === 'Ditolak' ? 'line-through' : ''}>
                                  Diterima
                                </strong>{' '}
                                /{' '}
                                <strong className={`italic ${item.statusVerifikasi === 'Diterima' ? 'line-through' : ''}`}>
                                  Tidak diterima
                                </strong>{' '}
                                *) sebagai peserta sertifikasi
                              </p>
                              <p className="text-[10px] pt-2">* coret yang tidak sesuai</p>
                            </td>
                            <td colSpan={2} className="border border-black p-1.5 font-bold">
                              Pemohon/ Kandidat :
                            </td>
                          </tr>
                          <tr>
                            <td className="border border-black p-1.5 w-[16%]">Nama</td>
                            <td className="border border-black p-1.5">{item.namaLengkap}</td>
                          </tr>
                          <tr>
                            <td className="border border-black p-1.5 align-top">
                              Tanda tangan/<br />Tanggal
                            </td>
                            <td className="border border-black p-1.5 text-center">
                              {item.tandaTanganAsesi && (
                                <img
                                  src={item.tandaTanganAsesi}
                                  alt="Tanda tangan asesi"
                                  referrerPolicy="no-referrer"
                                  className="h-10 mx-auto object-contain"
                                />
                              )}
                              <span className="text-[10px] text-gray-700">{item.tanggalPermohonan}</span>
                            </td>
                          </tr>
                          <tr>
                            <td rowSpan={3} className="border border-black p-2.5 align-top">
                              <p className="font-bold">Catatan :</p>
                              <p className="mt-1 text-gray-800">
                                {item.catatanVerifikator || item.catatanRekomendasiAsesor || '\u00A0'}
                              </p>
                            </td>
                            <td colSpan={2} className="border border-black p-1.5 font-bold">
                              Admin LSP :
                            </td>
                          </tr>
                          <tr>
                            <td className="border border-black p-1.5">Nama :</td>
                            <td className="border border-black p-1.5">{item.validatedBy || ''}</td>
                          </tr>
                          <tr>
                            <td className="border border-black p-1.5 align-top">
                              Tanda tangan/<br />Tanggal
                            </td>
                            <td className="border border-black p-1.5 text-center text-[10px]">
                              {item.tanggalValidasiAdmin || '\u00A0'}
                            </td>
                          </tr>
                        </tbody>
                      </table>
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
