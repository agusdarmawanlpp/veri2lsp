import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  ArrowLeft,
  BookOpenCheck,
  Check,
  CheckCircle2,
  ClipboardList,
  Edit,
  FileSpreadsheet,
  Filter,
  Layers,
  Link2,
  Plus,
  Search,
  Settings2,
  Trash2,
  AlertTriangle,
  X
} from 'lucide-react';
import {
  FRIAKode,
  KUKItem,
  MasterMUK,
  MasterMUKInstrument,
  SkemaSertifikasi
} from '../../types';
import {
  FR_IA_CATALOG,
  METODE_ASESMEN_OPTIONS,
  extractAllKuksForSkema
} from '../../data/masterMukData';
import { SweetAlert } from '../common/SweetAlert';

interface MasterMukViewProps {
  skemaList: SkemaSertifikasi[];
  setSkemaList: React.Dispatch<React.SetStateAction<SkemaSertifikasi[]>>;
  masterMukList: MasterMUK[];
  onUpdateMasterMukList: (updated: MasterMUK[]) => void;
}

export const MasterMukView: React.FC<MasterMukViewProps> = ({
  skemaList,
  setSkemaList,
  masterMukList,
  onUpdateMasterMukList
}) => {
  // Directory state (View 1)
  const [selectedSkemaId, setSelectedSkemaId] = useState<string | null>(null);
  const [directorySearch, setDirectorySearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [mukStatusFilter, setMukStatusFilter] = useState<'ALL' | 'Aktif' | 'Revisi' | 'Draft'>('ALL');

  // Detail workspace state (View 2)
  const [activeTab, setActiveTab] = useState<'instruments' | 'matrix'>('instruments');
  const [instrumentSearch, setInstrumentSearch] = useState('');
  const [friaFilter, setFriaFilter] = useState<string>('ALL');
  const [matrixFilter, setMatrixFilter] = useState<'ALL' | 'UNMAPPED'>('ALL');
  const [matrixSearch, setMatrixSearch] = useState('');
  const [assignPopoverKukId, setAssignPopoverKukId] = useState<string | null>(null);

  // Modal: Edit Master MUK Header Info
  const [mukMetaModalOpen, setMukMetaModalOpen] = useState(false);
  const [mukMetaForm, setMukMetaForm] = useState<{
    kodeMuk: string;
    namaMuk: string;
    versi: string;
    penyusun: string;
    status: 'Aktif' | 'Revisi' | 'Draft';
    catatan: string;
  }>({
    kodeMuk: '',
    namaMuk: '',
    versi: '2026.1',
    penyusun: '',
    status: 'Aktif',
    catatan: ''
  });

  // Modal: Add / Edit Instrument FR.IA + Multi-KUK mapping
  const [instrumentModalOpen, setInstrumentModalOpen] = useState(false);
  const [editingInstrument, setEditingInstrument] = useState<MasterMUKInstrument | null>(null);
  const [instrumentForm, setInstrumentForm] = useState<{
    kodeInstrumen: string;
    jenisFRIA: FRIAKode;
    namaInstrumen: string;
    metodeAsesmen: string;
    durasiMenit: number;
    deskripsi: string;
    kukIds: string[];
  }>({
    kodeInstrumen: '',
    jenisFRIA: 'FR.IA.01',
    namaInstrumen: '',
    metodeAsesmen: 'Observasi Langsung',
    durasiMenit: 45,
    deskripsi: '',
    kukIds: []
  });
  const [modalKukSearch, setModalKukSearch] = useState('');
  const [instrumentFormError, setInstrumentFormError] = useState('');

  // Modal: Quick KUK Mapping for an existing instrument
  const [mappingModalInstrument, setMappingModalInstrument] = useState<MasterMUKInstrument | null>(null);
  const [mappingDraftKukIds, setMappingDraftKukIds] = useState<string[]>([]);
  const [mappingSearch, setMappingSearch] = useState('');

  // Modal: Add KUK inline to selected Skema
  const [addKukModalOpen, setAddKukModalOpen] = useState(false);
  const [newKukUnitId, setNewKukUnitId] = useState('');
  const [newKukKode, setNewKukKode] = useState('');
  const [newKukDeskripsi, setNewKukDeskripsi] = useState('');

  // Alerts
  const [deleteConfirmInstrumentId, setDeleteConfirmInstrumentId] = useState<string | null>(null);
  const [alertState, setAlertState] = useState<{
    open: boolean;
    type: 'success' | 'warning' | 'error' | 'info';
    title: string;
    message: string;
  }>({
    open: false,
    type: 'success',
    title: '',
    message: ''
  });

  const mukBySkemaId = useMemo(() => {
    const map = new Map<string, MasterMUK>();
    masterMukList.forEach((m) => map.set(m.skemaId, m));
    return map;
  }, [masterMukList]);

  const categories = useMemo(
    () => Array.from(new Set(skemaList.map((s) => s.kategori).filter(Boolean))),
    [skemaList]
  );

  // Global stats across all registered schemes
  const globalStats = useMemo(() => {
    let aktifMuk = 0;
    let totalInstruments = 0;
    let totalKuks = 0;
    let totalMappedKuks = 0;

    skemaList.forEach((skema) => {
      const muk = mukBySkemaId.get(skema.id);
      if (muk?.status === 'Aktif') aktifMuk += 1;
      const instruments = muk?.instruments || [];
      totalInstruments += instruments.length;

      const kuks = extractAllKuksForSkema(skema);
      totalKuks += kuks.length;
      const mappedSet = new Set<string>();
      instruments.forEach((ins) => ins.kukIds.forEach((kid) => mappedSet.add(kid)));
      totalMappedKuks += kuks.filter((k) => mappedSet.has(k.id)).length;
    });

    return {
      totalSkema: skemaList.length,
      aktifMuk,
      totalInstruments,
      totalKuks,
      totalMappedKuks
    };
  }, [skemaList, mukBySkemaId]);

  const filteredSkema = useMemo(() => {
    const q = directorySearch.trim().toLowerCase();
    return skemaList.filter((skema) => {
      const muk = mukBySkemaId.get(skema.id);
      if (categoryFilter !== 'ALL' && skema.kategori !== categoryFilter) return false;
      if (mukStatusFilter !== 'ALL' && (muk?.status || 'Draft') !== mukStatusFilter) return false;
      if (!q) return true;
      return (
        skema.kodeSkema.toLowerCase().includes(q) ||
        skema.namaSkema.toLowerCase().includes(q) ||
        skema.kategori.toLowerCase().includes(q) ||
        (muk?.kodeMuk || '').toLowerCase().includes(q) ||
        (muk?.namaMuk || '').toLowerCase().includes(q)
      );
    });
  }, [skemaList, mukBySkemaId, directorySearch, categoryFilter, mukStatusFilter]);

  const selectedSkema = useMemo(
    () => skemaList.find((s) => s.id === selectedSkemaId) || null,
    [skemaList, selectedSkemaId]
  );

  const selectedMuk = useMemo(
    () => (selectedSkema ? mukBySkemaId.get(selectedSkema.id) || null : null),
    [selectedSkema, mukBySkemaId]
  );

  const selectedSkemaKuks = useMemo(
    () => (selectedSkema ? extractAllKuksForSkema(selectedSkema) : []),
    [selectedSkema]
  );

  const kukByIdMap = useMemo(() => {
    const map = new Map<string, KUKItem>();
    selectedSkemaKuks.forEach((k) => map.set(k.id, k));
    return map;
  }, [selectedSkemaKuks]);

  const mappedKukSetForSelected = useMemo(() => {
    const set = new Set<string>();
    (selectedMuk?.instruments || []).forEach((ins) => {
      ins.kukIds.forEach((kid) => {
        if (kukByIdMap.has(kid)) set.add(kid);
      });
    });
    return set;
  }, [selectedMuk, kukByIdMap]);

  const instrumentsByKukId = useMemo(() => {
    const map = new Map<string, MasterMUKInstrument[]>();
    (selectedMuk?.instruments || []).forEach((ins) => {
      ins.kukIds.forEach((kid) => {
        const arr = map.get(kid) || [];
        arr.push(ins);
        map.set(kid, arr);
      });
    });
    return map;
  }, [selectedMuk]);

  const filteredInstruments = useMemo(() => {
    const list = selectedMuk?.instruments || [];
    const q = instrumentSearch.trim().toLowerCase();
    return list.filter((ins) => {
      if (friaFilter !== 'ALL' && ins.jenisFRIA !== friaFilter) return false;
      if (!q) return true;
      const mappedKukText = ins.kukIds
        .map((id) => {
          const k = kukByIdMap.get(id);
          return k ? `${k.kodeKuk} ${k.deskripsi} ${k.kodeUnit}` : '';
        })
        .join(' ')
        .toLowerCase();
      return (
        ins.kodeInstrumen.toLowerCase().includes(q) ||
        ins.jenisFRIA.toLowerCase().includes(q) ||
        ins.namaInstrumen.toLowerCase().includes(q) ||
        ins.metodeAsesmen.toLowerCase().includes(q) ||
        mappedKukText.includes(q)
      );
    });
  }, [selectedMuk, instrumentSearch, friaFilter, kukByIdMap]);

  const updateSelectedMuk = (updater: (muk: MasterMUK) => MasterMUK) => {
    if (!selectedMuk) return;
    const updatedList = masterMukList.map((m) =>
      m.id === selectedMuk.id ? updater(m) : m
    );
    onUpdateMasterMukList(updatedList);
  };

  const openMukMetaModal = () => {
    if (!selectedMuk) return;
    setMukMetaForm({
      kodeMuk: selectedMuk.kodeMuk,
      namaMuk: selectedMuk.namaMuk,
      versi: selectedMuk.versi,
      penyusun: selectedMuk.penyusun,
      status: selectedMuk.status,
      catatan: selectedMuk.catatan || ''
    });
    setMukMetaModalOpen(true);
  };

  const handleSaveMukMeta = (e: React.FormEvent) => {
    e.preventDefault();
    updateSelectedMuk((muk) => ({
      ...muk,
      ...mukMetaForm,
      updatedAt: new Date().toISOString().slice(0, 10)
    }));
    setMukMetaModalOpen(false);
    setAlertState({
      open: true,
      type: 'success',
      title: 'Info Master MUK Diperbarui',
      message: `Metadata ${mukMetaForm.kodeMuk} berhasil disimpan.`
    });
  };

  const suggestInstrumentCode = (jenis: FRIAKode) => {
    const shortSkema = selectedSkema?.kodeSkema.split('-').slice(-2).join('-') || 'SKM';
    const existingCount =
      (selectedMuk?.instruments || []).filter((i) => i.jenisFRIA === jenis).length + 1;
    const friaShort = jenis.replace('FR.', '');
    return `${friaShort}-${shortSkema}-0${existingCount}`;
  };

  const openAddInstrumentModal = () => {
    const defaultJenis: FRIAKode = 'FR.IA.01';
    const catalog = FR_IA_CATALOG.find((c) => c.kode === defaultJenis);
    setEditingInstrument(null);
    setInstrumentForm({
      kodeInstrumen: suggestInstrumentCode(defaultJenis),
      jenisFRIA: defaultJenis,
      namaInstrumen: '',
      metodeAsesmen: catalog?.defaultMetode || 'Observasi Langsung',
      durasiMenit: 60,
      deskripsi: '',
      kukIds: []
    });
    setModalKukSearch('');
    setInstrumentFormError('');
    setInstrumentModalOpen(true);
  };

  const openEditInstrumentModal = (ins: MasterMUKInstrument) => {
    setEditingInstrument(ins);
    setInstrumentForm({
      kodeInstrumen: ins.kodeInstrumen,
      jenisFRIA: ins.jenisFRIA,
      namaInstrumen: ins.namaInstrumen,
      metodeAsesmen: ins.metodeAsesmen,
      durasiMenit: ins.durasiMenit || 45,
      deskripsi: ins.deskripsi || '',
      kukIds: [...ins.kukIds]
    });
    setModalKukSearch('');
    setInstrumentFormError('');
    setInstrumentModalOpen(true);
  };

  const handleSaveInstrument = (e: React.FormEvent) => {
    e.preventDefault();
    if (!instrumentForm.namaInstrumen.trim()) {
      setInstrumentFormError('Nama instrumen FR.IA wajib diisi.');
      return;
    }
    if (selectedSkemaKuks.length > 0 && instrumentForm.kukIds.length === 0) {
      setInstrumentFormError('Pilih minimal 1 KUK untuk dipetakan ke instrumen FR.IA ini.');
      return;
    }

    const today = new Date().toISOString().slice(0, 10);

    if (editingInstrument) {
      updateSelectedMuk((muk) => ({
        ...muk,
        updatedAt: today,
        instruments: muk.instruments.map((ins) =>
          ins.id === editingInstrument.id
            ? {
                ...ins,
                kodeInstrumen: instrumentForm.kodeInstrumen.trim(),
                jenisFRIA: instrumentForm.jenisFRIA,
                namaInstrumen: instrumentForm.namaInstrumen.trim(),
                metodeAsesmen: instrumentForm.metodeAsesmen,
                durasiMenit: Number(instrumentForm.durasiMenit) || 0,
                deskripsi: instrumentForm.deskripsi.trim(),
                kukIds: instrumentForm.kukIds,
                updatedAt: today
              }
            : ins
        )
      }));
      setAlertState({
        open: true,
        type: 'success',
        title: 'Instrumen FR.IA Diperbarui',
        message: `${instrumentForm.jenisFRIA} (${instrumentForm.kodeInstrumen}) berhasil diperbarui dengan ${instrumentForm.kukIds.length} KUK terpetakan.`
      });
    } else {
      const newInstrument: MasterMUKInstrument = {
        id: `INS-${Date.now()}`,
        kodeInstrumen: instrumentForm.kodeInstrumen.trim() || suggestInstrumentCode(instrumentForm.jenisFRIA),
        jenisFRIA: instrumentForm.jenisFRIA,
        namaInstrumen: instrumentForm.namaInstrumen.trim(),
        metodeAsesmen: instrumentForm.metodeAsesmen,
        durasiMenit: Number(instrumentForm.durasiMenit) || 0,
        deskripsi: instrumentForm.deskripsi.trim(),
        kukIds: instrumentForm.kukIds,
        updatedAt: today
      };
      updateSelectedMuk((muk) => ({
        ...muk,
        updatedAt: today,
        instruments: [newInstrument, ...muk.instruments]
      }));
      setAlertState({
        open: true,
        type: 'success',
        title: 'Instrumen FR.IA Ditambahkan',
        message: `${newInstrument.jenisFRIA} berhasil ditambahkan ke Master MUK dan dipetakan ke ${newInstrument.kukIds.length} KUK.`
      });
    }

    setInstrumentModalOpen(false);
  };

  const handleDeleteInstrument = () => {
    if (!deleteConfirmInstrumentId) return;
    const today = new Date().toISOString().slice(0, 10);
    updateSelectedMuk((muk) => ({
      ...muk,
      updatedAt: today,
      instruments: muk.instruments.filter((ins) => ins.id !== deleteConfirmInstrumentId)
    }));
    setDeleteConfirmInstrumentId(null);
    setAlertState({
      open: true,
      type: 'success',
      title: 'Instrumen Dihapus',
      message: 'Instrumen FR.IA telah dihapus dari Master MUK skema ini.'
    });
  };

  const openQuickMappingModal = (ins: MasterMUKInstrument) => {
    setMappingModalInstrument(ins);
    setMappingDraftKukIds([...ins.kukIds]);
    setMappingSearch('');
  };

  const handleSaveQuickMapping = () => {
    if (!mappingModalInstrument) return;
    if (selectedSkemaKuks.length > 0 && mappingDraftKukIds.length === 0) {
      setAlertState({
        open: true,
        type: 'warning',
        title: 'Pemetaan KUK Kosong',
        message: 'Setiap instrumen FR.IA harus dipetakan ke minimal satu KUK.'
      });
      return;
    }

    const today = new Date().toISOString().slice(0, 10);
    updateSelectedMuk((muk) => ({
      ...muk,
      updatedAt: today,
      instruments: muk.instruments.map((ins) =>
        ins.id === mappingModalInstrument.id
          ? { ...ins, kukIds: mappingDraftKukIds, updatedAt: today }
          : ins
      )
    }));
    setMappingModalInstrument(null);
    setAlertState({
      open: true,
      type: 'success',
      title: 'Pemetaan KUK Tersimpan',
      message: `Instrumen ${mappingModalInstrument.kodeInstrumen} kini terpetakan ke ${mappingDraftKukIds.length} KUK.`
    });
  };

  const toggleKukOnInstrumentFromMatrix = (instrumentId: string, kukId: string) => {
    const today = new Date().toISOString().slice(0, 10);
    updateSelectedMuk((muk) => ({
      ...muk,
      updatedAt: today,
      instruments: muk.instruments.map((ins) => {
        if (ins.id !== instrumentId) return ins;
        const exists = ins.kukIds.includes(kukId);
        return {
          ...ins,
          kukIds: exists ? ins.kukIds.filter((id) => id !== kukId) : [...ins.kukIds, kukId],
          updatedAt: today
        };
      })
    }));
  };

  const handleOpenAddKukModal = () => {
    if (!selectedSkema) return;
    const firstUnit = selectedSkema.unitKompetensiList?.[0];
    setNewKukUnitId(firstUnit?.id || '');
    setNewKukKode('');
    setNewKukDeskripsi('');
    setAddKukModalOpen(true);
  };

  const handleSaveNewKuk = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSkema || !newKukUnitId || !newKukKode.trim() || !newKukDeskripsi.trim()) return;

    const newKukId = `KUK-${Date.now()}`;
    setSkemaList((prev) =>
      prev.map((sk) => {
        if (sk.id !== selectedSkema.id) return sk;
        return {
          ...sk,
          unitKompetensiList: (sk.unitKompetensiList || []).map((u) => {
            if (u.id !== newKukUnitId) return u;
            const existingElements = u.elemenList && u.elemenList.length > 0
              ? u.elemenList
              : [
                  {
                    id: `EL-${u.id}-01`,
                    kodeElemen: '01',
                    namaElemen: `Elemen Utama ${u.judulUnit}`,
                    kukList: []
                  }
                ];
            const firstEl = existingElements[0];
            const updatedFirstEl = {
              ...firstEl,
              kukList: [
                ...firstEl.kukList,
                {
                  id: newKukId,
                  kodeKuk: newKukKode.trim(),
                  deskripsi: newKukDeskripsi.trim(),
                  elemenId: firstEl.id,
                  unitId: u.id
                }
              ]
            };
            return {
              ...u,
              jumlahElemen: existingElements.length,
              elemenList: [updatedFirstEl, ...existingElements.slice(1)]
            };
          })
        };
      })
    );

    setAddKukModalOpen(false);
    setAlertState({
      open: true,
      type: 'success',
      title: 'KUK Baru Ditambahkan',
      message: `KUK ${newKukKode.trim()} telah ditambahkan ke unit kompetensi skema.`
    });
  };

  const handleExportDirectoryExcel = () => {
    const rows = skemaList.map((skema, idx) => {
      const muk = mukBySkemaId.get(skema.id);
      const kuks = extractAllKuksForSkema(skema);
      const mappedSet = new Set<string>();
      (muk?.instruments || []).forEach((ins) => ins.kukIds.forEach((kid) => mappedSet.add(kid)));
      const mappedCount = kuks.filter((k) => mappedSet.has(k.id)).length;
      return {
        No: idx + 1,
        'Kode Skema': skema.kodeSkema,
        'Nama Skema Sertifikasi': skema.namaSkema,
        Kategori: skema.kategori,
        'Kode Master MUK': muk?.kodeMuk || '-',
        'Nama Master MUK': muk?.namaMuk || '-',
        Versi: muk?.versi || '-',
        Status: muk?.status || 'Draft',
        'Jumlah Instrumen FR.IA': muk?.instruments.length || 0,
        'Daftar FR.IA': Array.from(new Set((muk?.instruments || []).map((i) => i.jenisFRIA))).join(', ') || '-',
        'KUK Terpetakan': mappedCount,
        'Total KUK Skema': kuks.length
      };
    });

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Rekap Master MUK');
    XLSX.writeFile(wb, 'Master_MUK_Seluruh_Skema_LSP_UNINDRA.xls', { bookType: 'biff8' });
  };

  const handleExportSingleMukExcel = () => {
    if (!selectedSkema || !selectedMuk) return;
    const instrumentRows = selectedMuk.instruments.map((ins, idx) => {
      const kukLabels = ins.kukIds
        .map((kid) => {
          const k = kukByIdMap.get(kid);
          return k ? `[${k.kodeUnit} · KUK ${k.kodeKuk}] ${k.deskripsi}` : kid;
        })
        .join(' | ');
      return {
        No: idx + 1,
        'Kode Instrumen': ins.kodeInstrumen,
        'Jenis Formulir': ins.jenisFRIA,
        'Nama Instrumen': ins.namaInstrumen,
        'Metode Asesmen': ins.metodeAsesmen,
        'Durasi (Menit)': ins.durasiMenit || 0,
        'Jumlah KUK Terpetakan': ins.kukIds.length,
        'Daftar KUK Terpetakan': kukLabels || '-'
      };
    });

    const matrixRows = selectedSkemaKuks.map((k, idx) => {
      const mapped = instrumentsByKukId.get(k.id) || [];
      return {
        No: idx + 1,
        'Kode Unit': k.kodeUnit || '-',
        'Judul Unit': k.judulUnit || '-',
        'Elemen': `${k.kodeElemen}. ${k.namaElemen}`,
        'Kode KUK': k.kodeKuk,
        'Deskripsi KUK': k.deskripsi,
        'Jumlah FR.IA': mapped.length,
        'Instrumen FR.IA Terpetakan': mapped.map((i) => `${i.jenisFRIA} (${i.kodeInstrumen})`).join(', ') || 'Belum Dipetakan'
      };
    });

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(instrumentRows), 'Instrumen FR.IA');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(matrixRows), 'Matriks KUK');
    const safeKode = selectedSkema.kodeSkema.replace(/[^a-zA-Z0-9_-]+/g, '_');
    XLSX.writeFile(wb, `Master_MUK_${safeKode}.xls`, { bookType: 'biff8' });
  };

  const renderStatusText = (status: 'Aktif' | 'Revisi' | 'Draft') => {
    if (status === 'Aktif') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          Aktif
        </span>
      );
    }
    if (status === 'Revisi') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
          <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
          Revisi
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
        <ClipboardList className="w-3.5 h-3.5 text-slate-500 shrink-0" />
        Draft
      </span>
    );
  };

  // Helper to render Unit -> Elemen -> KUK checkbox tree inside modals
  const renderKukSelectorTree = (
    selectedIds: string[],
    onToggle: (kukId: string) => void,
    searchTerm: string
  ) => {
    if (!selectedSkema) return null;
    const units = selectedSkema.unitKompetensiList || [];
    const q = searchTerm.trim().toLowerCase();

    if (units.length === 0) {
      return (
        <div className="p-6 text-center bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-600">
          Skema ini belum memiliki Unit Kompetensi dan KUK terdaftar.
        </div>
      );
    }

    return (
      <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
        {units.map((unit) => {
          const elemenList = unit.elemenList || [];
          const unitHasMatch =
            !q ||
            unit.kodeUnit.toLowerCase().includes(q) ||
            unit.judulUnit.toLowerCase().includes(q) ||
            elemenList.some((el) =>
              el.kukList.some(
                (k) =>
                  k.kodeKuk.toLowerCase().includes(q) ||
                  k.deskripsi.toLowerCase().includes(q)
              )
            );
          if (!unitHasMatch) return null;

          return (
            <div key={unit.id} className="border border-slate-200 rounded-xl overflow-hidden bg-white">
              <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                <div className="text-xs font-semibold text-slate-900">
                  <span className="font-mono text-[11px] text-blue-700 mr-2">{unit.kodeUnit}</span>
                  {unit.judulUnit}
                </div>
              </div>

              <div className="divide-y divide-slate-100">
                {elemenList.map((el) => {
                  const matchingKuks = el.kukList.filter(
                    (k) =>
                      !q ||
                      unit.kodeUnit.toLowerCase().includes(q) ||
                      unit.judulUnit.toLowerCase().includes(q) ||
                      el.namaElemen.toLowerCase().includes(q) ||
                      k.kodeKuk.toLowerCase().includes(q) ||
                      k.deskripsi.toLowerCase().includes(q)
                  );
                  if (matchingKuks.length === 0) return null;

                  return (
                    <div key={el.id} className="p-3 space-y-2">
                      <p className="text-[11px] font-semibold text-slate-600">
                        Elemen {el.kodeElemen}: {el.namaElemen}
                      </p>
                      <div className="space-y-1.5">
                        {matchingKuks.map((kuk) => {
                          const checked = selectedIds.includes(kuk.id);
                          return (
                            <label
                              key={kuk.id}
                              className={`flex items-start gap-2.5 p-2 rounded-lg border cursor-pointer transition-colors ${
                                checked
                                  ? 'bg-blue-50/70 border-blue-200 text-slate-900'
                                  : 'bg-white border-slate-200/80 hover:bg-slate-50 text-slate-700'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => onToggle(kuk.id)}
                                className="mt-0.5 rounded text-[#0D6EFD] focus:ring-[#0D6EFD]"
                              />
                              <div className="text-xs leading-relaxed">
                                <span className="font-mono font-bold text-[11px] text-blue-700 mr-1.5">
                                  KUK {kuk.kodeKuk}
                                </span>
                                <span>{kuk.deskripsi}</span>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  // =========================================================================
  // VIEW 2: WORKSPACE MASTER MUK PER SKEMA
  // =========================================================================
  if (selectedSkema && selectedMuk) {
    const coveragePct =
      selectedSkemaKuks.length > 0
        ? Math.round((mappedKukSetForSelected.size / selectedSkemaKuks.length) * 100)
        : 0;
    const unmappedKukCount = Math.max(selectedSkemaKuks.length - mappedKukSetForSelected.size, 0);

    return (
      <div className="space-y-6">
        {/* Top Bar & Breadcrumb */}
        <div className="bg-white p-6 rounded-xl border border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <button
                type="button"
                onClick={() => {
                  setSelectedSkemaId(null);
                  setAssignPopoverKukId(null);
                }}
                className="inline-flex items-center gap-1.5 font-semibold text-[#0D6EFD] hover:underline whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Semua Skema Sertifikasi
              </button>
              <span aria-hidden="true">/</span>
              <span className="font-mono">{selectedMuk.kodeMuk}</span>
              <span aria-hidden="true">·</span>
              <span>Versi {selectedMuk.versi}</span>
              <span aria-hidden="true">·</span>
              {renderStatusText(selectedMuk.status)}
            </div>

            <h2 className="text-xl font-bold text-slate-900 tracking-tight">
              {selectedSkema.namaSkema}
            </h2>
            <p className="text-xs text-slate-600">
              <span className="font-mono text-slate-700">{selectedSkema.kodeSkema}</span>
              <span className="mx-2 text-slate-300">·</span>
              <span>{selectedSkema.kategori}</span>
              <span className="mx-2 text-slate-300">·</span>
              <span>Penyusun: {selectedMuk.penyusun}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={openMukMetaModal}
              className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Settings2 className="w-3.5 h-3.5" /> Edit Info MUK
            </button>
            <button
              type="button"
              onClick={handleExportSingleMukExcel}
              className="px-3.5 py-2 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" /> Export Excel
            </button>
            <button
              type="button"
              onClick={openAddInstrumentModal}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#0D6EFD] hover:bg-blue-700 rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" /> Tambah Instrumen FR.IA
            </button>
          </div>
        </div>

        {/* Summary Metrics Strip */}
        <div className="bg-white rounded-xl border border-slate-200 grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
          <div className="p-4">
            <p className="text-xs text-slate-500">Unit Kompetensi Skema</p>
            <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
              {(selectedSkema.unitKompetensiList || []).length}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">Terdaftar pada skema ini</p>
          </div>
          <div className="p-4">
            <p className="text-xs text-slate-500">Instrumen FR.IA</p>
            <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
              {selectedMuk.instruments.length}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">Perangkat dalam Master MUK</p>
          </div>
          <div className="p-4">
            <p className="text-xs text-slate-500">Cakupan KUK Terpetakan</p>
            <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
              {mappedKukSetForSelected.size} / {selectedSkemaKuks.length}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {unmappedKukCount === 0
                ? 'Seluruh KUK telah memiliki instrumen'
                : `${unmappedKukCount} KUK belum dipetakan`}
            </p>
          </div>
          <div className="p-4">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Persentase Cakupan</span>
              <span className="font-mono font-bold text-slate-900 tabular-nums">{coveragePct}%</span>
            </div>
            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden mt-3">
              <div
                className={`h-full transition-all duration-300 ${
                  coveragePct === 100
                    ? 'bg-emerald-600'
                    : coveragePct >= 60
                    ? 'bg-[#0D6EFD]'
                    : 'bg-amber-500'
                }`}
                style={{ width: `${coveragePct}%` }}
              />
            </div>
            <p className="text-[11px] text-slate-500 mt-2">
              {selectedMuk.catatan || 'Master MUK siap digunakan pada asesmen'}
            </p>
          </div>
        </div>

        {/* Workspace Container with Tabs */}
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg self-start">
              <button
                type="button"
                onClick={() => setActiveTab('instruments')}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'instruments'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Daftar Instrumen FR.IA ({selectedMuk.instruments.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('matrix')}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'matrix'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Matriks Pemetaan KUK ({selectedSkemaKuks.length})
              </button>
            </div>

            {activeTab === 'instruments' ? (
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-full sm:w-64">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={instrumentSearch}
                    onChange={(e) => setInstrumentSearch(e.target.value)}
                    placeholder="Cari instrumen FR.IA atau KUK..."
                    className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0D6EFD] focus:bg-white"
                  />
                </div>
                <select
                  value={friaFilter}
                  onChange={(e) => setFriaFilter(e.target.value)}
                  className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg font-medium text-slate-700 focus:outline-none focus:border-[#0D6EFD]"
                >
                  <option value="ALL">Semua Formulir FR.IA</option>
                  {FR_IA_CATALOG.map((cat) => (
                    <option key={cat.kode} value={cat.kode}>
                      {cat.kode} — {cat.nama}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-full sm:w-56">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={matrixSearch}
                    onChange={(e) => setMatrixSearch(e.target.value)}
                    placeholder="Cari unit atau KUK..."
                    className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0D6EFD] focus:bg-white"
                  />
                </div>
                <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setMatrixFilter('ALL')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      matrixFilter === 'ALL'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Semua ({selectedSkemaKuks.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setMatrixFilter('UNMAPPED')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      matrixFilter === 'UNMAPPED'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Belum Terpetakan ({unmappedKukCount})
                  </button>
                </div>
                <button
                  type="button"
                  onClick={handleOpenAddKukModal}
                  className="px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" /> Tambah KUK
                </button>
              </div>
            )}
          </div>

          {/* TAB 1: DAFTAR INSTRUMEN FR.IA */}
          {activeTab === 'instruments' && (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase tracking-wider">
                    <th className="py-3 px-4 w-12 text-center">No</th>
                    <th className="py-3 px-4 w-40">Formulir & Kode</th>
                    <th className="py-3 px-4">Nama Instrumen & Metode</th>
                    <th className="py-3 px-4 w-96">Pemetaan KUK</th>
                    <th className="py-3 px-4 text-right w-44">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs text-slate-800">
                  {filteredInstruments.length > 0 ? (
                    filteredInstruments.map((ins, idx) => {
                      const mappedKuks = ins.kukIds
                        .map((kid) => kukByIdMap.get(kid))
                        .filter(Boolean) as KUKItem[];

                      return (
                        <tr key={ins.id} className="hover:bg-slate-50/80 transition-colors align-top">
                          <td className="py-3.5 px-4 text-center font-mono text-slate-500 tabular-nums">
                            {idx + 1}
                          </td>
                          <td className="py-3.5 px-4 space-y-1">
                            <p className="font-mono font-bold text-[#0D6EFD]">{ins.jenisFRIA}</p>
                            <p className="font-mono text-[11px] text-slate-500">{ins.kodeInstrumen}</p>
                          </td>
                          <td className="py-3.5 px-4 space-y-1">
                            <p className="font-semibold text-slate-900">{ins.namaInstrumen}</p>
                            <p className="text-[11px] text-slate-500">
                              <span>{ins.metodeAsesmen}</span>
                              {ins.durasiMenit ? (
                                <>
                                  <span className="mx-1.5">·</span>
                                  <span className="tabular-nums">{ins.durasiMenit} menit</span>
                                </>
                              ) : null}
                            </p>
                            {ins.deskripsi && (
                              <p className="text-[11px] text-slate-600 leading-relaxed max-w-xl">
                                {ins.deskripsi}
                              </p>
                            )}
                          </td>
                          <td className="py-3.5 px-4 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-semibold text-slate-700 tabular-nums">
                                {mappedKuks.length} KUK terpetakan
                              </span>
                              <button
                                type="button"
                                onClick={() => openQuickMappingModal(ins)}
                                className="text-[11px] font-semibold text-[#0D6EFD] hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                              >
                                <Link2 className="w-3 h-3" /> Atur KUK
                              </button>
                            </div>
                            {mappedKuks.length > 0 ? (
                              <ul className="space-y-1">
                                {mappedKuks.slice(0, 3).map((k) => (
                                  <li
                                    key={k.id}
                                    className="text-[11px] text-slate-600 leading-snug truncate max-w-sm"
                                    title={`${k.kodeUnit} · KUK ${k.kodeKuk}: ${k.deskripsi}`}
                                  >
                                    <span className="font-mono font-semibold text-slate-800 mr-1">
                                      {k.kodeUnit} ({k.kodeKuk})
                                    </span>
                                    {k.deskripsi}
                                  </li>
                                ))}
                                {mappedKuks.length > 3 && (
                                  <li className="text-[11px] font-medium text-slate-500">
                                    +{mappedKuks.length - 3} KUK lainnya
                                  </li>
                                )}
                              </ul>
                            ) : (
                              <p className="text-[11px] text-amber-700">
                                Belum dipetakan ke KUK mana pun
                              </p>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <div className="inline-flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => openQuickMappingModal(ins)}
                                className="px-2.5 py-1.5 text-[11px] font-semibold text-[#0D6EFD] hover:bg-blue-50 rounded-lg transition-colors whitespace-nowrap"
                                title="Petakan ke KUK"
                              >
                                Petakan KUK
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditInstrumentModal(ins)}
                                className="p-1.5 text-slate-500 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-colors"
                                title="Edit Instrumen"
                              >
                                <Edit className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteConfirmInstrumentId(ins.id)}
                                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                                title="Hapus Instrumen"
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
                      <td colSpan={5} className="py-12 px-4 text-center">
                        <div className="max-w-sm mx-auto space-y-2">
                          <p className="text-sm font-semibold text-slate-800">
                            Belum ada instrumen FR.IA yang sesuai
                          </p>
                          <p className="text-xs text-slate-500">
                            Tambahkan instrumen FR.IA ke Master MUK ini dan petakan ke KUK skema.
                          </p>
                          <button
                            type="button"
                            onClick={openAddInstrumentModal}
                            className="mt-2 px-4 py-2 text-xs font-semibold text-white bg-[#0D6EFD] hover:bg-blue-700 rounded-lg inline-flex items-center gap-1.5"
                          >
                            <Plus className="w-3.5 h-3.5" /> Tambah Instrumen Pertama
                          </button>
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* TAB 2: MATRIKS PEMETAAN KUK <-> FR.IA */}
          {activeTab === 'matrix' && (
            <div className="p-4 sm:p-6 space-y-5">
              {(selectedSkema.unitKompetensiList || []).length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500">
                  Skema ini belum memiliki Unit Kompetensi.
                </div>
              ) : (
                (selectedSkema.unitKompetensiList || []).map((unit) => {
                  const q = matrixSearch.trim().toLowerCase();
                  const elemenRows = (unit.elemenList || []).map((el) => {
                    const kuks = el.kukList.filter((k) => {
                      const mappedList = instrumentsByKukId.get(k.id) || [];
                      if (matrixFilter === 'UNMAPPED' && mappedList.length > 0) return false;
                      if (!q) return true;
                      return (
                        unit.kodeUnit.toLowerCase().includes(q) ||
                        unit.judulUnit.toLowerCase().includes(q) ||
                        el.namaElemen.toLowerCase().includes(q) ||
                        k.kodeKuk.toLowerCase().includes(q) ||
                        k.deskripsi.toLowerCase().includes(q)
                      );
                    });
                    return { elemen: el, kuks };
                  });

                  const totalMatchingKuksInUnit = elemenRows.reduce(
                    (sum, item) => sum + item.kuks.length,
                    0
                  );
                  if (totalMatchingKuksInUnit === 0) return null;

                  return (
                    <div key={unit.id} className="border border-slate-200 rounded-xl overflow-hidden">
                      <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs font-bold text-slate-900">
                          <span className="font-mono text-[#0D6EFD] mr-2">{unit.kodeUnit}</span>
                          <span>{unit.judulUnit}</span>
                        </div>
                        <span className="text-[11px] text-slate-500">
                          {unit.standarSkkni} · {totalMatchingKuksInUnit} KUK
                        </span>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase bg-white">
                              <th className="py-2.5 px-4 w-24">KUK</th>
                              <th className="py-2.5 px-4">Elemen & Kriteria Unjuk Kerja</th>
                              <th className="py-2.5 px-4 w-96">Instrumen FR.IA Terpetakan</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 text-xs">
                            {elemenRows.map(({ elemen, kuks }) =>
                              kuks.map((kuk) => {
                                const mappedInstruments = instrumentsByKukId.get(kuk.id) || [];
                                const isPopoverOpen = assignPopoverKukId === kuk.id;

                                return (
                                  <tr key={kuk.id} className="hover:bg-slate-50/70 align-top">
                                    <td className="py-3 px-4 font-mono font-bold text-slate-900 tabular-nums">
                                      KUK {kuk.kodeKuk}
                                    </td>
                                    <td className="py-3 px-4 space-y-0.5">
                                      <p className="text-[11px] text-slate-500">
                                        Elemen {elemen.kodeElemen} · {elemen.namaElemen}
                                      </p>
                                      <p className="text-slate-800 leading-relaxed">{kuk.deskripsi}</p>
                                    </td>
                                    <td className="py-3 px-4 space-y-2 relative">
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        {mappedInstruments.length > 0 ? (
                                          mappedInstruments.map((ins) => (
                                            <button
                                              key={ins.id}
                                              type="button"
                                              onClick={() =>
                                                toggleKukOnInstrumentFromMatrix(ins.id, kuk.id)
                                              }
                                              title={`Klik untuk melepas ${ins.kodeInstrumen} dari KUK ${kuk.kodeKuk}`}
                                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium bg-blue-50 text-blue-800 border border-blue-200 rounded-md hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 transition-colors"
                                            >
                                              <span className="font-mono font-bold">{ins.jenisFRIA}</span>
                                              <span className="text-slate-500">({ins.kodeInstrumen})</span>
                                              <X className="w-3 h-3 opacity-60" />
                                            </button>
                                          ))
                                        ) : (
                                          <span className="text-[11px] font-medium text-amber-700">
                                            Belum dipetakan ke FR.IA
                                          </span>
                                        )}

                                        <button
                                          type="button"
                                          onClick={() =>
                                            setAssignPopoverKukId(isPopoverOpen ? null : kuk.id)
                                          }
                                          className="px-2 py-1 text-[11px] font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md inline-flex items-center gap-1 whitespace-nowrap"
                                        >
                                          <Plus className="w-3 h-3" /> Kaitkan FR.IA
                                        </button>
                                      </div>

                                      {isPopoverOpen && (
                                        <div className="p-2.5 bg-white border border-slate-200 rounded-lg shadow-lg space-y-1.5 z-20">
                                          <div className="flex items-center justify-between border-b border-slate-100 pb-1.5">
                                            <span className="text-[11px] font-semibold text-slate-700">
                                              Pilih Instrumen FR.IA untuk KUK {kuk.kodeKuk}
                                            </span>
                                            <button
                                              type="button"
                                              onClick={() => setAssignPopoverKukId(null)}
                                              className="text-slate-400 hover:text-slate-600"
                                            >
                                              <X className="w-3.5 h-3.5" />
                                            </button>
                                          </div>
                                          {selectedMuk.instruments.length > 0 ? (
                                            <div className="space-y-1 max-h-40 overflow-y-auto">
                                              {selectedMuk.instruments.map((ins) => {
                                                const active = ins.kukIds.includes(kuk.id);
                                                return (
                                                  <button
                                                    key={ins.id}
                                                    type="button"
                                                    onClick={() =>
                                                      toggleKukOnInstrumentFromMatrix(ins.id, kuk.id)
                                                    }
                                                    className={`w-full text-left px-2 py-1.5 rounded text-[11px] flex items-center justify-between gap-2 ${
                                                      active
                                                        ? 'bg-blue-50 text-blue-900 font-semibold'
                                                        : 'hover:bg-slate-50 text-slate-700'
                                                    }`}
                                                  >
                                                    <span className="truncate">
                                                      <span className="font-mono font-bold mr-1.5">
                                                        {ins.jenisFRIA}
                                                      </span>
                                                      {ins.namaInstrumen}
                                                    </span>
                                                    {active && <Check className="w-3.5 h-3.5 text-[#0D6EFD] shrink-0" />}
                                                  </button>
                                                );
                                              })}
                                            </div>
                                          ) : (
                                            <p className="text-[11px] text-slate-500 py-1">
                                              Belum ada instrumen FR.IA. Tambahkan instrumen terlebih dahulu.
                                            </p>
                                          )}
                                        </div>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* MODAL: EDIT INFO MASTER MUK */}
        {mukMetaModalOpen && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white rounded-xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="font-bold text-slate-900 text-base">
                  Informasi Master MUK ({selectedSkema.kodeSkema})
                </h3>
                <button
                  type="button"
                  onClick={() => setMukMetaModalOpen(false)}
                  className="text-slate-400 hover:text-slate-600 p-1"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveMukMeta} className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Kode Master MUK</label>
                    <input
                      type="text"
                      required
                      value={mukMetaForm.kodeMuk}
                      onChange={(e) => setMukMetaForm({ ...mukMetaForm, kodeMuk: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Versi / Tahun</label>
                    <input
                      type="text"
                      required
                      value={mukMetaForm.versi}
                      onChange={(e) => setMukMetaForm({ ...mukMetaForm, versi: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Nama Master MUK</label>
                  <input
                    type="text"
                    required
                    value={mukMetaForm.namaMuk}
                    onChange={(e) => setMukMetaForm({ ...mukMetaForm, namaMuk: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Pokja / Penyusun</label>
                    <input
                      type="text"
                      required
                      value={mukMetaForm.penyusun}
                      onChange={(e) => setMukMetaForm({ ...mukMetaForm, penyusun: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Status Master MUK</label>
                    <select
                      value={mukMetaForm.status}
                      onChange={(e) =>
                        setMukMetaForm({
                          ...mukMetaForm,
                          status: e.target.value as 'Aktif' | 'Revisi' | 'Draft'
                        })
                      }
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-semibold"
                    >
                      <option value="Aktif">Aktif</option>
                      <option value="Revisi">Revisi</option>
                      <option value="Draft">Draft</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Catatan</label>
                  <textarea
                    rows={2}
                    value={mukMetaForm.catatan}
                    onChange={(e) => setMukMetaForm({ ...mukMetaForm, catatan: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>

                <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setMukMetaModalOpen(false)}
                    className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#0D6EFD] hover:bg-blue-700 rounded-lg"
                  >
                    Simpan Perubahan
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* MODAL: TAMBAH / EDIT INSTRUMEN FR.IA + PEMETAAN MULTI-KUK */}
        {instrumentModalOpen && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white rounded-xl max-w-3xl w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[92vh] flex flex-col">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3 shrink-0">
                <div>
                  <h3 className="font-bold text-slate-900 text-base">
                    {editingInstrument ? 'Edit Instrumen FR.IA' : 'Tambah Instrumen FR.IA Baru'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {selectedMuk.kodeMuk} · {selectedSkema.namaSkema}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setInstrumentModalOpen(false)}
                  className="text-slate-400 hover:text-slate-600 p-1"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveInstrument} className="space-y-4 overflow-y-auto pr-1 flex-1 text-xs">
                {instrumentFormError && (
                  <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-700 font-medium">
                    {instrumentFormError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Jenis Formulir FR.IA</label>
                    <select
                      value={instrumentForm.jenisFRIA}
                      onChange={(e) => {
                        const nextJenis = e.target.value as FRIAKode;
                        const cat = FR_IA_CATALOG.find((c) => c.kode === nextJenis);
                        setInstrumentForm((prev) => ({
                          ...prev,
                          jenisFRIA: nextJenis,
                          kodeInstrumen: editingInstrument
                            ? prev.kodeInstrumen
                            : suggestInstrumentCode(nextJenis),
                          metodeAsesmen: cat?.defaultMetode || prev.metodeAsesmen
                        }));
                      }}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-semibold"
                    >
                      {FR_IA_CATALOG.map((cat) => (
                        <option key={cat.kode} value={cat.kode}>
                          {cat.kode} — {cat.nama}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Kode Perangkat / Instrumen</label>
                    <input
                      type="text"
                      required
                      value={instrumentForm.kodeInstrumen}
                      onChange={(e) =>
                        setInstrumentForm({ ...instrumentForm, kodeInstrumen: e.target.value })
                      }
                      placeholder="IA.01-WEB-01"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-mono"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Durasi (Menit)</label>
                    <input
                      type="number"
                      min={5}
                      max={480}
                      value={instrumentForm.durasiMenit}
                      onChange={(e) =>
                        setInstrumentForm({
                          ...instrumentForm,
                          durasiMenit: Number(e.target.value)
                        })
                      }
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg tabular-nums"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">
                      Judul / Nama Instrumen FR.IA
                    </label>
                    <input
                      type="text"
                      required
                      value={instrumentForm.namaInstrumen}
                      onChange={(e) =>
                        setInstrumentForm({ ...instrumentForm, namaInstrumen: e.target.value })
                      }
                      placeholder="Contoh: Ceklis Observasi Implementasi Struktur Data"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Metode Asesmen</label>
                    <select
                      value={instrumentForm.metodeAsesmen}
                      onChange={(e) =>
                        setInstrumentForm({ ...instrumentForm, metodeAsesmen: e.target.value })
                      }
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                    >
                      {METODE_ASESMEN_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Deskripsi / Ruang Lingkup Pengujian
                  </label>
                  <textarea
                    rows={2}
                    value={instrumentForm.deskripsi}
                    onChange={(e) =>
                      setInstrumentForm({ ...instrumentForm, deskripsi: e.target.value })
                    }
                    placeholder="Uraikan skenario tugas, fokus pengamatan, atau cakupan soal..."
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>

                {/* Pemetaan ke 1 atau Beberapa KUK */}
                <div className="pt-2 border-t border-slate-200 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-bold text-slate-900">
                        Pemetaan ke KUK (Pilih satu atau beberapa KUK)
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Terpilih{' '}
                        <span className="font-mono font-bold text-[#0D6EFD] tabular-nums">
                          {instrumentForm.kukIds.length}
                        </span>{' '}
                        dari {selectedSkemaKuks.length} KUK skema
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="relative w-48">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                        <input
                          type="text"
                          value={modalKukSearch}
                          onChange={(e) => setModalKukSearch(e.target.value)}
                          placeholder="Filter KUK..."
                          className="w-full pl-8 pr-2.5 py-1.5 text-[11px] bg-slate-50 border border-slate-200 rounded-lg"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setInstrumentForm((prev) => ({
                            ...prev,
                            kukIds: selectedSkemaKuks.map((k) => k.id)
                          }))
                        }
                        className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                      >
                        Pilih Semua
                      </button>
                      <button
                        type="button"
                        onClick={() => setInstrumentForm((prev) => ({ ...prev, kukIds: [] }))}
                        className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg"
                      >
                        Reset
                      </button>
                    </div>
                  </div>

                  {renderKukSelectorTree(
                    instrumentForm.kukIds,
                    (kukId) =>
                      setInstrumentForm((prev) => ({
                        ...prev,
                        kukIds: prev.kukIds.includes(kukId)
                          ? prev.kukIds.filter((id) => id !== kukId)
                          : [...prev.kukIds, kukId]
                      })),
                    modalKukSearch
                  )}
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setInstrumentModalOpen(false)}
                    className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 text-xs font-semibold text-white bg-[#0D6EFD] hover:bg-blue-700 rounded-lg"
                  >
                    {editingInstrument ? 'Simpan Perubahan' : 'Simpan Instrumen FR.IA'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* MODAL: ATUR PEMETAAN KUK CEPAT */}
        {mappingModalInstrument && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white rounded-xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] flex flex-col">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3 shrink-0">
                <div>
                  <p className="font-mono text-xs font-bold text-[#0D6EFD]">
                    {mappingModalInstrument.jenisFRIA} · {mappingModalInstrument.kodeInstrumen}
                  </p>
                  <h3 className="font-bold text-slate-900 text-base">
                    Pemetaan KUK: {mappingModalInstrument.namaInstrumen}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setMappingModalInstrument(null)}
                  className="text-slate-400 hover:text-slate-600 p-1"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
                <span className="text-slate-600">
                  Dipetakan ke{' '}
                  <strong className="font-mono text-[#0D6EFD] tabular-nums">
                    {mappingDraftKukIds.length}
                  </strong>{' '}
                  dari {selectedSkemaKuks.length} KUK
                </span>
                <div className="flex items-center gap-2">
                  <div className="relative w-48">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                    <input
                      type="text"
                      value={mappingSearch}
                      onChange={(e) => setMappingSearch(e.target.value)}
                      placeholder="Cari kode / isi KUK..."
                      className="w-full pl-8 pr-2.5 py-1.5 text-[11px] bg-slate-50 border border-slate-200 rounded-lg"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setMappingDraftKukIds(selectedSkemaKuks.map((k) => k.id))}
                    className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                  >
                    Pilih Semua
                  </button>
                  <button
                    type="button"
                    onClick={() => setMappingDraftKukIds([])}
                    className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg"
                  >
                    Kosongkan
                  </button>
                </div>
              </div>

              <div className="overflow-y-auto flex-1">
                {renderKukSelectorTree(
                  mappingDraftKukIds,
                  (kukId) =>
                    setMappingDraftKukIds((prev) =>
                      prev.includes(kukId) ? prev.filter((id) => id !== kukId) : [...prev, kukId]
                    ),
                  mappingSearch
                )}
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setMappingModalInstrument(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleSaveQuickMapping}
                  className="px-5 py-2 text-xs font-semibold text-white bg-[#0D6EFD] hover:bg-blue-700 rounded-lg"
                >
                  Simpan Pemetaan KUK
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL: TAMBAH KUK BARU KE SKEMA */}
        {addKukModalOpen && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="font-bold text-slate-900 text-base">Tambah KUK Baru pada Skema</h3>
                <button
                  type="button"
                  onClick={() => setAddKukModalOpen(false)}
                  className="text-slate-400 hover:text-slate-600 p-1"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveNewKuk} className="space-y-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Unit Kompetensi</label>
                  <select
                    required
                    value={newKukUnitId}
                    onChange={(e) => setNewKukUnitId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                  >
                    {(selectedSkema.unitKompetensiList || []).map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.kodeUnit} — {u.judulUnit}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Nomor / Kode KUK</label>
                  <input
                    type="text"
                    required
                    value={newKukKode}
                    onChange={(e) => setNewKukKode(e.target.value)}
                    placeholder="Contoh: 1.3 atau 2.1"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Deskripsi Kriteria Unjuk Kerja (KUK)
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={newKukDeskripsi}
                    onChange={(e) => setNewKukDeskripsi(e.target.value)}
                    placeholder="Tuliskan kalimat kriteria unjuk kerja sesuai SKKNI..."
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>

                <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setAddKukModalOpen(false)}
                    className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#0D6EFD] hover:bg-blue-700 rounded-lg"
                  >
                    Simpan KUK
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        <SweetAlert
          isOpen={Boolean(deleteConfirmInstrumentId)}
          type="confirm"
          title="Hapus Instrumen FR.IA?"
          message="Instrumen ini beserta pemetaan KUK-nya akan dihapus dari Master MUK skema."
          confirmText="Ya, Hapus"
          cancelText="Batal"
          onConfirm={handleDeleteInstrument}
          onClose={() => setDeleteConfirmInstrumentId(null)}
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
  }

  // =========================================================================
  // VIEW 1: DIREKTORI SELURUH SKEMA SERTIFIKASI & MASTER MUK
  // =========================================================================
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white p-6 rounded-xl border border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-medium text-slate-500">
            Master Data <span className="mx-1">/</span> Master MUK
          </p>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">
            Master MUK Seluruh Skema Sertifikasi
          </h2>
          <p className="text-xs text-slate-600 max-w-2xl">
            Menampilkan seluruh skema sertifikasi terdaftar. Setiap skema memiliki satu Master MUK berisi perangkat instrumen FR.IA yang dipetakan ke satu atau beberapa Kriteria Unjuk Kerja (KUK).
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportDirectoryExcel}
          className="px-4 py-2 text-xs font-semibold text-white bg-[#198754] hover:bg-emerald-700 rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 self-start md:self-auto"
        >
          <FileSpreadsheet className="w-4 h-4" /> Export Rekap MUK
        </button>
      </div>

      {/* Summary KPI Strip */}
      <div className="bg-white rounded-xl border border-slate-200 grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-4">
          <p className="text-xs text-slate-500">Skema Sertifikasi Terdaftar</p>
          <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
            {globalStats.totalSkema}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">1 Master MUK per skema</p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-500">Master MUK Status Aktif</p>
          <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
            {globalStats.aktifMuk} / {globalStats.totalSkema}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">Siap untuk pelaksanaan uji</p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-500">Total Instrumen FR.IA</p>
          <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
            {globalStats.totalInstruments}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">Tersebar di seluruh Master MUK</p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-500">Pemetaan KUK Keseluruhan</p>
          <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
            {globalStats.totalMappedKuks} / {globalStats.totalKuks}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">KUK terhubung ke instrumen FR.IA</p>
        </div>
      </div>

      {/* Directory Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="p-4 sm:p-6 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={directorySearch}
                onChange={(e) => setDirectorySearch(e.target.value)}
                placeholder="Cari kode skema, nama skema, atau kode MUK..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0D6EFD] focus:bg-white"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg font-medium text-slate-700 focus:outline-none focus:border-[#0D6EFD]"
            >
              <option value="ALL">Semua Kategori</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg self-start lg:self-auto">
            {(['ALL', 'Aktif', 'Revisi', 'Draft'] as const).map((statusKey) => (
              <button
                key={statusKey}
                type="button"
                onClick={() => setMukStatusFilter(statusKey)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  mukStatusFilter === statusKey
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {statusKey === 'ALL' ? 'Semua Status' : statusKey}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase tracking-wider">
                <th className="py-3 px-4 w-12 text-center">No</th>
                <th className="py-3 px-4">Skema Sertifikasi Terdaftar</th>
                <th className="py-3 px-4">Master MUK (1:1)</th>
                <th className="py-3 px-4">Instrumen FR.IA</th>
                <th className="py-3 px-4 w-52">Cakupan Pemetaan KUK</th>
                <th className="py-3 px-4 w-28">Status</th>
                <th className="py-3 px-4 text-right w-44">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs text-slate-800">
              {filteredSkema.length > 0 ? (
                filteredSkema.map((skema, idx) => {
                  const muk = mukBySkemaId.get(skema.id);
                  const instruments = muk?.instruments || [];
                  const friaList = Array.from(new Set(instruments.map((i) => i.jenisFRIA)));
                  const kuks = extractAllKuksForSkema(skema);
                  const mappedSet = new Set<string>();
                  instruments.forEach((ins) => ins.kukIds.forEach((kid) => mappedSet.add(kid)));
                  const mappedCount = kuks.filter((k) => mappedSet.has(k.id)).length;
                  const pct = kuks.length > 0 ? Math.round((mappedCount / kuks.length) * 100) : 0;

                  return (
                    <tr key={skema.id} className="hover:bg-slate-50/80 transition-colors align-top">
                      <td className="py-4 px-4 text-center font-mono text-slate-500 tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="py-4 px-4 space-y-1">
                        <p className="font-semibold text-slate-900">{skema.namaSkema}</p>
                        <p className="text-[11px] text-slate-500">
                          <span className="font-mono text-slate-700">{skema.kodeSkema}</span>
                          <span className="mx-1.5">·</span>
                          <span>{skema.kategori}</span>
                          <span className="mx-1.5">·</span>
                          <span className="tabular-nums">
                            {(skema.unitKompetensiList || []).length} Unit
                          </span>
                        </p>
                      </td>
                      <td className="py-4 px-4 space-y-1">
                        <p className="font-mono font-bold text-[#0D6EFD]">
                          {muk?.kodeMuk || `MUK-${skema.kodeSkema}`}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Versi {muk?.versi || '2026.1'} · {muk?.penyusun || 'Pokja LSP'}
                        </p>
                      </td>
                      <td className="py-4 px-4 space-y-1">
                        <p className="font-semibold text-slate-900 tabular-nums">
                          {instruments.length} Instrumen FR.IA
                        </p>
                        <p className="text-[11px] font-mono text-slate-600">
                          {friaList.length > 0 ? friaList.join(', ') : 'Belum ada instrumen'}
                        </p>
                      </td>
                      <td className="py-4 px-4 space-y-1.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-semibold text-slate-800 tabular-nums">
                            {mappedCount} / {kuks.length} KUK
                          </span>
                          <span className="font-mono text-slate-500 tabular-nums">{pct}%</span>
                        </div>
                        <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full ${
                              pct === 100
                                ? 'bg-emerald-600'
                                : pct >= 60
                                ? 'bg-[#0D6EFD]'
                                : 'bg-amber-500'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </td>
                      <td className="py-4 px-4">
                        {renderStatusText(muk?.status || 'Draft')}
                      </td>
                      <td className="py-4 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedSkemaId(skema.id);
                            setActiveTab('instruments');
                            setInstrumentSearch('');
                            setFriaFilter('ALL');
                          }}
                          className="px-3.5 py-2 text-xs font-semibold text-white bg-[#0D6EFD] hover:bg-blue-700 rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                        >
                          <BookOpenCheck className="w-3.5 h-3.5" /> Kelola Master MUK
                        </button>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={7} className="py-12 px-4 text-center text-xs text-slate-500">
                    Tidak ada skema sertifikasi yang sesuai dengan pencarian atau filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
