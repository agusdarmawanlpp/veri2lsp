import React, { Component, ErrorInfo, ReactNode, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, User as FirebaseUser } from 'firebase/auth';
import {
  AlertTriangle,
  BookOpen,
  Calendar,
  CheckCheck,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Clock,
  Cloud,
  CloudOff,
  Database,
  Download,
  FileText,
  Layers,
  Link2,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
  Trash2,
  UserCheck,
  Wrench,
  XCircle
} from 'lucide-react';
import { auth, googleAuthProvider } from '../../firebase';
import { INITIAL_SKEMA } from '../../data/mockData';
import {
  APL01Data,
  Asesi,
  IA02BuktiKompetensi,
  IA02TaskData,
  IA02UnitKukItem,
  JadwalUji,
  MasterMUK,
  SkemaSertifikasi,
  User
} from '../../types';
import { sanitizeSafeId } from '../../utils/ia01Firestore';
import { saveIA02TaskToFirestore, subscribeIA02Tasks } from '../../utils/ia02Firestore';
import { exportIa02Pdf } from '../../utils/ia02PdfExport';
import { SignaturePad } from '../common/SignaturePad';
import { SweetAlert } from '../common/SweetAlert';

interface FRIA02FormProps {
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

class IA02ErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  declare readonly props: Readonly<{ children: ReactNode }>;
  declare setState: (
    state: ErrorBoundaryState | ((prevState: Readonly<ErrorBoundaryState>) => ErrorBoundaryState)
  ) => void;
  state: ErrorBoundaryState = { hasError: false, errorMessage: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, errorMessage: error.message };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('FRIA02 ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="bg-white rounded-2xl border border-rose-200 p-6 space-y-3 text-xs">
          <div className="flex items-center gap-2 text-rose-700 font-bold text-sm">
            <AlertTriangle className="w-5 h-5" />
            <span>Terjadi Kesalahan Sinkronisasi Database FR.IA.02</span>
          </div>
          <p className="text-gray-600">
            Silakan periksa koneksi atau hak akses database, lalu muat ulang formulir. Detail: {this.state.errorMessage}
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

type IA02StageTab = 'penugasan' | 'pelaksanaan' | 'observasi';

const IA02_LOCAL_PREFIX = 'lsp_unindra_ia02_v1_';
const BOOTSTRAPPED_ADMIN_EMAIL = 'agusdarmawanlpp@gmail.com';

const DEFAULT_PETUNJUK_UMUM = [
  '1. Baca seluruh instruksi tugas praktik demonstrasi dan kriteria unjuk kerja dengan cermat sebelum memulai.',
  '2. Siapkan seluruh perangkat, alat, bahan, dan lingkungan kerja sesuai ketentuan K3 dan standar TUK.',
  '3. Laksanakan tugas secara mandiri dalam batas waktu yang ditetapkan dan simpan bukti hasil kerja demonstrasi.',
  '4. Informasikan kepada Asesor apabila terdapat kendala teknis peralatan sebelum waktu demonstrasi berakhir.'
].join('\n');

const loadLocalIa02 = (docId: string): IA02TaskData | null => {
  try {
    const raw = localStorage.getItem(`${IA02_LOCAL_PREFIX}${docId}`);
    if (!raw) return null;
    return JSON.parse(raw) as IA02TaskData;
  } catch {
    return null;
  }
};

const saveLocalIa02 = (data: IA02TaskData): void => {
  try {
    localStorage.setItem(`${IA02_LOCAL_PREFIX}${data.id}`, JSON.stringify(data));
  } catch {
    // ignore storage quota errors
  }
};

const buildUnitKukItemsFromMasterMuk = (
  skema: SkemaSertifikasi | undefined,
  muk: MasterMUK | undefined,
  instrumentId?: string,
  includeAllSkemaKuk = false
): IA02UnitKukItem[] => {
  if (!skema) return [];
  const ia02Instruments = (muk?.instruments || []).filter((i) => i.jenisFRIA === 'FR.IA.02');
  const selectedIns =
    ia02Instruments.find((i) => i.id === instrumentId) || ia02Instruments[0];
  const mappedSet = new Set(selectedIns?.kukIds || []);
  const shouldFilterByMuk = !includeAllSkemaKuk && mappedSet.size > 0;

  const items: IA02UnitKukItem[] = [];
  (skema.unitKompetensiList || []).forEach((unit) => {
    (unit.elemenList || []).forEach((el) => {
      if ((el.kukList || []).length > 0) {
        el.kukList.forEach((kuk, kIdx) => {
          if (shouldFilterByMuk && !mappedSet.has(kuk.id)) return;
          items.push({
            kukId: sanitizeSafeId(kuk.id || `${el.id}_${kIdx + 1}`, `kuk_${items.length + 1}`),
            unitId: sanitizeSafeId(unit.id, `unit_${items.length + 1}`),
            kodeUnit: unit.kodeUnit,
            judulUnit: unit.judulUnit,
            elemenId: sanitizeSafeId(el.id, `el_${items.length + 1}`),
            kodeElemen: el.kodeElemen,
            namaElemen: el.namaElemen,
            kodeKuk: kuk.kodeKuk || `${el.kodeElemen}.${kIdx + 1}`,
            deskripsiKuk: kuk.deskripsi,
            buktiTarget: `Demonstrasi unjuk kerja ${kuk.kodeKuk || `${el.kodeElemen}.${kIdx + 1}`}`,
            buktiTeramati: '',
            penilaian: '',
            catatanObservasi: ''
          });
        });
      }
    });
  });

  // Fallback to all KUK if filter yielded empty
  if (items.length === 0 && shouldFilterByMuk) {
    return buildUnitKukItemsFromMasterMuk(skema, muk, instrumentId, true);
  }
  return items.slice(0, 150);
};

const buildDefaultIa02 = (
  apl01: APL01Data | undefined,
  asesiRecord: Asesi | undefined,
  skema: SkemaSertifikasi | undefined,
  muk: MasterMUK | undefined,
  jadwalList: JadwalUji[],
  currentUser?: User | null
): IA02TaskData => {
  const safeAsesiId = sanitizeSafeId(
    apl01?.asesiId || asesiRecord?.id || 'ASI_2026_001',
    'ASI_DEFAULT'
  );
  const safeSkemaId = sanitizeSafeId(
    skema?.id || apl01?.skemaId || 'SKM_001',
    'SKM_DEFAULT'
  );
  const docId = sanitizeSafeId(`IA02_${safeAsesiId}`, 'IA02_DEFAULT');

  const matchedJadwal = jadwalList.find(
    (j) =>
      (skema && j.namaSkema.toLowerCase() === skema.namaSkema.toLowerCase()) ||
      j.asesiList?.some((a) => a.id === safeAsesiId)
  );

  const ia02Instrument = (muk?.instruments || []).find((i) => i.jenisFRIA === 'FR.IA.02');
  const unitKukItems = buildUnitKukItemsFromMasterMuk(skema, muk, ia02Instrument?.id, false);
  const today = new Date().toISOString().slice(0, 10);

  return {
    id: docId,
    asesiId: safeAsesiId,
    asesiEmail: apl01?.email || asesiRecord?.email || '',
    asesiName: apl01?.namaLengkap || asesiRecord?.nama || 'Rizky Pratama Kurniawan',
    asesorName:
      apl01?.direviewOlehAsesor ||
      apl01?.asesorTujuanNama ||
      matchedJadwal?.asesorName ||
      (currentUser?.role === 'asesor' ? currentUser.name : 'Dr. Ir. Hendra Saputra, M.T.'),
    skemaId: safeSkemaId,
    kodeSkema: skema?.kodeSkema || '',
    namaSkema: skema?.namaSkema || apl01?.namaSkema || 'Pemrogram Web (Junior Web Developer)',
    mukId: muk?.id || '',
    kodeMuk: muk?.kodeMuk || '',
    namaMuk: muk?.namaMuk || '',
    kodeInstrumen: ia02Instrument?.kodeInstrumen || 'FR.IA.02-01',
    namaInstrumen: ia02Instrument?.namaInstrumen || 'Tugas Praktik Demonstrasi',
    tuk: matchedJadwal?.tuk || 'TUK Komputer Lab A3 Kampus A UNINDRA',
    tanggalAsesmen: matchedJadwal?.tanggalUji || today,
    durasiMenit: ia02Instrument?.durasiMenit || 90,
    judulTugas:
      ia02Instrument?.namaInstrumen ||
      `Tugas Praktik Demonstrasi - ${skema?.namaSkema || 'Kompetensi Teknis'}`,
    petunjukUmum: DEFAULT_PETUNJUK_UMUM,
    skenarioTugas:
      ia02Instrument?.deskripsi ||
      `Asesi diminta mendemonstrasikan langkah kerja sesuai unit kompetensi pada skema ${skema?.namaSkema || 'terpilih'}, menghasilkan luaran kerja yang terukur, dan menyerahkan bukti demonstrasi untuk diobservasi Asesor.`,
    perlengkapanList: [
      'Perangkat Komputer / Laptop dengan koneksi jaringan TUK',
      'Perangkat Lunak / IDE / Tools kerja sesuai skema sertifikasi',
      'Lembar Kerja / Dokumen Referensi SKKNI & Master MUK'
    ],
    unitKukItems,
    pelaksanaanCatatan: '',
    buktiKompetensiList: [],
    tanggalPelaksanaanAsesi: today,
    waktuMulaiAsesi: '09:00',
    waktuSelesaiAsesi: '10:30',
    pernyataanAsesiDisetujui: false,
    tandaTanganAsesi: apl01?.tandaTanganAsesi || '',
    rekomendasi: 'Proses',
    umpanBalikAsesor: '',
    tandaTanganAsesor: apl01?.tandaTanganAsesor || '',
    tanggalObservasiAsesor: today,
    totalKuk: unitKukItems.length,
    kompetenCount: 0,
    belumKompetenCount: 0,
    status: 'Draft',
    asesiUid: ''
  };
};

const statusBadgeStyle = (status: IA02TaskData['status']): string => {
  switch (status) {
    case 'Selesai Dinilai':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'Dikerjakan Asesi':
      return 'bg-indigo-50 text-indigo-700 border-indigo-200';
    case 'Diterbitkan ke Asesi':
      return 'bg-blue-50 text-blue-700 border-blue-200';
    default:
      return 'bg-amber-50 text-amber-800 border-amber-200';
  }
};

const FRIA02FormContent: React.FC<FRIA02FormProps> = ({
  currentUser,
  submissions = [],
  skemaList = INITIAL_SKEMA,
  masterMukList = [],
  asesiList = [],
  jadwalList = []
}) => {
  const isAsesiUser = currentUser?.role === 'asesi';
  const canAuthorOrAssess =
    currentUser?.role === 'asesor' ||
    currentUser?.role === 'admin' ||
    currentUser?.role === 'adminTUK' ||
    currentUser?.role === 'pimpinan' ||
    !currentUser;

  const [activeTab, setActiveTab] = useState<IA02StageTab>(
    isAsesiUser ? 'pelaksanaan' : 'penugasan'
  );
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(() => auth.currentUser);
  const [isConnectingAuth, setIsConnectingAuth] = useState(false);
  const [firestoreRecords, setFirestoreRecords] = useState<Record<string, IA02TaskData>>({});
  const [firestoreError, setFirestoreError] = useState<string>('');
  const [isSaving, setIsSaving] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  const [newPerlengkapan, setNewPerlengkapan] = useState('');
  const [includeAllSkemaKuk, setIncludeAllSkemaKuk] = useState(false);

  const [newBuktiJudul, setNewBuktiJudul] = useState('');
  const [newBuktiJenis, setNewBuktiJenis] =
    useState<IA02BuktiKompetensi['jenisBukti']>('Repo / Tautan Aplikasi');
  const [newBuktiTautan, setNewBuktiTautan] = useState('');
  const [newBuktiKeterangan, setNewBuktiKeterangan] = useState('');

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
    const unsub = subscribeIA02Tasks(
      firebaseUser.uid,
      firebaseUser.email,
      (list) => {
        const map: Record<string, IA02TaskData> = {};
        list.forEach((rec) => {
          map[rec.id] = rec;
          saveLocalIa02(rec);
        });
        setFirestoreRecords(map);
      },
      (err) => {
        setFirestoreError(err.message);
      }
    );
    return () => unsub();
  }, [firebaseUser]);

