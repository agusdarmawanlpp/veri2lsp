import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Download,
  FileText,
  HelpCircle,
  Loader2,
  MousePointerClick,
  Printer,
  Search,
  ShieldCheck,
  UserCheck,
  Users,
  Wrench,
  X
} from 'lucide-react';
import {
  MANUAL_BOOK_METADATA,
  MANUAL_ROLE_SECTIONS,
  MANUAL_TROUBLESHOOTING,
  ManualRoleKey
} from '../../data/manualBookData';
import { LspProfileConfig, Role } from '../../types';
import { LSP_LOGO_URL } from '../../utils/brandAssets';
import { downloadManualBookPdf } from '../../utils/manualBookPdf';

interface ManualBookViewProps {
  currentRole?: Role;
  lspProfile?: LspProfileConfig;
  isModal?: boolean;
  onClose?: () => void;
  onNavigateToMenu?: (menuId: string) => void;
}

type TabFilter = 'all' | ManualRoleKey;

const mapUserRoleToTab = (role?: Role): TabFilter => {
  if (!role) return 'all';
  if (role === 'asesi') return 'asesi';
  if (role === 'asesor') return 'asesor';
  if (role === 'adminTUK') return 'adminTUK';
  if (role === 'admin' || role === 'pimpinan') return 'admin';
  return 'all';
};

const ROLE_TAB_ITEMS: { key: TabFilter; label: string; shortDesc: string }[] = [
  { key: 'all', label: 'Semua Panduan', shortDesc: 'Lengkap 5 Role' },
  { key: 'umum', label: 'Dual Login & Akun', shortDesc: 'Google & Username' },
  { key: 'asesi', label: 'Asesi (Peserta)', shortDesc: '8 Tahap Uji' },
  { key: 'admin', label: 'Admin / Admin LSP', shortDesc: 'Verifikasi s.d. Sertifikat' },
  { key: 'adminTUK', label: 'Admin TUK', shortDesc: 'TUK & Jadwal' },
  { key: 'asesor', label: 'Asesor Penguji', shortDesc: 'MET s.d. Keputusan K/BK' }
];

