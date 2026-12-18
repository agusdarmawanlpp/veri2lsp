import React, { useMemo, useState } from 'react';
import {
  UserCheck,
  Search,
  CheckCircle2,
  Clock,
  XCircle,
  Eye,
  FileText,
  X,
  ShieldCheck,
  ArrowRight,
  RotateCcw,
  ClipboardCheck,
  Sparkles,
  AlertCircle,
  Printer,
  Download,
  CheckSquare,
  Square
} from 'lucide-react';
import {
  APL01Data,
  Asesor,
  AsesorRekomendasiStatus,
  SkemaSertifikasi,
  User
} from '../../types';
import { APL01_MAIN_DOC_DEFS } from '../../utils/apl01Storage';
import {
  buildApl01ArchiveFilename,
  exportApl01ArchivePdf,
  exportFrApl01FormPdf
} from '../../utils/apl01PdfExport';
import { SignaturePad } from '../common/SignaturePad';
import { SweetAlert } from '../common/SweetAlert';
import { getSkemasForRole } from '../../utils/skemaAccess';
import type { AsesorSkemaRelation } from '../../types';

interface APL01AsesorReviewViewProps {
  submissions: APL01Data[];
  skemaList: SkemaSertifikasi[];
  asesorList: Asesor[];
  asesorSkemaList?: AsesorSkemaRelation[];
  currentUser?: User | null;
  onSaveReview: (updated: APL01Data) => void;
}

type ReviewFilter = 'all' | 'waiting' | 'approved' | 'rejected';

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

const getEffectiveRekomendasi = (item: APL01Data): AsesorRekomendasiStatus => {
  if (item.rekomendasiAsesor) return item.rekomendasiAsesor;
  if (item.lanjutKeApl02) return 'Diterima / Lanjut ke APL-02';
  return 'Menunggu Review';
};

