import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  Award,
  Building2,
  Calendar,
  CheckCircle2,
  CheckSquare,
  Clock,
  Download,
  Edit3,
  Eye,
  FileCheck2,
  FilePlus2,
  FileText,
  Filter,
  Loader2,
  MapPin,
  Printer,
  Search,
  Send,
  Sparkles,
  Square,
  Trash2,
  UserCheck,
  Users
} from 'lucide-react';
import {
  Asesi,
  Asesor,
  JadwalUji,
  LspProfileConfig,
  SuratTugasAsesor,
  SuratTugasStatus,
  TUK,
  User
} from '../../types';
import { sanitizeSafeId } from '../../utils/ia01Firestore';
import {
  DEFAULT_URAIAN_TUGAS,
  formatIndonesianDate,
  generateNextNomorSurat
} from '../../utils/suratTugasFirestore';
import { downloadSuratTugasPdf } from '../../utils/suratTugasPdf';
import { SweetAlert, AlertType } from '../common/SweetAlert';
import { SuratTugasPreviewModal } from './SuratTugasPreviewModal';

export type SuratTugasSubTab = 'daftar' | 'buat' | 'riwayat';

interface SuratTugasAsesorViewProps {
  activeSubTab: SuratTugasSubTab;
  onChangeSubTab: (tab: SuratTugasSubTab) => void;
  currentUser: User;
  suratTugasList: SuratTugasAsesor[];
  jadwalList: JadwalUji[];
  asesorList: Asesor[];
  asesiList: Asesi[];
  tukList: TUK[];
  lspProfile: LspProfileConfig;
  preselectedJadwal?: JadwalUji | null;
  onClearPreselectedJadwal?: () => void;
  onSaveSuratTugas: (item: SuratTugasAsesor) => Promise<void>;
  onSaveBatchSuratTugas: (items: SuratTugasAsesor[]) => Promise<void>;
  onDeleteSuratTugas: (id: string) => Promise<void>;
}

interface BatchAsesorRow {
  asesorId: string;
  nama: string;
  noReg: string;
  email: string;
  isScheduleAssigned: boolean;
  isSchemeMatched: boolean;
  alreadyExists: boolean;
  selected: boolean;
  nomor_surat: string;
}

const normalize = (val?: string): string => (val || '').trim().toLowerCase();

const getTodayIso = (): string => new Date().toISOString().slice(0, 10);

