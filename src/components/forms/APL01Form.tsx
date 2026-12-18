import React, { useState, useEffect, useMemo } from 'react';
import {
  User as UserIcon,
  CheckCircle2,
  FileCheck,
  Send,
  Printer,
  Eye,
  ShieldCheck,
  FilePlus2,
  Trash2,
  Upload,
  FileText,
  X,
  Clock,
  AlertCircle,
  ArrowRight
} from 'lucide-react';
import { INITIAL_APL01 } from '../../data/mockData';
import {
  APL01Data,
  APL01ExtraDoc,
  Asesi,
  Asesor,
  AsesorSkemaRelation,
  SkemaSertifikasi,
  User
} from '../../types';
import { Dropzone, DropzoneUploadPayload } from '../common/Dropzone';
import { SignaturePad } from '../common/SignaturePad';
import { SweetAlert } from '../common/SweetAlert';
import { APL01_MAIN_DOC_DEFS } from '../../utils/apl01Storage';
import { exportFrApl01FormPdf } from '../../utils/apl01PdfExport';
import { getSkemasForRole } from '../../utils/skemaAccess';

interface APL01FormProps {
  currentUser?: User | null;
  skemaList?: SkemaSertifikasi[];
  asesiList?: Asesi[];
  asesorList?: Asesor[];
  asesorSkemaList?: AsesorSkemaRelation[];
  submissions?: APL01Data[];
  onSaveSubmission?: (data: APL01Data) => void;
  onNavigateToApl02?: () => void;
}

type MainDocKey =
  | 'ktpKtm'
  | 'transkripNilai'
  | 'pasFoto'
  | 'sertifikatPelatihan'
  | 'portofolio';

interface PreviewDocState {
  fileName: string;
  dataUrl?: string;
  fileType?: string;
  fileSize?: number;
  label?: string;
}

const buildInitialApl01ForUser = (
  currentUser?: User | null,
  asesiList: Asesi[] = [],
  skemaList: SkemaSertifikasi[] = []
): APL01Data => {
  if (!currentUser || currentUser.role !== 'asesi') {
    return INITIAL_APL01;
  }

  const matchedAsesi = asesiList.find(
    (a) =>
      (currentUser.asesiId && a.id === currentUser.asesiId) ||
      (currentUser.npmNidn &&
        (a.npm === currentUser.npmNidn || a.nik === currentUser.npmNidn)) ||
      (currentUser.email && a.email.toLowerCase() === currentUser.email.toLowerCase()) ||
      a.nama.toLowerCase() === currentUser.name.toLowerCase()
  );

  // Demo Rizky user retains seeded mock APL-01
  if (
    currentUser.id === 'USR-ASI-01' ||
    matchedAsesi?.id === 'ASI-2026-001'
  ) {
    return {
      ...INITIAL_APL01,
      fileUrls: {
        ...INITIAL_APL01.fileUrls,
        sertifikatPelatihan:
          INITIAL_APL01.fileUrls.sertifikatPelatihan || 'Sertifikat_Pelatihan_Rizky.pdf'
      },
      dokumenTambahan: INITIAL_APL01.dokumenTambahan || []
    };
  }

  const activeSkemaPool = skemaList.filter((s) => s.status === 'Aktif');
  const defaultSkema =
    skemaList.find((s) => s.id === matchedAsesi?.skemaId) ||
    activeSkemaPool[0] ||
    skemaList[0];

  return {
    id: `APL01-${currentUser.id}`,
    noPermohonan: `APL01/LSP-UNINDRA/${new Date().getFullYear()}/${String(new Date().getMonth() + 1).padStart(2, '0')}/${String(matchedAsesi?.no || 1).padStart(3, '0')}`,
    asesiId: matchedAsesi?.id || currentUser.asesiId || currentUser.id,
    namaLengkap: matchedAsesi?.nama || currentUser.name || '',
    npmNik:
      matchedAsesi?.nik && matchedAsesi?.npm && matchedAsesi.nik !== matchedAsesi.npm
        ? `${matchedAsesi.npm} / ${matchedAsesi.nik}`
        : matchedAsesi?.nik || matchedAsesi?.npm || currentUser.npmNidn || '',
    tempatTglLahir: '',
    jenisKelamin: 'Laki-Laki',
    kebangsaan: 'Indonesia',
    alamatRumah: matchedAsesi?.alamatTinggal || matchedAsesi?.alamatKtp || '',
    kodePos: '',
    noHp: matchedAsesi?.phone || '',
    email: matchedAsesi?.email || currentUser.email || '',
    kualifikasiPendidikan:
      matchedAsesi?.pendidikan || matchedAsesi?.prodi || currentUser.prodi || 'S1',
    namaInstansi: 'Universitas Indraprasta PGRI (UNINDRA)',
    jabatan: matchedAsesi?.pekerjaan || 'Mahasiswa / Peserta Sertifikasi',
    skemaId: matchedAsesi?.skemaId || defaultSkema?.id || 'SKM-001',
    namaSkema:
      matchedAsesi?.namaSkema ||
      defaultSkema?.namaSkema ||
      'Pemrogram Web (Junior Web Developer)',
    tujuanAsesmen: 'Sertifikasi',
    dokumenPersyaratan: {
      ktpKtm: false,
      transkripNilai: false,
      pasFoto: false,
      sertifikatPelatihan: false,
      portofolio: false
    },
    fileUrls: {},
    filePreviews: {},
    dokumenTambahan: [],
    tandaTanganAsesi: '',
    statusVerifikasi: 'Pending',
    catatanVerifikator: 'Silakan lengkapi biodata dan unggah seluruh dokumen persyaratan APL-01.',
    tanggalPermohonan: new Date().toISOString().slice(0, 10)
  };
};