  // Filter candidate Asesi list (if logged in as Asesi, prioritize matching Asesi)
  const candidateOptions = useMemo(() => {
    const items = submissions.map((s) => ({
      asesiId: s.asesiId,
      nama: s.namaLengkap,
      email: s.email,
      skemaId: s.skemaId,
      namaSkema: s.namaSkema
    }));
    if (items.length === 0 && asesiList.length > 0) {
      asesiList.forEach((a) => {
        items.push({
          asesiId: a.id,
          nama: a.nama,
          email: a.email,
          skemaId: a.skemaId,
          namaSkema: a.namaSkema
        });
      });
    }
    if (isAsesiUser && currentUser) {
      const own = items.filter(
        (it) =>
          (currentUser.asesiId && it.asesiId === currentUser.asesiId) ||
          it.email.toLowerCase() === currentUser.email.toLowerCase() ||
          it.nama.toLowerCase() === currentUser.name.toLowerCase()
      );
      if (own.length > 0) return own;
    }
    return items;
  }, [submissions, asesiList, isAsesiUser, currentUser]);

  const [selectedAsesiId, setSelectedAsesiId] = useState<string>(
    () =>
      candidateOptions[0]?.asesiId ||
      submissions.find((s) => s.lanjutKeApl02 || s.statusVerifikasi === 'Diterima')?.asesiId ||
      submissions[0]?.asesiId ||
      asesiList[0]?.id ||
      'ASI-2026-001'
  );

  useEffect(() => {
    if (isAsesiUser && candidateOptions[0]?.asesiId) {
      setSelectedAsesiId(candidateOptions[0].asesiId);
    }
  }, [isAsesiUser, candidateOptions]);

  const activeApl01 = useMemo(
    () =>
      submissions.find((s) => s.asesiId === selectedAsesiId) ||
      submissions[0] ||
      undefined,
    [submissions, selectedAsesiId]
  );

  const activeAsesiRecord = useMemo(
    () =>
      asesiList.find((a) => a.id === selectedAsesiId) ||
      asesiList[0] ||
      undefined,
    [asesiList, selectedAsesiId]
  );

  const activeSkema = useMemo(() => {
    const targetSkemaId = activeApl01?.skemaId || activeAsesiRecord?.skemaId;
    const targetSkemaName = activeApl01?.namaSkema || activeAsesiRecord?.namaSkema;
    if (targetSkemaId || targetSkemaName) {
      return (
        skemaList.find(
          (s) =>
            (targetSkemaId && s.id === targetSkemaId) ||
            (targetSkemaName && s.namaSkema.toLowerCase() === targetSkemaName.toLowerCase())
        ) || skemaList[0]
      );
    }
    return skemaList[0];
  }, [activeApl01, activeAsesiRecord, skemaList]);

  const activeMuk = useMemo(
    () =>
      masterMukList.find((m) => m.skemaId === activeSkema?.id) ||
      masterMukList[0],
    [masterMukList, activeSkema]
  );

  const ia02Instruments = useMemo(
    () => (activeMuk?.instruments || []).filter((ins) => ins.jenisFRIA === 'FR.IA.02'),
    [activeMuk]
  );

  const activeDocId = useMemo(
    () =>
      sanitizeSafeId(
        `IA02_${sanitizeSafeId(activeApl01?.asesiId || selectedAsesiId, 'ASI_DEFAULT')}`,
        'IA02_DEFAULT'
      ),
    [activeApl01, selectedAsesiId]
  );

  const [ia02Data, setIa02Data] = useState<IA02TaskData>(() => {
    const local = loadLocalIa02(activeDocId);
    if (local) return local;
    return buildDefaultIa02(
      activeApl01,
      activeAsesiRecord,
      activeSkema,
      activeMuk,
      jadwalList,
      currentUser
    );
  });

