import React, { useState, useRef, useMemo } from 'react';
import {
  Calendar,
  CalendarPlus,
  Clock,
  MapPin,
  Users,
  UserCheck,
  FileSpreadsheet,
  Upload,
  Plus,
  Trash2,
  Eye,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Download,
  ChevronDown,
  ChevronUp,
  Award,
  Coffee,
  Edit,
  FileCheck2,
  ShieldCheck,
  AlertTriangle,
  Layers,
  Loader2,
  CheckSquare
} from 'lucide-react';
import {
  Asesi,
  Asesor,
  AsesorSkemaRelation,
  JadwalAsesiRecord,
  JadwalSesiRecord,
  JadwalUji,
  SkemaSertifikasi,
  TUK
} from '../../types';
import {
  parseAsesiExcelFile,
  downloadAsesiTemplateXls,
  generateAutoSchedulesFromAsesi,
  exportJadwalToXls,
  computeDailySessionSlots,
  findAsesorByName
} from '../../utils/excelAsesiJadwal';
import {
  filterAsesiBySkema,
  getEligibleAsesorsForSkema,
  ScheduleSimulationResult,
  simulateAndValidateScheduleGeneration,
  validateManualScheduleInput
} from '../../utils/scheduleGenerator';
import { SweetAlert } from '../common/SweetAlert';

interface JadwalOtomatisViewProps {
  asesiList: Asesi[];
  setAsesiList: React.Dispatch<React.SetStateAction<Asesi[]>>;
  jadwalList: JadwalUji[];
  setJadwalList: React.Dispatch<React.SetStateAction<JadwalUji[]>>;
  tukList: TUK[];
  asesorList?: Asesor[];
  skemaList?: SkemaSertifikasi[];
  asesorSkemaList?: AsesorSkemaRelation[];
  jadwalSesiList?: JadwalSesiRecord[];
  jadwalAsesiList?: JadwalAsesiRecord[];
  onSaveGeneratedScheduleBatch?: (params: {
    jadwals: JadwalUji[];
    sesiList: JadwalSesiRecord[];
    pesertaList: JadwalAsesiRecord[];
    replacePreviousAuto: boolean;
  }) => Promise<void>;
  onNavigateToAsesi: () => void;
  onCreateSuratTugas?: (jadwal: JadwalUji) => void;
}

