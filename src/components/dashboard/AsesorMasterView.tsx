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
  UserCheck,
  AlertCircle,
  X,
  KeyRound,
  Copy,
  Check,
  Camera,
  ImagePlus,
  BadgeCheck,
  Table2,
  Link2
} from 'lucide-react';
import { Asesor, AsesorSkemaRelation, SkemaSertifikasi, User } from '../../types';
import {
  ASESOR_BNSP_HEADER_GROUPS,
  parseAsesorExcelFile,
  exportAsesorToXls,
  downloadAsesorTemplateXls
} from '../../utils/excelAsesor';
import {
  DEFAULT_ASESOR_PASSWORD,
  buildAsesorUserMap,
  derivePreferredAsesorUsername
} from '../../utils/asesiUserSync';
import { compressImageFileToDataUrl } from '../../utils/imageUpload';
import { sanitizeSafeId } from '../../utils/masterFirestore';
import { getEffectiveAsesorSkemaRelations } from '../../utils/scheduleGenerator';
import { SweetAlert } from '../common/SweetAlert';

interface AsesorMasterViewProps {
  asesorList: Asesor[];
  setAsesorList: React.Dispatch<React.SetStateAction<Asesor[]>>;
  skemaList?: SkemaSertifikasi[];
  asesorSkemaList?: AsesorSkemaRelation[];
  setAsesorSkemaList?: React.Dispatch<React.SetStateAction<AsesorSkemaRelation[]>>;
  userList?: User[];
  autoCreateAsesorUser?: boolean;
  onSyncAsesorUsers?: () => number;
  onNavigateToUsers?: () => void;
}

const getInitials = (name: string) => {
  const parts = String(name || 'AS')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'AS';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
};