export const APL01AsesorReviewView: React.FC<APL01AsesorReviewViewProps> = ({
  submissions,
  skemaList,
  asesorList,
  asesorSkemaList = [],
  currentUser,
  onSaveReview
}) => {
  const isAsesorRole = currentUser?.role === 'asesor';
  const scopedSkemaList = useMemo(
    () => getSkemasForRole(skemaList, currentUser, asesorList, asesorSkemaList),
    [skemaList, currentUser, asesorList, asesorSkemaList]
  );

  const matchedAsesor = useMemo(() => {
    if (!currentUser) return undefined;
    return asesorList.find(
      (a) =>
        (currentUser.asesorId && a.id === currentUser.asesorId) ||
        (currentUser.email && a.email.toLowerCase() === currentUser.email.toLowerCase()) ||
        (currentUser.npmNidn &&
          (a.noReg === currentUser.npmNidn || a.nomerMet === currentUser.npmNidn)) ||
        a.nama.toLowerCase() === currentUser.name.toLowerCase()
    );
  }, [asesorList, currentUser]);

  const [onlyAssignedToMe, setOnlyAssignedToMe] = useState<boolean>(isAsesorRole);
  const [searchQuery, setSearchQuery] = useState('');
  const [reviewFilter, setReviewFilter] = useState<ReviewFilter>('all');
  const [skemaFilter, setSkemaFilter] = useState<string>('all');

  const [draftRecord, setDraftRecord] = useState<APL01Data | null>(null);
  const [selectedChoice, setSelectedChoice] = useState<AsesorRekomendasiStatus>(
    'Diterima / Lanjut ke APL-02'
  );
  const [formError, setFormError] = useState('');
  const [previewDoc, setPreviewDoc] = useState<PreviewDocState | null>(null);
  const [selectedPrintIds, setSelectedPrintIds] = useState<string[]>([]);
  const [lastSavedRecord, setLastSavedRecord] = useState<APL01Data | null>(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  const [alertState, setAlertState] = useState<{
    isOpen: boolean;
    type: 'success' | 'warning' | 'info' | 'error';
    title: string;
    message: string;
  }>({
    isOpen: false,
    type: 'success',
    title: '',
    message: ''
  });

  // Base list: only APL-01 applications already validated & forwarded by Admin
  const forwardedSubmissions = useMemo(() => {
    const base = submissions.filter(
      (s) => s.statusVerifikasi === 'Diterima' && s.diteruskanKeAsesor
    );
    if (isAsesorRole && onlyAssignedToMe) {
      return base.filter((s) => {
        if (matchedAsesor) {
          if (s.asesorTujuanId && s.asesorTujuanId === matchedAsesor.id) return true;
          if (
            s.asesorTujuanNama &&
            s.asesorTujuanNama.toLowerCase() === matchedAsesor.nama.toLowerCase()
          ) {
            return true;
          }
        }
        if (
          currentUser?.name &&
          s.asesorTujuanNama &&
          s.asesorTujuanNama.toLowerCase() === currentUser.name.toLowerCase()
        ) {
          return true;
        }
        return false;
      });
    }
    return base;
  }, [submissions, isAsesorRole, onlyAssignedToMe, matchedAsesor, currentUser?.name]);

  const stats = useMemo(() => {
    const total = forwardedSubmissions.length;
    const waiting = forwardedSubmissions.filter(
      (s) => getEffectiveRekomendasi(s) === 'Menunggu Review'
    ).length;
    const approved = forwardedSubmissions.filter(
      (s) => getEffectiveRekomendasi(s) === 'Diterima / Lanjut ke APL-02'
    ).length;
    const rejected = forwardedSubmissions.filter(
      (s) => getEffectiveRekomendasi(s) === 'Tidak Memenuhi Syarat'
    ).length;
    return { total, waiting, approved, rejected };
  }, [forwardedSubmissions]);

  const filteredList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return forwardedSubmissions.filter((item) => {
      const status = getEffectiveRekomendasi(item);
      if (reviewFilter === 'waiting' && status !== 'Menunggu Review') return false;
      if (reviewFilter === 'approved' && status !== 'Diterima / Lanjut ke APL-02') return false;
      if (reviewFilter === 'rejected' && status !== 'Tidak Memenuhi Syarat') return false;

      if (
        skemaFilter !== 'all' &&
        item.skemaId !== skemaFilter &&
        item.namaSkema !== skemaFilter
      ) {
        return false;
      }

      if (q) {
        const hay = `${item.noPermohonan} ${item.namaLengkap} ${item.npmNik} ${item.namaSkema} ${item.asesorTujuanNama || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [forwardedSubmissions, reviewFilter, skemaFilter, searchQuery]);

  const openReviewModal = (item: APL01Data) => {
    const currentStatus = getEffectiveRekomendasi(item);
    setDraftRecord({ ...item });
    setSelectedChoice(
      currentStatus === 'Menunggu Review' ? 'Diterima / Lanjut ke APL-02' : currentStatus
    );
    setFormError('');
  };

  const closeReviewModal = () => {
    setDraftRecord(null);
    setFormError('');
  };

  const handleApplyRecommendationTemplate = (choice: AsesorRekomendasiStatus) => {
    if (!draftRecord) return;
    if (choice === 'Diterima / Lanjut ke APL-02') {
      setDraftRecord({
        ...draftRecord,
        catatanRekomendasiAsesor: `Berdasarkan hasil peninjauan dokumen bukti persyaratan FR.APL.01 pada skema ${draftRecord.namaSkema}, bukti dinyatakan sudah sesuai dan memadai. Pemohon direkomendasikan melanjutkan ke FR.APL.02 (Asesmen Mandiri).`
      });
    } else {
      setDraftRecord({
        ...draftRecord,
        catatanRekomendasiAsesor:
          'Bukti persyaratan APL-01 belum sepenuhnya memenuhi kriteria skema kompetensi. Mohon koordinasikan kelengkapan bukti tambahan sebelum melanjutkan ke FR.APL.02.'
      });
    }
  };

  const handleSaveAsesorReview = () => {
    if (!draftRecord) return;
    const today = new Date().toISOString().slice(0, 10);
    const reviewerName =
      matchedAsesor?.nama || currentUser?.name || draftRecord.asesorTujuanNama || 'Asesor Penguji';

    if (
      selectedChoice === 'Tidak Memenuhi Syarat' &&
      !draftRecord.catatanRekomendasiAsesor?.trim()
    ) {
      setFormError(
        'Harap isi catatan rekomendasi Asesor ketika menyatakan bukti belum memenuhi syarat.'
      );
      return;
    }

    const isApproved = selectedChoice === 'Diterima / Lanjut ke APL-02';

    const updated: APL01Data = {
      ...draftRecord,
      rekomendasiAsesor: selectedChoice,
      lanjutKeApl02: isApproved,
      tanggalReviewAsesor: today,
      direviewOlehAsesor: reviewerName,
      catatanRekomendasiAsesor:
        draftRecord.catatanRekomendasiAsesor?.trim() ||
        (isApproved
          ? 'Bukti APL-01 sudah sesuai dan disetujui untuk melanjutkan ke tahap APL-02 (Asesmen Mandiri).'
          : 'Bukti APL-01 belum memenuhi syarat.')
    };

    onSaveReview(updated);
    setLastSavedRecord(updated);
    closeReviewModal();

    setAlertState({
      isOpen: true,
      type: isApproved ? 'success' : 'warning',
      title: isApproved
        ? 'Rekomendasi Disimpan — Lanjut ke APL-02 Dibuka!'
        : 'Rekomendasi Review Asesor Disimpan',
      message: isApproved
        ? `Bukti APL-01 atas nama ${updated.namaLengkap} dinyatakan sesuai. Akses FR.APL.02 (Asesmen Mandiri) untuk akun Asesi tersebut kini terbuka.`
        : `Status review untuk ${updated.namaLengkap} disimpan sebagai "Tidak Memenuhi Syarat" beserta catatan Asesor.`
    });
  };

  const bulkPrintItems = useMemo(() => {
    if (selectedPrintIds.length > 0) {
      return forwardedSubmissions.filter((s) => selectedPrintIds.includes(s.id));
    }
    return filteredList;
  }, [selectedPrintIds, forwardedSubmissions, filteredList]);

  const allFilteredSelected =
    filteredList.length > 0 && filteredList.every((item) => selectedPrintIds.includes(item.id));

  const toggleSelectPrintItem = (id: string) => {
    setSelectedPrintIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAllFiltered = () => {
    if (allFilteredSelected) {
      const filteredSet = new Set(filteredList.map((f) => f.id));
      setSelectedPrintIds((prev) => prev.filter((id) => !filteredSet.has(id)));
    } else {
      const merged = new Set([...selectedPrintIds, ...filteredList.map((f) => f.id)]);
      setSelectedPrintIds(Array.from(merged));
    }
  };

  const handleExportPdf = async (targetItems: APL01Data[]) => {
    if (targetItems.length === 0 || isExportingPdf) return;
    setIsExportingPdf(true);
    try {
      const exportedFilename =
        targetItems.length === 1
          ? await exportFrApl01FormPdf(targetItems[0], skemaList)
          : await exportApl01ArchivePdf(
              targetItems,
              skemaList,
              asesorList,
              matchedAsesor?.nama || currentUser?.name || 'Asesor Penguji'
            );
      setAlertState({
        isOpen: true,
        type: 'success',
        title: 'PDF FR.APL.01 Berhasil Diunduh',
        message: `File ${exportedFilename} (${targetItems.length} pemohon, format resmi FR.APL.01) telah diekspor dan diunduh.`
      });
    } catch (err) {
      setAlertState({
        isOpen: true,
        type: 'error',
        title: 'Gagal Mengekspor PDF',
        message:
          err instanceof Error
            ? err.message
            : 'Terjadi kesalahan saat membuat file PDF FR.APL.01.'
      });
    } finally {
      setIsExportingPdf(false);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Header Banner */}
      <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold">
            <ClipboardCheck className="w-3.5 h-3.5" />
            <span>Review Asesor Kompetensi — Persetujuan Lanjut APL-02</span>
          </div>
          <h2 className="text-xl font-extrabold text-gray-900 tracking-tight">
            APL 01 — Daftar Asesi yang Ditugaskan
          </h2>
          <p className="text-xs text-gray-600 max-w-3xl">
            Tinjau bukti persyaratan APL-01 yang telah divalidasi Admin LSP dan berikan{' '}
            <strong>Rekomendasi Review dari Asesor</strong> sebagai dasar bahwa bukti APL-01 sudah sesuai sehingga Asesi dapat melanjutkan ke{' '}
            <strong>FR.APL.02 (Asesmen Mandiri)</strong>.
          </p>
        </div>

        <div className="flex flex-col sm:items-end gap-2 shrink-0">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold bg-slate-50 border border-gray-200 px-3 py-2 rounded-xl">
            <span className="px-2 py-0.5 rounded bg-white border border-gray-200 text-gray-600">
              Validasi Admin
            </span>
            <ArrowRight className="w-3.5 h-3.5 text-gray-400" />
            <span className="px-2 py-0.5 rounded bg-emerald-600 text-white">
              Rekomendasi Asesor
            </span>
            <ArrowRight className="w-3.5 h-3.5 text-gray-400" />
            <span className="px-2 py-0.5 rounded bg-blue-50 border border-blue-200 text-[#0D6EFD]">
              Buka APL-02 Asesi
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isAsesorRole && (
              <>
                <span className="text-[11px] text-gray-500 font-medium">
                  Asesor Aktif:{' '}
                  <strong className="text-gray-800">
                    {matchedAsesor?.nama || currentUser?.name}
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={() => setOnlyAssignedToMe((v) => !v)}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors ${
                    onlyAssignedToMe
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-gray-100 text-gray-700 border-gray-200'
                  }`}
                >
                  {onlyAssignedToMe ? 'Filter: Tugas Saya' : 'Filter: Semua Diteruskan'}
                </button>
              </>
            )}

            {bulkPrintItems.length > 0 && (
              <button
                type="button"
                onClick={() => handleExportPdf(bulkPrintItems)}
                disabled={isExportingPdf}
                className="px-3.5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-sm inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 whitespace-nowrap"
              >
                <Printer className="w-4 h-4" />
                <span>
                  {isExportingPdf
                    ? 'Mengekspor PDF...'
                    : selectedPrintIds.length > 0
                      ? `Cetak PDF APL-01 (${selectedPrintIds.length} Terpilih)`
                      : `Cetak PDF APL-01 (${bulkPrintItems.length})`}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Post-Save Quick Print Banner */}
      {lastSavedRecord && (
        <div className="bg-emerald-50/80 border border-emerald-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div className="space-y-0.5">
              <p className="font-extrabold text-emerald-950">
                Rekomendasi Asesor Tersimpan — PDF FR.APL.01 Siap Dicetak
              </p>
              <p className="text-[11px] text-emerald-800">
                Hasil review untuk <strong>{lastSavedRecord.namaLengkap}</strong> ({lastSavedRecord.noPermohonan}) telah diperbarui. Unduh formulir resmi{' '}
                <code className="bg-white/80 px-1.5 py-0.5 rounded border border-emerald-200 font-mono text-[10px]">
                  {buildApl01ArchiveFilename([lastSavedRecord]).replace('Arsip_', '')}
                </code>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => handleExportPdf([lastSavedRecord])}
            disabled={isExportingPdf}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs inline-flex items-center gap-1.5 shadow-sm shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Cetak PDF APL-01</span>
          </button>
        </div>
      )}

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => setReviewFilter('all')}
          className={`text-left bg-white p-4 rounded-2xl border transition-all shadow-sm ${
            reviewFilter === 'all'
              ? 'border-[#0D6EFD] ring-2 ring-blue-100'
              : 'border-gray-200 hover:border-blue-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">
              Asesi Ditugaskan
            </span>
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-[#0D6EFD] flex items-center justify-center">
              <UserCheck className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-gray-900 mt-2 tabular-nums">
            {stats.total}
          </p>
          <p className="text-[11px] text-gray-500 mt-0.5">Lolos validasi awal Admin</p>
        </button>

        <button
          type="button"
          onClick={() => setReviewFilter('waiting')}
          className={`text-left bg-white p-4 rounded-2xl border transition-all shadow-sm ${
            reviewFilter === 'waiting'
              ? 'border-amber-500 ring-2 ring-amber-100'
              : 'border-gray-200 hover:border-amber-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">
              Menunggu Review
            </span>
            <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-amber-700 mt-2 tabular-nums">
            {stats.waiting}
          </p>
          <p className="text-[11px] text-gray-500 mt-0.5">Perlu rekomendasi Asesor</p>
        </button>

        <button
          type="button"
          onClick={() => setReviewFilter('approved')}
          className={`text-left bg-white p-4 rounded-2xl border transition-all shadow-sm ${
            reviewFilter === 'approved'
              ? 'border-emerald-600 ring-2 ring-emerald-100'
              : 'border-gray-200 hover:border-emerald-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">
              Lanjut ke APL-02
            </span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-emerald-700 mt-2 tabular-nums">
            {stats.approved}
          </p>
          <p className="text-[11px] text-gray-500 mt-0.5">Bukti APL-01 sudah sesuai</p>
        </button>

        <button
          type="button"
          onClick={() => setReviewFilter('rejected')}
          className={`text-left bg-white p-4 rounded-2xl border transition-all shadow-sm ${
            reviewFilter === 'rejected'
              ? 'border-rose-500 ring-2 ring-rose-100'
              : 'border-gray-200 hover:border-rose-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">
              Belum Memenuhi
            </span>
            <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
              <XCircle className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-rose-700 mt-2 tabular-nums">
            {stats.rejected}
          </p>
          <p className="text-[11px] text-gray-500 mt-0.5">Ditunda untuk peninjauan</p>
        </button>
      </div>

      {/* Table Section */}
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
              value={reviewFilter}
              onChange={(e) => setReviewFilter(e.target.value as ReviewFilter)}
              className="px-3 py-2 text-xs bg-gray-50 border border-gray-200 rounded-xl font-semibold text-gray-700 focus:outline-none focus:border-[#0D6EFD]"
            >
              <option value="all">Semua Status Review</option>
              <option value="waiting">Menunggu Review Asesor</option>
              <option value="approved">Diterima / Lanjut ke APL-02</option>
              <option value="rejected">Tidak Memenuhi Syarat</option>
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

            {(searchQuery || reviewFilter !== 'all' || skemaFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setReviewFilter('all');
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
          <table className="w-full text-left border-collapse text-xs min-w-[960px]">
            <thead>
              <tr className="bg-slate-50 border-b border-gray-200 text-[11px] font-bold text-gray-600 uppercase">
                <th className="py-3 px-3 w-10 text-center">
                  <button
                    type="button"
                    onClick={toggleSelectAllFiltered}
                    className="inline-flex items-center justify-center text-gray-500 hover:text-[#0D6EFD]"
                    title="Pilih Semua untuk Cetak PDF APL-01"
                  >
                    {allFilteredSelected ? (
                      <CheckSquare className="w-4 h-4 text-[#0D6EFD]" />
                    ) : (
                      <Square className="w-4 h-4" />
                    )}
                  </button>
                </th>
                <th className="py-3 px-4">No. Permohonan &amp; Tgl Diteruskan</th>
                <th className="py-3 px-4">Asesi yang Ditugaskan</th>
                <th className="py-3 px-4">Skema &amp; Asesor Penguji</th>
                <th className="py-3 px-4">Bukti Tervalidasi Admin</th>
                <th className="py-3 px-4">Rekomendasi Review Asesor</th>
                <th className="py-3 px-4 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredList.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-gray-500">
                    {isAsesorRole && onlyAssignedToMe
                      ? 'Belum ada permohonan APL-01 yang ditugaskan kepada Anda atau sesuai filter saat ini.'
                      : 'Tidak ada data permohonan APL-01 yang sesuai dengan filter.'}
                  </td>
                </tr>
              ) : (
                filteredList.map((item) => {
                  const status = getEffectiveRekomendasi(item);
                  const mainDocsCount = APL01_MAIN_DOC_DEFS.filter((d) =>
                    Boolean(item.fileUrls?.[d.key])
                  ).length;
                  const extraDocsCount = (item.dokumenTambahan || []).length;
                  const isRowSelected = selectedPrintIds.includes(item.id);

                  return (
                    <tr
                      key={item.id}
                      className={`hover:bg-emerald-50/20 transition-colors ${
                        isRowSelected ? 'bg-emerald-50/30' : ''
                      }`}
                    >
                      <td className="py-3.5 px-3 align-top text-center">
                        <button
                          type="button"
                          onClick={() => toggleSelectPrintItem(item.id)}
                          className="inline-flex items-center justify-center text-gray-400 hover:text-[#0D6EFD] mt-0.5"
                          title="Pilih untuk Cetak Massal PDF APL-01"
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
                          Diteruskan: {item.tanggalDiteruskan || item.tanggalPermohonan}
                        </p>
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        <p className="font-bold text-gray-900">{item.namaLengkap}</p>
                        <p className="text-[11px] text-gray-500 tabular-nums">{item.npmNik}</p>
                        <p className="text-[11px] text-gray-400">{item.kualifikasiPendidikan}</p>
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        <p className="font-semibold text-gray-800 max-w-[230px]">
                          {item.namaSkema}
                        </p>
                        <p className="text-[11px] text-blue-700 font-medium mt-0.5">
                          Asesor: {item.asesorTujuanNama || '-'}
                        </p>
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-[10px] tabular-nums">
                            {mainDocsCount}/5 Bukti Utama Valid
                          </span>
                          {extraDocsCount > 0 && (
                            <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 font-semibold text-[10px] tabular-nums">
                              +{extraDocsCount} Tambahan
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-gray-500 mt-1 line-clamp-1 max-w-[220px]">
                          {item.catatanVerifikator || 'Tervalidasi oleh Admin LSP'}
                        </p>
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        {status === 'Diterima / Lanjut ke APL-02' ? (
                          <div className="space-y-1">
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-[11px]">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Diterima • Lanjut APL-02
                            </span>
                            {item.tanggalReviewAsesor && (
                              <p className="text-[10px] text-gray-500 tabular-nums">
                                Direview: {item.tanggalReviewAsesor}
                              </p>
                            )}
                          </div>
                        ) : status === 'Tidak Memenuhi Syarat' ? (
                          <div className="space-y-1">
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 font-bold text-[11px]">
                              <XCircle className="w-3.5 h-3.5" /> Tidak Memenuhi Syarat
                            </span>
                            {item.tanggalReviewAsesor && (
                              <p className="text-[10px] text-gray-500 tabular-nums">
                                Direview: {item.tanggalReviewAsesor}
                              </p>
                            )}
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 font-bold text-[11px]">
                            <Clock className="w-3.5 h-3.5" /> Menunggu Review
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 align-top text-center">
                        <div className="flex flex-wrap items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openReviewModal(item)}
                            className={`px-3 py-1.5 rounded-xl font-bold text-[11px] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                              status === 'Menunggu Review'
                                ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm'
                                : 'bg-slate-100 hover:bg-slate-200 text-gray-800 border border-gray-200'
                            }`}
                          >
                            <ClipboardCheck className="w-3.5 h-3.5" />
                            {status === 'Menunggu Review'
                              ? 'Review & Rekomendasi'
                              : 'Lihat / Ubah Review'}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleExportPdf([item])}
                            disabled={isExportingPdf}
                            className="px-2.5 py-1.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-800 border border-gray-300 font-bold text-[11px] inline-flex items-center gap-1 transition-colors whitespace-nowrap disabled:opacity-50"
                            title="Cetak PDF Resmi FR.APL.01"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>Cetak PDF APL-01</span>
                          </button>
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

      {/* MODAL REVIEW ASESOR */}
      {draftRecord && (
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
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                    Lolos Validasi Admin ({draftRecord.tanggalValidasiAdmin || '-'})
                  </span>
                </div>
                <h3 className="text-base sm:text-lg font-extrabold text-gray-900 mt-1">
                  Rekomendasi Review Asesor — {draftRecord.namaLengkap}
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

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-6 text-xs">
              {/* Biodata & Catatan Admin */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 bg-slate-50/70 border border-gray-200 rounded-xl p-4">
                <div className="space-y-1">
                  <p className="text-[10px] font-bold uppercase text-gray-400 tracking-wider">
                    Identitas Pemohon
                  </p>
                  <p className="font-bold text-gray-900">{draftRecord.namaLengkap}</p>
                  <p className="text-gray-600">{draftRecord.email}</p>
                  <p className="text-gray-600 tabular-nums">HP: {draftRecord.noHp}</p>
                  <p className="text-gray-500">{draftRecord.kualifikasiPendidikan}</p>
                </div>

                <div className="space-y-1">
                  <p className="text-[10px] font-bold uppercase text-gray-400 tracking-wider">
                    Ringkasan Validasi Admin LSP
                  </p>
                  <p className="font-semibold text-emerald-700">
                    Diverifikasi oleh: {draftRecord.validatedBy || 'Administrator LSP'}
                  </p>
                  <p className="text-gray-600">
                    Tujuan Asesmen: {draftRecord.tujuanAsesmen}
                  </p>
                  <p className="text-gray-600 italic">
                    "{draftRecord.catatanVerifikator || 'Dokumen bukti lengkap & valid.'}"
                  </p>
                </div>

                <div className="space-y-1">
                  <p className="text-[10px] font-bold uppercase text-gray-400 tracking-wider">
                    Tanda Tangan Pemohon (Asesi)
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
                      Tanda tangan digital tidak tersedia
                    </div>
                  )}
                </div>
              </div>

              {/* Bukti Persyaratan & Dokumen Tambahan */}
              <div className="space-y-3">
                <h4 className="font-bold text-sm text-gray-900">
                  1. Bukti Kelengkapan Persyaratan APL-01 (Tervalidasi Admin)
                </h4>
                <div className="overflow-x-auto border border-gray-200 rounded-xl">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-gray-200 text-[11px] font-bold text-gray-700 uppercase">
                        <th className="py-2.5 px-3">Jenis Dokumen Bukti</th>
                        <th className="py-2.5 px-3">Berkas Terunggah</th>
                        <th className="py-2.5 px-3">Validasi Admin</th>
                        <th className="py-2.5 px-3 text-center w-28">Pratinjau</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {APL01_MAIN_DOC_DEFS.map((def) => {
                        const fileName = draftRecord.fileUrls?.[def.key];
                        const meta = draftRecord.filePreviews?.[def.key];
                        const adminCheck = draftRecord.validasiDokumen?.[def.key];

                        return (
                          <tr key={def.key} className="hover:bg-slate-50/50">
                            <td className="py-2.5 px-3 font-semibold text-gray-900">
                              {def.label}
                            </td>
                            <td className="py-2.5 px-3">
                              {fileName ? (
                                <div>
                                  <p className="font-medium text-gray-800 flex items-center gap-1.5">
                                    <FileText className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                                    <span>{fileName}</span>
                                  </p>
                                  {meta?.fileSize && (
                                    <p className="text-[10px] text-gray-500 tabular-nums">
                                      {formatBytes(meta.fileSize)} · {meta.uploadedAt || '-'}
                                    </p>
                                  )}
                                </div>
                              ) : (
                                <span className="text-[11px] text-gray-400 italic">
                                  Tidak dilampirkan
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3">
                              {fileName ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-[10px]">
                                  <CheckCircle2 className="w-3 h-3" />
                                  {adminCheck?.status || 'Valid'}
                                </span>
                              ) : (
                                <span className="text-[11px] text-gray-400">-</span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              {fileName ? (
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
                                  className="px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 font-semibold text-[11px] inline-flex items-center gap-1"
                                >
                                  <Eye className="w-3.5 h-3.5" /> Lihat
                                </button>
                              ) : (
                                <span className="text-gray-300">—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}

                      {(draftRecord.dokumenTambahan || []).map((doc) => (
                        <tr key={doc.id} className="hover:bg-slate-50/50 bg-blue-50/10">
                          <td className="py-2.5 px-3">
                            <p className="font-semibold text-gray-900">{doc.judul}</p>
                            <span className="text-[10px] text-blue-700 font-medium">
                              Dokumen Tambahan · {doc.kategori}
                            </span>
                          </td>
                          <td className="py-2.5 px-3">
                            <p className="font-medium text-gray-800 flex items-center gap-1.5">
                              <FileText className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                              <span>{doc.fileName}</span>
                            </p>
                            <p className="text-[10px] text-gray-500 tabular-nums">
                              {formatBytes(doc.fileSize)} · {doc.uploadedAt}
                            </p>
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-[10px]">
                              <CheckCircle2 className="w-3 h-3" />
                              {draftRecord.validasiDokumenTambahan?.[doc.id]?.status || 'Valid'}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-center">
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
                              className="px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 font-semibold text-[11px] inline-flex items-center gap-1"
                            >
                              <Eye className="w-3.5 h-3.5" /> Lihat
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Panel Rekomendasi Review dari Asesor */}
              <div className="bg-emerald-50/40 border border-emerald-200 rounded-2xl p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-5 h-5 text-emerald-600" />
                    <div>
                      <h4 className="font-bold text-sm text-gray-900">
                        2. Rekomendasi Review dari Asesor (FR.APL.01)
                      </h4>
                      <p className="text-[11px] text-gray-600">
                        Rekomendasi "Diterima / Lanjut ke APL-02" menjadi bukti bahwa APL-01 sudah sesuai dan mengaktifkan menu Asesmen Mandiri (APL-02) di portal Asesi.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleApplyRecommendationTemplate(selectedChoice)}
                    className="px-3 py-1.5 rounded-lg bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-[11px] inline-flex items-center gap-1 shrink-0"
                  >
                    <Sparkles className="w-3.5 h-3.5" /> Isi Template Catatan
                  </button>
                </div>

                {/* Pilihan Rekomendasi */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedChoice('Diterima / Lanjut ke APL-02');
                      setFormError('');
                    }}
                    className={`text-left p-4 rounded-xl border-2 transition-all space-y-1 ${
                      selectedChoice === 'Diterima / Lanjut ke APL-02'
                        ? 'bg-white border-emerald-600 ring-2 ring-emerald-100 shadow-sm'
                        : 'bg-white/70 border-gray-200 hover:border-emerald-300'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-xs text-emerald-800 flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        Diterima — Bukti APL-01 Sudah Sesuai
                      </span>
                      <span
                        className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                          selectedChoice === 'Diterima / Lanjut ke APL-02'
                            ? 'border-emerald-600 bg-emerald-600'
                            : 'border-gray-300'
                        }`}
                      >
                        {selectedChoice === 'Diterima / Lanjut ke APL-02' && (
                          <span className="w-1.5 h-1.5 rounded-full bg-white" />
                        )}
                      </span>
                    </div>
                    <p className="text-[11px] text-gray-600">
                      Direkomendasikan melanjutkan ke tahap <strong>FR.APL.02 (Asesmen Mandiri)</strong> pada portal Asesi.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedChoice('Tidak Memenuhi Syarat');
                      setFormError('');
                    }}
                    className={`text-left p-4 rounded-xl border-2 transition-all space-y-1 ${
                      selectedChoice === 'Tidak Memenuhi Syarat'
                        ? 'bg-white border-rose-600 ring-2 ring-rose-100 shadow-sm'
                        : 'bg-white/70 border-gray-200 hover:border-rose-300'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-xs text-rose-800 flex items-center gap-1.5">
                        <XCircle className="w-4 h-4 text-rose-600" />
                        Tidak Memenuhi Syarat (Tunda APL-02)
                      </span>
                      <span
                        className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                          selectedChoice === 'Tidak Memenuhi Syarat'
                            ? 'border-rose-600 bg-rose-600'
                            : 'border-gray-300'
                        }`}
                      >
                        {selectedChoice === 'Tidak Memenuhi Syarat' && (
                          <span className="w-1.5 h-1.5 rounded-full bg-white" />
                        )}
                      </span>
                    </div>
                    <p className="text-[11px] text-gray-600">
                      Bukti belum sesuai kriteria kompetensi skema. Akses APL-02 Asesi belum dapat dibuka.
                    </p>
                  </button>
                </div>

                {/* Catatan & Tanda Tangan Asesor */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-1">
                  <div>
                    <label className="block text-[11px] font-bold text-gray-700 mb-1">
                      Catatan Rekomendasi Asesor
                    </label>
                    <textarea
                      rows={5}
                      value={draftRecord.catatanRekomendasiAsesor || ''}
                      onChange={(e) => {
                        setDraftRecord({
                          ...draftRecord,
                          catatanRekomendasiAsesor: e.target.value
                        });
                        setFormError('');
                      }}
                      placeholder="Tuliskan catatan review bukti APL-01 dan alasan rekomendasi untuk Asesi..."
                      className="w-full p-3 text-xs bg-white border border-gray-300 rounded-xl focus:outline-none focus:border-emerald-600"
                    />
                  </div>

                  <div>
                    <SignaturePad
                      initialValue={draftRecord.tandaTanganAsesor}
                      onSave={(dataUrl) =>
                        setDraftRecord({ ...draftRecord, tandaTanganAsesor: dataUrl })
                      }
                      label="Tanda Tangan Asesor Penguji"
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

            {/* Modal Footer */}
            <div className="px-6 py-4 bg-slate-50 border-t border-gray-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={closeReviewModal}
                  className="px-4 py-2 text-xs font-semibold text-gray-700 bg-white border border-gray-300 hover:bg-gray-100 rounded-xl"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={() => handleExportPdf([draftRecord])}
                  disabled={isExportingPdf}
                  className="px-4 py-2 text-xs font-bold text-gray-700 bg-gray-100 hover:bg-gray-200 border border-gray-300 rounded-xl inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Printer className="w-4 h-4" />
                  <span>Cetak PDF APL-01</span>
                </button>
              </div>

              <button
                type="button"
                onClick={handleSaveAsesorReview}
                className={`px-5 py-2.5 text-xs font-bold text-white rounded-xl shadow-md inline-flex items-center gap-2 transition-colors ${
                  selectedChoice === 'Diterima / Lanjut ke APL-02'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                <CheckCircle2 className="w-4 h-4" />
                {selectedChoice === 'Diterima / Lanjut ke APL-02'
                  ? 'Simpan Rekomendasi & Buka APL-02 Asesi'
                  : 'Simpan Rekomendasi (Tidak Memenuhi Syarat)'}
              </button>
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
                    Dokumen bukti telah tervalidasi oleh Admin LSP dan diteruskan untuk peninjauan Asesor.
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
