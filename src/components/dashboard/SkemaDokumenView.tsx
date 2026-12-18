import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Cloud,
  Download,
  Edit,
  ExternalLink,
  Eye,
  FileText,
  FolderArchive,
  Plus,
  Search,
  Trash2,
  Upload,
  X
} from 'lucide-react';
import {
  AsesorSkemaRelation,
  SkemaDokumenRecord,
  SkemaSertifikasi
} from '../../types';
import { SweetAlert } from '../common/SweetAlert';
import {
  getApiEndpointDisplay,
  syncAllSkemaToSheetsBackend
} from '../../utils/skemaSheetsApiClient';

interface SkemaDokumenViewProps {
  skemaDokumenList: SkemaDokumenRecord[];
  onUpdateSkemaDokumenList: React.Dispatch<React.SetStateAction<SkemaDokumenRecord[]>>;
  skemaList: SkemaSertifikasi[];
  asesorSkemaList?: AsesorSkemaRelation[];
  initialSkemaIdFilter?: string;
}

const MAX_PDF_BYTES = 480 * 1024;

export const SkemaDokumenView: React.FC<SkemaDokumenViewProps> = ({
  skemaDokumenList,
  onUpdateSkemaDokumenList,
  skemaList,
  asesorSkemaList = [],
  initialSkemaIdFilter = 'ALL'
}) => {
  const [search, setSearch] = useState('');
  const [filterSkemaId, setFilterSkemaId] = useState(initialSkemaIdFilter || 'ALL');
  const [filterStatus, setFilterStatus] = useState<'ALL' | 'Aktif' | 'Arsip'>('ALL');
  const [syncingSheets, setSyncingSheets] = useState(false);

  useEffect(() => {
    if (initialSkemaIdFilter && initialSkemaIdFilter !== 'ALL') {
      setFilterSkemaId(initialSkemaIdFilter);
    }
  }, [initialSkemaIdFilter]);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'add' | 'edit' | 'detail'>('add');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formError, setFormError] = useState('');

  const [formSkemaId, setFormSkemaId] = useState(skemaList[0]?.id || '');
  const [formJudul, setFormJudul] = useState('');
  const [formVersi, setFormVersi] = useState('1.0');
  const [formTanggalBerlaku, setFormTanggalBerlaku] = useState('');
  const [formStatus, setFormStatus] = useState<'Aktif' | 'Arsip'>('Aktif');
  const [formFileName, setFormFileName] = useState('');
  const [formFileUrl, setFormFileUrl] = useState('');
  const [formFileSizeBytes, setFormFileSizeBytes] = useState<number>(0);
  const [formCatatan, setFormCatatan] = useState('');

  // Alerts
  const [deleteTarget, setDeleteTarget] = useState<SkemaDokumenRecord | null>(null);
  const [alertState, setAlertState] = useState<{
    open: boolean;
    type: 'success' | 'warning' | 'error' | 'info';
    title: string;
    message: string;
  }>({ open: false, type: 'info', title: '', message: '' });

  const skemaById = useMemo(
    () => new Map(skemaList.map((s) => [s.id, s])),
    [skemaList]
  );

  const stats = useMemo(() => {
    const aktif = skemaDokumenList.filter((d) => d.status === 'Aktif').length;
    const arsip = skemaDokumenList.filter((d) => d.status === 'Arsip').length;
    const skemaWithDocs = new Set(skemaDokumenList.map((d) => d.skemaId)).size;
    return {
      total: skemaDokumenList.length,
      aktif,
      arsip,
      skemaWithDocs
    };
  }, [skemaDokumenList]);

  const filteredList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return skemaDokumenList.filter((d) => {
      const matchSkema = filterSkemaId === 'ALL' || d.skemaId === filterSkemaId;
      const matchStatus = filterStatus === 'ALL' || d.status === filterStatus;
      const matchSearch =
        !q ||
        [d.judulDokumen, d.namaSkema, d.kodeSkema, d.fileName, d.versi, d.catatan].some(
          (val) => val && val.toLowerCase().includes(q)
        );
      return matchSkema && matchStatus && matchSearch;
    });
  }, [skemaDokumenList, filterSkemaId, filterStatus, search]);

  const openAddModal = () => {
    const defaultSkema =
      (filterSkemaId !== 'ALL' && skemaById.get(filterSkemaId)) || skemaList[0];
    setModalMode('add');
    setEditingId(null);
    setFormError('');
    setFormSkemaId(defaultSkema?.id || '');
    setFormJudul(defaultSkema ? `Dokumen Skema - ${defaultSkema.namaSkema}` : '');
    setFormVersi(defaultSkema?.versi || '1.0');
    setFormTanggalBerlaku(
      defaultSkema?.tanggalBerlaku || new Date().toISOString().slice(0, 10)
    );
    setFormStatus('Aktif');
    setFormFileName('');
    setFormFileUrl('');
    setFormFileSizeBytes(0);
    setFormCatatan('');
    setModalOpen(true);
  };

  const openEditOrDetail = (docItem: SkemaDokumenRecord, mode: 'edit' | 'detail') => {
    setModalMode(mode);
    setEditingId(docItem.id);
    setFormError('');
    setFormSkemaId(docItem.skemaId);
    setFormJudul(docItem.judulDokumen);
    setFormVersi(docItem.versi || '1.0');
    setFormTanggalBerlaku(docItem.tanggalBerlaku || '');
    setFormStatus(docItem.status || 'Aktif');
    setFormFileName(docItem.fileName || '');
    setFormFileUrl(docItem.fileUrl || '');
    setFormFileSizeBytes(docItem.fileSizeBytes || 0);
    setFormCatatan(docItem.catatan || '');
    setModalOpen(true);
  };

  const handlePdfUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormError('');
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setFormError('Format berkas harus berupa file PDF (.pdf).');
      return;
    }
    if (file.size > MAX_PDF_BYTES) {
      setFormError(
        `Ukuran PDF melebihi 480 KB (${Math.round(file.size / 1024)} KB). Untuk dokumen berukuran besar, unggah ke Google Drive / Cloud Storage dan tempel tautan https://.`
      );
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setFormFileName(file.name);
        setFormFileUrl(reader.result);
        setFormFileSizeBytes(file.size);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const targetSkema = skemaById.get(formSkemaId);
    if (!targetSkema) {
      setFormError('Silakan pilih Skema Sertifikasi terkait.');
      return;
    }
    if (!formJudul.trim()) {
      setFormError('Judul dokumen skema wajib diisi.');
      return;
    }
    const trimmedUrl = formFileUrl.trim();
    if (
      trimmedUrl &&
      !trimmedUrl.startsWith('https://') &&
      !trimmedUrl.startsWith('data:application/pdf;base64,')
    ) {
      setFormError(
        'Tautan berkas harus berupa URL https:// yang valid atau unggahan file PDF (.pdf).'
      );
      return;
    }

    const record: SkemaDokumenRecord = {
      id: editingId || `SKD-${Date.now()}`,
      skemaId: targetSkema.id,
      kodeSkema: targetSkema.kodeSkema || '',
      namaSkema: targetSkema.namaSkema,
      judulDokumen: formJudul.trim(),
      versi: formVersi.trim() || '1.0',
      tanggalBerlaku: formTanggalBerlaku.trim(),
      fileName:
        formFileName.trim() ||
        (trimmedUrl.startsWith('https://') ? 'Dokumen_Skema.pdf' : ''),
      fileUrl: trimmedUrl,
      fileSizeBytes: formFileSizeBytes || undefined,
      status: formStatus,
      catatan: formCatatan.trim(),
      updatedAtStr: new Date().toISOString().slice(0, 10)
    };

    if (modalMode === 'add') {
      onUpdateSkemaDokumenList((prev) => [record, ...prev]);
      setAlertState({
        open: true,
        type: 'success',
        title: 'Dokumen Ditambahkan',
        message: `Dokumen "${record.judulDokumen}" berhasil disimpan ke katalog dokumen skema.`
      });
    } else if (modalMode === 'edit') {
      onUpdateSkemaDokumenList((prev) =>
        prev.map((item) => (item.id === record.id ? record : item))
      );
      setAlertState({
        open: true,
        type: 'success',
        title: 'Dokumen Diperbarui',
        message: `Perubahan dokumen "${record.judulDokumen}" berhasil disimpan.`
      });
    }
    setModalOpen(false);
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    onUpdateSkemaDokumenList((prev) => prev.filter((d) => d.id !== deleteTarget.id));
    setAlertState({
      open: true,
      type: 'success',
      title: 'Dokumen Dihapus',
      message: `Dokumen "${deleteTarget.judulDokumen}" telah dihapus dari daftar.`
    });
    setDeleteTarget(null);
  };

  const handleSyncToGoogleSheets = async () => {
    setSyncingSheets(true);
    const res = await syncAllSkemaToSheetsBackend({
      skemaList,
      asesorSkemaList,
      skemaDokumenList
    });
    setSyncingSheets(false);
    if (res.ok) {
      setAlertState({
        open: true,
        type: 'success',
        title: 'Sinkronisasi Google Sheets Berhasil',
        message: `Tabel dokumen (${skemaDokumenList.length} dokumen) dan seluruh master skema telah disinkronkan melalui Google Apps Script REST API.`
      });
    } else {
      const configured = res.mode !== 'unconfigured';
      setAlertState({
        open: true,
        type: configured ? 'error' : 'warning',
        title: configured
          ? 'Gagal Sinkronisasi Google Sheets'
          : 'Google Apps Script API Belum Dikonfigurasi',
        message:
          res.message ||
          'Atur VITE_API_URL dengan URL Web App Google Apps Script di Environment Variables.'
      });
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Header */}
      <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <span className="text-[11px] font-bold text-blue-600 bg-blue-50 px-2.5 py-1 rounded border border-blue-100">
            Master Data • Arsip Dokumen Resmi Skema
          </span>
          <h2 className="text-xl font-bold text-gray-900 mt-1.5">
            Dokumen Skema Sertifikasi
          </h2>
          <p className="text-xs text-gray-500">
            Kelola berkas PDF dan tautan dokumen resmi skema sertifikasi LSP UNINDRA dengan versi dan masa berlaku yang terhubung ke tabel <code className="bg-slate-100 px-1 py-0.5 rounded">dokumen</code>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={syncingSheets}
            onClick={() => void handleSyncToGoogleSheets()}
            className="px-3.5 py-2 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl transition-colors inline-flex items-center gap-1.5 disabled:opacity-60"
            title={
              getApiEndpointDisplay()
                ? 'Sinkronkan ke Google Sheets melalui Google Apps Script REST API'
                : 'Memerlukan konfigurasi VITE_API_URL'
            }
          >
            <Cloud className="w-4 h-4" />
            {syncingSheets ? 'Menyinkronkan...' : 'Sync Google Sheets'}
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="px-4 py-2 text-xs font-bold text-white bg-[#0D6EFD] hover:bg-blue-700 rounded-xl shadow-md transition-all inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Tambah Dokumen Skema
          </button>
        </div>
      </div>

      {/* Summary Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-sm">
          <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">
            Total Dokumen
          </p>
          <p className="text-2xl font-extrabold text-gray-900 mt-1">{stats.total}</p>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-sm">
          <p className="text-[11px] font-semibold text-emerald-700 uppercase tracking-wider">
            Berlaku (Aktif)
          </p>
          <p className="text-2xl font-extrabold text-emerald-600 mt-1">{stats.aktif}</p>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-sm">
          <p className="text-[11px] font-semibold text-amber-700 uppercase tracking-wider">
            Arsip Versi Lama
          </p>
          <p className="text-2xl font-extrabold text-amber-600 mt-1">{stats.arsip}</p>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-sm">
          <p className="text-[11px] font-semibold text-blue-700 uppercase tracking-wider">
            Skema Terlampir
          </p>
          <p className="text-2xl font-extrabold text-[#0D6EFD] mt-1">
            {stats.skemaWithDocs} / {skemaList.length}
          </p>
        </div>
      </div>

      {/* Filter + Table */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-4 sm:p-6 space-y-4">
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari judul dokumen, nama skema, atau versi..."
              className="w-full pl-10 pr-4 py-2 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:border-blue-600 focus:bg-white"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={filterSkemaId}
              onChange={(e) => setFilterSkemaId(e.target.value)}
              className="px-3 py-2 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:border-blue-600"
            >
              <option value="ALL">Semua Skema ({skemaList.length})</option>
              {skemaList.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.kodeSkema ? `${s.kodeSkema} — ${s.namaSkema}` : s.namaSkema}
                </option>
              ))}
            </select>

            <select
              value={filterStatus}
              onChange={(e) =>
                setFilterStatus(e.target.value as 'ALL' | 'Aktif' | 'Arsip')
              }
              className="px-3 py-2 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:border-blue-600"
            >
              <option value="ALL">Semua Status</option>
              <option value="Aktif">Aktif</option>
              <option value="Arsip">Arsip</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto border border-gray-100 rounded-xl">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-gray-200 text-[11px] font-bold text-gray-700 uppercase">
                <th className="py-3 px-4 w-12 text-center">No</th>
                <th className="py-3 px-4">Judul Dokumen</th>
                <th className="py-3 px-4">Skema Sertifikasi</th>
                <th className="py-3 px-4">Versi</th>
                <th className="py-3 px-4">Tanggal Berlaku</th>
                <th className="py-3 px-4">Berkas PDF / Tautan</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4 text-center w-36">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-xs text-gray-800">
              {filteredList.length > 0 ? (
                filteredList.map((docItem, idx) => {
                  const skema = skemaById.get(docItem.skemaId);
                  return (
                    <tr key={docItem.id} className="hover:bg-blue-50/30 transition-colors">
                      <td className="py-3 px-4 text-center font-bold text-gray-500">
                        {idx + 1}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-gray-900 flex items-center gap-1.5">
                          <FileText className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                          <span>{docItem.judulDokumen}</span>
                        </div>
                        {docItem.catatan && (
                          <p className="text-[11px] text-gray-500 mt-0.5 line-clamp-1">
                            {docItem.catatan}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-gray-900">
                          {skema?.namaSkema || docItem.namaSkema}
                        </div>
                        <div className="text-[11px] text-gray-500">
                          {skema?.kodeSkema || docItem.kodeSkema || 'Kode opsional belum diisi'}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-semibold text-gray-700">
                        v{docItem.versi || '1.0'}
                      </td>
                      <td className="py-3 px-4 text-gray-600">
                        {docItem.tanggalBerlaku || '-'}
                      </td>
                      <td className="py-3 px-4">
                        {docItem.fileUrl ? (
                          <a
                            href={docItem.fileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            download={
                              docItem.fileUrl.startsWith('data:')
                                ? docItem.fileName || 'dokumen-skema.pdf'
                                : undefined
                            }
                            className="inline-flex items-center gap-1.5 text-blue-600 hover:text-blue-800 font-semibold"
                          >
                            {docItem.fileUrl.startsWith('data:') ? (
                              <Download className="w-3.5 h-3.5" />
                            ) : (
                              <ExternalLink className="w-3.5 h-3.5" />
                            )}
                            <span className="max-w-[180px] truncate">
                              {docItem.fileName || 'Buka Dokumen PDF'}
                            </span>
                          </a>
                        ) : (
                          <span className="text-gray-400 italic">Belum ada lampiran</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[11px] font-bold border ${
                            docItem.status === 'Aktif'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-amber-50 text-amber-700 border-amber-200'
                          }`}
                        >
                          {docItem.status === 'Arsip' && (
                            <FolderArchive className="w-3 h-3" />
                          )}
                          {docItem.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditOrDetail(docItem, 'detail')}
                            className="p-1.5 text-gray-600 hover:text-blue-600 hover:bg-blue-50 rounded-lg"
                            title="Lihat Detail"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditOrDetail(docItem, 'edit')}
                            className="p-1.5 text-gray-600 hover:text-amber-600 hover:bg-amber-50 rounded-lg"
                            title="Edit Dokumen"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(docItem)}
                            className="p-1.5 text-gray-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg"
                            title="Hapus Dokumen"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-gray-400">
                    Belum ada dokumen skema yang sesuai filter. Klik{' '}
                    <strong className="text-gray-600">Tambah Dokumen Skema</strong> atau lampirkan PDF pada modal Edit Skema Sertifikasi.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit / Detail Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <h3 className="font-bold text-gray-900 text-base">
                {modalMode === 'add'
                  ? 'Tambah Dokumen Skema Sertifikasi'
                  : modalMode === 'edit'
                    ? 'Edit Dokumen Skema Sertifikasi'
                    : 'Detail Dokumen Skema'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  Skema Sertifikasi <span className="text-rose-500">*</span>
                </label>
                <select
                  disabled={modalMode === 'detail'}
                  value={formSkemaId}
                  onChange={(e) => setFormSkemaId(e.target.value)}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl focus:outline-none focus:border-blue-600 focus:bg-white disabled:bg-gray-100"
                >
                  <option value="">-- Pilih Skema Sertifikasi --</option>
                  {skemaList.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.kodeSkema ? `${s.kodeSkema} — ${s.namaSkema}` : s.namaSkema} ({s.status})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  Judul Dokumen <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  disabled={modalMode === 'detail'}
                  value={formJudul}
                  onChange={(e) => setFormJudul(e.target.value)}
                  placeholder="Contoh: Dokumen Skema Sertifikasi Okupasi Digital Marketing"
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl focus:outline-none focus:border-blue-600 focus:bg-white disabled:bg-gray-100"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    Versi Dokumen
                  </label>
                  <input
                    type="text"
                    disabled={modalMode === 'detail'}
                    value={formVersi}
                    onChange={(e) => setFormVersi(e.target.value)}
                    placeholder="1.0"
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl focus:outline-none focus:border-blue-600 focus:bg-white disabled:bg-gray-100"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    Tanggal Berlaku
                  </label>
                  <input
                    type="date"
                    disabled={modalMode === 'detail'}
                    value={formTanggalBerlaku}
                    onChange={(e) => setFormTanggalBerlaku(e.target.value)}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl focus:outline-none focus:border-blue-600 focus:bg-white disabled:bg-gray-100"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    Status Dokumen
                  </label>
                  <select
                    disabled={modalMode === 'detail'}
                    value={formStatus}
                    onChange={(e) =>
                      setFormStatus(e.target.value as 'Aktif' | 'Arsip')
                    }
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl focus:outline-none focus:border-blue-600 focus:bg-white disabled:bg-gray-100"
                  >
                    <option value="Aktif">Aktif</option>
                    <option value="Arsip">Arsip</option>
                  </select>
                </div>
              </div>

              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
                <label className="block font-semibold text-gray-700">
                  Lampiran Dokumen PDF (Unggah PDF max 480 KB atau tautan https://)
                </label>

                {modalMode !== 'detail' && (
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="cursor-pointer px-3 py-1.5 bg-white hover:bg-blue-50 text-blue-700 border border-blue-200 rounded-lg font-semibold inline-flex items-center gap-1.5">
                      <Upload className="w-3.5 h-3.5" /> Pilih File PDF
                      <input
                        type="file"
                        accept=".pdf,application/pdf"
                        onChange={handlePdfUpload}
                        className="hidden"
                      />
                    </label>
                    {formFileName && (
                      <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg">
                        {formFileName}
                        {formFileSizeBytes
                          ? ` (${Math.max(1, Math.round(formFileSizeBytes / 1024))} KB)`
                          : ''}
                      </span>
                    )}
                  </div>
                )}

                <input
                  type="text"
                  disabled={modalMode === 'detail'}
                  value={formFileUrl.startsWith('data:') ? '' : formFileUrl}
                  onChange={(e) => {
                    setFormFileUrl(e.target.value);
                    if (!formFileName && e.target.value.startsWith('https://')) {
                      setFormFileName('Dokumen_Skema_Eksternal.pdf');
                    }
                  }}
                  placeholder={
                    formFileUrl.startsWith('data:')
                      ? 'File PDF terlampir langsung di sistem'
                      : 'https://drive.google.com/... (opsional jika file PDF besar)'
                  }
                  className="w-full px-3 py-2 bg-white border border-gray-300 rounded-xl focus:outline-none focus:border-blue-600 disabled:bg-gray-100"
                />

                {formFileUrl && (
                  <a
                    href={formFileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    download={
                      formFileUrl.startsWith('data:')
                        ? formFileName || 'dokumen-skema.pdf'
                        : undefined
                    }
                    className="inline-flex items-center gap-1.5 text-blue-600 hover:text-blue-800 font-bold"
                  >
                    <Download className="w-3.5 h-3.5" /> Pratinjau / Unduh Dokumen
                  </a>
                )}
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  Catatan Revisi / Referensi
                </label>
                <textarea
                  rows={2}
                  disabled={modalMode === 'detail'}
                  value={formCatatan}
                  onChange={(e) => setFormCatatan(e.target.value)}
                  placeholder="Catatan pengesahan atau referensi SKKNI/BNSP..."
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl focus:outline-none focus:border-blue-600 focus:bg-white disabled:bg-gray-100"
                />
              </div>

              <div className="pt-3 border-t border-gray-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-xl"
                >
                  Tutup
                </button>
                {modalMode !== 'detail' && (
                  <button
                    type="submit"
                    className="px-5 py-2 font-bold text-white bg-[#0D6EFD] hover:bg-blue-700 rounded-xl shadow-md"
                  >
                    Simpan Dokumen
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

      <SweetAlert
        isOpen={Boolean(deleteTarget)}
        type="confirm"
        title="Hapus Dokumen Skema?"
        message={`Dokumen "${deleteTarget?.judulDokumen || ''}" akan dihapus dari katalog dokumen skema.`}
        confirmText="Ya, Hapus"
        cancelText="Batal"
        onConfirm={handleConfirmDelete}
        onClose={() => setDeleteTarget(null)}
      />

      <SweetAlert
        isOpen={alertState.open}
        type={alertState.type}
        title={alertState.title}
        message={alertState.message}
        onClose={() => setAlertState((prev) => ({ ...prev, open: false }))}
      />
    </div>
  );
};
