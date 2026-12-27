import React, { Component, ErrorInfo, ReactNode, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, User as FirebaseUser } from 'firebase/auth';
import {
  AlertTriangle,
  Calendar,
  CheckCheck,
  CheckCircle2,
  ClipboardCheck,
  Cloud,
  CloudOff,
  Database,
  Download,
  HelpCircle,
  Layers,
  Lock,
  MessageSquare,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  XCircle
} from 'lucide-react';
import { auth, googleAuthProvider } from '../../firebase';
import { INITIAL_SKEMA } from '../../data/mockData';
import {
  APL01Data,
  Asesi,
  IA03AssessmentData,
  IA03PertanyaanItem,
  JadwalUji,
  MasterMUK,
  SkemaSertifikasi,
  UnitKompetensi,
  User
} from '../../types';
import { sanitizeSafeId } from '../../utils/ia01Firestore';
import {
  buildIa03DocId,
  saveIA03AssessmentToFirestore,
  subscribeIA03Assessments
} from '../../utils/ia03Firestore';
import { exportIa03Pdf } from '../../utils/ia03PdfExport';
import { SignaturePad } from '../common/SignaturePad';
import { SweetAlert } from '../common/SweetAlert';

interface FRIA03FormProps {
  currentUser?: User | null;
  submissions?: APL01Data[];
  skemaList?: SkemaSertifikasi[];
  masterMukList?: MasterMUK[];
  asesiList?: Asesi[];
  jadwalList?: JadwalUji[];
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

class IA03ErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  declare readonly props: Readonly<{ children: ReactNode }>;
  declare setState: (
    state: ErrorBoundaryState | ((prevState: Readonly<ErrorBoundaryState>) => ErrorBoundaryState)
  ) => void;
  state: ErrorBoundaryState = { hasError: false, errorMessage: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, errorMessage: error.message };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('FRIA03 ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="bg-white rounded-2xl border border-rose-200 p-6 space-y-3 text-xs">
          <div className="flex items-center gap-2 text-rose-700 font-bold text-sm">
            <AlertTriangle className="w-5 h-5" />
            <span>Terjadi Kesalahan Sinkronisasi Database FR.IA.03</span>
          </div>
          <p className="text-gray-600">
            Silakan periksa koneksi atau hak akses database, lalu muat ulang komponen. Detail: {this.state.errorMessage}
          </p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, errorMessage: '' })}
            className="px-4 py-2 rounded-xl bg-rose-600 text-white font-bold text-xs"
          >
            Muat Ulang Komponen
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

const IA03_LOCAL_PREFIX = 'lsp_unindra_ia03_v1_';
const IA03_LOCAL_INDEX_KEY = 'lsp_unindra_ia03_index_v1';
const BOOTSTRAPPED_ADMIN_EMAIL = 'agusdarmawanlpp@gmail.com';

const loadLocalIa03 = (docId: string): IA03AssessmentData | null => {
  try {
    const raw = localStorage.getItem(`${IA03_LOCAL_PREFIX}${docId}`);
    if (!raw) return null;
    return JSON.parse(raw) as IA03AssessmentData;
  } catch {
    return null;
  }
};

const loadAllLocalIa03 = (): IA03AssessmentData[] => {
  try {
    const rawIdx = localStorage.getItem(IA03_LOCAL_INDEX_KEY);
    if (!rawIdx) return [];
    const ids = JSON.parse(rawIdx) as string[];
    if (!Array.isArray(ids)) return [];
    return ids
      .map((id) => loadLocalIa03(id))
      .filter((x): x is IA03AssessmentData => Boolean(x));
  } catch {
    return [];
  }
};

const saveLocalIa03 = (data: IA03AssessmentData): void => {
  try {
    localStorage.setItem(`${IA03_LOCAL_PREFIX}${data.id}`, JSON.stringify(data));
    const rawIdx = localStorage.getItem(IA03_LOCAL_INDEX_KEY);
    const ids: string[] = rawIdx ? JSON.parse(rawIdx) : [];
    if (!ids.includes(data.id)) {
      localStorage.setItem(IA03_LOCAL_INDEX_KEY, JSON.stringify([...ids, data.id]));
    }
  } catch {
    // ignore storage quota errors
  }
};

interface FlattenedUnitKuk {
  elemenId: string;
  kodeElemen: string;
  namaElemen: string;
  kukId: string;
  kodeKuk: string;
  deskripsiKuk: string;
  isMappedInMukIa03: boolean;
}

const flattenUnitKuk = (
  unit: UnitKompetensi | undefined,
  mukMappedKukIds: Set<string>
): FlattenedUnitKuk[] => {
  if (!unit) return [];
  const rows: FlattenedUnitKuk[] = [];
  (unit.elemenList || []).forEach((el) => {
    if ((el.kukList || []).length > 0) {
      el.kukList.forEach((kuk, kIdx) => {
        const kukId = sanitizeSafeId(kuk.id || `${el.id}_${kIdx + 1}`, `kuk_${rows.length + 1}`);
        rows.push({
          elemenId: sanitizeSafeId(el.id, `el_${rows.length + 1}`),
          kodeElemen: el.kodeElemen,
          namaElemen: el.namaElemen,
          kukId,
          kodeKuk: kuk.kodeKuk || `${el.kodeElemen}.${kIdx + 1}`,
          deskripsiKuk: kuk.deskripsi,
          isMappedInMukIa03: mukMappedKukIds.has(kuk.id) || mukMappedKukIds.has(kukId)
        });
      });
    } else {
      rows.push({
        elemenId: sanitizeSafeId(el.id, `el_${rows.length + 1}`),
        kodeElemen: el.kodeElemen,
        namaElemen: el.namaElemen,
        kukId: sanitizeSafeId(el.id, `kuk_${rows.length + 1}`),
        kodeKuk: el.kodeElemen,
        deskripsiKuk: el.namaElemen,
        isMappedInMukIa03: mukMappedKukIds.has(el.id)
      });
    }
  });
  return rows;
};

const buildStarterQuestionsForUnit = (
  unit: UnitKompetensi | undefined,
  mukMappedKukIds: Set<string>
): IA03PertanyaanItem[] => {
  const flat = flattenUnitKuk(unit, mukMappedKukIds);
  const prioritized = flat.filter((r) => r.isMappedInMukIa03);
  const source = prioritized.length > 0 ? prioritized : flat.slice(0, 4);

  return source.map((row, idx) => ({
    id: sanitizeSafeId(`Q_${row.kukId}_${idx + 1}`, `q_${idx + 1}`),
    elemenId: row.elemenId,
    kodeElemen: row.kodeElemen,
    namaElemen: row.namaElemen,
    kukId: row.kukId,
    kodeKuk: row.kodeKuk,
    deskripsiKuk: row.deskripsiKuk,
    pertanyaan: `Jelaskan langkah kerja dan pertimbangan teknis Anda agar kriteria "${row.deskripsiKuk}" terpenuhi secara konsisten di tempat kerja!`,
    kunciJawaban: `Asesi mampu menjelaskan prosedur, alasan pemilihan metode, dan mitigasi kesalahan sesuai KUK ${row.kodeKuk}.`,
    tanggapanAsesi: '',
    catatanAsesor: '',
    penilaian: ''
  }));
};

