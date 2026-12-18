import React, { useState, useRef } from 'react';
import {
  Search,
  Plus,
  FileSpreadsheet,
  Upload,
  Download,
  Edit,
  Trash2,
  Eye,
  ChevronLeft,
  ChevronRight,
  CalendarPlus,
  CheckCircle2,
  AlertCircle,
  UserCheck,
  Sparkles,
  X,
  Cloud,
  KeyRound,
  Copy,
  Check,
  RotateCcw
} from 'lucide-react';
import { Asesi, JadwalUji, SkemaSertifikasi, TUK, User } from '../../types';
import { INITIAL_ASESI } from '../../data/mockData';
import {
  ASESI_XLS_HEADERS,
  parseAsesiExcelFile,
  exportAsesiToXls,
  downloadAsesiTemplateXls,
  generateAutoSchedulesFromAsesi
} from '../../utils/excelAsesiJadwal';
import {
  DEFAULT_ASESI_PASSWORD,
  buildAsesiUserMap,
  derivePreferredAsesiUsername
} from '../../utils/asesiUserSync';
import { SweetAlert } from '../common/SweetAlert';

interface AsesiMasterViewProps {
  asesiList: Asesi[];
  setAsesiList: React.Dispatch<React.SetStateAction<Asesi[]>>;
  tukList: TUK[];
  skemaList?: SkemaSertifikasi[];
  userList?: User[];
  autoCreateAsesiUser?: boolean;
  onSyncAsesiUsers?: () => number;
  onAddAutoSchedules: (newSchedules: JadwalUji[], replaceAuto?: boolean) => void;
  onNavigateToJadwal: () => void;
  onNavigateToDriveDb?: () => void;
  onNavigateToUsers?: () => void;
}

