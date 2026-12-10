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
  FileCheck2
} from 'lucide-react';
import { Asesi, Asesor, JadwalUji, TUK } from '../../types';
import {
  parseAsesiExcelFile,
  downloadAsesiTemplateXls,
  generateAutoSchedulesFromAsesi,
  exportJadwalToXls,
  computeDailySessionSlots,
  findAsesorByName
} from '../../utils/excelAsesiJadwal';
import { SweetAlert } from '../common/SweetAlert';

interface JadwalOtomatisViewProps {
  asesiList: Asesi[];
  setAsesiList: React.Dispatch<React.SetStateAction<Asesi[]>>;
  jadwalList: JadwalUji[];
  setJadwalList: React.Dispatch<React.SetStateAction<JadwalUji[]>>;
  tukList: TUK[];
  asesorList?: Asesor[];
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
  onNavigateToAsesi,
  onCreateSuratTugas
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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
  const [groupByLsp, setGroupByLsp] = useState(true);
  const [replacePreviousAuto, setReplacePreviousAuto] = useState(true);
  const [namaPrefix, setNamaPrefix] = useState('Uji Kompetensi Otomatis');

  // Expanded schedule row to view assigned Asesi
  const [expandedJadwalId, setExpandedJadwalId] = useState<string | null>(null);

  // Manual Add / Edit Jadwal Modal
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'add' | 'edit'>('add');
  const [editingJadwalId, setEditingJadwalId] = useState<string | null>(null);
  const defaultAsesor = asesorList[0];
  const buildDefaultManualForm = () => ({
    kodeJadwal: '',
    namaKegiatan: '',
    namaSkema: defaultAsesor?.kompetensiTeknisSkema || '',
    tuk: tukList[0]?.namaTUK || 'TUK Mandiri Kampus A UNINDRA',
    tanggalUji: new Date(Date.now() + 86400000 * 5).toISOString().slice(0, 10),
    waktuMulai: '08:00',
    waktuSelesai: '12:00',
    kuota: 25,
    asesorName: defaultAsesor?.nama || 'Dr. Ir. Hendra Saputra, M.T.',
    status: 'Buka' as JadwalUji['status']
  });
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

  const verifiedCount = verifiedAsesi.length;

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

  // Summarize Asesor Penguji & their owned certification schemes alongside eligible Asesi counts
  const asesorSummaryList = useMemo(() => {
    const sourceAsesi = onlyVerified ? verifiedAsesi : asesiList;
    const countByAsesor = new Map<string, number>();

    sourceAsesi.forEach((a) => {
      const name = (a.asesorPenguji || 'Tim Asesor LSP').trim();
      countByAsesor.set(name, (countByAsesor.get(name) || 0) + 1);
    });

    const summaryMap = new Map<
      string,
      {
        nama: string;
        noReg?: string;
        kodeSkema?: string;
        skema?: string;
        status?: string;
        asesiCount: number;
      }
    >();

    // Seed from assigned Asesi first so all active groups appear
    countByAsesor.forEach((count, name) => {
      const matched = findAsesorByName(name, asesorList);
      const key = (matched?.nama || name).trim().toLowerCase();
      const existing = summaryMap.get(key);
      summaryMap.set(key, {
        nama: matched?.nama || name,
        noReg: matched?.noReg || matched?.nomerMet,
        kodeSkema: matched?.kompetensiTeknisKodeSkema,
        skema: matched?.kompetensiTeknisSkema || matched?.bidangKeahlian,
        status: matched?.status,
        asesiCount: (existing?.asesiCount || 0) + count
      });
    });

    // Include any other registered Asesor from Master Asesor
    asesorList.forEach((asr) => {
      const key = asr.nama.trim().toLowerCase();
      if (!summaryMap.has(key)) {
        summaryMap.set(key, {
          nama: asr.nama,
          noReg: asr.noReg || asr.nomerMet,
          kodeSkema: asr.kompetensiTeknisKodeSkema,
          skema: asr.kompetensiTeknisSkema || asr.bidangKeahlian,
          status: asr.status,
          asesiCount: 0
        });
      }
    });

    return Array.from(summaryMap.values()).sort((a, b) => b.asesiCount - a.asesiCount);
  }, [asesiList, verifiedAsesi, onlyVerified, asesorList]);

  const resolveScheduleAsesorMeta = (j: JadwalUji) => {
    const matched = findAsesorByName(j.asesorName, asesorList);
    const kodeSkema = j.asesorKodeSkema || matched?.kompetensiTeknisKodeSkema;
    const namaSkema =
      j.asesorSkema || matched?.kompetensiTeknisSkema || matched?.bidangKeahlian;
    return {
      kodeSkema,
      namaSkema,
      noReg: matched?.noReg || matched?.nomerMet
    };
  };