const buildDefaultIa03 = (params: {
  asesiId: string;
  asesiName: string;
  skema: SkemaSertifikasi | undefined;
  jadwal: JadwalUji | undefined;
  unit: UnitKompetensi | undefined;
  muk: MasterMUK | undefined;
  apl01?: APL01Data;
  currentUser?: User | null;
}): IA03AssessmentData => {
  const { asesiId, asesiName, skema, jadwal, unit, muk, apl01, currentUser } = params;
  const safeAsesiId = sanitizeSafeId(asesiId, 'ASI_DEFAULT');
  const safeSkemaId = sanitizeSafeId(skema?.id || 'SKM_001', 'SKM_DEFAULT');
  const safeJadwalId = sanitizeSafeId(jadwal?.id || 'JDW_DEFAULT', 'JDW_DEFAULT');
  const safeUnitId = sanitizeSafeId(unit?.id || 'UNIT_DEFAULT', 'UNIT_DEFAULT');

  const ia03Ins = (muk?.instruments || []).find((i) => i.jenisFRIA === 'FR.IA.03');
  const mappedSet = new Set(ia03Ins?.kukIds || []);
  const starterQuestions = buildStarterQuestionsForUnit(unit, mappedSet);
  const today = new Date().toISOString().slice(0, 10);

  return {
    id: buildIa03DocId(safeAsesiId, safeSkemaId, safeJadwalId, safeUnitId),
    asesiId: safeAsesiId,
    skemaId: safeSkemaId,
    jadwalId: safeJadwalId,
    unitId: safeUnitId,
    kodeSkema: skema?.kodeSkema || '',
    namaSkema: skema?.namaSkema || apl01?.namaSkema || 'Skema Sertifikasi',
    kodeJadwal: jadwal?.kodeJadwal || 'JDW-LSP-01',
    namaJadwal: jadwal?.namaKegiatan || 'Uji Kompetensi Reguler',
    tanggalJadwal: jadwal?.tanggalUji || today,
    tuk: jadwal?.tuk || 'TUK Kampus UNINDRA',
    kodeUnit: unit?.kodeUnit || 'UNIT-01',
    judulUnit: unit?.judulUnit || 'Unit Kompetensi',
    kodeMuk: muk?.kodeMuk || '',
    kodeInstrumen: ia03Ins?.kodeInstrumen || 'FR.IA.03-01',
    asesiName: asesiName || 'Asesi',
    asesorName:
      apl01?.direviewOlehAsesor ||
      apl01?.asesorTujuanNama ||
      jadwal?.asesorName ||
      (currentUser?.role === 'asesor' ? currentUser.name : 'Dr. Ir. Hendra Saputra, M.T.'),
    tanggalTanyaJawab: jadwal?.tanggalUji || today,
    pertanyaanItems: starterQuestions,
    totalPertanyaan: starterQuestions.length,
    terjawabCount: 0,
    kompetenCount: 0,
    belumKompetenCount: 0,
    catatanUmumAsesor: '',
    umpanBalik: '',
    rekomendasi: 'Proses',
    tandaTanganAsesor: apl01?.tandaTanganAsesor || '',
    tandaTanganAsesi: apl01?.tandaTanganAsesi || ''
  };
};

