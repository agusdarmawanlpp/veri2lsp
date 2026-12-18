import React, { useMemo, useState } from 'react';
import {
  FileText,
  FileSpreadsheet,
  Filter
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  AK02DecisionData,
  Asesi,
  Asesor,
  JadwalUji,
  LaporanFilter,
  SkemaSertifikasi,
  TUK
} from '../../types';
import { SweetAlert } from '../common/SweetAlert';

interface LaporanViewProps {
  skemaList?: SkemaSertifikasi[];
  asesorList?: Asesor[];
  tukList?: TUK[];
  asesiList?: Asesi[];
  jadwalList?: JadwalUji[];
  ak02Decisions?: AK02DecisionData[];
}

const MONTH_OPTIONS = [
  { value: 'Semua', label: 'Semua Bulan' },
  { value: '01', label: 'Januari' },
  { value: '02', label: 'Februari' },
  { value: '03', label: 'Maret' },
  { value: '04', label: 'April' },
  { value: '05', label: 'Mei' },
  { value: '06', label: 'Juni' },
  { value: '07', label: 'Juli' },
  { value: '08', label: 'Agustus' },
  { value: '09', label: 'September' },
  { value: '10', label: 'Oktober' },
  { value: '11', label: 'November' },
  { value: '12', label: 'Desember' }
];

