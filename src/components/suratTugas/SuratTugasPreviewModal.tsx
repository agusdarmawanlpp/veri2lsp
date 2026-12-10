import React from 'react';
import { Download, Printer, X, FileCheck2 } from 'lucide-react';
import { LspProfileConfig, SuratTugasAsesor } from '../../types';
import { LSP_LOGO_URL } from '../../utils/brandAssets';
import { DEFAULT_URAIAN_TUGAS, formatIndonesianDate } from '../../utils/suratTugasFirestore';

interface SuratTugasPreviewModalProps {
  isOpen: boolean;
  items: SuratTugasAsesor[];
  lspProfile: LspProfileConfig;
  onClose: () => void;
  onDownloadPdf: (items: SuratTugasAsesor[]) => void | Promise<void>;
}

const parseTugasPoints = (rawText?: string): string[] => {
  const source = (rawText || DEFAULT_URAIAN_TUGAS).trim();
  return source
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => line.replace(/^\d+[.)]\s*/, ''));
};

export const SuratTugasPreviewModal: React.FC<SuratTugasPreviewModalProps> = ({
  isOpen,
  items,
  lspProfile,
  onClose,
  onDownloadPdf
}) => {
  if (!isOpen || items.length === 0) return null;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-sm flex flex-col items-center justify-center p-3 sm:p-6 overflow-hidden"
    >
      <div className="bg-slate-100 rounded-2xl max-w-5xl w-full max-h-[94vh] flex flex-col shadow-2xl border border-gray-200 overflow-hidden">
        {/* Toolbar */}
        <div className="bg-white border-b border-gray-200 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-[#0D6EFD] flex items-center justify-center">
              <FileCheck2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-gray-900">
                {items.length > 1
                  ? `Preview Cetak Batch (${items.length} Surat Tugas Asesor)`
                  : 'Preview Surat Tugas Asesor Resmi (Format A4)'}
              </h3>
              <p className="text-[11px] text-gray-500">
                {items.length === 1
                  ? `Nomor: ${items[0].nomor_surat} • ${items[0].nama_asesor}`
                  : `Menampilkan ${items.length} lembar surat tugas siap cetak atau unduh PDF gabungan.`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-sm transition-colors"
            >
              <Printer className="w-4 h-4" />
              {items.length > 1 ? `Cetak Semua (${items.length})` : 'Cetak Surat'}
            </button>

            <button
              type="button"
              onClick={() => void onDownloadPdf(items)}
              className="px-4 py-2 bg-[#0D6EFD] hover:bg-blue-700 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-sm transition-colors"
            >
              <Download className="w-4 h-4" />
              {items.length > 1 ? `Unduh PDF Gabungan (${items.length})` : 'Unduh PDF A4'}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-2 text-gray-500 hover:text-gray-800 hover:bg-gray-100 rounded-xl transition-colors"
              title="Tutup Preview"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable A4 Sheets */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-8 space-y-8 bg-slate-200/70">
          <div id="surat-tugas-print-area" className="space-y-8">
            {items.map((record, pageIdx) => {
              const tugasList = parseTugasPoints(record.uraian_tugas);
              return (
                <article
                  key={record.id_surat_tugas || pageIdx}
                  className="surat-tugas-page bg-white max-w-[794px] mx-auto px-10 sm:px-14 py-10 sm:py-12 shadow-lg border border-gray-200 text-slate-900 relative"
                >
                  {/* Kop Surat */}
                  <header className="flex items-center gap-4 pb-3 border-b-[3px] border-double border-slate-900">
                    <div className="w-16 h-16 sm:w-20 sm:h-20 shrink-0 flex items-center justify-center">
                      <img
                        src={LSP_LOGO_URL}
                        alt="Logo LSP P1 UNINDRA"
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <div className="flex-1 text-center leading-snug">
                      <p className="text-xs sm:text-sm font-extrabold tracking-wide uppercase text-slate-900">
                        LEMBAGA SERTIFIKASI PROFESI (LSP) P1
                      </p>
                      <p className="text-sm sm:text-base font-black tracking-wide uppercase text-[#0d47a1]">
                        UNIVERSITAS INDRAPRASTA PGRI
                      </p>
                      <p className="text-[11px] font-bold text-slate-700 mt-0.5">
                        Lisensi BNSP: {lspProfile.noLisensiBnsp || 'LISP-1829-ID'}
                      </p>
                      <p className="text-[11px] text-slate-600">
                        Sekretariat:{' '}
                        {lspProfile.alamatSekretariat ||
                          'Jl. Rangkapan Jaya, Kec. Pancoran Mas, Kota Depok, Jawa Barat 16435'}
                      </p>
                    </div>
                  </header>

                  {/* Title */}
                  <div className="text-center mt-7 mb-6">
                    <h1 className="text-base sm:text-lg font-extrabold tracking-wider uppercase underline underline-offset-4 text-slate-900">
                      SURAT TUGAS
                    </h1>
                    <p className="text-xs sm:text-sm font-medium text-slate-800 mt-1">
                      Nomor: <span className="font-semibold">{record.nomor_surat || '-'}</span>
                    </p>
                    {record.status === 'Draft' && (
                      <span className="inline-block mt-1.5 px-2.5 py-0.5 rounded bg-amber-50 border border-amber-300 text-amber-800 text-[10px] font-bold uppercase tracking-wider">
                        Draft — Belum Diterbitkan
                      </span>
                    )}
                  </div>

                  {/* Letter Body */}
                  <div className="text-[13px] leading-relaxed text-slate-800 space-y-4">
                    <div>
                      <p className="mb-2">Yang bertanda tangan di bawah ini:</p>
                      <table className="w-full text-[13px] ml-2">
                        <tbody>
                          <tr>
                            <td className="w-36 py-0.5 align-top">Nama</td>
                            <td className="w-4 py-0.5 align-top">:</td>
                            <td className="py-0.5 font-bold text-slate-900">
                              {record.nama_penandatangan || 'Dr. Anna Nurfarhana'}
                            </td>
                          </tr>
                          <tr>
                            <td className="w-36 py-0.5 align-top">Jabatan</td>
                            <td className="w-4 py-0.5 align-top">:</td>
                            <td className="py-0.5">
                              {record.jabatan_penandatangan ||
                                'Ketua Lembaga Sertifikasi Profesi P1 Universitas Indraprasta PGRI'}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>

                    <div>
                      <p className="mb-2">Dengan ini menugaskan kepada:</p>
                      <table className="w-full text-[13px] ml-2">
                        <tbody>
                          <tr>
                            <td className="w-36 py-0.5 align-top">Nama</td>
                            <td className="w-4 py-0.5 align-top">:</td>
                            <td className="py-0.5 font-bold text-slate-900">{record.nama_asesor}</td>
                          </tr>
                          <tr>
                            <td className="w-36 py-0.5 align-top">Nomor Registrasi</td>
                            <td className="w-4 py-0.5 align-top">:</td>
                            <td className="py-0.5 font-mono text-[12px]">
                              {record.nomor_registrasi || '-'}
                            </td>
                          </tr>
                          {record.dasar_penugasan && (
                            <tr>
                              <td className="w-36 py-0.5 align-top">Dasar Penugasan</td>
                              <td className="w-4 py-0.5 align-top">:</td>
                              <td className="py-0.5">{record.dasar_penugasan}</td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>

                    <div>
                      <p className="mb-2">
                        Untuk melaksanakan tugas sebagai Asesor Kompetensi pada kegiatan Uji
                        Kompetensi dengan rincian:
                      </p>
                      <table className="w-full text-[13px] ml-2">
                        <tbody>
                          <tr>
                            <td className="w-36 py-0.5 align-top">Skema Sertifikasi</td>
                            <td className="w-4 py-0.5 align-top">:</td>
                            <td className="py-0.5 font-semibold text-slate-900">
                              {record.nama_skema}
                            </td>
                          </tr>
                          <tr>
                            <td className="w-36 py-0.5 align-top">Hari/Tanggal</td>
                            <td className="w-4 py-0.5 align-top">:</td>
                            <td className="py-0.5">
                              {formatIndonesianDate(record.tanggal_asesmen, true)}
                            </td>
                          </tr>
                          <tr>
                            <td className="w-36 py-0.5 align-top">Waktu</td>
                            <td className="w-4 py-0.5 align-top">:</td>
                            <td className="py-0.5">{record.waktu_asesmen || '-'}</td>
                          </tr>
                          <tr>
                            <td className="w-36 py-0.5 align-top">Tempat</td>
                            <td className="w-4 py-0.5 align-top">:</td>
                            <td className="py-0.5">{record.nama_tuk}</td>
                          </tr>
                          <tr>
                            <td className="w-36 py-0.5 align-top">Alamat</td>
                            <td className="w-4 py-0.5 align-top">:</td>
                            <td className="py-0.5">{record.alamat_tuk || '-'}</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>

                    <div>
                      <p className="mb-2">Adapun tugas asesor adalah:</p>
                      <ol className="list-decimal pl-6 space-y-1">
                        {tugasList.map((point, idx) => (
                          <li key={idx} className="pl-1">
                            {point}
                          </li>
                        ))}
                      </ol>
                    </div>

                    <p>
                      Demikian surat tugas ini dibuat untuk dilaksanakan dengan penuh tanggung jawab
                      sesuai pedoman BNSP dan ketentuan LSP P1 Universitas Indraprasta PGRI.
                    </p>
                  </div>

                  {/* Signature Block */}
                  <div className="mt-10 flex justify-end">
                    <div className="w-72 text-[13px] leading-snug">
                      <p>Depok, {formatIndonesianDate(record.tanggal_surat)}</p>
                      <p className="mt-0.5">
                        {record.jabatan_penandatangan ||
                          'Ketua/Pimpinan LSP P1 Universitas Indraprasta PGRI'}
                      </p>
                      <div className="h-20" />
                      <p className="font-bold underline underline-offset-4 text-slate-900">
                        {record.nama_penandatangan || 'Dr. Anna Nurfarhana'}
                      </p>
                    </div>
                  </div>

                  {/* Schedule footer metadata */}
                  {(record.kodeJadwal || typeof record.jumlahPeserta === 'number') && (
                    <div className="mt-8 pt-3 border-t border-gray-100 text-[10px] text-gray-400 flex items-center justify-between">
                      <span>
                        Kode Jadwal: {record.kodeJadwal || '-'}
                        {typeof record.jumlahPeserta === 'number'
                          ? ` • Peserta Uji: ${record.jumlahPeserta} Asesi`
                          : ''}
                      </span>
                      <span>LSP P1 Universitas Indraprasta PGRI</span>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
