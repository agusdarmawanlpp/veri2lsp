import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Building2,
  ChevronLeft,
  ChevronRight,
  Edit,
  Eye,
  FileSpreadsheet,
  FileText,
  Plus,
  Search,
  Trash2,
  X
} from 'lucide-react';
import { SkemaSertifikasi, TUK } from '../../types';
import { SweetAlert } from '../common/SweetAlert';

interface TukMasterViewProps {
  tukList: TUK[];
  skemaList: SkemaSertifikasi[];
  onUpdateTukList: (updated: TUK[]) => void;
}

export const TukMasterView: React.FC<TukMasterViewProps> = ({
  tukList,
  skemaList,
  onUpdateTukList
}) => {
  const [search, setSearch] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 8;

  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'add' | 'edit' | 'detail'>('add');
  const [editingId, setEditingId] = useState<string | null>(null);

  const [kodeTUK, setKodeTUK] = useState('');
  const [namaTUK, setNamaTUK] = useState('');
  const [jenis, setJenis] = useState<TUK['jenis']>('Mandiri');
  const [alamat, setAlamat] = useState('');
  const [kapasitas, setKapasitas] = useState<number>(30);
  const [penanggungJawab, setPenanggungJawab] = useState('');
  const [selectedSkemaIds, setSelectedSkemaIds] = useState<string[]>([]);

  const [deleteTarget, setDeleteTarget] = useState<TUK | null>(null);
  const [successMsg, setSuccessMsg] = useState<string>('');

  const skemaById = useMemo(
    () => new Map(skemaList.map((s) => [s.id, s])),
    [skemaList]
  );

  const filteredData = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tukList.filter((t) => {
      if (!q) return true;
      const skemaNames = (t.skemaIds || [])
        .map((id) => skemaById.get(id)?.namaSkema || '')
        .join(' ');
      return [
        t.kodeTUK,
        t.namaTUK,
        t.jenis,
        t.alamat,
        t.penanggungJawab,
        skemaNames
      ].some((v) => v && v.toLowerCase().includes(q));
    });
  }, [tukList, search, skemaById]);

  const totalPages = Math.max(1, Math.ceil(filteredData.length / itemsPerPage));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedData = filteredData.slice(
    (safePage - 1) * itemsPerPage,
    safePage * itemsPerPage
  );

  const openModal = (mode: 'add' | 'edit' | 'detail', row?: TUK) => {
    setModalMode(mode);
    setEditingId(row?.id || null);
    setKodeTUK(row?.kodeTUK || '');
    setNamaTUK(row?.namaTUK || '');
    setJenis(row?.jenis || 'Mandiri');
    setAlamat(row?.alamat || '');
    setKapasitas(row?.kapasitas || 30);
    setPenanggungJawab(row?.penanggungJawab || '');
    setSelectedSkemaIds(row?.skemaIds || []);
    setModalOpen(true);
  };

  const toggleSkemaSelection = (skemaId: string) => {
    setSelectedSkemaIds((prev) =>
      prev.includes(skemaId)
        ? prev.filter((id) => id !== skemaId)
        : [...prev, skemaId]
    );
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const record: TUK = {
      id: editingId || `TUK-${Date.now()}`,
      kodeTUK: kodeTUK.trim() || `TUK-${Date.now()}`,
      namaTUK: namaTUK.trim() || 'TUK UNINDRA',
      jenis,
      alamat: alamat.trim(),
      kapasitas: Math.max(1, Number(kapasitas) || 30),
      penanggungJawab: penanggungJawab.trim(),
      skemaIds: selectedSkemaIds
    };

    if (modalMode === 'add') {
      onUpdateTukList([record, ...tukList]);
      setSuccessMsg(`TUK "${record.namaTUK}" berhasil ditambahkan.`);
    } else if (modalMode === 'edit') {
      onUpdateTukList(
        tukList.map((t) => (t.id === record.id ? record : t))
      );
      setSuccessMsg(`Perubahan data TUK "${record.namaTUK}" berhasil disimpan.`);
    }
    setModalOpen(false);
  };

  const handleExportExcel = () => {
    const rows = filteredData.map((row, idx) => ({
      No: idx + 1,
      'Kode TUK': row.kodeTUK,
      'Nama Tempat Uji': row.namaTUK,
      'Jenis TUK': row.jenis,
      'Kapasitas (Orang)': row.kapasitas,
      'Penanggung Jawab': row.penanggungJawab,
      'Skema Terkait':
        (row.skemaIds || [])
          .map((id) => skemaById.get(id)?.namaSkema || id)
          .join('; ') || '-',
      Alamat: row.alamat
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Master TUK');
    XLSX.writeFile(wb, 'Master_TUK_LSP_UNINDRA.xls', { bookType: 'biff8' });
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="text-[11px] font-bold text-blue-600 bg-blue-50 px-2.5 py-1 rounded border border-blue-100">
            Fasilitas Laboratorium & Relasi Skema Uji
          </span>
          <h2 className="text-xl font-bold text-gray-900 mt-1">
            Master Tempat Uji Kompetensi (TUK)
          </h2>
          <p className="text-xs text-gray-500">
            Kelola data TUK serta hubungkan skema sertifikasi yang diselenggarakan pada masing-masing TUK.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="px-3.5 py-2 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl transition-colors flex items-center gap-1.5"
          >
            <FileText className="w-4 h-4 text-rose-600" /> Export PDF
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            className="px-3.5 py-2 text-xs font-bold text-white bg-[#198754] hover:bg-emerald-700 rounded-xl transition-colors flex items-center gap-1.5 shadow-sm"
          >
            <FileSpreadsheet className="w-4 h-4" /> Export Excel
          </button>
          <button
            type="button"
            onClick={() => openModal('add')}
            className="px-4 py-2 text-xs font-bold text-white bg-[#0D6EFD] hover:bg-blue-700 rounded-xl shadow-md transition-all flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Tambah Data TUK
          </button>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden space-y-4 p-4 sm:p-6">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-3" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Cari kode TUK, nama TUK, penanggung jawab, skema..."
              className="w-full pl-10 pr-4 py-2 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:border-blue-600 focus:bg-white transition-all"
            />
          </div>
          <div className="text-xs text-gray-500 font-medium">
            Menampilkan <strong className="text-gray-900">{filteredData.length}</strong> TUK
          </div>
        </div>

        <div className="overflow-x-auto border border-gray-100 rounded-xl">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-gray-200 text-[11px] font-bold text-gray-700 uppercase">
                <th className="py-3 px-4 w-12 text-center">No</th>
                <th className="py-3 px-4">Kode TUK</th>
                <th className="py-3 px-4">Nama Tempat Uji</th>
                <th className="py-3 px-4">Jenis</th>
                <th className="py-3 px-4 text-center">Kapasitas</th>
                <th className="py-3 px-4">Skema Terkait</th>
                <th className="py-3 px-4">Penanggung Jawab</th>
                <th className="py-3 px-4 text-center w-32">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-xs text-gray-800">
              {paginatedData.length > 0 ? (
                paginatedData.map((row, idx) => (
                  <tr key={row.id} className="hover:bg-blue-50/30 transition-colors">
                    <td className="py-3 px-4 text-center font-bold text-gray-500">
                      {(safePage - 1) * itemsPerPage + idx + 1}
                    </td>
                    <td className="py-3 px-4 font-bold text-blue-700">{row.kodeTUK}</td>
                    <td className="py-3 px-4">
                      <div className="font-bold text-gray-900 flex items-center gap-1.5">
                        <Building2 className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                        <span>{row.namaTUK}</span>
                      </div>
                      <p className="text-[11px] text-gray-500 line-clamp-1">
                        {row.alamat}
                      </p>
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold text-[11px]">
                        {row.jenis}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center font-bold">
                      {row.kapasitas}
                    </td>
                    <td className="py-3 px-4">
                      {(row.skemaIds || []).length > 0 ? (
                        <div className="flex flex-wrap gap-1 max-w-xs">
                          {(row.skemaIds || []).map((sid) => {
                            const sk = skemaById.get(sid);
                            return (
                              <span
                                key={sid}
                                className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-semibold"
                              >
                                {sk?.namaSkema || sid}
                              </span>
                            );
                          })}
                        </div>
                      ) : (
                        <span className="text-[11px] text-gray-400">
                          Semua / Belum ditentukan
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 font-medium">{row.penanggungJawab}</td>
                    <td className="py-3 px-4 text-center">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          type="button"
                          onClick={() => openModal('detail', row)}
                          className="p-1.5 text-gray-600 hover:text-blue-600 hover:bg-blue-50 rounded-lg"
                          title="Lihat Detail"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openModal('edit', row)}
                          className="p-1.5 text-gray-600 hover:text-amber-600 hover:bg-amber-50 rounded-lg"
                          title="Edit Data"
                        >
                          <Edit className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(row)}
                          className="p-1.5 text-gray-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg"
                          title="Hapus Data"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-gray-400">
                    Tidak ada data TUK ditemukan
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2">
          <p className="text-xs text-gray-500">
            Halaman {safePage} dari {totalPages}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
              disabled={safePage === 1}
              className="p-1.5 text-gray-600 bg-gray-100 hover:bg-gray-200 disabled:opacity-40 rounded-lg text-xs flex items-center gap-1 font-semibold"
            >
              <ChevronLeft className="w-4 h-4" /> Prev
            </button>
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.min(p + 1, totalPages))}
              disabled={safePage === totalPages}
              className="p-1.5 text-gray-600 bg-gray-100 hover:bg-gray-200 disabled:opacity-40 rounded-lg text-xs flex items-center gap-1 font-semibold"
            >
              Next <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <h3 className="font-bold text-gray-900 text-base">
                {modalMode === 'add'
                  ? 'Tambah Data TUK Baru'
                  : modalMode === 'edit'
                    ? 'Edit Data TUK'
                    : 'Detail Data TUK'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    Kode TUK <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    disabled={modalMode === 'detail'}
                    value={kodeTUK}
                    onChange={(e) => setKodeTUK(e.target.value)}
                    placeholder="TUK-001"
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl focus:outline-none focus:border-blue-600 focus:bg-white disabled:bg-gray-100"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    Jenis TUK
                  </label>
                  <select
                    disabled={modalMode === 'detail'}
                    value={jenis}
                    onChange={(e) => setJenis(e.target.value as TUK['jenis'])}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl focus:outline-none focus:border-blue-600 focus:bg-white disabled:bg-gray-100"
                  >
                    <option value="Mandiri">Mandiri</option>
                    <option value="Sewaktu">Sewaktu</option>
                    <option value="Tempat Kerja">Tempat Kerja</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  Nama Tempat Uji <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  disabled={modalMode === 'detail'}
                  value={namaTUK}
                  onChange={(e) => setNamaTUK(e.target.value)}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl focus:outline-none focus:border-blue-600 focus:bg-white disabled:bg-gray-100"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    Kapasitas (Orang)
                  </label>
                  <input
                    type="number"
                    min={1}
                    disabled={modalMode === 'detail'}
                    value={kapasitas}
                    onChange={(e) => setKapasitas(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl focus:outline-none focus:border-blue-600 focus:bg-white disabled:bg-gray-100"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    Penanggung Jawab
                  </label>
                  <input
                    type="text"
                    disabled={modalMode === 'detail'}
                    value={penanggungJawab}
                    onChange={(e) => setPenanggungJawab(e.target.value)}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl focus:outline-none focus:border-blue-600 focus:bg-white disabled:bg-gray-100"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  Alamat TUK
                </label>
                <textarea
                  rows={2}
                  disabled={modalMode === 'detail'}
                  value={alamat}
                  onChange={(e) => setAlamat(e.target.value)}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl focus:outline-none focus:border-blue-600 focus:bg-white disabled:bg-gray-100"
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1.5">
                  Skema Sertifikasi yang Diselenggarakan (Opsional)
                </label>
                <div className="max-h-40 overflow-y-auto border border-gray-200 rounded-xl p-2.5 space-y-1.5 bg-gray-50">
                  {skemaList.map((s) => {
                    const checked = selectedSkemaIds.includes(s.id);
                    return (
                      <label
                        key={s.id}
                        className="flex items-center gap-2 cursor-pointer text-xs text-gray-800 hover:bg-white px-2 py-1 rounded-lg"
                      >
                        <input
                          type="checkbox"
                          disabled={modalMode === 'detail'}
                          checked={checked}
                          onChange={() => toggleSkemaSelection(s.id)}
                          className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                        />
                        <span className="font-semibold">{s.namaSkema}</span>
                        {s.kodeSkema && (
                          <span className="text-[11px] text-gray-500">({s.kodeSkema})</span>
                        )}
                        <span
                          className={`ml-auto text-[10px] font-bold px-1.5 py-0.5 rounded ${
                            s.status === 'Aktif'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-gray-200 text-gray-600'
                          }`}
                        >
                          {s.status}
                        </span>
                      </label>
                    );
                  })}
                </div>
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
                    Simpan Data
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
        title="Hapus Data TUK?"
        message={`TUK "${deleteTarget?.namaTUK || ''}" akan dihapus dari daftar master.`}
        confirmText="Ya, Hapus"
        cancelText="Batal"
        onConfirm={() => {
          if (deleteTarget) {
            onUpdateTukList(tukList.filter((t) => t.id !== deleteTarget.id));
            setSuccessMsg(`Data TUK "${deleteTarget.namaTUK}" berhasil dihapus!`);
            setDeleteTarget(null);
          }
        }}
        onClose={() => setDeleteTarget(null)}
      />

      <SweetAlert
        isOpen={Boolean(successMsg)}
        type="success"
        title="Berhasil"
        message={successMsg}
        onClose={() => setSuccessMsg('')}
      />
    </div>
  );
};