export const LaporanView: React.FC<LaporanViewProps> = ({
  skemaList = [],
  asesorList = [],
  tukList = [],
  asesiList = [],
  jadwalList = [],
  ak02Decisions = []
}) => {
  const [filter, setFilter] = useState<LaporanFilter>({
    tahun: 'Semua',
    bulan: 'Semua',
    asesorId: 'Semua',
    skemaId: 'Semua',
    tukId: 'Semua',
    status: 'Semua'
  });

  const [toastOpen, setToastOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState('');

  const rows = useMemo(() => {
    return asesiList.map((asi) => {
      const matchedDecision = ak02Decisions.find((d) => d.asesiId === asi.id);
      const matchedJadwal = jadwalList.find(
        (j) =>
          j.asesiList?.some((item) => item.id === asi.id) ||
          (asi.namaSkema && j.namaSkema.toLowerCase() === asi.namaSkema.toLowerCase())
      );

      const asesorName =
        matchedDecision?.asesorName ||
        asi.asesorPenguji ||
        matchedJadwal?.asesorName ||
        '-';

      const tukName =
        matchedDecision?.tuk ||
        matchedJadwal?.tuk ||
        tukList[0]?.namaTUK ||
        '-';

      const dateStr =
        matchedDecision?.tanggalKeputusan ||
        matchedJadwal?.tanggalUji ||
        asi.tanggalDaftar ||
        '';

      const outcomeStatus: 'K' | 'BK' | 'Proses' =
        matchedDecision?.keputusan === 'Kompeten' || asi.statusAsesmen === 'Kompeten (K)'
          ? 'K'
          : matchedDecision?.keputusan === 'Belum Kompeten' ||
              asi.statusAsesmen === 'Belum Kompeten (BK)'
            ? 'BK'
            : 'Proses';

      const statusLabel =
        outcomeStatus === 'K'
          ? 'Kompeten (K)'
          : outcomeStatus === 'BK'
            ? 'Belum Kompeten (BK)'
            : asi.statusAsesmen;

      return {
        asesi: asi,
        asesorName,
        tukName,
        dateStr,
        outcomeStatus,
        statusLabel
      };
    });
  }, [asesiList, ak02Decisions, jadwalList, tukList]);

  const filteredRows = useMemo(() => {
    const selectedAsesorObj = asesorList.find((a) => a.id === filter.asesorId);
    const selectedSkemaObj = skemaList.find((s) => s.id === filter.skemaId);
    const selectedTukObj = tukList.find((t) => t.id === filter.tukId);

    return rows.filter((r) => {
      if (filter.tahun !== 'Semua' && r.dateStr && !r.dateStr.startsWith(filter.tahun)) {
        return false;
      }
      if (filter.bulan !== 'Semua' && r.dateStr) {
        const monthPart = r.dateStr.split('-')[1];
        if (monthPart !== filter.bulan) return false;
      }
      if (filter.skemaId !== 'Semua') {
        const matchId = r.asesi.skemaId === filter.skemaId;
        const matchName =
          selectedSkemaObj &&
          r.asesi.namaSkema.toLowerCase() === selectedSkemaObj.namaSkema.toLowerCase();
        if (!matchId && !matchName) return false;
      }
      if (filter.asesorId !== 'Semua' && selectedAsesorObj) {
        if (r.asesorName.toLowerCase() !== selectedAsesorObj.nama.toLowerCase()) return false;
      }
      if (filter.tukId !== 'Semua' && selectedTukObj) {
        if (!r.tukName.toLowerCase().includes(selectedTukObj.namaTUK.toLowerCase())) {
          return false;
        }
      }
      if (filter.status !== 'Semua' && r.outcomeStatus !== filter.status) {
        return false;
      }
      return true;
    });
  }, [rows, filter, asesorList, skemaList, tukList]);

  const summary = useMemo(() => {
    const total = filteredRows.length;
    const kCount = filteredRows.filter((r) => r.outcomeStatus === 'K').length;
    const bkCount = filteredRows.filter((r) => r.outcomeStatus === 'BK').length;
    const decided = kCount + bkCount;
    const passPct = decided > 0 ? ((kCount / decided) * 100).toFixed(1) : '0.0';
    const failPct = decided > 0 ? ((bkCount / decided) * 100).toFixed(1) : '0.0';
    const activeTuks = new Set(
      filteredRows.map((r) => r.tukName).filter((t) => t && t !== '-')
    ).size;

    return { total, kCount, bkCount, passPct, failPct, activeTuks };
  }, [filteredRows]);

  const handleExportPDF = () => {
    const doc = new jsPDF({ orientation: 'landscape' });
    doc.setFontSize(14);
    doc.text('LAPORAN REKAPITULASI ASESMEN LSP UNINDRA', 14, 16);
    doc.setFontSize(10);
    doc.text(
      `Periode: ${filter.tahun} | Total Peserta: ${summary.total} | Kompeten: ${summary.kCount} | Belum Kompeten: ${summary.bkCount}`,
      14,
      23
    );

    autoTable(doc, {
      startY: 29,
      head: [['No', 'NPM', 'Nama Asesi', 'Skema Sertifikasi', 'TUK', 'Asesor Penguji', 'Tanggal', 'Keputusan']],
      body: filteredRows.map((r, idx) => [
        String(idx + 1),
        r.asesi.npm,
        r.asesi.nama,
        r.asesi.namaSkema,
        r.tukName,
        r.asesorName,
        r.dateStr || '-',
        r.statusLabel
      ]),
      styles: { fontSize: 8 }
    });

    const fileName = `Laporan_Asesmen_LSP_UNINDRA_${filter.tahun}.pdf`;
    doc.save(fileName);
    setToastMsg(`File ${fileName} berhasil diekspor dan diunduh!`);
    setToastOpen(true);
  };

  const handleExportExcel = () => {
    const sheetRows = filteredRows.map((r, idx) => ({
      No: idx + 1,
      NPM: r.asesi.npm,
      'Nama Asesi': r.asesi.nama,
      'Program Studi': r.asesi.prodi,
      'Skema Sertifikasi': r.asesi.namaSkema,
      TUK: r.tukName,
      'Asesor Penguji': r.asesorName,
      Tanggal: r.dateStr || '-',
      'Status APL-01': r.asesi.statusAPL01,
      Keputusan: r.statusLabel
    }));
    const ws = XLSX.utils.json_to_sheet(sheetRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Rekap Asesmen');
    const fileName = `Laporan_Asesmen_LSP_UNINDRA_${filter.tahun}.xlsx`;
    XLSX.writeFile(wb, fileName);
    setToastMsg(`File ${fileName} berhasil diekspor dan diunduh!`);
    setToastOpen(true);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Header Banner */}
      <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="text-xs font-bold text-sky-700 bg-sky-50 px-2.5 py-0.5 rounded border border-sky-200">
            Laporan Kinerja Asesmen
          </span>
          <h2 className="text-xl font-bold text-gray-900 mt-1">
            Laporan Rekapitulasi & Pelaporan Sertifikasi
          </h2>
          <p className="text-xs text-gray-500">
            Filter dan cetak rekapitulasi data hasil kelulusan asesmen berdasarkan periode, skema, dan TUK.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleExportPDF}
            className="px-4 py-2 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl transition-colors flex items-center gap-1.5"
          >
            <FileText className="w-4 h-4 text-rose-600" /> Export Laporan PDF
          </button>
          <button
            onClick={handleExportExcel}
            className="px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-md transition-all flex items-center gap-1.5"
          >
            <FileSpreadsheet className="w-4 h-4" /> Export Excel (.xlsx)
          </button>
        </div>
      </div>

      {/* MULTI FILTER CONTAINER */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 space-y-4">
        <div className="flex items-center gap-2 border-b border-gray-100 pb-3">
          <Filter className="w-4 h-4 text-blue-600" />
          <h3 className="font-bold text-sm text-gray-900">Filter Parameter Laporan</h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-xs">
          <div>
            <label className="block font-semibold text-gray-700 mb-1">Tahun Asesmen</label>
            <select
              value={filter.tahun}
              onChange={(e) => setFilter({ ...filter, tahun: e.target.value })}
              className="w-full p-2 bg-gray-50 border border-gray-300 rounded-xl"
            >
              <option value="Semua">Semua Tahun</option>
              <option value="2026">Tahun 2026</option>
              <option value="2025">Tahun 2025</option>
              <option value="2024">Tahun 2024</option>
            </select>
          </div>

          <div>
            <label className="block font-semibold text-gray-700 mb-1">Bulan</label>
            <select
              value={filter.bulan}
              onChange={(e) => setFilter({ ...filter, bulan: e.target.value })}
              className="w-full p-2 bg-gray-50 border border-gray-300 rounded-xl"
            >
              {MONTH_OPTIONS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-gray-700 mb-1">Skema Sertifikasi</label>
            <select
              value={filter.skemaId}
              onChange={(e) => setFilter({ ...filter, skemaId: e.target.value })}
              className="w-full p-2 bg-gray-50 border border-gray-300 rounded-xl"
            >
              <option value="Semua">Semua Skema</option>
              {skemaList.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.namaSkema}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-gray-700 mb-1">Asesor Penguji</label>
            <select
              value={filter.asesorId}
              onChange={(e) => setFilter({ ...filter, asesorId: e.target.value })}
              className="w-full p-2 bg-gray-50 border border-gray-300 rounded-xl"
            >
              <option value="Semua">Semua Asesor</option>
              {asesorList.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.nama}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-gray-700 mb-1">TUK / Lokasi</label>
            <select
              value={filter.tukId}
              onChange={(e) => setFilter({ ...filter, tukId: e.target.value })}
              className="w-full p-2 bg-gray-50 border border-gray-300 rounded-xl"
            >
              <option value="Semua">Semua TUK</option>
              {tukList.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.namaTUK}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-gray-700 mb-1">Hasil Kelulusan</label>
            <select
              value={filter.status}
              onChange={(e) => setFilter({ ...filter, status: e.target.value })}
              className="w-full p-2 bg-gray-50 border border-gray-300 rounded-xl"
            >
              <option value="Semua">Semua Status</option>
              <option value="K">Kompeten (K)</option>
              <option value="BK">Belum Kompeten (BK)</option>
              <option value="Proses">Dalam Proses</option>
            </select>
          </div>
        </div>
      </div>

      {/* REKAPITULASI SUMMARY CARDS */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-sm space-y-2">
          <p className="text-xs font-semibold text-gray-500">Total Peserta Asesi Tercatat</p>
          <p className="text-2xl font-extrabold text-gray-900">{summary.total} Orang</p>
          <span className="text-[10px] text-blue-600 font-bold bg-blue-50 px-2 py-0.5 rounded">
            Periode {filter.tahun}
          </span>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-sm space-y-2">
          <p className="text-xs font-semibold text-emerald-700">Jumlah Asesi Kompeten (K)</p>
          <p className="text-2xl font-extrabold text-emerald-600">{summary.kCount} Orang</p>
          <span className="text-[10px] text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded">
            {summary.passPct}% Lulus Sertifikasi
          </span>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-sm space-y-2">
          <p className="text-xs font-semibold text-rose-700">Belum Kompeten (BK)</p>
          <p className="text-2xl font-extrabold text-rose-600">{summary.bkCount} Orang</p>
          <span className="text-[10px] text-rose-700 font-bold bg-rose-50 px-2 py-0.5 rounded">
            {summary.failPct}% Perlu Asesmen Ulang
          </span>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-sm space-y-2">
          <p className="text-xs font-semibold text-amber-700">TUK Aktif Digunakan</p>
          <p className="text-2xl font-extrabold text-amber-600">
            {summary.activeTuks || tukList.length} Lokasi TUK
          </p>
          <span className="text-[10px] text-amber-700 font-bold bg-amber-50 px-2 py-0.5 rounded">
            Data Live Google Sheets
          </span>
        </div>
      </div>

      {/* REKAPITULASI TABLE */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 space-y-4">
        <h3 className="font-bold text-base text-gray-900">
          Tabel Detail Rekapitulasi Asesmen ({filteredRows.length} Data)
        </h3>

        <div className="overflow-x-auto border border-gray-100 rounded-xl">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-gray-200 text-xs font-bold text-gray-700 uppercase">
                <th className="py-3 px-4">No & NPM</th>
                <th className="py-3 px-4">Nama Asesi</th>
                <th className="py-3 px-4">Skema Sertifikasi</th>
                <th className="py-3 px-4">TUK</th>
                <th className="py-3 px-4">Asesor Penguji</th>
                <th className="py-3 px-4 text-center">Keputusan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-xs text-gray-800">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-gray-400">
                    Tidak ada data asesmen yang sesuai dengan filter yang dipilih.
                  </td>
                </tr>
              ) : (
                filteredRows.map((row, idx) => (
                  <tr key={row.asesi.id} className="hover:bg-blue-50/30">
                    <td className="py-3 px-4 font-bold text-gray-500">
                      {idx + 1}. {row.asesi.npm}
                    </td>
                    <td className="py-3 px-4 font-bold text-gray-900">{row.asesi.nama}</td>
                    <td className="py-3 px-4 font-medium text-gray-700">{row.asesi.namaSkema}</td>
                    <td className="py-3 px-4 text-gray-600">{row.tukName}</td>
                    <td className="py-3 px-4 font-medium text-gray-800">{row.asesorName}</td>
                    <td className="py-3 px-4 text-center">
                      <span
                        className={`px-2.5 py-1 rounded font-extrabold text-[11px] ${
                          row.outcomeStatus === 'K'
                            ? 'bg-emerald-100 text-emerald-800'
                            : row.outcomeStatus === 'BK'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {row.statusLabel}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <SweetAlert
        isOpen={toastOpen}
        type="success"
        title="Ekspor Berhasil!"
        message={toastMsg}
        onClose={() => setToastOpen(false)}
      />
    </div>
  );
};