  const buildScheduleOptions = () => ({
    tanggalMulai,
    kuotaPerSesi,
    tukList,
    selectedTukName: selectedTuk,
    onlyVerified,
    groupByLsp,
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

  const handleGenerateAuto = () => {
    setErrorMsg('');
    const generated = generateAutoSchedulesFromAsesi(asesiList, buildScheduleOptions());

    if (generated.length === 0) {
      setErrorMsg(
        'Tidak ada asesi yang memenuhi kriteria untuk dijadwalkan. Pastikan ada data asesi (atau nonaktifkan filter hanya terverifikasi).'
      );
      return;
    }

    setJadwalList((prev) => {
      const base = replacePreviousAuto ? prev.filter((j) => !j.autoGenerated) : prev;
      return [...generated, ...base];
    });

    setExpandedJadwalId(generated[0]?.id || null);
    setSuccessMessage(
      `Berhasil membuat ${generated.length} jadwal ujian otomatis (${slotPreview.slots.length} sesi/hari, durasi ${durasiMenit} mnt, kapasitas ${kuotaPerSesi}/sesi) untuk ${generated.reduce((sum, j) => sum + j.terdaftar, 0)} asesi!`
    );
    setSuccessAlertOpen(true);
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

      const generated = generateAutoSchedulesFromAsesi(imported, buildScheduleOptions());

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
    setManualForm(next);
    setInitialManualForm(next);
    setAddModalOpen(true);
  };

  const handleOpenEditJadwal = (j: JadwalUji) => {
    const next = {
      kodeJadwal: j.kodeJadwal || '',
      namaKegiatan: j.namaKegiatan || '',
      namaSkema: j.namaSkema || j.asesorSkema || '',
      tuk: j.tuk || tukList[0]?.namaTUK || 'TUK Mandiri Kampus A UNINDRA',
      tanggalUji: j.tanggalUji || new Date().toISOString().slice(0, 10),
      waktuMulai: j.waktuMulai || '08:00',
      waktuSelesai: j.waktuSelesai || '12:00',
      kuota: Number(j.kuota) || 20,
      asesorName: j.asesorName || defaultAsesor?.nama || '',
      status: j.status || 'Buka'
    };
    setModalMode('edit');
    setEditingJadwalId(j.id);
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

  const handleSaveManualJadwal = (e: React.FormEvent) => {
    e.preventDefault();
    const matched = findAsesorByName(manualForm.asesorName, asesorList);
    const asesorKodeSkema = matched?.kompetensiTeknisKodeSkema;
    const asesorSkema = matched?.kompetensiTeknisSkema || matched?.bidangKeahlian;

    if (modalMode === 'edit' && editingJadwalId) {
      setJadwalList((prev) =>
        prev.map((item) =>
          item.id === editingJadwalId
            ? {
                ...item,
                kodeJadwal: manualForm.kodeJadwal || item.kodeJadwal,
                namaKegiatan: manualForm.namaKegiatan,
                namaSkema: manualForm.namaSkema || asesorSkema || item.namaSkema,
                tuk: manualForm.tuk,
                tanggalUji: manualForm.tanggalUji,
                waktuMulai: manualForm.waktuMulai,
                waktuSelesai: manualForm.waktuSelesai,
                kuota: Number(manualForm.kuota) || 20,
                asesorName: manualForm.asesorName,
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
      namaSkema: manualForm.namaSkema || asesorSkema || 'LSP P1 UNINDRA',
      tuk: manualForm.tuk,
      tanggalUji: manualForm.tanggalUji,
      waktuMulai: manualForm.waktuMulai,
      waktuSelesai: manualForm.waktuSelesai,
      kuota: Number(manualForm.kuota) || 25,
      terdaftar: 0,
      asesorName: manualForm.asesorName,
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

  const selectedManualAsesor = findAsesorByName(manualForm.asesorName, asesorList);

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
              <Sparkles className="w-5 h-5 text-amber-400" /> Generator Jadwal Otomatis dari Data Asesi
            </h3>
            <p className="text-xs text-slate-300 tabular-nums">
              Total Asesi tersedia: <strong>{asesiList.length}</strong> ({verifiedCount} berstatus Terverifikasi) · Slot aktif: <strong>{slotPreview.slots.length} sesi/hari</strong> · Kapasitas <strong>{kuotaPerSesi} peserta/sesi</strong>.
            </p>
          </div>
          <button
            onClick={handleGenerateAuto}
            className="px-5 py-2.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-extrabold rounded-xl text-xs shadow-lg transition-all flex items-center gap-2 shrink-0 whitespace-nowrap"
          >
            <CalendarPlus className="w-4 h-4" /> Generate Jadwal Otomatis
          </button>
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
              <option value="AUTO">Rotasi Otomatis ({tukList.length} TUK)</option>
              {tukList.map((t) => (
                <option key={t.id} value={t.namaTUK}>
                  {t.namaTUK}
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

        {/* Asesor Penguji & Owned Certification Schemes Summary */}
        {asesorSummaryList.length > 0 && (
          <div className="bg-white/5 border border-white/10 rounded-xl p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="font-semibold text-slate-200 flex items-center gap-1.5">
                <Award className="w-3.5 h-3.5 text-emerald-400" />
                Asesor Penguji &amp; Skema Kompetensi yang Dimiliki ({asesorSummaryList.length} Asesor)
              </span>
              <span className="text-slate-400">
                Setiap jadwal otomatis ditautkan dengan skema sertifikasi milik Asesor Penguji
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
              {asesorSummaryList.map((item) => {
                const estSessions =
                  item.asesiCount > 0 ? Math.ceil(item.asesiCount / Math.max(1, kuotaPerSesi)) : 0;
                return (
                  <div
                    key={item.nama}
                    className="bg-slate-900/60 border border-white/10 rounded-xl px-3 py-2.5 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="font-semibold text-white truncate flex items-center gap-1.5">
                        <UserCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <span className="truncate">{item.nama}</span>
                      </p>
                      <p className="text-[11px] text-slate-300 truncate">
                        {item.kodeSkema ? (
                          <span className="font-mono text-amber-300 mr-1.5">{item.kodeSkema}</span>
                        ) : null}
                        <span>{item.skema || 'Skema teknis belum diisi di Master Asesor'}</span>
                      </p>
                      {item.noReg && (
                        <p className="text-[10px] text-slate-400 font-mono truncate">
                          No. Reg: {item.noReg}
                        </p>
                      )}
                    </div>
                    <div className="text-right shrink-0 tabular-nums">
                      <p className="text-[11px] font-bold text-white">
                        {item.asesiCount} Asesi
                      </p>
                      <p className="text-[10px] text-slate-400">
                        {estSessions > 0 ? `${estSessions} sesi` : 'Cadangan'}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-6 text-xs text-slate-200 pt-1">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={onlyVerified}
              onChange={(e) => setOnlyVerified(e.target.checked)}
              className="rounded text-amber-500"
            />
            Hanya jadwalkan Asesi berstatus Terverifikasi
          </label>

          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={groupByLsp}
              onChange={(e) => setGroupByLsp(e.target.checked)}
              className="rounded text-amber-500"
            />
            Kelompokkan per Asesor Penguji &amp; LSP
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

            <form onSubmit={handleSaveManualJadwal} className="space-y-3 text-xs">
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

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Asesor Penguji *</label>
                  {asesorList.length > 0 ? (
                    <select
                      required
                      value={manualForm.asesorName}
                      onChange={(e) => {
                        const chosenName = e.target.value;
                        const matched = findAsesorByName(chosenName, asesorList);
                        setManualForm({
                          ...manualForm,
                          asesorName: chosenName,
                          namaSkema: matched?.kompetensiTeknisSkema || manualForm.namaSkema
                        });
                      }}
                      className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl"
                    >
                      {asesorList.map((a) => (
                        <option key={a.id} value={a.nama}>
                          {a.nama}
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
                    <p className="font-semibold">Skema Dimiliki Asesor:</p>
                    <p>
                      {selectedManualAsesor.kompetensiTeknisKodeSkema
                        ? `${selectedManualAsesor.kompetensiTeknisKodeSkema} · `
                        : ''}
                      {selectedManualAsesor.kompetensiTeknisSkema ||
                        selectedManualAsesor.bidangKeahlian}
                    </p>
                  </div>
                </div>
              )}

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Skema Sertifikasi Uji</label>
                <input
                  type="text"
                  value={manualForm.namaSkema}
                  onChange={(e) => setManualForm({ ...manualForm, namaSkema: e.target.value })}
                  placeholder="Nama skema sertifikasi"
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl"
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">TUK</label>
                <input
                  type="text"
                  value={manualForm.tuk}
                  onChange={(e) => setManualForm({ ...manualForm, tuk: e.target.value })}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl"
                />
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