export const JadwalOtomatisView: React.FC<JadwalOtomatisViewProps> = ({
  asesiList,
  setAsesiList,
  jadwalList,
  setJadwalList,
  tukList,
  asesorList = [],
  skemaList = [],
  asesorSkemaList = [],
  jadwalSesiList = [],
  jadwalAsesiList = [],
  onSaveGeneratedScheduleBatch,
  onNavigateToAsesi,
  onCreateSuratTugas
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Selected Skema & Eligible Asesors
  const activeSkemas = useMemo(
    () => (skemaList.some((s) => s.status === 'Aktif') ? skemaList.filter((s) => s.status === 'Aktif') : skemaList),
    [skemaList]
  );
  const [selectedSkemaId, setSelectedSkemaId] = useState<string>(() => activeSkemas[0]?.id || '');
  const resolvedSkema = useMemo(
    () =>
      skemaList.find((s) => s.id === selectedSkemaId) ||
      activeSkemas[0] ||
      null,
    [skemaList, activeSkemas, selectedSkemaId]
  );

  // Auto-scheduler config (Admin-configurable)
  const [tanggalMulai, setTanggalMulai] = useState(
    new Date(Date.now() + 86400000 * 3).toISOString().slice(0, 10)
  );
  const [jamOperasionalMulai, setJamOperasionalMulai] = useState('08:00');
  const [jamOperasionalSelesai, setJamOperasionalSelesai] = useState('17:00');
  const [jumlahSesiPerHari, setJumlahSesiPerHari] = useState(2);
  const [durasiMenit, setDurasiMenit] = useState(240);
  const [kuotaPerSesi, setKuotaPerSesi] = useState(20);
  const [gunakanIstirahat, setGunakanIstirahat] = useState(true);
  const [istirahatMulai, setIstirahatMulai] = useState('12:00');
  const [istirahatSelesai, setIstirahatSelesai] = useState('13:00');

  const [selectedTuk, setSelectedTuk] = useState('AUTO');
  const [onlyVerified, setOnlyVerified] = useState(true);
  const [skipAlreadyScheduledAsesi, setSkipAlreadyScheduledAsesi] = useState(true);
  const [replacePreviousAuto, setReplacePreviousAuto] = useState(true);
  const [namaPrefix, setNamaPrefix] = useState('Uji Kompetensi');

  // Selected Assessors for selected Skema
  const [selectedAsesorIds, setSelectedAsesorIds] = useState<string[]>([]);
  const [asesorSelectionTouchedForSkema, setAsesorSelectionTouchedForSkema] = useState<string>('');

  // Simulation Preview Modal State
  const [simulationModalOpen, setSimulationModalOpen] = useState(false);
  const [simulationResult, setSimulationResult] = useState<ScheduleSimulationResult | null>(null);
  const [expandedSimSesiId, setExpandedSimSesiId] = useState<string | null>(null);
  const [savingBatch, setSavingBatch] = useState(false);

  // Expanded schedule row to view assigned Asesi
  const [expandedJadwalId, setExpandedJadwalId] = useState<string | null>(null);

  // Manual Add / Edit Jadwal Modal
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'add' | 'edit'>('add');
  const [editingJadwalId, setEditingJadwalId] = useState<string | null>(null);
  const [manualValidationErrors, setManualValidationErrors] = useState<string[]>([]);
  const buildDefaultManualForm = () => {
    const firstSkema = activeSkemas[0] || skemaList[0] || null;
    const { eligible } = getEligibleAsesorsForSkema({
      skema: firstSkema,
      asesorList,
      asesorSkemaList,
      skemaList,
      referenceDate: new Date(Date.now() + 86400000 * 5).toISOString().slice(0, 10)
    });
    const firstAsesor = eligible[0]?.asesor || asesorList[0];
    return {
      kodeJadwal: '',
      namaKegiatan: '',
      skemaId: firstSkema?.id || '',
      namaSkema: firstSkema?.namaSkema || firstAsesor?.kompetensiTeknisSkema || '',
      tukId: tukList[0]?.id || '',
      tuk: tukList[0]?.namaTUK || 'TUK Mandiri Kampus A UNINDRA',
      ruang: tukList[0]?.ruangList?.[0] || '',
      tanggalUji: new Date(Date.now() + 86400000 * 5).toISOString().slice(0, 10),
      waktuMulai: '08:00',
      waktuSelesai: '12:00',
      kuota: 25,
      asesorId: firstAsesor?.id || '',
      asesorName: firstAsesor?.nama || '',
      status: 'Buka' as JadwalUji['status']
    };
  };
  const [manualForm, setManualForm] = useState(buildDefaultManualForm);
  const [initialManualForm, setInitialManualForm] = useState(buildDefaultManualForm);

  // Alerts
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmCloseManualOpen, setConfirmCloseManualOpen] = useState(false);
  const [successAlertOpen, setSuccessAlertOpen] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);

  const verifiedAsesi = useMemo(
    () =>
      asesiList.filter((a) => {
        const st = (a.statusVerifikasi || a.statusAPL01 || '').toLowerCase();
        return !st.includes('tolak') && !st.includes('pending') && !st.includes('draft');
      }),
    [asesiList]
  );

  const skemaAsesiBreakdown = useMemo(
    () => filterAsesiBySkema(asesiList, resolvedSkema),
    [asesiList, resolvedSkema]
  );

  const skemaAsesorEligibility = useMemo(
    () =>
      getEligibleAsesorsForSkema({
        skema: resolvedSkema,
        asesorList,
        asesorSkemaList,
        skemaList,
        referenceDate: tanggalMulai
      }),
    [resolvedSkema, asesorList, asesorSkemaList, skemaList, tanggalMulai]
  );

  // Synchronize default selected assessors whenever chosen scheme changes
  const effectiveSelectedAsesorIds = useMemo(() => {
    const eligibleSet = new Set(skemaAsesorEligibility.eligible.map((e) => e.asesor.id));
    if (resolvedSkema && asesorSelectionTouchedForSkema !== resolvedSkema.id) {
      return skemaAsesorEligibility.eligible.map((e) => e.asesor.id);
    }
    return selectedAsesorIds.filter((id) => eligibleSet.has(id));
  }, [
    resolvedSkema,
    asesorSelectionTouchedForSkema,
    selectedAsesorIds,
    skemaAsesorEligibility.eligible
  ]);

  const toggleAsesorSelection = (asesorId: string) => {
    if (!resolvedSkema) return;
    const base = effectiveSelectedAsesorIds;
    const next = base.includes(asesorId)
      ? base.filter((id) => id !== asesorId)
      : [...base, asesorId];
    setAsesorSelectionTouchedForSkema(resolvedSkema.id);
    setSelectedAsesorIds(next);
  };

  const handleSelectAllEligibleAsesors = () => {
    if (!resolvedSkema) return;
    setAsesorSelectionTouchedForSkema(resolvedSkema.id);
    setSelectedAsesorIds(skemaAsesorEligibility.eligible.map((e) => e.asesor.id));
  };

  const handleClearAsesorSelection = () => {
    if (!resolvedSkema) return;
    setAsesorSelectionTouchedForSkema(resolvedSkema.id);
    setSelectedAsesorIds([]);
  };

  const slotPreview = useMemo(
    () =>
      computeDailySessionSlots({
        jamOperasionalMulai,
        jamOperasionalSelesai,
        jumlahSesiPerHari,
        durasiMenit,
        gunakanIstirahat,
        istirahatMulai,
        istirahatSelesai
      }),
    [
      jamOperasionalMulai,
      jamOperasionalSelesai,
      jumlahSesiPerHari,
      durasiMenit,
      gunakanIstirahat,
      istirahatMulai,
      istirahatSelesai
    ]
  );

  const resolveScheduleAsesorMeta = (j: JadwalUji) => {
    const matched =
      (j.asesorId && asesorList.find((a) => a.id === j.asesorId)) ||
      findAsesorByName(j.asesorName, asesorList);
    const kodeSkema = j.asesorKodeSkema || j.kodeSkema || matched?.kompetensiTeknisKodeSkema;
    const namaSkema =
      j.asesorSkema || j.namaSkema || matched?.kompetensiTeknisSkema || matched?.bidangKeahlian;
    return {
      kodeSkema,
      namaSkema,
      noReg: matched?.noReg || matched?.nomerMet
    };
  };

  const buildLegacyXlsScheduleOptions = () => ({
    tanggalMulai,
    kuotaPerSesi,
    tukList,
    selectedTukName: selectedTuk,
    onlyVerified,
    groupByLsp: true,
    namaKegiatanPrefix: namaPrefix,
    jamOperasionalMulai,
    jamOperasionalSelesai,
    jumlahSesiPerHari,
    durasiMenit,
    gunakanIstirahat,
    istirahatMulai,
    istirahatSelesai,
    asesorList
  });

  const handleSimulateAuto = async () => {
    setErrorMsg('');

    const sim = simulateAndValidateScheduleGeneration({
      skema: resolvedSkema,
      asesiList,
      selectedAsesorIds: effectiveSelectedAsesorIds,
      asesorList,
      asesorSkemaList,
      tukList,
      selectedTukId: selectedTuk,
      existingJadwalList: jadwalList,
      existingSesiList: jadwalSesiList,
      existingJadwalAsesiList: jadwalAsesiList,
      replacePreviousAuto,
      skipAlreadyScheduledAsesi,
      tanggalMulai,
      jamOperasionalMulai,
      jamOperasionalSelesai,
      jumlahSesiPerHari,
      durasiMenit,
      gunakanIstirahat,
      istirahatMulai,
      istirahatSelesai,
      kuotaPerSesi,
      namaKegiatanPrefix: namaPrefix
    });

    setSimulationResult(sim);
    setExpandedSimSesiId(sim.generatedSesi[0]?.id || null);
    setSimulationModalOpen(true);
  };

  const handleConfirmSaveSimulation = async () => {
    if (!simulationResult || !simulationResult.canSave) return;

    setSavingBatch(true);
    setErrorMsg('');
    try {
      if (onSaveGeneratedScheduleBatch) {
        await onSaveGeneratedScheduleBatch({
          jadwals: simulationResult.generatedJadwals,
          sesiList: simulationResult.generatedSesi,
          pesertaList: simulationResult.generatedPeserta,
          replacePreviousAuto
        });
      } else {
        setJadwalList((prev) => {
          const base = replacePreviousAuto ? prev.filter((j) => !j.autoGenerated) : prev;
          return [...simulationResult.generatedJadwals, ...base];
        });
      }

      setExpandedJadwalId(simulationResult.generatedJadwals[0]?.id || null);
      setSimulationModalOpen(false);
      setSuccessMessage(
        `Berhasil menyimpan ${simulationResult.summary.totalSesiTerbentuk} sesi jadwal untuk ${simulationResult.summary.totalAsesiDijadwalkan} asesi terverifikasi pada skema ${simulationResult.skema?.namaSkema || ''} ke Google Sheets!`
      );
      setSuccessAlertOpen(true);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan hasil simulasi jadwal ke Google Sheets.'
      );
    } finally {
      setSavingBatch(false);
    }
  };

  const handleImportXlsAndSchedule = async (file: File) => {
    setErrorMsg('');
    try {
      const imported = await parseAsesiExcelFile(file);
      const updatedAsesi = [
        ...asesiList,
        ...imported.map((item, idx) => ({ ...item, no: asesiList.length + idx + 1 }))
      ];
      setAsesiList(updatedAsesi);

      const generated = generateAutoSchedulesFromAsesi(
        imported,
        buildLegacyXlsScheduleOptions()
      );

      if (generated.length > 0) {
        setJadwalList((prev) => {
          const base = replacePreviousAuto ? prev.filter((j) => !j.autoGenerated) : prev;
          return [...generated, ...base];
        });
        setExpandedJadwalId(generated[0]?.id || null);
      }

      setSuccessMessage(
        `Berhasil mengimpor ${imported.length} asesi dari "${file.name}" dan membuat ${generated.length} jadwal ujian otomatis!`
      );
      setSuccessAlertOpen(true);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal memproses file Excel.');
    }
  };

  const handleExportJadwal = () => {
    const enriched = jadwalList.map((j) => {
      const meta = resolveScheduleAsesorMeta(j);
      return {
        ...j,
        asesorKodeSkema: meta.kodeSkema,
        asesorSkema: meta.namaSkema
      };
    });
    exportJadwalToXls(enriched);
  };

  const isManualDirty = JSON.stringify(manualForm) !== JSON.stringify(initialManualForm);

  const handleOpenAddJadwal = () => {
    const next = buildDefaultManualForm();
    setModalMode('add');
    setEditingJadwalId(null);
    setManualValidationErrors([]);
    setManualForm(next);
    setInitialManualForm(next);
    setAddModalOpen(true);
  };

  const handleOpenEditJadwal = (j: JadwalUji) => {
    const matchedSkema =
      skemaList.find((s) => s.id === j.skemaId || s.namaSkema === j.namaSkema) ||
      activeSkemas[0] ||
      null;
    const matchedAsesor =
      (j.asesorId && asesorList.find((a) => a.id === j.asesorId)) ||
      findAsesorByName(j.asesorName, asesorList);
    const matchedTuk =
      (j.tukId && tukList.find((t) => t.id === j.tukId)) ||
      tukList.find((t) => t.namaTUK === j.tuk);

    const next = {
      kodeJadwal: j.kodeJadwal || '',
      namaKegiatan: j.namaKegiatan || '',
      skemaId: j.skemaId || matchedSkema?.id || '',
      namaSkema: j.namaSkema || matchedSkema?.namaSkema || j.asesorSkema || '',
      tukId: j.tukId || matchedTuk?.id || '',
      tuk: j.tuk || tukList[0]?.namaTUK || 'TUK Mandiri Kampus A UNINDRA',
      ruang: j.ruang || '',
      tanggalUji: j.tanggalUji || new Date().toISOString().slice(0, 10),
      waktuMulai: j.waktuMulai || '08:00',
      waktuSelesai: j.waktuSelesai || '12:00',
      kuota: Number(j.kuota) || 20,
      asesorId: j.asesorId || matchedAsesor?.id || '',
      asesorName: j.asesorName || matchedAsesor?.nama || '',
      status: j.status || 'Buka'
    };
    setModalMode('edit');
    setEditingJadwalId(j.id);
    setManualValidationErrors([]);
    setManualForm(next);
    setInitialManualForm(next);
    setAddModalOpen(true);
  };

  const handleAttemptCloseManualModal = () => {
    if (isManualDirty) {
      setConfirmCloseManualOpen(true);
    } else {
      setAddModalOpen(false);
    }
  };

  const handleInlineJadwalStatusChange = (jadwalId: string, newStatus: JadwalUji['status']) => {
    setJadwalList((prev) =>
      prev.map((item) => (item.id === jadwalId ? { ...item, status: newStatus } : item))
    );
  };

  const handleInlinePesertaVerifikasiChange = (
    jadwalId: string,
    asesiId: string,
    newStatusVerifikasi: string
  ) => {
    const lower = newStatusVerifikasi.toLowerCase();
    const mappedAPL01: Asesi['statusAPL01'] = lower.includes('tolak')
      ? 'Ditolak'
      : lower.includes('pending')
        ? 'Pending'
        : lower.includes('draft')
          ? 'Draft'
          : 'Terverifikasi';

    setJadwalList((prev) =>
      prev.map((j) =>
        j.id === jadwalId && j.asesiList
          ? {
              ...j,
              asesiList: j.asesiList.map((a) =>
                a.id === asesiId ? { ...a, statusVerifikasi: newStatusVerifikasi } : a
              )
            }
          : j
      )
    );

    setAsesiList((prev) =>
      prev.map((a) =>
        a.id === asesiId
          ? { ...a, statusVerifikasi: newStatusVerifikasi, statusAPL01: mappedAPL01 }
          : a
      )
    );
  };

  const manualModalSkema = useMemo(
    () =>
      skemaList.find((s) => s.id === manualForm.skemaId) ||
      skemaList.find((s) => s.namaSkema === manualForm.namaSkema) ||
      null,
    [skemaList, manualForm.skemaId, manualForm.namaSkema]
  );

  const manualModalEligibility = useMemo(
    () =>
      getEligibleAsesorsForSkema({
        skema: manualModalSkema,
        asesorList,
        asesorSkemaList,
        skemaList,
        referenceDate: manualForm.tanggalUji
      }),
    [manualModalSkema, asesorList, asesorSkemaList, skemaList, manualForm.tanggalUji]
  );

  const handleSaveManualJadwal = (e: React.FormEvent) => {
    e.preventDefault();
    setManualValidationErrors([]);

    const matchedAsesor =
      (manualForm.asesorId && asesorList.find((a) => a.id === manualForm.asesorId)) ||
      findAsesorByName(manualForm.asesorName, asesorList) ||
      null;
    const matchedTuk =
      (manualForm.tukId && tukList.find((t) => t.id === manualForm.tukId)) ||
      tukList.find((t) => t.namaTUK === manualForm.tuk) ||
      null;

    const editingTarget =
      modalMode === 'edit' && editingJadwalId
        ? jadwalList.find((j) => j.id === editingJadwalId)
        : undefined;

    if (skemaList.length > 0) {
      const check = validateManualScheduleInput({
        editingJadwalId: editingJadwalId || undefined,
        skema: manualModalSkema,
        asesor: matchedAsesor,
        tuk: matchedTuk,
        tukName: manualForm.tuk,
        ruang: manualForm.ruang || undefined,
        tanggalUji: manualForm.tanggalUji,
        waktuMulai: manualForm.waktuMulai,
        waktuSelesai: manualForm.waktuSelesai,
        kuota: Number(manualForm.kuota) || 20,
        terdaftar: editingTarget?.terdaftar || 0,
        asesorSkemaList,
        asesorList,
        skemaList,
        existingJadwalList: jadwalList
      });

      if (!check.valid) {
        setManualValidationErrors(check.errors);
        return;
      }
    }

    const asesorKodeSkema =
      manualModalSkema?.kodeSkema || matchedAsesor?.kompetensiTeknisKodeSkema;
    const asesorSkema =
      manualModalSkema?.namaSkema ||
      matchedAsesor?.kompetensiTeknisSkema ||
      matchedAsesor?.bidangKeahlian;

    if (modalMode === 'edit' && editingJadwalId) {
      setJadwalList((prev) =>
        prev.map((item) =>
          item.id === editingJadwalId
            ? {
                ...item,
                kodeJadwal: manualForm.kodeJadwal || item.kodeJadwal,
                namaKegiatan: manualForm.namaKegiatan,
                skemaId: manualModalSkema?.id || item.skemaId,
                kodeSkema: manualModalSkema?.kodeSkema || item.kodeSkema,
                namaSkema: manualModalSkema?.namaSkema || manualForm.namaSkema || item.namaSkema,
                tukId: matchedTuk?.id || item.tukId,
                tuk: matchedTuk?.namaTUK || manualForm.tuk,
                ruang: manualForm.ruang.trim() || undefined,
                tanggalUji: manualForm.tanggalUji,
                waktuMulai: manualForm.waktuMulai,
                waktuSelesai: manualForm.waktuSelesai,
                kuota: Number(manualForm.kuota) || 20,
                asesorId: matchedAsesor?.id || item.asesorId,
                asesorName: matchedAsesor?.nama || manualForm.asesorName,
                asesorKodeSkema,
                asesorSkema,
                status: manualForm.status
              }
            : item
        )
      );
      setAddModalOpen(false);
      setSuccessMessage('Perubahan jadwal uji kompetensi berhasil disimpan!');
      setSuccessAlertOpen(true);
      return;
    }

    const newItem: JadwalUji = {
      id: `JDW-${Date.now()}`,
      kodeJadwal:
        manualForm.kodeJadwal || `UK-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}`,
      namaKegiatan: manualForm.namaKegiatan,
      skemaId: manualModalSkema?.id,
      kodeSkema: manualModalSkema?.kodeSkema,
      namaSkema: manualModalSkema?.namaSkema || manualForm.namaSkema || asesorSkema || 'LSP P1 UNINDRA',
      tukId: matchedTuk?.id,
      tuk: matchedTuk?.namaTUK || manualForm.tuk,
      ruang: manualForm.ruang.trim() || undefined,
      tanggalUji: manualForm.tanggalUji,
      waktuMulai: manualForm.waktuMulai,
      waktuSelesai: manualForm.waktuSelesai,
      kuota: Number(manualForm.kuota) || 25,
      terdaftar: 0,
      asesorId: matchedAsesor?.id,
      asesorName: matchedAsesor?.nama || manualForm.asesorName,
      asesorKodeSkema,
      asesorSkema,
      status: manualForm.status,
      autoGenerated: false
    };
    setJadwalList([newItem, ...jadwalList]);
    setAddModalOpen(false);
    setSuccessMessage('Jadwal uji kompetensi manual berhasil ditambahkan!');
    setSuccessAlertOpen(true);
  };

  const selectedManualAsesor =
    (manualForm.asesorId && asesorList.find((a) => a.id === manualForm.asesorId)) ||
    findAsesorByName(manualForm.asesorName, asesorList);

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Header Banner */}
      <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <span className="text-[11px] font-bold text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded border border-indigo-100">
            Penjadwalan Uji Kompetensi & Auto-Scheduler XLS
          </span>
          <h2 className="text-xl font-bold text-gray-900 mt-1.5">
            Jadwal Uji Kompetensi Otomatis
          </h2>
          <p className="text-xs text-gray-500">
            Atur jam operasional, jumlah sesi, durasi, kapasitas, dan waktu istirahat secara fleksibel serta pantau skema sertifikasi yang dimiliki masing-masing <strong>Asesor Penguji</strong>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            onClick={onNavigateToAsesi}
            className="px-3.5 py-2 text-xs font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 border border-gray-200 rounded-xl transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Users className="w-4 h-4 text-blue-600" /> Data Asesi ({asesiList.length})
          </button>

          <button
            onClick={downloadAsesiTemplateXls}
            className="px-3.5 py-2 text-xs font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 border border-gray-200 rounded-xl transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" /> Template .xls
          </button>

          <button
            onClick={() => fileInputRef.current?.click()}
            className="px-3.5 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-sm transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Upload className="w-4 h-4" /> Import XLS & Jadwalkan
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".xls,.xlsx,.csv"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                handleImportXlsAndSchedule(file);
                e.target.value = '';
              }
            }}
          />

          <button
            onClick={handleExportJadwal}
            className="px-3.5 py-2 text-xs font-bold text-white bg-[#198754] hover:bg-emerald-700 rounded-xl transition-colors flex items-center gap-1.5 shadow-sm whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-4 h-4" /> Export Jadwal .xls
          </button>

          <button
            onClick={handleOpenAddJadwal}
            className="px-4 py-2 text-xs font-bold text-white bg-[#0D6EFD] hover:bg-blue-700 rounded-xl shadow-md transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" /> Jadwal Manual
          </button>
        </div>
      </div>

      {/* Auto-Scheduler Control Panel */}
      <div className="bg-gradient-to-br from-slate-900 via-[#1e2d3b] to-indigo-950 text-white rounded-2xl p-6 shadow-lg space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div className="space-y-1">
            <h3 className="text-base font-bold flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-amber-400" /> Generator Jadwal Otomatis Terintegrasi Skema &amp; Asesor
            </h3>
            <p className="text-xs text-slate-300 tabular-nums">
              Total Asesi sistem: <strong>{asesiList.length}</strong> ({verifiedAsesi.length} terverifikasi) · Skema terpilih:{' '}
              <strong>{resolvedSkema?.namaSkema || '-'}</strong> ({skemaAsesiBreakdown.verifiedInSkema.length} terverifikasi) · Slot:{' '}
              <strong>{slotPreview.slots.length} sesi/hari</strong>.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleSimulateAuto()}
            className="px-5 py-2.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-extrabold rounded-xl text-xs shadow-lg transition-all flex items-center gap-2 shrink-0 whitespace-nowrap"
          >
            <CalendarPlus className="w-4 h-4" /> Simulasi &amp; Preview Jadwal
          </button>
        </div>

        {/* Step 1: Pilih Skema Sertifikasi + Ringkasan Asesi Skema */}
        <div className="bg-white/5 border border-white/10 rounded-xl p-4 space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="flex-1">
              <label className="block text-xs font-bold text-amber-300 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5" />
                1. Pilih Skema Sertifikasi
              </label>
              <select
                value={resolvedSkema?.id || ''}
                onChange={(e) => {
                  setSelectedSkemaId(e.target.value);
                  setAsesorSelectionTouchedForSkema('');
                }}
                className="w-full px-3.5 py-2.5 bg-slate-800 border border-white/20 rounded-xl text-xs font-semibold text-white focus:outline-none focus:border-amber-400"
              >
                {skemaList.length === 0 ? (
                  <option value="">Belum ada skema sertifikasi</option>
                ) : (
                  skemaList.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.kodeSkema} · {s.namaSkema} ({s.status})
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="grid grid-cols-3 gap-2.5 text-center shrink-0 tabular-nums">
              <div className="px-3.5 py-2 rounded-xl bg-slate-900/70 border border-white/10">
                <p className="text-[10px] text-slate-400 uppercase font-semibold">Total di Skema</p>
                <p className="text-base font-extrabold text-white">
                  {skemaAsesiBreakdown.allInSkema.length}
                </p>
              </div>
              <div className="px-3.5 py-2 rounded-xl bg-emerald-500/15 border border-emerald-400/30">
                <p className="text-[10px] text-emerald-200 uppercase font-semibold">Terverifikasi</p>
                <p className="text-base font-extrabold text-emerald-300">
                  {skemaAsesiBreakdown.verifiedInSkema.length}
                </p>
              </div>
              <div className="px-3.5 py-2 rounded-xl bg-amber-500/15 border border-amber-400/30">
                <p className="text-[10px] text-amber-200 uppercase font-semibold">Dikecualikan</p>
                <p className="text-base font-extrabold text-amber-300">
                  {skemaAsesiBreakdown.unverifiedInSkema.length}
                </p>
              </div>
            </div>
          </div>

          {skemaAsesiBreakdown.unverifiedInSkema.length > 0 && (
            <p className="text-[11px] text-amber-200 flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>
                {skemaAsesiBreakdown.unverifiedInSkema.length} asesi berstatus Pending/Draft/Ditolak tidak akan dimasukkan ke perhitungan sesi atau jadwal.
              </span>
            </p>
          )}
        </div>

        {/* Step 2: Pilih Asesor Kompeten Sesuai Skema (asesor_skema) */}
        <div className="bg-white/5 border border-white/10 rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-amber-300 uppercase tracking-wider flex items-center gap-1.5">
                <Award className="w-3.5 h-3.5" />
                2. Asesor Kompeten untuk Skema Ini ({skemaAsesorEligibility.eligible.length} Eligible)
              </p>
              <p className="text-[11px] text-slate-300 mt-0.5">
                Hanya menampilkan asesor berelasi pada koleksi <code className="text-amber-200">asesor_skema</code> yang berstatus <strong>Aktif</strong> dan sertifikat kompetensinya masih berlaku pada {tanggalMulai}.
              </p>
            </div>
            {skemaAsesorEligibility.eligible.length > 0 && (
              <div className="flex items-center gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={handleSelectAllEligibleAsesors}
                  className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white font-semibold"
                >
                  Pilih Semua ({skemaAsesorEligibility.eligible.length})
                </button>
                <button
                  type="button"
                  onClick={handleClearAsesorSelection}
                  className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/15 text-slate-300 font-semibold"
                >
                  Kosongkan
                </button>
              </div>
            )}
          </div>

          {skemaAsesorEligibility.eligible.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
              {skemaAsesorEligibility.eligible.map((item) => {
                const checked = effectiveSelectedAsesorIds.includes(item.asesor.id);
                return (
                  <label
                    key={item.asesor.id}
                    className={`cursor-pointer rounded-xl px-3.5 py-2.5 border flex items-start justify-between gap-3 transition-all ${
                      checked
                        ? 'bg-emerald-500/15 border-emerald-400/50 text-white'
                        : 'bg-slate-900/60 border-white/10 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleAsesorSelection(item.asesor.id)}
                        className="mt-1 rounded text-emerald-500"
                      />
                      <div className="min-w-0 space-y-0.5">
                        <p className="font-bold text-white truncate">{item.asesor.nama}</p>
                        <p className="text-[11px] text-slate-300 font-mono truncate">
                          {item.asesor.noReg || item.asesor.nomerMet}
                        </p>
                        <p className="text-[10px] text-emerald-300">
                          Berlaku s.d. {item.expiryDate || item.metExpiryDate || 'Terverifikasi'}
                        </p>
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-200 border border-emerald-400/30 text-[10px] font-bold shrink-0">
                      Aktif &amp; Kompeten
                    </span>
                  </label>
                );
              })}
            </div>
          ) : (
            <div className="bg-rose-500/15 border border-rose-400/40 rounded-xl px-3.5 py-3 text-xs text-rose-100 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">Tidak ada asesor aktif dengan sertifikat berlaku untuk skema ini.</p>
                <p className="text-[11px] text-rose-200 mt-0.5">
                  Tambahkan atau perpanjang masa berlaku relasi skema asesor pada menu <strong>Master Asesor</strong> terlebih dahulu.
                </p>
              </div>
            </div>
          )}

          {skemaAsesorEligibility.ineligible.length > 0 && (
            <div className="bg-amber-500/10 border border-amber-400/25 rounded-xl px-3.5 py-2.5 space-y-1 text-[11px] text-amber-100">
              <p className="font-bold text-amber-300">
                Asesor Terhubung Namun Tidak Dapat Dipilih ({skemaAsesorEligibility.ineligible.length}):
              </p>
              {skemaAsesorEligibility.ineligible.map((bad) => (
                <p key={bad.asesor.id} className="text-amber-100/90">
                  • <strong>{bad.asesor.nama}</strong> — {bad.reason}
                </p>
              ))}
            </div>
          )}
        </div>

        {/* Row 1: Date, Operational Hours, Sessions/Day, Duration */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div>
            <label className="block text-slate-300 font-semibold mb-1">Tanggal Mulai Uji</label>
            <input
              type="date"
              value={tanggalMulai}
              onChange={(e) => setTanggalMulai(e.target.value)}
              className="w-full px-3 py-2 bg-white/10 border border-white/20 rounded-xl text-white focus:outline-none focus:border-amber-400 tabular-nums"
            />
          </div>

          <div>
            <label className="block text-slate-300 font-semibold mb-1">
              Jam Operasional (Mulai – Selesai)
            </label>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="time"
                aria-label="Jam Operasional Mulai"
                value={jamOperasionalMulai}
                onChange={(e) => setJamOperasionalMulai(e.target.value)}
                className="w-full px-2.5 py-2 bg-white/10 border border-white/20 rounded-xl text-white focus:outline-none focus:border-amber-400 tabular-nums"
              />
              <input
                type="time"
                aria-label="Jam Operasional Selesai"
                value={jamOperasionalSelesai}
                onChange={(e) => setJamOperasionalSelesai(e.target.value)}
                className="w-full px-2.5 py-2 bg-white/10 border border-white/20 rounded-xl text-white focus:outline-none focus:border-amber-400 tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-slate-300 font-semibold mb-1">Jumlah Sesi / Hari</label>
            <input
              type="number"
              min={1}
              max={12}
              value={jumlahSesiPerHari}
              onChange={(e) => setJumlahSesiPerHari(Math.max(1, Math.min(12, Number(e.target.value) || 1)))}
              className="w-full px-3 py-2 bg-white/10 border border-white/20 rounded-xl text-white focus:outline-none focus:border-amber-400 tabular-nums"
            />
          </div>

          <div>
            <label className="block text-slate-300 font-semibold mb-1">Durasi / Sesi (Menit)</label>
            <input
              type="number"
              min={15}
              max={720}
              step={15}
              value={durasiMenit}
              onChange={(e) => setDurasiMenit(Math.max(15, Math.min(720, Number(e.target.value) || 60)))}
              className="w-full px-3 py-2 bg-white/10 border border-white/20 rounded-xl text-white focus:outline-none focus:border-amber-400 tabular-nums"
            />
          </div>
        </div>

        {/* Row 2: Capacity, Break Window, TUK, Label */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div>
            <label className="block text-slate-300 font-semibold mb-1">Kapasitas / Kuota per Sesi</label>
            <input
              type="number"
              min={1}
              max={100}
              value={kuotaPerSesi}
              onChange={(e) => setKuotaPerSesi(Math.max(1, Number(e.target.value) || 20))}
              className="w-full px-3 py-2 bg-white/10 border border-white/20 rounded-xl text-white focus:outline-none focus:border-amber-400 tabular-nums"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-slate-300 font-semibold flex items-center gap-1">
                <Coffee className="w-3.5 h-3.5 text-amber-300" /> Waktu Istirahat
              </label>
              <label className="flex items-center gap-1.5 text-[11px] text-amber-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={gunakanIstirahat}
                  onChange={(e) => setGunakanIstirahat(e.target.checked)}
                  className="rounded text-amber-500"
                />
                Aktif
              </label>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="time"
                aria-label="Jam Istirahat Mulai"
                disabled={!gunakanIstirahat}
                value={istirahatMulai}
                onChange={(e) => setIstirahatMulai(e.target.value)}
                className="w-full px-2.5 py-2 bg-white/10 border border-white/20 rounded-xl text-white focus:outline-none focus:border-amber-400 disabled:opacity-40 tabular-nums"
              />
              <input
                type="time"
                aria-label="Jam Istirahat Selesai"
                disabled={!gunakanIstirahat}
                value={istirahatSelesai}
                onChange={(e) => setIstirahatSelesai(e.target.value)}
                className="w-full px-2.5 py-2 bg-white/10 border border-white/20 rounded-xl text-white focus:outline-none focus:border-amber-400 disabled:opacity-40 tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-slate-300 font-semibold mb-1">Tempat Uji Kompetensi (TUK)</label>
            <select
              value={selectedTuk}
              onChange={(e) => setSelectedTuk(e.target.value)}
              className="w-full px-3 py-2 bg-slate-800 border border-white/20 rounded-xl text-white focus:outline-none focus:border-amber-400"
            >
              <option value="AUTO">Semua TUK / Rotasi Otomatis ({tukList.length} TUK)</option>
              {tukList.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.namaTUK} (Kap. {t.kapasitas})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-slate-300 font-semibold mb-1">Label Nama Kegiatan</label>
            <input
              type="text"
              value={namaPrefix}
              onChange={(e) => setNamaPrefix(e.target.value)}
              className="w-full px-3 py-2 bg-white/10 border border-white/20 rounded-xl text-white focus:outline-none focus:border-amber-400"
            />
          </div>
        </div>

        {/* Live Session Slot Preview */}
        <div className="bg-white/5 border border-white/10 rounded-xl p-3.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="font-semibold text-slate-200 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-amber-400" />
              Pratinjau Slot Sesi Harian ({jamOperasionalMulai} – {jamOperasionalSelesai} WIB
              {gunakanIstirahat ? ` · Istirahat ${istirahatMulai}–${istirahatSelesai}` : ' · Tanpa Istirahat'})
            </span>
            <span className="text-slate-300 tabular-nums">
              {slotPreview.slots.length} sesi terjadwal/hari · {durasiMenit} menit/sesi
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px] tabular-nums">
            {slotPreview.slots.map((slot) => (
              <div
                key={slot.sessionNumber}
                className="px-2.5 py-1.5 rounded-lg bg-slate-800/80 border border-white/15 text-slate-100 flex items-center gap-2"
              >
                <span className="font-bold text-amber-300">Sesi {slot.sessionNumber}</span>
                <span>
                  {slot.waktuMulai} – {slot.waktuSelesai} WIB
                </span>
                <span className="text-slate-400">({slot.durasiMenit} mnt)</span>
              </div>
            ))}
            {gunakanIstirahat && (
              <div className="px-2.5 py-1.5 rounded-lg bg-amber-500/10 border border-amber-400/25 text-amber-200 flex items-center gap-1.5">
                <Coffee className="w-3 h-3" />
                <span>
                  Istirahat {istirahatMulai} – {istirahatSelesai}
                </span>
              </div>
            )}
          </div>

          {slotPreview.warning && (
            <p className="text-[11px] text-amber-300 flex items-center gap-1.5 pt-0.5">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{slotPreview.warning}</span>
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-6 text-xs text-slate-200 pt-1">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={onlyVerified}
              onChange={(e) => setOnlyVerified(e.target.checked)}
              className="rounded text-amber-500"
            />
            Hanya jadwalkan Asesi berstatus Terverifikasi (Wajib)
          </label>

          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={skipAlreadyScheduledAsesi}
              onChange={(e) => setSkipAlreadyScheduledAsesi(e.target.checked)}
              className="rounded text-amber-500"
            />
            Lewati Asesi yang sudah terjadwal di skema ini
          </label>

          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={replacePreviousAuto}
              onChange={(e) => setReplacePreviousAuto(e.target.checked)}
              className="rounded text-amber-500"
            />
            Perbarui jadwal otomatis sebelumnya (tidak menumpuk)
          </label>
        </div>
      </div>

      {errorMsg && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 px-4 py-3 rounded-xl text-xs flex items-center gap-2 font-medium">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Schedule Table */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-gray-900">
            Daftar Jadwal Uji Kompetensi ({jadwalList.length} Jadwal)
          </h3>
          <span className="text-xs text-gray-500">
            Klik baris jadwal yang memiliki peserta untuk melihat daftar asesi terjadwal
          </span>
        </div>

        <div className="overflow-x-auto border border-gray-200/80 rounded-xl">
          <table className="w-full text-left border-collapse min-w-[1040px]">
            <thead>
              <tr className="bg-slate-50 border-b border-gray-200 text-[11px] font-bold text-gray-700 uppercase">
                <th className="py-3 px-4">Kode &amp; Kegiatan</th>
                <th className="py-3 px-4">Asesor Penguji &amp; Skema Dimiliki</th>
                <th className="py-3 px-4">TUK &amp; LSP/Skema Uji</th>
                <th className="py-3 px-4">Tanggal &amp; Waktu</th>
                <th className="py-3 px-4">Peserta / Kuota</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-xs text-gray-800">
              {jadwalList.map((j) => {
                const isExpanded = expandedJadwalId === j.id;
                const hasAsesiList = j.asesiList && j.asesiList.length > 0;
                const pct = Math.min(100, Math.round((j.terdaftar / Math.max(1, j.kuota)) * 100));
                const asesorMeta = resolveScheduleAsesorMeta(j);

                return (
                  <React.Fragment key={j.id}>
                    <tr className="hover:bg-blue-50/30 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11px] font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-100">
                            {j.kodeJadwal}
                          </span>
                          {j.autoGenerated && (
                            <span className="text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200 px-1.5 py-0.5 rounded">
                              AUTO
                            </span>
                          )}
                        </div>
                        <p className="font-bold text-gray-900 mt-1">{j.namaKegiatan}</p>
                      </td>
                      <td className="py-3.5 px-4 max-w-[260px]">
                        <div className="flex items-center gap-1.5 font-semibold text-gray-900">
                          <UserCheck className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                          <span>{j.asesorName}</span>
                        </div>
                        {asesorMeta.namaSkema ? (
                          <p className="text-[11px] text-slate-600 mt-1 flex items-start gap-1">
                            <Award className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                            <span>
                              {asesorMeta.kodeSkema ? (
                                <span className="font-mono font-semibold text-slate-700 mr-1">
                                  {asesorMeta.kodeSkema} ·
                                </span>
                              ) : null}
                              {asesorMeta.namaSkema}
                            </span>
                          </p>
                        ) : (
                          <p className="text-[11px] text-slate-400 mt-1">
                            Skema asesor belum terdata
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-medium text-gray-900 flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0" /> {j.tuk}
                        </p>
                        <p className="text-[11px] text-gray-500 mt-0.5">
                          {j.namaSkema || j.lsp}
                          {j.lsp && j.namaSkema && j.lsp !== j.namaSkema ? ` · ${j.lsp}` : ''}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap tabular-nums">
                        <p className="font-bold text-gray-900 flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5 text-blue-600" /> {j.tanggalUji}
                        </p>
                        <p className="text-[11px] text-gray-500 flex items-center gap-1 mt-0.5">
                          <Clock className="w-3 h-3" />{' '}
                          {j.waktuMulai && j.waktuSelesai
                            ? `${j.waktuMulai} - ${j.waktuSelesai} WIB`
                            : '08:00 - 12:00 WIB'}
                        </p>
                        {(j.sesiKe || j.durasiMenit) && (
                          <p className="text-[10px] text-slate-500 mt-0.5">
                            {j.sesiKe ? `Sesi ${j.sesiKe}` : ''}
                            {j.sesiKe && j.durasiMenit ? ' · ' : ''}
                            {j.durasiMenit ? `${j.durasiMenit} mnt` : ''}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 tabular-nums">
                        <div className="w-28 space-y-1">
                          <div className="flex justify-between text-[11px] font-bold">
                            <span>
                              {j.terdaftar} / {j.kuota}
                            </span>
                            <span className="text-gray-500">{pct}%</span>
                          </div>
                          <div className="h-1.5 w-full bg-gray-200 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-emerald-500 rounded-full"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <select
                          aria-label={`Ubah status jadwal ${j.kodeJadwal}`}
                          value={j.status}
                          onChange={(e) =>
                            handleInlineJadwalStatusChange(
                              j.id,
                              e.target.value as JadwalUji['status']
                            )
                          }
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500/30 ${
                            j.status === 'Buka'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : j.status === 'Selesai'
                                ? 'bg-gray-100 text-gray-700 border-gray-200'
                                : j.status === 'Berlangsung'
                                  ? 'bg-amber-50 text-amber-700 border-amber-200'
                                  : 'bg-blue-50 text-blue-700 border-blue-200'
                          }`}
                        >
                          <option value="Buka">Buka</option>
                          <option value="Mendatang">Mendatang</option>
                          <option value="Berlangsung">Berlangsung</option>
                          <option value="Selesai">Selesai</option>
                        </select>
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <div className="flex items-center justify-center gap-1">
                          {hasAsesiList && (
                            <button
                              onClick={() =>
                                setExpandedJadwalId(isExpanded ? null : j.id)
                              }
                              className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold rounded-lg text-[11px] flex items-center gap-1 whitespace-nowrap"
                              title="Lihat Daftar Peserta"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              {j.asesiList!.length} Asesi
                              {isExpanded ? (
                                <ChevronUp className="w-3 h-3" />
                              ) : (
                                <ChevronDown className="w-3 h-3" />
                              )}
                            </button>
                          )}
                          {onCreateSuratTugas && (
                            <button
                              onClick={() => onCreateSuratTugas(j)}
                              className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-[#0D6EFD] font-bold rounded-lg text-[11px] flex items-center gap-1 whitespace-nowrap"
                              title="Buat Surat Tugas Asesor untuk Jadwal Ini"
                            >
                              <FileCheck2 className="w-3.5 h-3.5" />
                              Surat Tugas
                            </button>
                          )}
                          <button
                            onClick={() => handleOpenEditJadwal(j)}
                            className="p-1.5 text-gray-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-colors"
                            title="Edit Jadwal"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => setDeleteTargetId(j.id)}
                            className="p-1.5 text-gray-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                            title="Hapus Jadwal"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>

                    {isExpanded && hasAsesiList && (
                      <tr className="bg-indigo-50/40">
                        <td colSpan={7} className="p-4">
                          <div className="bg-white rounded-xl border border-indigo-100 p-4 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="text-xs font-bold text-indigo-900">
                                Daftar Peserta Terjadwal ({j.asesiList!.length} Asesi) — Asesor: {j.asesorName}
                              </p>
                              {asesorMeta.namaSkema && (
                                <p className="text-[11px] font-medium text-emerald-700 flex items-center gap-1">
                                  <Award className="w-3.5 h-3.5 shrink-0" />
                                  Skema Asesor:{' '}
                                  {asesorMeta.kodeSkema ? `${asesorMeta.kodeSkema} · ` : ''}
                                  {asesorMeta.namaSkema}
                                </p>
                              )}
                            </div>
                            <div className="overflow-x-auto">
                              <table className="w-full text-left text-xs">
                                <thead className="bg-slate-50 text-[11px] font-bold text-gray-600 border-b border-gray-200">
                                  <tr>
                                    <th className="py-2 px-3 w-12">No</th>
                                    <th className="py-2 px-3">Nama Asesi</th>
                                    <th className="py-2 px-3">NIK</th>
                                    <th className="py-2 px-3">No Handphone</th>
                                    <th className="py-2 px-3">Status Verifikasi</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100">
                                  {j.asesiList!.map((a, idx) => {
                                    const pStatus = a.statusVerifikasi || 'Terverifikasi';
                                    return (
                                      <tr key={a.id || idx}>
                                        <td className="py-2 px-3 font-bold text-gray-500">{idx + 1}</td>
                                        <td className="py-2 px-3 font-semibold text-gray-900">{a.nama}</td>
                                        <td className="py-2 px-3 font-mono text-[11px]">{a.nik || '-'}</td>
                                        <td className="py-2 px-3 tabular-nums">{a.phone || '-'}</td>
                                        <td className="py-2 px-3">
                                          <select
                                            aria-label={`Ubah status verifikasi ${a.nama}`}
                                            value={pStatus}
                                            onChange={(e) =>
                                              handleInlinePesertaVerifikasiChange(
                                                j.id,
                                                a.id,
                                                e.target.value
                                              )
                                            }
                                            className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border cursor-pointer focus:outline-none ${
                                              pStatus.toLowerCase().includes('verif')
                                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                                : pStatus.toLowerCase().includes('tolak')
                                                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                                                  : pStatus.toLowerCase().includes('draft')
                                                    ? 'bg-slate-100 text-slate-700 border-slate-300'
                                                    : 'bg-amber-50 text-amber-700 border-amber-200'
                                            }`}
                                          >
                                            {!['Terverifikasi', 'Pending', 'Draft', 'Ditolak'].includes(
                                              pStatus
                                            ) && <option value={pStatus}>{pStatus}</option>}
                                            <option value="Terverifikasi">Terverifikasi</option>
                                            <option value="Pending">Pending</option>
                                            <option value="Draft">Draft</option>
                                            <option value="Ditolak">Ditolak</option>
                                          </select>
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* SIMULATION & VALIDATION PREVIEW MODAL */}
      {simulationModalOpen && simulationResult && (
        <div className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-5xl w-full p-6 shadow-2xl space-y-4 max-h-[90vh] flex flex-col">
            <div className="flex items-start justify-between gap-4 border-b border-gray-100 pb-3">
              <div>
                <span className="text-[11px] font-bold text-indigo-700 bg-indigo-50 px-2.5 py-0.5 rounded border border-indigo-200">
                  Simulasi Pembagian Sesi &amp; Validasi Konflik Otomatis
                </span>
                <h3 className="font-bold text-gray-900 text-base mt-1">
                  Pratinjau Jadwal — {simulationResult.skema?.namaSkema || 'Skema Sertifikasi'}
                </h3>
                <p className="text-xs text-gray-500">
                  Periksa pembagian asesi terverifikasi, penugasan asesor, TUK, dan laporan konflik sebelum menyimpan ke Google Sheets.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSimulationModalOpen(false)}
                className="text-gray-400 hover:text-gray-600 text-lg font-bold"
              >
                ✕
              </button>
            </div>

            <div className="overflow-y-auto space-y-4 pr-1 flex-1">
              {/* Summary Metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs tabular-nums">
                <div className="p-3 rounded-xl bg-slate-50 border border-gray-200">
                  <p className="text-[11px] text-gray-500 font-semibold">Total Asesi Skema</p>
                  <p className="text-lg font-extrabold text-gray-900">
                    {simulationResult.totalAsesiInSkema}
                  </p>
                  <p className="text-[10px] text-gray-500">
                    {simulationResult.verifiedAsesiInSkema.length} Terverifikasi
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                  <p className="text-[11px] text-emerald-700 font-semibold">Asesi Dijadwalkan</p>
                  <p className="text-lg font-extrabold text-emerald-900">
                    {simulationResult.summary.totalAsesiDijadwalkan}
                  </p>
                  <p className="text-[10px] text-emerald-700">
                    Belum terjadwal: {simulationResult.summary.totalAsesiBelumTerjadwal}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-blue-50 border border-blue-200">
                  <p className="text-[11px] text-blue-700 font-semibold">Sesi Terbentuk</p>
                  <p className="text-lg font-extrabold text-blue-900">
                    {simulationResult.summary.totalSesiTerbentuk}
                  </p>
                  <p className="text-[10px] text-blue-700">
                    {simulationResult.summary.totalHariDibutuhkan} Hari Uji
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200">
                  <p className="text-[11px] text-indigo-700 font-semibold">Asesor Bertugas</p>
                  <p className="text-lg font-extrabold text-indigo-900">
                    {simulationResult.summary.totalAsesorBertugas}
                  </p>
                  <p className="text-[10px] text-indigo-700">
                    Kap. {simulationResult.summary.kapasitasEfektifPerSesi}/sesi
                  </p>
                </div>
                <div
                  className={`p-3 rounded-xl border ${
                    simulationResult.canSave
                      ? 'bg-emerald-50 border-emerald-200'
                      : 'bg-rose-50 border-rose-200'
                  }`}
                >
                  <p className="text-[11px] font-semibold text-gray-600">Status Validasi</p>
                  <p
                    className={`text-sm font-extrabold mt-1 flex items-center gap-1 ${
                      simulationResult.canSave
                        ? 'text-emerald-700'
                        : 'text-rose-700'
                    }`}
                  >
                    {simulationResult.canSave ? (
                      <>
                        <ShieldCheck className="w-4 h-4 shrink-0" /> Valid &amp; Siap Simpan
                      </>
                    ) : (
                      <>
                        <AlertCircle className="w-4 h-4 shrink-0" /> Ada Konflik / Blocker
                      </>
                    )}
                  </p>
                </div>
              </div>

              {/* Conflict & Validation List */}
              {simulationResult.conflicts.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-bold text-gray-800 uppercase tracking-wider">
                    Laporan Validasi &amp; Pengecualian ({simulationResult.conflicts.length})
                  </h4>
                  <div className="space-y-1.5">
                    {simulationResult.conflicts.map((item) => (
                      <div
                        key={item.id}
                        className={`px-3.5 py-2.5 rounded-xl border text-xs flex items-start gap-2.5 ${
                          item.severity === 'blocking'
                            ? 'bg-rose-50 border-rose-200 text-rose-900'
                            : 'bg-amber-50 border-amber-200 text-amber-900'
                        }`}
                      >
                        {item.severity === 'blocking' ? (
                          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                        ) : (
                          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                        )}
                        <div>
                          <p className="font-bold">{item.title}</p>
                          <p className="text-[11px] mt-0.5 opacity-90">{item.detail}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Simulated Session List */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-gray-800 uppercase tracking-wider">
                  Simulasi Pembagian Sesi ({simulationResult.generatedSesi.length} Sesi)
                </h4>
                {simulationResult.generatedSesi.length > 0 ? (
                  <div className="border border-gray-200 rounded-xl overflow-hidden">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b border-gray-200 text-[11px] font-bold text-gray-700">
                        <tr>
                          <th className="py-2.5 px-3">Kode / Sesi</th>
                          <th className="py-2.5 px-3">Tanggal &amp; Jam</th>
                          <th className="py-2.5 px-3">TUK</th>
                          <th className="py-2.5 px-3">Asesor Penguji</th>
                          <th className="py-2.5 px-3 text-center">Peserta / Kuota</th>
                          <th className="py-2.5 px-3 text-center">Detail</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {simulationResult.generatedSesi.map((sesi) => {
                          const isOpen = expandedSimSesiId === sesi.id;
                          const peserta = simulationResult.generatedPeserta.filter(
                            (p) => p.jadwalSesiId === sesi.id
                          );
                          return (
                            <React.Fragment key={sesi.id}>
                              <tr className="hover:bg-blue-50/40">
                                <td className="py-2.5 px-3">
                                  <span className="font-mono font-bold text-[11px] text-blue-700">
                                    {sesi.kodeJadwal}
                                  </span>
                                  <div className="text-[10px] text-gray-500">Sesi ke-{sesi.sesiKe}</div>
                                </td>
                                <td className="py-2.5 px-3 whitespace-nowrap tabular-nums">
                                  <div className="font-bold text-gray-900">{sesi.tanggalUji}</div>
                                  <div className="text-[11px] text-gray-500">
                                    {sesi.waktuMulai} – {sesi.waktuSelesai} WIB
                                  </div>
                                </td>
                                <td className="py-2.5 px-3 font-medium text-gray-800">{sesi.tukNama}</td>
                                <td className="py-2.5 px-3 font-semibold text-gray-900">
                                  {sesi.asesorName}
                                </td>
                                <td className="py-2.5 px-3 text-center font-bold tabular-nums">
                                  <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                                    {sesi.terdaftar} / {sesi.kuota}
                                  </span>
                                </td>
                                <td className="py-2.5 px-3 text-center">
                                  <button
                                    type="button"
                                    onClick={() => setExpandedSimSesiId(isOpen ? null : sesi.id)}
                                    className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-gray-700 font-semibold text-[11px]"
                                  >
                                    {isOpen ? 'Tutup' : `Lihat ${peserta.length}`}
                                  </button>
                                </td>
                              </tr>
                              {isOpen && (
                                <tr className="bg-slate-50/80">
                                  <td colSpan={6} className="p-3">
                                    <div className="flex flex-wrap gap-1.5">
                                      {peserta.map((p, idx) => (
                                        <span
                                          key={p.id}
                                          className="px-2.5 py-1 rounded-lg bg-white border border-gray-200 text-[11px] font-medium text-gray-800"
                                        >
                                          {idx + 1}. <strong>{p.asesiName}</strong> ({p.asesiNpm || p.asesiNik || p.asesiId})
                                        </span>
                                      ))}
                                    </div>
                                  </td>
                                </tr>
                              )}
                            </React.Fragment>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="text-xs text-gray-500 bg-slate-50 border border-gray-200 rounded-xl p-4 text-center">
                    Belum ada sesi yang dapat dibentuk dari parameter saat ini.
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-gray-100">
              <p className="text-[11px] text-gray-500">
                Data akan disimpan ke tabel <code>jadwal</code> &amp; <code>jadwal_asesor</code> Google Sheets dengan validasi konflik server Apps Script.
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSimulationModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-xl"
                >
                  Tutup &amp; Ubah Parameter
                </button>
                <button
                  type="button"
                  disabled={savingBatch || !simulationResult.canSave}
                  onClick={() => void handleConfirmSaveSimulation()}
                  className="px-5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-45 disabled:cursor-not-allowed rounded-xl shadow-md flex items-center gap-1.5"
                >
                  {savingBatch ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" /> Menyimpan...
                    </>
                  ) : (
                    <>
                      <CheckSquare className="w-4 h-4" /> Simpan Jadwal ke Google Sheets
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MANUAL ADD / EDIT JADWAL MODAL */}
      {addModalOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) handleAttemptCloseManualModal();
          }}
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3 gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <h3 className="font-bold text-gray-900 text-base">
                  {modalMode === 'edit' ? 'Edit Jadwal Uji Kompetensi' : 'Tambah Jadwal Uji Manual'}
                </h3>
                {isManualDirty && (
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-700">
                    <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    Perubahan belum disimpan
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={handleAttemptCloseManualModal}
                className="text-gray-400 hover:text-gray-600 text-lg font-bold"
              >
                ✕
              </button>
            </div>

            {manualValidationErrors.length > 0 && (
              <div className="bg-rose-50 border border-rose-200 text-rose-800 px-3.5 py-2.5 rounded-xl text-xs space-y-1">
                {manualValidationErrors.map((err, idx) => (
                  <p key={idx} className="flex items-start gap-1.5 font-medium">
                    <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
                    <span>{err}</span>
                  </p>
                ))}
              </div>
            )}

            <form onSubmit={handleSaveManualJadwal} className="space-y-3 text-xs max-h-[75vh] overflow-y-auto pr-1">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Kode Jadwal</label>
                  <input
                    type="text"
                    value={manualForm.kodeJadwal}
                    onChange={(e) => setManualForm({ ...manualForm, kodeJadwal: e.target.value })}
                    placeholder="UK-2026-0901"
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Tanggal Uji *</label>
                  <input
                    type="date"
                    required
                    value={manualForm.tanggalUji}
                    onChange={(e) => setManualForm({ ...manualForm, tanggalUji: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Waktu Mulai</label>
                  <input
                    type="time"
                    value={manualForm.waktuMulai}
                    onChange={(e) => setManualForm({ ...manualForm, waktuMulai: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Waktu Selesai</label>
                  <input
                    type="time"
                    value={manualForm.waktuSelesai}
                    onChange={(e) => setManualForm({ ...manualForm, waktuSelesai: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Status</label>
                  <select
                    value={manualForm.status}
                    onChange={(e) =>
                      setManualForm({ ...manualForm, status: e.target.value as JadwalUji['status'] })
                    }
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl"
                  >
                    <option value="Buka">Buka</option>
                    <option value="Mendatang">Mendatang</option>
                    <option value="Berlangsung">Berlangsung</option>
                    <option value="Selesai">Selesai</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Nama Kegiatan *</label>
                <input
                  type="text"
                  required
                  value={manualForm.namaKegiatan}
                  onChange={(e) => setManualForm({ ...manualForm, namaKegiatan: e.target.value })}
                  placeholder="Uji Kompetensi Gelombang V 2026"
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl"
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Skema Sertifikasi Uji *</label>
                {skemaList.length > 0 ? (
                  <select
                    required
                    value={manualForm.skemaId}
                    onChange={(e) => {
                      const nextSkema = skemaList.find((s) => s.id === e.target.value) || null;
                      const { eligible } = getEligibleAsesorsForSkema({
                        skema: nextSkema,
                        asesorList,
                        asesorSkemaList,
                        skemaList,
                        referenceDate: manualForm.tanggalUji
                      });
                      const firstEligible = eligible[0]?.asesor;
                      setManualForm({
                        ...manualForm,
                        skemaId: nextSkema?.id || '',
                        namaSkema: nextSkema?.namaSkema || '',
                        asesorId: firstEligible?.id || '',
                        asesorName: firstEligible?.nama || ''
                      });
                    }}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl"
                  >
                    <option value="">-- Pilih Skema Sertifikasi --</option>
                    {skemaList
                      .filter(
                        (s) =>
                          s.status === 'Aktif' ||
                          (modalMode === 'edit' && s.id === manualForm.skemaId)
                      )
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.kodeSkema ? `${s.kodeSkema} · ` : ''}
                          {s.namaSkema}
                          {s.status === 'Nonaktif' ? ' (Nonaktif - Riwayat)' : ''}
                        </option>
                      ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={manualForm.namaSkema}
                    onChange={(e) => setManualForm({ ...manualForm, namaSkema: e.target.value })}
                    placeholder="Nama skema sertifikasi"
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl"
                  />
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    Asesor Penguji Kompeten *
                  </label>
                  {asesorList.length > 0 ? (
                    <select
                      required
                      value={manualForm.asesorId}
                      onChange={(e) => {
                        const matched = asesorList.find((a) => a.id === e.target.value);
                        setManualForm({
                          ...manualForm,
                          asesorId: matched?.id || '',
                          asesorName: matched?.nama || ''
                        });
                      }}
                      className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl"
                    >
                      <option value="">-- Pilih Asesor Sesuai Skema --</option>
                      {manualModalEligibility.eligible.map((item) => (
                        <option key={item.asesor.id} value={item.asesor.id}>
                          {item.asesor.nama} (Valid s.d. {item.expiryDate || item.metExpiryDate || '-'})
                        </option>
                      ))}
                      {manualModalEligibility.ineligible.map((bad) => (
                        <option key={bad.asesor.id} value={bad.asesor.id} disabled>
                          {bad.asesor.nama} — [{bad.reason}]
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      required
                      value={manualForm.asesorName}
                      onChange={(e) => setManualForm({ ...manualForm, asesorName: e.target.value })}
                      className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl"
                    />
                  )}
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Kuota Peserta</label>
                  <input
                    type="number"
                    min={1}
                    value={manualForm.kuota}
                    onChange={(e) =>
                      setManualForm({ ...manualForm, kuota: Number(e.target.value) || 20 })
                    }
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl tabular-nums"
                  />
                </div>
              </div>

              {selectedManualAsesor && (
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2 text-[11px] text-emerald-900 flex items-start gap-2">
                  <Award className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">Asesor Terpilih ({selectedManualAsesor.noReg}):</p>
                    <p>
                      {manualModalSkema
                        ? `${manualModalSkema.kodeSkema} · ${manualModalSkema.namaSkema}`
                        : selectedManualAsesor.kompetensiTeknisSkema ||
                          selectedManualAsesor.bidangKeahlian}
                    </p>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Tempat Uji Kompetensi (TUK) *</label>
                  {tukList.length > 0 ? (
                    <select
                      required
                      value={manualForm.tukId || manualForm.tuk}
                      onChange={(e) => {
                        const t = tukList.find((item) => item.id === e.target.value);
                        setManualForm({
                          ...manualForm,
                          tukId: t?.id || '',
                          tuk: t?.namaTUK || e.target.value,
                          ruang: t?.ruangList?.[0] || manualForm.ruang
                        });
                      }}
                      className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl"
                    >
                      {tukList.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.namaTUK} (Kapasitas {t.kapasitas})
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={manualForm.tuk}
                      onChange={(e) => setManualForm({ ...manualForm, tuk: e.target.value })}
                      className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl"
                    />
                  )}
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Ruangan / Lab (Opsional)</label>
                  <input
                    type="text"
                    value={manualForm.ruang}
                    onChange={(e) => setManualForm({ ...manualForm, ruang: e.target.value })}
                    placeholder="Contoh: Lab Komputer A3"
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-gray-100 flex items-center justify-between gap-2">
                <div>
                  {isManualDirty && (
                    <span className="text-[11px] font-medium text-amber-700 flex items-center gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      Ada perubahan yang belum disimpan
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleAttemptCloseManualModal}
                    className="px-4 py-2 font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-xl"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-md"
                  >
                    {modalMode === 'edit' ? 'Simpan Perubahan' : 'Simpan Jadwal'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      <SweetAlert
        isOpen={confirmCloseManualOpen}
        type="confirm"
        title="Perubahan Belum Disimpan"
        message="Anda memiliki perubahan pada jadwal yang belum disimpan. Tutup formulir tanpa menyimpan perubahan?"
        confirmText="Ya, Tutup"
        cancelText="Kembali Edit"
        onConfirm={() => {
          setAddModalOpen(false);
        }}
        onClose={() => setConfirmCloseManualOpen(false)}
      />

      <SweetAlert
        isOpen={Boolean(deleteTargetId)}
        type="confirm"
        title="Hapus Jadwal Uji"
        message="Apakah Anda yakin ingin menghapus jadwal uji kompetensi ini?"
        confirmText="Ya, Hapus!"
        cancelText="Batal"
        onConfirm={() => {
          if (deleteTargetId) {
            setJadwalList(jadwalList.filter((j) => j.id !== deleteTargetId));
            setDeleteTargetId(null);
            setSuccessMessage('Jadwal berhasil dihapus.');
            setSuccessAlertOpen(true);
          }
        }}
        onClose={() => setDeleteTargetId(null)}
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