export const AsesorMasterView: React.FC<AsesorMasterViewProps> = ({
  asesorList,
  setAsesorList,
  skemaList = [],
  asesorSkemaList = [],
  setAsesorSkemaList,
  userList = [],
  autoCreateAsesorUser = true,
  onSyncAsesorUsers,
  onNavigateToUsers
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const modalPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const quickPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const asesorUserMap = buildAsesorUserMap(userList);
  const [copiedUserId, setCopiedUserId] = useState<string | null>(null);
  const effectiveRelations = getEffectiveAsesorSkemaRelations(
    asesorSkemaList,
    asesorList,
    skemaList
  );
  const todayIso = new Date().toISOString().slice(0, 10);

  const [viewTab, setViewTab] = useState<'met' | 'bnsp'>('met');
  const [search, setSearch] = useState('');
  const [filterKategori, setFilterKategori] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 8;

  // Quick Photo Upload Target
  const [quickPhotoTargetId, setQuickPhotoTargetId] = useState<string | null>(null);
  const [photoUploading, setPhotoUploading] = useState(false);
  const [photoError, setPhotoError] = useState('');

  // Drag & Drop State
  const [isDragging, setIsDragging] = useState(false);

  // Import Preview Modal
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importedPreview, setImportedPreview] = useState<Asesor[]>([]);
  const [importFileName, setImportFileName] = useState('');
  const [importMode, setImportMode] = useState<'append' | 'replace'>('append');
  const [importError, setImportError] = useState('');

  // CRUD Modal
  const [crudModalOpen, setCrudModalOpen] = useState(false);
  const [crudMode, setCrudMode] = useState<'add' | 'edit' | 'detail'>('add');
  const [selectedAsesor, setSelectedAsesor] = useState<Asesor | null>(null);
  const [formState, setFormState] = useState<Record<string, string>>({});
  const [modalRelations, setModalRelations] = useState<AsesorSkemaRelation[]>([]);
  const [newRelSkemaId, setNewRelSkemaId] = useState('');
  const [newRelBerlaku, setNewRelBerlaku] = useState('');
  const [newRelBerakhir, setNewRelBerakhir] = useState('');

  // Alerts
  const [deleteAlertOpen, setDeleteAlertOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [successAlertOpen, setSuccessAlertOpen] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');

  const uniqueKategoris = Array.from(
    new Set(asesorList.map((a) => a.kategori).filter(Boolean))
  ) as string[];

  const filteredData = asesorList.filter((row) => {
    const matchKat =
      filterKategori === 'ALL' || (row.kategori || '') === filterKategori;
    const matchStatus = filterStatus === 'ALL' || row.status === filterStatus;
    const q = search.toLowerCase();
    const matchSearch =
      !q ||
      [
        row.nama,
        row.noReg,
        row.nomerMet,
        row.nomerBlanko,
        row.nomerSertifikat,
        row.lsp,
        row.email,
        row.phone,
        row.nip,
        row.kompetensiTeknisKodeSkema,
        row.kompetensiTeknisSkema,
        row.alamatKtpKabKota,
        row.alamatTinggalKabKota
      ].some((v) => v && String(v).toLowerCase().includes(q));
    return matchKat && matchStatus && matchSearch;
  });

  const totalPages = Math.max(1, Math.ceil(filteredData.length / itemsPerPage));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedData = filteredData.slice(
    (safePage - 1) * itemsPerPage,
    safePage * itemsPerPage
  );

  const countWithFoto = asesorList.filter((a) => Boolean(a.fotoUrl)).length;
  const countWithMet = asesorList.filter(
    (a) => Boolean((a.nomerMet && a.nomerMet !== '-') || (a.noReg && a.noReg !== '-'))
  ).length;

  const handleFileSelected = async (file: File) => {
    setImportError('');
    try {
      const parsed = await parseAsesorExcelFile(file);
      setImportedPreview(parsed);
      setImportFileName(file.name);
      setImportModalOpen(true);
    } catch (err: any) {
      setImportError(err?.message || 'Gagal membaca file Excel asesor.');
    }
  };

  const handleConfirmImport = () => {
    if (importedPreview.length === 0) return;

    if (importMode === 'replace') {
      setAsesorList(importedPreview.map((item, idx) => ({ ...item, no: idx + 1 })));
    } else {
      const startNo = asesorList.length + 1;
      const appended = importedPreview.map((item, idx) => ({
        ...item,
        no: item.no || startNo + idx
      }));
      setAsesorList([...asesorList, ...appended]);
    }

    setImportModalOpen(false);
    setCurrentPage(1);
    setSuccessMessage(
      autoCreateAsesorUser
        ? `Berhasil mengimpor ${importedPreview.length} data Asesor Kompetensi dari "${importFileName}" serta membuat ${importedPreview.length} akun user otomatis (Peran: ASESOR, Username: Nomor Registrasi/Nama, Password: ${DEFAULT_ASESOR_PASSWORD})!`
        : `Berhasil mengimpor ${importedPreview.length} data Asesor Kompetensi dari "${importFileName}"!`
    );
    setSuccessAlertOpen(true);
  };

  const initFormFromAsesor = (row?: Asesor | null) => {
    const obj: Record<string, string> = {};
    ASESOR_BNSP_HEADER_GROUPS.forEach((grp) => {
      grp.columns.forEach((col) => {
        if (row) {
          obj[col.field] = String((row[col.field] as any) ?? '');
        } else {
          obj[col.field] =
            col.field === 'no'
              ? String(asesorList.length + 1)
              : col.field === 'lsp'
                ? 'LSP P1 Universitas Indraprasta PGRI'
                : col.field === 'negara'
                  ? 'Indonesia'
                  : col.field === 'kategori'
                    ? 'Asesor Kompetensi'
                    : '';
        }
      });
    });
    obj.status = row?.status || 'Aktif';
    obj.fotoUrl = row?.fotoUrl || '';
    return obj;
  };

  const resetRelationPicker = () => {
    setNewRelSkemaId('');
    setNewRelBerlaku(new Date().toISOString().slice(0, 10));
    const twoYearsLater = new Date();
    twoYearsLater.setFullYear(twoYearsLater.getFullYear() + 3);
    setNewRelBerakhir(twoYearsLater.toISOString().slice(0, 10));
  };

  const handleOpenAdd = () => {
    setPhotoError('');
    setCrudMode('add');
    setSelectedAsesor(null);
    setFormState(initFormFromAsesor(null));
    setModalRelations([]);
    resetRelationPicker();
    setCrudModalOpen(true);
  };

  const handleOpenEdit = (row: Asesor) => {
    setPhotoError('');
    setCrudMode('edit');
    setSelectedAsesor(row);
    setFormState(initFormFromAsesor(row));
    setModalRelations(effectiveRelations.filter((r) => r.asesorId === row.id));
    resetRelationPicker();
    setCrudModalOpen(true);
  };

  const handleOpenDetail = (row: Asesor) => {
    setPhotoError('');
    setCrudMode('detail');
    setSelectedAsesor(row);
    setFormState(initFormFromAsesor(row));
    setModalRelations(effectiveRelations.filter((r) => r.asesorId === row.id));
    resetRelationPicker();
    setCrudModalOpen(true);
  };

  const handleAddModalRelation = () => {
    if (!newRelSkemaId) return;
    const targetSkema = skemaList.find((s) => s.id === newRelSkemaId);
    if (!targetSkema) return;
    if (modalRelations.some((r) => r.skemaId === targetSkema.id)) return;

    const asesorId = selectedAsesor?.id || 'NEW_ASESOR';
    setModalRelations((prev) => [
      ...prev,
      {
        id: sanitizeSafeId(`${asesorId}__${targetSkema.id}`, `REL_${Date.now()}`),
        asesorId,
        asesorName: formState.nama || selectedAsesor?.nama || 'Asesor Kompetensi',
        asesorNoReg: formState.noReg || formState.nomerMet || selectedAsesor?.noReg,
        asesorEmail: formState.email || selectedAsesor?.email,
        skemaId: targetSkema.id,
        kodeSkema: targetSkema.kodeSkema,
        namaSkema: targetSkema.namaSkema,
        tanggalSertifikatBerlaku: newRelBerlaku || undefined,
        tanggalSertifikatBerakhir: newRelBerakhir || undefined,
        status: 'Aktif'
      }
    ]);
    setNewRelSkemaId('');
  };

  const handleModalPhotoChange = async (file: File) => {
    setPhotoError('');
    setPhotoUploading(true);
    try {
      const compressed = await compressImageFileToDataUrl(file, {
        maxDimension: 360,
        maxLength: 135000
      });
      setFormState((prev) => ({ ...prev, fotoUrl: compressed.dataUrl }));
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Gagal memproses foto asesor.');
    } finally {
      setPhotoUploading(false);
    }
  };

  const handleQuickPhotoTrigger = (asesorId: string) => {
    setPhotoError('');
    setQuickPhotoTargetId(asesorId);
    quickPhotoInputRef.current?.click();
  };

  const handleQuickPhotoSelected = async (file: File) => {
    const targetId = quickPhotoTargetId;
    if (!targetId) return;
    setPhotoError('');
    setPhotoUploading(true);
    try {
      const compressed = await compressImageFileToDataUrl(file, {
        maxDimension: 360,
        maxLength: 135000
      });
      const targetAsesor = asesorList.find((a) => a.id === targetId);
      setAsesorList((prev) =>
        prev.map((a) => (a.id === targetId ? { ...a, fotoUrl: compressed.dataUrl } : a))
      );
      setSuccessMessage(
        `Foto Asesor "${targetAsesor?.nama || targetId}" berhasil diunggah dan terhubung otomatis ke Google Sheets, Direktori Publik, serta Data User!`
      );
      setSuccessAlertOpen(true);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Gagal mengunggah foto asesor.');
    } finally {
      setPhotoUploading(false);
      setQuickPhotoTargetId(null);
    }
  };

  const handleSaveCrud = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedFotoUrl = (formState.fotoUrl || '').trim();
    const payload: Asesor = {
      id: selectedAsesor?.id || `ASR-${Date.now()}`,
      no: Number(formState.no) || asesorList.length + 1,
      lsp: formState.lsp || 'LSP P1 Universitas Indraprasta PGRI',
      noReg: formState.noReg || formState.nomerMet || '-',
      nama: formState.nama || '-',
      alamatKtpProvinsi: formState.alamatKtpProvinsi || '-',
      alamatKtpKabKota: formState.alamatKtpKabKota || '-',
      alamatKtp: formState.alamatKtp || '-',
      statusTempatTinggal: formState.statusTempatTinggal || '-',
      alamatTinggalProvinsi: formState.alamatTinggalProvinsi || '-',
      alamatTinggalKabKota: formState.alamatTinggalKabKota || '-',
      alamatTinggal: formState.alamatTinggal || '-',
      phone: formState.phone || '-',
      email: formState.email || '-',
      nip: formState.nip || '-',
      negara: formState.negara || 'Indonesia',
      pendidikan: formState.pendidikan || '-',
      pekerjaan: formState.pekerjaan || '-',
      nomerMet: formState.nomerMet || formState.noReg || '-',
      nomerBlanko: formState.nomerBlanko || '-',
      nomerSertifikat: formState.nomerSertifikat || '-',
      tanggalSertifikatBerlaku: formState.tanggalSertifikatBerlaku || '-',
      tanggalSertifikatBerakhir: formState.tanggalSertifikatBerakhir || '-',
      kategori: formState.kategori || 'Asesor Kompetensi',
      kompetensiTeknisLsp: formState.kompetensiTeknisLsp || '-',
      kompetensiTeknisJenis: formState.kompetensiTeknisJenis || '-',
      kompetensiTeknisKodeSkema: formState.kompetensiTeknisKodeSkema || '-',
      kompetensiTeknisSkema: formState.kompetensiTeknisSkema || '-',
      kompetensiTeknisNoBlanko: formState.kompetensiTeknisNoBlanko || '-',
      kompetensiTeknisNoSertifikat: formState.kompetensiTeknisNoSertifikat || '-',
      kompetensiTeknisTanggalBerlaku: formState.kompetensiTeknisTanggalBerlaku || '-',
      kompetensiTeknisTanggalBerakhir: formState.kompetensiTeknisTanggalBerakhir || '-',
      kompetensiTeknisDokumenLampiran: formState.kompetensiTeknisDokumenLampiran || '-',
      bidangKeahlian:
        formState.kompetensiTeknisSkema ||
        formState.pekerjaan ||
        selectedAsesor?.bidangKeahlian ||
        'Asesor Kompetensi',
      jumlahAsesiDiuji: selectedAsesor?.jumlahAsesiDiuji || 0,
      status: (formState.status as 'Aktif' | 'Cuti') || 'Aktif',
      fotoUrl: cleanedFotoUrl || undefined
    };

    if (crudMode === 'add') {
      setAsesorList([...asesorList, payload]);
      const generatedUsername = derivePreferredAsesorUsername(payload);
      setSuccessMessage(
        autoCreateAsesorUser
          ? `Data Asesor Kompetensi baru berhasil ditambahkan & terhubung otomatis! Akun user dibuat di Data User (Username: ${generatedUsername} | Peran: ASESOR | Password: ${DEFAULT_ASESOR_PASSWORD}).`
          : 'Data Asesor Kompetensi baru berhasil ditambahkan & terhubung otomatis!'
      );
    } else if (crudMode === 'edit' && selectedAsesor) {
      setAsesorList(
        asesorList.map((a) => (a.id === selectedAsesor.id ? payload : a))
      );
      setSuccessMessage(
        'Perubahan data, foto & relasi skema Asesor Kompetensi berhasil disimpan ke Google Sheets!'
      );
    }

    if (setAsesorSkemaList) {
      const normalizedModalRelations: AsesorSkemaRelation[] = modalRelations.map((rel) => ({
        ...rel,
        id: sanitizeSafeId(`${payload.id}__${rel.skemaId}`, rel.id),
        asesorId: payload.id,
        asesorName: payload.nama,
        asesorNoReg: payload.noReg || payload.nomerMet,
        asesorEmail: payload.email && payload.email !== '-' ? payload.email : undefined
      }));
      setAsesorSkemaList((prev) => {
        const base = prev.length > 0 ? prev : effectiveRelations;
        const others = base.filter((r) => r.asesorId !== payload.id);
        return [...others, ...normalizedModalRelations];
      });
    }

    setCrudModalOpen(false);
    setSuccessAlertOpen(true);
  };

  const handleManualSyncAsesorUsers = () => {
    const count = onSyncAsesorUsers ? onSyncAsesorUsers() : asesorList.length;
    setSuccessMessage(
      `Sinkronisasi selesai! Sebanyak ${count} akun user dengan peran "ASESOR" (username Nomor Registrasi/Nama dan password default "${DEFAULT_ASESOR_PASSWORD}") telah aktif pada menu Data User.`
    );
    setSuccessAlertOpen(true);
  };

  const handleCopyCredentials = (id: string, username: string, password: string) => {
    const text = `Username: ${username} | Role: ASESOR | Password: ${password}`;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    setCopiedUserId(id);
    setTimeout(() => setCopiedUserId(null), 1800);
  };

  const handleDeleteConfirm = () => {
    if (deletingId) {
      setAsesorList(asesorList.filter((a) => a.id !== deletingId));
      if (setAsesorSkemaList) {
        setAsesorSkemaList((prev) => prev.filter((r) => r.asesorId !== deletingId));
      }
      setSuccessMessage('Data Asesor Kompetensi berhasil dihapus!');
      setSuccessAlertOpen(true);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Hidden input for quick per-row Foto Asesor upload */}
      <input
        ref={quickPhotoInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) {
            void handleQuickPhotoSelected(file);
            e.target.value = '';
          }
        }}
      />

      {/* Header Banner */}
      <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <span className="text-[11px] font-bold text-blue-600 bg-blue-50 px-2.5 py-1 rounded border border-blue-100">
            Penguji Terlisensi MET BNSP • Format XLS asesor-kompetensi
          </span>
          <h2 className="text-xl font-bold text-gray-900 mt-1.5">
            Master Data Asesor Kompetensi
          </h2>
          <p className="text-xs text-gray-500">
            Kelola Foto Profil Asesor, Tabel Nomer MET BNSP, serta import &amp; export format tabel 2-baris BNSP.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            onClick={downloadAsesorTemplateXls}
            className="px-3.5 py-2 text-xs font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 border border-gray-200 rounded-xl transition-colors flex items-center gap-1.5"
          >
            <Download className="w-4 h-4 text-gray-600" /> Template .xls
          </button>

          <button
            onClick={() => fileInputRef.current?.click()}
            className="px-3.5 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-sm transition-colors flex items-center gap-1.5"
          >
            <Upload className="w-4 h-4" /> Import XLS Asesor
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
            onClick={() => exportAsesorToXls(filteredData)}
            className="px-3.5 py-2 text-xs font-bold text-white bg-[#198754] hover:bg-emerald-700 rounded-xl transition-colors flex items-center gap-1.5 shadow-sm"
          >
            <FileSpreadsheet className="w-4 h-4" /> Export .xls
          </button>

          <button
            type="button"
            onClick={handleManualSyncAsesorUsers}
            className="px-3.5 py-2 text-xs font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl transition-colors flex items-center gap-1.5"
            title="Pastikan seluruh asesor memiliki akun login ASESOR dengan password default lsp123"
          >
            <KeyRound className="w-4 h-4 text-emerald-600" /> Sync Akun ASESOR ({asesorList.length})
          </button>

          <button
            onClick={handleOpenAdd}
            className="px-4 py-2 text-xs font-bold text-white bg-[#0D6EFD] hover:bg-blue-700 rounded-xl shadow-md transition-all flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Tambah Asesor
          </button>
        </div>
      </div>

      {/* Ringkasan Nomer MET & Foto Asesor */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-sm flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-blue-50 text-[#0D6EFD] flex items-center justify-center shrink-0">
            <BadgeCheck className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">
              Asesor Terdaftar MET
            </p>
            <p className="text-lg font-extrabold text-gray-900">
              {countWithMet} / {asesorList.length} Asesor
            </p>
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-sm flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
            <Camera className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">
              Foto Profil Terunggah
            </p>
            <p className="text-lg font-extrabold text-gray-900">
              {countWithFoto} / {asesorList.length} Foto
            </p>
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-sm flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <UserCheck className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">
              Status Aktif Menguji
            </p>
            <p className="text-lg font-extrabold text-gray-900">
              {asesorList.filter((a) => a.status === 'Aktif').length} Aktif
            </p>
          </div>
        </div>
      </div>

      {/* Auto User ASESOR Info Banner */}
      <div className="bg-emerald-50/80 border border-emerald-200 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2.5 text-emerald-900">
          <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
            <KeyRound className="w-4 h-4" />
          </div>
          <div>
            <p className="font-bold">
              Pembuatan Akun User Otomatis (Peran: <span className="uppercase">ASESOR</span>){' '}
              {autoCreateAsesorUser ? 'Aktif' : 'Nonaktif'}
            </p>
            <p className="text-[11px] text-emerald-800">
              Setiap asesor yang ditambahkan manual atau diimpor XLS otomatis dibuatkan akun pada menu <strong>Data User</strong> dengan username Nomor Registrasi/Nama dan password default{' '}
              <code className="px-1.5 py-0.5 bg-white border border-emerald-200 rounded font-bold text-emerald-900">
                {DEFAULT_ASESOR_PASSWORD}
              </code>
              .
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0 self-start sm:self-center">
          <span className="px-3 py-1 rounded-full bg-white border border-emerald-200 text-emerald-800 font-bold text-[11px]">
            {asesorList.length} Akun ASESOR Siap Login
          </span>
          {onNavigateToUsers && (
            <button
              type="button"
              onClick={onNavigateToUsers}
              className="px-3 py-1 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-[11px] transition-colors"
            >
              Lihat Data User
            </button>
          )}
        </div>
      </div>

      {/* Drag & Drop Zone */}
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
            : 'border-gray-300 bg-white hover:border-indigo-400 hover:bg-slate-50/70'
        }`}
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-bold text-gray-900">
              Seret &amp; lepas file Excel <code>asesor-kompetensi-*.xls</code> di sini atau klik untuk mengimpor
            </p>
            <p className="text-[11px] text-gray-500">
              Grup kolom otomatis terbaca: No • LSP • Data Profile • Alamat KTP • Alamat Tempat Tinggal • Data Lainnya • Asesor Kompetensi • Kompetensi Teknis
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
          <button
            onClick={() => setImportError('')}
            className="text-rose-500 hover:text-rose-700 font-bold"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main Table Container with View Switcher */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden space-y-4 p-4 sm:p-6">
        {/* View Tab Switcher */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-gray-100">
          <div className="inline-flex bg-slate-100 p-1 rounded-xl border border-gray-200 self-start">
            <button
              type="button"
              onClick={() => setViewTab('met')}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all ${
                viewTab === 'met'
                  ? 'bg-white text-[#0D6EFD] shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <BadgeCheck className="w-4 h-4" />
              Tabel Nomer MET &amp; Foto Asesor
            </button>
            <button
              type="button"
              onClick={() => setViewTab('bnsp')}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all ${
                viewTab === 'bnsp'
                  ? 'bg-white text-[#0D6EFD] shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <Table2 className="w-4 h-4" />
              Tabel Lengkap BNSP (32 Kolom)
            </button>
          </div>

          <p className="text-[11px] text-gray-500">
            Klik ikon kamera / thumbnail foto pada baris untuk langsung mengunggah Foto Asesor ke database Google Sheets.
          </p>
        </div>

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
              placeholder="Cari Nama, No Reg, Nomer MET, Skema, NIP, Kota..."
              className="w-full pl-10 pr-4 py-2 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:border-blue-600 focus:bg-white transition-all"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={filterKategori}
              onChange={(e) => {
                setFilterKategori(e.target.value);
                setCurrentPage(1);
              }}
              className="px-3 py-2 text-xs bg-gray-50 border border-gray-200 rounded-xl font-medium text-gray-700"
            >
              <option value="ALL">Semua Kategori</option>
              {uniqueKategoris.map((kat) => (
                <option key={kat} value={kat}>
                  {kat}
                </option>
              ))}
            </select>

            <select
              value={filterStatus}
              onChange={(e) => {
                setFilterStatus(e.target.value);
                setCurrentPage(1);
              }}
              className="px-3 py-2 text-xs bg-gray-50 border border-gray-200 rounded-xl font-medium text-gray-700"
            >
              <option value="ALL">Semua Status</option>
              <option value="Aktif">Aktif</option>
              <option value="Cuti">Cuti</option>
            </select>

            <div className="text-xs text-gray-500 font-medium pl-1">
              Total: <strong className="text-gray-900">{filteredData.length}</strong> Asesor
            </div>
          </div>
        </div>

        {viewTab === 'met' ? (
          /* TABEL NOMER MET & FOTO ASESOR */
          <div className="overflow-x-auto border border-gray-200 rounded-xl">
            <table className="w-full text-left border-collapse min-w-[1050px] text-xs">
              <thead>
                <tr className="bg-slate-100 border-b border-gray-300 text-[11px] font-extrabold text-gray-800">
                  <th className="py-3 px-3 text-center w-12">No</th>
                  <th className="py-3 px-3 w-24 text-center">Foto Asesor</th>
                  <th className="py-3 px-4">Nama Asesor</th>
                  <th className="py-3 px-4">Nomer MET</th>
                  <th className="py-3 px-4">No. Registrasi &amp; Blanko</th>
                  <th className="py-3 px-4">Sertifikat Asesor</th>
                  <th className="py-3 px-4">Masa Berlaku MET</th>
                  <th className="py-3 px-4">Skema Kompetensi Teknis</th>
                  <th className="py-3 px-3 text-center">Status</th>
                  <th className="py-3 px-3 text-center w-36">Aksi &amp; Upload Foto</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-xs text-gray-800">
                {paginatedData.length > 0 ? (
                  paginatedData.map((row, idx) => {
                    const rowNumber = row.no ?? (safePage - 1) * itemsPerPage + idx + 1;
                    const metNumber = row.nomerMet || row.noReg || '-';
                    return (
                      <tr key={row.id} className="hover:bg-blue-50/40 transition-colors">
                        <td className="py-3 px-3 text-center font-bold text-gray-500">
                          {rowNumber}
                        </td>
                        <td className="py-3 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => handleQuickPhotoTrigger(row.id)}
                            disabled={photoUploading}
                            className="relative group mx-auto w-12 h-12 rounded-xl overflow-hidden border border-gray-200 bg-slate-100 flex items-center justify-center shadow-sm hover:border-[#0D6EFD] transition-all"
                            title="Klik untuk upload / ganti Foto Asesor"
                          >
                            {row.fotoUrl ? (
                              <img
                                src={row.fotoUrl}
                                alt={row.nama}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <span className="font-extrabold text-xs text-blue-700 bg-blue-50 w-full h-full flex items-center justify-center">
                                {getInitials(row.nama)}
                              </span>
                            )}
                            <span className="absolute inset-0 bg-slate-900/55 text-white opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                              <Camera className="w-4 h-4" />
                            </span>
                          </button>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-bold text-gray-900">{row.nama}</div>
                          <div className="text-[11px] text-gray-500 mt-0.5">
                            {row.kategori || 'Asesor Kompetensi'}
                            {row.nip && row.nip !== '-' ? ` • NIP ${row.nip}` : ''}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200 text-blue-800 font-mono font-bold text-[11px]">
                            <BadgeCheck className="w-3.5 h-3.5 text-[#0D6EFD] shrink-0" />
                            {metNumber}
                          </span>
                        </td>
                        <td className="py-3 px-4 space-y-0.5">
                          <div className="font-mono text-[11px] font-semibold text-gray-800">
                            {row.noReg || '-'}
                          </div>
                          <div className="text-[11px] text-gray-500">
                            Blanko: {row.nomerBlanko || '-'}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono text-[11px] text-gray-700">
                          {row.nomerSertifikat || '-'}
                        </td>
                        <td className="py-3 px-4 text-[11px] text-gray-700 whitespace-nowrap">
                          <div>Mulai: {row.tanggalSertifikatBerlaku || '-'}</div>
                          <div className="font-semibold text-gray-900">
                            Akhir: {row.tanggalSertifikatBerakhir || '-'}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          {(() => {
                            const rels = effectiveRelations.filter((r) => r.asesorId === row.id);
                            if (rels.length > 0) {
                              return (
                                <div className="space-y-1 max-w-[260px]">
                                  {rels.map((rel) => {
                                    const isExpired =
                                      Boolean(rel.tanggalSertifikatBerakhir) &&
                                      /^\d{4}-\d{2}-\d{2}$/.test(rel.tanggalSertifikatBerakhir!) &&
                                      rel.tanggalSertifikatBerakhir! < todayIso;
                                    const badgeTone =
                                      rel.status === 'Nonaktif' || isExpired
                                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                                        : 'bg-blue-50 text-blue-800 border-blue-200';
                                    return (
                                      <div
                                        key={rel.id}
                                        className={`px-2 py-1 rounded-lg border text-[10px] leading-snug ${badgeTone}`}
                                      >
                                        <div className="font-mono font-bold">
                                          {rel.kodeSkema}
                                          {isExpired ? ' · Kedaluwarsa' : rel.status === 'Nonaktif' ? ' · Nonaktif' : ''}
                                        </div>
                                        <div className="truncate font-medium">{rel.namaSkema}</div>
                                      </div>
                                    );
                                  })}
                                </div>
                              );
                            }
                            return (
                              <>
                                {row.kompetensiTeknisKodeSkema && row.kompetensiTeknisKodeSkema !== '-' && (
                                  <span className="inline-block px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[10px] font-bold mb-0.5">
                                    {row.kompetensiTeknisKodeSkema}
                                  </span>
                                )}
                                <div className="text-gray-800 font-medium line-clamp-2 max-w-[240px]">
                                  {row.kompetensiTeknisSkema && row.kompetensiTeknisSkema !== '-'
                                    ? row.kompetensiTeknisSkema
                                    : row.bidangKeahlian || '-'}
                                </div>
                              </>
                            );
                          })()}
                        </td>
                        <td className="py-3 px-3 text-center">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                              row.status === 'Aktif'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-amber-50 text-amber-700 border border-amber-200'
                            }`}
                          >
                            {row.status}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-center">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleQuickPhotoTrigger(row.id)}
                              disabled={photoUploading}
                              className="p-1.5 text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
                              title="Upload Foto Asesor"
                            >
                              <Camera className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenDetail(row)}
                              className="p-1.5 text-gray-600 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                              title="Lihat Detail"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(row)}
                              className="p-1.5 text-gray-600 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-colors"
                              title="Edit Asesor & Foto"
                            >
                              <Edit className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDeletingId(row.id);
                                setDeleteAlertOpen(true);
                              }}
                              className="p-1.5 text-gray-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                              title="Hapus Asesor"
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
                    <td colSpan={10} className="py-10 text-center text-gray-400">
                      Tidak ada data Nomer MET Asesor ditemukan.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        ) : (
          /* 2-Row Grouped Header Table matching BNSP asesor-kompetensi XLS */
          <div className="overflow-x-auto border border-gray-200 rounded-xl">
            <table className="w-full text-left border-collapse min-w-[3480px] text-xs">
              <thead>
                {/* Row 1: Group Headers */}
                <tr className="bg-slate-100 border-b border-gray-300 text-[11px] font-extrabold text-gray-800">
                  <th
                    rowSpan={2}
                    className="py-2.5 px-3 border-r border-gray-300 text-center align-middle bg-slate-100 whitespace-nowrap"
                  >
                    Foto
                  </th>
                  {ASESOR_BNSP_HEADER_GROUPS.map((grp) =>
                    grp.isStandalone ? (
                      <th
                        key={grp.groupKey}
                        rowSpan={2}
                        className="py-2.5 px-3 border-r border-gray-300 text-center align-middle bg-slate-100 whitespace-nowrap"
                      >
                        {grp.groupLabel}
                      </th>
                    ) : (
                      <th
                        key={grp.groupKey}
                        colSpan={grp.colSpan}
                        className="py-2 px-3 border-r border-gray-300 text-center bg-slate-100 whitespace-nowrap"
                      >
                        {grp.groupLabel}
                      </th>
                    )
                  )}
                  <th
                    rowSpan={2}
                    className="py-2.5 px-3 border-r border-gray-300 text-center align-middle bg-slate-100"
                  >
                    Status
                  </th>
                  <th
                    rowSpan={2}
                    className="py-2.5 px-3 text-center align-middle sticky right-0 bg-slate-100 border-l border-gray-300 w-32"
                  >
                    Aksi
                  </th>
                </tr>

                {/* Row 2: Sub-Column Headers */}
                <tr className="bg-slate-50 border-b border-gray-300 text-[11px] font-bold text-gray-700">
                  {ASESOR_BNSP_HEADER_GROUPS.filter((g) => !g.isStandalone).flatMap((grp) =>
                    grp.columns.map((col) => (
                      <th
                        key={`${grp.groupKey}-${col.field}`}
                        className="py-2 px-3 border-r border-gray-200 whitespace-nowrap"
                      >
                        {col.label}
                      </th>
                    ))
                  )}
                </tr>
              </thead>

              <tbody className="divide-y divide-gray-100 text-xs text-gray-800">
                {paginatedData.length > 0 ? (
                  paginatedData.map((row, idx) => (
                    <tr key={row.id} className="hover:bg-blue-50/30 transition-colors">
                      <td className="py-2 px-3 border-r border-gray-100 text-center">
                        <button
                          type="button"
                          onClick={() => handleQuickPhotoTrigger(row.id)}
                          className="w-9 h-9 rounded-lg overflow-hidden border border-gray-200 bg-slate-100 flex items-center justify-center mx-auto hover:border-[#0D6EFD]"
                          title="Upload / Ganti Foto Asesor"
                        >
                          {row.fotoUrl ? (
                            <img
                              src={row.fotoUrl}
                              alt={row.nama}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span className="text-[10px] font-bold text-blue-700">
                              {getInitials(row.nama)}
                            </span>
                          )}
                        </button>
                      </td>
                      {ASESOR_BNSP_HEADER_GROUPS.flatMap((grp) =>
                        grp.columns.map((col) => {
                          let val: any = row[col.field];
                          if (col.field === 'no') {
                            val = row.no ?? (safePage - 1) * itemsPerPage + idx + 1;
                          } else if (col.field === 'nomerMet') {
                            val = row.nomerMet || row.noReg || '-';
                          }

                          const isHighlight = col.field === 'nama' || col.field === 'nomerMet';
                          const isMono =
                            col.field === 'noReg' ||
                            col.field === 'nomerMet' ||
                            col.field === 'nip' ||
                            col.field === 'kompetensiTeknisKodeSkema';

                          return (
                            <td
                              key={`${row.id}-${grp.groupKey}-${col.field}`}
                              className={`py-2.5 px-3 border-r border-gray-100 whitespace-nowrap max-w-[260px] truncate ${
                                col.field === 'no' ? 'text-center font-bold text-gray-500' : ''
                              } ${isHighlight ? 'font-bold text-gray-900' : ''} ${
                                isMono ? 'font-mono text-[11px]' : ''
                              }`}
                              title={String(val || '')}
                            >
                              {val || '-'}
                            </td>
                          );
                        })
                      )}
                      <td className="py-2.5 px-3 border-r border-gray-100 text-center">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                            row.status === 'Aktif'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-amber-50 text-amber-700 border border-amber-200'
                          }`}
                        >
                          {row.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-center sticky right-0 bg-white border-l border-gray-200">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleQuickPhotoTrigger(row.id)}
                            className="p-1.5 text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
                            title="Upload Foto Asesor"
                          >
                            <Camera className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenDetail(row)}
                            className="p-1.5 text-gray-600 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                            title="Lihat Detail"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(row)}
                            className="p-1.5 text-gray-600 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-colors"
                            title="Edit Asesor"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDeletingId(row.id);
                              setDeleteAlertOpen(true);
                            }}
                            className="p-1.5 text-gray-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                            title="Hapus Asesor"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={35} className="py-10 text-center text-gray-400">
                      Tidak ada data Asesor Kompetensi ditemukan.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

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
          <div className="bg-white rounded-2xl max-w-5xl w-full p-6 shadow-2xl space-y-4 max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div>
                <h3 className="font-bold text-gray-900 text-base flex items-center gap-2">
                  <FileSpreadsheet className="w-5 h-5 text-indigo-600" />
                  Pratinjau Import Data Asesor: {importFileName}
                </h3>
                <p className="text-xs text-gray-500">
                  Berhasil membaca <strong>{importedPreview.length}</strong> baris data Asesor Kompetensi.
                </p>
              </div>
              <button
                onClick={() => setImportModalOpen(false)}
                className="text-gray-400 hover:text-gray-600 font-bold text-lg"
              >
                ✕
              </button>
            </div>

            <div className="bg-slate-50 p-3.5 rounded-xl border border-gray-200 flex flex-wrap items-center gap-6 text-xs">
              <span className="font-bold text-gray-800">Mode Import:</span>
              <label className="flex items-center gap-2 cursor-pointer font-medium">
                <input
                  type="radio"
                  checked={importMode === 'append'}
                  onChange={() => setImportMode('append')}
                />
                Tambahkan ke daftar sekarang ({asesorList.length} + {importedPreview.length})
              </label>
              <label className="flex items-center gap-2 cursor-pointer font-medium">
                <input
                  type="radio"
                  checked={importMode === 'replace'}
                  onChange={() => setImportMode('replace')}
                />
                Ganti semua data asesor lama
              </label>
            </div>

            <div className="overflow-auto border border-gray-200 rounded-xl flex-1">
              <table className="w-full text-left border-collapse min-w-[1400px] text-xs">
                <thead className="bg-slate-50 border-b border-gray-200 text-[11px] font-bold text-gray-700 sticky top-0">
                  <tr>
                    <th className="py-2.5 px-3">No</th>
                    <th className="py-2.5 px-3">LSP</th>
                    <th className="py-2.5 px-3">Nomor Registrasi</th>
                    <th className="py-2.5 px-3">Nama</th>
                    <th className="py-2.5 px-3">No Hp</th>
                    <th className="py-2.5 px-3">Email</th>
                    <th className="py-2.5 px-3">Nomer MET</th>
                    <th className="py-2.5 px-3">Kategori</th>
                    <th className="py-2.5 px-3">Kode Skema</th>
                    <th className="py-2.5 px-3">Skema Kompetensi Teknis</th>
                    <th className="py-2.5 px-3">Kota (KTP / Tinggal)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {importedPreview.slice(0, 60).map((row, idx) => (
                    <tr key={row.id || idx} className="hover:bg-blue-50/30">
                      <td className="py-2 px-3">{row.no ?? idx + 1}</td>
                      <td className="py-2 px-3 whitespace-nowrap">{row.lsp}</td>
                      <td className="py-2 px-3 font-mono text-[11px]">{row.noReg}</td>
                      <td className="py-2 px-3 font-bold text-gray-900 whitespace-nowrap">{row.nama}</td>
                      <td className="py-2 px-3">{row.phone}</td>
                      <td className="py-2 px-3">{row.email}</td>
                      <td className="py-2 px-3 font-mono text-[11px]">{row.nomerMet}</td>
                      <td className="py-2 px-3">{row.kategori}</td>
                      <td className="py-2 px-3 font-mono text-[11px]">{row.kompetensiTeknisKodeSkema}</td>
                      <td className="py-2 px-3">{row.kompetensiTeknisSkema}</td>
                      <td className="py-2 px-3">
                        {row.alamatKtpKabKota} / {row.alamatTinggalKabKota}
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
                <UserCheck className="w-4 h-4" /> Konfirmasi Import ({importedPreview.length} Asesor)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ADD / EDIT / DETAIL MODAL */}
      {crudModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-4xl w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <h3 className="font-bold text-gray-900 text-base">
                {crudMode === 'add'
                  ? 'Tambah Asesor Kompetensi'
                  : crudMode === 'edit'
                    ? 'Edit Data & Foto Asesor Kompetensi'
                    : 'Detail Lengkap Asesor Kompetensi'}
              </h3>
              <button
                onClick={() => setCrudModalOpen(false)}
                className="text-gray-400 hover:text-gray-600 text-lg font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveCrud} className="space-y-4 max-h-[75vh] overflow-y-auto pr-1 text-xs">
              {/* Foto Asesor Upload Section */}
              <div className="border border-blue-200 rounded-2xl p-4 bg-blue-50/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className="w-20 h-20 rounded-2xl border-2 border-white shadow-md bg-white overflow-hidden flex items-center justify-center shrink-0">
                    {formState.fotoUrl ? (
                      <img
                        src={formState.fotoUrl}
                        alt={formState.nama || 'Foto Asesor'}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-lg font-extrabold text-blue-700 bg-blue-50 w-full h-full flex items-center justify-center">
                        {getInitials(formState.nama || 'Asesor')}
                      </span>
                    )}
                  </div>
                  <div className="space-y-1">
                    <h4 className="font-bold text-xs text-gray-900 uppercase tracking-wider flex items-center gap-1.5">
                      <Camera className="w-4 h-4 text-[#0D6EFD]" />
                      Foto Profil Asesor Kompetensi
                    </h4>
                    <p className="text-[11px] text-gray-600 leading-relaxed max-w-md">
                      Unggah pas foto asesor (.jpg, .png, .webp). Foto otomatis dikompresi agar cepat dimuat dan tersimpan permanen di database Google Sheets.
                    </p>
                    {photoError && (
                      <p className="text-[11px] font-semibold text-rose-600 flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        {photoError}
                      </p>
                    )}
                  </div>
                </div>

                {crudMode !== 'detail' && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <input
                      ref={modalPhotoInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          void handleModalPhotoChange(file);
                          e.target.value = '';
                        }
                      }}
                    />
                    <button
                      type="button"
                      disabled={photoUploading}
                      onClick={() => modalPhotoInputRef.current?.click()}
                      className="px-3.5 py-2 bg-[#0D6EFD] hover:bg-blue-700 disabled:opacity-60 text-white font-bold rounded-xl text-xs shadow-sm flex items-center gap-1.5"
                    >
                      <ImagePlus className="w-4 h-4" />
                      {photoUploading
                        ? 'Memproses...'
                        : formState.fotoUrl
                          ? 'Ganti Foto'
                          : 'Upload Foto Asesor'}
                    </button>
                    {formState.fotoUrl && (
                      <button
                        type="button"
                        onClick={() => setFormState((prev) => ({ ...prev, fotoUrl: '' }))}
                        className="px-3 py-2 bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 font-semibold rounded-xl text-xs"
                      >
                        Hapus Foto
                      </button>
                    )}
                  </div>
                )}
              </div>

              {ASESOR_BNSP_HEADER_GROUPS.map((grp) => (
                <div
                  key={grp.groupKey}
                  className="border border-gray-200 rounded-xl p-4 space-y-3 bg-slate-50/40"
                >
                  <h4 className="font-bold text-xs text-[#0D6EFD] uppercase tracking-wider border-b border-gray-200 pb-1.5">
                    {grp.groupLabel}
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {grp.columns.map((col) => (
                      <div key={`${grp.groupKey}-${col.field}`}>
                        <label className="block font-semibold text-gray-700 mb-1">
                          {col.label}
                          {col.field === 'nama' ? ' *' : ''}
                        </label>
                        <input
                          type="text"
                          required={col.field === 'nama'}
                          disabled={crudMode === 'detail'}
                          value={formState[col.field] || ''}
                          onChange={(e) =>
                            setFormState({ ...formState, [col.field]: e.target.value })
                          }
                          className="w-full px-3 py-2 bg-white border border-gray-300 rounded-xl disabled:bg-gray-100"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              ))}

              {/* Multi-Scheme Relations (asesor_skema) */}
              <div className="border border-indigo-200 rounded-xl p-4 space-y-3 bg-indigo-50/30">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-indigo-100 pb-2">
                  <div>
                    <h4 className="font-bold text-xs text-indigo-800 uppercase tracking-wider flex items-center gap-1.5">
                      <Link2 className="w-4 h-4 text-indigo-600" />
                      Relasi Skema Sertifikasi (Koleksi asesor_skema)
                    </h4>
                    <p className="text-[11px] text-gray-600 mt-0.5">
                      Satu asesor dapat mengampu beberapa skema sertifikasi. Hanya skema berstatus <strong>Aktif</strong> dengan sertifikat berlaku yang muncul di Generator Jadwal Otomatis.
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-white border border-indigo-200 text-indigo-800 font-bold text-[11px] shrink-0">
                    {modalRelations.length} Skema Terhubung
                  </span>
                </div>

                {modalRelations.length > 0 ? (
                  <div className="space-y-2">
                    {modalRelations.map((rel) => {
                      const isExpired =
                        Boolean(rel.tanggalSertifikatBerakhir) &&
                        /^\d{4}-\d{2}-\d{2}$/.test(rel.tanggalSertifikatBerakhir!) &&
                        rel.tanggalSertifikatBerakhir! < todayIso;
                      return (
                        <div
                          key={rel.id}
                          className="bg-white border border-gray-200 rounded-xl p-3 grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center"
                        >
                          <div className="md:col-span-5">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono font-bold text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                                {rel.kodeSkema}
                              </span>
                              {isExpired && (
                                <span className="font-bold text-[10px] px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200">
                                  Kedaluwarsa
                                </span>
                              )}
                            </div>
                            <div className="font-bold text-gray-900 mt-1">{rel.namaSkema}</div>
                          </div>
                          <div className="md:col-span-2">
                            <label className="block text-[10px] font-semibold text-gray-500 mb-0.5">
                              Berlaku Dari
                            </label>
                            <input
                              type="date"
                              disabled={crudMode === 'detail'}
                              value={rel.tanggalSertifikatBerlaku || ''}
                              onChange={(e) =>
                                setModalRelations((prev) =>
                                  prev.map((item) =>
                                    item.id === rel.id
                                      ? { ...item, tanggalSertifikatBerlaku: e.target.value }
                                      : item
                                  )
                                )
                              }
                              className="w-full px-2 py-1.5 bg-white border border-gray-300 rounded-lg text-[11px] disabled:bg-gray-100"
                            />
                          </div>
                          <div className="md:col-span-2">
                            <label className="block text-[10px] font-semibold text-gray-500 mb-0.5">
                              Berakhir Pada
                            </label>
                            <input
                              type="date"
                              disabled={crudMode === 'detail'}
                              value={rel.tanggalSertifikatBerakhir || ''}
                              onChange={(e) =>
                                setModalRelations((prev) =>
                                  prev.map((item) =>
                                    item.id === rel.id
                                      ? { ...item, tanggalSertifikatBerakhir: e.target.value }
                                      : item
                                  )
                                )
                              }
                              className="w-full px-2 py-1.5 bg-white border border-gray-300 rounded-lg text-[11px] disabled:bg-gray-100"
                            />
                          </div>
                          <div className="md:col-span-2">
                            <label className="block text-[10px] font-semibold text-gray-500 mb-0.5">
                              Status Relasi
                            </label>
                            <select
                              disabled={crudMode === 'detail'}
                              value={rel.status}
                              onChange={(e) =>
                                setModalRelations((prev) =>
                                  prev.map((item) =>
                                    item.id === rel.id
                                      ? {
                                          ...item,
                                          status:
                                            e.target.value === 'Nonaktif' ? 'Nonaktif' : 'Aktif'
                                        }
                                      : item
                                  )
                                )
                              }
                              className="w-full px-2 py-1.5 bg-white border border-gray-300 rounded-lg text-[11px] font-semibold disabled:bg-gray-100"
                            >
                              <option value="Aktif">Aktif</option>
                              <option value="Nonaktif">Nonaktif</option>
                            </select>
                          </div>
                          {crudMode !== 'detail' && (
                            <div className="md:col-span-1 flex justify-end">
                              <button
                                type="button"
                                onClick={() =>
                                  setModalRelations((prev) =>
                                    prev.filter((item) => item.id !== rel.id)
                                  )
                                }
                                className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg"
                                title="Hapus relasi skema"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                    Belum ada relasi skema tertaut pada asesor ini. Tambahkan skema di bawah agar asesor dapat dipilih pada Generator Jadwal Otomatis.
                  </p>
                )}

                {crudMode !== 'detail' && skemaList.length > 0 && (
                  <div className="bg-white border border-indigo-200 rounded-xl p-3 grid grid-cols-1 md:grid-cols-12 gap-2 items-end">
                    <div className="md:col-span-5">
                      <label className="block text-[10px] font-bold text-gray-700 mb-1">
                        Tambah Skema Sertifikasi
                      </label>
                      <select
                        value={newRelSkemaId}
                        onChange={(e) => setNewRelSkemaId(e.target.value)}
                        className="w-full px-2.5 py-2 bg-gray-50 border border-gray-300 rounded-lg text-xs"
                      >
                        <option value="">-- Pilih Skema untuk Ditautkan --</option>
                        {skemaList
                          .filter((s) => !modalRelations.some((r) => r.skemaId === s.id))
                          .map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.kodeSkema} · {s.namaSkema}
                            </option>
                          ))}
                      </select>
                    </div>
                    <div className="md:col-span-3">
                      <label className="block text-[10px] font-bold text-gray-700 mb-1">
                        Sertifikat Berlaku
                      </label>
                      <input
                        type="date"
                        value={newRelBerlaku}
                        onChange={(e) => setNewRelBerlaku(e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-gray-50 border border-gray-300 rounded-lg text-xs"
                      />
                    </div>
                    <div className="md:col-span-3">
                      <label className="block text-[10px] font-bold text-gray-700 mb-1">
                        Berakhir Pada
                      </label>
                      <input
                        type="date"
                        value={newRelBerakhir}
                        onChange={(e) => setNewRelBerakhir(e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-gray-50 border border-gray-300 rounded-lg text-xs"
                      />
                    </div>
                    <div className="md:col-span-1">
                      <button
                        type="button"
                        onClick={handleAddModalRelation}
                        disabled={!newRelSkemaId}
                        className="w-full px-2.5 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white font-bold rounded-lg text-xs flex items-center justify-center"
                        title="Tambahkan Skema"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="border border-gray-200 rounded-xl p-4 bg-slate-50/40">
                <label className="block font-semibold text-gray-700 mb-1">Status Asesor</label>
                <select
                  disabled={crudMode === 'detail'}
                  value={formState.status || 'Aktif'}
                  onChange={(e) => setFormState({ ...formState, status: e.target.value })}
                  className="w-full sm:w-56 px-3 py-2 bg-white border border-gray-300 rounded-xl disabled:bg-gray-100"
                >
                  <option value="Aktif">Aktif</option>
                  <option value="Cuti">Cuti</option>
                </select>
              </div>

              {selectedAsesor && (
                <div className="p-3.5 bg-emerald-50/70 border border-emerald-200 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="space-y-0.5">
                    <p className="font-bold text-emerald-900 flex items-center gap-1.5">
                      <KeyRound className="w-3.5 h-3.5 text-emerald-700" />
                      Akun Login Portal (Data User · Peran: ASESOR)
                    </p>
                    <p className="text-[11px] text-emerald-800">
                      Username:{' '}
                      <code className="px-1.5 py-0.5 bg-white border border-emerald-200 rounded font-mono font-bold">
                        {asesorUserMap[selectedAsesor.id]?.username ||
                          derivePreferredAsesorUsername(selectedAsesor)}
                      </code>{' '}
                      · Password Awal (Auth):{' '}
                      <code className="px-1.5 py-0.5 bg-white border border-emerald-200 rounded font-mono font-bold">
                        {DEFAULT_ASESOR_PASSWORD}
                      </code>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyCredentials(
                        selectedAsesor.id,
                        asesorUserMap[selectedAsesor.id]?.username ||
                          derivePreferredAsesorUsername(selectedAsesor),
                        DEFAULT_ASESOR_PASSWORD
                      )
                    }
                    className="px-3 py-1.5 text-[11px] font-bold bg-white border border-emerald-200 text-emerald-800 hover:bg-emerald-100 rounded-lg inline-flex items-center gap-1"
                  >
                    {copiedUserId === selectedAsesor.id ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" /> Tersalin
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" /> Salin Akun
                      </>
                    )}
                  </button>
                </div>
              )}

              <div className="pt-3 border-t border-gray-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCrudModalOpen(false)}
                  className="px-4 py-2 font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-xl"
                >
                  Tutup
                </button>
                {crudMode !== 'detail' && (
                  <button
                    type="submit"
                    className="px-5 py-2 font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-md"
                  >
                    Simpan Data Asesor
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

      <SweetAlert
        isOpen={deleteAlertOpen}
        type="confirm"
        title="Konfirmasi Hapus Asesor"
        message="Apakah Anda yakin ingin menghapus data Asesor Kompetensi ini?"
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
