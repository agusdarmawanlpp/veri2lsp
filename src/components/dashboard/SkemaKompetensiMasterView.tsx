import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  Edit,
  ExternalLink,
  FileSpreadsheet,
  FolderKanban,
  FolderTree,
  Layers,
  ListChecks,
  Plus,
  Search,
  Shuffle,
  Table2,
  Trash2,
  Users,
  X
} from 'lucide-react';
import {
  ElemenKompetensi,
  KUKItem,
  KelompokKerja,
  SkemaSertifikasi,
  UnitKompetensi
} from '../../types';
import {
  exportSkemaHierarchyExcel,
  getSkemaHierarchyStats,
  normalizeSkemaHierarchy
} from '../../utils/skemaKompetensiStorage';
import { SweetAlert } from '../common/SweetAlert';

export type KompetensiFocusLevel = 'skema' | 'unit' | 'elemen' | 'kuk' | 'pokja';

interface SkemaKompetensiMasterViewProps {
  skemaList: SkemaSertifikasi[];
  onUpdateSkemaList: (updated: SkemaSertifikasi[]) => void;
  focusLevel?: KompetensiFocusLevel;
  onNavigateToMuk?: (skemaId?: string) => void;
}

type DeleteTarget =
  | { kind: 'skema'; skemaId: string; label: string; detail: string }
  | { kind: 'pokja'; skemaId: string; pokjaId: string; label: string; detail: string }
  | { kind: 'unit'; skemaId: string; unitId: string; label: string; detail: string }
  | {
      kind: 'elemen';
      skemaId: string;
      unitId: string;
      elemenId: string;
      label: string;
      detail: string;
    }
  | {
      kind: 'kuk';
      skemaId: string;
      unitId: string;
      elemenId: string;
      kukId: string;
      label: string;
      detail: string;
    };

const LEVEL_OPTIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9];

