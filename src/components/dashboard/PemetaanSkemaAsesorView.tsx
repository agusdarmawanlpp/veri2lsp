import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Cloud,
  Edit,
  Link2,
  Plus,
  Search,
  Trash2,
  UserCheck,
  X
} from 'lucide-react';
import {
  Asesor,
  AsesorSkemaRelation,
  SkemaDokumenRecord,
  SkemaSertifikasi
} from '../../types';
import { SweetAlert } from '../common/SweetAlert';
import {
  getApiEndpointDisplay,
  syncAllSkemaToSheetsBackend
} from '../../utils/skemaSheetsApiClient';

interface PemetaanSkemaAsesorViewProps {
  asesorSkemaList: AsesorSkemaRelation[];
  setAsesorSkemaList: React.Dispatch<React.SetStateAction<AsesorSkemaRelation[]>>;
  asesorList: Asesor[];
  skemaList: SkemaSertifikasi[];
  skemaDokumenList?: SkemaDokumenRecord[];
  initialSkemaIdFilter?: string;
}

export const PemetaanSkemaAsesorView: React.FC<PemetaanSkemaAsesorViewProps> = ({
  asesorSkemaList,
  setAsesorSkemaList,
  asesorList,
  skemaList,
  skemaDokumenList = [],
  initialSkemaIdFilter = 'ALL'
}) => {
  const [search, setSearch] = useState('');
  const [filterSkemaId, setFilterSkemaId] = useState(initialSkemaIdFilter || 'ALL');
  const [filterAsesorId, setFilterAsesorId] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState<'ALL' | 'Aktif' | 'Nonaktif'>('ALL');
  const [syncingSheets, setSyncingSheets] = useState(false);

  useEffect(() => {
    if (initialSkemaIdFilter && initialSkemaIdFilter !== 'ALL') {
      setFilterSkemaId(initialSkemaIdFilter);
    }
  }, [initialSkemaIdFilter]);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'add' | 'edit'>('add');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formError, setFormError] = useState('');

  const [formAsesorId, setFormAsesorId] = useState(asesorList[0]?.id || '');
  const [formSkemaId, setFormSkemaId] = useState(skemaList[0]?.id || '');
  const [formBerlaku, setFormBerlaku] = useState('');
  const [formBerakhir, setFormBerakhir] = useState('');
  const [formStatus, setFormStatus] = useState<'Aktif' | 'Nonaktif'>('Aktif');
  const [formCatatan, setFormCatatan] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<AsesorSkemaRelation | null>(null);
  const [alertState, setAlertState] = useState<{
    open: boolean;
    type: 'success' | 'warning' | 'error' | 'info';
    title: string;
    message: string;
  }>({ open: false, type: 'info', title: '', message: '' });

  const asesorById = useMemo(
    () => new Map(asesorList.map((a) => [a.id, a])),
    [asesorList]
  );
  const skemaById = useMemo(
    () => new Map(skemaList.map((s) => [s.id, s])),
    [skemaList]
  );

  const stats = useMemo(() => {
    const active = asesorSkemaList.filter((r) => r.status === 'Aktif');
    return {
      totalRelasi: asesorSkemaList.length,
      relasiAktif: active.length,
      skemaTerpetakan: new Set(active.map((r) => r.skemaId)).size,
      asesorTerpetakan: new Set(active.map((r) => r.asesorId)).size
    };
  }, [asesorSkemaList]);

  const filteredList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return asesorSkemaList.filter((r) => {
      const matchSkema = filterSkemaId === 'ALL' || r.skemaId === filterSkemaId;
      const matchAsesor = filterAsesorId === 'ALL' || r.asesorId === filterAsesorId;
      const matchStatus = filterStatus === 'ALL' || r.status === filterStatus;
      const matchSearch =
        !q ||
        [
          r.asesorName,
          r.asesorNoReg,
          r.asesorEmail,
          r.namaSkema,
          r.kodeSkema,
          r.catatan
        ].some((val) => val && val.toLowerCase().includes(q));
      return matchSkema && matchAsesor && matchStatus && matchSearch;
    });
  }, [asesorSkemaList, filterSkemaId, filterAsesorId, filterStatus, search]);

  const openAddModal = () => {
    const defaultAsesor =
      (filterAsesorId !== 'ALL' && asesorById.get(filterAsesorId)) || asesorList[0];
    const defaultSkema =
      (filterSkemaId !== 'ALL' && skemaById.get(filterSkemaId)) ||
      skemaList.find((s) => s.status === 'Aktif') ||
      skemaList[0];
    setModalMode('add');
    setEditingId(null);
    setFormError('');
    setFormAsesorId(defaultAsesor?.id || '');
    setFormSkemaId(defaultSkema?.id || '');
    setFormBerlaku(
      defaultAsesor?.kompetensiTeknisTanggalBerlaku ||
        defaultAsesor?.tanggalSertifikatBerlaku ||
        ''
    );
    setFormBerakhir(
      defaultAsesor?.kompetensiTeknisTanggalBerakhir ||
        defaultAsesor?.tanggalSertifikatBerakhir ||
        ''
    );
    setFormStatus('Aktif');
    setFormCatatan('');
    setModalOpen(true);
  };

  const openEditModal = (rel: AsesorSkemaRelation) => {
    setModalMode('edit');
    setEditingId(rel.id);
    setFormError('');
    setFormAsesorId(rel.asesorId);
    setFormSkemaId(rel.skemaId);
    setFormBerlaku(rel.tanggalSertifikatBerlaku || '');
    setFormBerakhir(rel.tanggalSertifikatBerakhir || '');
    setFormStatus(rel.status);
    setFormCatatan(rel.catatan || '');
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const asesor = asesorById.get(formAsesorId);
    const skema = skemaById.get(formSkemaId);
    if (!asesor) {
      setFormError('Silakan pilih Asesor yang valid.');
      return;
    }
    if (!skema) {
      setFormError('Silakan pilih Skema Sertifikasi yang valid.');
      return;
    }

    const duplicate = asesorSkemaList.find(
      (r) =>
        r.asesorId === asesor.id &&
        r.skemaId === skema.id &&
        r.id !== editingId
    );
    if (duplicate) {
      setFormError(
        `Relasi antara "${asesor.nama}" dan skema "${skema.namaSkema}" sudah terdaftar. Edit relasi yang ada alih-alih membuat duplikat.`
      );
      return;
    }

    const nextRel: AsesorSkemaRelation = {
      id: editingId || `${asesor.id}__${skema.id}`,
      asesorId: asesor.id,
      asesorName: asesor.nama,
      asesorNoReg: asesor.noReg || asesor.nomerMet || '',
      asesorEmail: asesor.email && asesor.email !== '-' ? asesor.email : undefined,
      skemaId: skema.id,
      kodeSkema: skema.kodeSkema || '',
      namaSkema: skema.namaSkema,
      tanggalSertifikatBerlaku: formBerlaku.trim(),
      tanggalSertifikatBerakhir: formBerakhir.trim(),
      status: formStatus,
      catatan: formCatatan.trim()
    };

    if (modalMode === 'add') {
      setAsesorSkemaList((prev) => [nextRel, ...prev]);
      setAlertState({
        open: true,
        type: 'success',
        title: 'Pemetaan Asesor Ditambahkan',
        message: `${asesor.nama} kini dipetakan ke skema "${skema.namaSkema}".`
      });
    } else {
      setAsesorSkemaList((prev) =>
        prev.map((item) => (item.id === editingId ? nextRel : item))
      );
      setAlertState({
        open: true,
        type: 'success',
        title: 'Pemetaan Diperbarui',
        message: `Relasi asesor "${asesor.nama}" pada skema "${skema.namaSkema}" berhasil disimpan.`
      });
    }
    setModalOpen(false);
  };

  const handleToggleStatus = (rel: AsesorSkemaRelation) => {
    const nextStatus = rel.status === 'Aktif' ? 'Nonaktif' : 'Aktif';
    setAsesorSkemaList((prev) =>
      prev.map((item) =>
        item.id === rel.id ? { ...item, status: nextStatus } : item
      )
    );
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    setAsesorSkemaList((prev) => prev.filter((r) => r.id !== deleteTarget.id));
    setAlertState({
      open: true,
      type: 'success',
      title: 'Relasi Dihapus',
      message: `Pemetaan ${deleteTarget.asesorName} pada skema "${deleteTarget.namaSkema}" telah dihapus.`
    });
    setDeleteTarget(null);
  };

  const handleSyncToGoogleSheets = async () => {
    setSyncingSheets(true);
    const res = await syncAllSkemaToSheetsBackend({
      skemaList,
      asesorSkemaList,
      skemaDokumenList,
      asesorList
    });
    setSyncingSheets(false);
    if (res.ok) {
      setAlertState({
        open: true,
        type: 'success',
        title: 'Sinkronisasi Google Sheets Berhasil',
        message: `Tabel jadwal_asesor (${asesorSkemaList.length} pemetaan) telah disinkronkan melalui Google Apps Script REST API.`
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
            Master Data • Relasi Asesor & Skema
          </span>
          <h2 className="text-xl font-bold text-gray-900 mt-1.5">
            Pemetaan Skema Asesor
          </h2>
          <p className="text-xs text-gray-500">
            Atur penugasan kompetensi asesor per skema sertifikasi (tabel <code className="bg-slate-100 px-1 py-0.5 rounded">jadwal_asesor</code> pada <code className="bg-slate-100 px-1 py-0.5 rounded">DATABASE_LSP_UNINDRA</code>). Pembatasan skema pada login Asesor dan Generator Jadwal mengacu pada pemetaan aktif ini.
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
            <Plus className="w-4 h-4" /> Tambah Pemetaan Asesor
          </button>
        </div>
      </div>

      {/* Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-sm">
          <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">
            Total Relasi
          </p>
          <p className="text-2xl font-extrabold text-gray-900 mt-1">
            {stats.totalRelasi}
          </p>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-sm">
          <p className="text-[11px] font-semibold text-emerald-700 uppercase tracking-wider">
            Pemetaan Aktif
          </p>
          <p className="text-2xl font-extrabold text-emerald-600 mt-1">
            {stats.relasiAktif}
          </p>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-sm">
          <p className="text-[11px] font-semibold text-blue-700 uppercase tracking-wider">
            Skema Memiliki Asesor
          </p>
          <p className="text-2xl font-extrabold text-[#0D6EFD] mt-1">
            {stats.skemaTerpetakan} / {skemaList.length}
          </p>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-sm">
          <p className="text-[11px] font-semibold text-purple-700 uppercase tracking-wider">
            Asesor Terpetakan
          </p>
          <p className="text-2xl font-extrabold text-purple-600 mt-1">
            {stats.asesorTerpetakan} / {asesorList.length}
          </p>
        </div>
      </div>

      {/* Filters & Table */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-4 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama asesor, MET, email, atau nama skema..."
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
              value={filterAsesorId}
              onChange={(e) => setFilterAsesorId(e.target.value)}
              className="px-3 py-2 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:border-blue-600"
            >
              <option value="ALL">Semua Asesor ({asesorList.length})</option>
              {asesorList.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.nama}
                </option>
              ))}
            </select>

            <select
              value={filterStatus}
              onChange={(e) =>
                setFilterStatus(e.target.value as 'ALL' | 'Aktif' | 'Nonaktif')
              }
              className="px-3 py-2 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:border-blue-600"
            >
              <option value="ALL">Semua Status</option>
              <option value="Aktif">Aktif</option>
              <option value="Nonaktif">Nonaktif</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto border border-gray-100 rounded-xl">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-gray-200 text-[11px] font-bold text-gray-700 uppercase">
                <th className="py-3 px-4 w-12 text-center">No</th>
                <th className="py-3 px-4">Asesor Kompetensi</th>
                <th className="py-3 px-4">Skema Sertifikasi</th>
                <th className="py-3 px-4">Masa Berlaku Sertifikat Teknis</th>
                <th className="py-3 px-4 text-center">Status Relasi</th>
                <th className="py-3 px-4 text-center w-36">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-xs text-gray-800">
              {filteredList.length > 0 ? (
                filteredList.map((rel, idx) => {
                  const asesor = asesorById.get(rel.asesorId);
                  const skema = skemaById.get(rel.skemaId);
                  const isExpired =
                    Boolean(rel.tanggalSertifikatBerakhir) &&
                    rel.tanggalSertifikatBerakhir! < new Date().toISOString().slice(0, 10);
                  return (
                    <tr key={rel.id} className="hover:bg-blue-50/30 transition-colors">
                      <td className="py-3 px-4 text-center font-bold text-gray-500">
                        {idx + 1}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-gray-900 flex items-center gap-1.5">
                          <UserCheck className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                          <span>{asesor?.nama || rel.asesorName}</span>
                        </div>
                        <div className="text-[11px] text-gray-500">
                          MET: {asesor?.noReg || rel.asesorNoReg || '-'}
                          {rel.asesorEmail ? ` • ${rel.asesorEmail}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-gray-900 flex items-center gap-1.5">
                          <Link2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span>{skema?.namaSkema || rel.namaSkema}</span>
                        </div>
                        <div className="text-[11px] text-gray-500">
                          {skema?.kodeSkema || rel.kodeSkema || 'Kode belum diisi'} • Status Skema:{' '}
                          <span
                            className={
                              skema?.status === 'Nonaktif'
                                ? 'text-rose-600 font-semibold'
                                : 'text-emerald-700 font-semibold'
                            }
                          >
                            {skema?.status || 'Aktif'}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-gray-600">
                        <div>
                          {rel.tanggalSertifikatBerlaku || '-'} s.d.{' '}
                          {rel.tanggalSertifikatBerakhir || '-'}
                        </div>
                        {isExpired && (
                          <span className="inline-block mt-0.5 text-[10px] font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
                            Kadaluarsa
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(rel)}
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[11px] font-bold border transition-colors ${
                            rel.status === 'Aktif'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                              : 'bg-gray-100 text-gray-600 border-gray-300 hover:bg-gray-200'
                          }`}
                          title="Klik untuk ubah status Aktif/Nonaktif"
                        >
                          {rel.status === 'Aktif' && <CheckCircle2 className="w-3 h-3" />}
                          {rel.status}
                        </button>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(rel)}
                            className="p-1.5 text-gray-600 hover:text-amber-600 hover:bg-amber-50 rounded-lg"
                            title="Edit Pemetaan"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(rel)}
                            className="p-1.5 text-gray-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg"
                            title="Hapus Pemetaan"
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
                  <td colSpan={6} className="py-10 text-center text-gray-400">
                    Belum ada pemetaan asesor-skema yang cocok. Klik{' '}
                    <strong className="text-gray-600">Tambah Pemetaan Asesor</strong> untuk menghubungkan asesor dengan skema sertifikasi.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <h3 className="font-bold text-gray-900 text-base">
                {modalMode === 'add'
                  ? 'Tambah Pemetaan Skema Asesor'
                  : 'Edit Pemetaan Skema Asesor'}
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
                  Asesor Kompetensi <span className="text-rose-500">*</span>
                </label>
                <select
                  value={formAsesorId}
                  onChange={(e) => setFormAsesorId(e.target.value)}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl focus:outline-none focus:border-blue-600 focus:bg-white"
                >
                  <option value="">-- Pilih Asesor --</option>
                  {asesorList.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.nama} ({a.noReg || a.nomerMet || a.id})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  Skema Sertifikasi <span className="text-rose-500">*</span>
                </label>
                <select
                  value={formSkemaId}
                  onChange={(e) => setFormSkemaId(e.target.value)}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl focus:outline-none focus:border-blue-600 focus:bg-white"
                >
                  <option value="">-- Pilih Skema Sertifikasi --</option>
                  {skemaList.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.kodeSkema ? `${s.kodeSkema} — ${s.namaSkema}` : s.namaSkema} ({s.status})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    Mulai Berlaku
                  </label>
                  <input
                    type="date"
                    value={formBerlaku}
                    onChange={(e) => setFormBerlaku(e.target.value)}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl focus:outline-none focus:border-blue-600 focus:bg-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    Berakhir
                  </label>
                  <input
                    type="date"
                    value={formBerakhir}
                    onChange={(e) => setFormBerakhir(e.target.value)}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl focus:outline-none focus:border-blue-600 focus:bg-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    Status Pemetaan
                  </label>
                  <select
                    value={formStatus}
                    onChange={(e) =>
                      setFormStatus(e.target.value as 'Aktif' | 'Nonaktif')
                    }
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl focus:outline-none focus:border-blue-600 focus:bg-white"
                  >
                    <option value="Aktif">Aktif</option>
                    <option value="Nonaktif">Nonaktif</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  Catatan / Nomor Sertifikat Asesor Teknis
                </label>
                <textarea
                  rows={2}
                  value={formCatatan}
                  onChange={(e) => setFormCatatan(e.target.value)}
                  placeholder="Contoh: Surat Tugas Asesor / Nomor Sertifikat Teknis BNSP..."
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl focus:outline-none focus:border-blue-600 focus:bg-white"
                />
              </div>

              <div className="pt-3 border-t border-gray-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-xl"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 font-bold text-white bg-[#0D6EFD] hover:bg-blue-700 rounded-xl shadow-md"
                >
                  Simpan Pemetaan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <SweetAlert
        isOpen={Boolean(deleteTarget)}
        type="confirm"
        title="Hapus Pemetaan Asesor?"
        message={`Relasi "${deleteTarget?.asesorName || ''}" dengan skema "${deleteTarget?.namaSkema || ''}" akan dihapus.`}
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