export const ManualBookView: React.FC<ManualBookViewProps> = ({
  currentRole,
  lspProfile,
  isModal = false,
  onClose,
  onNavigateToMenu
}) => {
  const [activeTab, setActiveTab] = useState<TabFilter>(() =>
    currentRole ? mapUserRoleToTab(currentRole) : 'all'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [isExportingAll, setIsExportingAll] = useState(false);
  const [isExportingTab, setIsExportingTab] = useState(false);

  const filteredSections = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return MANUAL_ROLE_SECTIONS.filter((sec) => activeTab === 'all' || sec.id === activeTab)
      .map((sec) => {
        if (!q) return sec;
        const matchedSteps = sec.steps.filter((step) => {
          const haystack = [
            step.title,
            step.menuPath || '',
            step.summary,
            ...step.actions,
            ...(step.buttonLabels || []),
            step.tips || ''
          ]
            .join(' ')
            .toLowerCase();
          return haystack.includes(q);
        });
        return { ...sec, steps: matchedSteps };
      })
      .filter((sec) => sec.steps.length > 0);
  }, [activeTab, searchQuery]);

  const handleDownloadPdf = async (scope: TabFilter) => {
    if (scope === 'all') {
      setIsExportingAll(true);
    } else {
      setIsExportingTab(true);
    }
    try {
      await downloadManualBookPdf(scope, lspProfile);
    } finally {
      setIsExportingAll(false);
      setIsExportingTab(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const getBadgeStyle = (roleId: ManualRoleKey) => {
    switch (roleId) {
      case 'asesi':
        return 'bg-amber-50 text-amber-800 border-amber-200';
      case 'admin':
        return 'bg-blue-50 text-[#0D6EFD] border-blue-200';
      case 'adminTUK':
        return 'bg-purple-50 text-purple-700 border-purple-200';
      case 'asesor':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      default:
        return 'bg-slate-100 text-slate-800 border-slate-200';
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Header Control Card (Hidden in Print) */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5 sm:p-6 space-y-5 print:hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-white border border-gray-200 p-1.5 flex items-center justify-center shrink-0 shadow-xs">
              <img
                src={LSP_LOGO_URL}
                alt="Logo LSP UNINDRA"
                className="w-full h-full object-contain"
              />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded bg-blue-50 text-[#0D6EFD] border border-blue-200">
                  Panduan Resmi Sistem
                </span>
                <span className="text-[11px] font-semibold text-gray-500">
                  {MANUAL_BOOK_METADATA.version}
                </span>
              </div>
              <h2 className="text-lg sm:text-xl font-extrabold text-gray-900 mt-1">
                {MANUAL_BOOK_METADATA.title} — LSP P1 UNINDRA
              </h2>
              <p className="text-xs text-gray-500">
                Panduan operasional langkah demi langkah untuk Asesi, Admin / Admin LSP, Admin TUK, dan Asesor sesuai alur & tombol aplikasi.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {activeTab !== 'all' && (
              <button
                type="button"
                onClick={() => void handleDownloadPdf(activeTab)}
                disabled={isExportingTab}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-xs inline-flex items-center gap-1.5 shadow-sm transition-colors"
              >
                {isExportingTab ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                <span>Unduh PDF Role Ini</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleDownloadPdf('all')}
              disabled={isExportingAll}
              className="px-4 py-2 rounded-xl bg-[#0D6EFD] hover:bg-blue-700 disabled:opacity-60 text-white font-bold text-xs inline-flex items-center gap-1.5 shadow-md transition-colors"
            >
              {isExportingAll ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              <span>Download Manual Book Lengkap (PDF)</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 font-bold text-xs inline-flex items-center gap-1.5 transition-colors"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak</span>
            </button>

            {isModal && onClose && (
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-600 transition-colors"
                title="Tutup Manual Book"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Search & Role Tabs */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-2 border-t border-gray-100">
          <div className="flex flex-wrap items-center gap-1.5">
            {ROLE_TAB_ITEMS.map((tab) => {
              const isActive = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  className={`px-3 py-2 rounded-xl text-xs font-bold transition-all border text-left ${
                    isActive
                      ? 'bg-[#1e2d3b] text-white border-[#1e2d3b] shadow-sm'
                      : 'bg-gray-50 hover:bg-blue-50/70 text-gray-700 border-gray-200'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`hidden xl:inline-block ml-1.5 text-[10px] font-medium ${
                      isActive ? 'text-blue-200' : 'text-gray-400'
                    }`}
                  >
                    ({tab.shortDesc})
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full md:w-72 shrink-0">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari langkah, menu, APL-01, MET..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:border-[#0D6EFD] focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Printable & Readable Manual Content */}
      <div id="manual-book-print-area" className="space-y-6">
        {/* Print-only Institutional Header */}
        <div className="hidden print:block bg-white border-b-2 border-slate-900 pb-4 mb-4">
          <div className="flex items-center gap-4">
            <img src={LSP_LOGO_URL} alt="Logo LSP UNINDRA" className="w-14 h-14 object-contain" />
            <div>
              <h1 className="text-lg font-extrabold text-slate-900 uppercase">
                {lspProfile?.namaLembaga || 'LSP P1 Universitas Indraprasta PGRI'}
              </h1>
              <p className="text-xs text-slate-600">
                {MANUAL_BOOK_METADATA.license} •{' '}
                {lspProfile?.alamatSekretariat || MANUAL_BOOK_METADATA.address}
              </p>
              <p className="text-sm font-bold text-[#0D6EFD] mt-1">
                {MANUAL_BOOK_METADATA.title} — {MANUAL_BOOK_METADATA.systemName}
              </p>
            </div>
          </div>
        </div>

        {/* Role Matrix Summary when Viewing All */}
        {activeTab === 'all' && !searchQuery.trim() && (
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-[#0D6EFD]" />
              <h3 className="font-bold text-sm text-gray-900">
                Ringkasan 5 Peran Pengguna Sistem (Terintegrasi Database &amp; Role ID)
              </h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
              <button
                type="button"
                onClick={() => setActiveTab('asesi')}
                className="text-left p-3.5 rounded-xl bg-amber-50/70 hover:bg-amber-50 border border-amber-200 transition-colors space-y-1"
              >
                <span className="text-[10px] font-extrabold text-amber-800 uppercase">
                  Role 3 • Asesi
                </span>
                <p className="font-bold text-gray-900">Peserta Sertifikasi</p>
                <p className="text-[11px] text-gray-600">
                  Daftar, APL-01, APL-02, Jadwal, CBT/IA, Cek K/BK &amp; Sertifikat.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('admin')}
                className="text-left p-3.5 rounded-xl bg-blue-50/70 hover:bg-blue-50 border border-blue-200 transition-colors space-y-1"
              >
                <span className="text-[10px] font-extrabold text-[#0D6EFD] uppercase">
                  Role 1 • Admin
                </span>
                <p className="font-bold text-gray-900">Administrator LSP</p>
                <p className="text-[11px] text-gray-600">
                  Verifikasi APL-01, Jadwal, Surat Tugas, Keputusan &amp; Sertifikat.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('admin')}
                className="text-left p-3.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 transition-colors space-y-1"
              >
                <span className="text-[10px] font-extrabold text-slate-700 uppercase">
                  Role 4 • Admin LSP
                </span>
                <p className="font-bold text-gray-900">Pimpinan / Monitoring</p>
                <p className="text-[11px] text-gray-600">
                  Pantau Jadwal, Surat Tugas, K/BK, Sertifikat &amp; Laporan.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('adminTUK')}
                className="text-left p-3.5 rounded-xl bg-purple-50/70 hover:bg-purple-50 border border-purple-200 transition-colors space-y-1"
              >
                <span className="text-[10px] font-extrabold text-purple-700 uppercase">
                  Role 5 • Admin TUK
                </span>
                <p className="font-bold text-gray-900">Pengelola TUK</p>
                <p className="text-[11px] text-gray-600">
                  Master TUK, kapasitas ruang, jadwal &amp; pantau sesi CBT.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('asesor')}
                className="text-left p-3.5 rounded-xl bg-emerald-50/70 hover:bg-emerald-50 border border-emerald-200 transition-colors space-y-1"
              >
                <span className="text-[10px] font-extrabold text-emerald-700 uppercase">
                  Role 2 • Asesor
                </span>
                <p className="font-bold text-gray-900">Asesor Kompetensi</p>
                <p className="text-[11px] text-gray-600">
                  Login MET, Surat Tugas, Review APL-01/02, Uji &amp; K/BK.
                </p>
              </button>
            </div>
          </div>
        )}

        {/* Role Guide Sections */}
        {filteredSections.length === 0 ? (
          <div className="bg-white rounded-2xl border border-gray-200 p-10 text-center space-y-2">
            <BookOpen className="w-10 h-10 text-gray-300 mx-auto" />
            <p className="text-sm font-bold text-gray-800">
              Tidak ditemukan langkah yang cocok dengan &ldquo;{searchQuery}&rdquo;
            </p>
            <p className="text-xs text-gray-500">
              Coba kata kunci lain seperti &ldquo;APL-01&rdquo;, &ldquo;Surat Tugas&rdquo;, &ldquo;MET&rdquo;, atau &ldquo;Sertifikat&rdquo;.
            </p>
          </div>
        ) : (
          filteredSections.map((section) => (
            <section
              key={section.id}
              className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden"
            >
              {/* Section Banner */}
              <div className="p-5 sm:p-6 bg-slate-50 border-b border-gray-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg border text-[11px] font-bold ${getBadgeStyle(
                      section.id
                    )}`}
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    {section.badge}
                  </span>
                  <h3 className="text-base sm:text-lg font-extrabold text-gray-900">
                    {section.title}
                  </h3>
                  <p className="text-xs text-gray-600">{section.subtitle}</p>
                </div>

                {onNavigateToMenu && section.id === 'asesi' && (
                  <button
                    type="button"
                    onClick={() => onNavigateToMenu('pelaksanaan-apl01')}
                    className="print:hidden px-3.5 py-2 rounded-xl bg-white hover:bg-blue-50 text-[#0D6EFD] border border-blue-200 font-bold text-xs shrink-0"
                  >
                    Buka Formulir APL-01
                  </button>
                )}
              </div>

              <div className="px-5 sm:px-6 pt-4">
                <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-100 text-[11px] text-blue-900 flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#0D6EFD] shrink-0 mt-0.5" />
                  <span>{section.roleInfo}</span>
                </div>
              </div>

              {/* Numbered Step Cards */}
              <div className="p-5 sm:p-6 space-y-4">
                {section.steps.map((step) => (
                  <div
                    key={`${section.id}-${step.stepNumber}`}
                    className="rounded-xl border border-gray-200 bg-white hover:border-blue-200 transition-colors p-4 sm:p-5 space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                      <div className="flex items-start gap-3">
                        <div className="w-7 h-7 rounded-lg bg-[#1e2d3b] text-white font-extrabold text-xs flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                          {step.stepNumber}
                        </div>
                        <div>
                          <h4 className="font-bold text-sm text-gray-900">{step.title}</h4>
                          <p className="text-xs text-gray-500 mt-0.5">{step.summary}</p>
                        </div>
                      </div>

                      {step.menuPath && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-slate-700 font-semibold text-[11px] shrink-0">
                          <FileText className="w-3 h-3 text-[#0D6EFD]" />
                          {step.menuPath}
                        </span>
                      )}
                    </div>

                    <ul className="space-y-1.5 pl-10 text-xs text-gray-700">
                      {step.actions.map((action, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                          <span className="leading-relaxed">{action}</span>
                        </li>
                      ))}
                    </ul>

                    {step.buttonLabels && step.buttonLabels.length > 0 && (
                      <div className="pl-10 flex flex-wrap items-center gap-1.5 pt-1">
                        <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider flex items-center gap-1 mr-1">
                          <MousePointerClick className="w-3 h-3" /> Tombol / Menu:
                        </span>
                        {step.buttonLabels.map((btn) => (
                          <span
                            key={btn}
                            className="px-2 py-0.5 rounded-md bg-blue-50 text-[#0D6EFD] border border-blue-200 font-semibold text-[11px]"
                          >
                            {btn}
                          </span>
                        ))}
                      </div>
                    )}

                    {step.tips && (
                      <div className="ml-10 p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900 flex items-start gap-2">
                        <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                        <span>{step.tips}</span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          ))
        )}

        {/* Troubleshooting Section */}
        <section className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="p-5 bg-slate-50 border-b border-gray-200 flex items-center gap-2.5">
            <Wrench className="w-4 h-4 text-[#0D6EFD]" />
            <div>
              <h3 className="font-bold text-sm text-gray-900">
                Penanganan Masalah Umum (Troubleshooting)
              </h3>
              <p className="text-[11px] text-gray-500">
                Solusi cepat jika mengalami kendala login, verifikasi email, atau akses formulir.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-white border-b border-gray-200 text-[11px] font-bold text-gray-600 uppercase">
                  <th className="py-3 px-4 w-1/4">Kendala</th>
                  <th className="py-3 px-4 w-1/3">Penyebab</th>
                  <th className="py-3 px-4">Langkah Penyelesaian</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {MANUAL_TROUBLESHOOTING.map((item, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-bold text-gray-900 align-top">
                      <span className="inline-flex items-start gap-1.5">
                        <HelpCircle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                        <span>{item.issue}</span>
                      </span>
                    </td>
                    <td className="py-3 px-4 text-gray-600 align-top">{item.cause}</td>
                    <td className="py-3 px-4 text-gray-800 font-medium align-top">
                      {item.resolution}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
};