export const AsesiMasterView: React.FC<AsesiMasterViewProps> = ({
  asesiList,
  setAsesiList,
  tukList,
  skemaList = [],
  userList = [],
  autoCreateAsesiUser = true,
  onSyncAsesiUsers,
  onAddAutoSchedules,
  onNavigateToJadwal,
  onNavigateToDriveDb,
  onNavigateToUsers
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [copiedUserId, setCopiedUserId] = useState<string | null>(null);
  const asesiUserMap = buildAsesiUserMap(userList);

  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [filterAsesor, setFilterAsesor] = useState('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 8;

  // Drag & Drop State
  const [isDragging, setIsDragging] = useState(false);

  // Import Preview Modal State
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importedPreview, setImportedPreview] = useState<Asesi[]>([]);
  const [importFileName, setImportFileName] = useState('');
  const [importMode, setImportMode] = useState<'append' | 'replace'>('append');
  const [autoScheduleOnImport, setAutoScheduleOnImport] = useState(true);
  const [autoScheduleDate, setAutoScheduleDate] = useState(
    new Date(Date.now() + 86400000 * 3).toISOString().slice(0, 10)
  );
  const [autoScheduleQuota, setAutoScheduleQuota] = useState(20);
  const [importError, setImportError] = useState('');

  // CRUD Modal State
  const [crudModalOpen, setCrudModalOpen] = useState(false);
  const [crudMode, setCrudMode] = useState<'add' | 'edit' | 'detail'>('add');
  const [selectedAsesi, setSelectedAsesi] = useState<Asesi | null>(null);
  const activeSkemas = skemaList.filter((s) => s.status === 'Aktif');
  const defaultActiveSkema = activeSkemas[0] || skemaList[0];

  const emptyFormState = {
    no: '',
    nama: '',
    nik: '',
    phone: '',
    email: '',
    fotoUrl: '',
    skemaId: defaultActiveSkema?.id || 'SKM-001',
    namaSkema: defaultActiveSkema?.namaSkema || 'LSP P1 UNINDRA',
    lsp: 'LSP P1 UNINDRA',
    statusVerifikasi: 'Terverifikasi',
    asesorPenguji: '',
    pekerjaan: '',
    pendidikan: '',
    alamatKtp: '',
    alamatTinggal: ''
  };
  const [formState, setFormState] = useState(emptyFormState);
  const [initialFormState, setInitialFormState] = useState(emptyFormState);

  // Alerts
  const [deleteAlertOpen, setDeleteAlertOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmCloseCrudOpen, setConfirmCloseCrudOpen] = useState(false);
  const [resetAlertOpen, setResetAlertOpen] = useState(false);
  const [successAlertOpen, setSuccessAlertOpen] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');

  const uniqueAsesors = Array.from(
    new Set(asesiList.map((a) => a.asesorPenguji).filter(Boolean))
  ) as string[];

  const uniqueStatuses = Array.from(
    new Set(asesiList.map((a) => a.statusVerifikasi || a.statusAPL01).filter(Boolean))
  ) as string[];

  const filteredData = asesiList.filter((row) => {
    const statusVal = row.statusVerifikasi || row.statusAPL01 || '';
    const matchStatus = filterStatus === 'ALL' || statusVal === filterStatus;
    const matchAsesor = filterAsesor === 'ALL' || (row.asesorPenguji || '') === filterAsesor;
    const q = search.toLowerCase();
    const matchSearch =
      !q ||
      [
        row.nama,
        row.nik,
        row.npm,
        row.phone,
        row.email,
        row.lsp,
        row.asesorPenguji,
        row.pekerjaan,
        row.pendidikan,
        row.alamatKtp,
        row.alamatTinggal
      ].some((v) => v && String(v).toLowerCase().includes(q));

    return matchStatus && matchAsesor && matchSearch;
  });

  const totalPages = Math.max(1, Math.ceil(filteredData.length / itemsPerPage));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedData = filteredData.slice(
    (safePage - 1) * itemsPerPage,
    safePage * itemsPerPage
  );

  const handleFileSelected = async (file: File) => {
    setImportError('');
    try {
      const parsed = await parseAsesiExcelFile(file, skemaList);
      setImportedPreview(parsed);
      setImportFileName(file.name);
      setImportModalOpen(true);
    } catch (err: any) {
      setImportError(err?.message || 'Gagal membaca file XLS/XLSX.');
    }
  };

  const handleConfirmImport = () => {
    if (importedPreview.length === 0) return;

    let updatedList: Asesi[];
    if (importMode === 'replace') {
      updatedList = importedPreview.map((item, idx) => ({ ...item, no: idx + 1 }));
    } else {
      const startNo = asesiList.length + 1;
      const appended = importedPreview.map((item, idx) => ({
        ...item,
        no: item.no || startNo + idx
      }));
      updatedList = [...asesiList, ...appended];
    }

    setAsesiList(updatedList);
    setImportModalOpen(false);
    setCurrentPage(1);

    if (autoScheduleOnImport) {
      const sourceForSchedule = importMode === 'replace' ? updatedList : importedPreview;
      const generatedSchedules = generateAutoSchedulesFromAsesi(sourceForSchedule, {
        tanggalMulai: autoScheduleDate,
        kuotaPerSesi: autoScheduleQuota,
        tukList,
        onlyVerified: true,
        groupByLsp: true,
        namaKegiatanPrefix: 'Uji Kompetensi (Import XLS)'
      });

      if (generatedSchedules.length > 0) {
        onAddAutoSchedules(generatedSchedules, importMode === 'replace');
        setSuccessMessage(
          `Berhasil mengimpor ${importedPreview.length} data asesi dari "${importFileName}", membuat ${importedPreview.length} akun user (Role: ASESI, Password: ${DEFAULT_ASESI_PASSWORD}), dan membuat ${generatedSchedules.length} jadwal ujian otomatis!`
        );
      } else {
        setSuccessMessage(
          `Berhasil mengimpor ${importedPreview.length} data asesi dan membuat akun user otomatis (Role: ASESI, Password: ${DEFAULT_ASESI_PASSWORD})! (Belum ada asesi berstatus Terverifikasi untuk dijadwalkan otomatis).`
        );
      }
    } else {
      setSuccessMessage(
        `Berhasil mengimpor ${importedPreview.length} data asesi dari "${importFileName}" serta membuat akun user otomatis (Role: ASESI, Password: ${DEFAULT_ASESI_PASSWORD})!`
      );
    }
    setSuccessAlertOpen(true);
  };

  const handleOpenAdd = () => {
    setCrudMode('add');
    setSelectedAsesi(null);
    const nextState = {
      no: String(asesiList.length + 1),
      nama: '',
      nik: '',
      phone: '',
      email: '',
      fotoUrl: '',
      skemaId: defaultActiveSkema?.id || 'SKM-001',
      namaSkema: defaultActiveSkema?.namaSkema || 'LSP P1 UNINDRA',
      lsp: 'LSP P1 UNINDRA',
      statusVerifikasi: 'Terverifikasi',
      asesorPenguji: uniqueAsesors[0] || 'Dr. Ir. Hendra Saputra, M.T.',
      pekerjaan: '',
      pendidikan: '',
      alamatKtp: '',
      alamatTinggal: ''
    };
    setFormState(nextState);
    setInitialFormState(nextState);
    setCrudModalOpen(true);
  };

  const handleOpenEdit = (row: Asesi) => {
    setCrudMode('edit');
    setSelectedAsesi(row);
    const nextState = {
      no: String(row.no ?? ''),
      nama: row.nama || '',
      nik: row.nik || row.npm || '',
      phone: row.phone || '',
      email: row.email || '',
      fotoUrl: row.fotoUrl || '',
      skemaId: row.skemaId || defaultActiveSkema?.id || 'SKM-001',
      namaSkema: row.namaSkema || row.lsp || defaultActiveSkema?.namaSkema || 'LSP P1 UNINDRA',
      lsp: row.lsp || row.namaSkema || 'LSP P1 UNINDRA',
      statusVerifikasi: row.statusVerifikasi || row.statusAPL01 || 'Terverifikasi',
      asesorPenguji: row.asesorPenguji || '',
      pekerjaan: row.pekerjaan || '',
      pendidikan: row.pendidikan || row.prodi || '',
      alamatKtp: row.alamatKtp || '',
      alamatTinggal: row.alamatTinggal || ''
    };
    setFormState(nextState);
    setInitialFormState(nextState);
    setCrudModalOpen(true);
  };

  const handleOpenDetail = (row: Asesi) => {
    setCrudMode('detail');
    setSelectedAsesi(row);
    const nextState = {
      no: String(row.no ?? ''),
      nama: row.nama || '',
      nik: row.nik || row.npm || '',
      phone: row.phone || '',
      email: row.email || '',
      fotoUrl: row.fotoUrl || '',
      skemaId: row.skemaId || '',
      namaSkema: row.namaSkema || row.lsp || '',
      lsp: row.lsp || row.namaSkema || 'LSP P1 UNINDRA',
      statusVerifikasi: row.statusVerifikasi || row.statusAPL01 || 'Terverifikasi',
      asesorPenguji: row.asesorPenguji || '',
      pekerjaan: row.pekerjaan || '',
      pendidikan: row.pendidikan || row.prodi || '',
      alamatKtp: row.alamatKtp || '',
      alamatTinggal: row.alamatTinggal || ''
    };
    setFormState(nextState);
    setInitialFormState(nextState);
    setCrudModalOpen(true);
  };

  const isCrudDirty =
    crudMode !== 'detail' && JSON.stringify(formState) !== JSON.stringify(initialFormState);

  const handleAttemptCloseCrudModal = () => {
    if (isCrudDirty) {
      setConfirmCloseCrudOpen(true);
    } else {
      setCrudModalOpen(false);
    }
  };

  const mapVerifikasiStatusToAPL01 = (val: string): Asesi['statusAPL01'] => {
    const s = val.toLowerCase();
    if (s.includes('tolak')) return 'Ditolak';
    if (s.includes('pending')) return 'Pending';
    if (s.includes('draft')) return 'Draft';
    return 'Terverifikasi';
  };

  const handleInlineStatusChange = (asesiId: string, newStatusVerifikasi: string) => {
    const mappedAPL01 = mapVerifikasiStatusToAPL01(newStatusVerifikasi);
    setAsesiList((prev) =>
      prev.map((item) =>
        item.id === asesiId
          ? {
              ...item,
              statusVerifikasi: newStatusVerifikasi,
              statusAPL01: mappedAPL01
            }
          : item
      )
    );
  };

  const handleConfirmResetDefault = () => {
    setAsesiList(INITIAL_ASESI);
    setSearch('');
    setFilterStatus('ALL');
    setFilterAsesor('ALL');
    setCurrentPage(1);
    setSuccessMessage(
      `Data asesi berhasil dikembalikan ke daftar awal sistem (${INITIAL_ASESI.length} data default)!`
    );
    setSuccessAlertOpen(true);
  };

  const handleSaveCrud = (e: React.FormEvent) => {
    e.preventDefault();
    const mappedStatus: Asesi['statusAPL01'] =
      formState.statusVerifikasi.toLowerCase().includes('tolak')
        ? 'Ditolak'
        : formState.statusVerifikasi.toLowerCase().includes('pending')
          ? 'Pending'
          : formState.statusVerifikasi.toLowerCase().includes('draft')
            ? 'Draft'
            : 'Terverifikasi';

    if (crudMode === 'add') {
      const matchedSkema = skemaList.find((s) => s.id === formState.skemaId);
      const newAsesi: Asesi = {
        id: `ASI-${Date.now()}`,
        no: Number(formState.no) || asesiList.length + 1,
        npm: formState.nik || `NPM-${Date.now()}`,
        nik: formState.nik,
        nama: formState.nama,
        email: formState.email,
        phone: formState.phone,
        prodi: formState.pendidikan || 'Umum',
        skemaId: matchedSkema?.id || formState.skemaId || 'SKM-001',
        namaSkema: matchedSkema?.namaSkema || formState.namaSkema || formState.lsp || 'LSP P1 UNINDRA',
        lsp: formState.lsp,
        statusAPL01: mappedStatus,
        statusVerifikasi: formState.statusVerifikasi,
        statusAPL02: 'Mandiri Kompeten',
        statusAsesmen: 'Belum Diuji',
        asesorPenguji: formState.asesorPenguji,
        pekerjaan: formState.pekerjaan,
        pendidikan: formState.pendidikan,
        alamatKtp: formState.alamatKtp,
        alamatTinggal: formState.alamatTinggal || formState.alamatKtp,
        tanggalDaftar: new Date().toISOString().slice(0, 10),
        fotoUrl: formState.fotoUrl || undefined
      };
      setAsesiList([newAsesi, ...asesiList]);
      const generatedUsername = derivePreferredAsesiUsername(newAsesi);
      setSuccessMessage(
        `Data asesi baru berhasil ditambahkan & akun user otomatis dibuat! Username: ${generatedUsername} | Peran: ASESI | Password: ${DEFAULT_ASESI_PASSWORD}`
      );
    } else if (crudMode === 'edit' && selectedAsesi) {
      const matchedSkema = skemaList.find((s) => s.id === formState.skemaId);
      setAsesiList(
        asesiList.map((item) =>
          item.id === selectedAsesi.id
            ? {
                ...item,
                no: Number(formState.no) || item.no,
                nik: formState.nik,
                npm: formState.nik || item.npm,
                nama: formState.nama,
                phone: formState.phone,
                email: formState.email,
                fotoUrl: formState.fotoUrl || undefined,
                skemaId: matchedSkema?.id || formState.skemaId || item.skemaId,
                namaSkema: matchedSkema?.namaSkema || formState.namaSkema || formState.lsp || item.namaSkema,
                lsp: formState.lsp,
                statusVerifikasi: formState.statusVerifikasi,
                statusAPL01: mappedStatus,
                asesorPenguji: formState.asesorPenguji,
                pekerjaan: formState.pekerjaan,
                pendidikan: formState.pendidikan,
                prodi: formState.pendidikan || item.prodi,
                alamatKtp: formState.alamatKtp,
                alamatTinggal: formState.alamatTinggal
              }
            : item
        )
      );
      setSuccessMessage('Perubahan data asesi berhasil disimpan!');
    }

    setCrudModalOpen(false);
    setSuccessAlertOpen(true);
  };

  const handleDeleteConfirm = () => {
    if (deletingId) {
      setAsesiList(asesiList.filter((a) => a.id !== deletingId));
      setSuccessMessage('Data asesi berhasil dihapus!');
      setSuccessAlertOpen(true);
    }
  };

  const handleQuickAutoSchedule = () => {
    const generated = generateAutoSchedulesFromAsesi(asesiList, {
      tanggalMulai: autoScheduleDate,
      kuotaPerSesi: autoScheduleQuota,
      tukList,
      onlyVerified: true,
      groupByLsp: true,
      namaKegiatanPrefix: 'Uji Kompetensi Otomatis'
    });

    if (generated.length === 0) {
      setImportError('Tidak ada asesi berstatus Terverifikasi untuk dibuatkan jadwal otomatis.');
      return;
    }

    onAddAutoSchedules(generated, false);
    setSuccessMessage(
      `Berhasil membuat ${generated.length} jadwal ujian otomatis berdasarkan Asesor Penguji & LSP! Membuka halaman Jadwal Uji...`
    );
    setSuccessAlertOpen(true);
    setTimeout(() => {
      onNavigateToJadwal();
    }, 900);
  };

  const handleManualSyncUsers = () => {
    const count = onSyncAsesiUsers ? onSyncAsesiUsers() : asesiList.length;
    setSuccessMessage(
      `Sinkronisasi selesai! Sebanyak ${count} akun user dengan peran "ASESI" dan password default "${DEFAULT_ASESI_PASSWORD}" telah aktif pada menu Data User.`
    );
    setSuccessAlertOpen(true);
  };

  const handleCopyCredentials = (id: string, username: string, password: string) => {
    const text = `Username: ${username} | Role: ASESI | Password: ${password}`;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    setCopiedUserId(id);
    setTimeout(() => setCopiedUserId(null), 1800);
  };

  const getAsesiAccountPreview = (row: Asesi) => {
    const linked = asesiUserMap[row.id];
    return {
      username: linked?.username || derivePreferredAsesiUsername(row),
      role: 'ASESI',
      password: DEFAULT_ASESI_PASSWORD
    };
  };

  const renderStatusBadge = (status: string) => {
    const s = status.toLowerCase();
    if (s.includes('verif') || s.includes('terima') || s.includes('valid')) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
          <CheckCircle2 className="w-3 h-3" /> {status}
        </span>
      );
    }
    if (s.includes('tolak')) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200 whitespace-nowrap">
          {status}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200 whitespace-nowrap">
        {status || 'Pending'}
      </span>
    );
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Header Banner */}
      <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <span className="text-[11px] font-bold text-blue-600 bg-blue-50 px-2.5 py-1 rounded border border-blue-100">
            Data Mahasiswa, Calon Sertifikasi & Import Excel (.xls)
          </span>
          <h2 className="text-xl font-bold text-gray-900 mt-1.5">
            Master Data Asesi & Import File XLS
          </h2>
          <p className="text-xs text-gray-500">
            Kelola data peserta dengan format kolom standar XLS (No, Nama, NIK, No Handphone, Email, Link Foto Profil, LSP, Status Verifikasi, Asesor Penguji, Pekerjaan, Pendidikan, Alamat KTP, Alamat Tempat Tinggal) dan generate jadwal otomatis.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onNavigateToDriveDb && (
            <button
              onClick={onNavigateToDriveDb}
              className="px-3.5 py-2 text-xs font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl transition-colors flex items-center gap-1.5"
            >
              <Cloud className="w-4 h-4 text-emerald-600" /> Sync Sheet / Drive
            </button>
          )}

          <button
            onClick={downloadAsesiTemplateXls}
            className="px-3.5 py-2 text-xs font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 border border-gray-200 rounded-xl transition-colors flex items-center gap-1.5"
          >
            <Download className="w-4 h-4 text-gray-600" /> Template .xls
          </button>

          <button
            onClick={() => fileInputRef.current?.click()}
            className="px-3.5 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-sm transition-colors flex items-center gap-1.5"
          >
            <Upload className="w-4 h-4" /> Import XLS / XLSX
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".xls,.xlsx,.csv"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                handleFileSelected(file);
                e.target.value = '';
              }
            }}
          />

          <button
            onClick={() => exportAsesiToXls(filteredData)}
            className="px-3.5 py-2 text-xs font-bold text-white bg-[#198754] hover:bg-emerald-700 rounded-xl transition-colors flex items-center gap-1.5 shadow-sm"
          >
            <FileSpreadsheet className="w-4 h-4" /> Export .xls
          </button>

          <button
            onClick={handleQuickAutoSchedule}
            className="px-3.5 py-2 text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 rounded-xl shadow-sm transition-colors flex items-center gap-1.5"
          >
            <CalendarPlus className="w-4 h-4" /> Jadwal Otomatis
          </button>

          <button
            onClick={handleManualSyncUsers}
            className="px-3.5 py-2 text-xs font-bold text-purple-800 bg-purple-50 hover:bg-purple-100 border border-purple-200 rounded-xl transition-colors flex items-center gap-1.5"
            title="Pastikan seluruh asesi memiliki akun login ASESI dengan password default lsp123"
          >
            <KeyRound className="w-4 h-4 text-purple-600" /> Sync Akun ASESI ({asesiList.length})
          </button>

          <button
            onClick={() => setResetAlertOpen(true)}
            className="px-3.5 py-2 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
            title="Kembalikan data asesi ke daftar awal sistem"
          >
            <RotateCcw className="w-4 h-4" /> Reset Default
          </button>

          <button
            onClick={handleOpenAdd}
            className="px-4 py-2 text-xs font-bold text-white bg-[#0D6EFD] hover:bg-blue-700 rounded-xl shadow-md transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" /> Tambah Asesi
          </button>
        </div>
      </div>

      {/* Auto User ASESI Info Banner */}
      <div className="bg-purple-50/80 border border-purple-200 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2.5 text-purple-900">
          <div className="w-8 h-8 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center shrink-0">
            <KeyRound className="w-4 h-4" />
          </div>
          <div>
            <p className="font-bold">
              Pembuatan Akun User Otomatis (Peran: <span className="uppercase">ASESI</span>){' '}
              {autoCreateAsesiUser ? 'Aktif' : 'Nonaktif'}
            </p>
            <p className="text-[11px] text-purple-700">
              Setiap asesi yang ditambahkan manual atau diimpor XLS otomatis dibuatkan akun pada menu <strong>Data User</strong> dengan username NIK/NPM dan password default <code className="px-1.5 py-0.5 bg-white border border-purple-200 rounded font-bold text-purple-900">{DEFAULT_ASESI_PASSWORD}</code>.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0 self-start sm:self-center">
          <span className="px-3 py-1 rounded-full bg-white border border-purple-200 text-purple-800 font-bold text-[11px]">
            {asesiList.length} Akun ASESI Siap Login
          </span>
          {onNavigateToUsers && (
            <button
              type="button"
              onClick={onNavigateToUsers}
              className="px-3 py-1 rounded-full bg-purple-700 hover:bg-purple-800 text-white font-bold text-[11px] transition-colors"
            >
              Lihat Data User
            </button>
          )}
        </div>
      </div>

      {/* Drag & Drop XLS Upload Zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          const file = e.dataTransfer.files?.[0];
          if (file) handleFileSelected(file);
        }}
        onClick={() => fileInputRef.current?.click()}
        className={`border-2 border-dashed rounded-2xl p-4 cursor-pointer transition-all flex flex-col sm:flex-row items-center justify-between gap-4 ${
          isDragging
            ? 'border-[#0D6EFD] bg-blue-50/70'
            : 'border-gray-300 bg-white hover:border-blue-400 hover:bg-slate-50/70'
        }`}
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-bold text-gray-900">
              Seret & lepas file Excel (.xls / .xlsx) di sini atau klik untuk unggah daftar Asesi
            </p>
            <p className="text-[11px] text-gray-500">
              Header didukung: {ASESI_XLS_HEADERS.join(' • ')}
            </p>
          </div>
        </div>
        <span className="px-3 py-1.5 bg-indigo-50 text-indigo-700 text-[11px] font-bold rounded-lg border border-indigo-200 shrink-0">
          Pilih File .xls / .xlsx
        </span>
      </div>

      {importError && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 px-4 py-3 rounded-xl text-xs flex items-center justify-between">
          <div className="flex items-center gap-2 font-medium">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{importError}</span>
          </div>
          <button onClick={() => setImportError('')} className="text-rose-500 hover:text-rose-700 font-bold">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main DataTable Container */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden space-y-4 p-4 sm:p-6">
        {/* Search & Filter Row */}
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Cari Nama, NIK, Email, LSP, Asesor, atau Alamat..."
              className="w-full pl-10 pr-4 py-2 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:border-blue-600 focus:bg-white transition-all"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={filterStatus}
              onChange={(e) => {
                setFilterStatus(e.target.value);
                setCurrentPage(1);
              }}
              className="px-3 py-2 text-xs bg-gray-50 border border-gray-200 rounded-xl font-medium text-gray-700 focus:outline-none focus:border-blue-600"
            >
              <option value="ALL">Semua Status Verifikasi</option>
              {uniqueStatuses.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>

            <select
              value={filterAsesor}
              onChange={(e) => {
                setFilterAsesor(e.target.value);
                setCurrentPage(1);
              }}
              className="px-3 py-2 text-xs bg-gray-50 border border-gray-200 rounded-xl font-medium text-gray-700 focus:outline-none focus:border-blue-600 max-w-[220px]"
            >
              <option value="ALL">Semua Asesor Penguji</option>
              {uniqueAsesors.map((asr) => (
                <option key={asr} value={asr}>
                  {asr}
                </option>
              ))}
            </select>

            <div className="text-xs text-gray-500 font-medium pl-1">
              Total: <strong className="text-gray-900">{filteredData.length}</strong> Asesi
            </div>
          </div>
        </div>

        {/* 13-Column XLS-Aligned Table */}
        <div className="overflow-x-auto border border-gray-200/80 rounded-xl">
          <table className="w-full text-left border-collapse min-w-[1650px]">
            <thead>
              <tr className="bg-slate-50 border-b border-gray-200 text-[11px] font-bold text-gray-700 uppercase tracking-wider">
                <th className="py-3 px-3 text-center w-12">No</th>
                <th className="py-3 px-3">Nama</th>
                <th className="py-3 px-3">NIK</th>
                <th className="py-3 px-3">No Handphone</th>
                <th className="py-3 px-3">Email</th>
                <th className="py-3 px-3">Link Foto Profil</th>
                <th className="py-3 px-3">LSP</th>
                <th className="py-3 px-3">Status Verifikasi</th>
                <th className="py-3 px-3">Asesor Penguji</th>
                <th className="py-3 px-3">Pekerjaan</th>
                <th className="py-3 px-3">Pendidikan</th>
                <th className="py-3 px-3">Alamat KTP</th>
                <th className="py-3 px-3">Alamat Tempat Tinggal</th>
                <th className="py-3 px-3 bg-purple-50/70 text-purple-900">Akun User (ASESI)</th>
                <th className="py-3 px-3 text-center sticky right-0 bg-slate-50 border-l border-gray-200 w-28">
                  Aksi
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-xs text-gray-800">
              {paginatedData.length > 0 ? (
                paginatedData.map((row, idx) => {
                  const displayNo = row.no ?? (safePage - 1) * itemsPerPage + idx + 1;
                  const statusStr = row.statusVerifikasi || row.statusAPL01 || 'Pending';
                  return (
                    <tr key={row.id} className="hover:bg-blue-50/30 transition-colors">
                      <td className="py-3 px-3 text-center font-bold text-gray-500">
                        {displayNo}
                      </td>
                      <td className="py-3 px-3 font-bold text-gray-900 whitespace-nowrap">
                        {row.nama || '-'}
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px] text-gray-700 whitespace-nowrap">
                        {row.nik || row.npm || '-'}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">{row.phone || '-'}</td>
                      <td className="py-3 px-3 text-blue-700 whitespace-nowrap">
                        {row.email || '-'}
                      </td>
                      <td className="py-3 px-3">
                        {row.fotoUrl ? (
                          <div className="flex items-center gap-2 max-w-[200px]">
                            <img
                              src={row.fotoUrl}
                              alt={row.nama}
                              className="w-7 h-7 rounded-full object-cover border border-gray-200 shrink-0"
                              onError={(e) => {
                                (e.currentTarget as HTMLImageElement).style.display = 'none';
                              }}
                            />
                            <a
                              href={row.fotoUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="text-[11px] text-blue-600 hover:underline truncate"
                              title={row.fotoUrl}
                            >
                              {row.fotoUrl}
                            </a>
                          </div>
                        ) : (
                          <span className="text-gray-400">-</span>
                        )}
                      </td>
                      <td className="py-3 px-3 font-medium whitespace-nowrap">
                        <div>{row.namaSkema || row.lsp || '-'}</div>
                        {row.lsp && row.namaSkema && row.lsp !== row.namaSkema && (
                          <div className="text-[10px] text-gray-500">{row.lsp}</div>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <select
                          aria-label={`Ubah status verifikasi ${row.nama}`}
                          value={statusStr}
                          onChange={(e) => handleInlineStatusChange(row.id, e.target.value)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500/30 ${
                            statusStr.toLowerCase().includes('verif') ||
                            statusStr.toLowerCase().includes('terima') ||
                            statusStr.toLowerCase().includes('valid')
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : statusStr.toLowerCase().includes('tolak')
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : statusStr.toLowerCase().includes('draft')
                                  ? 'bg-slate-100 text-slate-700 border-slate-300'
                                  : 'bg-amber-50 text-amber-700 border-amber-200'
                          }`}
                        >
                          {!['Terverifikasi', 'Pending', 'Draft', 'Ditolak'].includes(statusStr) && (
                            <option value={statusStr}>{statusStr}</option>
                          )}
                          <option value="Terverifikasi">Terverifikasi</option>
                          <option value="Pending">Pending</option>
                          <option value="Draft">Draft</option>
                          <option value="Ditolak">Ditolak</option>
                        </select>
                      </td>
                      <td className="py-3 px-3 font-medium whitespace-nowrap">
                        {row.asesorPenguji || '-'}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">{row.pekerjaan || '-'}</td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        {row.pendidikan || row.prodi || '-'}
                      </td>
                      <td className="py-3 px-3 max-w-[220px] truncate" title={row.alamatKtp}>
                        {row.alamatKtp || '-'}
                      </td>
                      <td className="py-3 px-3 max-w-[220px] truncate" title={row.alamatTinggal}>
                        {row.alamatTinggal || '-'}
                      </td>
                      <td className="py-3 px-3 bg-purple-50/20 whitespace-nowrap">
                        {(() => {
                          const acc = getAsesiAccountPreview(row);
                          const isCopied = copiedUserId === row.id;
                          return (
                            <div className="flex items-center gap-2">
                              <div className="space-y-0.5">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-mono text-[11px] font-bold text-gray-900">
                                    {acc.username}
                                  </span>
                                  <span className="px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 border border-amber-200 text-[9px] font-extrabold uppercase">
                                    {acc.role}
                                  </span>
                                </div>
                                <div className="text-[10px] text-gray-500">
                                  Pass:{' '}
                                  <code className="px-1 py-0.2 bg-purple-50 text-purple-800 border border-purple-200 rounded font-bold">
                                    {acc.password}
                                  </code>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopyCredentials(row.id, acc.username, acc.password)
                                }
                                className="p-1.5 text-purple-600 hover:bg-purple-100 rounded-lg transition-colors"
                                title="Salin Username & Password Default"
                              >
                                {isCopied ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          );
                        })()}
                      </td>
                      <td className="py-3 px-3 text-center sticky right-0 bg-white border-l border-gray-100">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            onClick={() => handleOpenDetail(row)}
                            className="p-1.5 text-gray-600 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                            title="Lihat Detail"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleOpenEdit(row)}
                            className="p-1.5 text-gray-600 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-colors"
                            title="Edit Asesi"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => {
                              setDeletingId(row.id);
                              setDeleteAlertOpen(true);
                            }}
                            className="p-1.5 text-gray-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                            title="Hapus Asesi"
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
                  <td colSpan={15} className="py-10 text-center text-gray-400">
                    Tidak ada data asesi ditemukan. Unggah file .xls atau tambahkan data manual.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2">
          <p className="text-xs text-gray-500">
            Halaman {safePage} dari {totalPages}
          </p>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
              disabled={safePage === 1}
              className="px-3 py-1.5 text-gray-600 bg-gray-100 hover:bg-gray-200 disabled:opacity-40 rounded-lg text-xs flex items-center gap-1 font-semibold"
            >
              <ChevronLeft className="w-4 h-4" /> Prev
            </button>
            <button
              onClick={() => setCurrentPage((p) => Math.min(p + 1, totalPages))}
              disabled={safePage === totalPages}
              className="px-3 py-1.5 text-gray-600 bg-gray-100 hover:bg-gray-200 disabled:opacity-40 rounded-lg text-xs flex items-center gap-1 font-semibold"
            >
              Next <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* IMPORT PREVIEW MODAL */}
      {importModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-5xl w-full p-6 shadow-2xl space-y-5 max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div>
                <h3 className="font-bold text-gray-900 text-base flex items-center gap-2">
                  <FileSpreadsheet className="w-5 h-5 text-indigo-600" />
                  Pratinjau Import File XLS: {importFileName}
                </h3>
                <p className="text-xs text-gray-500">
                  Ditemukan <strong>{importedPreview.length}</strong> baris data asesi siap dimasukkan ke sistem.
                </p>
              </div>
              <button
                onClick={() => setImportModalOpen(false)}
                className="text-gray-400 hover:text-gray-600 font-bold text-lg"
              >
                ✕
              </button>
            </div>

            {/* Import Options & Auto-Schedule Toggle */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-50 p-4 rounded-xl border border-gray-200 text-xs">
              <div className="space-y-2">
                <label className="font-bold text-gray-800 block">Mode Import Data Asesi</label>
                <div className="flex items-center gap-4">
                  <label className="flex items-center gap-2 cursor-pointer font-medium">
                    <input
                      type="radio"
                      checked={importMode === 'append'}
                      onChange={() => setImportMode('append')}
                      className="text-blue-600"
                    />
                    Tambahkan ke daftar sekarang ({asesiList.length} + {importedPreview.length})
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer font-medium">
                    <input
                      type="radio"
                      checked={importMode === 'replace'}
                      onChange={() => setImportMode('replace')}
                      className="text-blue-600"
                    />
                    Ganti semua data lama
                  </label>
                </div>
              </div>

              <div className="space-y-2">
                <label className="flex items-center gap-2 font-bold text-indigo-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoScheduleOnImport}
                    onChange={(e) => setAutoScheduleOnImport(e.target.checked)}
                    className="rounded text-indigo-600"
                  />
                  <Sparkles className="w-4 h-4 text-amber-500" />
                  Buat Jadwal Uji Otomatis berdasarkan Asesor Penguji & LSP
                </label>
                {autoScheduleOnImport && (
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <div>
                      <span className="text-[10px] text-gray-500 font-semibold block">Tanggal Mulai Uji</span>
                      <input
                        type="date"
                        value={autoScheduleDate}
                        onChange={(e) => setAutoScheduleDate(e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded-lg text-xs"
                      />
                    </div>
                    <div>
                      <span className="text-[10px] text-gray-500 font-semibold block">Kuota Maks / Sesi</span>
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={autoScheduleQuota}
                        onChange={(e) => setAutoScheduleQuota(Number(e.target.value) || 20)}
                        className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded-lg text-xs"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Preview Table */}
            <div className="px-3 py-2 bg-purple-50 border border-purple-200 rounded-xl text-[11px] text-purple-900 flex items-center gap-2 font-medium">
              <KeyRound className="w-4 h-4 text-purple-600 shrink-0" />
              <span>
                Import ini juga otomatis membuat <strong>{importedPreview.length} akun user</strong> dengan peran <strong>ASESI</strong> dan password default <code className="px-1.5 py-0.5 bg-white border border-purple-200 rounded font-bold">{DEFAULT_ASESI_PASSWORD}</code>.
              </span>
            </div>

            <div className="overflow-auto border border-gray-200 rounded-xl flex-1">
              <table className="w-full text-left border-collapse min-w-[1450px] text-xs">
                <thead className="bg-slate-50 border-b border-gray-200 text-[11px] font-bold text-gray-700 uppercase sticky top-0">
                  <tr>
                    {ASESI_XLS_HEADERS.map((h) => (
                      <th key={h} className="py-2.5 px-3 whitespace-nowrap">
                        {h}
                      </th>
                    ))}
                    <th className="py-2.5 px-3 whitespace-nowrap bg-purple-50 text-purple-900">
                      Akun User (Role & Pass)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {importedPreview.slice(0, 50).map((row, i) => (
                    <tr key={row.id || i} className="hover:bg-blue-50/30">
                      <td className="py-2 px-3">{row.no ?? i + 1}</td>
                      <td className="py-2 px-3 font-bold text-gray-900 whitespace-nowrap">{row.nama}</td>
                      <td className="py-2 px-3 font-mono text-[11px]">{row.nik}</td>
                      <td className="py-2 px-3">{row.phone}</td>
                      <td className="py-2 px-3">{row.email}</td>
                      <td className="py-2 px-3 max-w-[160px] truncate">{row.fotoUrl || '-'}</td>
                      <td className="py-2 px-3 whitespace-nowrap">{row.lsp}</td>
                      <td className="py-2 px-3">{renderStatusBadge(row.statusVerifikasi || 'Terverifikasi')}</td>
                      <td className="py-2 px-3 whitespace-nowrap">{row.asesorPenguji}</td>
                      <td className="py-2 px-3">{row.pekerjaan}</td>
                      <td className="py-2 px-3">{row.pendidikan}</td>
                      <td className="py-2 px-3 max-w-[180px] truncate">{row.alamatKtp}</td>
                      <td className="py-2 px-3 max-w-[180px] truncate">{row.alamatTinggal}</td>
                      <td className="py-2 px-3 whitespace-nowrap bg-purple-50/30">
                        <span className="font-mono font-bold text-gray-900">
                          {derivePreferredAsesiUsername(row)}
                        </span>{' '}
                        <span className="px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 text-[9px] font-bold">
                          ASESI
                        </span>{' '}
                        <code className="text-[10px] text-purple-800 font-bold">
                          ({DEFAULT_ASESI_PASSWORD})
                        </code>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
              <button
                onClick={() => setImportModalOpen(false)}
                className="px-4 py-2 text-xs font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-xl"
              >
                Batal
              </button>
              <button
                onClick={handleConfirmImport}
                className="px-5 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-md flex items-center gap-1.5"
              >
                <UserCheck className="w-4 h-4" /> Konfirmasi Import ({importedPreview.length} Asesi)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ADD / EDIT / DETAIL MODAL */}
      {crudModalOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) handleAttemptCloseCrudModal();
          }}
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3 gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <h3 className="font-bold text-gray-900 text-base">
                  {crudMode === 'add'
                    ? 'Tambah Asesi Baru'
                    : crudMode === 'edit'
                      ? 'Edit Data Asesi'
                      : 'Detail Lengkap Asesi'}
                </h3>
                {isCrudDirty && (
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-700">
                    <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    Perubahan belum disimpan
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={handleAttemptCloseCrudModal}
                className="text-gray-400 hover:text-gray-600 text-lg font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveCrud} className="space-y-3 max-h-[72vh] overflow-y-auto pr-1 text-xs">
              {formState.fotoUrl && (
                <div className="flex items-center gap-3 p-3 bg-slate-50 rounded-xl border border-gray-200">
                  <img
                    src={formState.fotoUrl}
                    alt={formState.nama}
                    className="w-12 h-12 rounded-full object-cover border border-gray-300"
                  />
                  <div className="min-w-0">
                    <p className="font-bold text-gray-900">{formState.nama || 'Pratinjau Foto Profil'}</p>
                    <p className="text-[11px] text-gray-500 truncate">{formState.fotoUrl}</p>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">No</label>
                  <input
                    type="number"
                    disabled={crudMode === 'detail'}
                    value={formState.no}
                    onChange={(e) => setFormState({ ...formState, no: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl disabled:bg-gray-100"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Nama *</label>
                  <input
                    type="text"
                    required
                    disabled={crudMode === 'detail'}
                    value={formState.nama}
                    onChange={(e) => setFormState({ ...formState, nama: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl disabled:bg-gray-100"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">NIK *</label>
                  <input
                    type="text"
                    required
                    disabled={crudMode === 'detail'}
                    value={formState.nik}
                    onChange={(e) => setFormState({ ...formState, nik: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl disabled:bg-gray-100"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">No Handphone *</label>
                  <input
                    type="text"
                    required
                    disabled={crudMode === 'detail'}
                    value={formState.phone}
                    onChange={(e) => setFormState({ ...formState, phone: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl disabled:bg-gray-100"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Email *</label>
                  <input
                    type="email"
                    required
                    disabled={crudMode === 'detail'}
                    value={formState.email}
                    onChange={(e) => setFormState({ ...formState, email: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl disabled:bg-gray-100"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Link Foto Profil</label>
                  <input
                    type="text"
                    disabled={crudMode === 'detail'}
                    value={formState.fotoUrl}
                    onChange={(e) => setFormState({ ...formState, fotoUrl: e.target.value })}
                    placeholder="https://..."
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl disabled:bg-gray-100"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Skema Sertifikasi (Aktif)</label>
                  {skemaList.length > 0 ? (
                    <select
                      disabled={crudMode === 'detail'}
                      value={formState.skemaId}
                      onChange={(e) => {
                        const chosen = skemaList.find((s) => s.id === e.target.value);
                        setFormState({
                          ...formState,
                          skemaId: e.target.value,
                          namaSkema: chosen?.namaSkema || formState.namaSkema
                        });
                      }}
                      className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl disabled:bg-gray-100"
                    >
                      {skemaList
                        .filter(
                          (s) =>
                            s.status === 'Aktif' ||
                            (crudMode !== 'add' && s.id === formState.skemaId)
                        )
                        .map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.kodeSkema ? `${s.kodeSkema} — ${s.namaSkema}` : s.namaSkema}
                            {s.status === 'Nonaktif' ? ' (Nonaktif - Arsip)' : ''}
                          </option>
                        ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      disabled={crudMode === 'detail'}
                      value={formState.namaSkema}
                      onChange={(e) => setFormState({ ...formState, namaSkema: e.target.value })}
                      className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl disabled:bg-gray-100"
                    />
                  )}
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">LSP</label>
                  <input
                    type="text"
                    disabled={crudMode === 'detail'}
                    value={formState.lsp}
                    onChange={(e) => setFormState({ ...formState, lsp: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl disabled:bg-gray-100"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Status Verifikasi</label>
                  <select
                    disabled={crudMode === 'detail'}
                    value={formState.statusVerifikasi}
                    onChange={(e) =>
                      setFormState({ ...formState, statusVerifikasi: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl disabled:bg-gray-100"
                  >
                    <option value="Terverifikasi">Terverifikasi</option>
                    <option value="Pending">Pending</option>
                    <option value="Draft">Draft</option>
                    <option value="Ditolak">Ditolak</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Asesor Penguji</label>
                  <input
                    type="text"
                    disabled={crudMode === 'detail'}
                    value={formState.asesorPenguji}
                    onChange={(e) =>
                      setFormState({ ...formState, asesorPenguji: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl disabled:bg-gray-100"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Pekerjaan</label>
                  <input
                    type="text"
                    disabled={crudMode === 'detail'}
                    value={formState.pekerjaan}
                    onChange={(e) => setFormState({ ...formState, pekerjaan: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl disabled:bg-gray-100"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-gray-700 mb-1">Pendidikan</label>
                  <input
                    type="text"
                    disabled={crudMode === 'detail'}
                    value={formState.pendidikan}
                    onChange={(e) => setFormState({ ...formState, pendidikan: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl disabled:bg-gray-100"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-gray-700 mb-1">Alamat KTP</label>
                  <textarea
                    rows={2}
                    disabled={crudMode === 'detail'}
                    value={formState.alamatKtp}
                    onChange={(e) => setFormState({ ...formState, alamatKtp: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl disabled:bg-gray-100"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-gray-700 mb-1">
                    Alamat Tempat Tinggal
                  </label>
                  <textarea
                    rows={2}
                    disabled={crudMode === 'detail'}
                    value={formState.alamatTinggal}
                    onChange={(e) => setFormState({ ...formState, alamatTinggal: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl disabled:bg-gray-100"
                  />
                </div>
              </div>

              {/* Preview Akun User Otomatis ASESI */}
              <div className="p-3 bg-purple-50 border border-purple-200 rounded-xl space-y-1.5">
                <p className="font-bold text-purple-900 flex items-center gap-1.5">
                  <KeyRound className="w-4 h-4 text-purple-600" />
                  Akun User Otomatis Sistem (Login Portal)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                  <div className="bg-white px-2.5 py-1.5 rounded-lg border border-purple-100">
                    <span className="text-gray-500 block">Username Login</span>
                    <strong className="font-mono text-gray-900">
                      {(selectedAsesi && asesiUserMap[selectedAsesi.id]?.username) ||
                        formState.nik ||
                        (formState.email && formState.email.includes('@')
                          ? formState.email.split('@')[0]
                          : formState.nama
                            ? formState.nama.toLowerCase().replace(/[^a-z0-9]+/g, '.')
                            : 'NIK / NPM Asesi')}
                    </strong>
                  </div>
                  <div className="bg-white px-2.5 py-1.5 rounded-lg border border-purple-100">
                    <span className="text-gray-500 block">Peran (Role)</span>
                    <strong className="text-amber-700 uppercase">ASESI</strong>
                  </div>
                  <div className="bg-white px-2.5 py-1.5 rounded-lg border border-purple-100">
                    <span className="text-gray-500 block">Password Awal (Auth)</span>
                    <strong className="font-mono text-purple-800">
                      {DEFAULT_ASESI_PASSWORD}
                    </strong>
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-gray-100 flex items-center justify-between gap-2">
                <div>
                  {isCrudDirty && (
                    <span className="text-[11px] font-medium text-amber-700 flex items-center gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      Ada perubahan yang belum disimpan
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleAttemptCloseCrudModal}
                    className="px-4 py-2 font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-xl"
                  >
                    {crudMode === 'detail' ? 'Tutup' : 'Batal'}
                  </button>
                  {crudMode !== 'detail' && (
                    <button
                      type="submit"
                      className="px-5 py-2 font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-md"
                    >
                      Simpan Data Asesi
                    </button>
                  )}
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      <SweetAlert
        isOpen={confirmCloseCrudOpen}
        type="confirm"
        title="Perubahan Belum Disimpan"
        message="Anda memiliki perubahan pada data asesi yang belum disimpan. Tutup formulir tanpa menyimpan perubahan?"
        confirmText="Ya, Tutup"
        cancelText="Kembali Edit"
        onConfirm={() => {
          setCrudModalOpen(false);
        }}
        onClose={() => setConfirmCloseCrudOpen(false)}
      />

      <SweetAlert
        isOpen={resetAlertOpen}
        type="confirm"
        title="Reset Data Asesi ke Default?"
        message="Seluruh data asesi saat ini akan dikembalikan ke daftar awal sistem dan akun ASESI akan disinkronkan ulang."
        confirmText="Ya, Reset Default"
        cancelText="Batal"
        onConfirm={handleConfirmResetDefault}
        onClose={() => setResetAlertOpen(false)}
      />

      <SweetAlert
        isOpen={deleteAlertOpen}
        type="confirm"
        title="Konfirmasi Hapus Asesi"
        message="Apakah Anda yakin ingin menghapus data asesi ini?"
        confirmText="Ya, Hapus!"
        cancelText="Batal"
        onConfirm={handleDeleteConfirm}
        onClose={() => setDeleteAlertOpen(false)}
      />

      <SweetAlert
        isOpen={successAlertOpen}
        type="success"
        title="Berhasil!"
        message={successMessage}
        onClose={() => setSuccessAlertOpen(false)}
      />
    </div>
  );
};