  useEffect(() => {
    const fromCloud = firestoreRecords[activeDocId];
    const fromLocal = loadLocalIa02(activeDocId);
    const chosen = fromCloud || fromLocal;
    if (chosen) {
      if ((chosen.unitKukItems || []).length === 0 && activeSkema) {
        const syncedItems = buildUnitKukItemsFromMasterMuk(
          activeSkema,
          activeMuk,
          undefined,
          includeAllSkemaKuk
        );
        setIa02Data({
          ...chosen,
          unitKukItems: syncedItems,
          totalKuk: syncedItems.length
        });
      } else {
        setIa02Data(chosen);
      }
    } else {
      setIa02Data(
        buildDefaultIa02(
          activeApl01,
          activeAsesiRecord,
          activeSkema,
          activeMuk,
          jadwalList,
          currentUser
        )
      );
    }
  }, [
    activeDocId,
    firestoreRecords,
    activeApl01,
    activeAsesiRecord,
    activeSkema,
    activeMuk,
    jadwalList,
    currentUser,
    includeAllSkemaKuk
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
      existingInFirestore.status === 'Selesai Dinilai' &&
      !isAdminAuth
  );

  const kompetenCount = useMemo(
    () => ia02Data.unitKukItems.filter((i) => i.penilaian === 'K').length,
    [ia02Data.unitKukItems]
  );
  const belumKompetenCount = useMemo(
    () => ia02Data.unitKukItems.filter((i) => i.penilaian === 'BK').length,
    [ia02Data.unitKukItems]
  );
  const totalKuk = ia02Data.unitKukItems.length;
  const assessedCount = kompetenCount + belumKompetenCount;

  // Group KUK items by Unit -> Elemen for structured BNSP rendering
  const groupedUnits = useMemo(() => {
    const unitMap = new Map<
      string,
      {
        unitId: string;
        kodeUnit: string;
        judulUnit: string;
        elements: Map<
          string,
          {
            elemenId: string;
            kodeElemen: string;
            namaElemen: string;
            items: IA02UnitKukItem[];
          }
        >;
      }
    >();

    ia02Data.unitKukItems.forEach((item) => {
      if (!unitMap.has(item.unitId)) {
        unitMap.set(item.unitId, {
          unitId: item.unitId,
          kodeUnit: item.kodeUnit,
          judulUnit: item.judulUnit,
          elements: new Map()
        });
      }
      const u = unitMap.get(item.unitId)!;
      if (!u.elements.has(item.elemenId)) {
        u.elements.set(item.elemenId, {
          elemenId: item.elemenId,
          kodeElemen: item.kodeElemen,
          namaElemen: item.namaElemen,
          items: []
        });
      }
      u.elements.get(item.elemenId)!.items.push(item);
    });

    return Array.from(unitMap.values()).map((u) => ({
      ...u,
      elements: Array.from(u.elements.values())
    }));
  }, [ia02Data.unitKukItems]);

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

  const handleSyncFromMasterMuk = (instrumentId?: string, showAll = includeAllSkemaKuk) => {
    const selectedIns =
      ia02Instruments.find((i) => i.id === instrumentId) || ia02Instruments[0];
    const items = buildUnitKukItemsFromMasterMuk(activeSkema, activeMuk, selectedIns?.id, showAll);
    setIa02Data((prev) => ({
      ...prev,
      mukId: activeMuk?.id || prev.mukId,
      kodeMuk: activeMuk?.kodeMuk || prev.kodeMuk,
      namaMuk: activeMuk?.namaMuk || prev.namaMuk,
      kodeInstrumen: selectedIns?.kodeInstrumen || prev.kodeInstrumen,
      namaInstrumen: selectedIns?.namaInstrumen || prev.namaInstrumen,
      judulTugas: selectedIns?.namaInstrumen || prev.judulTugas,
      skenarioTugas: selectedIns?.deskripsi || prev.skenarioTugas,
      durasiMenit: selectedIns?.durasiMenit || prev.durasiMenit,
      unitKukItems: items,
      totalKuk: items.length,
      kompetenCount: items.filter((i) => i.penilaian === 'K').length,
      belumKompetenCount: items.filter((i) => i.penilaian === 'BK').length
    }));
  };

  const handleAddPerlengkapan = () => {
    const trimmed = newPerlengkapan.trim();
    if (!trimmed) return;
    if (ia02Data.perlengkapanList.length >= 30) return;
    setIa02Data((prev) => ({
      ...prev,
      perlengkapanList: [...prev.perlengkapanList, trimmed]
    }));
    setNewPerlengkapan('');
  };

  const handleRemovePerlengkapan = (index: number) => {
    setIa02Data((prev) => ({
      ...prev,
      perlengkapanList: prev.perlengkapanList.filter((_, idx) => idx !== index)
    }));
  };

  const handleAddBukti = () => {
    if (!newBuktiJudul.trim() && !newBuktiTautan.trim()) {
      setAlertState({
        isOpen: true,
        type: 'warning',
        title: 'Data Bukti Belum Diisi',
        message: 'Mohon isi Judul Bukti dan Tautan/Nama Berkas hasil kerja demonstrasi Anda.'
      });
      return;
    }
    if (ia02Data.buktiKompetensiList.length >= 20) return;

    const item: IA02BuktiKompetensi = {
      id: sanitizeSafeId(`BK_${Date.now()}`, 'bukti'),
      judulBukti: newBuktiJudul.trim() || 'Bukti Hasil Praktik Demonstrasi',
      jenisBukti: newBuktiJenis,
      tautanAtauBerkas: newBuktiTautan.trim() || '-',
      keterangan: newBuktiKeterangan.trim()
    };

    setIa02Data((prev) => ({
      ...prev,
      buktiKompetensiList: [...prev.buktiKompetensiList, item]
    }));
    setNewBuktiJudul('');
    setNewBuktiTautan('');
    setNewBuktiKeterangan('');
  };

  const handleAttachLocalFileMeta = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const kb = Math.max(1, Math.round(file.size / 1024));
    if (!newBuktiJudul.trim()) {
      setNewBuktiJudul(file.name);
    }
    setNewBuktiTautan(`${file.name} (${kb} KB)`);
    e.target.value = '';
  };

  const handleRemoveBukti = (id: string) => {
    setIa02Data((prev) => ({
      ...prev,
      buktiKompetensiList: prev.buktiKompetensiList.filter((b) => b.id !== id)
    }));
  };

  const updateKukItem = (kukId: string, patch: Partial<IA02UnitKukItem>) => {
    setIa02Data((prev) => {
      const nextItems = prev.unitKukItems.map((it) =>
        it.kukId === kukId ? { ...it, ...patch } : it
      );
      return {
        ...prev,
        unitKukItems: nextItems,
        totalKuk: nextItems.length,
        kompetenCount: nextItems.filter((i) => i.penilaian === 'K').length,
        belumKompetenCount: nextItems.filter((i) => i.penilaian === 'BK').length
      };
    });
  };

  const handleMarkAllObservasi = (rating: 'K' | '') => {
    setIa02Data((prev) => {
      const nextItems = prev.unitKukItems.map((it) => ({
        ...it,
        penilaian: rating
      }));
      return {
        ...prev,
        unitKukItems: nextItems,
        totalKuk: nextItems.length,
        kompetenCount: rating === 'K' ? nextItems.length : 0,
        belumKompetenCount: 0,
        rekomendasi: rating === 'K' ? 'Kompeten' : 'Proses'
      };
    });
  };