const loadStoredApl01 = (
  storageKey: string,
  fallback: APL01Data
): APL01Data => {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && parsed.id) {
      return {
        ...fallback,
        ...parsed,
        dokumenPersyaratan: {
          ...fallback.dokumenPersyaratan,
          ...(parsed.dokumenPersyaratan || {})
        },
        fileUrls: {
          ...fallback.fileUrls,
          ...(parsed.fileUrls || {})
        },
        filePreviews: {
          ...(fallback.filePreviews || {}),
          ...(parsed.filePreviews || {})
        },
        dokumenTambahan: Array.isArray(parsed.dokumenTambahan)
          ? parsed.dokumenTambahan
          : fallback.dokumenTambahan || []
      };
    }
    return fallback;
  } catch {
    return fallback;
  }
};

const formatBytes = (bytes?: number): string => {
  if (!bytes || bytes <= 0) return '-';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

export const APL01Form: React.FC<APL01FormProps> = ({
  currentUser,
  skemaList = [],
  asesiList = [],
  asesorList = [],
  asesorSkemaList = [],
  submissions = [],
  onSaveSubmission,
  onNavigateToApl02
}) => {
  const isAsesiRole = currentUser?.role === 'asesi';

  const storageKey = useMemo(() => {
    if (currentUser?.role === 'asesi') {
      const uid = currentUser.asesiId || currentUser.id || currentUser.username || 'asesi_default';
      return `lsp_unindra_apl01_v1_${uid}`;
    }
    return 'lsp_unindra_apl01_v1_admin_active';
  }, [currentUser?.role, currentUser?.asesiId, currentUser?.id, currentUser?.username]);

  const matchingSubmission = useMemo(() => {
    if (!submissions || submissions.length === 0) return undefined;
    if (currentUser?.role === 'asesi') {
      const targetAsesi = asesiList.find(
        (a) =>
          (currentUser.asesiId && a.id === currentUser.asesiId) ||
          (currentUser.npmNidn &&
            (a.npm === currentUser.npmNidn || a.nik === currentUser.npmNidn)) ||
          (currentUser.email && a.email.toLowerCase() === currentUser.email.toLowerCase()) ||
          a.nama.toLowerCase() === currentUser.name.toLowerCase()
      );
      return submissions.find(
        (s) =>
          (targetAsesi && s.asesiId === targetAsesi.id) ||
          (currentUser.asesiId && s.asesiId === currentUser.asesiId) ||
          (currentUser.email && s.email.toLowerCase() === currentUser.email.toLowerCase())
      );
    }
    return undefined;
  }, [submissions, currentUser, asesiList]);

  const [aplData, setAplData] = useState<APL01Data>(() => {
    const fallback = buildInitialApl01ForUser(currentUser, asesiList, skemaList);
    const stored = loadStoredApl01(storageKey, fallback);
    if (matchingSubmission) {
      return {
        ...stored,
        ...matchingSubmission,
        filePreviews: {
          ...(stored.filePreviews || {}),
          ...(matchingSubmission.filePreviews || {})
        }
      };
    }
    return stored;
  });

  // Sync state when logged-in user / role or shared submission updates
  useEffect(() => {
    const fallback = buildInitialApl01ForUser(currentUser, asesiList, skemaList);
    const stored = loadStoredApl01(storageKey, fallback);
    if (matchingSubmission) {
      setAplData({
        ...stored,
        ...matchingSubmission,
        filePreviews: {
          ...(stored.filePreviews || {}),
          ...(matchingSubmission.filePreviews || {})
        }
      });
    } else {
      setAplData(stored);
    }
  }, [storageKey, matchingSubmission]);

  // Auto-persist APL-01 & uploaded documents in localStorage
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(aplData));
    } catch {
      // If dataUrl exceeds localStorage quota, store lightweight metadata without heavy base64
      try {
        const lightweight: APL01Data = {
          ...aplData,
          filePreviews: Object.fromEntries(
            Object.entries(aplData.filePreviews || {}).flatMap(([k, v]) =>
              v && typeof v === 'object' ? [[k, { ...v, dataUrl: undefined }]] : []
            )
          ),
          dokumenTambahan: (aplData.dokumenTambahan || []).map((d) => ({
            ...d,
            dataUrl: undefined
          }))
        };
        localStorage.setItem(storageKey, JSON.stringify(lightweight));
      } catch {
        // ignore storage quota errors
      }
    }
  }, [aplData, storageKey]);

  // Extra custom document form state (for ASESI to upload additional files)
  const [extraJudul, setExtraJudul] = useState('');
  const [extraKategori, setExtraKategori] =
    useState<APL01ExtraDoc['kategori']>('Sertifikat Pelatihan');
  const [pendingExtraUpload, setPendingExtraUpload] =
    useState<DropzoneUploadPayload | null>(null);
  const [extraResetKey, setExtraResetKey] = useState(0);
  const [extraError, setExtraError] = useState('');

  const [successAlertOpen, setSuccessAlertOpen] = useState(false);
  const [successTitle, setSuccessTitle] = useState('APL-01 Berhasil Disimpan!');
  const [successMessage, setSuccessMessage] = useState(
    'Formulir Permohonan Sertifikasi APL-01 dan dokumen unggahan Anda telah tersimpan dan siap dilanjutkan ke tahap APL-02 Asesmen Mandiri.'
  );
  const [previewDoc, setPreviewDoc] = useState<PreviewDocState | null>(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  const handlePrintPdf = async () => {
    if (isExportingPdf) return;
    setIsExportingPdf(true);
    try {
      await exportFrApl01FormPdf(aplData, skemaList);
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleMainDocUpload = (key: MainDocKey, payload: DropzoneUploadPayload) => {
    setAplData((prev) => {
      const nextUrls = { ...prev.fileUrls };
      const nextPreviews = { ...(prev.filePreviews || {}) };
      const nextChecks = { ...prev.dokumenPersyaratan };

      if (payload.fileName) {
        nextUrls[key] = payload.fileName;
        nextPreviews[key] = {
          fileName: payload.fileName,
          dataUrl: payload.dataUrl,
          fileSize: payload.fileSize,
          fileType: payload.fileType,
          uploadedAt: new Date().toISOString().slice(0, 10)
        };
        nextChecks[key] = true;
      } else {
        delete nextUrls[key];
        delete nextPreviews[key];
        nextChecks[key] = false;
      }

      return {
        ...prev,
        fileUrls: nextUrls,
        filePreviews: nextPreviews,
        dokumenPersyaratan: nextChecks
      };
    });
  };

  const handleAddExtraDocument = () => {
    setExtraError('');
    if (!pendingExtraUpload?.fileName) {
      setExtraError('Pilih atau seret file dokumen terlebih dahulu sebelum menambahkan.');
      return;
    }

    const newDoc: APL01ExtraDoc = {
      id: `DOC-${Date.now()}`,
      judul:
        extraJudul.trim() ||
        pendingExtraUpload.fileName.replace(/\.[^/.]+$/, '') ||
        'Dokumen Pendukung',
      kategori: extraKategori,
      fileName: pendingExtraUpload.fileName,
      fileSize: pendingExtraUpload.fileSize,
      fileType: pendingExtraUpload.fileType,
      dataUrl: pendingExtraUpload.dataUrl,
      uploadedAt: new Date().toISOString().slice(0, 10)
    };

    setAplData((prev) => ({
      ...prev,
      dokumenTambahan: [newDoc, ...(prev.dokumenTambahan || [])]
    }));

    setExtraJudul('');
    setPendingExtraUpload(null);
    setExtraResetKey((k) => k + 1);
  };

  const handleRemoveExtraDocument = (docId: string) => {
    setAplData((prev) => ({
      ...prev,
      dokumenTambahan: (prev.dokumenTambahan || []).filter((d) => d.id !== docId)
    }));
  };

  const mainDocKeys: MainDocKey[] = [
    'ktpKtm',
    'transkripNilai',
    'pasFoto',
    'sertifikatPelatihan',
    'portofolio'
  ];
  const uploadedMainCount = mainDocKeys.filter((k) => Boolean(aplData.fileUrls[k])).length;
  const requiredCompleteCount = (['ktpKtm', 'transkripNilai', 'pasFoto'] as MainDocKey[]).filter(
    (k) => Boolean(aplData.fileUrls[k])
  ).length;
  const extraDocs = aplData.dokumenTambahan || [];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isAsesiRole && requiredCompleteCount < 3) {
      setSuccessTitle('Dokumen Wajib Belum Lengkap');
      setSuccessMessage(
        `Data APL-01 tersimpan sebagai draf. Harap unggah minimal 3 dokumen wajib (KTP/KTM, Transkrip Nilai/Ijazah, dan Pas Foto) agar dapat diverifikasi Admin LSP (saat ini ${requiredCompleteCount}/3 terunggah).`
      );
      setSuccessAlertOpen(true);
      return;
    }

    const submittedData: APL01Data = isAsesiRole
      ? {
          ...aplData,
          statusVerifikasi:
            aplData.statusVerifikasi === 'Ditolak' ? 'Pending' : aplData.statusVerifikasi,
          diteruskanKeAsesor:
            aplData.statusVerifikasi === 'Ditolak' ? false : aplData.diteruskanKeAsesor,
          tanggalPermohonan:
            aplData.tanggalPermohonan || new Date().toISOString().slice(0, 10)
        }
      : aplData;

    setAplData(submittedData);
    if (onSaveSubmission) {
      onSaveSubmission(submittedData);
    }

    setSuccessTitle(
      isAsesiRole ? 'Permohonan & Dokumen APL-01 Terkirim!' : 'APL-01 Berhasil Disimpan!'
    );
    setSuccessMessage(
      isAsesiRole
        ? `Formulir APL-01 beserta ${uploadedMainCount} dokumen utama dan ${extraDocs.length} dokumen tambahan Anda telah dikirim ke antrean validasi Admin LSP.`
        : 'Formulir Permohonan Sertifikasi APL-01 telah diperbarui dan siap dilanjutkan ke tahap APL-02 Asesmen Mandiri.'
    );
    setSuccessAlertOpen(true);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Header Banner */}
      <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500">
            <span className="font-bold text-blue-700">FR.APL.01</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">No: {aplData.noPermohonan}</span>
            {isAsesiRole && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-amber-700">Portal Asesi (Unggah Dokumen)</span>
              </>
            )}
          </div>
          <h2 className="text-xl font-bold text-gray-900 mt-1">
            Permohonan Sertifikasi Kompetensi (APL-01)
          </h2>
          <p className="text-xs text-gray-500">
            Formulir pendaftaran sertifikasi kompetensi &amp; pengunggahan berkas persyaratan calon asesi.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handlePrintPdf}
            disabled={isExportingPdf}
            className="px-4 py-2 text-xs font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 disabled:opacity-60 rounded-xl transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Printer className="w-4 h-4" />
            {isExportingPdf ? 'Menyiapkan PDF...' : 'Cetak PDF APL-01'}
          </button>
        </div>
      </div>

      {/* Role ASESI Upload Progress Banner */}
      {isAsesiRole && (
        <div className="bg-blue-50/70 border border-blue-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
              <Upload className="w-4 h-4" />
            </div>
            <div className="space-y-0.5">
              <p className="font-bold text-blue-950">
                Upload Dokumen Persyaratan APL-01 — {currentUser?.name}
              </p>
              <p className="text-[11px] text-blue-800">
                Unggah berkas wajib (KTP/KTM, Transkrip/Ijazah, Pas Foto) serta sertifikat atau portofolio pendukung pada Bagian 2. Seluruh dokumen otomatis tersimpan di browser Anda.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 shrink-0 tabular-nums">
            <div className="text-right">
              <p className="font-bold text-blue-900">
                {uploadedMainCount} / 5 Dokumen Utama
              </p>
              <p className="text-[11px] text-blue-700">
                {extraDocs.length} dokumen tambahan · Wajib: {requiredCompleteCount}/3
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Role ASESI: Rekomendasi Asesor Lanjut ke APL-02 Callout */}
      {isAsesiRole && aplData.lanjutKeApl02 && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div className="space-y-0.5">
              <p className="font-extrabold text-emerald-950">
                Bukti APL-01 Sudah Sesuai — Direkomendasikan Lanjut ke APL-02
              </p>
              <p className="text-[11px] text-emerald-800">
                Asesor{' '}
                <strong>
                  {aplData.direviewOlehAsesor || aplData.asesorTujuanNama || 'Penguji'}
                </strong>{' '}
                telah menyetujui kelengkapan bukti APL-01 Anda
                {aplData.tanggalReviewAsesor ? ` (${aplData.tanggalReviewAsesor})` : ''}. Anda dapat melanjutkan ke Asesmen Mandiri (FR.APL.02).
              </p>
            </div>
          </div>
          {onNavigateToApl02 && (
            <button
              type="button"
              onClick={onNavigateToApl02}
              className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs inline-flex items-center gap-1.5 shadow-sm shrink-0 whitespace-nowrap"
            >
              <span>Lanjutkan ke APL 02</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* SECTION 1: BIODATA PESERTA (ASESI) */}
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 space-y-4">
          <div className="flex items-center gap-2 border-b border-gray-100 pb-3">
            <UserIcon className="w-5 h-5 text-blue-600" />
            <h3 className="font-bold text-base text-gray-900">
              Bagian 1 : Rincian Data Pemohon Sertifikasi
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Nama Lengkap Asesi</label>
              <input
                type="text"
                value={aplData.namaLengkap}
                onChange={(e) => setAplData({ ...aplData, namaLengkap: e.target.value })}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl focus:outline-none focus:border-blue-600"
              />
            </div>

            <div>
              <label className="block font-semibold text-gray-700 mb-1">NPM / NIK KTP</label>
              <input
                type="text"
                value={aplData.npmNik}
                onChange={(e) => setAplData({ ...aplData, npmNik: e.target.value })}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl focus:outline-none focus:border-blue-600 font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold text-gray-700 mb-1">Tempat, Tanggal Lahir</label>
              <input
                type="text"
                value={aplData.tempatTglLahir}
                onChange={(e) => setAplData({ ...aplData, tempatTglLahir: e.target.value })}
                placeholder="Contoh: Jakarta, 12 April 2002"
                className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl focus:outline-none focus:border-blue-600"
              />
            </div>

            <div>
              <label className="block font-semibold text-gray-700 mb-1">Jenis Kelamin</label>
              <select
                value={aplData.jenisKelamin}
                onChange={(e) =>
                  setAplData({ ...aplData, jenisKelamin: e.target.value as 'Laki-Laki' | 'Perempuan' })
                }
                className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl focus:outline-none focus:border-blue-600"
              >
                <option value="Laki-Laki">Laki-Laki</option>
                <option value="Perempuan">Perempuan</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-gray-700 mb-1">Alamat Rumah Lengkap</label>
              <input
                type="text"
                value={aplData.alamatRumah}
                onChange={(e) => setAplData({ ...aplData, alamatRumah: e.target.value })}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl focus:outline-none focus:border-blue-600"
              />
            </div>

            <div>
              <label className="block font-semibold text-gray-700 mb-1">No HP / Whatsapp &amp; Email</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  aria-label="No HP / Whatsapp"
                  value={aplData.noHp}
                  onChange={(e) => setAplData({ ...aplData, noHp: e.target.value })}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl focus:outline-none focus:border-blue-600"
                />
                <input
                  type="email"
                  aria-label="Email"
                  value={aplData.email}
                  onChange={(e) => setAplData({ ...aplData, email: e.target.value })}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl focus:outline-none focus:border-blue-600"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-gray-700 mb-1">Program Studi &amp; Instansi</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  aria-label="Program Studi"
                  value={aplData.kualifikasiPendidikan}
                  onChange={(e) =>
                    setAplData({ ...aplData, kualifikasiPendidikan: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl focus:outline-none focus:border-blue-600"
                />
                <input
                  type="text"
                  aria-label="Nama Instansi"
                  value={aplData.namaInstansi}
                  onChange={(e) => setAplData({ ...aplData, namaInstansi: e.target.value })}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl focus:outline-none focus:border-blue-600"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-gray-700 mb-1">Kebangsaan &amp; Kode Pos</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  aria-label="Kebangsaan"
                  value={aplData.kebangsaan}
                  onChange={(e) => setAplData({ ...aplData, kebangsaan: e.target.value })}
                  placeholder="Indonesia"
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl focus:outline-none focus:border-blue-600"
                />
                <input
                  type="text"
                  aria-label="Kode Pos Rumah"
                  value={aplData.kodePos}
                  onChange={(e) => setAplData({ ...aplData, kodePos: e.target.value })}
                  placeholder="Kode Pos (mis. 12530)"
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl focus:outline-none focus:border-blue-600 font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-gray-700 mb-1">Jabatan &amp; Alamat Kantor (Opsional)</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  aria-label="Jabatan"
                  value={aplData.jabatan}
                  onChange={(e) => setAplData({ ...aplData, jabatan: e.target.value })}
                  placeholder="Jabatan / Status"
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl focus:outline-none focus:border-blue-600"
                />
                <input
                  type="text"
                  aria-label="Alamat Kantor"
                  value={aplData.alamatKantor || ''}
                  onChange={(e) => setAplData({ ...aplData, alamatKantor: e.target.value })}
                  placeholder="Alamat Kantor / Kampus"
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl focus:outline-none focus:border-blue-600"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-gray-700 mb-1">Skema Sertifikasi Pilihan</label>
              {(() => {
                const selectableSkema = getSkemasForRole(
                  skemaList,
                  currentUser,
                  asesorList,
                  asesorSkemaList,
                  { activeOnly: true, preserveSelectedId: aplData.skemaId }
                );
                return selectableSkema.length > 0 ? (
                  <select
                    value={aplData.namaSkema}
                    onChange={(e) => {
                      const selected = selectableSkema.find((s) => s.namaSkema === e.target.value);
                      setAplData({
                        ...aplData,
                        skemaId: selected?.id || aplData.skemaId,
                        namaSkema: e.target.value
                      });
                    }}
                    className="w-full px-3 py-2 bg-blue-50/80 border border-blue-200 text-blue-900 font-bold rounded-xl focus:outline-none focus:border-blue-600"
                  >
                    {!selectableSkema.some((s) => s.namaSkema === aplData.namaSkema) && (
                      <option value={aplData.namaSkema}>{aplData.namaSkema}</option>
                    )}
                    {selectableSkema.map((s) => (
                      <option key={s.id} value={s.namaSkema}>
                        {s.kodeSkema ? `${s.kodeSkema} — ${s.namaSkema}` : s.namaSkema}
                        {s.status === 'Nonaktif' ? ' (Nonaktif - Riwayat)' : ''}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    readOnly
                    value={aplData.namaSkema}
                    className="w-full px-3 py-2 bg-blue-50/80 border border-blue-200 text-blue-900 font-bold rounded-xl"
                  />
                );
              })()}
            </div>

            <div>
              <label className="block font-semibold text-gray-700 mb-1">Tujuan Asesmen</label>
              <select
                value={aplData.tujuanAsesmen}
                onChange={(e) =>
                  setAplData({
                    ...aplData,
                    tujuanAsesmen: e.target.value as APL01Data['tujuanAsesmen']
                  })
                }
                className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl focus:outline-none focus:border-blue-600"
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
          </div>
        </div>

        {/* SECTION 2: UPLOAD DOKUMEN PERSYARATAN & BUKTI PENDUKUNG ASESI */}
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-3">
            <div className="flex items-center gap-2">
              <FileCheck className="w-5 h-5 text-emerald-600" />
              <h3 className="font-bold text-base text-gray-900">
                Bagian 2 : Kelengkapan &amp; Upload Dokumen Persyaratan (ASESI)
              </h3>
            </div>
            <div className="flex items-center gap-2 text-xs tabular-nums">
              {requiredCompleteCount >= 3 ? (
                <span className="text-emerald-700 font-semibold flex items-center gap-1">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  Dokumen Wajib Lengkap ({requiredCompleteCount}/3)
                </span>
              ) : (
                <span className="text-amber-700 font-semibold flex items-center gap-1">
                  <Clock className="w-4 h-4 shrink-0" />
                  Wajib Terunggah: {requiredCompleteCount}/3
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Dropzone
              label="1. Identitas KTP / Kartu Tanda Mahasiswa (KTM)"
              helperText="Wajib · PDF/JPG/PNG"
              initialFileName={aplData.fileUrls.ktpKtm}
              initialDataUrl={aplData.filePreviews?.ktpKtm?.dataUrl}
              initialFileSize={aplData.filePreviews?.ktpKtm?.fileSize}
              onFileUpload={(payload) => handleMainDocUpload('ktpKtm', payload)}
              onPreview={(info) =>
                setPreviewDoc({ ...info, label: 'Identitas KTP / KTM' })
              }
              required
            />
            <Dropzone
              label="2. Transkrip Nilai Akademik / Ijazah Terakhir"
              helperText="Wajib · PDF/JPG/PNG"
              initialFileName={aplData.fileUrls.transkripNilai}
              initialDataUrl={aplData.filePreviews?.transkripNilai?.dataUrl}
              initialFileSize={aplData.filePreviews?.transkripNilai?.fileSize}
              onFileUpload={(payload) => handleMainDocUpload('transkripNilai', payload)}
              onPreview={(info) =>
                setPreviewDoc({ ...info, label: 'Transkrip Nilai / Ijazah' })
              }
              required
            />
            <Dropzone
              label="3. Pas Foto 3x4 (Latar Belakang Merah)"
              helperText="Wajib · JPG/PNG/PDF"
              accept=".png,.jpg,.jpeg,.pdf"
              initialFileName={aplData.fileUrls.pasFoto}
              initialDataUrl={aplData.filePreviews?.pasFoto?.dataUrl}
              initialFileSize={aplData.filePreviews?.pasFoto?.fileSize}
              onFileUpload={(payload) => handleMainDocUpload('pasFoto', payload)}
              onPreview={(info) =>
                setPreviewDoc({ ...info, label: 'Pas Foto 3x4' })
              }
              required
            />
            <Dropzone
              label="4. Sertifikat Pelatihan / Surat Pengalaman Kerja"
              helperText="Pendukung · PDF/JPG/PNG"
              initialFileName={aplData.fileUrls.sertifikatPelatihan}
              initialDataUrl={aplData.filePreviews?.sertifikatPelatihan?.dataUrl}
              initialFileSize={aplData.filePreviews?.sertifikatPelatihan?.fileSize}
              onFileUpload={(payload) => handleMainDocUpload('sertifikatPelatihan', payload)}
              onPreview={(info) =>
                setPreviewDoc({ ...info, label: 'Sertifikat Pelatihan / Pengalaman Kerja' })
              }
            />
            <div className="md:col-span-2">
              <Dropzone
                label="5. Portofolio Karya / Bukti Hasil Kerja Kompetensi"
                helperText="Pendukung · PDF/JPG/PNG/ZIP"
                accept=".pdf,.png,.jpg,.jpeg,.zip"
                maxSizeMB={10}
                initialFileName={aplData.fileUrls.portofolio}
                initialDataUrl={aplData.filePreviews?.portofolio?.dataUrl}
                initialFileSize={aplData.filePreviews?.portofolio?.fileSize}
                onFileUpload={(payload) => handleMainDocUpload('portofolio', payload)}
                onPreview={(info) =>
                  setPreviewDoc({ ...info, label: 'Portofolio Karya' })
                }
              />
            </div>
          </div>

          {/* Unggah Dokumen Tambahan oleh ASESI */}
          <div className="pt-4 border-t border-gray-200 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                  <FilePlus2 className="w-4 h-4 text-blue-600" />
                  Unggah Dokumen Pendukung Tambahan ({extraDocs.length})
                </h4>
                <p className="text-[11px] text-gray-500">
                  Asesi dapat menambahkan dokumen pendukung lain seperti sertifikat kursus, surat keterangan kerja, surat rekomendasi, atau bukti proyek.
                </p>
              </div>
            </div>

            <div className="bg-slate-50 border border-gray-200 rounded-xl p-4 space-y-3 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    Nama / Judul Dokumen
                  </label>
                  <input
                    type="text"
                    value={extraJudul}
                    onChange={(e) => setExtraJudul(e.target.value)}
                    placeholder="Contoh: Sertifikat BNSP / Surat Keterangan Magang"
                    className="w-full px-3 py-2 bg-white border border-gray-300 rounded-xl focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    Kategori Dokumen
                  </label>
                  <select
                    value={extraKategori}
                    onChange={(e) =>
                      setExtraKategori(e.target.value as APL01ExtraDoc['kategori'])
                    }
                    className="w-full px-3 py-2 bg-white border border-gray-300 rounded-xl focus:outline-none focus:border-blue-600"
                  >
                    <option value="Sertifikat Pelatihan">Sertifikat Pelatihan</option>
                    <option value="Surat Pengalaman Kerja">Surat Pengalaman Kerja</option>
                    <option value="Ijazah / Transkrip">Ijazah / Transkrip</option>
                    <option value="Portofolio Karya">Portofolio Karya</option>
                    <option value="Dokumen Lainnya">Dokumen Lainnya</option>
                  </select>
                </div>
              </div>

              <Dropzone
                key={extraResetKey}
                label="Pilih File Dokumen Tambahan"
                accept=".pdf,.png,.jpg,.jpeg,.doc,.docx"
                maxSizeMB={10}
                onFileUpload={(payload) => {
                  setExtraError('');
                  setPendingExtraUpload(payload.fileName ? payload : null);
                }}
                onPreview={(info) =>
                  setPreviewDoc({
                    ...info,
                    label: extraJudul.trim() || extraKategori
                  })
                }
              />

              {extraError && (
                <p className="text-[11px] text-rose-600 font-medium flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{extraError}</span>
                </p>
              )}

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleAddExtraDocument}
                  className="px-4 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-sm transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <FilePlus2 className="w-4 h-4" /> Tambahkan Dokumen ke APL-01
                </button>
              </div>
            </div>

            {extraDocs.length > 0 && (
              <div className="overflow-x-auto border border-gray-200 rounded-xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-gray-200 text-[11px] font-bold text-gray-700 uppercase">
                      <th className="py-2.5 px-3 w-10">No</th>
                      <th className="py-2.5 px-3">Judul &amp; Nama File</th>
                      <th className="py-2.5 px-3">Kategori</th>
                      <th className="py-2.5 px-3">Ukuran / Tanggal</th>
                      <th className="py-2.5 px-3 text-center w-24">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {extraDocs.map((doc, idx) => (
                      <tr key={doc.id} className="hover:bg-blue-50/30">
                        <td className="py-2.5 px-3 font-semibold text-gray-500 tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="py-2.5 px-3">
                          <p className="font-semibold text-gray-900">{doc.judul}</p>
                          <p className="text-[11px] text-gray-500 flex items-center gap-1">
                            <FileText className="w-3 h-3 text-blue-600 shrink-0" />
                            <span>{doc.fileName}</span>
                          </p>
                        </td>
                        <td className="py-2.5 px-3 text-gray-700">{doc.kategori}</td>
                        <td className="py-2.5 px-3 text-[11px] text-gray-600 tabular-nums">
                          {formatBytes(doc.fileSize)} · {doc.uploadedAt}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <div className="flex items-center justify-center gap-1">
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
                              className="p-1.5 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                              title="Pratinjau Dokumen"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveExtraDocument(doc.id)}
                              className="p-1.5 text-gray-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                              title="Hapus Dokumen"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* SECTION 3: TANDA TANGAN DIGITAL ASESI & STATUS VERIFIKASI */}
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 space-y-6">
          <div className="flex items-center gap-2 border-b border-gray-100 pb-3">
            <ShieldCheck className="w-5 h-5 text-purple-600" />
            <h3 className="font-bold text-base text-gray-900">
              Bagian 3 : Pernyataan Kebenaran &amp; Tanda Tangan
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="space-y-3">
              <SignaturePad
                initialValue={aplData.tandaTanganAsesi}
                onSave={(dataUrl) => setAplData({ ...aplData, tandaTanganAsesi: dataUrl })}
                label="Tanda Tangan Elektronik Pemohon (Asesi)"
              />
              <p className="text-[11px] text-gray-500 italic">
                Dengan menggoreskan tanda tangan di atas, saya menyatakan seluruh data dan dokumen yang disampaikan adalah sah dan benar.
              </p>
            </div>

            <div className="p-4 bg-slate-50 border border-gray-200 rounded-2xl space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h4 className="font-bold text-xs text-gray-900 uppercase tracking-wider">
                  Status Verifikasi Admin LSP:
                </h4>
                <span className="text-xs text-gray-500 tabular-nums">
                  Tgl: {aplData.tanggalPermohonan}
                </span>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-gray-600 mb-1">
                  Keputusan Verifikasi Berkas
                </label>
                {isAsesiRole ? (
                  <div className="px-3 py-2 bg-white border border-gray-200 rounded-xl text-xs font-bold text-gray-800">
                    {aplData.statusVerifikasi}
                  </div>
                ) : (
                  <select
                    value={aplData.statusVerifikasi}
                    onChange={(e) =>
                      setAplData({
                        ...aplData,
                        statusVerifikasi: e.target.value as APL01Data['statusVerifikasi']
                      })
                    }
                    className="w-full p-2 text-xs bg-white border border-gray-300 rounded-xl font-semibold focus:outline-none focus:border-blue-600"
                  >
                    <option value="Diterima">Diterima</option>
                    <option value="Pending">Pending</option>
                    <option value="Ditolak">Ditolak</option>
                  </select>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Catatan Verifikator/Admin:
                </label>
                <textarea
                  rows={2}
                  readOnly={isAsesiRole}
                  value={aplData.catatanVerifikator || ''}
                  onChange={(e) => setAplData({ ...aplData, catatanVerifikator: e.target.value })}
                  className="w-full p-2 text-xs bg-white border border-gray-300 rounded-xl focus:outline-none read-only:bg-gray-100 read-only:text-gray-600"
                />
              </div>

              {aplData.diteruskanKeAsesor && aplData.asesorTujuanNama && (
                <div className="p-2.5 bg-blue-50 border border-blue-200 rounded-xl text-[11px] text-blue-900 space-y-0.5">
                  <p className="font-bold">
                    Diteruskan ke Asesor Penguji: {aplData.asesorTujuanNama}
                  </p>
                  {aplData.tanggalDiteruskan && (
                    <p className="text-blue-700 tabular-nums">
                      Tanggal penerusan: {aplData.tanggalDiteruskan}
                    </p>
                  )}
                </div>
              )}

              {(aplData.rekomendasiAsesor || aplData.lanjutKeApl02) && (
                <div
                  className={`p-3 rounded-xl border text-[11px] space-y-1.5 ${
                    aplData.lanjutKeApl02
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : aplData.rekomendasiAsesor === 'Tidak Memenuhi Syarat'
                        ? 'bg-rose-50 border-rose-200 text-rose-900'
                        : 'bg-amber-50 border-amber-200 text-amber-900'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-extrabold uppercase tracking-wider text-[10px]">
                      Rekomendasi Review Asesor:
                    </span>
                    {aplData.tanggalReviewAsesor && (
                      <span className="tabular-nums text-[10px] opacity-80">
                        {aplData.tanggalReviewAsesor}
                      </span>
                    )}
                  </div>
                  <p className="font-bold text-xs">
                    {aplData.rekomendasiAsesor ||
                      (aplData.lanjutKeApl02
                        ? 'Diterima / Lanjut ke APL-02'
                        : 'Menunggu Review')}
                  </p>
                  {aplData.catatanRekomendasiAsesor && (
                    <p className="opacity-90">{aplData.catatanRekomendasiAsesor}</p>
                  )}
                  {isAsesiRole && aplData.lanjutKeApl02 && onNavigateToApl02 && (
                    <button
                      type="button"
                      onClick={onNavigateToApl02}
                      className="mt-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] inline-flex items-center gap-1"
                    >
                      <span>Lanjut ke APL 02 (Asesmen Mandiri)</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}

              {(() => {
                const revisionItems: { id: string; label: string; catatan?: string }[] = [];
                APL01_MAIN_DOC_DEFS.forEach((def) => {
                  const val = aplData.validasiDokumen?.[def.key];
                  if (val?.status === 'Perlu Revisi') {
                    revisionItems.push({
                      id: def.key,
                      label: def.shortLabel,
                      catatan: val.catatan
                    });
                  }
                });
                extraDocs.forEach((doc) => {
                  const val = aplData.validasiDokumenTambahan?.[doc.id];
                  if (val?.status === 'Perlu Revisi') {
                    revisionItems.push({
                      id: doc.id,
                      label: doc.judul,
                      catatan: val.catatan
                    });
                  }
                });

                if (revisionItems.length === 0) return null;
                return (
                  <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl text-[11px] text-rose-800 space-y-1">
                    <p className="font-bold">Dokumen Perlu Revisi dari Admin:</p>
                    <ul className="list-disc list-inside space-y-0.5">
                      {revisionItems.map((rev) => (
                        <li key={rev.id}>
                          <span className="font-semibold">{rev.label}</span>:{' '}
                          {rev.catatan || 'Mohon periksa dan unggah ulang berkas.'}
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })()}
            </div>
          </div>

          <div className="pt-4 border-t border-gray-100 flex justify-end gap-3">
            <button
              type="submit"
              className="px-6 py-2.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-md transition-all flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <Send className="w-4 h-4" />
              {isAsesiRole
                ? 'Simpan & Ajukan Dokumen APL-01'
                : 'Simpan & Verifikasi Permohonan APL-01'}
            </button>
          </div>
        </div>
      </form>

      {/* PREVIEW DOCUMENT MODAL */}
      {previewDoc && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewDoc(null);
          }}
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3 gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-blue-700">
                  {previewDoc.label || 'Pratinjau Dokumen APL-01'}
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
                  <p className="text-[11px] text-gray-500">
                    {previewDoc.fileSize
                      ? `Ukuran file: ${formatBytes(previewDoc.fileSize)}`
                      : 'Dokumen persyaratan terdaftar pada formulir APL-01.'}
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
        isOpen={successAlertOpen}
        type="success"
        title={successTitle}
        message={successMessage}
        onClose={() => setSuccessAlertOpen(false)}
      />
    </div>
  );
};