const FRIA03FormContent: React.FC<FRIA03FormProps> = ({
  currentUser,
  submissions = [],
  skemaList = INITIAL_SKEMA,
  masterMukList = [],
  asesiList = [],
  jadwalList = []
}) => {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(() => auth.currentUser);
  const [isConnectingAuth, setIsConnectingAuth] = useState(false);
  const [firestoreRecords, setFirestoreRecords] = useState<Record<string, IA03AssessmentData>>({});
  const [localRefreshTick, setLocalRefreshTick] = useState(0);
  const [firestoreError, setFirestoreError] = useState<string>('');
  const [isSaving, setIsSaving] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  // Composer state for creating a new supporting question
  const [newKukId, setNewKukId] = useState<string>('');
  const [newPertanyaan, setNewPertanyaan] = useState<string>('');
  const [newKunciJawaban, setNewKunciJawaban] = useState<string>('');

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      if (!user) {
        setFirestoreRecords({});
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!firebaseUser) return;
    setFirestoreError('');
    const unsub = subscribeIA03Assessments(
      firebaseUser.uid,
      firebaseUser.email,
      (list) => {
        const map: Record<string, IA03AssessmentData> = {};
        list.forEach((rec) => {
          map[rec.id] = rec;
          saveLocalIa03(rec);
        });
        setFirestoreRecords(map);
      },
      (err) => {
        setFirestoreError(err.message);
      }
    );
    return () => unsub();
  }, [firebaseUser]);

  // Asesi candidates
  const asesiCandidates = useMemo(() => {
    const byId = new Map<
      string,
      { asesiId: string; nama: string; skemaId: string; namaSkema: string }
    >();
    submissions.forEach((s) => {
      byId.set(s.asesiId, {
        asesiId: s.asesiId,
        nama: s.namaLengkap,
        skemaId: s.skemaId,
        namaSkema: s.namaSkema
      });
    });
    asesiList.forEach((a) => {
      if (!byId.has(a.id)) {
        byId.set(a.id, {
          asesiId: a.id,
          nama: a.nama,
          skemaId: a.skemaId,
          namaSkema: a.namaSkema
        });
      }
    });
    return Array.from(byId.values());
  }, [submissions, asesiList]);

  const [selectedAsesiId, setSelectedAsesiId] = useState<string>(
    () =>
      submissions.find((s) => s.lanjutKeApl02 || s.statusVerifikasi === 'Diterima')?.asesiId ||
      asesiCandidates[0]?.asesiId ||
      'ASI-2026-001'
  );

  const selectedCandidate = useMemo(
    () =>
      asesiCandidates.find((c) => c.asesiId === selectedAsesiId) || asesiCandidates[0],
    [asesiCandidates, selectedAsesiId]
  );

  const [selectedSkemaId, setSelectedSkemaId] = useState<string>(
    () => selectedCandidate?.skemaId || skemaList[0]?.id || 'SKM-001'
  );

  // When changing Asesi, align default Skema automatically
  const handleSelectAsesi = (nextAsesiId: string) => {
    setSelectedAsesiId(nextAsesiId);
    const cand = asesiCandidates.find((c) => c.asesiId === nextAsesiId);
    if (cand) {
      const matchedSkema =
        skemaList.find(
          (s) =>
            s.id === cand.skemaId ||
            s.namaSkema.toLowerCase() === cand.namaSkema.toLowerCase()
        ) || skemaList[0];
      if (matchedSkema) {
        setSelectedSkemaId(matchedSkema.id);
      }
    }
  };

  const activeSkema = useMemo(
    () =>
      skemaList.find((s) => s.id === selectedSkemaId) ||
      skemaList[0],
    [skemaList, selectedSkemaId]
  );

  const activeMuk = useMemo(
    () =>
      masterMukList.find((m) => m.skemaId === activeSkema?.id) ||
      masterMukList[0],
    [masterMukList, activeSkema]
  );

  const ia03Instrument = useMemo(
    () => (activeMuk?.instruments || []).find((i) => i.jenisFRIA === 'FR.IA.03'),
    [activeMuk]
  );

  const mukMappedKukIds = useMemo(
    () => new Set(ia03Instrument?.kukIds || []),
    [ia03Instrument]
  );

  // Jadwal options filtered to schema first, or all jadwal if none match
  const availableJadwal = useMemo(() => {
    const matched = jadwalList.filter(
      (j) =>
        activeSkema &&
        j.namaSkema.toLowerCase() === activeSkema.namaSkema.toLowerCase()
    );
    return matched.length > 0 ? matched : jadwalList;
  }, [jadwalList, activeSkema]);

  const [selectedJadwalId, setSelectedJadwalId] = useState<string>(
    () => availableJadwal[0]?.id || 'JDW-DEFAULT'
  );

  useEffect(() => {
    if (availableJadwal.length > 0 && !availableJadwal.some((j) => j.id === selectedJadwalId)) {
      setSelectedJadwalId(availableJadwal[0].id);
    }
  }, [availableJadwal, selectedJadwalId]);

  const activeJadwal = useMemo(
    () => availableJadwal.find((j) => j.id === selectedJadwalId) || availableJadwal[0],
    [availableJadwal, selectedJadwalId]
  );

  const unitsOfSkema = useMemo(
    () => activeSkema?.unitKompetensiList || [],
    [activeSkema]
  );

  const [selectedUnitId, setSelectedUnitId] = useState<string>(
    () => unitsOfSkema[0]?.id || 'U-01'
  );

  useEffect(() => {
    if (unitsOfSkema.length > 0 && !unitsOfSkema.some((u) => u.id === selectedUnitId)) {
      setSelectedUnitId(unitsOfSkema[0].id);
    }
  }, [unitsOfSkema, selectedUnitId]);

  const activeUnit = useMemo(
    () => unitsOfSkema.find((u) => u.id === selectedUnitId) || unitsOfSkema[0],
    [unitsOfSkema, selectedUnitId]
  );

  const activeApl01 = useMemo(
    () => submissions.find((s) => s.asesiId === selectedAsesiId),
    [submissions, selectedAsesiId]
  );

  const unitFlatKuks = useMemo(
    () => flattenUnitKuk(activeUnit, mukMappedKukIds),
    [activeUnit, mukMappedKukIds]
  );

  useEffect(() => {
    if (unitFlatKuks.length > 0 && !unitFlatKuks.some((k) => k.kukId === newKukId)) {
      setNewKukId(unitFlatKuks[0].kukId);
    }
  }, [unitFlatKuks, newKukId]);

  // Unique individual composite Doc ID per (Asesi + Skema + Jadwal + Unit Kompetensi)
  const activeDocId = useMemo(
    () =>
      buildIa03DocId(
        selectedAsesiId || 'ASI_DEFAULT',
        activeSkema?.id || 'SKM_DEFAULT',
        activeJadwal?.id || 'JDW_DEFAULT',
        activeUnit?.id || 'UNIT_DEFAULT'
      ),
    [selectedAsesiId, activeSkema, activeJadwal, activeUnit]
  );

  const [ia03Data, setIa03Data] = useState<IA03AssessmentData>(() => {
    const local = loadLocalIa03(activeDocId);
    if (local) return local;
    return buildDefaultIa03({
      asesiId: selectedAsesiId,
      asesiName: selectedCandidate?.nama || 'Rizky Pratama Kurniawan',
      skema: activeSkema,
      jadwal: activeJadwal,
      unit: activeUnit,
      muk: activeMuk,
      apl01: activeApl01,
      currentUser
    });
  });

  useEffect(() => {
    const fromCloud = firestoreRecords[activeDocId];
    const fromLocal = loadLocalIa03(activeDocId);
    const chosen = fromCloud || fromLocal;
    if (chosen) {
      setIa03Data(chosen);
    } else {
      setIa03Data(
        buildDefaultIa03({
          asesiId: selectedAsesiId,
          asesiName: selectedCandidate?.nama || 'Asesi',
          skema: activeSkema,
          jadwal: activeJadwal,
          unit: activeUnit,
          muk: activeMuk,
          apl01: activeApl01,
          currentUser
        })
      );
    }
  }, [
    activeDocId,
    firestoreRecords,
    selectedAsesiId,
    selectedCandidate,
    activeSkema,
    activeJadwal,
    activeUnit,
    activeMuk,
    activeApl01,
    currentUser
  ]);

  const [alertState, setAlertState] = useState<{
    isOpen: boolean;
    type: 'success' | 'info' | 'warning' | 'error';
    title: string;
    message: string;
  }>({
    isOpen: false,
    type: 'success',
    title: '',
    message: ''
  });

  const existingInFirestore = firestoreRecords[activeDocId];
  const isAdminAuth = firebaseUser?.email === BOOTSTRAPPED_ADMIN_EMAIL;
  const isLockedTerminalForNonAdmin = Boolean(
    existingInFirestore &&
      existingInFirestore.rekomendasi !== 'Proses' &&
      !isAdminAuth
  );

  const totalPertanyaan = ia03Data.pertanyaanItems.length;
  const terjawabCount = useMemo(
    () => ia03Data.pertanyaanItems.filter((q) => q.tanggapanAsesi.trim().length > 0).length,
    [ia03Data.pertanyaanItems]
  );
  const kompetenCount = useMemo(
    () => ia03Data.pertanyaanItems.filter((q) => q.penilaian === 'K').length,
    [ia03Data.pertanyaanItems]
  );
  const belumKompetenCount = useMemo(
    () => ia03Data.pertanyaanItems.filter((q) => q.penilaian === 'BK').length,
    [ia03Data.pertanyaanItems]
  );
  const assessedCount = kompetenCount + belumKompetenCount;

  const handleConnectFirebase = async (): Promise<FirebaseUser | null> => {
    setIsConnectingAuth(true);
    try {
      const res = await signInWithPopup(auth, googleAuthProvider);
      setFirebaseUser(res.user);
      return res.user;
    } catch (err) {
      setAlertState({
        isOpen: true,
        type: 'warning',
        title: 'Autentikasi Database Diperlukan',
        message:
          err instanceof Error
            ? `Gagal menghubungkan akun Google untuk akses Firestore: ${err.message}`
            : 'Gagal menghubungkan akun Google untuk database.'
      });
      return null;
    } finally {
      setIsConnectingAuth(false);
    }
  };

  const handleAddPertanyaan = () => {
    if (!newPertanyaan.trim()) {
      setAlertState({
        isOpen: true,
        type: 'warning',
        title: 'Teks Pertanyaan Kosong',
        message: 'Mohon tulis pertanyaan pendukung observasi sebelum menambahkannya.'
      });
      return;
    }
    if (ia03Data.pertanyaanItems.length >= 100) return;

    const chosenKuk =
      unitFlatKuks.find((k) => k.kukId === newKukId) || unitFlatKuks[0];

    const newItem: IA03PertanyaanItem = {
      id: sanitizeSafeId(`Q_${Date.now()}`, `q_${ia03Data.pertanyaanItems.length + 1}`),
      elemenId: chosenKuk?.elemenId || 'EL_01',
      kodeElemen: chosenKuk?.kodeElemen || '01',
      namaElemen: chosenKuk?.namaElemen || activeUnit?.judulUnit || 'Elemen',
      kukId: chosenKuk?.kukId || 'KUK_01',
      kodeKuk: chosenKuk?.kodeKuk || '1.1',
      deskripsiKuk: chosenKuk?.deskripsiKuk || activeUnit?.judulUnit || '-',
      pertanyaan: newPertanyaan.trim(),
      kunciJawaban: newKunciJawaban.trim(),
      tanggapanAsesi: '',
      catatanAsesor: '',
      penilaian: ''
    };

    setIa03Data((prev) => ({
      ...prev,
      pertanyaanItems: [...prev.pertanyaanItems, newItem],
      totalPertanyaan: prev.pertanyaanItems.length + 1
    }));
    setNewPertanyaan('');
    setNewKunciJawaban('');
  };

  const handleGenerateFromMasterMuk = () => {
    const generated = buildStarterQuestionsForUnit(activeUnit, mukMappedKukIds);
    if (generated.length === 0) return;

    setIa03Data((prev) => {
      const existingKukSet = new Set(prev.pertanyaanItems.map((p) => p.kukId));
      const toAppend = generated.filter((g) => !existingKukSet.has(g.kukId));
      const merged =
        prev.pertanyaanItems.length === 0
          ? generated
          : [...prev.pertanyaanItems, ...toAppend];
      return {
        ...prev,
        pertanyaanItems: merged.slice(0, 100),
        totalPertanyaan: Math.min(100, merged.length)
      };
    });
  };

  const updatePertanyaanItem = (qId: string, patch: Partial<IA03PertanyaanItem>) => {
    setIa03Data((prev) => {
      const updated = prev.pertanyaanItems.map((q) =>
        q.id === qId ? { ...q, ...patch } : q
      );
      return {
        ...prev,
        pertanyaanItems: updated,
        totalPertanyaan: updated.length,
        terjawabCount: updated.filter((i) => i.tanggapanAsesi.trim().length > 0).length,
        kompetenCount: updated.filter((i) => i.penilaian === 'K').length,
        belumKompetenCount: updated.filter((i) => i.penilaian === 'BK').length
      };
    });
  };

  const handleDeletePertanyaan = (qId: string) => {
    setIa03Data((prev) => {
      const updated = prev.pertanyaanItems.filter((q) => q.id !== qId);
      return {
        ...prev,
        pertanyaanItems: updated,
        totalPertanyaan: updated.length,
        terjawabCount: updated.filter((i) => i.tanggapanAsesi.trim().length > 0).length,
        kompetenCount: updated.filter((i) => i.penilaian === 'K').length,
        belumKompetenCount: updated.filter((i) => i.penilaian === 'BK').length
      };
    });
  };

  const handleMarkAll = (rating: 'K' | '') => {
    setIa03Data((prev) => {
      const updated = prev.pertanyaanItems.map((q) => ({
        ...q,
        penilaian: rating
      }));
      return {
        ...prev,
        pertanyaanItems: updated,
        kompetenCount: rating === 'K' ? updated.length : 0,
        belumKompetenCount: 0,
        rekomendasi: rating === 'K' ? 'Kompeten' : 'Proses'
      };
    });
  };

  const handleSaveAssessment = async (targetRekomendasi?: IA03AssessmentData['rekomendasi']) => {
    if (isSaving) return;

    if (totalPertanyaan === 0) {
      setAlertState({
        isOpen: true,
        type: 'warning',
        title: 'Pertanyaan Belum Tersedia',
        message: 'Tambahkan minimal satu pertanyaan pendukung observasi untuk Unit Kompetensi ini sebelum menyimpan.'
      });
      return;
    }

    const chosenRekomendasi =
      targetRekomendasi ||
      (assessedCount === totalPertanyaan && totalPertanyaan > 0
        ? belumKompetenCount > 0
          ? 'Belum Kompeten'
          : 'Kompeten'
        : ia03Data.rekomendasi);

    if (chosenRekomendasi !== 'Proses' && assessedCount < totalPertanyaan) {
      setAlertState({
        isOpen: true,
        type: 'warning',
        title: 'Penilaian Tanya Jawab Belum Lengkap',
        message: `Mohon lengkapi penilaian K / BK pada seluruh pertanyaan (${assessedCount}/${totalPertanyaan} dinilai) sebelum memfinalisasi unit.`
      });
      return;
    }

    const payload: IA03AssessmentData = {
      ...ia03Data,
      id: activeDocId,
      rekomendasi: chosenRekomendasi,
      totalPertanyaan,
      terjawabCount,
      kompetenCount,
      belumKompetenCount,
      updatedAtLocal: new Date().toISOString().slice(0, 10)
    };

    saveLocalIa03(payload);
    setLocalRefreshTick((t) => t + 1);
    setIa03Data(payload);

    let activeAuth = firebaseUser;
    if (!activeAuth) {
      activeAuth = await handleConnectFirebase();
      if (!activeAuth) {
        setAlertState({
          isOpen: true,
          type: 'info',
          title: 'Tersimpan di Cache Lokal',
          message: `Rekaman FR.IA.03 unit ${payload.kodeUnit} untuk ${payload.asesiName} tersimpan secara lokal. Hubungkan akun Google Anda untuk menyinkronkannya ke database Firestore.`
        });
        return;
      }
    }

    setIsSaving(true);
    try {
      const saved = await saveIA03AssessmentToFirestore(
        payload,
        activeAuth.uid,
        Boolean(existingInFirestore)
      );
      saveLocalIa03(saved);
      setLocalRefreshTick((t) => t + 1);
      setIa03Data(saved);
      setAlertState({
        isOpen: true,
        type: 'success',
        title: 'FR.IA.03 Tersimpan Individual ke Database!',
        message: `Pertanyaan, jawaban asesi, catatan asesor, dan penilaian unit ${saved.kodeUnit} (${saved.asesiName} · ${saved.kompetenCount} K / ${saved.belumKompetenCount} BK · ${saved.rekomendasi}) berhasil disimpan ke Firestore.`
      });
    } catch (err) {
      setAlertState({
        isOpen: true,
        type: 'error',
        title: 'Gagal Menyimpan ke Firestore',
        message:
          err instanceof Error
            ? `Data tersimpan lokal, namun penulisan Firestore gagal: ${err.message}`
            : 'Gagal menyimpan ke database Firestore.'
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleExportPdf = async (record: IA03AssessmentData = ia03Data) => {
    setIsExportingPdf(true);
    try {
      await exportIa03Pdf(record);
    } finally {
      setIsExportingPdf(false);
    }
  };

  // Combine Firestore + Local individual records
  const savedList = useMemo(() => {
    const byId: Record<string, IA03AssessmentData> = { ...firestoreRecords };
    loadAllLocalIa03().forEach((rec) => {
      if (!byId[rec.id]) {
        byId[rec.id] = rec;
      }
    });
    return Object.values(byId);
  }, [firestoreRecords, localRefreshTick]);

  const savedUnitIdsForCurrentContext = useMemo(() => {
    const set = new Set<string>();
    savedList.forEach((rec) => {
      if (
        rec.asesiId === sanitizeSafeId(selectedAsesiId, 'ASI_DEFAULT') &&
        rec.skemaId === sanitizeSafeId(activeSkema?.id || 'SKM_001', 'SKM_DEFAULT') &&
        rec.jadwalId === sanitizeSafeId(activeJadwal?.id || 'JDW_DEFAULT', 'JDW_DEFAULT')
      ) {
        set.add(rec.unitId);
      }
    });
    return set;
  }, [savedList, selectedAsesiId, activeSkema, activeJadwal]);

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Header Banner */}
      <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-bold text-[#0D6EFD] bg-blue-50 px-2.5 py-0.5 rounded border border-blue-200">
              FR.IA.03
            </span>
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded font-bold text-[11px] border ${
                ia03Data.rekomendasi === 'Kompeten'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : ia03Data.rekomendasi === 'Belum Kompeten'
                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                    : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}
            >
              {ia03Data.rekomendasi === 'Kompeten' ? (
                <CheckCircle2 className="w-3.5 h-3.5" />
              ) : ia03Data.rekomendasi === 'Belum Kompeten' ? (
                <XCircle className="w-3.5 h-3.5" />
              ) : null}
              Status Unit: {ia03Data.rekomendasi}
            </span>
            {activeMuk && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded font-semibold text-[11px] bg-slate-100 text-slate-700 border border-slate-200">
                <Layers className="w-3 h-3 text-[#0D6EFD]" />
                Master MUK: {activeMuk.kodeMuk}
              </span>
            )}
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded font-semibold text-[11px] border ${
                firebaseUser
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-slate-50 text-gray-600 border-gray-200'
              }`}
            >
              {firebaseUser ? (
                <>
                  <Cloud className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Database Terhubung ({firebaseUser.email})</span>
                </>
              ) : (
                <>
                  <CloudOff className="w-3.5 h-3.5 text-gray-400" />
                  <span>Database Belum Terhubung</span>
                </>
              )}
            </span>
          </div>
          <h2 className="text-xl font-bold text-gray-900">
            Pertanyaan untuk Mendukung Observasi (FR.IA.03)
          </h2>
          <p className="text-xs text-gray-500">
            Penyusunan pertanyaan klarifikasi berbasis Master MUK, pencatatan tanya jawab Asesi, catatan Asesor, dan penilaian individual per Asesi, Skema, Jadwal, dan Unit Kompetensi.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => handleExportPdf(ia03Data)}
            disabled={isExportingPdf}
            className="px-3.5 py-2 text-xs font-bold text-gray-700 bg-white border border-gray-300 hover:bg-gray-50 rounded-xl shadow-sm inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5 text-[#0D6EFD]" />
            <span>{isExportingPdf ? 'Mengekspor...' : 'Cetak PDF FR.IA.03'}</span>
          </button>
          {!firebaseUser && (
            <button
              type="button"
              onClick={handleConnectFirebase}
              disabled={isConnectingAuth}
              className="px-3.5 py-2 text-xs font-bold text-white bg-[#0D6EFD] hover:bg-blue-700 rounded-xl shadow-sm inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <Database className="w-3.5 h-3.5" />
              <span>{isConnectingAuth ? 'Menghubungkan...' : 'Hubungkan Database'}</span>
            </button>
          )}
        </div>
      </div>

      {firestoreError && (
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 text-xs text-rose-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>Gagal memuat sinkronisasi database: {firestoreError}</span>
        </div>
      )}

      {isLockedTerminalForNonAdmin && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-xs text-amber-900 flex items-center gap-2.5">
          <Lock className="w-4 h-4 text-amber-700 shrink-0" />
          <span>
            Penilaian FR.IA.03 untuk unit kompetensi ini telah difinalisasi sebagai{' '}
            <strong>{existingInFirestore?.rekomendasi}</strong>. Perubahan lanjutan hanya dapat dilakukan oleh Administrator LSP.
          </span>
        </div>
      )}

      {/* Individual Context Selectors: Asesi · Skema · Jadwal · Unit Kompetensi */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-3">
          <h3 className="font-bold text-sm text-gray-900 flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#0D6EFD]" />
            Konteks Penyimpanan Individual (Asesi · Skema · Jadwal · Unit Kompetensi)
          </h3>
          <span className="text-[10px] font-mono text-gray-500 bg-gray-100 px-2.5 py-1 rounded-lg">
            Record Key: {activeDocId}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block font-semibold text-gray-700 mb-1">1. Pilih Asesi</label>
            <select
              value={selectedAsesiId}
              onChange={(e) => handleSelectAsesi(e.target.value)}
              className="w-full p-2.5 bg-gray-50 border border-gray-300 rounded-xl font-semibold text-gray-900"
            >
              {asesiCandidates.map((c) => (
                <option key={c.asesiId} value={c.asesiId}>
                  {c.nama} ({c.asesiId})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-gray-700 mb-1">2. Pilih Skema (Master MUK)</label>
            <select
              value={activeSkema?.id || selectedSkemaId}
              onChange={(e) => setSelectedSkemaId(e.target.value)}
              className="w-full p-2.5 bg-gray-50 border border-gray-300 rounded-xl font-semibold text-gray-900"
            >
              {skemaList.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.kodeSkema} - {s.namaSkema}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-gray-700 mb-1">3. Pilih Jadwal Uji</label>
            <select
              value={activeJadwal?.id || selectedJadwalId}
              onChange={(e) => setSelectedJadwalId(e.target.value)}
              className="w-full p-2.5 bg-gray-50 border border-gray-300 rounded-xl font-semibold text-gray-900"
            >
              {availableJadwal.length === 0 ? (
                <option value="JDW-DEFAULT">Jadwal Uji Reguler LSP</option>
              ) : (
                availableJadwal.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.kodeJadwal} · {j.tanggalUji} ({j.tuk})
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-gray-700 mb-1">
              4. Pilih Unit Kompetensi
            </label>
            <select
              value={activeUnit?.id || selectedUnitId}
              onChange={(e) => setSelectedUnitId(e.target.value)}
              className="w-full p-2.5 bg-gray-50 border border-gray-300 rounded-xl font-semibold text-gray-900"
            >
              {unitsOfSkema.map((u, idx) => {
                const isSaved = savedUnitIdsForCurrentContext.has(
                  sanitizeSafeId(u.id, 'UNIT_DEFAULT')
                );
                return (
                  <option key={u.id} value={u.id}>
                    {isSaved ? '✓ ' : ''}
                    Unit {idx + 1}: {u.kodeUnit} - {u.judulUnit}
                  </option>
                );
              })}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 pt-1">
          <div>
            <label className="block font-semibold text-gray-700 mb-1">Nama Asesi</label>
            <input
              type="text"
              value={ia03Data.asesiName}
              disabled={isLockedTerminalForNonAdmin}
              onChange={(e) => setIa03Data({ ...ia03Data, asesiName: e.target.value })}
              maxLength={150}
              className="w-full p-2.5 bg-gray-50 border border-gray-300 rounded-xl font-semibold"
            />
          </div>
          <div>
            <label className="block font-semibold text-gray-700 mb-1">Nama Asesor</label>
            <input
              type="text"
              value={ia03Data.asesorName}
              disabled={isLockedTerminalForNonAdmin}
              onChange={(e) => setIa03Data({ ...ia03Data, asesorName: e.target.value })}
              maxLength={150}
              className="w-full p-2.5 bg-gray-50 border border-gray-300 rounded-xl font-semibold"
            />
          </div>
          <div>
            <label className="block font-semibold text-gray-700 mb-1">TUK</label>
            <input
              type="text"
              value={ia03Data.tuk || ''}
              disabled={isLockedTerminalForNonAdmin}
              onChange={(e) => setIa03Data({ ...ia03Data, tuk: e.target.value })}
              maxLength={200}
              className="w-full p-2.5 bg-gray-50 border border-gray-300 rounded-xl"
            />
          </div>
          <div>
            <label className="block font-semibold text-gray-700 mb-1">Tanggal Tanya Jawab</label>
            <input
              type="date"
              value={ia03Data.tanggalTanyaJawab || ''}
              disabled={isLockedTerminalForNonAdmin}
              onChange={(e) => setIa03Data({ ...ia03Data, tanggalTanyaJawab: e.target.value })}
              className="w-full p-2.5 bg-gray-50 border border-gray-300 rounded-xl"
            />
          </div>
        </div>

        {/* Unit Pills for fast switching across Units */}
        <div className="pt-2 border-t border-gray-100 flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-bold text-gray-500">Navigasi Cepat Unit:</span>
          {unitsOfSkema.map((u, idx) => {
            const safeU = sanitizeSafeId(u.id, 'UNIT_DEFAULT');
            const isSelected = activeUnit?.id === u.id;
            const isSaved = savedUnitIdsForCurrentContext.has(safeU);
            return (
              <button
                key={u.id}
                type="button"
                onClick={() => setSelectedUnitId(u.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors inline-flex items-center gap-1 ${
                  isSelected
                    ? 'bg-[#0D6EFD] text-white border-[#0D6EFD]'
                    : isSaved
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                      : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
                }`}
              >
                <span>
                  U{idx + 1}: {u.kodeUnit}
                </span>
                {isSaved && <CheckCircle2 className="w-3 h-3" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Form Tambah Pertanyaan Pendukung dari Master MUK */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-3">
          <div>
            <h3 className="font-bold text-sm text-gray-900 flex items-center gap-2">
              <HelpCircle className="w-4 h-4 text-[#0D6EFD]" />
              Buat Pertanyaan Pendukung Observasi — {activeUnit?.kodeUnit} ({activeUnit?.judulUnit})
            </h3>
            <p className="text-[11px] text-gray-500 mt-0.5">
              Referensi Elemen Kompetensi &amp; KUK diambil langsung dari Master MUK ({activeMuk?.kodeMuk || 'Skema Aktif'})
            </p>
          </div>
          {!isLockedTerminalForNonAdmin && (
            <button
              type="button"
              onClick={handleGenerateFromMasterMuk}
              className="px-3.5 py-2 rounded-xl bg-blue-50 text-[#0D6EFD] border border-blue-200 hover:bg-blue-100 font-bold inline-flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Muat Pertanyaan Otomatis dari KUK Master MUK</span>
            </button>
          )}
        </div>

        {!isLockedTerminalForNonAdmin && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
            <div className="lg:col-span-4">
              <label className="block font-semibold text-gray-700 mb-1">
                Elemen &amp; KUK Target (Master MUK)
              </label>
              <select
                value={newKukId}
                onChange={(e) => setNewKukId(e.target.value)}
                className="w-full p-2.5 bg-white border border-gray-300 rounded-xl text-xs"
              >
                {unitFlatKuks.map((row) => (
                  <option key={row.kukId} value={row.kukId}>
                    {row.isMappedInMukIa03 ? '★ ' : ''}KUK {row.kodeKuk} (El {row.kodeElemen}):{' '}
                    {row.deskripsiKuk.slice(0, 80)}
                  </option>
                ))}
              </select>
            </div>
            <div className="lg:col-span-4">
              <label className="block font-semibold text-gray-700 mb-1">
                Pertanyaan Pendukung Asesor
              </label>
              <input
                type="text"
                value={newPertanyaan}
                onChange={(e) => setNewPertanyaan(e.target.value)}
                maxLength={600}
                placeholder="Tulis pertanyaan lisan pendukung untuk Asesi..."
                className="w-full p-2.5 bg-white border border-gray-300 rounded-xl"
              />
            </div>
            <div className="lg:col-span-3">
              <label className="block font-semibold text-gray-700 mb-1">
                Acuan / Kunci Jawaban (Opsional)
              </label>
              <input
                type="text"
                value={newKunciJawaban}
                onChange={(e) => setNewKunciJawaban(e.target.value)}
                maxLength={600}
                placeholder="Poin jawaban yang diharapkan..."
                className="w-full p-2.5 bg-white border border-gray-300 rounded-xl"
              />
            </div>
            <div className="lg:col-span-1 flex items-end">
              <button
                type="button"
                onClick={handleAddPertanyaan}
                className="w-full py-2.5 px-3 rounded-xl bg-[#0D6EFD] hover:bg-blue-700 text-white font-bold inline-flex items-center justify-center gap-1"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Toolbar Pelaksanaan Tanya Jawab & Penilaian */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white px-5 py-3.5 rounded-2xl border border-gray-200 shadow-sm text-xs">
        <div className="flex flex-wrap items-center gap-3 font-bold text-gray-800">
          <span className="inline-flex items-center gap-1.5">
            <MessageSquare className="w-4 h-4 text-[#0D6EFD]" />
            Sesi Tanya Jawab ({totalPertanyaan} Pertanyaan · {terjawabCount} Terjawab)
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 tabular-nums">
            Dinilai: {assessedCount}/{totalPertanyaan} ({kompetenCount} K · {belumKompetenCount} BK)
          </span>
        </div>
        {!isLockedTerminalForNonAdmin && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleMarkAll('K')}
              className="px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 font-bold inline-flex items-center gap-1.5"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>Tandai Semua Kompeten (K)</span>
            </button>
            <button
              type="button"
              onClick={() => handleMarkAll('')}
              className="px-3 py-1.5 rounded-xl bg-gray-50 text-gray-700 border border-gray-200 hover:bg-gray-100 font-semibold inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          </div>
        )}
      </div>

      {/* Daftar Pertanyaan, Jawaban Asesi, Catatan Asesor & Penilaian K/BK */}
      <div className="space-y-4 text-xs">
        {ia03Data.pertanyaanItems.length === 0 ? (
          <div className="bg-white rounded-2xl border border-dashed border-gray-300 p-8 text-center text-gray-500">
            Belum ada pertanyaan untuk unit kompetensi ini. Tambahkan pertanyaan di atas atau klik{' '}
            <strong>Muat Pertanyaan Otomatis dari KUK Master MUK</strong>.
          </div>
        ) : (
          ia03Data.pertanyaanItems.map((item, idx) => (
            <div
              key={item.id}
              className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5 space-y-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-gray-100 pb-3">
                <div className="space-y-1 flex-1 min-w-[240px]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-blue-50 text-[#0D6EFD] font-bold text-[11px] border border-blue-200">
                      Pertanyaan #{idx + 1}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-mono font-semibold text-[11px]">
                      El {item.kodeElemen} · KUK {item.kodeKuk}
                    </span>
                  </div>
                  <p className="text-[11px] text-gray-500">
                    Elemen: {item.namaElemen} — KUK: {item.deskripsiKuk}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isLockedTerminalForNonAdmin}
                    onClick={() => updatePertanyaanItem(item.id, { penilaian: 'K' })}
                    className={`px-3 py-1.5 rounded-xl font-bold border transition-colors ${
                      item.penilaian === 'K'
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white text-gray-600 border-gray-300 hover:bg-emerald-50'
                    } disabled:opacity-50`}
                  >
                    K (Kompeten)
                  </button>
                  <button
                    type="button"
                    disabled={isLockedTerminalForNonAdmin}
                    onClick={() => updatePertanyaanItem(item.id, { penilaian: 'BK' })}
                    className={`px-3 py-1.5 rounded-xl font-bold border transition-colors ${
                      item.penilaian === 'BK'
                        ? 'bg-rose-600 text-white border-rose-600'
                        : 'bg-white text-gray-600 border-gray-300 hover:bg-rose-50'
                    } disabled:opacity-50`}
                  >
                    BK (Belum Kompeten)
                  </button>
                  {!isLockedTerminalForNonAdmin && (
                    <button
                      type="button"
                      onClick={() => handleDeletePertanyaan(item.id)}
                      className="p-2 rounded-xl text-rose-600 hover:bg-rose-50"
                      title="Hapus pertanyaan"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="space-y-2.5">
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">
                      Teks Pertanyaan Pendukung
                    </label>
                    <textarea
                      rows={2}
                      value={item.pertanyaan}
                      disabled={isLockedTerminalForNonAdmin}
                      onChange={(e) =>
                        updatePertanyaanItem(item.id, { pertanyaan: e.target.value })
                      }
                      maxLength={600}
                      className="w-full p-2.5 bg-gray-50 border border-gray-300 rounded-xl font-semibold text-gray-900 disabled:opacity-70"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">
                      Acuan / Kunci Jawaban (Panduan Asesor)
                    </label>
                    <input
                      type="text"
                      value={item.kunciJawaban || ''}
                      disabled={isLockedTerminalForNonAdmin}
                      onChange={(e) =>
                        updatePertanyaanItem(item.id, { kunciJawaban: e.target.value })
                      }
                      maxLength={600}
                      className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-gray-700 disabled:opacity-70"
                    />
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">
                      Tanggapan / Jawaban Asesi (Dicatat saat Tanya Jawab)
                    </label>
                    <textarea
                      rows={2}
                      value={item.tanggapanAsesi}
                      disabled={isLockedTerminalForNonAdmin}
                      onChange={(e) =>
                        updatePertanyaanItem(item.id, { tanggapanAsesi: e.target.value })
                      }
                      maxLength={1000}
                      placeholder="Catat ringkasan jawaban lisan Asesi..."
                      className="w-full p-2.5 bg-blue-50/40 border border-blue-200 rounded-xl text-gray-900 disabled:opacity-70"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">
                      Catatan Asesor
                    </label>
                    <input
                      type="text"
                      value={item.catatanAsesor || ''}
                      disabled={isLockedTerminalForNonAdmin}
                      onChange={(e) =>
                        updatePertanyaanItem(item.id, { catatanAsesor: e.target.value })
                      }
                      maxLength={500}
                      placeholder="Catatan verifikasi/klarifikasi Asesor..."
                      className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl disabled:opacity-70"
                    />
                  </div>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Ringkasan Penilaian Unit, Umpan Balik & Pengesahan Tanda Tangan */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 space-y-5 text-xs">
        <div className="border-b border-gray-100 pb-2.5">
          <h3 className="font-bold text-sm text-gray-900 flex items-center gap-2">
            <ClipboardCheck className="w-4 h-4 text-emerald-600" />
            Penilaian Unit Kompetensi, Catatan Umum &amp; Pengesahan
          </h3>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div>
            <label className="block font-semibold text-gray-700 mb-1.5">
              Rekomendasi Unit ({activeUnit?.kodeUnit})
            </label>
            <select
              value={ia03Data.rekomendasi}
              disabled={isLockedTerminalForNonAdmin}
              onChange={(e) =>
                setIa03Data({
                  ...ia03Data,
                  rekomendasi: e.target.value as IA03AssessmentData['rekomendasi']
                })
              }
              className="w-full p-2.5 bg-gray-50 border border-gray-300 rounded-xl font-bold text-gray-900 disabled:opacity-70"
            >
              <option value="Proses">Proses / Draft</option>
              <option value="Kompeten">Kompeten (K)</option>
              <option value="Belum Kompeten">Belum Kompeten (BK)</option>
            </select>
          </div>
          <div>
            <label className="block font-semibold text-gray-700 mb-1.5">
              Catatan Umum Asesor
            </label>
            <input
              type="text"
              value={ia03Data.catatanUmumAsesor || ''}
              disabled={isLockedTerminalForNonAdmin}
              onChange={(e) => setIa03Data({ ...ia03Data, catatanUmumAsesor: e.target.value })}
              maxLength={3000}
              placeholder="Catatan keseluruhan sesi tanya jawab unit ini..."
              className="w-full p-2.5 bg-gray-50 border border-gray-300 rounded-xl disabled:opacity-70"
            />
          </div>
          <div>
            <label className="block font-semibold text-gray-700 mb-1.5">
              Umpan Balik untuk Asesi
            </label>
            <input
              type="text"
              value={ia03Data.umpanBalik || ''}
              disabled={isLockedTerminalForNonAdmin}
              onChange={(e) => setIa03Data({ ...ia03Data, umpanBalik: e.target.value })}
              maxLength={2000}
              placeholder="Saran atau umpan balik konstruktif..."
              className="w-full p-2.5 bg-gray-50 border border-gray-300 rounded-xl disabled:opacity-70"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-2">
          <SignaturePad
            label={`Tanda Tangan Digital Asesi (${ia03Data.asesiName})`}
            initialValue={ia03Data.tandaTanganAsesi}
            onChange={(sig) => setIa03Data({ ...ia03Data, tandaTanganAsesi: sig })}
          />
          <SignaturePad
            label={`Tanda Tangan Digital Asesor (${ia03Data.asesorName})`}
            initialValue={ia03Data.tandaTanganAsesor}
            onChange={(sig) => setIa03Data({ ...ia03Data, tandaTanganAsesor: sig })}
          />
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={() => handleSaveAssessment('Proses')}
            disabled={isSaving || isLockedTerminalForNonAdmin}
            className="px-5 py-2.5 rounded-xl border border-gray-300 bg-white hover:bg-gray-50 text-gray-800 font-bold text-xs inline-flex items-center gap-2 disabled:opacity-50"
          >
            <Save className="w-4 h-4 text-gray-600" />
            <span>Simpan Progres Unit</span>
          </button>
          <button
            type="button"
            onClick={() => handleSaveAssessment()}
            disabled={isSaving || isLockedTerminalForNonAdmin}
            className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-sm inline-flex items-center gap-2 disabled:opacity-50"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>{isSaving ? 'Menyimpan...' : 'Simpan & Finalisasi Penilaian Unit'}</span>
          </button>
        </div>
      </div>

      {/* Rekapitulasi Individual FR.IA.03 Tersimpan */}
      {savedList.length > 0 && (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden text-xs">
          <div className="bg-gray-50 px-5 py-3.5 border-b border-gray-200 flex items-center justify-between">
            <h4 className="font-bold text-gray-900">
              Rekap FR.IA.03 Individual (Per Asesi, Skema, Jadwal &amp; Unit Kompetensi)
            </h4>
            <span className="text-[11px] text-gray-500">{savedList.length} rekaman</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-gray-50 text-[11px] text-gray-600 border-b border-gray-200">
                <tr>
                  <th className="py-2.5 px-4">Asesi</th>
                  <th className="py-2.5 px-4">Skema &amp; Jadwal</th>
                  <th className="py-2.5 px-4">Unit Kompetensi</th>
                  <th className="py-2.5 px-4 text-center">Tanya Jawab / Nilai</th>
                  <th className="py-2.5 px-4">Rekomendasi</th>
                  <th className="py-2.5 px-4 text-center">Sinkronisasi</th>
                  <th className="py-2.5 px-4 text-center">PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {savedList.map((rec) => {
                  const inCloud = Boolean(firestoreRecords[rec.id]);
                  return (
                    <tr
                      key={rec.id}
                      onClick={() => {
                        setSelectedAsesiId(rec.asesiId);
                        setSelectedSkemaId(rec.skemaId);
                        setSelectedJadwalId(rec.jadwalId);
                        setSelectedUnitId(rec.unitId);
                        setIa03Data(rec);
                      }}
                      className={`cursor-pointer hover:bg-blue-50/40 transition-colors ${
                        activeDocId === rec.id ? 'bg-blue-50/50' : ''
                      }`}
                    >
                      <td className="py-3 px-4 font-bold text-gray-900">{rec.asesiName}</td>
                      <td className="py-3 px-4">
                        <p className="font-semibold text-gray-800">{rec.namaSkema}</p>
                        <p className="text-[10px] text-gray-500">
                          {rec.kodeJadwal || rec.jadwalId} · {rec.tanggalJadwal || '-'}
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-mono font-bold text-[#0D6EFD] text-[11px]">
                          {rec.kodeUnit}
                        </p>
                        <p className="text-gray-700">{rec.judulUnit}</p>
                      </td>
                      <td className="py-3 px-4 text-center font-mono">
                        <span className="text-blue-700 font-bold">
                          {rec.terjawabCount}/{rec.totalPertanyaan}
                        </span>
                        {' · '}
                        <span className="text-emerald-700 font-bold">{rec.kompetenCount} K</span>
                        {' / '}
                        <span className="text-rose-700 font-bold">{rec.belumKompetenCount} BK</span>
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded font-bold text-[10px] border ${
                            rec.rekomendasi === 'Kompeten'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : rec.rekomendasi === 'Belum Kompeten'
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}
                        >
                          {rec.rekomendasi}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-semibold text-[10px] ${
                            inCloud ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-600'
                          }`}
                        >
                          {inCloud ? (
                            <>
                              <Cloud className="w-3 h-3" /> Firestore
                            </>
                          ) : (
                            'Lokal'
                          )}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleExportPdf(rec);
                          }}
                          className="p-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-100 text-[#0D6EFD]"
                          title="Unduh PDF FR.IA.03"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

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

export const FRIA03Form: React.FC<FRIA03FormProps> = (props) => (
  <IA03ErrorBoundary>
    <FRIA03FormContent {...props} />
  </IA03ErrorBoundary>
);