export const SkemaKompetensiMasterView: React.FC<SkemaKompetensiMasterViewProps> = ({
  skemaList,
  onUpdateSkemaList,
  focusLevel = 'skema',
  onNavigateToMuk
}) => {
  const [activeTab, setActiveTab] = useState<KompetensiFocusLevel>(focusLevel);
  const [skemaDisplayMode, setSkemaDisplayMode] = useState<'hierarchy' | 'table'>('hierarchy');
  const [selectedSkemaId, setSelectedSkemaId] = useState<string>(
    () => skemaList[0]?.id || ''
  );
  const [groupByPokjaInTree, setGroupByPokjaInTree] = useState<boolean>(true);

  useEffect(() => {
    setActiveTab(focusLevel);
  }, [focusLevel]);

  useEffect(() => {
    if (!skemaList.some((s) => s.id === selectedSkemaId)) {
      setSelectedSkemaId(skemaList[0]?.id || '');
    }
  }, [skemaList, selectedSkemaId]);

  // Filters & search
  const [skemaSearch, setSkemaSearch] = useState('');
  const [skemaCategoryFilter, setSkemaCategoryFilter] = useState('ALL');
  const [skemaLevelFilter, setSkemaLevelFilter] = useState<'ALL' | 'ABOVE4' | 'MAX4'>('ALL');
  const [treeSearch, setTreeSearch] = useState('');

  const [pokjaFilterSkemaId, setPokjaFilterSkemaId] = useState('ALL');
  const [pokjaSearch, setPokjaSearch] = useState('');

  const [unitFilterSkemaId, setUnitFilterSkemaId] = useState('ALL');
  const [unitSearch, setUnitSearch] = useState('');

  const [elemenFilterSkemaId, setElemenFilterSkemaId] = useState('ALL');
  const [elemenFilterUnitId, setElemenFilterUnitId] = useState('ALL');
  const [elemenSearch, setElemenSearch] = useState('');

  const [kukFilterSkemaId, setKukFilterSkemaId] = useState('ALL');
  const [kukFilterUnitId, setKukFilterUnitId] = useState('ALL');
  const [kukFilterElemenId, setKukFilterElemenId] = useState('ALL');
  const [kukSearch, setKukSearch] = useState('');

  // Accordion state
  const [expandedUnitIds, setExpandedUnitIds] = useState<Record<string, boolean>>({});
  const [expandedElemenIds, setExpandedElemenIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const skema = skemaList.find((s) => s.id === selectedSkemaId);
    if (!skema) return;
    const firstUnit = skema.unitKompetensiList?.[0];
    if (firstUnit) {
      setExpandedUnitIds((prev) =>
        prev[firstUnit.id] === undefined ? { ...prev, [firstUnit.id]: true } : prev
      );
      const firstElemen = firstUnit.elemenList?.[0];
      if (firstElemen) {
        setExpandedElemenIds((prev) =>
          prev[firstElemen.id] === undefined
            ? { ...prev, [firstElemen.id]: true }
            : prev
        );
      }
    }
  }, [selectedSkemaId, skemaList]);

  // Modal: Skema Sertifikasi
  const [skemaModalOpen, setSkemaModalOpen] = useState(false);
  const [editingSkemaId, setEditingSkemaId] = useState<string | null>(null);
  const [skemaForm, setSkemaForm] = useState<{
    kodeSkema: string;
    namaSkema: string;
    kategori: string;
    level: number;
    biaya: number;
    status: 'Aktif' | 'Nonaktif';
    deskripsi: string;
    persyaratanText: string;
  }>({
    kodeSkema: '',
    namaSkema: '',
    kategori: 'Teknologi Informasi',
    level: 4,
    biaya: 450000,
    status: 'Aktif',
    deskripsi: '',
    persyaratanText: ''
  });

  // Modal: Kelompok Kerja (Pokja) CRUD + Manual Unit Assignment
  const [pokjaModalOpen, setPokjaModalOpen] = useState(false);
  const [editingPokjaRef, setEditingPokjaRef] = useState<{
    originalSkemaId: string;
    pokjaId: string;
  } | null>(null);
  const [pokjaForm, setPokjaForm] = useState<{
    skemaId: string;
    kodePokja: string;
    namaPokja: string;
    deskripsi: string;
    assignedUnitIds: string[];
  }>({
    skemaId: '',
    kodePokja: '',
    namaPokja: '',
    deskripsi: '',
    assignedUnitIds: []
  });

  // Modal: Unit Kompetensi (1)
  const [unitModalOpen, setUnitModalOpen] = useState(false);
  const [editingUnitRef, setEditingUnitRef] = useState<{
    originalSkemaId: string;
    unitId: string;
  } | null>(null);
  const [unitForm, setUnitForm] = useState({
    skemaId: '',
    kodeUnit: '',
    judulUnit: '',
    standarSkkni: 'SKKNI 2019-282',
    kelompokKerjaId: ''
  });

  // Modal: Elemen Kompetensi (1.1)
  const [elemenModalOpen, setElemenModalOpen] = useState(false);
  const [editingElemenRef, setEditingElemenRef] = useState<{
    originalSkemaId: string;
    originalUnitId: string;
    elemenId: string;
  } | null>(null);
  const [elemenForm, setElemenForm] = useState({
    skemaId: '',
    unitId: '',
    kodeElemen: '',
    namaElemen: ''
  });

  // Modal: KUK (1.1.1)
  const [kukModalOpen, setKukModalOpen] = useState(false);
  const [editingKukRef, setEditingKukRef] = useState<{
    originalSkemaId: string;
    originalUnitId: string;
    originalElemenId: string;
    kukId: string;
  } | null>(null);
  const [kukForm, setKukForm] = useState({
    skemaId: '',
    unitId: '',
    elemenId: '',
    kodeKuk: '',
    deskripsi: ''
  });

  // Alerts
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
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

  const stats = useMemo(() => getSkemaHierarchyStats(skemaList), [skemaList]);

  const categories = useMemo(
    () => Array.from(new Set(skemaList.map((s) => s.kategori).filter(Boolean))),
    [skemaList]
  );

  const selectedSkema = useMemo(
    () => skemaList.find((s) => s.id === selectedSkemaId) || null,
    [skemaList, selectedSkemaId]
  );

  const selectedSkemaLevel = selectedSkema?.level ?? 4;
  const isSelectedAbove4 = selectedSkemaLevel > 4;
  const selectedPokjas = selectedSkema?.kelompokKerjaList || [];

  const filteredSkemaDirectory = useMemo(() => {
    const q = skemaSearch.trim().toLowerCase();
    return skemaList.filter((s) => {
      const lv = s.level ?? 4;
      if (skemaCategoryFilter !== 'ALL' && s.kategori !== skemaCategoryFilter) return false;
      if (skemaLevelFilter === 'ABOVE4' && lv <= 4) return false;
      if (skemaLevelFilter === 'MAX4' && lv > 4) return false;
      if (!q) return true;
      return (
        s.kodeSkema.toLowerCase().includes(q) ||
        s.namaSkema.toLowerCase().includes(q) ||
        s.kategori.toLowerCase().includes(q) ||
        `level ${lv}`.includes(q)
      );
    });
  }, [skemaList, skemaSearch, skemaCategoryFilter, skemaLevelFilter]);

  const filteredSelectedUnits = useMemo(() => {
    if (!selectedSkema) return [];
    const units = selectedSkema.unitKompetensiList || [];
    const q = treeSearch.trim().toLowerCase();
    if (!q) return units;

    return units.filter((u) => {
      const unitMatch =
        u.kodeUnit.toLowerCase().includes(q) ||
        u.judulUnit.toLowerCase().includes(q) ||
        u.standarSkkni.toLowerCase().includes(q) ||
        (u.kelompokKerjaNama || '').toLowerCase().includes(q);
      const elemenMatch = (u.elemenList || []).some(
        (el) =>
          el.kodeElemen.toLowerCase().includes(q) ||
          el.namaElemen.toLowerCase().includes(q) ||
          (el.kukList || []).some(
            (k) =>
              k.kodeKuk.toLowerCase().includes(q) ||
              k.deskripsi.toLowerCase().includes(q)
          )
      );
      return unitMatch || elemenMatch;
    });
  }, [selectedSkema, treeSearch]);

  // Grouped units by Kelompok Kerja when Level > 4
  const groupedSelectedUnitsByPokja = useMemo(() => {
    if (!selectedSkema) return [];
    const pokjas = selectedSkema.kelompokKerjaList || [];
    const groups: {
      pokja: KelompokKerja | null;
      units: UnitKompetensi[];
    }[] = pokjas.map((pk) => ({
      pokja: pk,
      units: filteredSelectedUnits.filter((u) => u.kelompokKerjaId === pk.id)
    }));

    const unassigned = filteredSelectedUnits.filter(
      (u) => !u.kelompokKerjaId || !pokjas.some((pk) => pk.id === u.kelompokKerjaId)
    );
    if (unassigned.length > 0 || pokjas.length === 0) {
      groups.push({ pokja: null, units: unassigned });
    }
    return groups;
  }, [selectedSkema, filteredSelectedUnits]);

  // Flattened Pokja rows for Kelompok Kerja tab
  const flattenedPokja = useMemo(() => {
    const q = pokjaSearch.trim().toLowerCase();
    const rows: {
      skema: SkemaSertifikasi;
      pokja: KelompokKerja;
      assignedUnits: UnitKompetensi[];
    }[] = [];

    skemaList.forEach((sk) => {
      if (pokjaFilterSkemaId !== 'ALL' && sk.id !== pokjaFilterSkemaId) return;
      (sk.kelompokKerjaList || []).forEach((pk) => {
        const assignedUnits = (sk.unitKompetensiList || []).filter(
          (u) => u.kelompokKerjaId === pk.id
        );
        if (
          q &&
          !(
            pk.kodePokja.toLowerCase().includes(q) ||
            pk.namaPokja.toLowerCase().includes(q) ||
            (pk.deskripsi || '').toLowerCase().includes(q) ||
            sk.kodeSkema.toLowerCase().includes(q) ||
            sk.namaSkema.toLowerCase().includes(q) ||
            assignedUnits.some(
              (u) =>
                u.kodeUnit.toLowerCase().includes(q) ||
                u.judulUnit.toLowerCase().includes(q)
            )
          )
        ) {
          return;
        }
        rows.push({ skema: sk, pokja: pk, assignedUnits });
      });
    });

    return rows;
  }, [skemaList, pokjaFilterSkemaId, pokjaSearch]);

  // Flattened Units
  const flattenedUnits = useMemo(() => {
    const q = unitSearch.trim().toLowerCase();
    const rows: {
      skema: SkemaSertifikasi;
      unit: UnitKompetensi;
      elemenCount: number;
      kukCount: number;
    }[] = [];

    skemaList.forEach((sk) => {
      if (unitFilterSkemaId !== 'ALL' && sk.id !== unitFilterSkemaId) return;
      (sk.unitKompetensiList || []).forEach((u) => {
        const elems = u.elemenList || [];
        const kukCount = elems.reduce((acc, el) => acc + (el.kukList || []).length, 0);
        if (
          q &&
          !(
            u.kodeUnit.toLowerCase().includes(q) ||
            u.judulUnit.toLowerCase().includes(q) ||
            u.standarSkkni.toLowerCase().includes(q) ||
            (u.kelompokKerjaNama || '').toLowerCase().includes(q) ||
            sk.kodeSkema.toLowerCase().includes(q) ||
            sk.namaSkema.toLowerCase().includes(q)
          )
        ) {
          return;
        }
        rows.push({
          skema: sk,
          unit: u,
          elemenCount: elems.length,
          kukCount
        });
      });
    });

    return rows;
  }, [skemaList, unitFilterSkemaId, unitSearch]);

  // Flattened Elemen
  const elemenFilterUnits = useMemo(() => {
    if (elemenFilterSkemaId === 'ALL') {
      return skemaList.flatMap((sk) =>
        (sk.unitKompetensiList || []).map((u) => ({ skema: sk, unit: u }))
      );
    }
    const sk = skemaList.find((s) => s.id === elemenFilterSkemaId);
    return (sk?.unitKompetensiList || []).map((u) => ({ skema: sk!, unit: u }));
  }, [skemaList, elemenFilterSkemaId]);

  const flattenedElemen = useMemo(() => {
    const q = elemenSearch.trim().toLowerCase();
    const rows: {
      skema: SkemaSertifikasi;
      unit: UnitKompetensi;
      elemen: ElemenKompetensi;
      kukCount: number;
    }[] = [];

    skemaList.forEach((sk) => {
      if (elemenFilterSkemaId !== 'ALL' && sk.id !== elemenFilterSkemaId) return;
      (sk.unitKompetensiList || []).forEach((u) => {
        if (elemenFilterUnitId !== 'ALL' && u.id !== elemenFilterUnitId) return;
        (u.elemenList || []).forEach((el) => {
          if (
            q &&
            !(
              el.kodeElemen.toLowerCase().includes(q) ||
              el.namaElemen.toLowerCase().includes(q) ||
              u.kodeUnit.toLowerCase().includes(q) ||
              u.judulUnit.toLowerCase().includes(q) ||
              sk.namaSkema.toLowerCase().includes(q)
            )
          ) {
            return;
          }
          rows.push({
            skema: sk,
            unit: u,
            elemen: el,
            kukCount: (el.kukList || []).length
          });
        });
      });
    });

    return rows;
  }, [skemaList, elemenFilterSkemaId, elemenFilterUnitId, elemenSearch]);

  // Flattened KUK
  const kukFilterUnits = useMemo(() => {
    if (kukFilterSkemaId === 'ALL') {
      return skemaList.flatMap((sk) =>
        (sk.unitKompetensiList || []).map((u) => ({ skema: sk, unit: u }))
      );
    }
    const sk = skemaList.find((s) => s.id === kukFilterSkemaId);
    return (sk?.unitKompetensiList || []).map((u) => ({ skema: sk!, unit: u }));
  }, [skemaList, kukFilterSkemaId]);

  const kukFilterElemens = useMemo(() => {
    return kukFilterUnits
      .filter(({ unit }) => kukFilterUnitId === 'ALL' || unit.id === kukFilterUnitId)
      .flatMap(({ unit }) =>
        (unit.elemenList || []).map((el) => ({ unit, elemen: el }))
      );
  }, [kukFilterUnits, kukFilterUnitId]);

  const flattenedKuk = useMemo(() => {
    const q = kukSearch.trim().toLowerCase();
    const rows: {
      skema: SkemaSertifikasi;
      unit: UnitKompetensi;
      elemen: ElemenKompetensi;
      kuk: KUKItem;
    }[] = [];

    skemaList.forEach((sk) => {
      if (kukFilterSkemaId !== 'ALL' && sk.id !== kukFilterSkemaId) return;
      (sk.unitKompetensiList || []).forEach((u) => {
        if (kukFilterUnitId !== 'ALL' && u.id !== kukFilterUnitId) return;
        (u.elemenList || []).forEach((el) => {
          if (kukFilterElemenId !== 'ALL' && el.id !== kukFilterElemenId) return;
          (el.kukList || []).forEach((k) => {
            if (
              q &&
              !(
                k.kodeKuk.toLowerCase().includes(q) ||
                k.deskripsi.toLowerCase().includes(q) ||
                el.namaElemen.toLowerCase().includes(q) ||
                u.kodeUnit.toLowerCase().includes(q) ||
                u.judulUnit.toLowerCase().includes(q) ||
                sk.namaSkema.toLowerCase().includes(q)
              )
            ) {
              return;
            }
            rows.push({ skema: sk, unit: u, elemen: el, kuk: k });
          });
        });
      });
    });

    return rows;
  }, [skemaList, kukFilterSkemaId, kukFilterUnitId, kukFilterElemenId, kukSearch]);

  // Modal cascading helpers
  const unitModalTargetSkema = useMemo(
    () => skemaList.find((s) => s.id === unitForm.skemaId) || null,
    [skemaList, unitForm.skemaId]
  );

  const pokjaModalTargetSkema = useMemo(
    () => skemaList.find((s) => s.id === pokjaForm.skemaId) || null,
    [skemaList, pokjaForm.skemaId]
  );

  const elemenModalUnits = useMemo(() => {
    const sk = skemaList.find((s) => s.id === elemenForm.skemaId);
    return sk?.unitKompetensiList || [];
  }, [skemaList, elemenForm.skemaId]);

  const kukModalUnits = useMemo(() => {
    const sk = skemaList.find((s) => s.id === kukForm.skemaId);
    return sk?.unitKompetensiList || [];
  }, [skemaList, kukForm.skemaId]);

  const kukModalElemens = useMemo(() => {
    const u = kukModalUnits.find((item) => item.id === kukForm.unitId);
    return u?.elemenList || [];
  }, [kukModalUnits, kukForm.unitId]);

  // Toggle helpers
  const toggleUnit = (unitId: string) => {
    setExpandedUnitIds((prev) => ({ ...prev, [unitId]: !prev[unitId] }));
  };

  const toggleElemen = (elemenId: string) => {
    setExpandedElemenIds((prev) => ({ ...prev, [elemenId]: !prev[elemenId] }));
  };

  const expandCollapseAllForSelected = (expand: boolean) => {
    if (!selectedSkema) return;
    const nextUnits: Record<string, boolean> = { ...expandedUnitIds };
    const nextElemen: Record<string, boolean> = { ...expandedElemenIds };
    (selectedSkema.unitKompetensiList || []).forEach((u) => {
      nextUnits[u.id] = expand;
      (u.elemenList || []).forEach((el) => {
        nextElemen[el.id] = expand;
      });
    });
    setExpandedUnitIds(nextUnits);
    setExpandedElemenIds(nextElemen);
  };

  const drillIntoHierarchy = (skemaId: string, unitId?: string, elemenId?: string) => {
    setSelectedSkemaId(skemaId);
    setTreeSearch('');
    if (unitId) {
      setExpandedUnitIds((prev) => ({ ...prev, [unitId]: true }));
    }
    if (elemenId) {
      setExpandedElemenIds((prev) => ({ ...prev, [elemenId]: true }));
    }
    setSkemaDisplayMode('hierarchy');
    setActiveTab('skema');
  };

  // --- INLINE ACTIONS FOR LEVEL & KELOMPOK KERJA ---
  const handleQuickChangeSkemaLevel = (skemaId: string, newLevel: number) => {
    const updated = normalizeSkemaHierarchy(
      skemaList.map((s) => (s.id === skemaId ? { ...s, level: newLevel } : s))
    );
    onUpdateSkemaList(updated);
  };

  const handleAssignUnitToPokja = (
    skemaId: string,
    unitId: string,
    pokjaId: string
  ) => {
    const updated = normalizeSkemaHierarchy(
      skemaList.map((sk) => {
        if (sk.id !== skemaId) return sk;
        return {
          ...sk,
          unitKompetensiList: (sk.unitKompetensiList || []).map((u) =>
            u.id === unitId
              ? { ...u, kelompokKerjaId: pokjaId || undefined }
              : u
          )
        };
      })
    );
    onUpdateSkemaList(updated);
  };

  const handleAutoDistributeUnitsToPokja = (skemaId: string) => {
    const skema = skemaList.find((s) => s.id === skemaId);
    if (!skema) return;
    const units = skema.unitKompetensiList || [];
    if (units.length === 0) {
      setAlertState({
        open: true,
        type: 'warning',
        title: 'Belum Ada Unit Kompetensi',
        message: 'Tambahkan unit kompetensi terlebih dahulu sebelum membagikan ke kelompok kerja.'
      });
      return;
    }

    let pokjas = skema.kelompokKerjaList || [];
    if (pokjas.length === 0) {
      pokjas = [
        {
          id: `POKJA-${Date.now()}-1`,
          kodePokja: 'PK-01',
          namaPokja: 'Kelompok Kerja 1',
          deskripsi: 'Kelompok kerja unit kompetensi bagian 1'
        },
        {
          id: `POKJA-${Date.now()}-2`,
          kodePokja: 'PK-02',
          namaPokja: 'Kelompok Kerja 2',
          deskripsi: 'Kelompok kerja unit kompetensi bagian 2'
        }
      ];
    }

    const updated = normalizeSkemaHierarchy(
      skemaList.map((sk) => {
        if (sk.id !== skemaId) return sk;
        return {
          ...sk,
          kelompokKerjaList: pokjas,
          unitKompetensiList: (sk.unitKompetensiList || []).map((u, idx) => ({
            ...u,
            kelompokKerjaId: pokjas[idx % pokjas.length].id
          }))
        };
      })
    );
    onUpdateSkemaList(updated);
    setAlertState({
      open: true,
      type: 'success',
      title: 'Unit Dibagikan ke Kelompok Kerja',
      message: `${units.length} unit kompetensi pada ${skema.namaSkema} telah dibagikan ke ${pokjas.length} kelompok kerja. Anda tetap dapat menyesuaikan manual setiap unit.`
    });
  };

  // --- CRUD HANDLERS: SKEMA ---
  const openAddSkemaModal = () => {
    setEditingSkemaId(null);
    const nextIdx = skemaList.length + 1;
    setSkemaForm({
      kodeSkema: `SKM-NEW-0${nextIdx}`,
      namaSkema: '',
      kategori: categories[0] || 'Teknologi Informasi',
      level: 4,
      biaya: 450000,
      status: 'Aktif',
      deskripsi: '',
      persyaratanText: 'Mahasiswa aktif UNINDRA minimal semester 5\nPas Foto 3x4'
    });
    setSkemaModalOpen(true);
  };

  const openEditSkemaModal = (skema: SkemaSertifikasi) => {
    setEditingSkemaId(skema.id);
    setSkemaForm({
      kodeSkema: skema.kodeSkema,
      namaSkema: skema.namaSkema,
      kategori: skema.kategori,
      level: skema.level ?? 4,
      biaya: skema.biaya,
      status: skema.status,
      deskripsi: skema.deskripsi || '',
      persyaratanText: (skema.persyaratan || []).join('\n')
    });
    setSkemaModalOpen(true);
  };

  const handleSaveSkema = (e: React.FormEvent) => {
    e.preventDefault();
    const persyaratan = skemaForm.persyaratanText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

    if (editingSkemaId) {
      const updated = normalizeSkemaHierarchy(
        skemaList.map((s) =>
          s.id === editingSkemaId
            ? {
                ...s,
                kodeSkema: skemaForm.kodeSkema.trim(),
                namaSkema: skemaForm.namaSkema.trim(),
                kategori: skemaForm.kategori.trim() || 'Umum',
                level: Number(skemaForm.level) || 4,
                biaya: Number(skemaForm.biaya) || 0,
                status: skemaForm.status,
                deskripsi: skemaForm.deskripsi.trim(),
                persyaratan
              }
            : s
        )
      );
      onUpdateSkemaList(updated);
      setAlertState({
        open: true,
        type: 'success',
        title: 'Skema Diperbarui',
        message:
          Number(skemaForm.level) > 4
            ? `Skema ${skemaForm.namaSkema} (Level ${skemaForm.level}) disimpan. Pembagian unit berdasarkan Kelompok Kerja kini aktif.`
            : `Data master skema ${skemaForm.namaSkema} (Level ${skemaForm.level}) berhasil disimpan.`
      });
    } else {
      const newId = `SKM-${Date.now()}`;
      const newSkema: SkemaSertifikasi = {
        id: newId,
        kodeSkema: skemaForm.kodeSkema.trim(),
        namaSkema: skemaForm.namaSkema.trim(),
        kategori: skemaForm.kategori.trim() || 'Umum',
        level: Number(skemaForm.level) || 4,
        jumlahUnit: 0,
        biaya: Number(skemaForm.biaya) || 0,
        status: skemaForm.status,
        deskripsi: skemaForm.deskripsi.trim(),
        persyaratan,
        kelompokKerjaList: [],
        unitKompetensiList: []
      };
      const updated = normalizeSkemaHierarchy([newSkema, ...skemaList]);
      onUpdateSkemaList(updated);
      setSelectedSkemaId(newId);
      setActiveTab('skema');
      setAlertState({
        open: true,
        type: 'success',
        title: 'Skema Ditambahkan',
        message: `Skema ${newSkema.namaSkema} (Level ${newSkema.level}) berhasil dibuat.`
      });
    }
    setSkemaModalOpen(false);
  };

  // --- CRUD HANDLERS: KELOMPOK KERJA (POKJA) ---
  const openAddPokjaModal = (presetSkemaId?: string) => {
    const preferredSkema =
      skemaList.find((s) => s.id === presetSkemaId) ||
      skemaList.find((s) => s.id === selectedSkemaId && (s.level ?? 4) > 4) ||
      skemaList.find((s) => (s.level ?? 4) > 4) ||
      selectedSkema ||
      skemaList[0];

    const targetId = preferredSkema?.id || '';
    const nextOrder = String((preferredSkema?.kelompokKerjaList?.length || 0) + 1).padStart(2, '0');
    setEditingPokjaRef(null);
    setPokjaForm({
      skemaId: targetId,
      kodePokja: `PK-${nextOrder}`,
      namaPokja: `Kelompok Kerja ${Number(nextOrder)}: `,
      deskripsi: '',
      assignedUnitIds: []
    });
    setPokjaModalOpen(true);
  };

  const openEditPokjaModal = (skemaId: string, pokja: KelompokKerja) => {
    const skema = skemaList.find((s) => s.id === skemaId);
    const assignedUnitIds = (skema?.unitKompetensiList || [])
      .filter((u) => u.kelompokKerjaId === pokja.id)
      .map((u) => u.id);

    setEditingPokjaRef({ originalSkemaId: skemaId, pokjaId: pokja.id });
    setPokjaForm({
      skemaId,
      kodePokja: pokja.kodePokja,
      namaPokja: pokja.namaPokja,
      deskripsi: pokja.deskripsi || '',
      assignedUnitIds
    });
    setPokjaModalOpen(true);
  };

  const toggleUnitInPokjaForm = (unitId: string) => {
    setPokjaForm((prev) => ({
      ...prev,
      assignedUnitIds: prev.assignedUnitIds.includes(unitId)
        ? prev.assignedUnitIds.filter((id) => id !== unitId)
        : [...prev.assignedUnitIds, unitId]
    }));
  };

  const handleSavePokja = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pokjaForm.skemaId) return;

    const assignedSet = new Set(pokjaForm.assignedUnitIds);

    if (editingPokjaRef) {
      const pokjaId = editingPokjaRef.pokjaId;
      const updated = normalizeSkemaHierarchy(
        skemaList.map((sk) => {
          if (sk.id !== pokjaForm.skemaId) return sk;
          return {
            ...sk,
            kelompokKerjaList: (sk.kelompokKerjaList || []).map((pk) =>
              pk.id === pokjaId
                ? {
                    ...pk,
                    kodePokja: pokjaForm.kodePokja.trim(),
                    namaPokja: pokjaForm.namaPokja.trim(),
                    deskripsi: pokjaForm.deskripsi.trim()
                  }
                : pk
            ),
            unitKompetensiList: (sk.unitKompetensiList || []).map((u) => {
              if (assignedSet.has(u.id)) {
                return { ...u, kelompokKerjaId: pokjaId };
              }
              if (u.kelompokKerjaId === pokjaId) {
                return { ...u, kelompokKerjaId: undefined };
              }
              return u;
            })
          };
        })
      );
      onUpdateSkemaList(updated);
      setAlertState({
        open: true,
        type: 'success',
        title: 'Kelompok Kerja Diperbarui',
        message: `${pokjaForm.namaPokja} (${assignedSet.size} unit kompetensi) berhasil disimpan.`
      });
    } else {
      const newPokjaId = `POKJA-${Date.now()}`;
      const newPokja: KelompokKerja = {
        id: newPokjaId,
        kodePokja: pokjaForm.kodePokja.trim(),
        namaPokja: pokjaForm.namaPokja.trim(),
        deskripsi: pokjaForm.deskripsi.trim()
      };
      const updated = normalizeSkemaHierarchy(
        skemaList.map((sk) => {
          if (sk.id !== pokjaForm.skemaId) return sk;
          return {
            ...sk,
            kelompokKerjaList: [...(sk.kelompokKerjaList || []), newPokja],
            unitKompetensiList: (sk.unitKompetensiList || []).map((u) =>
              assignedSet.has(u.id) ? { ...u, kelompokKerjaId: newPokjaId } : u
            )
          };
        })
      );
      onUpdateSkemaList(updated);
      setSelectedSkemaId(pokjaForm.skemaId);
      setAlertState({
        open: true,
        type: 'success',
        title: 'Kelompok Kerja Ditambahkan',
        message: `${newPokja.namaPokja} berhasil dibuat dengan ${assignedSet.size} unit kompetensi.`
      });
    }
    setPokjaModalOpen(false);
  };

  // --- CRUD HANDLERS: UNIT KOMPETENSI (1) ---
  const openAddUnitModal = (presetSkemaId?: string, presetPokjaId?: string) => {
    const targetSkemaId = presetSkemaId || selectedSkemaId || skemaList[0]?.id || '';
    const targetSkema = skemaList.find((s) => s.id === targetSkemaId);
    const nextNum = String((targetSkema?.unitKompetensiList?.length || 0) + 1).padStart(2, '0');
    setEditingUnitRef(null);
    setUnitForm({
      skemaId: targetSkemaId,
      kodeUnit: `J.620100.0${nextNum}.01`,
      judulUnit: '',
      standarSkkni: targetSkema?.unitKompetensiList?.[0]?.standarSkkni || 'SKKNI 2019-282',
      kelompokKerjaId: presetPokjaId || targetSkema?.kelompokKerjaList?.[0]?.id || ''
    });
    setUnitModalOpen(true);
  };

  const openEditUnitModal = (skemaId: string, unit: UnitKompetensi) => {
    setEditingUnitRef({ originalSkemaId: skemaId, unitId: unit.id });
    setUnitForm({
      skemaId,
      kodeUnit: unit.kodeUnit,
      judulUnit: unit.judulUnit,
      standarSkkni: unit.standarSkkni,
      kelompokKerjaId: unit.kelompokKerjaId || ''
    });
    setUnitModalOpen(true);
  };

  const handleSaveUnit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!unitForm.skemaId) return;

    if (editingUnitRef) {
      let movedUnit: UnitKompetensi | null = null;
      const withoutOrUpdated = skemaList.map((sk) => {
        if (sk.id === editingUnitRef.originalSkemaId) {
          const target = (sk.unitKompetensiList || []).find(
            (u) => u.id === editingUnitRef.unitId
          );
          if (target) {
            movedUnit = {
              ...target,
              kodeUnit: unitForm.kodeUnit.trim(),
              judulUnit: unitForm.judulUnit.trim(),
              standarSkkni: unitForm.standarSkkni.trim(),
              kelompokKerjaId: unitForm.kelompokKerjaId || undefined
            };
          }
          if (editingUnitRef.originalSkemaId === unitForm.skemaId) {
            return {
              ...sk,
              unitKompetensiList: (sk.unitKompetensiList || []).map((u) =>
                u.id === editingUnitRef.unitId && movedUnit ? movedUnit : u
              )
            };
          }
          return {
            ...sk,
            unitKompetensiList: (sk.unitKompetensiList || []).filter(
              (u) => u.id !== editingUnitRef.unitId
            )
          };
        }
        return sk;
      });

      const finalRaw =
        editingUnitRef.originalSkemaId === unitForm.skemaId
          ? withoutOrUpdated
          : withoutOrUpdated.map((sk) =>
              sk.id === unitForm.skemaId && movedUnit
                ? {
                    ...sk,
                    unitKompetensiList: [...(sk.unitKompetensiList || []), movedUnit]
                  }
                : sk
            );

      onUpdateSkemaList(normalizeSkemaHierarchy(finalRaw));
      setAlertState({
        open: true,
        type: 'success',
        title: 'Unit Kompetensi Diperbarui',
        message: `Unit ${unitForm.kodeUnit} berhasil disimpan.`
      });
    } else {
      const newUnitId = `U-${Date.now()}`;
      const newUnit: UnitKompetensi = {
        id: newUnitId,
        kodeUnit: unitForm.kodeUnit.trim(),
        judulUnit: unitForm.judulUnit.trim(),
        standarSkkni: unitForm.standarSkkni.trim() || 'SKKNI',
        jumlahElemen: 0,
        kelompokKerjaId: unitForm.kelompokKerjaId || undefined,
        elemenList: []
      };
      const updated = normalizeSkemaHierarchy(
        skemaList.map((sk) =>
          sk.id === unitForm.skemaId
            ? {
                ...sk,
                unitKompetensiList: [...(sk.unitKompetensiList || []), newUnit]
              }
            : sk
        )
      );
      onUpdateSkemaList(updated);
      setSelectedSkemaId(unitForm.skemaId);
      setExpandedUnitIds((prev) => ({ ...prev, [newUnitId]: true }));
      setAlertState({
        open: true,
        type: 'success',
        title: 'Unit Kompetensi Ditambahkan',
        message: `Unit ${newUnit.kodeUnit} ditambahkan ke skema sertifikasi.`
      });
    }
    setUnitModalOpen(false);
  };

  // --- CRUD HANDLERS: ELEMEN KOMPETENSI (1.1) ---
  const openAddElemenModal = (presetSkemaId?: string, presetUnitId?: string) => {
    const targetSkemaId = presetSkemaId || selectedSkemaId || skemaList[0]?.id || '';
    const targetSkema = skemaList.find((s) => s.id === targetSkemaId);
    const targetUnitId = presetUnitId || targetSkema?.unitKompetensiList?.[0]?.id || '';
    const targetUnit = targetSkema?.unitKompetensiList?.find((u) => u.id === targetUnitId);
    const nextKode = String((targetUnit?.elemenList?.length || 0) + 1).padStart(2, '0');

    setEditingElemenRef(null);
    setElemenForm({
      skemaId: targetSkemaId,
      unitId: targetUnitId,
      kodeElemen: nextKode,
      namaElemen: ''
    });
    setElemenModalOpen(true);
  };

  const openEditElemenModal = (
    skemaId: string,
    unitId: string,
    elemen: ElemenKompetensi
  ) => {
    setEditingElemenRef({
      originalSkemaId: skemaId,
      originalUnitId: unitId,
      elemenId: elemen.id
    });
    setElemenForm({
      skemaId,
      unitId,
      kodeElemen: elemen.kodeElemen,
      namaElemen: elemen.namaElemen
    });
    setElemenModalOpen(true);
  };

  const handleSaveElemen = (e: React.FormEvent) => {
    e.preventDefault();
    if (!elemenForm.skemaId || !elemenForm.unitId) return;

    if (editingElemenRef) {
      let movedElemen: ElemenKompetensi | null = null;
      const sameParent =
        editingElemenRef.originalSkemaId === elemenForm.skemaId &&
        editingElemenRef.originalUnitId === elemenForm.unitId;

      const step1 = skemaList.map((sk) => {
        if (sk.id !== editingElemenRef.originalSkemaId) return sk;
        return {
          ...sk,
          unitKompetensiList: (sk.unitKompetensiList || []).map((u) => {
            if (u.id !== editingElemenRef.originalUnitId) return u;
            const found = (u.elemenList || []).find(
              (el) => el.id === editingElemenRef.elemenId
            );
            if (found) {
              movedElemen = {
                ...found,
                kodeElemen: elemenForm.kodeElemen.trim(),
                namaElemen: elemenForm.namaElemen.trim()
              };
            }
            if (sameParent) {
              return {
                ...u,
                elemenList: (u.elemenList || []).map((el) =>
                  el.id === editingElemenRef.elemenId && movedElemen ? movedElemen : el
                )
              };
            }
            return {
              ...u,
              elemenList: (u.elemenList || []).filter(
                (el) => el.id !== editingElemenRef.elemenId
              )
            };
          })
        };
      });

      const step2 = sameParent
        ? step1
        : step1.map((sk) =>
            sk.id === elemenForm.skemaId
              ? {
                  ...sk,
                  unitKompetensiList: (sk.unitKompetensiList || []).map((u) =>
                    u.id === elemenForm.unitId && movedElemen
                      ? {
                          ...u,
                          elemenList: [...(u.elemenList || []), movedElemen]
                        }
                      : u
                  )
                }
              : sk
          );

      onUpdateSkemaList(normalizeSkemaHierarchy(step2));
      setAlertState({
        open: true,
        type: 'success',
        title: 'Elemen Kompetensi Diperbarui',
        message: `Elemen ${elemenForm.kodeElemen} berhasil disimpan.`
      });
    } else {
      const newElemenId = `E-${Date.now()}`;
      const newElemen: ElemenKompetensi = {
        id: newElemenId,
        kodeElemen: elemenForm.kodeElemen.trim(),
        namaElemen: elemenForm.namaElemen.trim(),
        kukList: []
      };
      const updated = normalizeSkemaHierarchy(
        skemaList.map((sk) =>
          sk.id === elemenForm.skemaId
            ? {
                ...sk,
                unitKompetensiList: (sk.unitKompetensiList || []).map((u) =>
                  u.id === elemenForm.unitId
                    ? { ...u, elemenList: [...(u.elemenList || []), newElemen] }
                    : u
                )
              }
            : sk
        )
      );
      onUpdateSkemaList(updated);
      setExpandedUnitIds((prev) => ({ ...prev, [elemenForm.unitId]: true }));
      setExpandedElemenIds((prev) => ({ ...prev, [newElemenId]: true }));
      setAlertState({
        open: true,
        type: 'success',
        title: 'Elemen Kompetensi Ditambahkan',
        message: `Elemen ${newElemen.kodeElemen} berhasil ditambahkan ke unit kompetensi.`
      });
    }
    setElemenModalOpen(false);
  };

  // --- CRUD HANDLERS: KRITERIA UNJUK KERJA / KUK (1.1.1) ---
  const openAddKukModal = (
    presetSkemaId?: string,
    presetUnitId?: string,
    presetElemenId?: string
  ) => {
    const targetSkemaId = presetSkemaId || selectedSkemaId || skemaList[0]?.id || '';
    const targetSkema = skemaList.find((s) => s.id === targetSkemaId);
    const targetUnitId = presetUnitId || targetSkema?.unitKompetensiList?.[0]?.id || '';
    const targetUnit = targetSkema?.unitKompetensiList?.find((u) => u.id === targetUnitId);
    const targetElemenId = presetElemenId || targetUnit?.elemenList?.[0]?.id || '';
    const targetElemen = targetUnit?.elemenList?.find((el) => el.id === targetElemenId);

    const elemenIndexNum =
      Number.parseInt(targetElemen?.kodeElemen || '1', 10) ||
      (targetUnit?.elemenList?.findIndex((el) => el.id === targetElemenId) ?? 0) + 1;
    const nextKukOrder = (targetElemen?.kukList?.length || 0) + 1;

    setEditingKukRef(null);
    setKukForm({
      skemaId: targetSkemaId,
      unitId: targetUnitId,
      elemenId: targetElemenId,
      kodeKuk: `${elemenIndexNum}.${nextKukOrder}`,
      deskripsi: ''
    });
    setKukModalOpen(true);
  };

  const openEditKukModal = (
    skemaId: string,
    unitId: string,
    elemenId: string,
    kuk: KUKItem
  ) => {
    setEditingKukRef({
      originalSkemaId: skemaId,
      originalUnitId: unitId,
      originalElemenId: elemenId,
      kukId: kuk.id
    });
    setKukForm({
      skemaId,
      unitId,
      elemenId,
      kodeKuk: kuk.kodeKuk,
      deskripsi: kuk.deskripsi
    });
    setKukModalOpen(true);
  };

  const handleSaveKuk = (e: React.FormEvent) => {
    e.preventDefault();
    if (!kukForm.skemaId || !kukForm.unitId || !kukForm.elemenId) return;

    if (editingKukRef) {
      let movedKuk: KUKItem | null = null;
      const sameParent =
        editingKukRef.originalSkemaId === kukForm.skemaId &&
        editingKukRef.originalUnitId === kukForm.unitId &&
        editingKukRef.originalElemenId === kukForm.elemenId;

      const step1 = skemaList.map((sk) => {
        if (sk.id !== editingKukRef.originalSkemaId) return sk;
        return {
          ...sk,
          unitKompetensiList: (sk.unitKompetensiList || []).map((u) => {
            if (u.id !== editingKukRef.originalUnitId) return u;
            return {
              ...u,
              elemenList: (u.elemenList || []).map((el) => {
                if (el.id !== editingKukRef.originalElemenId) return el;
                const found = (el.kukList || []).find((k) => k.id === editingKukRef.kukId);
                if (found) {
                  movedKuk = {
                    ...found,
                    kodeKuk: kukForm.kodeKuk.trim(),
                    deskripsi: kukForm.deskripsi.trim()
                  };
                }
                if (sameParent) {
                  return {
                    ...el,
                    kukList: (el.kukList || []).map((k) =>
                      k.id === editingKukRef.kukId && movedKuk ? movedKuk : k
                    )
                  };
                }
                return {
                  ...el,
                  kukList: (el.kukList || []).filter((k) => k.id !== editingKukRef.kukId)
                };
              })
            };
          })
        };
      });

      const step2 = sameParent
        ? step1
        : step1.map((sk) =>
            sk.id === kukForm.skemaId
              ? {
                  ...sk,
                  unitKompetensiList: (sk.unitKompetensiList || []).map((u) =>
                    u.id === kukForm.unitId
                      ? {
                          ...u,
                          elemenList: (u.elemenList || []).map((el) =>
                            el.id === kukForm.elemenId && movedKuk
                              ? { ...el, kukList: [...(el.kukList || []), movedKuk] }
                              : el
                          )
                        }
                      : u
                  )
                }
              : sk
          );

      onUpdateSkemaList(normalizeSkemaHierarchy(step2));
      setAlertState({
        open: true,
        type: 'success',
        title: 'KUK Diperbarui',
        message: `Kriteria Unjuk Kerja ${kukForm.kodeKuk} berhasil disimpan.`
      });
    } else {
      const newKuk: KUKItem = {
        id: `KUK-${Date.now()}`,
        kodeKuk: kukForm.kodeKuk.trim(),
        deskripsi: kukForm.deskripsi.trim(),
        elemenId: kukForm.elemenId,
        unitId: kukForm.unitId
      };
      const updated = normalizeSkemaHierarchy(
        skemaList.map((sk) =>
          sk.id === kukForm.skemaId
            ? {
                ...sk,
                unitKompetensiList: (sk.unitKompetensiList || []).map((u) =>
                  u.id === kukForm.unitId
                    ? {
                        ...u,
                        elemenList: (u.elemenList || []).map((el) =>
                          el.id === kukForm.elemenId
                            ? { ...el, kukList: [...(el.kukList || []), newKuk] }
                            : el
                        )
                      }
                    : u
                )
              }
            : sk
        )
      );
      onUpdateSkemaList(updated);
      setExpandedUnitIds((prev) => ({ ...prev, [kukForm.unitId]: true }));
      setExpandedElemenIds((prev) => ({ ...prev, [kukForm.elemenId]: true }));
      setAlertState({
        open: true,
        type: 'success',
        title: 'KUK Ditambahkan',
        message: `Kriteria Unjuk Kerja ${newKuk.kodeKuk} berhasil ditambahkan dan otomatis tersedia di pemetaan Master MUK.`
      });
    }
    setKukModalOpen(false);
  };

  // --- DELETE HANDLER ---
  const handleConfirmDelete = () => {
    if (!deleteTarget) return;

    if (deleteTarget.kind === 'skema') {
      onUpdateSkemaList(
        normalizeSkemaHierarchy(skemaList.filter((s) => s.id !== deleteTarget.skemaId))
      );
    } else if (deleteTarget.kind === 'pokja') {
      onUpdateSkemaList(
        normalizeSkemaHierarchy(
          skemaList.map((sk) =>
            sk.id === deleteTarget.skemaId
              ? {
                  ...sk,
                  kelompokKerjaList: (sk.kelompokKerjaList || []).filter(
                    (pk) => pk.id !== deleteTarget.pokjaId
                  ),
                  unitKompetensiList: (sk.unitKompetensiList || []).map((u) =>
                    u.kelompokKerjaId === deleteTarget.pokjaId
                      ? { ...u, kelompokKerjaId: undefined }
                      : u
                  )
                }
              : sk
          )
        )
      );
    } else if (deleteTarget.kind === 'unit') {
      onUpdateSkemaList(
        normalizeSkemaHierarchy(
          skemaList.map((sk) =>
            sk.id === deleteTarget.skemaId
              ? {
                  ...sk,
                  unitKompetensiList: (sk.unitKompetensiList || []).filter(
                    (u) => u.id !== deleteTarget.unitId
                  )
                }
              : sk
          )
        )
      );
    } else if (deleteTarget.kind === 'elemen') {
      onUpdateSkemaList(
        normalizeSkemaHierarchy(
          skemaList.map((sk) =>
            sk.id === deleteTarget.skemaId
              ? {
                  ...sk,
                  unitKompetensiList: (sk.unitKompetensiList || []).map((u) =>
                    u.id === deleteTarget.unitId
                      ? {
                          ...u,
                          elemenList: (u.elemenList || []).filter(
                            (el) => el.id !== deleteTarget.elemenId
                          )
                        }
                      : u
                  )
                }
              : sk
          )
        )
      );
    } else if (deleteTarget.kind === 'kuk') {
      onUpdateSkemaList(
        normalizeSkemaHierarchy(
          skemaList.map((sk) =>
            sk.id === deleteTarget.skemaId
              ? {
                  ...sk,
                  unitKompetensiList: (sk.unitKompetensiList || []).map((u) =>
                    u.id === deleteTarget.unitId
                      ? {
                          ...u,
                          elemenList: (u.elemenList || []).map((el) =>
                            el.id === deleteTarget.elemenId
                              ? {
                                  ...el,
                                  kukList: (el.kukList || []).filter(
                                    (k) => k.id !== deleteTarget.kukId
                                  )
                                }
                              : el
                          )
                        }
                      : u
                  )
                }
              : sk
          )
        )
      );
    }

    setAlertState({
      open: true,
      type: 'success',
      title: 'Data Dihapus',
      message: `${deleteTarget.label} berhasil dihapus.`
    });
    setDeleteTarget(null);
  };

  const renderPrimaryCta = () => {
    if (activeTab === 'pokja') {
      return (
        <button
          onClick={() => openAddPokjaModal(pokjaFilterSkemaId !== 'ALL' ? pokjaFilterSkemaId : undefined)}
          className="px-4 py-2 text-xs font-semibold text-white bg-[#0D6EFD] hover:bg-blue-700 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" /> Tambah Kelompok Kerja
        </button>
      );
    }
    if (activeTab === 'unit') {
      return (
        <button
          onClick={() => openAddUnitModal(unitFilterSkemaId !== 'ALL' ? unitFilterSkemaId : undefined)}
          className="px-4 py-2 text-xs font-semibold text-white bg-[#0D6EFD] hover:bg-blue-700 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" /> Tambah Unit Kompetensi
        </button>
      );
    }
    if (activeTab === 'elemen') {
      return (
        <button
          onClick={() =>
            openAddElemenModal(
              elemenFilterSkemaId !== 'ALL' ? elemenFilterSkemaId : undefined,
              elemenFilterUnitId !== 'ALL' ? elemenFilterUnitId : undefined
            )
          }
          className="px-4 py-2 text-xs font-semibold text-white bg-[#0D6EFD] hover:bg-blue-700 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" /> Tambah Elemen Kompetensi
        </button>
      );
    }
    if (activeTab === 'kuk') {
      return (
        <button
          onClick={() =>
            openAddKukModal(
              kukFilterSkemaId !== 'ALL' ? kukFilterSkemaId : undefined,
              kukFilterUnitId !== 'ALL' ? kukFilterUnitId : undefined,
              kukFilterElemenId !== 'ALL' ? kukFilterElemenId : undefined
            )
          }
          className="px-4 py-2 text-xs font-semibold text-white bg-[#0D6EFD] hover:bg-blue-700 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" /> Tambah Kriteria Unjuk Kerja
        </button>
      );
    }
    return (
      <button
        onClick={openAddSkemaModal}
        className="px-4 py-2 text-xs font-semibold text-white bg-[#0D6EFD] hover:bg-blue-700 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
      >
        <Plus className="w-4 h-4" /> Tambah Skema Sertifikasi
      </button>
    );
  };

  // Reusable Unit Card (used in flat and grouped-by-Pokja views)
  const renderUnitAccordionCard = (
    skema: SkemaSertifikasi,
    unit: UnitKompetensi,
    displayIndex: string
  ) => {
    const isUnitExpanded =
      Boolean(expandedUnitIds[unit.id]) || Boolean(treeSearch.trim());
    const elemenList = unit.elemenList || [];
    const unitKukCount = elemenList.reduce(
      (acc, el) => acc + (el.kukList || []).length,
      0
    );
    const pokjas = skema.kelompokKerjaList || [];
    const skemaAbove4 = (skema.level ?? 4) > 4;

    return (
      <div
        key={unit.id}
        className="border border-slate-200 rounded-xl overflow-hidden bg-white"
      >
        <div
          onClick={() => toggleUnit(unit.id)}
          className="p-3.5 bg-slate-50/70 hover:bg-slate-100/70 transition-colors cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-2"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <span className="mt-0.5 text-slate-500 shrink-0">
              {isUnitExpanded ? (
                <ChevronDown className="w-4 h-4" />
              ) : (
                <ChevronRight className="w-4 h-4" />
              )}
            </span>
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                <span className="font-mono font-semibold text-slate-700 tabular-nums">
                  {displayIndex} · {unit.kodeUnit}
                </span>
                <span aria-hidden="true">·</span>
                <span>{unit.standarSkkni}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{elemenList.length} Elemen</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{unitKukCount} KUK</span>
                {unit.kelompokKerjaNama && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-indigo-700 font-medium">
                      {unit.kelompokKerjaNama}
                    </span>
                  </>
                )}
              </div>
              <h3 className="text-xs sm:text-sm font-semibold text-slate-900">
                {unit.judulUnit}
              </h3>
            </div>
          </div>

          <div
            className="flex flex-wrap items-center gap-1.5 shrink-0 pl-6 sm:pl-0"
            onClick={(e) => e.stopPropagation()}
          >
            {skemaAbove4 && (
              <select
                value={unit.kelompokKerjaId || ''}
                onChange={(e) =>
                  handleAssignUnitToPokja(skema.id, unit.id, e.target.value)
                }
                title="Tentukan Kelompok Kerja secara manual"
                className="px-2 py-1 text-[11px] bg-white border border-slate-200 rounded-md text-slate-700 focus:outline-none focus:border-blue-600 max-w-[180px]"
              >
                <option value="">-- Pilih Pokja --</option>
                {pokjas.map((pk) => (
                  <option key={pk.id} value={pk.id}>
                    {pk.kodePokja} · {pk.namaPokja}
                  </option>
                ))}
              </select>
            )}
            <button
              onClick={() => openAddElemenModal(skema.id, unit.id)}
              className="px-2.5 py-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md flex items-center gap-1 whitespace-nowrap"
            >
              <Plus className="w-3 h-3" /> Elemen
            </button>
            <button
              onClick={() => openEditUnitModal(skema.id, unit)}
              className="p-1.5 text-slate-500 hover:text-amber-600 hover:bg-amber-50 rounded-md"
              title="Edit Unit Kompetensi"
            >
              <Edit className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() =>
                setDeleteTarget({
                  kind: 'unit',
                  skemaId: skema.id,
                  unitId: unit.id,
                  label: `${unit.kodeUnit} — ${unit.judulUnit}`,
                  detail: `${elemenList.length} Elemen Kompetensi dan ${unitKukCount} KUK di dalamnya juga akan terhapus.`
                })
              }
              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md"
              title="Hapus Unit Kompetensi"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Level 1.1: Elemen Kompetensi */}
        {isUnitExpanded && (
          <div className="divide-y divide-slate-100 border-t border-slate-200 bg-white">
            {elemenList.length === 0 ? (
              <div className="p-4 pl-10 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-500">
                <span>Belum ada Elemen Kompetensi di dalam unit ini.</span>
                <button
                  onClick={() => openAddElemenModal(skema.id, unit.id)}
                  className="px-3 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg inline-flex items-center gap-1 w-fit"
                >
                  <Plus className="w-3.5 h-3.5" /> Tambah Elemen Kompetensi
                </button>
              </div>
            ) : (
              elemenList.map((el) => {
                const isElExpanded =
                  Boolean(expandedElemenIds[el.id]) || Boolean(treeSearch.trim());
                const kukList = el.kukList || [];

                return (
                  <div key={el.id} className="pl-6 sm:pl-9 pr-4 py-3">
                    <div
                      onClick={() => toggleElemen(el.id)}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 cursor-pointer"
                    >
                      <div className="flex items-start gap-2 min-w-0">
                        <span className="mt-0.5 text-slate-400 shrink-0">
                          {isElExpanded ? (
                            <ChevronDown className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-[11px] text-slate-500">
                            <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                              Elemen {el.kodeElemen}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{kukList.length} KUK</span>
                          </div>
                          <p className="text-xs font-semibold text-slate-800">
                            {el.namaElemen}
                          </p>
                        </div>
                      </div>

                      <div
                        className="flex items-center gap-1 shrink-0 pl-5 sm:pl-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          onClick={() => openAddKukModal(skema.id, unit.id, el.id)}
                          className="px-2 py-1 text-[11px] font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-md flex items-center gap-1 whitespace-nowrap"
                        >
                          <Plus className="w-3 h-3" /> KUK
                        </button>
                        <button
                          onClick={() => openEditElemenModal(skema.id, unit.id, el)}
                          className="p-1 text-slate-500 hover:text-amber-600 hover:bg-amber-50 rounded-md"
                          title="Edit Elemen Kompetensi"
                        >
                          <Edit className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() =>
                            setDeleteTarget({
                              kind: 'elemen',
                              skemaId: skema.id,
                              unitId: unit.id,
                              elemenId: el.id,
                              label: `Elemen ${el.kodeElemen} — ${el.namaElemen}`,
                              detail: `${kukList.length} Kriteria Unjuk Kerja (KUK) di dalamnya juga akan terhapus.`
                            })
                          }
                          className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md"
                          title="Hapus Elemen Kompetensi"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Level 1.1.1: Kriteria Unjuk Kerja */}
                    {isElExpanded && (
                      <div className="mt-2.5 ml-5 border-t border-slate-100 pt-2">
                        {kukList.length === 0 ? (
                          <div className="py-2 flex items-center justify-between gap-2 text-xs text-slate-500">
                            <span>
                              Belum ada Kriteria Unjuk Kerja (KUK) di elemen ini.
                            </span>
                            <button
                              onClick={() => openAddKukModal(skema.id, unit.id, el.id)}
                              className="px-2.5 py-1 text-[11px] font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md"
                            >
                              + Tambah KUK
                            </button>
                          </div>
                        ) : (
                          <table className="w-full text-left border-collapse">
                            <thead>
                              <tr className="text-[11px] font-semibold text-slate-500 border-b border-slate-100">
                                <th className="py-1.5 pr-3 w-20">Kode KUK</th>
                                <th className="py-1.5 pr-3">
                                  Kriteria Unjuk Kerja (1.1.1)
                                </th>
                                <th className="py-1.5 text-right w-20">Aksi</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 text-xs">
                              {kukList.map((kuk) => (
                                <tr
                                  key={kuk.id}
                                  className="hover:bg-slate-50/80 transition-colors"
                                >
                                  <td className="py-2 pr-3 font-mono font-semibold text-slate-700 tabular-nums align-top">
                                    {kuk.kodeKuk}
                                  </td>
                                  <td className="py-2 pr-3 text-slate-700 leading-relaxed">
                                    {kuk.deskripsi}
                                  </td>
                                  <td className="py-2 text-right align-top">
                                    <div className="inline-flex items-center gap-1">
                                      <button
                                        onClick={() =>
                                          openEditKukModal(skema.id, unit.id, el.id, kuk)
                                        }
                                        className="p-1 text-slate-500 hover:text-amber-600 hover:bg-amber-50 rounded"
                                        title="Edit KUK"
                                      >
                                        <Edit className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        onClick={() =>
                                          setDeleteTarget({
                                            kind: 'kuk',
                                            skemaId: skema.id,
                                            unitId: unit.id,
                                            elemenId: el.id,
                                            kukId: kuk.id,
                                            label: `KUK ${kuk.kodeKuk}`,
                                            detail: kuk.deskripsi
                                          })
                                        }
                                        className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded"
                                        title="Hapus KUK"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="bg-white p-5 sm:p-6 rounded-xl border border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span>Master Data</span>
            <span aria-hidden="true">/</span>
            <span className="text-slate-800 font-medium">
              Skema Sertifikasi, Level &amp; Kelompok Kerja
            </span>
          </div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            Master Skema, Kelompok Kerja, Unit, Elemen &amp; KUK
          </h1>
          <p className="text-xs text-slate-500">
            Skema dengan Level &gt; 4 mendukung pembagian Unit Kompetensi berdasarkan Kelompok Kerja secara manual maupun merata.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            onClick={() => exportSkemaHierarchyExcel(skemaList)}
            className="px-3.5 py-2 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-4 h-4" /> Export Excel Hierarki
          </button>
          {renderPrimaryCta()}
        </div>
      </div>

      {/* 5-Column Summary Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500 font-medium">Skema Sertifikasi</p>
            <p className="text-2xl font-bold text-slate-900 tabular-nums mt-0.5">
              {stats.totalSkema}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
              {stats.skemaLevelAbove4} Skema Level &gt; 4
            </p>
          </div>
          <BookOpen className="w-5 h-5 text-blue-600 shrink-0" />
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500 font-medium">Kelompok Kerja</p>
            <p className="text-2xl font-bold text-slate-900 tabular-nums mt-0.5">
              {stats.totalPokja}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">Pembagian Level &gt; 4</p>
          </div>
          <Users className="w-5 h-5 text-violet-600 shrink-0" />
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500 font-medium">1. Unit Kompetensi</p>
            <p className="text-2xl font-bold text-slate-900 tabular-nums mt-0.5">
              {stats.totalUnit}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">Di seluruh skema</p>
          </div>
          <Layers className="w-5 h-5 text-indigo-600 shrink-0" />
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500 font-medium">1.1 Elemen Kompetensi</p>
            <p className="text-2xl font-bold text-slate-900 tabular-nums mt-0.5">
              {stats.totalElemen}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">Di dalam unit</p>
          </div>
          <FolderTree className="w-5 h-5 text-emerald-600 shrink-0" />
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 flex items-center justify-between col-span-2 md:col-span-1">
          <div>
            <p className="text-xs text-slate-500 font-medium">1.1.1 Kriteria Unjuk Kerja</p>
            <p className="text-2xl font-bold text-slate-900 tabular-nums mt-0.5">
              {stats.totalKuk}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">Tolok ukur KUK</p>
          </div>
          <ListChecks className="w-5 h-5 text-amber-600 shrink-0" />
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
          <button
            onClick={() => setActiveTab('skema')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'skema'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Skema Kompetensi ({stats.totalSkema})
          </button>
          <button
            onClick={() => setActiveTab('pokja')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'pokja'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Kelompok Kerja ({stats.totalPokja})
          </button>
          <button
            onClick={() => setActiveTab('unit')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'unit'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            1. Unit Kompetensi ({stats.totalUnit})
          </button>
          <button
            onClick={() => setActiveTab('elemen')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'elemen'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            1.1 Elemen Kompetensi ({stats.totalElemen})
          </button>
          <button
            onClick={() => setActiveTab('kuk')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'kuk'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            1.1.1 Kriteria Unjuk Kerja ({stats.totalKuk})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeTab === 'skema' && (
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
              <button
                onClick={() => setSkemaDisplayMode('hierarchy')}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors flex items-center gap-1 whitespace-nowrap ${
                  skemaDisplayMode === 'hierarchy'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <FolderTree className="w-3.5 h-3.5" /> Mode Hierarki
              </button>
              <button
                onClick={() => setSkemaDisplayMode('table')}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors flex items-center gap-1 whitespace-nowrap ${
                  skemaDisplayMode === 'table'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Table2 className="w-3.5 h-3.5" /> Tabel Skema (Kolom Level)
              </button>
            </div>
          )}

          {onNavigateToMuk && (
            <button
              onClick={() => onNavigateToMuk(selectedSkema?.id)}
              className="px-3 py-1.5 text-xs font-semibold text-blue-700 hover:text-blue-800 hover:bg-blue-50 rounded-lg border border-blue-200 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <ExternalLink className="w-3.5 h-3.5" /> Buka Pemetaan Master MUK
            </button>
          )}
        </div>
      </div>

      {/* VIEW 1A: TABEL SKEMA KOMPETENSI WITH EXPLICIT LEVEL & KELOMPOK KERJA COLUMNS */}
      {activeTab === 'skema' && skemaDisplayMode === 'table' && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 flex-1">
              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={skemaSearch}
                  onChange={(e) => setSkemaSearch(e.target.value)}
                  placeholder="Cari kode, nama skema, level..."
                  className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 focus:bg-white"
                />
              </div>
              <select
                value={skemaCategoryFilter}
                onChange={(e) => setSkemaCategoryFilter(e.target.value)}
                className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
              >
                <option value="ALL">Semua Kategori</option>
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              <select
                value={skemaLevelFilter}
                onChange={(e) =>
                  setSkemaLevelFilter(e.target.value as 'ALL' | 'ABOVE4' | 'MAX4')
                }
                className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
              >
                <option value="ALL">Semua Level</option>
                <option value="ABOVE4">Level &gt; 4 (Wajib Kelompok Kerja)</option>
                <option value="MAX4">Level ≤ 4</option>
              </select>
            </div>

            <div className="text-xs text-slate-500 tabular-nums">
              Menampilkan <strong className="text-slate-900">{filteredSkemaDirectory.length}</strong> skema
            </div>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700">
                  <th className="py-3 px-3 w-12 text-center">No</th>
                  <th className="py-3 px-3">Kode Skema</th>
                  <th className="py-3 px-3">Nama Skema Kompetensi</th>
                  <th className="py-3 px-3">Kategori</th>
                  <th className="py-3 px-3 w-36">Level</th>
                  <th className="py-3 px-3">Kelompok Kerja</th>
                  <th className="py-3 px-3 text-right">Unit</th>
                  <th className="py-3 px-3 text-right">Biaya</th>
                  <th className="py-3 px-3 text-center w-44">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs text-slate-800">
                {filteredSkemaDirectory.map((skema, idx) => {
                  const lv = skema.level ?? 4;
                  const pokjas = skema.kelompokKerjaList || [];
                  const units = skema.unitKompetensiList || [];
                  const elemCount = units.reduce(
                    (acc, u) => acc + (u.elemenList || []).length,
                    0
                  );
                  const kukCount = units.reduce(
                    (acc, u) =>
                      acc +
                      (u.elemenList || []).reduce(
                        (eAcc, el) => eAcc + (el.kukList || []).length,
                        0
                      ),
                    0
                  );

                  return (
                    <tr key={skema.id} className="hover:bg-slate-50 transition-colors">
                      <td className="py-2.5 px-3 text-center text-slate-500 tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-semibold text-blue-700 whitespace-nowrap">
                        {skema.kodeSkema}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-slate-900">
                        {skema.namaSkema}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">{skema.kategori}</td>
                      <td className="py-2.5 px-3">
                        <select
                          value={lv}
                          onChange={(e) =>
                            handleQuickChangeSkemaLevel(skema.id, Number(e.target.value))
                          }
                          className={`px-2 py-1 text-xs font-semibold rounded-md border tabular-nums focus:outline-none focus:border-blue-600 ${
                            lv > 4
                              ? 'bg-violet-50 border-violet-200 text-violet-800'
                              : 'bg-slate-50 border-slate-200 text-slate-700'
                          }`}
                        >
                          {LEVEL_OPTIONS.map((num) => (
                            <option key={num} value={num}>
                              Level {num} {num > 4 ? '(> 4 · Pokja)' : ''}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2.5 px-3">
                        {lv > 4 ? (
                          <div className="space-y-0.5">
                            <span className="font-semibold text-violet-700 tabular-nums">
                              {pokjas.length} Kelompok Kerja
                            </span>
                            <p className="text-[11px] text-slate-500 truncate max-w-[210px]">
                              {pokjas.length > 0
                                ? pokjas.map((p) => p.kodePokja).join(', ')
                                : 'Belum ditentukan (atur manual)'}
                            </p>
                          </div>
                        ) : (
                          <span className="text-slate-500">
                            Opsional (Level ≤ 4)
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums font-medium">
                        {units.length}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap">
                        Rp {Number(skema.biaya || 0).toLocaleString('id-ID')}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <div className="inline-flex items-center gap-1">
                          <button
                            onClick={() => drillIntoHierarchy(skema.id)}
                            className="px-2 py-1 text-[11px] font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded whitespace-nowrap"
                          >
                            Struktur Unit
                          </button>
                          <button
                            onClick={() => openEditSkemaModal(skema)}
                            className="p-1 text-slate-500 hover:text-amber-600 hover:bg-amber-50 rounded"
                            title="Edit Skema"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() =>
                              setDeleteTarget({
                                kind: 'skema',
                                skemaId: skema.id,
                                label: skema.namaSkema,
                                detail: `${units.length} Unit Kompetensi, ${elemCount} Elemen, dan ${kukCount} KUK di dalamnya juga akan terhapus.`
                              })
                            }
                            className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded"
                            title="Hapus Skema"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW 1B: HIERARKI SKEMA -> KELOMPOK KERJA (LEVEL > 4) -> UNIT -> ELEMEN -> KUK */}
      {activeTab === 'skema' && skemaDisplayMode === 'hierarchy' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Pane: Daftar Skema Sertifikasi */}
          <div className="lg:col-span-4 bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="p-4 border-b border-slate-200 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-slate-900">
                  Daftar Skema Sertifikasi
                </h2>
                <button
                  onClick={openAddSkemaModal}
                  className="px-2.5 py-1 text-[11px] font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md transition-colors flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" /> Skema
                </button>
              </div>

              <div className="space-y-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={skemaSearch}
                    onChange={(e) => setSkemaSearch(e.target.value)}
                    placeholder="Cari kode, nama skema, atau level..."
                    className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 focus:bg-white"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={skemaCategoryFilter}
                    onChange={(e) => setSkemaCategoryFilter(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  >
                    <option value="ALL">Semua Kategori</option>
                    {categories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                  <select
                    value={skemaLevelFilter}
                    onChange={(e) =>
                      setSkemaLevelFilter(e.target.value as 'ALL' | 'ABOVE4' | 'MAX4')
                    }
                    className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  >
                    <option value="ALL">Semua Level</option>
                    <option value="ABOVE4">Level &gt; 4</option>
                    <option value="MAX4">Level ≤ 4</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="divide-y divide-slate-100 max-h-[720px] overflow-y-auto">
              {filteredSkemaDirectory.length === 0 ? (
                <div className="p-6 text-center space-y-2">
                  <p className="text-xs text-slate-500">
                    Tidak ada skema yang sesuai filter.
                  </p>
                  <button
                    onClick={openAddSkemaModal}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0D6EFD] rounded-lg"
                  >
                    Tambah Skema Baru
                  </button>
                </div>
              ) : (
                filteredSkemaDirectory.map((skema) => {
                  const isSelected = skema.id === selectedSkema?.id;
                  const lv = skema.level ?? 4;
                  const pokjas = skema.kelompokKerjaList || [];
                  const units = skema.unitKompetensiList || [];
                  const elemCount = units.reduce(
                    (acc, u) => acc + (u.elemenList || []).length,
                    0
                  );
                  const kukCount = units.reduce(
                    (acc, u) =>
                      acc +
                      (u.elemenList || []).reduce(
                        (eAcc, el) => eAcc + (el.kukList || []).length,
                        0
                      ),
                    0
                  );

                  return (
                    <div
                      key={skema.id}
                      onClick={() => setSelectedSkemaId(skema.id)}
                      className={`p-4 cursor-pointer transition-colors ${
                        isSelected ? 'bg-blue-50/70' : 'bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 tabular-nums">
                            <span
                              className={`font-mono ${
                                isSelected ? 'text-blue-700 font-semibold' : ''
                              }`}
                            >
                              {skema.kodeSkema}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span
                              className={
                                lv > 4
                                  ? 'text-violet-700 font-semibold'
                                  : 'text-slate-700 font-medium'
                              }
                            >
                              Level {lv}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="truncate">{skema.kategori}</span>
                          </div>
                          <p
                            className={`text-xs font-semibold leading-snug ${
                              isSelected ? 'text-blue-950' : 'text-slate-900'
                            }`}
                          >
                            {skema.namaSkema}
                          </p>
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 tabular-nums pt-0.5">
                            <span>{units.length} Unit</span>
                            <span aria-hidden="true">·</span>
                            <span>{elemCount} Elemen</span>
                            <span aria-hidden="true">·</span>
                            <span>{kukCount} KUK</span>
                            {lv > 4 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-violet-700 font-medium">
                                  {pokjas.length} Pokja
                                </span>
                              </>
                            )}
                          </div>
                        </div>

                        <div
                          className="flex items-center gap-1 shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            onClick={() => openEditSkemaModal(skema)}
                            className="p-1.5 text-slate-500 hover:text-amber-600 hover:bg-amber-50 rounded-md"
                            title="Edit Skema"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() =>
                              setDeleteTarget({
                                kind: 'skema',
                                skemaId: skema.id,
                                label: skema.namaSkema,
                                detail: `${units.length} Unit Kompetensi, ${elemCount} Elemen, dan ${kukCount} KUK di dalamnya juga akan terhapus.`
                              })
                            }
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md"
                            title="Hapus Skema"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Pane: Struktur Skema Terpilih */}
          <div className="lg:col-span-8 bg-white rounded-xl border border-slate-200 overflow-hidden">
            {!selectedSkema ? (
              <div className="p-10 text-center space-y-3">
                <p className="text-sm font-semibold text-slate-800">
                  Belum ada Skema Sertifikasi dipilih
                </p>
                <p className="text-xs text-slate-500">
                  Pilih salah satu skema di panel kiri atau buat skema baru untuk mengelola Level, Kelompok Kerja, Unit Kompetensi, Elemen, dan KUK.
                </p>
                <button
                  onClick={openAddSkemaModal}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0D6EFD] rounded-lg"
                >
                  Tambah Skema Sertifikasi
                </button>
              </div>
            ) : (
              <div>
                {/* Selected Skema Header */}
                <div className="p-5 border-b border-slate-200 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="font-mono font-semibold text-blue-700">
                          {selectedSkema.kodeSkema}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{selectedSkema.kategori}</span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={`font-semibold tabular-nums ${
                            isSelectedAbove4 ? 'text-violet-700' : 'text-slate-800'
                          }`}
                        >
                          Level {selectedSkemaLevel}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          Rp {Number(selectedSkema.biaya || 0).toLocaleString('id-ID')}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            selectedSkema.status === 'Aktif'
                              ? 'text-emerald-700 font-semibold'
                              : 'text-slate-500 font-medium'
                          }
                        >
                          {selectedSkema.status}
                        </span>
                      </div>
                      <h2 className="text-lg font-bold text-slate-900">
                        {selectedSkema.namaSkema}
                      </h2>
                      {selectedSkema.deskripsi && (
                        <p className="text-xs text-slate-600 leading-relaxed max-w-2xl">
                          {selectedSkema.deskripsi}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <div className="flex items-center gap-1.5 text-xs">
                        <span className="text-slate-500 font-medium">Level:</span>
                        <select
                          value={selectedSkemaLevel}
                          onChange={(e) =>
                            handleQuickChangeSkemaLevel(
                              selectedSkema.id,
                              Number(e.target.value)
                            )
                          }
                          className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg border tabular-nums focus:outline-none focus:border-blue-600 ${
                            isSelectedAbove4
                              ? 'bg-violet-50 border-violet-200 text-violet-800'
                              : 'bg-slate-50 border-slate-200 text-slate-800'
                          }`}
                        >
                          {LEVEL_OPTIONS.map((num) => (
                            <option key={num} value={num}>
                              Level {num}
                            </option>
                          ))}
                        </select>
                      </div>
                      <button
                        onClick={() => openEditSkemaModal(selectedSkema)}
                        className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
                      >
                        <Edit className="w-3.5 h-3.5" /> Edit Skema
                      </button>
                      <button
                        onClick={() => openAddUnitModal(selectedSkema.id)}
                        className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#0D6EFD] hover:bg-blue-700 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" /> Tambah Unit Kompetensi
                      </button>
                    </div>
                  </div>

                  {/* KELOMPOK KERJA SECTION (ACTIVE WHEN LEVEL > 4) */}
                  {isSelectedAbove4 ? (
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-bold text-slate-900">
                            Pembagian Unit Kompetensi Berdasarkan Kelompok Kerja (Level {selectedSkemaLevel} &gt; 4)
                          </p>
                          <p className="text-[11px] text-slate-600">
                            Tentukan kelompok kerja secara manual dan bagikan masing-masing unit kompetensi ke kelompok kerja yang sesuai.
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            onClick={() => handleAutoDistributeUnitsToPokja(selectedSkema.id)}
                            className="px-3 py-1.5 text-[11px] font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <Shuffle className="w-3.5 h-3.5 text-violet-600" /> Bagikan Merata
                          </button>
                          <button
                            onClick={() => openAddPokjaModal(selectedSkema.id)}
                            className="px-3 py-1.5 text-[11px] font-semibold text-white bg-violet-600 hover:bg-violet-700 rounded-lg flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <Plus className="w-3.5 h-3.5" /> Tambah Kelompok Kerja
                          </button>
                        </div>
                      </div>

                      {selectedPokjas.length === 0 ? (
                        <div className="p-3 bg-white border border-dashed border-slate-300 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-600">
                          <span>
                            Belum ada Kelompok Kerja manual pada skema Level {selectedSkemaLevel} ini.
                          </span>
                          <button
                            onClick={() => openAddPokjaModal(selectedSkema.id)}
                            className="px-3 py-1.5 text-[11px] font-semibold text-violet-700 bg-violet-50 hover:bg-violet-100 rounded-md whitespace-nowrap w-fit"
                          >
                            + Buat Kelompok Kerja Manual
                          </button>
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                          {selectedPokjas.map((pk) => {
                            const count = (selectedSkema.unitKompetensiList || []).filter(
                              (u) => u.kelompokKerjaId === pk.id
                            ).length;
                            return (
                              <div
                                key={pk.id}
                                className="p-3 bg-white border border-slate-200 rounded-lg flex items-start justify-between gap-2"
                              >
                                <div className="min-w-0 space-y-0.5">
                                  <div className="flex items-center gap-1.5 text-[11px] text-slate-500 tabular-nums">
                                    <span className="font-mono font-semibold text-violet-700">
                                      {pk.kodePokja}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span>{count} Unit Kompetensi</span>
                                  </div>
                                  <p className="text-xs font-semibold text-slate-900">
                                    {pk.namaPokja}
                                  </p>
                                  {pk.deskripsi && (
                                    <p className="text-[11px] text-slate-500 line-clamp-2">
                                      {pk.deskripsi}
                                    </p>
                                  )}
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    onClick={() => openEditPokjaModal(selectedSkema.id, pk)}
                                    className="p-1 text-slate-500 hover:text-amber-600 hover:bg-amber-50 rounded"
                                    title="Edit & Atur Unit Kelompok Kerja"
                                  >
                                    <Edit className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    onClick={() =>
                                      setDeleteTarget({
                                        kind: 'pokja',
                                        skemaId: selectedSkema.id,
                                        pokjaId: pk.id,
                                        label: pk.namaPokja,
                                        detail: `${count} unit kompetensi pada kelompok kerja ini akan dilepas penugasannya.`
                                      })
                                    }
                                    className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded"
                                    title="Hapus Kelompok Kerja"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="px-3.5 py-2.5 rounded-lg bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-600">
                      <span>
                        Skema berada pada <strong className="text-slate-900">Level {selectedSkemaLevel} (≤ 4)</strong>. Jika Level skema lebih besar dari 4, unit kompetensi dapat dibagikan berdasarkan Kelompok Kerja secara manual.
                      </span>
                      <button
                        onClick={() => handleQuickChangeSkemaLevel(selectedSkema.id, 5)}
                        className="px-2.5 py-1 text-[11px] font-semibold text-violet-700 bg-violet-50 hover:bg-violet-100 border border-violet-200 rounded-md whitespace-nowrap shrink-0 w-fit"
                      >
                        Ubah ke Level 5 (&gt; 4)
                      </button>
                    </div>
                  )}

                  {/* Tree Filter & Controls */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100">
                    <div className="relative flex-1 max-w-md">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        value={treeSearch}
                        onChange={(e) => setTreeSearch(e.target.value)}
                        placeholder="Filter unit, kelompok kerja, elemen, atau KUK..."
                        className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 focus:bg-white"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs shrink-0">
                      {isSelectedAbove4 && (
                        <button
                          onClick={() => setGroupByPokjaInTree((v) => !v)}
                          className="px-2.5 py-1.5 text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md font-medium whitespace-nowrap"
                        >
                          {groupByPokjaInTree ? 'Tampilkan Daftar Datar' : 'Kelompokkan per Pokja'}
                        </button>
                      )}
                      <button
                        onClick={() => expandCollapseAllForSelected(true)}
                        className="px-2.5 py-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md font-medium whitespace-nowrap"
                      >
                        Buka Semua
                      </button>
                      <button
                        onClick={() => expandCollapseAllForSelected(false)}
                        className="px-2.5 py-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md font-medium whitespace-nowrap"
                      >
                        Tutup Semua
                      </button>
                    </div>
                  </div>
                </div>

                {/* Level 1: Unit Kompetensi List (Grouped by Kelompok Kerja when Level > 4) */}
                <div className="p-5 space-y-4">
                  {filteredSelectedUnits.length === 0 ? (
                    <div className="p-8 text-center border border-dashed border-slate-200 rounded-xl space-y-2.5">
                      <p className="text-xs font-semibold text-slate-700">
                        {treeSearch
                          ? 'Tidak ada unit, elemen, atau KUK yang cocok dengan pencarian.'
                          : 'Belum ada data Unit Kompetensi pada skema ini.'}
                      </p>
                      <button
                        onClick={() => openAddUnitModal(selectedSkema.id)}
                        className="px-4 py-2 text-xs font-semibold text-white bg-[#0D6EFD] hover:bg-blue-700 rounded-lg inline-flex items-center gap-1.5"
                      >
                        <Plus className="w-3.5 h-3.5" /> Tambah Unit Kompetensi Pertama
                      </button>
                    </div>
                  ) : isSelectedAbove4 && groupByPokjaInTree ? (
                    <div className="space-y-5">
                      {groupedSelectedUnitsByPokja.map((group) => (
                        <div
                          key={group.pokja ? group.pokja.id : 'unassigned'}
                          className="space-y-2.5"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-1.5 border-b border-slate-200">
                            <div className="flex items-center gap-2 text-xs">
                              <FolderKanban
                                className={`w-4 h-4 ${
                                  group.pokja ? 'text-violet-600' : 'text-amber-600'
                                }`}
                              />
                              <span className="font-bold text-slate-900">
                                {group.pokja
                                  ? `${group.pokja.kodePokja} · ${group.pokja.namaPokja}`
                                  : 'Belum Ditentukan Kelompok Kerja'}
                              </span>
                              <span className="text-slate-500 tabular-nums">
                                ({group.units.length} Unit)
                              </span>
                            </div>

                            {group.pokja && (
                              <div className="flex items-center gap-2">
                                <button
                                  onClick={() =>
                                    openEditPokjaModal(selectedSkema.id, group.pokja!)
                                  }
                                  className="text-[11px] font-semibold text-violet-700 hover:underline whitespace-nowrap"
                                >
                                  Atur Unit Pokja
                                </button>
                                <button
                                  onClick={() =>
                                    openAddUnitModal(selectedSkema.id, group.pokja!.id)
                                  }
                                  className="text-[11px] font-semibold text-blue-700 hover:underline whitespace-nowrap"
                                >
                                  + Tambah Unit di Pokja Ini
                                </button>
                              </div>
                            )}
                          </div>

                          {group.units.length === 0 ? (
                            <p className="text-xs text-slate-500 italic py-2">
                              Belum ada unit kompetensi yang dibagikan ke kelompok kerja ini. Pilih kelompok kerja pada dropdown unit atau klik &quot;Atur Unit Pokja&quot;.
                            </p>
                          ) : (
                            <div className="space-y-3">
                              {group.units.map((unit, idx) =>
                                renderUnitAccordionCard(
                                  selectedSkema,
                                  unit,
                                  `${group.pokja?.kodePokja || '1'}.${idx + 1}`
                                )
                              )}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {filteredSelectedUnits.map((unit, uIdx) =>
                        renderUnitAccordionCard(selectedSkema, unit, `1.${uIdx + 1}`)
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* VIEW 2: DATA KELOMPOK KERJA (POKJA) */}
      {activeTab === 'pokja' && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <div className="relative w-full sm:w-72">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={pokjaSearch}
                  onChange={(e) => setPokjaSearch(e.target.value)}
                  placeholder="Cari nama pokja, skema, atau kode unit..."
                  className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 focus:bg-white"
                />
              </div>

              <select
                value={pokjaFilterSkemaId}
                onChange={(e) => setPokjaFilterSkemaId(e.target.value)}
                className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 max-w-xs"
              >
                <option value="ALL">Semua Skema Sertifikasi ({skemaList.length})</option>
                {skemaList.map((sk) => (
                  <option key={sk.id} value={sk.id}>
                    {sk.kodeSkema} (Level {sk.level ?? 4}) — {sk.namaSkema}
                  </option>
                ))}
              </select>
            </div>

            <div className="text-xs text-slate-500 tabular-nums">
              Menampilkan <strong className="text-slate-900">{flattenedPokja.length}</strong> kelompok kerja
            </div>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700">
                  <th className="py-3 px-3 w-12 text-center">No</th>
                  <th className="py-3 px-3 w-24">Kode</th>
                  <th className="py-3 px-3">Nama Kelompok Kerja</th>
                  <th className="py-3 px-3">Skema Sertifikasi</th>
                  <th className="py-3 px-3 w-24">Level</th>
                  <th className="py-3 px-3">Pembagian Unit Kompetensi</th>
                  <th className="py-3 px-3 text-center w-40">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs text-slate-800">
                {flattenedPokja.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-500">
                      Belum ada Kelompok Kerja yang didefinisikan untuk filter ini.
                    </td>
                  </tr>
                ) : (
                  flattenedPokja.map(({ skema, pokja, assignedUnits }, idx) => (
                    <tr
                      key={`${skema.id}-${pokja.id}`}
                      className="hover:bg-slate-50 transition-colors"
                    >
                      <td className="py-2.5 px-3 text-center text-slate-500 tabular-nums align-top">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-semibold text-violet-700 align-top whitespace-nowrap">
                        {pokja.kodePokja}
                      </td>
                      <td className="py-2.5 px-3 align-top">
                        <p className="font-semibold text-slate-900">{pokja.namaPokja}</p>
                        {pokja.deskripsi && (
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            {pokja.deskripsi}
                          </p>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 align-top">
                        <span className="font-mono text-[11px] text-blue-700">
                          {skema.kodeSkema}
                        </span>
                        <span aria-hidden="true"> · </span>
                        <span>{skema.namaSkema}</span>
                      </td>
                      <td className="py-2.5 px-3 align-top tabular-nums font-semibold">
                        <span
                          className={
                            (skema.level ?? 4) > 4 ? 'text-violet-700' : 'text-slate-600'
                          }
                        >
                          Level {skema.level ?? 4}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 align-top">
                        {assignedUnits.length === 0 ? (
                          <span className="text-slate-400 italic">
                            Belum ada unit dibagikan
                          </span>
                        ) : (
                          <ul className="space-y-1">
                            {assignedUnits.map((u) => (
                              <li key={u.id} className="text-[11px] text-slate-700">
                                <span className="font-mono font-semibold text-slate-900">
                                  {u.kodeUnit}
                                </span>{' '}
                                — {u.judulUnit}
                              </li>
                            ))}
                          </ul>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-center align-top">
                        <div className="inline-flex items-center gap-1">
                          <button
                            onClick={() => openEditPokjaModal(skema.id, pokja)}
                            className="px-2 py-1 text-[11px] font-semibold text-violet-700 bg-violet-50 hover:bg-violet-100 rounded whitespace-nowrap"
                          >
                            Atur Unit
                          </button>
                          <button
                            onClick={() => drillIntoHierarchy(skema.id)}
                            className="px-2 py-1 text-[11px] font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded whitespace-nowrap"
                          >
                            Hierarki
                          </button>
                          <button
                            onClick={() =>
                              setDeleteTarget({
                                kind: 'pokja',
                                skemaId: skema.id,
                                pokjaId: pokja.id,
                                label: pokja.namaPokja,
                                detail: `${assignedUnits.length} unit kompetensi di kelompok kerja ini akan dilepas.`
                              })
                            }
                            className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded"
                            title="Hapus Kelompok Kerja"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW 3: DATA MASTER UNIT KOMPETENSI (1) */}
      {activeTab === 'unit' && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <div className="relative w-full sm:w-72">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={unitSearch}
                  onChange={(e) => setUnitSearch(e.target.value)}
                  placeholder="Cari kode unit, judul unit, pokja..."
                  className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 focus:bg-white"
                />
              </div>

              <select
                value={unitFilterSkemaId}
                onChange={(e) => setUnitFilterSkemaId(e.target.value)}
                className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 max-w-xs"
              >
                <option value="ALL">Semua Skema Sertifikasi ({skemaList.length})</option>
                {skemaList.map((sk) => (
                  <option key={sk.id} value={sk.id}>
                    {sk.kodeSkema} (Level {sk.level ?? 4}) — {sk.namaSkema}
                  </option>
                ))}
              </select>
            </div>

            <div className="text-xs text-slate-500 tabular-nums">
              Menampilkan <strong className="text-slate-900">{flattenedUnits.length}</strong> unit kompetensi
            </div>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700">
                  <th className="py-3 px-3 w-12 text-center">No</th>
                  <th className="py-3 px-3">Kode Unit</th>
                  <th className="py-3 px-3">Judul Unit Kompetensi</th>
                  <th className="py-3 px-3">Skema Induk</th>
                  <th className="py-3 px-3 w-20">Level</th>
                  <th className="py-3 px-3">Kelompok Kerja</th>
                  <th className="py-3 px-3 text-right">Elemen</th>
                  <th className="py-3 px-3 text-right">KUK</th>
                  <th className="py-3 px-3 text-center w-40">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs text-slate-800">
                {flattenedUnits.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-8 text-center text-slate-500">
                      Belum ada Unit Kompetensi untuk filter yang dipilih.
                    </td>
                  </tr>
                ) : (
                  flattenedUnits.map(({ skema, unit, elemenCount, kukCount }, idx) => {
                    const lv = skema.level ?? 4;
                    const pokjas = skema.kelompokKerjaList || [];
                    return (
                      <tr
                        key={`${skema.id}-${unit.id}`}
                        className="hover:bg-slate-50 transition-colors"
                      >
                        <td className="py-2.5 px-3 text-center text-slate-500 tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="py-2.5 px-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                          {unit.kodeUnit}
                        </td>
                        <td className="py-2.5 px-3 font-medium text-slate-900">
                          {unit.judulUnit}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600">
                          <span className="font-mono text-[11px] text-blue-700">
                            {skema.kodeSkema}
                          </span>
                          <span aria-hidden="true"> · </span>
                          <span>{skema.namaSkema}</span>
                        </td>
                        <td className="py-2.5 px-3 tabular-nums font-semibold whitespace-nowrap">
                          <span className={lv > 4 ? 'text-violet-700' : 'text-slate-600'}>
                            Level {lv}
                          </span>
                        </td>
                        <td className="py-2.5 px-3">
                          {lv > 4 ? (
                            <select
                              value={unit.kelompokKerjaId || ''}
                              onChange={(e) =>
                                handleAssignUnitToPokja(
                                  skema.id,
                                  unit.id,
                                  e.target.value
                                )
                              }
                              className="px-2 py-1 text-[11px] bg-white border border-slate-200 rounded-md text-slate-700 focus:outline-none focus:border-blue-600 max-w-[190px]"
                            >
                              <option value="">-- Pilih Pokja --</option>
                              {pokjas.map((pk) => (
                                <option key={pk.id} value={pk.id}>
                                  {pk.kodePokja} · {pk.namaPokja}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className="text-slate-400">Level ≤ 4</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right tabular-nums font-medium">
                          {elemenCount}
                        </td>
                        <td className="py-2.5 px-3 text-right tabular-nums font-medium">
                          {kukCount}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <div className="inline-flex items-center gap-1">
                            <button
                              onClick={() => drillIntoHierarchy(skema.id, unit.id)}
                              className="px-2 py-1 text-[11px] font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded whitespace-nowrap"
                            >
                              Elemen &amp; KUK
                            </button>
                            <button
                              onClick={() => openEditUnitModal(skema.id, unit)}
                              className="p-1 text-slate-500 hover:text-amber-600 hover:bg-amber-50 rounded"
                              title="Edit Unit"
                            >
                              <Edit className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() =>
                                setDeleteTarget({
                                  kind: 'unit',
                                  skemaId: skema.id,
                                  unitId: unit.id,
                                  label: `${unit.kodeUnit} — ${unit.judulUnit}`,
                                  detail: `${elemenCount} Elemen Kompetensi dan ${kukCount} KUK di dalamnya juga akan terhapus.`
                                })
                              }
                              className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded"
                              title="Hapus Unit"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW 4: DATA MASTER ELEMEN KOMPETENSI (1.1) */}
      {activeTab === 'elemen' && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={elemenSearch}
                  onChange={(e) => setElemenSearch(e.target.value)}
                  placeholder="Cari elemen atau unit..."
                  className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 focus:bg-white"
                />
              </div>

              <select
                value={elemenFilterSkemaId}
                onChange={(e) => {
                  setElemenFilterSkemaId(e.target.value);
                  setElemenFilterUnitId('ALL');
                }}
                className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 max-w-xs"
              >
                <option value="ALL">Semua Skema Sertifikasi</option>
                {skemaList.map((sk) => (
                  <option key={sk.id} value={sk.id}>
                    {sk.kodeSkema} — {sk.namaSkema}
                  </option>
                ))}
              </select>

              <select
                value={elemenFilterUnitId}
                onChange={(e) => setElemenFilterUnitId(e.target.value)}
                className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 max-w-xs"
              >
                <option value="ALL">Semua Unit Kompetensi</option>
                {elemenFilterUnits.map(({ skema, unit }) => (
                  <option key={`${skema.id}-${unit.id}`} value={unit.id}>
                    {unit.kodeUnit} — {unit.judulUnit}
                  </option>
                ))}
              </select>
            </div>

            <div className="text-xs text-slate-500 tabular-nums">
              Menampilkan <strong className="text-slate-900">{flattenedElemen.length}</strong> elemen kompetensi
            </div>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700">
                  <th className="py-3 px-3 w-12 text-center">No</th>
                  <th className="py-3 px-3 w-24">Kode</th>
                  <th className="py-3 px-3">Nama Elemen Kompetensi</th>
                  <th className="py-3 px-3">Unit Kompetensi Induk</th>
                  <th className="py-3 px-3">Skema Sertifikasi</th>
                  <th className="py-3 px-3 text-right">KUK</th>
                  <th className="py-3 px-3 text-center w-36">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs text-slate-800">
                {flattenedElemen.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-500">
                      Belum ada Elemen Kompetensi untuk filter yang dipilih.
                    </td>
                  </tr>
                ) : (
                  flattenedElemen.map(({ skema, unit, elemen, kukCount }, idx) => (
                    <tr
                      key={`${skema.id}-${unit.id}-${elemen.id}`}
                      className="hover:bg-slate-50 transition-colors"
                    >
                      <td className="py-2.5 px-3 text-center text-slate-500 tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-semibold text-emerald-700 tabular-nums">
                        {elemen.kodeElemen}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-slate-900">
                        {elemen.namaElemen}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">
                        <span className="font-mono text-[11px] text-slate-800">
                          {unit.kodeUnit}
                        </span>
                        <span aria-hidden="true"> · </span>
                        <span>{unit.judulUnit}</span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">{skema.namaSkema}</td>
                      <td className="py-2.5 px-3 text-right tabular-nums font-medium">
                        {kukCount}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <div className="inline-flex items-center gap-1">
                          <button
                            onClick={() =>
                              drillIntoHierarchy(skema.id, unit.id, elemen.id)
                            }
                            className="px-2 py-1 text-[11px] font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded whitespace-nowrap"
                          >
                            Lihat KUK
                          </button>
                          <button
                            onClick={() => openEditElemenModal(skema.id, unit.id, elemen)}
                            className="p-1 text-slate-500 hover:text-amber-600 hover:bg-amber-50 rounded"
                            title="Edit Elemen"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() =>
                              setDeleteTarget({
                                kind: 'elemen',
                                skemaId: skema.id,
                                unitId: unit.id,
                                elemenId: elemen.id,
                                label: `Elemen ${elemen.kodeElemen} — ${elemen.namaElemen}`,
                                detail: `${kukCount} Kriteria Unjuk Kerja (KUK) di dalamnya juga akan terhapus.`
                              })
                            }
                            className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded"
                            title="Hapus Elemen"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW 5: DATA MASTER KRITERIA UNJUK KERJA / KUK (1.1.1) */}
      {activeTab === 'kuk' && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 flex-1">
              <div className="relative w-full sm:w-60">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={kukSearch}
                  onChange={(e) => setKukSearch(e.target.value)}
                  placeholder="Cari kode atau deskripsi KUK..."
                  className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 focus:bg-white"
                />
              </div>

              <select
                value={kukFilterSkemaId}
                onChange={(e) => {
                  setKukFilterSkemaId(e.target.value);
                  setKukFilterUnitId('ALL');
                  setKukFilterElemenId('ALL');
                }}
                className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 max-w-[220px]"
              >
                <option value="ALL">Semua Skema</option>
                {skemaList.map((sk) => (
                  <option key={sk.id} value={sk.id}>
                    {sk.kodeSkema} — {sk.namaSkema}
                  </option>
                ))}
              </select>

              <select
                value={kukFilterUnitId}
                onChange={(e) => {
                  setKukFilterUnitId(e.target.value);
                  setKukFilterElemenId('ALL');
                }}
                className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 max-w-[220px]"
              >
                <option value="ALL">Semua Unit Kompetensi</option>
                {kukFilterUnits.map(({ skema, unit }) => (
                  <option key={`${skema.id}-${unit.id}`} value={unit.id}>
                    {unit.kodeUnit} — {unit.judulUnit}
                  </option>
                ))}
              </select>

              <select
                value={kukFilterElemenId}
                onChange={(e) => setKukFilterElemenId(e.target.value)}
                className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 max-w-[220px]"
              >
                <option value="ALL">Semua Elemen Kompetensi</option>
                {kukFilterElemens.map(({ unit, elemen }) => (
                  <option key={`${unit.id}-${elemen.id}`} value={elemen.id}>
                    {elemen.kodeElemen} — {elemen.namaElemen}
                  </option>
                ))}
              </select>
            </div>

            <div className="text-xs text-slate-500 tabular-nums shrink-0">
              Menampilkan <strong className="text-slate-900">{flattenedKuk.length}</strong> KUK
            </div>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700">
                  <th className="py-3 px-3 w-12 text-center">No</th>
                  <th className="py-3 px-3 w-20">KUK</th>
                  <th className="py-3 px-3">Kriteria Unjuk Kerja</th>
                  <th className="py-3 px-3">Elemen Kompetensi</th>
                  <th className="py-3 px-3">Unit Kompetensi</th>
                  <th className="py-3 px-3">Skema</th>
                  <th className="py-3 px-3 text-center w-24">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs text-slate-800">
                {flattenedKuk.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-500">
                      Belum ada Kriteria Unjuk Kerja (KUK) untuk filter yang dipilih.
                    </td>
                  </tr>
                ) : (
                  flattenedKuk.map(({ skema, unit, elemen, kuk }, idx) => (
                    <tr
                      key={`${skema.id}-${unit.id}-${elemen.id}-${kuk.id}`}
                      className="hover:bg-slate-50 transition-colors"
                    >
                      <td className="py-2.5 px-3 text-center text-slate-500 tabular-nums align-top">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-semibold text-blue-700 tabular-nums align-top">
                        {kuk.kodeKuk}
                      </td>
                      <td className="py-2.5 px-3 text-slate-900 leading-relaxed align-top">
                        {kuk.deskripsi}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 align-top">
                        <span className="font-mono text-[11px] text-emerald-700">
                          {elemen.kodeElemen}
                        </span>
                        <span aria-hidden="true"> · </span>
                        <span>{elemen.namaElemen}</span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 align-top">
                        <span className="font-mono text-[11px]">{unit.kodeUnit}</span>
                        <span aria-hidden="true"> · </span>
                        <span>{unit.judulUnit}</span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 align-top">
                        {skema.kodeSkema}
                      </td>
                      <td className="py-2.5 px-3 text-center align-top">
                        <div className="inline-flex items-center gap-1">
                          <button
                            onClick={() =>
                              openEditKukModal(skema.id, unit.id, elemen.id, kuk)
                            }
                            className="p-1 text-slate-500 hover:text-amber-600 hover:bg-amber-50 rounded"
                            title="Edit KUK"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() =>
                              setDeleteTarget({
                                kind: 'kuk',
                                skemaId: skema.id,
                                unitId: unit.id,
                                elemenId: elemen.id,
                                kukId: kuk.id,
                                label: `KUK ${kuk.kodeKuk}`,
                                detail: kuk.deskripsi
                              })
                            }
                            className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded"
                            title="Hapus KUK"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL 1: SKEMA SERTIFIKASI */}
      {skemaModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-lg w-full p-6 border border-slate-200 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 text-base">
                {editingSkemaId
                  ? 'Edit Skema Sertifikasi'
                  : 'Tambah Skema Sertifikasi Baru'}
              </h3>
              <button
                onClick={() => setSkemaModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveSkema} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Kode Skema
                  </label>
                  <input
                    type="text"
                    required
                    value={skemaForm.kodeSkema}
                    onChange={(e) =>
                      setSkemaForm({ ...skemaForm, kodeSkema: e.target.value })
                    }
                    placeholder="SKM-INFT-04"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 focus:bg-white font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Level KKNI
                  </label>
                  <select
                    value={skemaForm.level}
                    onChange={(e) =>
                      setSkemaForm({ ...skemaForm, level: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 focus:bg-white tabular-nums"
                  >
                    {LEVEL_OPTIONS.map((num) => (
                      <option key={num} value={num}>
                        Level {num} {num > 4 ? '(Pokja)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Status Skema
                  </label>
                  <select
                    value={skemaForm.status}
                    onChange={(e) =>
                      setSkemaForm({
                        ...skemaForm,
                        status: e.target.value as 'Aktif' | 'Nonaktif'
                      })
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 focus:bg-white"
                  >
                    <option value="Aktif">Aktif</option>
                    <option value="Nonaktif">Nonaktif</option>
                  </select>
                </div>
              </div>

              {skemaForm.level > 4 && (
                <div className="p-2.5 rounded-lg bg-violet-50 border border-violet-200 text-[11px] text-violet-900">
                  Level {skemaForm.level} (&gt; 4) mengaktifkan pembagian Unit Kompetensi berdasarkan Kelompok Kerja secara manual pada skema ini.
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Nama Skema Sertifikasi
                </label>
                <input
                  type="text"
                  required
                  value={skemaForm.namaSkema}
                  onChange={(e) =>
                    setSkemaForm({ ...skemaForm, namaSkema: e.target.value })
                  }
                  placeholder="Contoh: Pengembang Perangkat Lunak (Software Developer)"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 focus:bg-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Kategori Bidang
                  </label>
                  <input
                    type="text"
                    required
                    value={skemaForm.kategori}
                    onChange={(e) =>
                      setSkemaForm({ ...skemaForm, kategori: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 focus:bg-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Biaya Asesmen (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={skemaForm.biaya}
                    onChange={(e) =>
                      setSkemaForm({
                        ...skemaForm,
                        biaya: Number(e.target.value)
                      })
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 focus:bg-white tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Deskripsi Skema
                </label>
                <textarea
                  rows={2}
                  value={skemaForm.deskripsi}
                  onChange={(e) =>
                    setSkemaForm({ ...skemaForm, deskripsi: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 focus:bg-white"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Persyaratan Pendaftaran (1 baris per poin)
                </label>
                <textarea
                  rows={2}
                  value={skemaForm.persyaratanText}
                  onChange={(e) =>
                    setSkemaForm({ ...skemaForm, persyaratanText: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 focus:bg-white"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSkemaModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0D6EFD] hover:bg-blue-700 rounded-lg"
                >
                  Simpan Skema
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: KELOMPOK KERJA (POKJA) + MANUAL UNIT ASSIGNMENT */}
      {pokjaModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-xl w-full p-6 border border-slate-200 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 text-base">
                {editingPokjaRef
                  ? 'Edit Kelompok Kerja & Pembagian Unit'
                  : 'Tambah Kelompok Kerja Manual'}
              </h3>
              <button
                onClick={() => setPokjaModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSavePokja} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Skema Sertifikasi Induk
                </label>
                <select
                  required
                  disabled={Boolean(editingPokjaRef)}
                  value={pokjaForm.skemaId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    const nextSk = skemaList.find((s) => s.id === nextId);
                    const nextOrder = String(
                      (nextSk?.kelompokKerjaList?.length || 0) + 1
                    ).padStart(2, '0');
                    setPokjaForm({
                      ...pokjaForm,
                      skemaId: nextId,
                      kodePokja: `PK-${nextOrder}`,
                      assignedUnitIds: []
                    });
                  }}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 focus:bg-white disabled:opacity-70"
                >
                  <option value="">-- Pilih Skema Sertifikasi --</option>
                  {skemaList.map((sk) => (
                    <option key={sk.id} value={sk.id}>
                      {sk.kodeSkema} (Level {sk.level ?? 4}) — {sk.namaSkema}
                    </option>
                  ))}
                </select>
                {pokjaModalTargetSkema && (pokjaModalTargetSkema.level ?? 4) <= 4 && (
                  <p className="text-[11px] text-amber-700 mt-1">
                    Catatan: Skema ini saat ini berada di Level {pokjaModalTargetSkema.level ?? 4}. Pembagian kelompok kerja direkomendasikan untuk Level &gt; 4.
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Kode Pokja
                  </label>
                  <input
                    type="text"
                    required
                    value={pokjaForm.kodePokja}
                    onChange={(e) =>
                      setPokjaForm({ ...pokjaForm, kodePokja: e.target.value })
                    }
                    placeholder="PK-01"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 focus:bg-white font-mono"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">
                    Nama Kelompok Kerja
                  </label>
                  <input
                    type="text"
                    required
                    value={pokjaForm.namaPokja}
                    onChange={(e) =>
                      setPokjaForm({ ...pokjaForm, namaPokja: e.target.value })
                    }
                    placeholder="Contoh: Kelompok Kerja 1: Perancangan & Arsitektur"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Deskripsi / Ruang Lingkup (Opsional)
                </label>
                <input
                  type="text"
                  value={pokjaForm.deskripsi}
                  onChange={(e) =>
                    setPokjaForm({ ...pokjaForm, deskripsi: e.target.value })
                  }
                  placeholder="Ringkasan fokus unit kompetensi dalam kelompok kerja ini"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 focus:bg-white"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="font-semibold text-slate-700">
                    Pilih Unit Kompetensi untuk Kelompok Kerja Ini ({pokjaForm.assignedUnitIds.length} dipilih)
                  </label>
                </div>
                <div className="max-h-48 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100 bg-slate-50/50">
                  {!pokjaModalTargetSkema ||
                  (pokjaModalTargetSkema.unitKompetensiList || []).length === 0 ? (
                    <p className="p-3 text-slate-500 text-center">
                      Belum ada unit kompetensi pada skema ini.
                    </p>
                  ) : (
                    (pokjaModalTargetSkema.unitKompetensiList || []).map((u) => {
                      const checked = pokjaForm.assignedUnitIds.includes(u.id);
                      return (
                        <label
                          key={u.id}
                          className="flex items-start gap-2.5 p-2.5 hover:bg-white cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleUnitInPokjaForm(u.id)}
                            className="mt-0.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold text-slate-900">
                              <span className="font-mono text-blue-700">{u.kodeUnit}</span>{' '}
                              — {u.judulUnit}
                            </p>
                            {u.kelompokKerjaNama &&
                              u.kelompokKerjaId !== editingPokjaRef?.pokjaId && (
                                <p className="text-[11px] text-slate-500">
                                  Saat ini di: {u.kelompokKerjaNama}
                                </p>
                              )}
                          </div>
                        </label>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPokjaModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-violet-600 hover:bg-violet-700 rounded-lg"
                >
                  Simpan Kelompok Kerja
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: UNIT KOMPETENSI (LEVEL 1) */}
      {unitModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-lg w-full p-6 border border-slate-200 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 text-base">
                {editingUnitRef
                  ? 'Edit Unit Kompetensi'
                  : 'Tambah Unit Kompetensi (Level 1)'}
              </h3>
              <button
                onClick={() => setUnitModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveUnit} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Skema Sertifikasi Induk
                </label>
                <select
                  required
                  value={unitForm.skemaId}
                  onChange={(e) =>
                    setUnitForm({
                      ...unitForm,
                      skemaId: e.target.value,
                      kelompokKerjaId: ''
                    })
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 focus:bg-white"
                >
                  <option value="">-- Pilih Skema Sertifikasi --</option>
                  {skemaList.map((sk) => (
                    <option key={sk.id} value={sk.id}>
                      {sk.kodeSkema} (Level {sk.level ?? 4}) — {sk.namaSkema}
                    </option>
                  ))}
                </select>
              </div>

              {unitModalTargetSkema && (unitModalTargetSkema.level ?? 4) > 4 && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Kelompok Kerja (Skema Level {unitModalTargetSkema.level} &gt; 4)
                  </label>
                  <select
                    value={unitForm.kelompokKerjaId}
                    onChange={(e) =>
                      setUnitForm({ ...unitForm, kelompokKerjaId: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 focus:bg-white"
                  >
                    <option value="">-- Belum Ditentukan --</option>
                    {(unitModalTargetSkema.kelompokKerjaList || []).map((pk) => (
                      <option key={pk.id} value={pk.id}>
                        {pk.kodePokja} — {pk.namaPokja}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Kode Unit Kompetensi
                  </label>
                  <input
                    type="text"
                    required
                    value={unitForm.kodeUnit}
                    onChange={(e) =>
                      setUnitForm({ ...unitForm, kodeUnit: e.target.value })
                    }
                    placeholder="Contoh: J.620100.004.01"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 focus:bg-white font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Standar SKKNI
                  </label>
                  <input
                    type="text"
                    required
                    value={unitForm.standarSkkni}
                    onChange={(e) =>
                      setUnitForm({ ...unitForm, standarSkkni: e.target.value })
                    }
                    placeholder="Contoh: SKKNI 2019-282"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Judul Unit Kompetensi
                </label>
                <input
                  type="text"
                  required
                  value={unitForm.judulUnit}
                  onChange={(e) =>
                    setUnitForm({ ...unitForm, judulUnit: e.target.value })
                  }
                  placeholder="Contoh: Menggunakan Struktur Data"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 focus:bg-white"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setUnitModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0D6EFD] hover:bg-blue-700 rounded-lg"
                >
                  Simpan Unit Kompetensi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: ELEMEN KOMPETENSI (LEVEL 1.1) */}
      {elemenModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-lg w-full p-6 border border-slate-200 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 text-base">
                {editingElemenRef
                  ? 'Edit Elemen Kompetensi'
                  : 'Tambah Elemen Kompetensi (Level 1.1)'}
              </h3>
              <button
                onClick={() => setElemenModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveElemen} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Skema Sertifikasi
                </label>
                <select
                  required
                  value={elemenForm.skemaId}
                  onChange={(e) => {
                    const nextSkemaId = e.target.value;
                    const nextSk = skemaList.find((s) => s.id === nextSkemaId);
                    setElemenForm({
                      ...elemenForm,
                      skemaId: nextSkemaId,
                      unitId: nextSk?.unitKompetensiList?.[0]?.id || ''
                    });
                  }}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 focus:bg-white"
                >
                  <option value="">-- Pilih Skema Sertifikasi --</option>
                  {skemaList.map((sk) => (
                    <option key={sk.id} value={sk.id}>
                      {sk.kodeSkema} — {sk.namaSkema}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Unit Kompetensi Induk
                </label>
                <select
                  required
                  value={elemenForm.unitId}
                  onChange={(e) =>
                    setElemenForm({ ...elemenForm, unitId: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 focus:bg-white"
                >
                  <option value="">-- Pilih Unit Kompetensi --</option>
                  {elemenModalUnits.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.kodeUnit} — {u.judulUnit}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Kode Elemen
                </label>
                <input
                  type="text"
                  required
                  value={elemenForm.kodeElemen}
                  onChange={(e) =>
                    setElemenForm({ ...elemenForm, kodeElemen: e.target.value })
                  }
                  placeholder="Contoh: 01"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 focus:bg-white font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Nama Elemen Kompetensi
                </label>
                <textarea
                  rows={2}
                  required
                  value={elemenForm.namaElemen}
                  onChange={(e) =>
                    setElemenForm({ ...elemenForm, namaElemen: e.target.value })
                  }
                  placeholder="Contoh: Mengidentifikasi konsep data dan struktur data"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 focus:bg-white"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setElemenModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0D6EFD] hover:bg-blue-700 rounded-lg"
                >
                  Simpan Elemen Kompetensi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 5: KRITERIA UNJUK KERJA / KUK (LEVEL 1.1.1) */}
      {kukModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-lg w-full p-6 border border-slate-200 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 text-base">
                {editingKukRef
                  ? 'Edit Kriteria Unjuk Kerja (KUK)'
                  : 'Tambah Kriteria Unjuk Kerja (Level 1.1.1)'}
              </h3>
              <button
                onClick={() => setKukModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveKuk} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Skema Sertifikasi
                </label>
                <select
                  required
                  value={kukForm.skemaId}
                  onChange={(e) => {
                    const nextSkemaId = e.target.value;
                    const nextSk = skemaList.find((s) => s.id === nextSkemaId);
                    const nextUnit = nextSk?.unitKompetensiList?.[0];
                    setKukForm({
                      ...kukForm,
                      skemaId: nextSkemaId,
                      unitId: nextUnit?.id || '',
                      elemenId: nextUnit?.elemenList?.[0]?.id || ''
                    });
                  }}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 focus:bg-white"
                >
                  <option value="">-- Pilih Skema Sertifikasi --</option>
                  {skemaList.map((sk) => (
                    <option key={sk.id} value={sk.id}>
                      {sk.kodeSkema} — {sk.namaSkema}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Unit Kompetensi
                </label>
                <select
                  required
                  value={kukForm.unitId}
                  onChange={(e) => {
                    const nextUnitId = e.target.value;
                    const nextUnit = kukModalUnits.find((u) => u.id === nextUnitId);
                    setKukForm({
                      ...kukForm,
                      unitId: nextUnitId,
                      elemenId: nextUnit?.elemenList?.[0]?.id || ''
                    });
                  }}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 focus:bg-white"
                >
                  <option value="">-- Pilih Unit Kompetensi --</option>
                  {kukModalUnits.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.kodeUnit} — {u.judulUnit}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Elemen Kompetensi Induk
                </label>
                <select
                  required
                  value={kukForm.elemenId}
                  onChange={(e) =>
                    setKukForm({ ...kukForm, elemenId: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 focus:bg-white"
                >
                  <option value="">-- Pilih Elemen Kompetensi --</option>
                  {kukModalElemens.map((el) => (
                    <option key={el.id} value={el.id}>
                      {el.kodeElemen} — {el.namaElemen}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Kode KUK
                </label>
                <input
                  type="text"
                  required
                  value={kukForm.kodeKuk}
                  onChange={(e) =>
                    setKukForm({ ...kukForm, kodeKuk: e.target.value })
                  }
                  placeholder="Contoh: 1.1"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 focus:bg-white font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Deskripsi Kriteria Unjuk Kerja (KUK)
                </label>
                <textarea
                  rows={3}
                  required
                  value={kukForm.deskripsi}
                  onChange={(e) =>
                    setKukForm({ ...kukForm, deskripsi: e.target.value })
                  }
                  placeholder="Contoh: Konsep data dan struktur data diidentifikasi sesuai dengan konteks permasalahan."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 focus:bg-white"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setKukModalOpen(false)}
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

      {/* Delete Confirmation */}
      <SweetAlert
        isOpen={Boolean(deleteTarget)}
        type="confirm"
        title={`Hapus ${deleteTarget?.label || 'Data'}?`}
        message={
          deleteTarget?.detail ||
          'Apakah Anda yakin ingin menghapus data kompetensi ini?'
        }
        confirmText="Ya, Hapus"
        cancelText="Batal"
        onConfirm={handleConfirmDelete}
        onClose={() => setDeleteTarget(null)}
      />

      {/* Feedback Notification */}
      <SweetAlert
        isOpen={alertState.open}
        type={alertState.type}
        title={alertState.title}
        message={alertState.message}
        onClose={() => setAlertState((prev) => ({ ...prev, open: false }))}
      />
    </div>
  );
};