export const SuratTugasAsesorView: React.FC<SuratTugasAsesorViewProps> = ({
  activeSubTab,
  onChangeSubTab,
  currentUser,
  suratTugasList,
  jadwalList,
  asesorList,
  asesiList,
  tukList,
  lspProfile,
  preselectedJadwal,
  onClearPreselectedJadwal,
  onSaveSuratTugas,
  onSaveBatchSuratTugas,
  onDeleteSuratTugas
}) => {
  const isAdminLsp = currentUser.role === 'admin';
  const isPimpinan = currentUser.role === 'pimpinan';
  const isAsesor = currentUser.role === 'asesor';

  // Preview modal state
  const [previewItems, setPreviewItems] = useState<SuratTugasAsesor[]>([]);
  const [previewOpen, setPreviewOpen] = useState(false);

  // Alert state
  const [alertState, setAlertState] = useState<{
    isOpen: boolean;
    type: AlertType;
    title: string;
    message: string;
  }>({ isOpen: false, type: 'info', title: '', message: '' });
  const [deleteTarget, setDeleteTarget] = useState<SuratTugasAsesor | null>(null);
  const [saving, setSaving] = useState(false);

  // List & History filters
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'Semua' | SuratTugasStatus>('Semua');
  const [jadwalFilter, setJadwalFilter] = useState<string>('Semua');
  const [historyYear, setHistoryYear] = useState<string>('Semua');
  const [historyMonth, setHistoryMonth] = useState<string>('Semua');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Buat Surat Tugas state
  const [jadwalSearch, setJadwalSearch] = useState('');
  const [jadwalTypeFilter, setJadwalTypeFilter] = useState<'Semua' | 'Auto' | 'BelumAda'>('Semua');
  const [selectedJadwal, setSelectedJadwal] = useState<JadwalUji | null>(null);
  const [editingSuratId, setEditingSuratId] = useState<string | null>(null);
  const [creationMode, setCreationMode] = useState<'single' | 'batch'>('single');
  const [lastSavedBatch, setLastSavedBatch] = useState<SuratTugasAsesor[]>([]);

  // 13-field Form State
  const [formState, setFormState] = useState<{
    id_asesor: string;
    nomor_surat: string;
    tanggal_surat: string;
    nama_asesor: string;
    nomor_registrasi: string;
    asesorEmail: string;
    nama_skema: string;
    tanggal_asesmen: string;
    waktu_asesmen: string;
    nama_tuk: string;
    alamat_tuk: string;
    dasar_penugasan: string;
    uraian_tugas: string;
    nama_penandatangan: string;
    jabatan_penandatangan: string;
  }>({
    id_asesor: '',
    nomor_surat: '',
    tanggal_surat: getTodayIso(),
    nama_asesor: '',
    nomor_registrasi: '',
    asesorEmail: '',
    nama_skema: '',
    tanggal_asesmen: getTodayIso(),
    waktu_asesmen: '08:00 - 16:00 WIB',
    nama_tuk: '',
    alamat_tuk: '',
    dasar_penugasan: '',
    uraian_tugas: DEFAULT_URAIAN_TUGAS,
    nama_penandatangan: lspProfile.ketuaLspNama || 'Dr. Anna Nurfarhana',
    jabatan_penandatangan:
      lspProfile.ketuaLspJabatan ||
      'Ketua Lembaga Sertifikasi Profesi P1 Universitas Indraprasta PGRI'
  });

  // Multi-asesor batch rows
  const [batchRows, setBatchRows] = useState<BatchAsesorRow[]>([]);

  const showAlert = (type: AlertType, title: string, message: string) => {
    setAlertState({ isOpen: true, type, title, message });
  };

  // Resolve TUK Address from Master TUK
  const resolveTukAddress = (tukName?: string): string => {
    const cleanName = normalize(tukName);
    if (!cleanName) {
      return (
        lspProfile.alamatSekretariat ||
        'Jl. Rangkapan Jaya, Kec. Pancoran Mas, Kota Depok, Jawa Barat 16435'
      );
    }
    const exact = tukList.find((t) => normalize(t.namaTUK) === cleanName);
    if (exact?.alamat) return exact.alamat;
    const partial = tukList.find(
      (t) => normalize(t.namaTUK).includes(cleanName) || cleanName.includes(normalize(t.namaTUK))
    );
    if (partial?.alamat) return partial.alamat;
    return (
      lspProfile.alamatSekretariat ||
      'Jl. Rangkapan Jaya, Kec. Pancoran Mas, Kota Depok, Jawa Barat 16435'
    );
  };

  // Resolve all asesors linked to a schedule (primary asesor + participant-level asesorPenguji)
  const getAssignedAsesorsForJadwal = (jadwal: JadwalUji) => {
    const found: { id: string; nama: string; noReg: string; email: string }[] = [];
    const seenIds = new Set<string>();

    const pushAsesorByNameOrRecord = (name?: string, record?: Asesor) => {
      const matched =
        record ||
        asesorList.find((a) => normalize(a.nama) === normalize(name)) ||
        asesorList.find((a) => normalize(a.nama).includes(normalize(name)));
      const cleanNama = matched?.nama || (name || '').trim();
      if (!cleanNama) return;
      const safeId = matched?.id || sanitizeSafeId(`ASR_${cleanNama}`, `ASR_${found.length + 1}`);
      if (seenIds.has(safeId)) return;
      seenIds.add(safeId);
      found.push({
        id: safeId,
        nama: cleanNama,
        noReg: matched?.nomerMet || matched?.noReg || '-',
        email: (matched?.email || '').trim().toLowerCase()
      });
    };

    if (jadwal.asesorName) {
      pushAsesorByNameOrRecord(jadwal.asesorName);
    }

    // Check participants in jadwal.asesiList to see if additional asesors are assigned
    if (jadwal.asesiList && jadwal.asesiList.length > 0) {
      const participantIds = new Set(jadwal.asesiList.map((p) => p.id));
      const participantNames = new Set(jadwal.asesiList.map((p) => normalize(p.nama)));
      asesiList.forEach((a) => {
        if ((participantIds.has(a.id) || participantNames.has(normalize(a.nama))) && a.asesorPenguji) {
          pushAsesorByNameOrRecord(a.asesorPenguji);
        }
      });
    }

    return found;
  };

  const getPesertaCount = (jadwal: JadwalUji): number => {
    if (Array.isArray(jadwal.asesiList) && jadwal.asesiList.length > 0) {
      return jadwal.asesiList.length;
    }
    return Number(jadwal.terdaftar) || 0;
  };

  const hasDuplicatePair = (
    jadwalId: string,
    asesorId: string,
    excludeSuratId?: string | null
  ): boolean => {
    return suratTugasList.some(
      (st) =>
        st.id_surat_tugas !== excludeSuratId &&
        st.id_jadwal === jadwalId &&
        st.id_asesor === asesorId
    );
  };

  const hasDuplicateNomor = (nomor: string, excludeSuratId?: string | null): boolean => {
    const target = normalize(nomor);
    if (!target) return false;
    return suratTugasList.some(
      (st) => st.id_surat_tugas !== excludeSuratId && normalize(st.nomor_surat) === target
    );
  };

  // Initialize form when admin selects a schedule from Generate Jadwal
  const handleSelectJadwalForSurat = (jadwal: JadwalUji) => {
    setSelectedJadwal(jadwal);
    setEditingSuratId(null);
    setLastSavedBatch([]);

    const assignedList = getAssignedAsesorsForJadwal(jadwal);
    const primaryAsesor = assignedList[0] || {
      id: sanitizeSafeId(`ASR_${jadwal.asesorName || '1'}`, 'ASR_1'),
      nama: jadwal.asesorName || '',
      noReg: '-',
      email: ''
    };

    const today = getTodayIso();
    const nextNomor = generateNextNomorSurat(suratTugasList, today, 0);
    const waktu = `${jadwal.waktuMulai || '08:00'} - ${jadwal.waktuSelesai || '16:00'} WIB`;
    const tukAlamat = resolveTukAddress(jadwal.tuk);
    const dasarDefault = `Berdasarkan Jadwal Uji Kompetensi Nomor ${jadwal.kodeJadwal}${
      jadwal.namaKegiatan ? ` (${jadwal.namaKegiatan})` : ''
    } yang ditetapkan oleh ${lspProfile.namaLembaga || 'LSP P1 Universitas Indraprasta PGRI'}.`;

    setFormState({
      id_asesor: primaryAsesor.id,
      nomor_surat: nextNomor,
      tanggal_surat: today,
      nama_asesor: primaryAsesor.nama,
      nomor_registrasi: primaryAsesor.noReg,
      asesorEmail: primaryAsesor.email,
      nama_skema: jadwal.namaSkema || jadwal.asesorSkema || '',
      tanggal_asesmen: jadwal.tanggalUji || today,
      waktu_asesmen: waktu,
      nama_tuk: jadwal.tuk || '',
      alamat_tuk: tukAlamat,
      dasar_penugasan: dasarDefault,
      uraian_tugas: DEFAULT_URAIAN_TUGAS,
      nama_penandatangan: lspProfile.ketuaLspNama || 'Dr. Anna Nurfarhana',
      jabatan_penandatangan:
        lspProfile.ketuaLspJabatan ||
        'Ketua Lembaga Sertifikasi Profesi P1 Universitas Indraprasta PGRI'
    });

    // Build batch multi-asesor rows
    const assignedIds = new Set(assignedList.map((a) => a.id));
    const skemaNorm = normalize(jadwal.namaSkema);
    const combinedAsesors: BatchAsesorRow[] = [];
    const seen = new Set<string>();

    const addRow = (
      asesorId: string,
      nama: string,
      noReg: string,
      email: string,
      isScheduleAssigned: boolean,
      isSchemeMatched: boolean
    ) => {
      if (seen.has(asesorId)) return;
      seen.add(asesorId);
      const alreadyExists = hasDuplicatePair(jadwal.id, asesorId);
      combinedAsesors.push({
        asesorId,
        nama,
        noReg: noReg || '-',
        email: (email || '').trim().toLowerCase(),
        isScheduleAssigned,
        isSchemeMatched,
        alreadyExists,
        selected: isScheduleAssigned && !alreadyExists,
        nomor_surat: ''
      });
    };

    assignedList.forEach((a) => addRow(a.id, a.nama, a.noReg, a.email, true, true));

    asesorList.forEach((asr) => {
      const asrSkema = normalize(asr.kompetensiTeknisSkema || asr.bidangKeahlian);
      const schemeMatch = Boolean(
        skemaNorm && asrSkema && (asrSkema.includes(skemaNorm) || skemaNorm.includes(asrSkema))
      );
      addRow(
        asr.id,
        asr.nama,
        asr.nomerMet || asr.noReg || '-',
        asr.email || '',
        assignedIds.has(asr.id),
        schemeMatch
      );
    });

    // Sort: schedule assigned first, then scheme-matched, then alphabetical
    combinedAsesors.sort((a, b) => {
      if (a.isScheduleAssigned !== b.isScheduleAssigned) return a.isScheduleAssigned ? -1 : 1;
      if (a.isSchemeMatched !== b.isSchemeMatched) return a.isSchemeMatched ? -1 : 1;
      return a.nama.localeCompare(b.nama);
    });

    // Assign unique sequential nomor_surat to selected rows
    let seqOffset = 0;
    const numberedRows = combinedAsesors.map((row) => {
      if (!row.selected) return row;
      const nomor = generateNextNomorSurat(suratTugasList, today, seqOffset);
      seqOffset += 1;
      return { ...row, nomor_surat: nomor };
    });

    setBatchRows(numberedRows);
    setCreationMode(assignedList.length > 1 ? 'batch' : 'single');
  };

  // Support deep link from JadwalOtomatisView -> Buat Surat Tugas
  useEffect(() => {
    if (preselectedJadwal && isAdminLsp) {
      handleSelectJadwalForSurat(preselectedJadwal);
      onClearPreselectedJadwal?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preselectedJadwal]);

  // If user enters 'buat' menu directly as non-admin, bounce cleanly to 'daftar'
  useEffect(() => {
    if (activeSubTab === 'buat' && !isAdminLsp) {
      onChangeSubTab('daftar');
    }
  }, [activeSubTab, isAdminLsp, onChangeSubTab]);

  // Visible Surat Tugas filtered by role (Admin/Pimpinan see all, Asesor sees only own)
  const roleScopedSuratTugas = useMemo(() => {
    if (isAdminLsp || isPimpinan) {
      return suratTugasList;
    }
    if (isAsesor) {
      const myEmail = normalize(currentUser.email);
      const myName = normalize(currentUser.name);
      const myAsesorId = currentUser.asesorId;
      return suratTugasList.filter(
        (st) =>
          (myAsesorId && st.id_asesor === myAsesorId) ||
          (myEmail && normalize(st.asesorEmail) === myEmail) ||
          (myName && normalize(st.nama_asesor) === myName)
      );
    }
    return [];
  }, [suratTugasList, isAdminLsp, isPimpinan, isAsesor, currentUser]);

  // Filtered list for Daftar Surat Tugas
  const filteredDaftarList = useMemo(() => {
    const q = normalize(searchTerm);
    return roleScopedSuratTugas.filter((st) => {
      if (statusFilter !== 'Semua' && st.status !== statusFilter) return false;
      if (jadwalFilter !== 'Semua' && st.id_jadwal !== jadwalFilter) return false;
      if (!q) return true;
      return (
        normalize(st.nomor_surat).includes(q) ||
        normalize(st.nama_asesor).includes(q) ||
        normalize(st.nomor_registrasi).includes(q) ||
        normalize(st.nama_skema).includes(q) ||
        normalize(st.nama_tuk).includes(q) ||
        normalize(st.kodeJadwal).includes(q)
      );
    });
  }, [roleScopedSuratTugas, searchTerm, statusFilter, jadwalFilter]);

  // Available years for Riwayat Surat Tugas
  const availableYears = useMemo(() => {
    const set = new Set<string>();
    roleScopedSuratTugas.forEach((st) => {
      const y = (st.tanggal_surat || '').slice(0, 4);
      if (/^\d{4}$/.test(y)) set.add(y);
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [roleScopedSuratTugas]);

  // Filtered list for Riwayat Surat Tugas
  const filteredHistoryList = useMemo(() => {
    const q = normalize(searchTerm);
    return roleScopedSuratTugas.filter((st) => {
      if (statusFilter !== 'Semua' && st.status !== statusFilter) return false;
      if (historyYear !== 'Semua' && (st.tanggal_surat || '').slice(0, 4) !== historyYear) {
        return false;
      }
      if (historyMonth !== 'Semua' && (st.tanggal_surat || '').slice(5, 7) !== historyMonth) {
        return false;
      }
      if (!q) return true;
      return (
        normalize(st.nomor_surat).includes(q) ||
        normalize(st.nama_asesor).includes(q) ||
        normalize(st.nama_skema).includes(q) ||
        normalize(st.kodeJadwal).includes(q)
      );
    });
  }, [roleScopedSuratTugas, searchTerm, statusFilter, historyYear, historyMonth]);

  // KPI metrics
  const kpiStats = useMemo(() => {
    const total = roleScopedSuratTugas.length;
    const terbit = roleScopedSuratTugas.filter((s) => s.status === 'Diterbitkan').length;
    const draft = roleScopedSuratTugas.filter((s) => s.status === 'Draft').length;
    const uniqueAsesor = new Set(roleScopedSuratTugas.map((s) => s.id_asesor || s.nama_asesor))
      .size;
    return { total, terbit, draft, uniqueAsesor };
  }, [roleScopedSuratTugas]);

  // Map schedule ID -> existing surat tugas count
  const suratByJadwalMap = useMemo(() => {
    const map = new Map<string, SuratTugasAsesor[]>();
    suratTugasList.forEach((st) => {
      const arr = map.get(st.id_jadwal) || [];
      arr.push(st);
      map.set(st.id_jadwal, arr);
    });
    return map;
  }, [suratTugasList]);

  // Filtered Jadwal list in Buat Surat Tugas
  const filteredJadwals = useMemo(() => {
    const q = normalize(jadwalSearch);
    return jadwalList.filter((j) => {
      const existing = suratByJadwalMap.get(j.id) || [];
      if (jadwalTypeFilter === 'Auto' && !j.autoGenerated) return false;
      if (jadwalTypeFilter === 'BelumAda' && existing.length > 0) return false;
      if (!q) return true;
      return (
        normalize(j.kodeJadwal).includes(q) ||
        normalize(j.namaSkema).includes(q) ||
        normalize(j.asesorName).includes(q) ||
        normalize(j.tuk).includes(q) ||
        normalize(j.namaKegiatan).includes(q)
      );
    });
  }, [jadwalList, jadwalSearch, jadwalTypeFilter, suratByJadwalMap]);

  // Handle switching single asesor on form (auto-fills nomor_registrasi & email)
  const handleSelectSingleAsesor = (asesorId: string) => {
    const matched = asesorList.find((a) => a.id === asesorId);
    if (!matched) {
      setFormState((prev) => ({ ...prev, id_asesor: asesorId }));
      return;
    }
    setFormState((prev) => ({
      ...prev,
      id_asesor: matched.id,
      nama_asesor: matched.nama,
      nomor_registrasi: matched.nomerMet || matched.noReg || '-',
      asesorEmail: (matched.email || '').trim().toLowerCase()
    }));
  };

  // Toggle asesor selection in batch mode & assign unique nomor_surat automatically
  const handleToggleBatchAsesor = (asesorId: string) => {
    setBatchRows((prev) => {
      const target = prev.find((r) => r.asesorId === asesorId);
      if (!target || target.alreadyExists) return prev;

      const nextSelected = !target.selected;
      const usedInBatch = new Set(
        prev
          .filter((r) => r.asesorId !== asesorId && r.selected && r.nomor_surat.trim())
          .map((r) => r.nomor_surat.trim().toLowerCase())
      );

      let newNomor = target.nomor_surat;
      if (nextSelected && !newNomor.trim()) {
        let offset = 0;
        let candidate = generateNextNomorSurat(suratTugasList, formState.tanggal_surat, offset);
        while (usedInBatch.has(candidate.toLowerCase())) {
          offset += 1;
          candidate = generateNextNomorSurat(suratTugasList, formState.tanggal_surat, offset);
        }
        newNomor = candidate;
      }

      return prev.map((r) =>
        r.asesorId === asesorId ? { ...r, selected: nextSelected, nomor_surat: newNomor } : r
      );
    });
  };

  const handleUpdateBatchNomor = (asesorId: string, nomor: string) => {
    setBatchRows((prev) =>
      prev.map((r) => (r.asesorId === asesorId ? { ...r, nomor_surat: nomor } : r))
    );
  };

  // Build single record from formState
  const buildSingleRecord = (targetStatus: SuratTugasStatus): SuratTugasAsesor | null => {
    if (!selectedJadwal) {
      showAlert('warning', 'Jadwal Belum Dipilih', 'Pilih jadwal uji kompetensi terlebih dahulu.');
      return null;
    }
    if (
      !formState.nomor_surat.trim() ||
      !formState.tanggal_surat.trim() ||
      !formState.nama_asesor.trim() ||
      !formState.nama_skema.trim() ||
      !formState.tanggal_asesmen.trim() ||
      !formState.nama_tuk.trim() ||
      !formState.nama_penandatangan.trim() ||
      !formState.jabatan_penandatangan.trim()
    ) {
      showAlert(
        'warning',
        'Data Formulir Belum Lengkap',
        'Lengkapi nomor surat, tanggal penerbitan, nama asesor, skema, tanggal pelaksanaan, TUK, dan penandatangan.'
      );
      return null;
    }

    const safeAsesorId =
      formState.id_asesor || sanitizeSafeId(`ASR_${formState.nama_asesor}`, 'ASR_1');

    if (hasDuplicatePair(selectedJadwal.id, safeAsesorId, editingSuratId)) {
      showAlert(
        'error',
        'Duplikasi Surat Tugas Ditolak',
        `Asesor ${formState.nama_asesor} sudah memiliki Surat Tugas untuk jadwal ${selectedJadwal.kodeJadwal}. Edit atau lihat surat tugas yang sudah ada pada menu Daftar Surat Tugas.`
      );
      return null;
    }

    if (hasDuplicateNomor(formState.nomor_surat, editingSuratId)) {
      showAlert(
        'error',
        'Nomor Surat Sudah Digunakan',
        `Nomor surat "${formState.nomor_surat}" sudah terdaftar di sistem. Gunakan nomor surat yang unik.`
      );
      return null;
    }

    const id_surat_tugas =
      editingSuratId ||
      sanitizeSafeId(
        `ST_${selectedJadwal.kodeJadwal}_${safeAsesorId}_${Date.now().toString(36)}`,
        `ST_${Date.now()}`
      );

    return {
      id_surat_tugas,
      id_jadwal: sanitizeSafeId(selectedJadwal.id, selectedJadwal.id),
      id_asesor: safeAsesorId,
      nomor_surat: formState.nomor_surat.trim(),
      tanggal_surat: formState.tanggal_surat.trim(),
      nama_asesor: formState.nama_asesor.trim(),
      nomor_registrasi: formState.nomor_registrasi.trim() || '-',
      nama_skema: formState.nama_skema.trim(),
      tanggal_asesmen: formState.tanggal_asesmen.trim(),
      waktu_asesmen: formState.waktu_asesmen.trim() || '-',
      nama_tuk: formState.nama_tuk.trim(),
      alamat_tuk: formState.alamat_tuk.trim(),
      dasar_penugasan: formState.dasar_penugasan.trim(),
      uraian_tugas: formState.uraian_tugas.trim() || DEFAULT_URAIAN_TUGAS,
      nama_penandatangan: formState.nama_penandatangan.trim(),
      jabatan_penandatangan: formState.jabatan_penandatangan.trim(),
      status: targetStatus,
      kodeJadwal: selectedJadwal.kodeJadwal,
      jumlahPeserta: getPesertaCount(selectedJadwal),
      asesorEmail: formState.asesorEmail.trim().toLowerCase()
    };
  };

  // Build batch records from batchRows + shared formState fields
  const buildBatchRecords = (targetStatus: SuratTugasStatus): SuratTugasAsesor[] | null => {
    if (!selectedJadwal) {
      showAlert('warning', 'Jadwal Belum Dipilih', 'Pilih jadwal uji kompetensi terlebih dahulu.');
      return null;
    }

    const picked = batchRows.filter((r) => r.selected && !r.alreadyExists);
    if (picked.length === 0) {
      showAlert(
        'warning',
        'Pilih Minimal Satu Asesor',
        'Centang minimal satu asesor yang belum memiliki surat tugas pada jadwal ini.'
      );
      return null;
    }

    if (
      !formState.tanggal_surat.trim() ||
      !formState.nama_skema.trim() ||
      !formState.tanggal_asesmen.trim() ||
      !formState.nama_tuk.trim() ||
      !formState.nama_penandatangan.trim() ||
      !formState.jabatan_penandatangan.trim()
    ) {
      showAlert(
        'warning',
        'Data Umum Surat Belum Lengkap',
        'Pastikan tanggal penerbitan, skema, tanggal pelaksanaan, TUK, dan penandatangan sudah terisi.'
      );
      return null;
    }

    const batchNumbers = new Set<string>();
    for (const row of picked) {
      const nomor = row.nomor_surat.trim();
      if (!nomor) {
        showAlert(
          'warning',
          'Nomor Surat Kosong',
          `Lengkapi nomor surat tugas untuk asesor ${row.nama}.`
        );
        return null;
      }
      if (hasDuplicateNomor(nomor)) {
        showAlert(
          'error',
          'Nomor Surat Sudah Digunakan',
          `Nomor surat "${nomor}" untuk ${row.nama} sudah terdaftar di database.`
        );
        return null;
      }
      const lowerNum = nomor.toLowerCase();
      if (batchNumbers.has(lowerNum)) {
        showAlert(
          'error',
          'Nomor Surat Ganda dalam Batch',
          `Nomor surat "${nomor}" dipakai lebih dari satu asesor dalam daftar ini.`
        );
        return null;
      }
      batchNumbers.add(lowerNum);

      if (hasDuplicatePair(selectedJadwal.id, row.asesorId)) {
        showAlert(
          'error',
          'Duplikasi Surat Tugas Ditolak',
          `Asesor ${row.nama} sudah memiliki surat tugas untuk jadwal ${selectedJadwal.kodeJadwal}.`
        );
        return null;
      }
    }

    const nowStamp = Date.now().toString(36);
    return picked.map((row, idx) => ({
      id_surat_tugas: sanitizeSafeId(
        `ST_${selectedJadwal.kodeJadwal}_${row.asesorId}_${nowStamp}_${idx + 1}`,
        `ST_${Date.now()}_${idx + 1}`
      ),
      id_jadwal: sanitizeSafeId(selectedJadwal.id, selectedJadwal.id),
      id_asesor: sanitizeSafeId(row.asesorId, row.asesorId),
      nomor_surat: row.nomor_surat.trim(),
      tanggal_surat: formState.tanggal_surat.trim(),
      nama_asesor: row.nama,
      nomor_registrasi: row.noReg || '-',
      nama_skema: formState.nama_skema.trim(),
      tanggal_asesmen: formState.tanggal_asesmen.trim(),
      waktu_asesmen: formState.waktu_asesmen.trim() || '-',
      nama_tuk: formState.nama_tuk.trim(),
      alamat_tuk: formState.alamat_tuk.trim(),
      dasar_penugasan: formState.dasar_penugasan.trim(),
      uraian_tugas: formState.uraian_tugas.trim() || DEFAULT_URAIAN_TUGAS,
      nama_penandatangan: formState.nama_penandatangan.trim(),
      jabatan_penandatangan: formState.jabatan_penandatangan.trim(),
      status: targetStatus,
      kodeJadwal: selectedJadwal.kodeJadwal,
      jumlahPeserta: getPesertaCount(selectedJadwal),
      asesorEmail: row.email
    }));
  };

  const handleSaveForm = async (targetStatus: SuratTugasStatus) => {
    if (!isAdminLsp) return;

    if (creationMode === 'batch' && !editingSuratId) {
      const batchItems = buildBatchRecords(targetStatus);
      if (!batchItems) return;
      setSaving(true);
      try {
        await onSaveBatchSuratTugas(batchItems);
        setLastSavedBatch(batchItems);
        setSelectedJadwal(null);
        showAlert(
          'success',
          targetStatus === 'Diterbitkan'
            ? `${batchItems.length} Surat Tugas Diterbitkan`
            : `${batchItems.length} Draft Surat Tugas Disimpan`,
          `Berhasil menyimpan ${batchItems.length} surat tugas asesor untuk jadwal ${batchItems[0].kodeJadwal}. Anda dapat langsung mencetak atau mengunduh PDF gabungan.`
        );
      } catch (err) {
        showAlert(
          'error',
          'Gagal Menyimpan Batch Surat Tugas',
          err instanceof Error ? err.message : 'Periksa izin akses Firestore Anda.'
        );
      } finally {
        setSaving(false);
      }
      return;
    }

    const record = buildSingleRecord(targetStatus);
    if (!record) return;
    setSaving(true);
    try {
      await onSaveSuratTugas(record);
      setLastSavedBatch([record]);
      setEditingSuratId(null);
      setSelectedJadwal(null);
      showAlert(
        'success',
        targetStatus === 'Diterbitkan'
          ? 'Surat Tugas Berhasil Diterbitkan'
          : 'Draft Surat Tugas Disimpan',
        `Surat Tugas Nomor ${record.nomor_surat} untuk ${record.nama_asesor} telah disimpan ke database.`
      );
    } catch (err) {
      showAlert(
        'error',
        'Gagal Menyimpan Surat Tugas',
        err instanceof Error ? err.message : 'Periksa izin akses Firestore Anda.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handlePreviewForm = () => {
    if (creationMode === 'batch' && !editingSuratId) {
      const items = buildBatchRecords('Draft');
      if (items) {
        setPreviewItems(items);
        setPreviewOpen(true);
      }
      return;
    }
    const single = buildSingleRecord('Draft');
    if (single) {
      setPreviewItems([single]);
      setPreviewOpen(true);
    }
  };

  const handleOpenEditDraft = (st: SuratTugasAsesor) => {
    if (!isAdminLsp) return;
    const matchedJadwal: JadwalUji = jadwalList.find((j) => j.id === st.id_jadwal) || {
      id: st.id_jadwal,
      kodeJadwal: st.kodeJadwal || st.id_jadwal,
      namaKegiatan: `Uji Kompetensi ${st.nama_skema}`,
      namaSkema: st.nama_skema,
      tuk: st.nama_tuk,
      tanggalUji: st.tanggal_asesmen,
      kuota: st.jumlahPeserta || 20,
      terdaftar: st.jumlahPeserta || 0,
      asesorName: st.nama_asesor,
      status: 'Buka'
    };

    setSelectedJadwal(matchedJadwal);
    setEditingSuratId(st.id_surat_tugas);
    setCreationMode('single');
    setLastSavedBatch([]);
    setFormState({
      id_asesor: st.id_asesor,
      nomor_surat: st.nomor_surat,
      tanggal_surat: st.tanggal_surat,
      nama_asesor: st.nama_asesor,
      nomor_registrasi: st.nomor_registrasi,
      asesorEmail: st.asesorEmail || '',
      nama_skema: st.nama_skema,
      tanggal_asesmen: st.tanggal_asesmen,
      waktu_asesmen: st.waktu_asesmen,
      nama_tuk: st.nama_tuk,
      alamat_tuk: st.alamat_tuk,
      dasar_penugasan: st.dasar_penugasan,
      uraian_tugas: st.uraian_tugas || DEFAULT_URAIAN_TUGAS,
      nama_penandatangan: st.nama_penandatangan,
      jabatan_penandatangan: st.jabatan_penandatangan
    });
    onChangeSubTab('buat');
  };

  const handlePublishDraft = async (st: SuratTugasAsesor) => {
    if (!isAdminLsp) return;
    setSaving(true);
    try {
      await onSaveSuratTugas({
        ...st,
        status: 'Diterbitkan'
      });
      showAlert(
        'success',
        'Surat Tugas Diterbitkan',
        `Nomor ${st.nomor_surat} (${st.nama_asesor}) kini berstatus Diterbitkan dan dapat diunduh Asesor.`
      );
    } catch (err) {
      showAlert(
        'error',
        'Gagal Menerbitkan Surat Tugas',
        err instanceof Error ? err.message : 'Terjadi kesalahan saat menerbitkan surat.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await onDeleteSuratTugas(deleteTarget.id_surat_tugas);
      setSelectedIds((prev) => prev.filter((id) => id !== deleteTarget.id_surat_tugas));
      setDeleteTarget(null);
      showAlert('success', 'Surat Tugas Dihapus', 'Data surat tugas berhasil dihapus dari database.');
    } catch (err) {
      showAlert(
        'error',
        'Gagal Menghapus',
        err instanceof Error ? err.message : 'Hanya Administrator yang dapat menghapus surat tugas.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleRowSelection = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleToggleAllRows = (rows: SuratTugasAsesor[]) => {
    const rowIds = rows.map((r) => r.id_surat_tugas);
    const allSelected = rowIds.length > 0 && rowIds.every((id) => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !rowIds.includes(id)));
    } else {
      setSelectedIds(Array.from(new Set([...selectedIds, ...rowIds])));
    }
  };

  const selectedVisibleRows = (rows: SuratTugasAsesor[]) =>
    rows.filter((r) => selectedIds.includes(r.id_surat_tugas));

  const renderTableSection = (rows: SuratTugasAsesor[], isHistoryMode: boolean) => {
    const checkedRows = selectedVisibleRows(rows);
    const allChecked = rows.length > 0 && rows.every((r) => selectedIds.includes(r.id_surat_tugas));

    return (
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
        {/* Filter & Batch Toolbar */}
        <div className="p-4 sm:p-5 border-b border-gray-100 space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative flex-1 min-w-[220px] max-w-sm">
                <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Cari nomor surat, asesor, skema, TUK..."
                  className="w-full pl-9 pr-3 py-2 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:border-[#0D6EFD] focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-1.5 bg-gray-50 px-2.5 py-1.5 rounded-xl border border-gray-200 text-xs">
                <Filter className="w-3.5 h-3.5 text-gray-400" />
                <select
                  aria-label="Filter Status Surat Tugas"
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(e.target.value as 'Semua' | SuratTugasStatus)
                  }
                  className="bg-transparent font-semibold text-gray-700 focus:outline-none cursor-pointer"
                >
                  <option value="Semua">Semua Status</option>
                  <option value="Diterbitkan">Diterbitkan</option>
                  <option value="Draft">Draft</option>
                </select>
              </div>

              {!isHistoryMode ? (
                <select
                  aria-label="Filter Jadwal Uji"
                  value={jadwalFilter}
                  onChange={(e) => setJadwalFilter(e.target.value)}
                  className="px-3 py-2 text-xs font-semibold text-gray-700 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none"
                >
                  <option value="Semua">Semua Jadwal</option>
                  {jadwalList.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.kodeJadwal} — {j.namaSkema}
                    </option>
                  ))}
                </select>
              ) : (
                <>
                  <select
                    aria-label="Filter Tahun Arsip"
                    value={historyYear}
                    onChange={(e) => setHistoryYear(e.target.value)}
                    className="px-3 py-2 text-xs font-semibold text-gray-700 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none"
                  >
                    <option value="Semua">Semua Tahun</option>
                    {availableYears.map((yr) => (
                      <option key={yr} value={yr}>
                        Tahun {yr}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Filter Bulan Arsip"
                    value={historyMonth}
                    onChange={(e) => setHistoryMonth(e.target.value)}
                    className="px-3 py-2 text-xs font-semibold text-gray-700 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none"
                  >
                    <option value="Semua">Semua Bulan</option>
                    <option value="01">Januari</option>
                    <option value="02">Februari</option>
                    <option value="03">Maret</option>
                    <option value="04">April</option>
                    <option value="05">Mei</option>
                    <option value="06">Juni</option>
                    <option value="07">Juli</option>
                    <option value="08">Agustus</option>
                    <option value="09">September</option>
                    <option value="10">Oktober</option>
                    <option value="11">November</option>
                    <option value="12">Desember</option>
                  </select>
                </>
              )}
            </div>

            {/* Batch Print / Download CTA */}
            <div className="flex flex-wrap items-center gap-2">
              {checkedRows.length > 0 ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewItems(checkedRows);
                      setPreviewOpen(true);
                    }}
                    className="px-3.5 py-2 bg-slate-800 hover:bg-slate-900 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-sm"
                  >
                    <Printer className="w-3.5 h-3.5" /> Cetak Terpilih ({checkedRows.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => void downloadSuratTugasPdf(checkedRows, lspProfile)}
                    className="px-3.5 py-2 bg-[#0D6EFD] hover:bg-blue-700 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-sm"
                  >
                    <Download className="w-3.5 h-3.5" /> Unduh PDF Gabungan ({checkedRows.length})
                  </button>
                </>
              ) : (
                rows.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewItems(rows);
                      setPreviewOpen(true);
                    }}
                    className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold rounded-xl text-xs flex items-center gap-1.5 border border-slate-200"
                  >
                    <Printer className="w-3.5 h-3.5" /> Cetak Semua ({rows.length})
                  </button>
                )
              )}
            </div>
          </div>
        </div>

        {/* Data Table */}
        {rows.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center">
              <FileText className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-bold text-gray-900">
                {isAsesor
                  ? 'Belum Ada Surat Tugas untuk Anda'
                  : 'Belum Ada Surat Tugas Asesor'}
              </p>
              <p className="text-xs text-gray-500 max-w-md mx-auto">
                {isAdminLsp
                  ? 'Pilih jadwal uji kompetensi pada menu Buat Surat Tugas untuk menerbitkan surat tugas resmi secara otomatis.'
                  : 'Surat tugas yang diterbitkan oleh Admin LSP akan muncul di halaman ini.'}
              </p>
            </div>
            {isAdminLsp && (
              <button
                type="button"
                onClick={() => onChangeSubTab('buat')}
                className="px-4 py-2 bg-[#0D6EFD] hover:bg-blue-700 text-white font-bold rounded-xl text-xs inline-flex items-center gap-1.5 shadow-sm"
              >
                <FilePlus2 className="w-4 h-4" /> Buat Surat Tugas Pertama
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-gray-200 text-[11px] font-bold text-gray-600 uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-4 w-10">
                    <button
                      type="button"
                      onClick={() => handleToggleAllRows(rows)}
                      className="text-gray-500 hover:text-[#0D6EFD]"
                      title="Pilih Semua"
                    >
                      {allChecked ? (
                        <CheckSquare className="w-4 h-4 text-[#0D6EFD]" />
                      ) : (
                        <Square className="w-4 h-4" />
                      )}
                    </button>
                  </th>
                  <th className="py-3 px-4">Nomor &amp; Tanggal Surat</th>
                  <th className="py-3 px-4">Asesor Kompetensi</th>
                  <th className="py-3 px-4">Jadwal &amp; Skema Sertifikasi</th>
                  <th className="py-3 px-4">Pelaksanaan &amp; TUK</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {rows.map((st) => {
                  const checked = selectedIds.includes(st.id_surat_tugas);
                  return (
                    <tr key={st.id_surat_tugas} className="hover:bg-blue-50/30 transition-colors">
                      <td className="py-3.5 px-4 align-top">
                        <button
                          type="button"
                          onClick={() => handleToggleRowSelection(st.id_surat_tugas)}
                          className="text-gray-400 hover:text-[#0D6EFD] mt-0.5"
                          title="Pilih Surat Tugas"
                        >
                          {checked ? (
                            <CheckSquare className="w-4 h-4 text-[#0D6EFD]" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                        </button>
                      </td>
                      <td className="py-3.5 px-4 align-top">
                        <p className="font-bold text-gray-900 font-mono text-[11px]">
                          {st.nomor_surat}
                        </p>
                        <p className="text-[11px] text-gray-500 mt-0.5">
                          Terbit: {formatIndonesianDate(st.tanggal_surat)}
                        </p>
                        {isHistoryMode && st.updated_at && (
                          <p className="text-[10px] text-gray-400 mt-0.5 tabular-nums">
                            Diperbarui: {st.updated_at.slice(0, 10)}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 align-top">
                        <p className="font-bold text-gray-900">{st.nama_asesor}</p>
                        <p className="text-[11px] text-gray-500 font-mono mt-0.5">
                          {st.nomor_registrasi || '-'}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 align-top">
                        <div className="flex items-center gap-1.5">
                          {st.kodeJadwal && (
                            <span className="px-2 py-0.5 bg-blue-50 text-[#0D6EFD] border border-blue-200 rounded font-bold text-[10px] font-mono">
                              {st.kodeJadwal}
                            </span>
                          )}
                          {typeof st.jumlahPeserta === 'number' && st.jumlahPeserta > 0 && (
                            <span className="text-[10px] font-semibold text-gray-500 tabular-nums">
                              {st.jumlahPeserta} Asesi
                            </span>
                          )}
                        </div>
                        <p className="font-semibold text-gray-800 mt-1 max-w-xs">
                          {st.nama_skema}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 align-top">
                        <p className="font-semibold text-gray-800">
                          {formatIndonesianDate(st.tanggal_asesmen, true)}
                        </p>
                        <p className="text-[11px] text-gray-500 tabular-nums">
                          {st.waktu_asesmen || '-'}
                        </p>
                        <p className="text-[11px] text-gray-600 mt-0.5 font-medium">
                          {st.nama_tuk}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 align-top">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                            st.status === 'Diterbitkan'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}
                        >
                          {st.status === 'Diterbitkan' ? (
                            <CheckCircle2 className="w-3 h-3" />
                          ) : (
                            <Clock className="w-3 h-3" />
                          )}
                          {st.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 align-top text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setPreviewItems([st]);
                              setPreviewOpen(true);
                            }}
                            className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-lg text-[11px] inline-flex items-center gap-1"
                            title={isHistoryMode ? 'Preview & Cetak Ulang' : 'Preview Surat'}
                          >
                            <Eye className="w-3.5 h-3.5" />
                            {isHistoryMode ? 'Cetak Ulang' : 'Preview'}
                          </button>

                          <button
                            type="button"
                            onClick={() => void downloadSuratTugasPdf(st, lspProfile)}
                            className="px-2.5 py-1.5 bg-blue-50 hover:bg-blue-100 text-[#0D6EFD] font-bold rounded-lg text-[11px] inline-flex items-center gap-1"
                            title="Unduh PDF Resmi A4"
                          >
                            <Download className="w-3.5 h-3.5" /> PDF
                          </button>

                          {isAdminLsp && st.status === 'Draft' && (
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => void handlePublishDraft(st)}
                              className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-[11px] inline-flex items-center gap-1"
                              title="Terbitkan Surat Tugas"
                            >
                              <Send className="w-3 h-3" /> Terbitkan
                            </button>
                          )}

                          {isAdminLsp && !isHistoryMode && (
                            <button
                              type="button"
                              onClick={() => handleOpenEditDraft(st)}
                              className="p-1.5 text-gray-500 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-colors"
                              title="Edit Surat Tugas"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {isAdminLsp && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(st)}
                              className="p-1.5 text-gray-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                              title="Hapus Surat Tugas"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Header Banner */}
      <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold text-[#0D6EFD] bg-blue-50 px-2.5 py-1 rounded border border-blue-100 inline-flex items-center gap-1">
              <FileCheck2 className="w-3.5 h-3.5" /> Modul Surat Tugas Asesor
            </span>
            <span className="text-[11px] font-semibold text-gray-500">
              LSP P1 Universitas Indraprasta PGRI
            </span>
          </div>
          <h2 className="text-xl font-extrabold text-gray-900">
            {activeSubTab === 'buat'
              ? editingSuratId
                ? 'Edit Formulir Surat Tugas Asesor'
                : 'Buat Surat Tugas Asesor dari Jadwal Uji'
              : activeSubTab === 'riwayat'
                ? 'Riwayat & Arsip Surat Tugas Asesor'
                : 'Daftar Surat Tugas Asesor'}
          </h2>
          <p className="text-xs text-gray-500">
            {isAsesor
              ? 'Lihat dan unduh surat tugas resmi yang diterbitkan untuk penugasan Anda sebagai Asesor Kompetensi.'
              : isPimpinan
                ? 'Mode pemeriksaan Pimpinan: pantau, periksa, dan unduh arsip surat tugas asesor yang telah dibuat.'
                : 'Terhubung otomatis dengan Generate Jadwal, Master Asesor, dan Master TUK untuk penerbitan surat tugas resmi format A4.'}
          </p>
        </div>

        {/* Submenu Switcher */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onChangeSubTab('daftar')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-colors whitespace-nowrap ${
              activeSubTab === 'daftar'
                ? 'bg-[#0D6EFD] text-white border-[#0D6EFD] shadow-sm'
                : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
            }`}
          >
            <FileText className="w-3.5 h-3.5" /> Daftar Surat Tugas
          </button>

          {isAdminLsp && (
            <button
              type="button"
              onClick={() => onChangeSubTab('buat')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-colors whitespace-nowrap ${
                activeSubTab === 'buat'
                  ? 'bg-[#0D6EFD] text-white border-[#0D6EFD] shadow-sm'
                  : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
              }`}
            >
              <FilePlus2 className="w-3.5 h-3.5" /> Buat Surat Tugas
            </button>
          )}

          <button
            type="button"
            onClick={() => onChangeSubTab('riwayat')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-colors whitespace-nowrap ${
              activeSubTab === 'riwayat'
                ? 'bg-[#0D6EFD] text-white border-[#0D6EFD] shadow-sm'
                : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
            }`}
          >
            <Archive className="w-3.5 h-3.5" /> Riwayat Surat Tugas
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-sm">
          <p className="text-[11px] font-semibold text-gray-500">Total Surat Tugas</p>
          <p className="text-2xl font-extrabold text-gray-900 mt-1 tabular-nums">
            {kpiStats.total}
          </p>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-sm">
          <p className="text-[11px] font-semibold text-gray-500">Status Diterbitkan</p>
          <p className="text-2xl font-extrabold text-emerald-600 mt-1 tabular-nums">
            {kpiStats.terbit}
          </p>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-sm">
          <p className="text-[11px] font-semibold text-gray-500">Status Draft</p>
          <p className="text-2xl font-extrabold text-amber-600 mt-1 tabular-nums">
            {kpiStats.draft}
          </p>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-sm">
          <p className="text-[11px] font-semibold text-gray-500">Asesor Ditugaskan</p>
          <p className="text-2xl font-extrabold text-[#0D6EFD] mt-1 tabular-nums">
            {kpiStats.uniqueAsesor}
          </p>
        </div>
      </div>

      {/* TAB 1: DAFTAR SURAT TUGAS */}
      {activeSubTab === 'daftar' && renderTableSection(filteredDaftarList, false)}

      {/* TAB 3: RIWAYAT SURAT TUGAS */}
      {activeSubTab === 'riwayat' && renderTableSection(filteredHistoryList, true)}

      {/* TAB 2: BUAT SURAT TUGAS (ADMIN ONLY) */}
      {activeSubTab === 'buat' && isAdminLsp && (
        <div className="space-y-6">
          {/* Quick batch result banner */}
          {lastSavedBatch.length > 0 && !selectedJadwal && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <div className="text-xs">
                  <p className="font-bold text-emerald-900">
                    {lastSavedBatch.length} Surat Tugas Siap Dicetak / Diunduh
                  </p>
                  <p className="text-emerald-700">
                    {lastSavedBatch.map((b) => `${b.nama_asesor} (${b.nomor_surat})`).join(' • ')}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setPreviewItems(lastSavedBatch);
                    setPreviewOpen(true);
                  }}
                  className="px-3.5 py-2 bg-slate-800 hover:bg-slate-900 text-white font-bold rounded-xl text-xs flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" /> Preview &amp; Cetak ({lastSavedBatch.length})
                </button>
                <button
                  type="button"
                  onClick={() => void downloadSuratTugasPdf(lastSavedBatch, lspProfile)}
                  className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" /> Unduh PDF A4
                </button>
              </div>
            </div>
          )}

          {/* STEP 1: PILIH JADWAL DARI GENERATE JADWAL */}
          {!selectedJadwal ? (
            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
              <div className="p-5 border-b border-gray-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-[#0D6EFD]" />
                    Pilih Jadwal Uji Kompetensi (Terintegrasi Generate Jadwal)
                  </h3>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Klik tombol <strong>Buat Surat Tugas</strong> pada jadwal untuk mengisi data asesor, skema, waktu, dan alamat TUK secara otomatis.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative min-w-[220px]">
                    <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={jadwalSearch}
                      onChange={(e) => setJadwalSearch(e.target.value)}
                      placeholder="Cari kode jadwal, skema, asesor..."
                      className="w-full pl-8 pr-3 py-1.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:border-[#0D6EFD] focus:outline-none"
                    />
                  </div>
                  <select
                    aria-label="Filter Jenis Jadwal"
                    value={jadwalTypeFilter}
                    onChange={(e) =>
                      setJadwalTypeFilter(e.target.value as 'Semua' | 'Auto' | 'BelumAda')
                    }
                    className="px-3 py-1.5 text-xs font-semibold text-gray-700 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none"
                  >
                    <option value="Semua">Semua Jadwal ({jadwalList.length})</option>
                    <option value="Auto">Hasil Generate Otomatis</option>
                    <option value="BelumAda">Belum Ada Surat Tugas</option>
                  </select>
                </div>
              </div>

              {filteredJadwals.length === 0 ? (
                <div className="p-10 text-center text-xs text-gray-500">
                  Tidak ada jadwal uji kompetensi yang cocok. Buat atau generate jadwal terlebih dahulu pada menu <strong>Jadwal Uji Kompetensi</strong>.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-gray-200 text-[11px] font-bold text-gray-600 uppercase tracking-wider">
                      <tr>
                        <th className="py-3 px-4">Kode &amp; Skema Sertifikasi</th>
                        <th className="py-3 px-4">Tanggal &amp; Waktu</th>
                        <th className="py-3 px-4">TUK &amp; Alamat</th>
                        <th className="py-3 px-4">Asesor Ditugaskan</th>
                        <th className="py-3 px-4 text-center">Peserta</th>
                        <th className="py-3 px-4 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {filteredJadwals.map((j) => {
                        const assigned = getAssignedAsesorsForJadwal(j);
                        const existingLetters = suratByJadwalMap.get(j.id) || [];
                        const pesertaCount = getPesertaCount(j);
                        const tukAlamat = resolveTukAddress(j.tuk);

                        return (
                          <tr key={j.id} className="hover:bg-blue-50/30 transition-colors">
                            <td className="py-3.5 px-4 align-top">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="px-2 py-0.5 rounded bg-blue-50 text-[#0D6EFD] border border-blue-200 font-bold font-mono text-[11px]">
                                  {j.kodeJadwal}
                                </span>
                                {j.autoGenerated && (
                                  <span className="px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 border border-purple-200 font-bold text-[10px] inline-flex items-center gap-1">
                                    <Sparkles className="w-2.5 h-2.5" /> Auto
                                  </span>
                                )}
                              </div>
                              <p className="font-bold text-gray-900 mt-1 max-w-xs">{j.namaSkema}</p>
                              {existingLetters.length > 0 && (
                                <p className="text-[11px] text-emerald-700 font-semibold mt-1">
                                  {existingLetters.length} Surat Tugas sudah dibuat
                                </p>
                              )}
                            </td>
                            <td className="py-3.5 px-4 align-top">
                              <p className="font-semibold text-gray-900">
                                {formatIndonesianDate(j.tanggalUji, true)}
                              </p>
                              <p className="text-[11px] text-gray-500 tabular-nums mt-0.5">
                                {j.waktuMulai || '08:00'} - {j.waktuSelesai || '16:00'} WIB
                              </p>
                            </td>
                            <td className="py-3.5 px-4 align-top max-w-xs">
                              <p className="font-semibold text-gray-800 flex items-center gap-1">
                                <Building2 className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                                {j.tuk}
                              </p>
                              <p className="text-[11px] text-gray-500 mt-0.5 line-clamp-2 flex items-start gap-1">
                                <MapPin className="w-3 h-3 text-gray-400 shrink-0 mt-0.5" />
                                <span>{tukAlamat}</span>
                              </p>
                            </td>
                            <td className="py-3.5 px-4 align-top">
                              <div className="space-y-1">
                                {assigned.map((a) => (
                                  <div key={a.id} className="text-gray-800">
                                    <p className="font-semibold">{a.nama}</p>
                                    {a.noReg && a.noReg !== '-' && (
                                      <p className="text-[10px] text-gray-500 font-mono">
                                        {a.noReg}
                                      </p>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </td>
                            <td className="py-3.5 px-4 align-top text-center">
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 font-bold tabular-nums text-[11px]">
                                <Users className="w-3.5 h-3.5 text-slate-500" />
                                {pesertaCount}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 align-top text-right">
                              <button
                                type="button"
                                onClick={() => handleSelectJadwalForSurat(j)}
                                className="px-3.5 py-2 bg-[#0D6EFD] hover:bg-blue-700 text-white font-bold rounded-xl text-xs inline-flex items-center gap-1.5 shadow-sm whitespace-nowrap"
                              >
                                <FilePlus2 className="w-3.5 h-3.5" /> Buat Surat Tugas
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : (
            /* STEP 2: FORMULIR SURAT TUGAS (13 FIELDS + MULTI-ASESOR BATCH MODE) */
            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 space-y-6">
              {/* Selected schedule summary bar */}
              <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="space-y-0.5 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-[#0D6EFD] text-white font-bold font-mono text-[10px]">
                      {selectedJadwal.kodeJadwal}
                    </span>
                    <span className="font-bold text-blue-950">{selectedJadwal.namaSkema}</span>
                  </div>
                  <p className="text-blue-800">
                    {formatIndonesianDate(selectedJadwal.tanggalUji, true)} •{' '}
                    {selectedJadwal.waktuMulai || '08:00'} - {selectedJadwal.waktuSelesai || '16:00'} WIB •{' '}
                    {selectedJadwal.tuk} ({getPesertaCount(selectedJadwal)} Peserta)
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {!editingSuratId && (
                    <div className="inline-flex rounded-xl bg-white border border-blue-200 p-0.5 text-[11px] font-bold">
                      <button
                        type="button"
                        onClick={() => setCreationMode('single')}
                        className={`px-3 py-1.5 rounded-lg transition-colors ${
                          creationMode === 'single'
                            ? 'bg-[#0D6EFD] text-white'
                            : 'text-gray-600 hover:text-gray-900'
                        }`}
                      >
                        Satu Asesor
                      </button>
                      <button
                        type="button"
                        onClick={() => setCreationMode('batch')}
                        className={`px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1 ${
                          creationMode === 'batch'
                            ? 'bg-[#0D6EFD] text-white'
                            : 'text-gray-600 hover:text-gray-900'
                        }`}
                      >
                        <Users className="w-3 h-3" /> Banyak Asesor (Batch)
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedJadwal(null);
                      setEditingSuratId(null);
                    }}
                    className="px-3 py-1.5 bg-white hover:bg-gray-100 text-gray-700 font-semibold rounded-xl border border-gray-300 text-xs"
                  >
                    Ganti Jadwal
                  </button>
                </div>
              </div>

              {/* Multi-Asesor Selector Table (Section G) */}
              {creationMode === 'batch' && !editingSuratId ? (
                <div className="border border-gray-200 rounded-xl overflow-hidden">
                  <div className="bg-slate-50 px-4 py-3 border-b border-gray-200 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-bold text-gray-900 flex items-center gap-1.5">
                        <UserCheck className="w-4 h-4 text-[#0D6EFD]" />
                        Penugasan Multi-Asesor (1 Surat Tugas Unik per Asesor)
                      </h4>
                      <p className="text-[11px] text-gray-500">
                        Asesor yang terjadwal otomatis tercentang. Anda dapat memilih beberapa asesor sekaligus; nomor surat dibuat unik secara otomatis dan dapat diedit.
                      </p>
                    </div>
                    <span className="text-xs font-bold text-[#0D6EFD] tabular-nums">
                      {batchRows.filter((r) => r.selected && !r.alreadyExists).length} Asesor Dipilih
                    </span>
                  </div>
                  <div className="max-h-72 overflow-y-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-white border-b border-gray-200 text-[11px] font-bold text-gray-500 sticky top-0">
                        <tr>
                          <th className="py-2.5 px-4 w-10">Pilih</th>
                          <th className="py-2.5 px-4">Nama Asesor</th>
                          <th className="py-2.5 px-4">No. Registrasi (MET)</th>
                          <th className="py-2.5 px-4">Keterangan Jadwal</th>
                          <th className="py-2.5 px-4">Nomor Surat Tugas (Unik)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {batchRows.map((row) => (
                          <tr
                            key={row.asesorId}
                            className={
                              row.alreadyExists
                                ? 'bg-gray-50 opacity-70'
                                : row.selected
                                  ? 'bg-blue-50/30'
                                  : 'bg-white'
                            }
                          >
                            <td className="py-2.5 px-4">
                              <input
                                type="checkbox"
                                disabled={row.alreadyExists}
                                checked={row.selected}
                                onChange={() => handleToggleBatchAsesor(row.asesorId)}
                                className="w-4 h-4 accent-[#0D6EFD] cursor-pointer disabled:cursor-not-allowed"
                              />
                            </td>
                            <td className="py-2.5 px-4 font-bold text-gray-900">{row.nama}</td>
                            <td className="py-2.5 px-4 font-mono text-[11px] text-gray-600">
                              {row.noReg || '-'}
                            </td>
                            <td className="py-2.5 px-4">
                              {row.alreadyExists ? (
                                <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                                  Sudah Dibuat di Jadwal Ini
                                </span>
                              ) : row.isScheduleAssigned ? (
                                <span className="px-2 py-0.5 rounded bg-blue-50 text-[#0D6EFD] border border-blue-200 text-[10px] font-bold">
                                  Asesor Jadwal
                                </span>
                              ) : row.isSchemeMatched ? (
                                <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-semibold">
                                  Sesuai Skema
                                </span>
                              ) : (
                                <span className="text-[10px] text-gray-400">Asesor Terdaftar</span>
                              )}
                            </td>
                            <td className="py-2.5 px-4">
                              {row.selected && !row.alreadyExists ? (
                                <input
                                  type="text"
                                  value={row.nomor_surat}
                                  onChange={(e) =>
                                    handleUpdateBatchNomor(row.asesorId, e.target.value)
                                  }
                                  className="w-full min-w-[220px] px-2.5 py-1.5 bg-white border border-gray-300 rounded-lg font-mono text-[11px] focus:border-[#0D6EFD] focus:outline-none"
                                />
                              ) : (
                                <span className="text-[11px] text-gray-400">—</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : (
                /* Single Asesor Section */
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div>
                    <label className="block font-bold text-gray-700 mb-1">
                      1. Nomor Surat Tugas (Otomatis &amp; Dapat Diedit) *
                    </label>
                    <input
                      type="text"
                      value={formState.nomor_surat}
                      onChange={(e) =>
                        setFormState((prev) => ({ ...prev, nomor_surat: e.target.value }))
                      }
                      className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl font-mono font-semibold focus:bg-white focus:border-[#0D6EFD] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">
                      2. Tanggal Penerbitan Surat *
                    </label>
                    <input
                      type="date"
                      value={formState.tanggal_surat}
                      onChange={(e) =>
                        setFormState((prev) => ({ ...prev, tanggal_surat: e.target.value }))
                      }
                      className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl focus:bg-white focus:border-[#0D6EFD] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">
                      3. Nama Asesor (Otomatis dari Jadwal) *
                    </label>
                    {asesorList.length > 0 && !editingSuratId ? (
                      <select
                        value={formState.id_asesor}
                        onChange={(e) => handleSelectSingleAsesor(e.target.value)}
                        className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl font-semibold focus:bg-white focus:border-[#0D6EFD] focus:outline-none"
                      >
                        {!asesorList.some((a) => a.id === formState.id_asesor) &&
                          formState.nama_asesor && (
                            <option value={formState.id_asesor}>{formState.nama_asesor}</option>
                          )}
                        {asesorList.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.nama} ({a.nomerMet || a.noReg})
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        value={formState.nama_asesor}
                        onChange={(e) =>
                          setFormState((prev) => ({ ...prev, nama_asesor: e.target.value }))
                        }
                        className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl font-semibold focus:bg-white focus:border-[#0D6EFD] focus:outline-none"
                      />
                    )}
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">
                      4. Nomor Registrasi Asesor (MET)
                    </label>
                    <input
                      type="text"
                      value={formState.nomor_registrasi}
                      onChange={(e) =>
                        setFormState((prev) => ({ ...prev, nomor_registrasi: e.target.value }))
                      }
                      placeholder="MET.000.XXXXXX 20XX"
                      className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl font-mono focus:bg-white focus:border-[#0D6EFD] focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {/* Shared Fields (Tanggal Terbit in batch mode + Fields 5 to 13) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                {creationMode === 'batch' && !editingSuratId && (
                  <div className="md:col-span-2 max-w-xs">
                    <label className="block font-bold text-gray-700 mb-1">
                      Tanggal Penerbitan Surat *
                    </label>
                    <input
                      type="date"
                      value={formState.tanggal_surat}
                      onChange={(e) =>
                        setFormState((prev) => ({ ...prev, tanggal_surat: e.target.value }))
                      }
                      className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl focus:bg-white focus:border-[#0D6EFD] focus:outline-none"
                    />
                  </div>
                )}

                <div className="md:col-span-2">
                  <label className="block font-bold text-gray-700 mb-1">
                    5. Skema Sertifikasi *
                  </label>
                  <input
                    type="text"
                    value={formState.nama_skema}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, nama_skema: e.target.value }))
                    }
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl font-semibold focus:bg-white focus:border-[#0D6EFD] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    6. Hari dan Tanggal Pelaksanaan *
                  </label>
                  <input
                    type="date"
                    value={formState.tanggal_asesmen}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, tanggal_asesmen: e.target.value }))
                    }
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl focus:bg-white focus:border-[#0D6EFD] focus:outline-none"
                  />
                  <p className="text-[11px] text-gray-500 mt-1">
                    Format di surat: <strong>{formatIndonesianDate(formState.tanggal_asesmen, true)}</strong>
                  </p>
                </div>

                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    7. Waktu Pelaksanaan *
                  </label>
                  <input
                    type="text"
                    value={formState.waktu_asesmen}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, waktu_asesmen: e.target.value }))
                    }
                    placeholder="08:00 - 16:00 WIB"
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl tabular-nums focus:bg-white focus:border-[#0D6EFD] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    8. Tempat Pelaksanaan (Nama TUK) *
                  </label>
                  <input
                    type="text"
                    value={formState.nama_tuk}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, nama_tuk: e.target.value }))
                    }
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl focus:bg-white focus:border-[#0D6EFD] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-gray-700 mb-1">9. Alamat TUK</label>
                  <input
                    type="text"
                    value={formState.alamat_tuk}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, alamat_tuk: e.target.value }))
                    }
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl focus:bg-white focus:border-[#0D6EFD] focus:outline-none"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block font-bold text-gray-700 mb-1">10. Dasar Penugasan</label>
                  <textarea
                    rows={2}
                    value={formState.dasar_penugasan}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, dasar_penugasan: e.target.value }))
                    }
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl focus:bg-white focus:border-[#0D6EFD] focus:outline-none"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block font-bold text-gray-700 mb-1">
                    11. Uraian Tugas Asesor
                  </label>
                  <textarea
                    rows={5}
                    value={formState.uraian_tugas}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, uraian_tugas: e.target.value }))
                    }
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl leading-relaxed focus:bg-white focus:border-[#0D6EFD] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    12. Nama Penandatangan *
                  </label>
                  <input
                    type="text"
                    value={formState.nama_penandatangan}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, nama_penandatangan: e.target.value }))
                    }
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl font-bold focus:bg-white focus:border-[#0D6EFD] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    13. Jabatan Penandatangan *
                  </label>
                  <input
                    type="text"
                    value={formState.jabatan_penandatangan}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, jabatan_penandatangan: e.target.value }))
                    }
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl focus:bg-white focus:border-[#0D6EFD] focus:outline-none"
                  />
                </div>
              </div>

              {/* Form Footer Actions */}
              <div className="pt-4 border-t border-gray-100 flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={handlePreviewForm}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold rounded-xl text-xs inline-flex items-center gap-1.5 border border-slate-200"
                >
                  <Eye className="w-4 h-4" /> Preview Surat Resmi (A4)
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSaveForm('Draft')}
                    className="px-4 py-2.5 bg-amber-50 hover:bg-amber-100 text-amber-800 font-bold rounded-xl text-xs border border-amber-200 inline-flex items-center gap-1.5 disabled:opacity-60"
                  >
                    {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Simpan sebagai Draft
                  </button>

                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSaveForm('Diterbitkan')}
                    className="px-5 py-2.5 bg-[#0D6EFD] hover:bg-blue-700 text-white font-bold rounded-xl text-xs shadow-md inline-flex items-center gap-1.5 disabled:opacity-60"
                  >
                    {saving ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Award className="w-4 h-4" />
                    )}
                    {editingSuratId ? 'Simpan & Terbitkan Surat' : 'Terbitkan Surat Tugas'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* A4 Preview & Print Modal */}
      <SuratTugasPreviewModal
        isOpen={previewOpen}
        items={previewItems}
        lspProfile={lspProfile}
        onClose={() => setPreviewOpen(false)}
        onDownloadPdf={(items) => void downloadSuratTugasPdf(items, lspProfile)}
      />

      {/* Confirm Delete SweetAlert */}
      <SweetAlert
        isOpen={Boolean(deleteTarget)}
        type="confirm"
        title="Hapus Surat Tugas"
        message={
          deleteTarget
            ? `Yakin ingin menghapus Surat Tugas Nomor ${deleteTarget.nomor_surat} (${deleteTarget.nama_asesor})?`
            : ''
        }
        confirmText="Ya, Hapus"
        cancelText="Batal"
        onConfirm={() => void handleConfirmDelete()}
        onClose={() => setDeleteTarget(null)}
      />

      {/* General Alert */}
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