  const handleSavePenugasan = async (publishToAsesi: boolean) => {
    if (isSaving || !canAuthorOrAssess) return;
    if (!ia02Data.judulTugas.trim() || !ia02Data.skenarioTugas?.trim()) {
      setAlertState({
        isOpen: true,
        type: 'warning',
        title: 'Skenario Tugas Belum Lengkap',
        message: 'Mohon isi Judul Tugas Praktik dan Skenario / Instruksi Kerja demonstrasi terlebih dahulu.'
      });
      return;
    }

    const nextStatus: IA02TaskData['status'] = publishToAsesi
      ? ia02Data.status === 'Dikerjakan Asesi' || ia02Data.status === 'Selesai Dinilai'
        ? ia02Data.status
        : 'Diterbitkan ke Asesi'
      : ia02Data.status === 'Draft'
        ? 'Draft'
        : ia02Data.status;

    const payload: IA02TaskData = {
      ...ia02Data,
      id: activeDocId,
      status: nextStatus,
      totalKuk,
      kompetenCount,
      belumKompetenCount,
      updatedAtLocal: new Date().toISOString().slice(0, 10)
    };

    saveLocalIa02(payload);
    setIa02Data(payload);

    let activeAuth = firebaseUser;
    if (!activeAuth) {
      activeAuth = await handleConnectFirebase();
      if (!activeAuth) {
        setAlertState({
          isOpen: true,
          type: 'info',
          title: 'Tersimpan di Cache Lokal',
          message:
            'Penugasan FR.IA.02 tersimpan lokal. Hubungkan akun Google Anda agar Asesi dapat mengaksesnya melalui Firestore.'
        });
        return;
      }
    }

    setIsSaving(true);
    try {
      const saved = await saveIA02TaskToFirestore({
        data: payload,
        mode: existingInFirestore ? (isAdminAuth ? 'admin' : 'asesor') : 'create',
        authUid: activeAuth.uid,
        existsInFirestore: Boolean(existingInFirestore)
      });
      saveLocalIa02(saved);
      setIa02Data(saved);
      setAlertState({
        isOpen: true,
        type: 'success',
        title: publishToAsesi ? 'Tugas Praktik Diterbitkan!' : 'Draft FR.IA.02 Tersimpan!',
        message: publishToAsesi
          ? `Tugas praktik demonstrasi "${saved.judulTugas}" untuk ${saved.asesiName} berhasil diterbitkan ke database Firestore dan siap dikerjakan Asesi.`
          : `Draft tugas praktik "${saved.judulTugas}" berhasil disimpan ke database Firestore.`
      });
    } catch (err) {
      setAlertState({
        isOpen: true,
        type: 'error',
        title: 'Gagal Menyimpan Penugasan',
        message: err instanceof Error ? err.message : 'Gagal menyimpan data ke database Firestore.'
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleSubmitPelaksanaanAsesi = async () => {
    if (isSaving) return;

    if (!ia02Data.pelaksanaanCatatan?.trim() && ia02Data.buktiKompetensiList.length === 0) {
      setAlertState({
        isOpen: true,
        type: 'warning',
        title: 'Bukti & Catatan Pelaksanaan Kosong',
        message: 'Mohon isi ringkasan langkah pelaksanaan tugas dan tambahkan minimal satu bukti kompetensi.'
      });
      return;
    }

    if (!ia02Data.pernyataanAsesiDisetujui) {
      setAlertState({
        isOpen: true,
        type: 'warning',
        title: 'Konfirmasi Asesi Diperlukan',
        message: 'Centang pernyataan keaslian demonstrasi sebelum mengirimkan hasil pelaksanaan ke Asesor.'
      });
      return;
    }

    const payload: IA02TaskData = {
      ...ia02Data,
      id: activeDocId,
      status: 'Dikerjakan Asesi',
      updatedAtLocal: new Date().toISOString().slice(0, 10)
    };

    saveLocalIa02(payload);
    setIa02Data(payload);

    let activeAuth = firebaseUser;
    if (!activeAuth) {
      activeAuth = await handleConnectFirebase();
      if (!activeAuth) {
        setAlertState({
          isOpen: true,
          type: 'info',
          title: 'Hasil Pelaksanaan Tersimpan Lokal',
          message:
            'Pelaksanaan tugas dan bukti kompetensi tersimpan di cache lokal. Hubungkan akun Google Anda untuk menyinkronkannya ke Firestore.'
        });
        return;
      }
    }

    setIsSaving(true);
    try {
      // If testing in single session and doc wasn't created yet in Firestore, create as published first
      if (!existingInFirestore) {
        if (isAsesiUser) {
          throw new Error(
            'Tugas praktik ini belum diterbitkan oleh Asesor ke database Firestore. Minta Asesor menerbitkan tugas terlebih dahulu.'
          );
        }
        await saveIA02TaskToFirestore({
          data: { ...payload, status: 'Diterbitkan ke Asesi' },
          mode: 'create',
          authUid: activeAuth.uid,
          existsInFirestore: false
        });
      }

      const saved = await saveIA02TaskToFirestore({
        data: payload,
        mode: 'asesi',
        authUid: activeAuth.uid,
        existsInFirestore: true
      });
      saveLocalIa02(saved);
      setIa02Data(saved);
      setAlertState({
        isOpen: true,
        type: 'success',
        title: 'Pelaksanaan & Bukti Terkirim!',
        message: `Hasil pelaksanaan tugas praktik dan ${saved.buktiKompetensiList.length} bukti kompetensi telah disimpan ke Firestore untuk diobservasi Asesor.`
      });
    } catch (err) {
      setAlertState({
        isOpen: true,
        type: 'error',
        title: 'Gagal Mengirim Pelaksanaan',
        message: err instanceof Error ? err.message : 'Gagal memperbarui pelaksanaan tugas di Firestore.'
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveObservasiAsesor = async (finalize: boolean) => {
    if (isSaving || !canAuthorOrAssess) return;

    const chosenRekomendasi: IA02TaskData['rekomendasi'] = finalize
      ? assessedCount === totalKuk && totalKuk > 0
        ? belumKompetenCount > 0
          ? 'Belum Kompeten'
          : 'Kompeten'
        : ia02Data.rekomendasi
      : ia02Data.rekomendasi;

    if (finalize && assessedCount < totalKuk && totalKuk > 0) {
      setAlertState({
        isOpen: true,
        type: 'warning',
        title: 'Penilaian Observasi Belum Lengkap',
        message: `Mohon lengkapi penilaian K / BK pada seluruh KUK terlebih dahulu (${assessedCount}/${totalKuk} terisi).`
      });
      return;
    }

    if (finalize && chosenRekomendasi === 'Proses') {
      setAlertState({
        isOpen: true,
        type: 'warning',
        title: 'Pilih Rekomendasi Akhir',
        message: 'Tentukan rekomendasi akhir (Kompeten atau Belum Kompeten) sebelum memfinalisasi hasil observasi.'
      });
      return;
    }

    const nextStatus: IA02TaskData['status'] = finalize
      ? 'Selesai Dinilai'
      : ia02Data.status;

    const payload: IA02TaskData = {
      ...ia02Data,
      id: activeDocId,
      rekomendasi: chosenRekomendasi,
      status: nextStatus,
      totalKuk,
      kompetenCount,
      belumKompetenCount,
      updatedAtLocal: new Date().toISOString().slice(0, 10)
    };

    saveLocalIa02(payload);
    setIa02Data(payload);

    let activeAuth = firebaseUser;
    if (!activeAuth) {
      activeAuth = await handleConnectFirebase();
      if (!activeAuth) {
        setAlertState({
          isOpen: true,
          type: 'info',
          title: 'Observasi Tersimpan Lokal',
          message:
            'Catatan observasi tersimpan lokal. Hubungkan akun Google Anda untuk menyinkronkannya ke database Firestore.'
        });
        return;
      }
    }

    setIsSaving(true);
    try {
      const saved = await saveIA02TaskToFirestore({
        data: payload,
        mode: existingInFirestore ? (isAdminAuth ? 'admin' : 'asesor') : 'create',
        authUid: activeAuth.uid,
        existsInFirestore: Boolean(existingInFirestore)
      });
      saveLocalIa02(saved);
      setIa02Data(saved);
      setAlertState({
        isOpen: true,
        type: 'success',
        title: finalize ? 'Hasil Observasi FR.IA.02 Difinalisasi!' : 'Progres Observasi Tersimpan!',
        message: `Hasil observasi berbasis bukti untuk ${saved.asesiName} (${saved.kompetenCount} K / ${saved.belumKompetenCount} BK · Rekomendasi: ${saved.rekomendasi}) berhasil disimpan ke Firestore.`
      });
    } catch (err) {
      setAlertState({
        isOpen: true,
        type: 'error',
        title: 'Gagal Menyimpan Hasil Observasi',
        message: err instanceof Error ? err.message : 'Gagal menyimpan hasil observasi ke Firestore.'
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleExportPdf = async (record: IA02TaskData = ia02Data) => {
    setIsExportingPdf(true);
    try {
      await exportIa02Pdf(record);
    } finally {
      setIsExportingPdf(false);
    }
  };

  const savedList = useMemo(() => {
    const byId: Record<string, IA02TaskData> = { ...firestoreRecords };
    candidateOptions.forEach((opt) => {
      const docId = sanitizeSafeId(`IA02_${sanitizeSafeId(opt.asesiId, 'ASI')}`, 'IA02');
      if (!byId[docId]) {
        const local = loadLocalIa02(docId);
        if (local) byId[docId] = local;
      }
    });
    return Object.values(byId);
  }, [firestoreRecords, candidateOptions]);

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Header Banner */}
      <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-bold text-[#0D6EFD] bg-blue-50 px-2.5 py-0.5 rounded border border-blue-200">
              FR.IA.02
            </span>
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded font-bold text-[11px] border ${statusBadgeStyle(
                ia02Data.status
              )}`}
            >
              {ia02Data.status === 'Selesai Dinilai' && <CheckCircle2 className="w-3.5 h-3.5" />}
              Status: {ia02Data.status}
            </span>
            {ia02Data.kodeMuk && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded font-semibold text-[11px] bg-slate-100 text-slate-700 border border-slate-200">
                <Layers className="w-3 h-3 text-[#0D6EFD]" />
                MUK: {ia02Data.kodeMuk}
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
            Tugas Praktik Demonstrasi (FR.IA.02)
          </h2>
          <p className="text-xs text-gray-500">
            Perangkat asesmen demonstrasi BNSP berbasis Master MUK: penugasan Asesor, pelaksanaan &amp; bukti kerja Asesi, serta observasi kompetensi.
          </p>
        </div>

        <div className="flex flex-col sm:items-end gap-2.5 shrink-0">
          {candidateOptions.length > 0 && (
            <select
              value={activeApl01?.asesiId || selectedAsesiId}
              onChange={(e) => setSelectedAsesiId(e.target.value)}
              disabled={isAsesiUser && candidateOptions.length <= 1}
              className="px-3 py-2 text-xs bg-gray-50 border border-gray-200 rounded-xl font-semibold text-gray-800 focus:outline-none focus:border-[#0D6EFD]"
            >
              {candidateOptions.map((c) => (
                <option key={c.asesiId} value={c.asesiId}>
                  {c.nama} ({c.namaSkema})
                </option>
              ))}
            </select>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleExportPdf(ia02Data)}
              disabled={isExportingPdf}
              className="px-3.5 py-2 text-xs font-bold text-gray-700 bg-white border border-gray-300 hover:bg-gray-50 rounded-xl shadow-sm inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5 text-[#0D6EFD]" />
              <span>{isExportingPdf ? 'Mengekspor...' : 'Cetak PDF FR.IA.02'}</span>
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
            Dokumen FR.IA.02 untuk Asesi ini telah difinalisasi sebagai{' '}
            <strong>{existingInFirestore?.rekomendasi}</strong>. Perubahan lanjutan hanya dapat dilakukan oleh Administrator LSP.
          </span>
        </div>
      )}

      {/* 3-Stage BNSP Workflow Navigation Tabs */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <button
          type="button"
          onClick={() => setActiveTab('penugasan')}
          className={`p-4 rounded-2xl border text-left transition-all flex items-start gap-3 ${
            activeTab === 'penugasan'
              ? 'bg-blue-50/70 border-[#0D6EFD] shadow-sm'
              : 'bg-white border-gray-200 hover:bg-gray-50'
          }`}
        >
          <div
            className={`w-8 h-8 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 ${
              activeTab === 'penugasan'
                ? 'bg-[#0D6EFD] text-white'
                : 'bg-gray-100 text-gray-700'
            }`}
          >
            1
          </div>
          <div className="space-y-0.5">
            <p className="text-xs font-bold text-gray-900">Penugasan Praktik (Asesor)</p>
            <p className="text-[11px] text-gray-500">
              Sumber Unit/Elemen/KUK Master MUK, skenario &amp; perlengkapan
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('pelaksanaan')}
          className={`p-4 rounded-2xl border text-left transition-all flex items-start gap-3 ${
            activeTab === 'pelaksanaan'
              ? 'bg-blue-50/70 border-[#0D6EFD] shadow-sm'
              : 'bg-white border-gray-200 hover:bg-gray-50'
          }`}
        >
          <div
            className={`w-8 h-8 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 ${
              activeTab === 'pelaksanaan'
                ? 'bg-[#0D6EFD] text-white'
                : 'bg-gray-100 text-gray-700'
            }`}
          >
            2
          </div>
          <div className="space-y-0.5">
            <p className="text-xs font-bold text-gray-900">Pelaksanaan &amp; Bukti (Asesi)</p>
            <p className="text-[11px] text-gray-500">
              Eksekusi tugas demonstrasi &amp; pengumpulan bukti kerja ({ia02Data.buktiKompetensiList.length} bukti)
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('observasi')}
          className={`p-4 rounded-2xl border text-left transition-all flex items-start gap-3 ${
            activeTab === 'observasi'
              ? 'bg-blue-50/70 border-[#0D6EFD] shadow-sm'
              : 'bg-white border-gray-200 hover:bg-gray-50'
          }`}
        >
          <div
            className={`w-8 h-8 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 ${
              activeTab === 'observasi'
                ? 'bg-[#0D6EFD] text-white'
                : 'bg-gray-100 text-gray-700'
            }`}
          >
            3
          </div>
          <div className="space-y-0.5">
            <p className="text-xs font-bold text-gray-900">Observasi Bukti (Asesor)</p>
            <p className="text-[11px] text-gray-500">
              Penilaian K/BK berbasis bukti kompetensi ({assessedCount}/{totalKuk} KUK)
            </p>
          </div>
        </button>
      </div>

      {/* STAGE 1: PENUGASAN PRAKTIK (ASESOR) */}
      {activeTab === 'penugasan' && (
        <div className="space-y-6">
          {/* Identitas & Master MUK Reference */}
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-3">
              <h3 className="font-bold text-sm text-gray-900 flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#0D6EFD]" />
                Identitas Asesmen &amp; Referensi Master MUK
              </h3>
              {activeMuk && (
                <span className="text-[11px] font-semibold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-200">
                  {activeMuk.kodeMuk} · v{activeMuk.versi} ({activeMuk.status})
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Nama Asesi</label>
                <input
                  type="text"
                  value={ia02Data.asesiName}
                  disabled={!canAuthorOrAssess || isLockedTerminalForNonAdmin}
                  onChange={(e) => setIa02Data({ ...ia02Data, asesiName: e.target.value })}
                  maxLength={150}
                  className="w-full p-2.5 bg-gray-50 border border-gray-300 rounded-xl font-semibold text-gray-900 disabled:opacity-70"
                />
              </div>
              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  Email Akun Asesi (Akses Tugas Firestore)
                </label>
                <input
                  type="email"
                  value={ia02Data.asesiEmail}
                  disabled={!canAuthorOrAssess || isLockedTerminalForNonAdmin}
                  onChange={(e) => setIa02Data({ ...ia02Data, asesiEmail: e.target.value })}
                  maxLength={150}
                  placeholder="email.asesi@gmail.com"
                  className="w-full p-2.5 bg-gray-50 border border-gray-300 rounded-xl disabled:opacity-70"
                />
              </div>
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Nama Asesor</label>
                <input
                  type="text"
                  value={ia02Data.asesorName}
                  disabled={!canAuthorOrAssess || isLockedTerminalForNonAdmin}
                  onChange={(e) => setIa02Data({ ...ia02Data, asesorName: e.target.value })}
                  maxLength={150}
                  className="w-full p-2.5 bg-gray-50 border border-gray-300 rounded-xl font-semibold text-gray-900 disabled:opacity-70"
                />
              </div>
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Tempat Uji Kompetensi (TUK)</label>
                <input
                  type="text"
                  value={ia02Data.tuk || ''}
                  disabled={!canAuthorOrAssess || isLockedTerminalForNonAdmin}
                  onChange={(e) => setIa02Data({ ...ia02Data, tuk: e.target.value })}
                  maxLength={200}
                  className="w-full p-2.5 bg-gray-50 border border-gray-300 rounded-xl disabled:opacity-70"
                />
              </div>
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Tanggal Asesmen</label>
                <input
                  type="date"
                  value={ia02Data.tanggalAsesmen || ''}
                  disabled={!canAuthorOrAssess || isLockedTerminalForNonAdmin}
                  onChange={(e) => setIa02Data({ ...ia02Data, tanggalAsesmen: e.target.value })}
                  className="w-full p-2.5 bg-gray-50 border border-gray-300 rounded-xl disabled:opacity-70"
                />
              </div>
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Durasi Demonstrasi (Menit)</label>
                <input
                  type="number"
                  min={1}
                  max={600}
                  value={ia02Data.durasiMenit}
                  disabled={!canAuthorOrAssess || isLockedTerminalForNonAdmin}
                  onChange={(e) =>
                    setIa02Data({
                      ...ia02Data,
                      durasiMenit: Math.max(1, Math.min(600, Number(e.target.value) || 90))
                    })
                  }
                  className="w-full p-2.5 bg-gray-50 border border-gray-300 rounded-xl font-bold disabled:opacity-70"
                />
              </div>
            </div>

            {/* Master MUK Instrument Selector */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="space-y-1">
                <p className="font-bold text-gray-900 flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-[#0D6EFD]" />
                  Sinkronisasi Unit Kompetensi, Elemen &amp; KUK dari Master MUK
                </p>
                <p className="text-[11px] text-gray-600">
                  Sumber Skema: <strong>{activeSkema?.namaSkema}</strong> · Instrumen FR.IA.02:{' '}
                  <strong>{ia02Data.kodeInstrumen || '-'}</strong> ({totalKuk} KUK aktif)
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {ia02Instruments.length > 0 && (
                  <select
                    value={
                      ia02Instruments.find((i) => i.kodeInstrumen === ia02Data.kodeInstrumen)?.id ||
                      ia02Instruments[0].id
                    }
                    disabled={!canAuthorOrAssess || isLockedTerminalForNonAdmin}
                    onChange={(e) => handleSyncFromMasterMuk(e.target.value, includeAllSkemaKuk)}
                    className="px-3 py-2 bg-white border border-gray-300 rounded-xl text-xs font-semibold"
                  >
                    {ia02Instruments.map((ins) => (
                      <option key={ins.id} value={ins.id}>
                        {ins.kodeInstrumen} - {ins.namaInstrumen}
                      </option>
                    ))}
                  </select>
                )}
                <button
                  type="button"
                  disabled={!canAuthorOrAssess || isLockedTerminalForNonAdmin}
                  onClick={() => {
                    const nextAll = !includeAllSkemaKuk;
                    setIncludeAllSkemaKuk(nextAll);
                    handleSyncFromMasterMuk(undefined, nextAll);
                  }}
                  className="px-3 py-2 rounded-xl border border-gray-300 bg-white hover:bg-gray-100 text-xs font-bold text-gray-700 inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-[#0D6EFD]" />
                  <span>{includeAllSkemaKuk ? 'Filter KUK Master MUK' : 'Muat Semua KUK Skema'}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Skenario Tugas & Perlengkapan */}
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 space-y-4 text-xs">
            <div className="border-b border-gray-100 pb-2.5">
              <h3 className="font-bold text-sm text-gray-900 flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[#0D6EFD]" />
                Skenario Instruksi Kerja &amp; Perlengkapan Demonstrasi
              </h3>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  Judul Tugas Praktik Demonstrasi
                </label>
                <input
                  type="text"
                  value={ia02Data.judulTugas}
                  disabled={!canAuthorOrAssess || isLockedTerminalForNonAdmin}
                  onChange={(e) => setIa02Data({ ...ia02Data, judulTugas: e.target.value })}
                  maxLength={250}
                  className="w-full p-2.5 bg-gray-50 border border-gray-300 rounded-xl font-bold text-gray-900 disabled:opacity-70"
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  Petunjuk Umum Pelaksanaan (Standar BNSP)
                </label>
                <textarea
                  rows={4}
                  value={ia02Data.petunjukUmum || ''}
                  disabled={!canAuthorOrAssess || isLockedTerminalForNonAdmin}
                  onChange={(e) => setIa02Data({ ...ia02Data, petunjukUmum: e.target.value })}
                  maxLength={3000}
                  className="w-full p-3 bg-gray-50 border border-gray-300 rounded-xl leading-relaxed disabled:opacity-70"
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  Skenario / Instruksi Kerja Praktik Demonstrasi
                </label>
                <textarea
                  rows={4}
                  value={ia02Data.skenarioTugas || ''}
                  disabled={!canAuthorOrAssess || isLockedTerminalForNonAdmin}
                  onChange={(e) => setIa02Data({ ...ia02Data, skenarioTugas: e.target.value })}
                  maxLength={5000}
                  placeholder="Tuliskan skenario kerja, spesifikasi keluaran, dan standar mutu yang harus didemonstrasikan Asesi..."
                  className="w-full p-3 bg-gray-50 border border-gray-300 rounded-xl leading-relaxed disabled:opacity-70"
                />
              </div>

              {/* Daftar Perlengkapan */}
              <div className="space-y-2">
                <label className="font-semibold text-gray-700 flex items-center gap-1.5">
                  <Wrench className="w-3.5 h-3.5 text-gray-500" />
                  Daftar Alat, Bahan &amp; Perlengkapan TUK
                </label>
                {canAuthorOrAssess && !isLockedTerminalForNonAdmin && (
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newPerlengkapan}
                      onChange={(e) => setNewPerlengkapan(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddPerlengkapan();
                        }
                      }}
                      maxLength={150}
                      placeholder="Tambahkan alat/bahan/software pendukung..."
                      className="flex-1 p-2.5 bg-gray-50 border border-gray-300 rounded-xl"
                    />
                    <button
                      type="button"
                      onClick={handleAddPerlengkapan}
                      className="px-3.5 py-2 rounded-xl bg-gray-900 hover:bg-gray-800 text-white font-bold inline-flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Tambah
                    </button>
                  </div>
                )}
                <div className="space-y-1.5">
                  {ia02Data.perlengkapanList.map((item, idx) => (
                    <div
                      key={`${item}-${idx}`}
                      className="flex items-center justify-between px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl"
                    >
                      <span className="text-gray-800">
                        {idx + 1}. {item}
                      </span>
                      {canAuthorOrAssess && !isLockedTerminalForNonAdmin && (
                        <button
                          type="button"
                          onClick={() => handleRemovePerlengkapan(idx)}
                          className="text-rose-600 hover:text-rose-800 p-1"
                          title="Hapus item"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Daftar Unit, Elemen & KUK dari Master MUK */}
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden text-xs">
            <div className="bg-gray-50 px-5 py-3.5 border-b border-gray-200 flex flex-wrap items-center justify-between gap-2">
              <div className="font-bold text-gray-900 flex items-center gap-2">
                <ClipboardList className="w-4 h-4 text-[#0D6EFD]" />
                <span>
                  Pemetaan Unit Kompetensi, Elemen &amp; KUK dari Master MUK ({groupedUnits.length} Unit · {totalKuk} KUK)
                </span>
              </div>
              <span className="text-[11px] text-gray-500">
                Sesuaikan ekspektasi bukti target untuk setiap KUK demonstrasi
              </span>
            </div>

            <div className="divide-y divide-gray-100">
              {groupedUnits.map((unit, uIdx) => (
                <div key={unit.unitId} className="p-5 space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-blue-50 text-[#0D6EFD] font-bold text-[11px] border border-blue-200">
                      Unit {uIdx + 1}: {unit.kodeUnit}
                    </span>
                    <span className="font-bold text-gray-900 text-sm">{unit.judulUnit}</span>
                  </div>
                  {unit.elements.map((el) => (
                    <div key={el.elemenId} className="pl-2 space-y-2">
                      <p className="font-semibold text-gray-700">
                        Elemen {el.kodeElemen}: {el.namaElemen}
                      </p>
                      <div className="overflow-x-auto border border-gray-200 rounded-xl">
                        <table className="w-full text-left border-collapse">
                          <thead className="bg-gray-50 text-[11px] text-gray-600">
                            <tr>
                              <th className="py-2 px-3 w-20">Kode KUK</th>
                              <th className="py-2 px-3">Kriteria Unjuk Kerja (KUK)</th>
                              <th className="py-2 px-3 w-64">Ekspektasi Bukti Target</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-100">
                            {el.items.map((item) => (
                              <tr key={item.kukId}>
                                <td className="py-2.5 px-3 font-mono font-bold text-gray-700 align-top">
                                  {item.kodeKuk}
                                </td>
                                <td className="py-2.5 px-3 text-gray-800 align-top leading-relaxed">
                                  {item.deskripsiKuk}
                                </td>
                                <td className="py-2.5 px-3 align-top">
                                  <input
                                    type="text"
                                    value={item.buktiTarget}
                                    disabled={!canAuthorOrAssess || isLockedTerminalForNonAdmin}
                                    onChange={(e) =>
                                      updateKukItem(item.kukId, { buktiTarget: e.target.value })
                                    }
                                    maxLength={250}
                                    className="w-full p-2 bg-gray-50 border border-gray-200 rounded-lg text-[11px] disabled:opacity-70"
                                  />
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>

          {canAuthorOrAssess && (
            <div className="flex flex-wrap items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => handleSavePenugasan(false)}
                disabled={isSaving || isLockedTerminalForNonAdmin}
                className="px-5 py-2.5 rounded-xl border border-gray-300 bg-white hover:bg-gray-50 text-gray-800 font-bold text-xs inline-flex items-center gap-2 disabled:opacity-50"
              >
                <FileText className="w-4 h-4 text-gray-600" />
                <span>Simpan Draft Tugas</span>
              </button>
              <button
                type="button"
                onClick={() => handleSavePenugasan(true)}
                disabled={isSaving || isLockedTerminalForNonAdmin}
                className="px-5 py-2.5 rounded-xl bg-[#0D6EFD] hover:bg-blue-700 text-white font-bold text-xs shadow-sm inline-flex items-center gap-2 disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                <span>{isSaving ? 'Menyimpan...' : 'Terbitkan Tugas ke Asesi'}</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* STAGE 2: PELAKSANAAN TUGAS & BUKTI (ASESI) */}
      {activeTab === 'pelaksanaan' && (
        <div className="space-y-6 text-xs">
          {isAsesiUser && ia02Data.status === 'Draft' && (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-amber-900 flex items-center gap-2.5">
              <Clock className="w-4 h-4 text-amber-700 shrink-0" />
              <span>
                Tugas praktik ini masih berstatus <strong>Draft</strong> dari Asesor. Anda dapat melihat ringkasannya, dan dapat mengirimkan hasil pelaksanaan setelah Asesor menerbitkan tugas.
              </span>
            </div>
          )}

          {/* Ringkasan Instruksi Tugas untuk Asesi */}
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-3">
              <h3 className="font-bold text-sm text-gray-900 flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[#0D6EFD]" />
                Instruksi Tugas Praktik: {ia02Data.judulTugas}
              </h3>
              <span className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 font-bold text-[11px] border border-blue-200">
                Durasi: {ia02Data.durasiMenit} Menit · TUK: {ia02Data.tuk}
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                <p className="font-bold text-gray-800">Skenario / Instruksi Kerja:</p>
                <p className="text-gray-700 whitespace-pre-line leading-relaxed">
                  {ia02Data.skenarioTugas || '-'}
                </p>
              </div>
              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                <p className="font-bold text-gray-800">Petunjuk Umum &amp; Perlengkapan:</p>
                <p className="text-gray-600 whitespace-pre-line leading-relaxed">
                  {ia02Data.petunjukUmum || '-'}
                </p>
                {ia02Data.perlengkapanList.length > 0 && (
                  <ul className="list-disc list-inside text-gray-700 pt-1 space-y-0.5">
                    {ia02Data.perlengkapanList.map((p, idx) => (
                      <li key={idx}>{p}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>

          {/* Form Eksekusi Asesi & Unggah Bukti */}
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 space-y-5">
            <div className="border-b border-gray-100 pb-3">
              <h3 className="font-bold text-sm text-gray-900 flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-emerald-600" />
                Pelaksanaan Tugas Demonstrasi &amp; Pengumpulan Bukti Kompetensi (Asesi)
              </h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Tanggal Pelaksanaan</label>
                <input
                  type="date"
                  value={ia02Data.tanggalPelaksanaanAsesi || ''}
                  disabled={isLockedTerminalForNonAdmin}
                  onChange={(e) =>
                    setIa02Data({ ...ia02Data, tanggalPelaksanaanAsesi: e.target.value })
                  }
                  className="w-full p-2.5 bg-gray-50 border border-gray-300 rounded-xl disabled:opacity-70"
                />
              </div>
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Waktu Mulai</label>
                <input
                  type="time"
                  value={ia02Data.waktuMulaiAsesi || '09:00'}
                  disabled={isLockedTerminalForNonAdmin}
                  onChange={(e) => setIa02Data({ ...ia02Data, waktuMulaiAsesi: e.target.value })}
                  className="w-full p-2.5 bg-gray-50 border border-gray-300 rounded-xl disabled:opacity-70"
                />
              </div>
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Waktu Selesai</label>
                <input
                  type="time"
                  value={ia02Data.waktuSelesaiAsesi || '10:30'}
                  disabled={isLockedTerminalForNonAdmin}
                  onChange={(e) => setIa02Data({ ...ia02Data, waktuSelesaiAsesi: e.target.value })}
                  className="w-full p-2.5 bg-gray-50 border border-gray-300 rounded-xl disabled:opacity-70"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-gray-700 mb-1">
                Ringkasan Langkah Pelaksanaan &amp; Hasil Demonstrasi Asesi
              </label>
              <textarea
                rows={4}
                value={ia02Data.pelaksanaanCatatan || ''}
                disabled={isLockedTerminalForNonAdmin}
                onChange={(e) => setIa02Data({ ...ia02Data, pelaksanaanCatatan: e.target.value })}
                maxLength={4000}
                placeholder="Jelaskan langkah kerja yang telah didemonstrasikan, hasil pengujian/output, serta kesesuaian dengan target KUK..."
                className="w-full p-3 bg-gray-50 border border-gray-300 rounded-xl leading-relaxed disabled:opacity-70"
              />
            </div>

            {/* Tambah Bukti Kompetensi */}
            <div className="p-4 rounded-xl border border-gray-200 bg-gray-50/60 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-bold text-gray-900 flex items-center gap-1.5">
                  <Link2 className="w-4 h-4 text-[#0D6EFD]" />
                  Daftar Bukti Kompetensi Hasil Demonstrasi ({ia02Data.buktiKompetensiList.length}/20)
                </p>
                {!isLockedTerminalForNonAdmin && (
                  <label className="cursor-pointer px-3 py-1.5 rounded-lg bg-white border border-gray-300 hover:bg-gray-50 text-[11px] font-bold text-gray-700">
                    Ambil Info File Lokal
                    <input
                      type="file"
                      onChange={handleAttachLocalFileMeta}
                      className="hidden"
                    />
                  </label>
                )}
              </div>

              {!isLockedTerminalForNonAdmin && (
                <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
                  <input
                    type="text"
                    value={newBuktiJudul}
                    onChange={(e) => setNewBuktiJudul(e.target.value)}
                    maxLength={150}
                    placeholder="Judul bukti (mis. Aplikasi Web CRUD)"
                    className="md:col-span-3 p-2.5 bg-white border border-gray-300 rounded-xl"
                  />
                  <select
                    value={newBuktiJenis}
                    onChange={(e) =>
                      setNewBuktiJenis(e.target.value as IA02BuktiKompetensi['jenisBukti'])
                    }
                    className="md:col-span-3 p-2.5 bg-white border border-gray-300 rounded-xl"
                  >
                    <option value="Repo / Tautan Aplikasi">Repo / Tautan Aplikasi</option>
                    <option value="Dokumen / Laporan">Dokumen / Laporan</option>
                    <option value="Video Demonstrasi">Video Demonstrasi</option>
                    <option value="Hasil Output / Screenshot">Hasil Output / Screenshot</option>
                    <option value="Lainnya">Lainnya</option>
                  </select>
                  <input
                    type="text"
                    value={newBuktiTautan}
                    onChange={(e) => setNewBuktiTautan(e.target.value)}
                    maxLength={400}
                    placeholder="URL Drive/GitHub atau nama berkas"
                    className="md:col-span-3 p-2.5 bg-white border border-gray-300 rounded-xl"
                  />
                  <div className="md:col-span-3 flex gap-2">
                    <input
                      type="text"
                      value={newBuktiKeterangan}
                      onChange={(e) => setNewBuktiKeterangan(e.target.value)}
                      maxLength={300}
                      placeholder="Keterangan KUK"
                      className="flex-1 p-2.5 bg-white border border-gray-300 rounded-xl min-w-0"
                    />
                    <button
                      type="button"
                      onClick={handleAddBukti}
                      className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold shrink-0 inline-flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Tambah
                    </button>
                  </div>
                </div>
              )}

              {ia02Data.buktiKompetensiList.length === 0 ? (
                <p className="text-[11px] text-gray-500 italic py-2">
                  Belum ada bukti kompetensi yang ditambahkan.
                </p>
              ) : (
                <div className="space-y-2">
                  {ia02Data.buktiKompetensiList.map((b, idx) => (
                    <div
                      key={b.id}
                      className="flex flex-wrap items-center justify-between gap-2 bg-white px-3.5 py-2.5 rounded-xl border border-gray-200"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-gray-900">
                            {idx + 1}. {b.judulBukti}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-semibold text-[10px] border border-blue-200">
                            {b.jenisBukti}
                          </span>
                        </div>
                        <p className="text-[11px] text-gray-600 break-all">
                          Bukti/Tautan: <span className="font-mono text-gray-800">{b.tautanAtauBerkas}</span>
                          {b.keterangan ? ` · ${b.keterangan}` : ''}
                        </p>
                      </div>
                      {!isLockedTerminalForNonAdmin && (
                        <button
                          type="button"
                          onClick={() => handleRemoveBukti(b.id)}
                          className="text-rose-600 hover:text-rose-800 p-1"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Konfirmasi & Tanda Tangan Asesi */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
              <div className="space-y-3">
                <label className="flex items-start gap-2.5 p-3.5 rounded-xl border border-gray-200 bg-gray-50 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ia02Data.pernyataanAsesiDisetujui}
                    disabled={isLockedTerminalForNonAdmin}
                    onChange={(e) =>
                      setIa02Data({ ...ia02Data, pernyataanAsesiDisetujui: e.target.checked })
                    }
                    className="mt-0.5 rounded border-gray-300 text-[#0D6EFD]"
                  />
                  <span className="text-gray-700 leading-relaxed">
                    Saya menyatakan telah melaksanakan tugas praktik demonstrasi secara jujur, mandiri, dan seluruh bukti kompetensi yang dikumpulkan adalah hasil kerja saya sendiri.
                  </span>
                </label>
              </div>

              <div>
                <SignaturePad
                  label={`Tanda Tangan Digital Asesi (${ia02Data.asesiName})`}
                  initialValue={ia02Data.tandaTanganAsesi}
                  onChange={(sig) => setIa02Data({ ...ia02Data, tandaTanganAsesi: sig })}
                />
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={handleSubmitPelaksanaanAsesi}
                disabled={
                  isSaving ||
                  isLockedTerminalForNonAdmin ||
                  (isAsesiUser && ia02Data.status === 'Draft')
                }
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-sm inline-flex items-center gap-2 disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                <span>
                  {isSaving
                    ? 'Mengirim ke Database...'
                    : 'Kirim Hasil Pelaksanaan & Bukti ke Asesor'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STAGE 3: OBSERVASI & PENILAIAN BERBASIS BUKTI (ASESOR) */}
      {activeTab === 'observasi' && (
        <div className="space-y-6 text-xs">
          {/* Ringkasan Bukti yang Dikumpulkan Asesi */}
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-2.5">
              <h3 className="font-bold text-sm text-gray-900 flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#0D6EFD]" />
                Rekaman Bukti Pelaksanaan Asesi ({ia02Data.asesiName})
              </h3>
              <span className="text-[11px] text-gray-500">
                Waktu: {ia02Data.tanggalPelaksanaanAsesi || '-'} ({ia02Data.waktuMulaiAsesi || '--:--'} -{' '}
                {ia02Data.waktuSelesaiAsesi || '--:--'})
              </span>
            </div>

            <p className="text-gray-700 bg-slate-50 p-3 rounded-xl border border-slate-200 whitespace-pre-line">
              {ia02Data.pelaksanaanCatatan || 'Asesi belum menuliskan catatan pelaksanaan tugas.'}
            </p>

            {ia02Data.buktiKompetensiList.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {ia02Data.buktiKompetensiList.map((b, i) => (
                  <div
                    key={b.id}
                    className="px-3 py-1.5 rounded-xl bg-blue-50/70 border border-blue-200 text-blue-900 text-[11px]"
                  >
                    <strong>{i + 1}. {b.judulBukti}:</strong> {b.tautanAtauBerkas}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Checklist Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white px-5 py-3.5 rounded-2xl border border-gray-200 shadow-sm">
            <div className="flex items-center gap-2 font-bold text-gray-800">
              <ClipboardCheck className="w-4 h-4 text-[#0D6EFD]" />
              <span>
                Observasi KUK Berbasis Bukti Kompetensi ({assessedCount}/{totalKuk} KUK · {kompetenCount} K ·{' '}
                {belumKompetenCount} BK)
              </span>
            </div>
            {canAuthorOrAssess && !isLockedTerminalForNonAdmin && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleMarkAllObservasi('K')}
                  className="px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 font-bold inline-flex items-center gap-1.5"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>Tandai Semua Kompeten (K)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleMarkAllObservasi('')}
                  className="px-3 py-1.5 rounded-xl bg-gray-50 text-gray-700 border border-gray-200 hover:bg-gray-100 font-semibold inline-flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              </div>
            )}
          </div>

          {/* Tabel Observasi per Unit -> Elemen -> KUK */}
          <div className="space-y-4">
            {groupedUnits.map((unit, uIdx) => (
              <div
                key={unit.unitId}
                className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden"
              >
                <div className="bg-gray-50 px-5 py-3 border-b border-gray-200 flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-blue-50 text-[#0D6EFD] font-bold text-[11px] border border-blue-200">
                    Unit {uIdx + 1}: {unit.kodeUnit}
                  </span>
                  <h4 className="font-bold text-sm text-gray-900">{unit.judulUnit}</h4>
                </div>

                <div className="divide-y divide-gray-100">
                  {unit.elements.map((el) => (
                    <div key={el.elemenId} className="p-4 space-y-2.5">
                      <p className="font-bold text-gray-800">
                        Elemen {el.kodeElemen}: {el.namaElemen}
                      </p>
                      <div className="overflow-x-auto border border-gray-200 rounded-xl">
                        <table className="w-full text-left border-collapse">
                          <thead className="bg-gray-50 text-[11px] text-gray-600">
                            <tr>
                              <th className="py-2 px-3 w-16">KUK</th>
                              <th className="py-2 px-3">Kriteria Unjuk Kerja &amp; Target Bukti</th>
                              <th className="py-2 px-3 w-56">Bukti Kompetensi Teramati</th>
                              <th className="py-2 px-3 text-center w-28">Pencapaian</th>
                              <th className="py-2 px-3 w-52">Catatan Observasi</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-100">
                            {el.items.map((item) => (
                              <tr key={item.kukId} className="hover:bg-blue-50/20">
                                <td className="py-2.5 px-3 font-mono font-bold text-gray-700 align-top">
                                  {item.kodeKuk}
                                </td>
                                <td className="py-2.5 px-3 align-top space-y-1">
                                  <p className="text-gray-800 leading-relaxed">{item.deskripsiKuk}</p>
                                  <p className="text-[10px] text-blue-700">
                                    Target: {item.buktiTarget}
                                  </p>
                                </td>
                                <td className="py-2.5 px-3 align-top space-y-1">
                                  <input
                                    type="text"
                                    value={item.buktiTeramati}
                                    disabled={!canAuthorOrAssess || isLockedTerminalForNonAdmin}
                                    onChange={(e) =>
                                      updateKukItem(item.kukId, { buktiTeramati: e.target.value })
                                    }
                                    maxLength={350}
                                    placeholder="Isi bukti teramati..."
                                    className="w-full p-2 bg-gray-50 border border-gray-200 rounded-lg text-[11px] disabled:opacity-70"
                                  />
                                  {ia02Data.buktiKompetensiList.length > 0 &&
                                    canAuthorOrAssess &&
                                    !isLockedTerminalForNonAdmin && (
                                      <select
                                        value=""
                                        onChange={(e) => {
                                          if (e.target.value) {
                                            updateKukItem(item.kukId, {
                                              buktiTeramati: e.target.value
                                            });
                                          }
                                        }}
                                        className="w-full p-1 bg-white border border-gray-200 rounded text-[10px] text-gray-600"
                                      >
                                        <option value="">+ Tautkan bukti Asesi...</option>
                                        {ia02Data.buktiKompetensiList.map((b) => (
                                          <option
                                            key={b.id}
                                            value={`${b.judulBukti} (${b.tautanAtauBerkas})`}
                                          >
                                            {b.judulBukti}
                                          </option>
                                        ))}
                                      </select>
                                    )}
                                </td>
                                <td className="py-2.5 px-3 align-top">
                                  <div className="flex items-center justify-center gap-1.5">
                                    <button
                                      type="button"
                                      disabled={!canAuthorOrAssess || isLockedTerminalForNonAdmin}
                                      onClick={() => updateKukItem(item.kukId, { penilaian: 'K' })}
                                      className={`px-2.5 py-1.5 rounded-lg font-bold text-[11px] border transition-colors ${
                                        item.penilaian === 'K'
                                          ? 'bg-emerald-600 text-white border-emerald-600'
                                          : 'bg-white text-gray-600 border-gray-300 hover:bg-emerald-50'
                                      } disabled:opacity-50`}
                                    >
                                      K
                                    </button>
                                    <button
                                      type="button"
                                      disabled={!canAuthorOrAssess || isLockedTerminalForNonAdmin}
                                      onClick={() => updateKukItem(item.kukId, { penilaian: 'BK' })}
                                      className={`px-2.5 py-1.5 rounded-lg font-bold text-[11px] border transition-colors ${
                                        item.penilaian === 'BK'
                                          ? 'bg-rose-600 text-white border-rose-600'
                                          : 'bg-white text-gray-600 border-gray-300 hover:bg-rose-50'
                                      } disabled:opacity-50`}
                                    >
                                      BK
                                    </button>
                                  </div>
                                </td>
                                <td className="py-2.5 px-3 align-top">
                                  <input
                                    type="text"
                                    value={item.catatanObservasi || ''}
                                    disabled={!canAuthorOrAssess || isLockedTerminalForNonAdmin}
                                    onChange={(e) =>
                                      updateKukItem(item.kukId, {
                                        catatanObservasi: e.target.value
                                      })
                                    }
                                    maxLength={300}
                                    placeholder="Catatan observasi..."
                                    className="w-full p-2 bg-gray-50 border border-gray-200 rounded-lg text-[11px] disabled:opacity-70"
                                  />
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* Keputusan & Tanda Tangan Asesor */}
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 space-y-5">
            <div className="border-b border-gray-100 pb-2.5">
              <h3 className="font-bold text-sm text-gray-900 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                Rekomendasi Hasil Demonstrasi &amp; Pengesahan Asesor
              </h3>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1.5">
                      Rekomendasi Akhir FR.IA.02
                    </label>
                    <select
                      value={ia02Data.rekomendasi}
                      disabled={!canAuthorOrAssess || isLockedTerminalForNonAdmin}
                      onChange={(e) =>
                        setIa02Data({
                          ...ia02Data,
                          rekomendasi: e.target.value as IA02TaskData['rekomendasi']
                        })
                      }
                      className="w-full p-2.5 bg-gray-50 border border-gray-300 rounded-xl font-bold text-gray-900 disabled:opacity-70"
                    >
                      <option value="Proses">Proses / Belum Selesai</option>
                      <option value="Kompeten">Kompeten (K)</option>
                      <option value="Belum Kompeten">Belum Kompeten (BK)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1.5">
                      Tanggal Observasi
                    </label>
                    <input
                      type="date"
                      value={ia02Data.tanggalObservasiAsesor || ''}
                      disabled={!canAuthorOrAssess || isLockedTerminalForNonAdmin}
                      onChange={(e) =>
                        setIa02Data({ ...ia02Data, tanggalObservasiAsesor: e.target.value })
                      }
                      className="w-full p-2.5 bg-gray-50 border border-gray-300 rounded-xl disabled:opacity-70"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-gray-700 mb-1.5">
                    Umpan Balik untuk Asesi
                  </label>
                  <textarea
                    rows={4}
                    value={ia02Data.umpanBalikAsesor || ''}
                    disabled={!canAuthorOrAssess || isLockedTerminalForNonAdmin}
                    onChange={(e) =>
                      setIa02Data({ ...ia02Data, umpanBalikAsesor: e.target.value })
                    }
                    maxLength={2000}
                    placeholder="Berikan umpan balik objektif berdasarkan demonstrasi dan bukti kompetensi Asesi..."
                    className="w-full p-3 bg-gray-50 border border-gray-300 rounded-xl leading-relaxed disabled:opacity-70"
                  />
                </div>
              </div>

              <div>
                <SignaturePad
                  label={`Tanda Tangan Digital Asesor (${ia02Data.asesorName})`}
                  initialValue={ia02Data.tandaTanganAsesor}
                  onChange={(sig) => setIa02Data({ ...ia02Data, tandaTanganAsesor: sig })}
                />
              </div>
            </div>

            {canAuthorOrAssess && (
              <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => handleSaveObservasiAsesor(false)}
                  disabled={isSaving || isLockedTerminalForNonAdmin}
                  className="px-5 py-2.5 rounded-xl border border-gray-300 bg-white hover:bg-gray-50 text-gray-800 font-bold text-xs inline-flex items-center gap-2 disabled:opacity-50"
                >
                  <ClipboardCheck className="w-4 h-4 text-gray-600" />
                  <span>Simpan Progres Observasi</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveObservasiAsesor(true)}
                  disabled={isSaving || isLockedTerminalForNonAdmin}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-sm inline-flex items-center gap-2 disabled:opacity-50"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>{isSaving ? 'Menyimpan...' : 'Simpan & Finalisasi Hasil Observasi'}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Rekapitulasi Tugas Praktik & Observasi FR.IA.02 */}
      {savedList.length > 0 && (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden text-xs">
          <div className="bg-gray-50 px-5 py-3.5 border-b border-gray-200 flex items-center justify-between">
            <h4 className="font-bold text-gray-900">
              Rekap Tugas Praktik Demonstrasi FR.IA.02 Tersimpan
            </h4>
            <span className="text-[11px] text-gray-500">
              {savedList.length} dokumen
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-gray-50 text-[11px] text-gray-600 border-b border-gray-200">
                <tr>
                  <th className="py-2.5 px-4">Asesi</th>
                  <th className="py-2.5 px-4">Tugas &amp; Master MUK</th>
                  <th className="py-2.5 px-4 text-center">Bukti / KUK</th>
                  <th className="py-2.5 px-4">Status &amp; Rekomendasi</th>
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
                        setIa02Data(rec);
                      }}
                      className={`cursor-pointer hover:bg-blue-50/40 transition-colors ${
                        activeDocId === rec.id ? 'bg-blue-50/50' : ''
                      }`}
                    >
                      <td className="py-3 px-4 font-bold text-gray-900">{rec.asesiName}</td>
                      <td className="py-3 px-4">
                        <p className="font-semibold text-gray-800">{rec.judulTugas}</p>
                        <p className="text-[10px] text-gray-500">
                          {rec.kodeMuk || rec.namaSkema}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-center font-mono">
                        <span className="text-blue-700 font-bold">
                          {rec.buktiKompetensiList.length} Bukti
                        </span>
                        {' · '}
                        <span className="text-emerald-700 font-bold">{rec.kompetenCount} K</span>
                        {' / '}
                        <span className="text-rose-700 font-bold">{rec.belumKompetenCount} BK</span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded font-bold text-[10px] border ${statusBadgeStyle(
                              rec.status
                            )}`}
                          >
                            {rec.status}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-bold text-[10px] border ${
                              rec.rekomendasi === 'Kompeten'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : rec.rekomendasi === 'Belum Kompeten'
                                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                                  : 'bg-gray-50 text-gray-600 border-gray-200'
                            }`}
                          >
                            {rec.rekomendasi === 'Kompeten' ? (
                              <CheckCircle2 className="w-3 h-3" />
                            ) : rec.rekomendasi === 'Belum Kompeten' ? (
                              <XCircle className="w-3 h-3" />
                            ) : null}
                            {rec.rekomendasi}
                          </span>
                        </div>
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
                          title="Unduh PDF FR.IA.02"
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

export const FRIA02Form: React.FC<FRIA02FormProps> = (props) => (
  <IA02ErrorBoundary>
    <FRIA02FormContent {...props} />
  </IA02ErrorBoundary>
);
