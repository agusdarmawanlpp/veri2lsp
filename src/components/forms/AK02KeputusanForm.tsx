import React, { Component, ErrorInfo, ReactNode, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, User as FirebaseUser } from 'firebase/auth';
import {
  AlertTriangle,
  Award,
  Calendar,
  CheckCheck,
  CheckCircle2,
  ClipboardCheck,
  Cloud,
  CloudOff,
  Download,
  Eye,
  FileCheck2,
  FolderCheck,
  Lock,
  Printer,
  RefreshCw,
  Save,
  Scale,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  UserCheck,
  X,
  XCircle
} from 'lucide-react';
import { auth, googleAuthProvider } from '../../firebase';
import { INITIAL_ASESOR, INITIAL_SKEMA } from '../../data/mockData';
import {
  AK01Data,
  AK02DecisionData,
  AK02EvidenceSummaryItem,
  AK02UnitDecisionItem,
  AK03FeedbackData,
  APL01Data,
  APL02SubmissionData,
  Asesi,
  Asesor,
  IA01ObservationData,
  IA02TaskData,
  IA03AssessmentData,
  IA05ExamAttempt,
  JadwalUji,
  SkemaSertifikasi,
  User
} from '../../types';
import {
  acknowledgeAK02DecisionAsAsesi,
  buildAk02DocId,
  buildUnitDecisionItemsFromSkema,
  collectActualAsesiEvidence,
  deleteAK02DecisionFromFirestore,
  saveAK02DecisionAsAsesor,
  subscribeAK02Decisions
} from '../../utils/ak02Firestore';
import { exportAk02Pdf } from '../../utils/ak02PdfExport';
import { subscribeAK03Feedbacks } from '../../utils/ak03Firestore';
import { sanitizeSafeId, subscribeIA01Observations } from '../../utils/ia01Firestore';
import { subscribeIA02Tasks } from '../../utils/ia02Firestore';
import { subscribeIA03Assessments } from '../../utils/ia03Firestore';
import { subscribeIA05Attempts } from '../../utils/ia05Firestore';
import {
  subscribeAk01Agreements,
  subscribeApl02Submissions
} from '../../utils/workflowFirestore';
import { SignaturePad } from '../common/SignaturePad';
import { AlertType, SweetAlert } from '../common/SweetAlert';

interface AK02KeputusanFormProps {
  currentUser?: User | null;
  submissions?: APL01Data[];
  apl02Records?: APL02SubmissionData[];
  ak01Records?: AK01Data[];
  skemaList?: SkemaSertifikasi[];
  asesiList?: Asesi[];
  asesorList?: Asesor[];
  jadwalList?: JadwalUji[];
  onUpdateAsesiStatus?: (asesiId: string, status: Asesi['statusAsesmen']) => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

class AK02ErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  declare readonly props: Readonly<{ children: ReactNode }>;
  declare setState: (
    state: ErrorBoundaryState | ((prevState: Readonly<ErrorBoundaryState>) => ErrorBoundaryState)
  ) => void;
  state: ErrorBoundaryState = { hasError: false, errorMessage: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, errorMessage: error.message };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('AK02Keputusan ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="bg-white rounded-2xl border border-rose-200 p-6 space-y-3 text-xs">
          <div className="flex items-center gap-2 text-rose-700 font-bold text-sm">
            <AlertTriangle className="w-5 h-5" />
            <span>Terjadi Kesalahan Sinkronisasi Modul Keputusan Asesmen (FR.AK.02)</span>
          </div>
          <p className="text-gray-600">
            Silakan periksa koneksi atau hak akses database, lalu muat ulang komponen. Detail:{' '}
            {this.state.errorMessage}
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

interface AlertModalState {
  isOpen: boolean;
  type: AlertType;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  onConfirm?: () => void;
}

const AK02_LOCAL_PREFIX = 'lsp_unindra_ak02_v1_';
const AK02_LOCAL_INDEX = 'lsp_unindra_ak02_index_v1';

const loadLocalAk02 = (docId: string): AK02DecisionData | null => {
  try {
    const raw = localStorage.getItem(`${AK02_LOCAL_PREFIX}${docId}`);
    if (!raw) return null;
    return JSON.parse(raw) as AK02DecisionData;
  } catch {
    return null;
  }
};

const loadAllLocalAk02 = (): AK02DecisionData[] => {
  try {
    const rawIdx = localStorage.getItem(AK02_LOCAL_INDEX);
    const ids: string[] = rawIdx ? JSON.parse(rawIdx) : [];
    const results: AK02DecisionData[] = [];
    ids.forEach((id) => {
      const item = loadLocalAk02(id);
      if (item) results.push(item);
    });
    return results;
  } catch {
    return [];
  }
};

const saveLocalAk02 = (data: AK02DecisionData): void => {
  try {
    localStorage.setItem(`${AK02_LOCAL_PREFIX}${data.id}`, JSON.stringify(data));
    const rawIdx = localStorage.getItem(AK02_LOCAL_INDEX);
    const ids: string[] = rawIdx ? JSON.parse(rawIdx) : [];
    if (!ids.includes(data.id)) {
      localStorage.setItem(AK02_LOCAL_INDEX, JSON.stringify([...ids, data.id]));
    }
  } catch {
    // ignore quota errors
  }
};

const removeLocalAk02 = (docId: string): void => {
  try {
    localStorage.removeItem(`${AK02_LOCAL_PREFIX}${docId}`);
    const rawIdx = localStorage.getItem(AK02_LOCAL_INDEX);
    if (rawIdx) {
      const ids = (JSON.parse(rawIdx) as string[]).filter((id) => id !== docId);
      localStorage.setItem(AK02_LOCAL_INDEX, JSON.stringify(ids));
    }
  } catch {
    // ignore storage errors
  }
};

const EVIDENCE_COLUMNS: {
  key: keyof Pick<
    AK02UnitDecisionItem,
    | 'buktiObservasi'
    | 'buktiPortofolio'
    | 'buktiPihakKetiga'
    | 'buktiPertanyaanLisan'
    | 'buktiPertanyaanTertulis'
    | 'buktiProyekKerja'
    | 'buktiLainnya'
  >;
  shortLabel: string;
  fullLabel: string;
}[] = [
  { key: 'buktiObservasi', shortLabel: 'Obs.', fullLabel: 'Observasi Demonstrasi' },
  { key: 'buktiPortofolio', shortLabel: 'Porto.', fullLabel: 'Portofolio' },
  { key: 'buktiPihakKetiga', shortLabel: 'Pihak-3', fullLabel: 'Pernyataan Pihak Ketiga' },
  { key: 'buktiPertanyaanLisan', shortLabel: 'Lisan', fullLabel: 'Pertanyaan Lisan' },
  { key: 'buktiPertanyaanTertulis', shortLabel: 'Tertulis', fullLabel: 'Pertanyaan Tertulis' },
  { key: 'buktiProyekKerja', shortLabel: 'Proyek', fullLabel: 'Proyek Kerja' },
  { key: 'buktiLainnya', shortLabel: 'Lainnya', fullLabel: 'Lainnya' }
];

const AK02KeputusanContent: React.FC<AK02KeputusanFormProps> = ({
  currentUser,
  submissions = [],
  apl02Records = [],
  ak01Records = [],
  skemaList = INITIAL_SKEMA,
  asesiList = [],
  asesorList = INITIAL_ASESOR,
  jadwalList = [],
  onUpdateAsesiStatus
}) => {
  const isAsesiRole = currentUser?.role === 'asesi';
  const isAsesorRole = currentUser?.role === 'asesor';
  const isAdminRole = currentUser?.role === 'admin';
  const isReadOnlyMonitor =
    currentUser?.role === 'pimpinan' || currentUser?.role === 'adminTUK';
  const canAuthorDecision = isAsesorRole || isAdminRole;

  const [activeTab, setActiveTab] = useState<'form' | 'rekap'>(() =>
    canAuthorDecision ? 'form' : 'rekap'
  );

  useEffect(() => {
    if (!canAuthorDecision) {
      setActiveTab('rekap');
    }
  }, [canAuthorDecision]);

  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(() => auth.currentUser);
  const [isConnectingAuth, setIsConnectingAuth] = useState(false);
  const [firestoreError, setFirestoreError] = useState<string>('');
  const [firestoreRecords, setFirestoreRecords] = useState<Record<string, AK02DecisionData>>({});
  const [localTick, setLocalTick] = useState(0);

  // Live evidence states from Firestore modules
  const [liveApl02Records, setLiveApl02Records] = useState<APL02SubmissionData[]>([]);
  const [liveAk01Records, setLiveAk01Records] = useState<AK01Data[]>([]);
  const [ia01Records, setIa01Records] = useState<IA01ObservationData[]>([]);
  const [ia02Records, setIa02Records] = useState<IA02TaskData[]>([]);
  const [ia03Records, setIa03Records] = useState<IA03AssessmentData[]>([]);
  const [ia05Attempts, setIa05Attempts] = useState<IA05ExamAttempt[]>([]);
  const [ak03Records, setAk03Records] = useState<AK03FeedbackData[]>([]);
  const [evidenceRefreshTick, setEvidenceRefreshTick] = useState(0);

  const [isSaving, setIsSaving] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  const [alertState, setAlertState] = useState<AlertModalState>({
    isOpen: false,
    type: 'info',
    title: '',
    message: ''
  });

  const showAlert = (
    type: AlertType,
    title: string,
    message: string,
    opts?: { confirmText?: string; cancelText?: string; onConfirm?: () => void }
  ) => {
    setAlertState({
      isOpen: true,
      type,
      title,
      message,
      confirmText: opts?.confirmText,
      cancelText: opts?.cancelText,
      onConfirm: opts?.onConfirm
    });
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setFirebaseUser(u);
      if (!u) {
        setFirestoreRecords({});
        setIa01Records([]);
        setIa02Records([]);
        setIa03Records([]);
        setIa05Attempts([]);
        setAk03Records([]);
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!firebaseUser) return;
    setFirestoreError('');
    const unsubs = [
      subscribeAK02Decisions(
        firebaseUser.uid,
        firebaseUser.email,
        (list) => {
          const next: Record<string, AK02DecisionData> = {};
          list.forEach((rec) => {
            next[rec.id] = rec;
            saveLocalAk02(rec);
          });
          setFirestoreRecords(next);
        },
        (err) => setFirestoreError(err.message)
      ),
      subscribeApl02Submissions(firebaseUser.uid, firebaseUser.email, setLiveApl02Records),
      subscribeAk01Agreements(firebaseUser.uid, firebaseUser.email, setLiveAk01Records),
      subscribeIA01Observations(firebaseUser.uid, firebaseUser.email, setIa01Records),
      subscribeIA02Tasks(firebaseUser.uid, firebaseUser.email, setIa02Records),
      subscribeIA03Assessments(firebaseUser.uid, firebaseUser.email, setIa03Records),
      subscribeIA05Attempts(firebaseUser.uid, firebaseUser.email, setIa05Attempts),
      subscribeAK03Feedbacks(firebaseUser.uid, firebaseUser.email, setAk03Records)
    ];
    return () => {
      unsubs.forEach((u) => u());
    };
  }, [firebaseUser]);

  const handleConnectGoogle = async () => {
    setIsConnectingAuth(true);
    try {
      await signInWithPopup(auth, googleAuthProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menghubungkan akun Google.';
      showAlert('error', 'Autentikasi Gagal', msg);
    } finally {
      setIsConnectingAuth(false);
    }
  };

  // Merge Firestore + Local records
  const allRecords = useMemo(() => {
    const map = new Map<string, AK02DecisionData>();
    loadAllLocalAk02().forEach((rec) => map.set(rec.id, rec));
    (Object.values(firestoreRecords) as AK02DecisionData[]).forEach((rec) =>
      map.set(rec.id, rec)
    );
    return Array.from(map.values()).sort((a, b) =>
      (b.tanggalKeputusan || b.tanggalAsesmen || '').localeCompare(
        a.tanggalKeputusan || a.tanggalAsesmen || ''
      )
    );
  }, [firestoreRecords, localTick]);

  // Asesi candidates from submissions + asesiList
  const asesiCandidates = useMemo(() => {
    const byId = new Map<
      string,
      { asesiId: string; nama: string; email: string; skemaId: string; namaSkema: string }
    >();
    submissions.forEach((s) => {
      byId.set(s.asesiId, {
        asesiId: s.asesiId,
        nama: s.namaLengkap,
        email: s.email || '',
        skemaId: s.skemaId,
        namaSkema: s.namaSkema
      });
    });
    asesiList.forEach((a) => {
      if (!byId.has(a.id)) {
        byId.set(a.id, {
          asesiId: a.id,
          nama: a.nama,
          email: a.email || '',
          skemaId: a.skemaId,
          namaSkema: a.namaSkema
        });
      }
    });
    return Array.from(byId.values());
  }, [submissions, asesiList]);

  const effectiveSkemaList = useMemo(
    () => (skemaList.length > 0 ? skemaList : INITIAL_SKEMA),
    [skemaList]
  );

  // Form selection state (Asesor/Admin authoring)
  const [selectedAsesiId, setSelectedAsesiId] = useState<string>(
    () => asesiCandidates[0]?.asesiId || ''
  );
  const [selectedSkemaId, setSelectedSkemaId] = useState<string>(
    () => asesiCandidates[0]?.skemaId || effectiveSkemaList[0]?.id || ''
  );
  const [selectedJadwalId, setSelectedJadwalId] = useState<string>(
    () => jadwalList[0]?.id || 'JDW-DEFAULT'
  );

  useEffect(() => {
    if (!selectedAsesiId && asesiCandidates.length > 0) {
      setSelectedAsesiId(asesiCandidates[0].asesiId);
    }
  }, [asesiCandidates, selectedAsesiId]);

  useEffect(() => {
    const cand = asesiCandidates.find((c) => c.asesiId === selectedAsesiId);
    if (cand?.skemaId) {
      setSelectedSkemaId(cand.skemaId);
    } else if (!selectedSkemaId && effectiveSkemaList.length > 0) {
      setSelectedSkemaId(effectiveSkemaList[0].id);
    }
  }, [selectedAsesiId, asesiCandidates, effectiveSkemaList, selectedSkemaId]);

  const activeSkema = useMemo(
    () =>
      effectiveSkemaList.find((s) => s.id === selectedSkemaId) || effectiveSkemaList[0],
    [effectiveSkemaList, selectedSkemaId]
  );

  const activeJadwal = useMemo(
    () =>
      jadwalList.find((j) => j.id === selectedJadwalId) ||
      jadwalList.find(
        (j) =>
          j.namaSkema.toLowerCase() === (activeSkema?.namaSkema || '').toLowerCase() ||
          j.asesiList?.some((a) => a.id === selectedAsesiId)
      ) ||
      jadwalList[0],
    [jadwalList, selectedJadwalId, activeSkema, selectedAsesiId]
  );

  const activeSubmission = useMemo(
    () => submissions.find((s) => s.asesiId === selectedAsesiId),
    [submissions, selectedAsesiId]
  );

  const activeCandidate = useMemo(
    () => asesiCandidates.find((c) => c.asesiId === selectedAsesiId),
    [asesiCandidates, selectedAsesiId]
  );

  const activeDocId = useMemo(
    () =>
      buildAk02DocId(
        selectedAsesiId || 'ASI_DEFAULT',
        activeSkema?.id || selectedSkemaId || 'SKM_DEFAULT',
        activeJadwal?.id || selectedJadwalId || 'JDW_DEFAULT'
      ),
    [selectedAsesiId, activeSkema, selectedSkemaId, activeJadwal, selectedJadwalId]
  );

  const existingRecord = useMemo(
    () => allRecords.find((r) => r.id === activeDocId),
    [allRecords, activeDocId]
  );

  // Live factual evidence summary (read-only informational for Asesor)
  const effectiveApl02Records = apl02Records.length > 0 ? apl02Records : liveApl02Records;
  const effectiveAk01Records = ak01Records.length > 0 ? ak01Records : liveAk01Records;

  const liveEvidenceSummary = useMemo(
    () =>
      collectActualAsesiEvidence({
        asesiId: selectedAsesiId,
        skemaId: activeSkema?.id || selectedSkemaId || '',
        apl01: activeSubmission,
        apl02Records: effectiveApl02Records,
        ak01Records: effectiveAk01Records,
        ia01Records,
        ia02Records,
        ia03Records,
        ia05Attempts,
        ak03Records
      }),
    [
      selectedAsesiId,
      activeSkema,
      selectedSkemaId,
      activeSubmission,
      effectiveApl02Records,
      effectiveAk01Records,
      ia01Records,
      ia02Records,
      ia03Records,
      ia05Attempts,
      ak03Records,
      evidenceRefreshTick
    ]
  );

  // Working form state
  const [unitDecisions, setUnitDecisions] = useState<AK02UnitDecisionItem[]>([]);
  const [keputusan, setKeputusan] =
    useState<AK02DecisionData['keputusan']>('Belum Diputuskan');
  const [catatanPertimbanganAsesor, setCatatanPertimbanganAsesor] = useState('');
  const [tindakLanjut, setTindakLanjut] = useState('');
  const [identifikasiKesenjangan, setIdentifikasiKesenjangan] = useState('');
  const [pernyataanAsesorDisetujui, setPernyataanAsesorDisetujui] = useState(false);
  const [tandaTanganAsesor, setTandaTanganAsesor] = useState('');
  const [tanggalKeputusan, setTanggalKeputusan] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [asesorNameInput, setAsesorNameInput] = useState('');
  const [asesorEmailInput, setAsesorEmailInput] = useState('');
  const [asesorNoRegInput, setAsesorNoRegInput] = useState('');
  const [tukInput, setTukInput] = useState('');

  // Resolve default asesor metadata
  const matchedAsesorMeta = useMemo(() => {
    const namaTarget =
      (isAsesorRole ? currentUser?.name : '') ||
      activeSubmission?.asesorTujuanNama ||
      activeSubmission?.direviewOlehAsesor ||
      activeJadwal?.asesorName ||
      '';
    return (
      asesorList.find(
        (asr) =>
          (currentUser?.asesorId && asr.id === currentUser.asesorId) ||
          (currentUser?.email &&
            asr.email.toLowerCase() === currentUser.email.toLowerCase()) ||
          (namaTarget && asr.nama.toLowerCase() === namaTarget.toLowerCase())
      ) || asesorList[0]
    );
  }, [asesorList, currentUser, activeSubmission, activeJadwal, isAsesorRole]);

  useEffect(() => {
    const today = new Date().toISOString().slice(0, 10);
    if (existingRecord) {
      setUnitDecisions(
        existingRecord.unitDecisions.length > 0
          ? existingRecord.unitDecisions
          : buildUnitDecisionItemsFromSkema(activeSkema)
      );
      setKeputusan(existingRecord.keputusan || 'Belum Diputuskan');
      setCatatanPertimbanganAsesor(existingRecord.catatanPertimbanganAsesor || '');
      setTindakLanjut(existingRecord.tindakLanjut || '');
      setIdentifikasiKesenjangan(existingRecord.identifikasiKesenjangan || '');
      setPernyataanAsesorDisetujui(Boolean(existingRecord.pernyataanAsesorDisetujui));
      setTandaTanganAsesor(existingRecord.tandaTanganAsesor || '');
      setTanggalKeputusan(existingRecord.tanggalKeputusan || today);
      setAsesorNameInput(existingRecord.asesorName || '');
      setAsesorEmailInput(existingRecord.asesorEmail || '');
      setAsesorNoRegInput(existingRecord.asesorNoReg || '');
      setTukInput(existingRecord.tuk || '');
    } else {
      setUnitDecisions(buildUnitDecisionItemsFromSkema(activeSkema));
      setKeputusan('Belum Diputuskan');
      setCatatanPertimbanganAsesor('');
      setTindakLanjut('');
      setIdentifikasiKesenjangan('');
      setPernyataanAsesorDisetujui(false);
      setTandaTanganAsesor('');
      setTanggalKeputusan(today);
      setAsesorNameInput(
        (isAsesorRole ? currentUser?.name : '') ||
          activeSubmission?.asesorTujuanNama ||
          activeJadwal?.asesorName ||
          matchedAsesorMeta?.nama ||
          'Asesor Kompetensi'
      );
      setAsesorEmailInput(
        (isAsesorRole ? currentUser?.email : '') ||
          matchedAsesorMeta?.email ||
          firebaseUser?.email ||
          ''
      );
      setAsesorNoRegInput(
        (isAsesorRole ? currentUser?.npmNidn : '') || matchedAsesorMeta?.noReg || ''
      );
      setTukInput(activeJadwal?.tuk || 'TUK Sewaktu Kampus UNINDRA');
    }
  }, [
    existingRecord,
    activeSkema,
    activeSubmission,
    activeJadwal,
    matchedAsesorMeta,
    isAsesorRole,
    currentUser,
    firebaseUser
  ]);

  const isLockedByAsesiReceipt =
    existingRecord?.status === 'Diterima Asesi' && !isAdminRole;

  const toggleEvidenceFlag = (
    unitId: string,
    field: keyof Pick<
      AK02UnitDecisionItem,
      | 'buktiObservasi'
      | 'buktiPortofolio'
      | 'buktiPihakKetiga'
      | 'buktiPertanyaanLisan'
      | 'buktiPertanyaanTertulis'
      | 'buktiProyekKerja'
      | 'buktiLainnya'
    >
  ) => {
    if (!canAuthorDecision || isLockedByAsesiReceipt) return;
    setUnitDecisions((prev) =>
      prev.map((u) => (u.unitId === unitId ? { ...u, [field]: !u[field] } : u))
    );
  };

  const setUnitKeputusan = (unitId: string, val: 'K' | 'BK' | '') => {
    if (!canAuthorDecision || isLockedByAsesiReceipt) return;
    setUnitDecisions((prev) =>
      prev.map((u) => (u.unitId === unitId ? { ...u, keputusanUnit: val } : u))
    );
  };

  const setUnitCatatan = (unitId: string, text: string) => {
    if (!canAuthorDecision || isLockedByAsesiReceipt) return;
    setUnitDecisions((prev) =>
      prev.map((u) => (u.unitId === unitId ? { ...u, catatanUnit: text } : u))
    );
  };

  const buildPayload = (
    targetStatus: 'Draft' | 'Ditetapkan Asesor'
  ): AK02DecisionData => {
    const today = new Date().toISOString().slice(0, 10);
    const effectiveAsesorName =
      asesorNameInput.trim() || currentUser?.name || 'Asesor Kompetensi';
    const effectiveAsesorEmail =
      asesorEmailInput.trim() ||
      matchedAsesorMeta?.email ||
      currentUser?.email ||
      firebaseUser?.email ||
      '';
    return {
      id: activeDocId,
      asesiId: sanitizeSafeId(selectedAsesiId, 'ASI_DEFAULT'),
      asesiUid: existingRecord?.asesiUid || '',
      asesiEmail: activeCandidate?.email || existingRecord?.asesiEmail || '',
      asesiName: activeCandidate?.nama || existingRecord?.asesiName || 'Asesi',
      asesorId: matchedAsesorMeta?.id || currentUser?.asesorId || '',
      asesorUid: existingRecord?.asesorUid || firebaseUser?.uid || currentUser?.id || 'ASR_LOCAL',
      asesorEmail: effectiveAsesorEmail,
      asesorName: effectiveAsesorName,
      asesorNoReg: asesorNoRegInput.trim() || matchedAsesorMeta?.noReg || '',
      skemaId: sanitizeSafeId(activeSkema?.id || selectedSkemaId, 'SKM_DEFAULT'),
      kodeSkema: activeSkema?.kodeSkema || '',
      namaSkema: activeSkema?.namaSkema || activeCandidate?.namaSkema || 'Skema Sertifikasi',
      jadwalId: sanitizeSafeId(activeJadwal?.id || selectedJadwalId, 'JDW_DEFAULT'),
      kodeJadwal: activeJadwal?.kodeJadwal || '',
      namaJadwal: activeJadwal?.namaKegiatan || '',
      tuk: tukInput.trim() || activeJadwal?.tuk || '',
      tanggalAsesmen: activeJadwal?.tanggalUji || today,
      tanggalKeputusan: tanggalKeputusan || today,
      unitDecisions,
      buktiRingkasan: liveEvidenceSummary,
      keputusan,
      catatanPertimbanganAsesor: catatanPertimbanganAsesor.trim(),
      tindakLanjut: tindakLanjut.trim(),
      identifikasiKesenjangan: identifikasiKesenjangan.trim(),
      pernyataanAsesorDisetujui,
      tandaTanganAsesor,
      tanggalTandaTanganAsesor: tandaTanganAsesor
        ? existingRecord?.tanggalTandaTanganAsesor || today
        : '',
      umpanBalikAsesi: existingRecord?.umpanBalikAsesi || '',
      pernyataanAsesiDiterima: existingRecord?.pernyataanAsesiDiterima || false,
      tandaTanganAsesi: existingRecord?.tandaTanganAsesi || '',
      tanggalTandaTanganAsesi: existingRecord?.tanggalTandaTanganAsesi || '',
      status: targetStatus,
      updatedAtLocal: new Date().toISOString()
    };
  };

  const handleSaveDecision = async (targetStatus: 'Draft' | 'Ditetapkan Asesor') => {
    if (!canAuthorDecision) return;
    if (!selectedAsesiId || !activeSkema) {
      showAlert('warning', 'Data Belum Dipilih', 'Pilih Asesi dan Skema Sertifikasi terlebih dahulu.');
      return;
    }

    if (targetStatus === 'Ditetapkan Asesor') {
      if (keputusan === 'Belum Diputuskan') {
        showAlert(
          'warning',
          'Keputusan Belum Dipilih',
          'Asesor wajib menetapkan Keputusan Akhir (Kompeten atau Belum Kompeten) secara langsung berdasarkan bukti asesmen.'
        );
        return;
      }
      const unassessedUnits = unitDecisions.filter((u) => !u.keputusanUnit);
      if (unassessedUnits.length > 0) {
        showAlert(
          'warning',
          'Penilaian Unit Belum Lengkap',
          `Masih terdapat ${unassessedUnits.length} unit kompetensi yang belum ditetapkan K/BK oleh Asesor.`
        );
        return;
      }
      if (!catatanPertimbanganAsesor.trim()) {
        showAlert(
          'warning',
          'Pertimbangan Profesional Wajib Diisi',
          'Tuliskan ringkasan pertimbangan profesional Asesor terhadap bukti asesmen sebelum menetapkan keputusan.'
        );
        return;
      }
      if (!pernyataanAsesorDisetujui) {
        showAlert(
          'warning',
          'Pernyataan Asesor Belum Dicentang',
          'Centang pernyataan bahwa keputusan ditetapkan berdasarkan bukti yang Valid, Asli, Terkini, dan Memadai (VATM).'
        );
        return;
      }
      if (!tandaTanganAsesor) {
        showAlert(
          'warning',
          'Tanda Tangan Asesor Diperlukan',
          'Mohon bubuhkan tanda tangan digital Asesor pada panel tanda tangan sebelum menetapkan keputusan resmi.'
        );
        return;
      }
    }

    const payload = buildPayload(targetStatus);
    setIsSaving(true);
    try {
      let saved = payload;
      if (firebaseUser) {
        const existsInFs = Boolean(firestoreRecords[payload.id]);
        saved = await saveAK02DecisionAsAsesor({
          data: payload,
          authUid: firebaseUser.uid,
          existsInFirestore: existsInFs
        });
      }
      saveLocalAk02(saved);
      setLocalTick((t) => t + 1);

      if (targetStatus === 'Ditetapkan Asesor' && onUpdateAsesiStatus) {
        onUpdateAsesiStatus(
          saved.asesiId,
          saved.keputusan === 'Kompeten' ? 'Kompeten (K)' : 'Belum Kompeten (BK)'
        );
      }

      showAlert(
        'success',
        targetStatus === 'Ditetapkan Asesor'
          ? 'Keputusan Asesmen Ditetapkan'
          : 'Draft Keputusan Disimpan',
        targetStatus === 'Ditetapkan Asesor'
          ? `Keputusan "${saved.keputusan}" untuk ${saved.asesiName} berhasil ditetapkan dan diterbitkan ke Asesi.`
          : 'Draft rekaman FR.AK.02 berhasil disimpan.'
      );
    } catch (err) {
      saveLocalAk02(payload);
      setLocalTick((t) => t + 1);
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan ke Firestore.';
      showAlert(
        'warning',
        'Tersimpan Lokal (Sinkronisasi Cloud Tertunda)',
        `Data disimpan ke penyimpanan lokal browser. Detail: ${msg}`
      );
    } finally {
      setIsSaving(false);
    }
  };

  // Review / Rekap & Asesi Acknowledgment states
  const [searchQuery, setSearchQuery] = useState('');
  const [filterKeputusan, setFilterKeputusan] = useState<string>('Semua');
  const [filterStatus, setFilterStatus] = useState<string>('Semua');
  const [filterSkema, setFilterSkema] = useState<string>('Semua');

  const [detailModalRecord, setDetailModalRecord] = useState<AK02DecisionData | null>(null);
  const [asesiAckFeedback, setAsesiAckFeedback] = useState('');
  const [asesiAckChecked, setAsesiAckChecked] = useState(false);
  const [asesiAckSig, setAsesiAckSig] = useState('');

  useEffect(() => {
    if (detailModalRecord) {
      setAsesiAckFeedback(detailModalRecord.umpanBalikAsesi || '');
      setAsesiAckChecked(Boolean(detailModalRecord.pernyataanAsesiDiterima));
      setAsesiAckSig(detailModalRecord.tandaTanganAsesi || '');
    }
  }, [detailModalRecord]);

  const roleScopedRecords = useMemo(() => {
    if (isAsesiRole) {
      const userEmail = (currentUser?.email || firebaseUser?.email || '').toLowerCase();
      return allRecords.filter((rec) => {
        if (rec.status === 'Draft') return false;
        const matchId = currentUser?.asesiId && rec.asesiId === currentUser.asesiId;
        const matchEmail = userEmail && rec.asesiEmail.toLowerCase() === userEmail;
        const matchUid = firebaseUser?.uid && rec.asesiUid === firebaseUser.uid;
        return Boolean(matchId || matchEmail || matchUid);
      });
    }
    return allRecords;
  }, [allRecords, isAsesiRole, currentUser, firebaseUser]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return roleScopedRecords.filter((rec) => {
      if (filterKeputusan !== 'Semua' && rec.keputusan !== filterKeputusan) return false;
      if (filterStatus !== 'Semua' && rec.status !== filterStatus) return false;
      if (filterSkema !== 'Semua' && rec.skemaId !== filterSkema) return false;
      if (!q) return true;
      return (
        rec.asesiName.toLowerCase().includes(q) ||
        rec.namaSkema.toLowerCase().includes(q) ||
        rec.asesorName.toLowerCase().includes(q) ||
        (rec.kodeJadwal || '').toLowerCase().includes(q)
      );
    });
  }, [roleScopedRecords, searchQuery, filterKeputusan, filterStatus, filterSkema]);

  const kpiStats = useMemo(() => {
    const total = roleScopedRecords.length;
    const kompeten = roleScopedRecords.filter((r) => r.keputusan === 'Kompeten').length;
    const belumKompeten = roleScopedRecords.filter(
      (r) => r.keputusan === 'Belum Kompeten'
    ).length;
    const diterimaAsesi = roleScopedRecords.filter(
      (r) => r.status === 'Diterima Asesi'
    ).length;
    return { total, kompeten, belumKompeten, diterimaAsesi };
  }, [roleScopedRecords]);

  const handleAsesiAcknowledge = async () => {
    if (!detailModalRecord) return;
    if (!asesiAckChecked) {
      showAlert(
        'warning',
        'Konfirmasi Belum Dicentang',
        'Mohon centang pernyataan penerimaan keputusan asesmen dan pemahaman hak banding.'
      );
      return;
    }
    if (!asesiAckSig) {
      showAlert(
        'warning',
        'Tanda Tangan Diperlukan',
        'Mohon bubuhkan tanda tangan digital Asesi sebagai bukti penerimaan keputusan asesmen.'
      );
      return;
    }

    const today = new Date().toISOString().slice(0, 10);
    const updatedLocal: AK02DecisionData = {
      ...detailModalRecord,
      asesiUid: firebaseUser?.uid || detailModalRecord.asesiUid || currentUser?.id || 'ASI_LOCAL',
      umpanBalikAsesi: asesiAckFeedback.trim(),
      pernyataanAsesiDiterima: true,
      tandaTanganAsesi: asesiAckSig,
      tanggalTandaTanganAsesi: today,
      status: 'Diterima Asesi',
      updatedAtLocal: new Date().toISOString()
    };

    setIsSaving(true);
    try {
      let saved = updatedLocal;
      if (firebaseUser && firestoreRecords[detailModalRecord.id]) {
        saved = await acknowledgeAK02DecisionAsAsesi({
          data: updatedLocal,
          authUid: firebaseUser.uid
        });
      }
      saveLocalAk02(saved);
      setLocalTick((t) => t + 1);
      setDetailModalRecord(saved);
      showAlert(
        'success',
        'Keputusan Asesmen Diterima',
        'Tanda tangan penerimaan keputusan FR.AK.02 Anda telah berhasil direkam.'
      );
    } catch (err) {
      saveLocalAk02(updatedLocal);
      setLocalTick((t) => t + 1);
      setDetailModalRecord(updatedLocal);
      const msg = err instanceof Error ? err.message : 'Gagal menyinkronkan ke Firestore.';
      showAlert(
        'warning',
        'Tersimpan Lokal',
        `Konfirmasi tersimpan secara lokal. Detail sinkronisasi: ${msg}`
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteDraft = (rec: AK02DecisionData) => {
    if (!canAuthorDecision) return;
    if (rec.status !== 'Draft' && !isAdminRole) {
      showAlert(
        'warning',
        'Tidak Dapat Dihapus',
        'Hanya dokumen berstatus Draft yang dapat dihapus oleh Asesor.'
      );
      return;
    }
    showAlert(
      'confirm',
      'Hapus Rekaman Keputusan?',
      `Yakin ingin menghapus rekaman FR.AK.02 untuk ${rec.asesiName}?`,
      {
        confirmText: 'Ya, Hapus',
        cancelText: 'Batal',
        onConfirm: async () => {
          try {
            if (firebaseUser && firestoreRecords[rec.id]) {
              await deleteAK02DecisionFromFirestore(rec.id);
            }
            removeLocalAk02(rec.id);
            setLocalTick((t) => t + 1);
            if (detailModalRecord?.id === rec.id) setDetailModalRecord(null);
            showAlert('success', 'Terhapus', 'Rekaman keputusan berhasil dihapus.');
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Gagal menghapus dari Firestore.';
            showAlert('error', 'Gagal Menghapus', msg);
          }
        }
      }
    );
  };

  const handleExportPdf = async (recordsToExport: AK02DecisionData[]) => {
    if (recordsToExport.length === 0) {
      showAlert('info', 'Data Kosong', 'Belum ada dokumen keputusan asesmen untuk diekspor.');
      return;
    }
    setIsExportingPdf(true);
    try {
      const filename = await exportAk02Pdf(recordsToExport);
      showAlert('success', 'PDF Berhasil Diekspor', `Berkas ${filename} telah diunduh.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mengekspor PDF FR.AK.02.';
      showAlert('error', 'Gagal Ekspor PDF', msg);
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleEditInForm = (rec: AK02DecisionData) => {
    if (!canAuthorDecision) return;
    setSelectedAsesiId(rec.asesiId);
    setSelectedSkemaId(rec.skemaId);
    setSelectedJadwalId(rec.jadwalId);
    setDetailModalRecord(null);
    setActiveTab('form');
  };

  const renderKeputusanBadge = (k: AK02DecisionData['keputusan']) => {
    if (k === 'Kompeten') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 font-extrabold text-[11px]">
          <CheckCircle2 className="w-3.5 h-3.5" /> Kompeten (K)
        </span>
      );
    }
    if (k === 'Belum Kompeten') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 font-extrabold text-[11px]">
          <XCircle className="w-3.5 h-3.5" /> Belum Kompeten (BK)
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 text-amber-700 border border-amber-200 font-bold text-[11px]">
        Belum Diputuskan
      </span>
    );
  };

  const renderStatusBadge = (s: AK02DecisionData['status']) => {
    if (s === 'Diterima Asesi') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200 font-bold text-[10px]">
          <CheckCheck className="w-3 h-3" /> Diterima Asesi
        </span>
      );
    }
    if (s === 'Ditetapkan Asesor') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200 font-bold text-[10px]">
          <ShieldCheck className="w-3 h-3" /> Ditetapkan Asesor
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-200 font-bold text-[10px]">
        Draft
      </span>
    );
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Header Banner */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-extrabold text-indigo-700 bg-indigo-50 px-2.5 py-0.5 rounded-lg border border-indigo-200">
              FR.AK.02 • KEPUTUSAN ASESMEN (K / BK)
            </span>
            {firebaseUser ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-lg border border-emerald-200">
                <Cloud className="w-3.5 h-3.5" /> Cloud Sync Aktif ({firebaseUser.email})
              </span>
            ) : (
              <button
                type="button"
                onClick={handleConnectGoogle}
                disabled={isConnectingAuth}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 bg-amber-50 hover:bg-amber-100 px-2.5 py-0.5 rounded-lg border border-amber-200 transition-colors"
              >
                <CloudOff className="w-3.5 h-3.5" />{' '}
                {isConnectingAuth ? 'Menghubungkan...' : 'Mode Lokal • Hubungkan Google Sync'}
              </button>
            )}
          </div>
          <h2 className="text-xl font-extrabold text-gray-900">
            Rekaman Asesmen Kompetensi &amp; Penetapan Keputusan (K/BK)
          </h2>
          <p className="text-xs text-gray-500 max-w-3xl">
            Penetapan status Kompeten (K) atau Belum Kompeten (BK) dilakukan secara langsung oleh
            Asesor berdasarkan pertimbangan profesional atas bukti asesmen yang terkumpul (bukan
            perhitungan otomatis sistem).
          </p>
        </div>

        {/* Navigation / Action Buttons */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canAuthorDecision && (
            <div className="inline-flex bg-slate-100 p-1 rounded-xl border border-gray-200">
              <button
                type="button"
                onClick={() => setActiveTab('form')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  activeTab === 'form'
                    ? 'bg-white text-[#0D6EFD] shadow-sm'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                Penetapan Asesor
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('rekap')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  activeTab === 'rekap'
                    ? 'bg-white text-[#0D6EFD] shadow-sm'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                Rekapitulasi ({roleScopedRecords.length})
              </button>
            </div>
          )}

          <button
            type="button"
            disabled={isExportingPdf || filteredRecords.length === 0}
            onClick={() => handleExportPdf(filteredRecords)}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors"
          >
            <Printer className="w-4 h-4" />
            {isExportingPdf ? 'Mengekspor...' : 'Cetak Rekap FR.AK.02'}
          </button>
        </div>
      </div>

      {firestoreError && (
        <div className="bg-amber-50 border border-amber-200 text-amber-800 rounded-xl p-3 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
          <span>
            Sinkronisasi Firestore mengalami kendala izin/koneksi ({firestoreError}). Perubahan
            tetap aman tersimpan lokal.
          </span>
        </div>
      )}

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-sm space-y-1">
          <p className="text-[11px] font-semibold text-gray-500">Total Rekaman Keputusan</p>
          <p className="text-2xl font-extrabold text-gray-900">{kpiStats.total}</p>
          <span className="inline-block text-[10px] font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded">
            FR.AK.02 Tercatat
          </span>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-sm space-y-1">
          <p className="text-[11px] font-semibold text-emerald-700">Keputusan Kompeten (K)</p>
          <p className="text-2xl font-extrabold text-emerald-600">{kpiStats.kompeten}</p>
          <span className="inline-block text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
            Layak Sertifikasi
          </span>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-sm space-y-1">
          <p className="text-[11px] font-semibold text-rose-700">Belum Kompeten (BK)</p>
          <p className="text-2xl font-extrabold text-rose-600">{kpiStats.belumKompeten}</p>
          <span className="inline-block text-[10px] font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded">
            Perlu Tindak Lanjut
          </span>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-sm space-y-1">
          <p className="text-[11px] font-semibold text-indigo-700">Dikonfirmasi Asesi</p>
          <p className="text-2xl font-extrabold text-indigo-600">{kpiStats.diterimaAsesi}</p>
          <span className="inline-block text-[10px] font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded">
            Ditandatangani Asesi
          </span>
        </div>
      </div>

      {/* TAB 1: ASESOR / ADMIN AUTHORING FORM */}
      {canAuthorDecision && activeTab === 'form' && (
        <div className="space-y-6">
          {/* BNSP Advisory Banner */}
          <div className="bg-indigo-50/80 border border-indigo-200 rounded-2xl p-4 flex items-start gap-3 text-xs text-indigo-950">
            <Scale className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-extrabold">
                Prinsip Otoritas Asesor: Keputusan Kompetensi Tidak Dihitung Otomatis
              </p>
              <p className="text-indigo-800 leading-relaxed">
                Panel bukti di bawah ini hanya menampilkan ringkasan faktual dari instrumen
                APL-01, APL-02, FR.AK.01, dan perangkat asesmen FR.IA.01–05. Penetapan status{' '}
                <strong>Kompeten (K)</strong> atau <strong>Belum Kompeten (BK)</strong> per unit
                maupun keputusan akhir tetap harus ditetapkan secara sadar oleh Asesor.
              </p>
            </div>
          </div>

          {isLockedByAsesiReceipt && (
            <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4 flex items-center justify-between gap-3 text-xs text-blue-900">
              <div className="flex items-center gap-2.5">
                <Lock className="w-4 h-4 text-blue-600 shrink-0" />
                <span>
                  Dokumen ini sudah berstatus <strong>Diterima Asesi</strong> dan ditandatangani
                  oleh Asesi pada {existingRecord?.tanggalTandaTanganAsesi || '-'}. Perubahan oleh
                  Asesor dikunci demi integritas rekaman.
                </span>
              </div>
              <button
                type="button"
                onClick={() => existingRecord && handleExportPdf([existingRecord])}
                className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-bold shrink-0"
              >
                Unduh PDF
              </button>
            </div>
          )}

          {/* Selection & Metadata Card */}
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-100 pb-3">
              <div className="flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-[#0D6EFD]" />
                <h3 className="font-bold text-sm text-gray-900">
                  1. Identitas Asesi, Skema &amp; Jadwal Uji Kompetensi
                </h3>
              </div>
              {existingRecord && (
                <div className="flex items-center gap-2">
                  {renderStatusBadge(existingRecord.status)}
                  {renderKeputusanBadge(existingRecord.keputusan)}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
              <div>
                <label className="block font-bold text-gray-700 mb-1">Pilih Asesi</label>
                <select
                  value={selectedAsesiId}
                  onChange={(e) => setSelectedAsesiId(e.target.value)}
                  className="w-full p-2.5 bg-gray-50 border border-gray-300 rounded-xl font-semibold focus:bg-white focus:border-[#0D6EFD] focus:outline-none"
                >
                  {asesiCandidates.length === 0 && (
                    <option value="">Belum ada data asesi</option>
                  )}
                  {asesiCandidates.map((c) => (
                    <option key={c.asesiId} value={c.asesiId}>
                      {c.nama} ({c.asesiId})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">Skema Sertifikasi</label>
                <select
                  value={activeSkema?.id || selectedSkemaId}
                  onChange={(e) => setSelectedSkemaId(e.target.value)}
                  disabled={Boolean(existingRecord && isLockedByAsesiReceipt)}
                  className="w-full p-2.5 bg-gray-50 border border-gray-300 rounded-xl font-semibold focus:bg-white focus:border-[#0D6EFD] focus:outline-none"
                >
                  {effectiveSkemaList.map((s) => (
                    <option key={s.id} value={s.id}>
                      [{s.kodeSkema}] {s.namaSkema}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">Jadwal Uji Kompetensi</label>
                <select
                  value={activeJadwal?.id || selectedJadwalId}
                  onChange={(e) => setSelectedJadwalId(e.target.value)}
                  disabled={Boolean(existingRecord && isLockedByAsesiReceipt)}
                  className="w-full p-2.5 bg-gray-50 border border-gray-300 rounded-xl font-semibold focus:bg-white focus:border-[#0D6EFD] focus:outline-none"
                >
                  {jadwalList.length === 0 && (
                    <option value="JDW-DEFAULT">Jadwal Default</option>
                  )}
                  {jadwalList.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.kodeJadwal} — {j.tanggalUji} ({j.tuk})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">Nama Asesor Penguji</label>
                <input
                  type="text"
                  value={asesorNameInput}
                  onChange={(e) => setAsesorNameInput(e.target.value)}
                  disabled={isLockedByAsesiReceipt}
                  className="w-full p-2.5 bg-gray-50 border border-gray-300 rounded-xl focus:bg-white focus:border-[#0D6EFD] focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">No. Registrasi MET Asesor</label>
                <input
                  type="text"
                  value={asesorNoRegInput}
                  onChange={(e) => setAsesorNoRegInput(e.target.value)}
                  disabled={isLockedByAsesiReceipt}
                  placeholder="MET.000.xxxxxx"
                  className="w-full p-2.5 bg-gray-50 border border-gray-300 rounded-xl focus:bg-white focus:border-[#0D6EFD] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Tanggal Keputusan</label>
                  <input
                    type="date"
                    value={tanggalKeputusan}
                    onChange={(e) => setTanggalKeputusan(e.target.value)}
                    disabled={isLockedByAsesiReceipt}
                    className="w-full p-2.5 bg-gray-50 border border-gray-300 rounded-xl focus:bg-white focus:border-[#0D6EFD] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">TUK</label>
                  <input
                    type="text"
                    value={tukInput}
                    onChange={(e) => setTukInput(e.target.value)}
                    disabled={isLockedByAsesiReceipt}
                    className="w-full p-2.5 bg-gray-50 border border-gray-300 rounded-xl focus:bg-white focus:border-[#0D6EFD] focus:outline-none"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Panel Bukti Asesmen Aktual */}
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-100 pb-3">
              <div className="flex items-center gap-2">
                <FolderCheck className="w-4 h-4 text-emerald-600" />
                <h3 className="font-bold text-sm text-gray-900">
                  2. Ringkasan Bukti Asesmen Aktual Terkumpul (Referensi Pertimbangan Asesor)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEvidenceRefreshTick((t) => t + 1)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-gray-700 text-xs font-bold transition-colors self-start"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Segarkan Bukti
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
              {liveEvidenceSummary.map((ev) => {
                const isMissing =
                  ev.status.includes('Belum') || ev.status === 'Pending';
                return (
                  <div
                    key={ev.sumber}
                    className={`p-3.5 rounded-xl border text-xs space-y-1.5 ${
                      isMissing
                        ? 'bg-slate-50/70 border-gray-200'
                        : 'bg-emerald-50/40 border-emerald-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-extrabold text-gray-900">{ev.sumber}</span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                          isMissing
                            ? 'bg-gray-200/80 text-gray-700'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {ev.status}
                      </span>
                    </div>
                    <p className="text-[11px] text-gray-600 leading-snug">{ev.ringkasan}</p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Unit Kompetensi & Bukti Matrix */}
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5 sm:p-6 space-y-4">
            <div className="border-b border-gray-100 pb-3 space-y-1">
              <div className="flex items-center gap-2">
                <ClipboardCheck className="w-4 h-4 text-[#0D6EFD]" />
                <h3 className="font-bold text-sm text-gray-900">
                  3. Pencatatan Bukti Relevan &amp; Penetapan Keputusan Per Unit Kompetensi
                </h3>
              </div>
              <p className="text-[11px] text-gray-500">
                Centang jenis bukti yang mendukung pencapaian setiap unit kompetensi, kemudian pilih
                secara manual keputusan <strong>K</strong> (Kompeten) atau <strong>BK</strong>{' '}
                (Belum Kompeten) untuk masing-masing unit.
              </p>
            </div>

            {unitDecisions.length === 0 ? (
              <div className="p-6 text-center text-xs text-gray-500 bg-gray-50 rounded-xl border border-dashed border-gray-300">
                Skema ini belum memiliki Unit Kompetensi. Tambahkan unit di menu Master Skema
                Kompetensi.
              </div>
            ) : (
              <>
                {/* Desktop Table */}
                <div className="hidden lg:block overflow-x-auto border border-gray-200 rounded-xl">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-gray-200 text-[11px] font-bold text-gray-700">
                        <th className="py-3 px-3 w-10 text-center">No</th>
                        <th className="py-3 px-3 min-w-[240px]">Unit Kompetensi</th>
                        {EVIDENCE_COLUMNS.map((col) => (
                          <th
                            key={col.key}
                            className="py-3 px-2 text-center w-16"
                            title={col.fullLabel}
                          >
                            {col.shortLabel}
                          </th>
                        ))}
                        <th className="py-3 px-3 text-center w-36">Keputusan Unit</th>
                        <th className="py-3 px-3 min-w-[160px]">Catatan Unit</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {unitDecisions.map((unit, idx) => (
                        <tr key={unit.unitId} className="hover:bg-blue-50/20">
                          <td className="py-3 px-3 text-center font-bold text-gray-500">
                            {idx + 1}
                          </td>
                          <td className="py-3 px-3">
                            <p className="font-bold text-gray-900">{unit.kodeUnit}</p>
                            <p className="text-[11px] text-gray-600">{unit.judulUnit}</p>
                          </td>
                          {EVIDENCE_COLUMNS.map((col) => (
                            <td key={col.key} className="py-3 px-2 text-center">
                              <input
                                type="checkbox"
                                checked={Boolean(unit[col.key])}
                                disabled={isLockedByAsesiReceipt}
                                onChange={() => toggleEvidenceFlag(unit.unitId, col.key)}
                                aria-label={`${col.fullLabel} untuk ${unit.kodeUnit}`}
                                className="w-4 h-4 accent-[#0D6EFD] cursor-pointer rounded"
                              />
                            </td>
                          ))}
                          <td className="py-3 px-3">
                            <div className="flex items-center justify-center gap-1">
                              <button
                                type="button"
                                disabled={isLockedByAsesiReceipt}
                                onClick={() =>
                                  setUnitKeputusan(
                                    unit.unitId,
                                    unit.keputusanUnit === 'K' ? '' : 'K'
                                  )
                                }
                                className={`px-2.5 py-1 rounded-lg font-extrabold text-[11px] border transition-colors ${
                                  unit.keputusanUnit === 'K'
                                    ? 'bg-emerald-600 text-white border-emerald-600'
                                    : 'bg-white text-gray-600 border-gray-300 hover:border-emerald-400'
                                }`}
                              >
                                K
                              </button>
                              <button
                                type="button"
                                disabled={isLockedByAsesiReceipt}
                                onClick={() =>
                                  setUnitKeputusan(
                                    unit.unitId,
                                    unit.keputusanUnit === 'BK' ? '' : 'BK'
                                  )
                                }
                                className={`px-2.5 py-1 rounded-lg font-extrabold text-[11px] border transition-colors ${
                                  unit.keputusanUnit === 'BK'
                                    ? 'bg-rose-600 text-white border-rose-600'
                                    : 'bg-white text-gray-600 border-gray-300 hover:border-rose-400'
                                }`}
                              >
                                BK
                              </button>
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <input
                              type="text"
                              value={unit.catatanUnit || ''}
                              disabled={isLockedByAsesiReceipt}
                              onChange={(e) => setUnitCatatan(unit.unitId, e.target.value)}
                              placeholder="Catatan bukti..."
                              className="w-full px-2.5 py-1.5 bg-gray-50 border border-gray-200 rounded-lg text-[11px] focus:bg-white focus:border-[#0D6EFD] focus:outline-none"
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Cards */}
                <div className="lg:hidden space-y-3">
                  {unitDecisions.map((unit, idx) => (
                    <div
                      key={unit.unitId}
                      className="p-4 rounded-xl border border-gray-200 bg-slate-50/60 space-y-3 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="text-[10px] font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded">
                            Unit {idx + 1} • {unit.kodeUnit}
                          </span>
                          <p className="font-bold text-gray-900 mt-1">{unit.judulUnit}</p>
                        </div>
                        <div className="flex gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={isLockedByAsesiReceipt}
                            onClick={() =>
                              setUnitKeputusan(
                                unit.unitId,
                                unit.keputusanUnit === 'K' ? '' : 'K'
                              )
                            }
                            className={`px-2.5 py-1 rounded-lg font-extrabold text-[11px] border ${
                              unit.keputusanUnit === 'K'
                                ? 'bg-emerald-600 text-white border-emerald-600'
                                : 'bg-white text-gray-600 border-gray-300'
                            }`}
                          >
                            K
                          </button>
                          <button
                            type="button"
                            disabled={isLockedByAsesiReceipt}
                            onClick={() =>
                              setUnitKeputusan(
                                unit.unitId,
                                unit.keputusanUnit === 'BK' ? '' : 'BK'
                              )
                            }
                            className={`px-2.5 py-1 rounded-lg font-extrabold text-[11px] border ${
                              unit.keputusanUnit === 'BK'
                                ? 'bg-rose-600 text-white border-rose-600'
                                : 'bg-white text-gray-600 border-gray-300'
                            }`}
                          >
                            BK
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {EVIDENCE_COLUMNS.map((col) => (
                          <label
                            key={col.key}
                            className="flex items-center gap-1.5 bg-white px-2.5 py-1.5 rounded-lg border border-gray-200 text-[11px]"
                          >
                            <input
                              type="checkbox"
                              checked={Boolean(unit[col.key])}
                              disabled={isLockedByAsesiReceipt}
                              onChange={() => toggleEvidenceFlag(unit.unitId, col.key)}
                              className="accent-[#0D6EFD]"
                            />
                            <span>{col.fullLabel}</span>
                          </label>
                        ))}
                      </div>

                      <input
                        type="text"
                        value={unit.catatanUnit || ''}
                        disabled={isLockedByAsesiReceipt}
                        onChange={(e) => setUnitCatatan(unit.unitId, e.target.value)}
                        placeholder="Catatan bukti unit kompetensi..."
                        className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs"
                      />
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* Keputusan Akhir Asesor & Tanda Tangan */}
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5 sm:p-6 space-y-5">
            <div className="flex items-center gap-2 border-b border-gray-100 pb-3">
              <Award className="w-4 h-4 text-amber-600" />
              <h3 className="font-bold text-sm text-gray-900">
                4. Keputusan Akhir Asesmen &amp; Pengesahan Asesor
              </h3>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-bold text-gray-700">
                Keputusan Kompetensi Akhir (Ditetapkan Langsung oleh Asesor)
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <button
                  type="button"
                  disabled={isLockedByAsesiReceipt}
                  onClick={() => setKeputusan('Kompeten')}
                  className={`p-4 rounded-xl border-2 text-left transition-all flex items-center gap-3 ${
                    keputusan === 'Kompeten'
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-900 shadow-sm'
                      : 'border-gray-200 bg-white hover:border-emerald-300 text-gray-700'
                  }`}
                >
                  <CheckCircle2
                    className={`w-6 h-6 shrink-0 ${
                      keputusan === 'Kompeten' ? 'text-emerald-600' : 'text-gray-400'
                    }`}
                  />
                  <div>
                    <p className="font-extrabold text-sm">KOMPETEN (K)</p>
                    <p className="text-[11px] opacity-80">
                      Seluruh bukti memenuhi persyaratan kompetensi
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={isLockedByAsesiReceipt}
                  onClick={() => setKeputusan('Belum Kompeten')}
                  className={`p-4 rounded-xl border-2 text-left transition-all flex items-center gap-3 ${
                    keputusan === 'Belum Kompeten'
                      ? 'border-rose-600 bg-rose-50 text-rose-900 shadow-sm'
                      : 'border-gray-200 bg-white hover:border-rose-300 text-gray-700'
                  }`}
                >
                  <XCircle
                    className={`w-6 h-6 shrink-0 ${
                      keputusan === 'Belum Kompeten' ? 'text-rose-600' : 'text-gray-400'
                    }`}
                  />
                  <div>
                    <p className="font-extrabold text-sm">BELUM KOMPETEN (BK)</p>
                    <p className="text-[11px] opacity-80">
                      Terdapat kesenjangan bukti / perlu asesmen ulang
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={isLockedByAsesiReceipt}
                  onClick={() => setKeputusan('Belum Diputuskan')}
                  className={`p-4 rounded-xl border-2 text-left transition-all flex items-center gap-3 ${
                    keputusan === 'Belum Diputuskan'
                      ? 'border-amber-500 bg-amber-50 text-amber-900 shadow-sm'
                      : 'border-gray-200 bg-white hover:border-amber-300 text-gray-700'
                  }`}
                >
                  <Calendar
                    className={`w-6 h-6 shrink-0 ${
                      keputusan === 'Belum Diputuskan' ? 'text-amber-600' : 'text-gray-400'
                    }`}
                  />
                  <div>
                    <p className="font-extrabold text-sm">BELUM DIPUTUSKAN</p>
                    <p className="text-[11px] opacity-80">Simpan sementara sebagai draft</p>
                  </div>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block font-bold text-gray-700 mb-1">
                  Pertimbangan Profesional Asesor atas Bukti Asesmen *
                </label>
                <textarea
                  rows={3}
                  value={catatanPertimbanganAsesor}
                  disabled={isLockedByAsesiReceipt}
                  onChange={(e) => setCatatanPertimbanganAsesor(e.target.value)}
                  placeholder="Jelaskan dasar keputusan K/BK berdasarkan bukti observasi, praktik demonstrasi, lisan, tertulis, dan portofolio..."
                  className="w-full p-3 bg-gray-50 border border-gray-300 rounded-xl focus:bg-white focus:border-[#0D6EFD] focus:outline-none"
                />
              </div>
              <div className="space-y-3">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    Saran Tindak Lanjut / Pengembangan
                  </label>
                  <textarea
                    rows={2}
                    value={tindakLanjut}
                    disabled={isLockedByAsesiReceipt}
                    onChange={(e) => setTindakLanjut(e.target.value)}
                    placeholder="Contoh: Direkomendasikan penerbitan sertifikat kompetensi / atau asesmen ulang pada unit..."
                    className="w-full p-2.5 bg-gray-50 border border-gray-300 rounded-xl focus:bg-white focus:border-[#0D6EFD] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    Identifikasi Kesenjangan Kompetensi (Jika Ada)
                  </label>
                  <input
                    type="text"
                    value={identifikasiKesenjangan}
                    disabled={isLockedByAsesiReceipt}
                    onChange={(e) => setIdentifikasiKesenjangan(e.target.value)}
                    placeholder="Isi apabila terdapat unit/elemen yang belum terpenuhi..."
                    className="w-full p-2.5 bg-gray-50 border border-gray-300 rounded-xl focus:bg-white focus:border-[#0D6EFD] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Asesor Declaration & Signature */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start pt-2 border-t border-gray-100">
              <div className="lg:col-span-6 space-y-3 text-xs">
                <label className="flex items-start gap-2.5 p-3.5 rounded-xl bg-slate-50 border border-gray-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pernyataanAsesorDisetujui}
                    disabled={isLockedByAsesiReceipt}
                    onChange={(e) => setPernyataanAsesorDisetujui(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-[#0D6EFD]"
                  />
                  <span className="text-gray-700 leading-relaxed">
                    <strong>Pernyataan Asesor:</strong> Saya menyatakan bahwa keputusan asesmen
                    di atas ditetapkan secara objektif dan independen berdasarkan evaluasi bukti
                    yang Valid, Asli, Terkini, dan Memadai (VATM) sesuai standar kompetensi kerja.
                  </span>
                </label>

                {!isLockedByAsesiReceipt && (
                  <div className="flex flex-wrap items-center gap-2.5 pt-2">
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => handleSaveDecision('Draft')}
                      className="px-4 py-2.5 rounded-xl border border-gray-300 bg-white hover:bg-gray-50 text-gray-800 font-bold text-xs flex items-center gap-1.5"
                    >
                      <Save className="w-4 h-4" /> Simpan Draft
                    </button>
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => handleSaveDecision('Ditetapkan Asesor')}
                      className="px-5 py-2.5 rounded-xl bg-[#0D6EFD] hover:bg-blue-700 text-white font-bold text-xs shadow-md flex items-center gap-1.5"
                    >
                      <Send className="w-4 h-4" />
                      {isSaving ? 'Menyimpan...' : 'Tetapkan Keputusan Resmi (K/BK)'}
                    </button>
                    {existingRecord && (
                      <button
                        type="button"
                        onClick={() => handleExportPdf([existingRecord])}
                        className="px-4 py-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 font-bold text-xs flex items-center gap-1.5"
                      >
                        <Download className="w-4 h-4" /> Unduh PDF FR.AK.02
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="lg:col-span-6">
                <SignaturePad
                  label="Tanda Tangan Digital Asesor Penguji"
                  value={tandaTanganAsesor}
                  onChange={setTandaTanganAsesor}
                  disabled={isLockedByAsesiReceipt}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: REKAPITULASI / ASESI VIEW / PIMPINAN & TUK MONITORING */}
      {(activeTab === 'rekap' || !canAuthorDecision) && (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5 sm:p-6 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-gray-100 pb-4">
            <div>
              <h3 className="font-bold text-base text-gray-900">
                {isAsesiRole
                  ? 'Hasil Keputusan Asesmen Anda (FR.AK.02)'
                  : 'Daftar & Rekapitulasi Keputusan Asesmen (K/BK)'}
              </h3>
              <p className="text-xs text-gray-500">
                {isAsesiRole
                  ? 'Periksa rincian keputusan asesor per unit kompetensi dan berikan konfirmasi tanda tangan penerimaan.'
                  : isReadOnlyMonitor
                    ? 'Pemantauan eksekutif & operasional hasil keputusan asesmen dari Asesor Penguji.'
                    : 'Kelola seluruh keputusan asesmen, cetak arsip FR.AK.02, dan pantau konfirmasi penerimaan Asesi.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div className="relative">
                <Search className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari asesi, skema, asesor..."
                  className="pl-9 pr-3 py-2 bg-gray-50 border border-gray-300 rounded-xl w-52 focus:bg-white focus:border-[#0D6EFD] focus:outline-none"
                />
              </div>

              <select
                value={filterSkema}
                onChange={(e) => setFilterSkema(e.target.value)}
                className="px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl font-semibold"
              >
                <option value="Semua">Semua Skema</option>
                {effectiveSkemaList.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.namaSkema}
                  </option>
                ))}
              </select>

              <select
                value={filterKeputusan}
                onChange={(e) => setFilterKeputusan(e.target.value)}
                className="px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl font-semibold"
              >
                <option value="Semua">Semua Keputusan</option>
                <option value="Kompeten">Kompeten (K)</option>
                <option value="Belum Kompeten">Belum Kompeten (BK)</option>
                <option value="Belum Diputuskan">Belum Diputuskan</option>
              </select>

              {!isAsesiRole && (
                <select
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value)}
                  className="px-3 py-2 bg-gray-50 border border-gray-300 rounded-xl font-semibold"
                >
                  <option value="Semua">Semua Status</option>
                  <option value="Draft">Draft</option>
                  <option value="Ditetapkan Asesor">Ditetapkan Asesor</option>
                  <option value="Diterima Asesi">Diterima Asesi</option>
                </select>
              )}
            </div>
          </div>

          {filteredRecords.length === 0 ? (
            <div className="p-10 text-center text-xs text-gray-500 bg-slate-50 rounded-2xl border border-dashed border-gray-300 space-y-2">
              <FileCheck2 className="w-8 h-8 mx-auto text-gray-400" />
              <p className="font-bold text-gray-700">
                {isAsesiRole
                  ? 'Belum Ada Keputusan Asesmen yang Ditetapkan untuk Anda'
                  : 'Belum Ada Rekaman Keputusan Asesmen'}
              </p>
              <p>
                {isAsesiRole
                  ? 'Asesor akan menetapkan keputusan K/BK setelah seluruh bukti asesmen Anda dievaluasi.'
                  : 'Gunakan tab Penetapan Asesor untuk membuat dan menetapkan keputusan asesmen K/BK.'}
              </p>
            </div>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto border border-gray-200 rounded-xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-gray-200 text-[11px] font-bold text-gray-700 uppercase">
                      <th className="py-3 px-4">Asesi</th>
                      <th className="py-3 px-4">Skema &amp; Jadwal</th>
                      <th className="py-3 px-4">Asesor Penguji</th>
                      <th className="py-3 px-4 text-center">Unit (K / BK)</th>
                      <th className="py-3 px-4 text-center">Keputusan Akhir</th>
                      <th className="py-3 px-4 text-center">Status</th>
                      <th className="py-3 px-4 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {filteredRecords.map((rec) => {
                      const kUnits = rec.unitDecisions.filter((u) => u.keputusanUnit === 'K').length;
                      const bkUnits = rec.unitDecisions.filter((u) => u.keputusanUnit === 'BK').length;
                      return (
                        <tr key={rec.id} className="hover:bg-blue-50/30">
                          <td className="py-3 px-4">
                            <p className="font-bold text-gray-900">{rec.asesiName}</p>
                            <p className="text-[11px] text-gray-500">{rec.asesiId}</p>
                          </td>
                          <td className="py-3 px-4">
                            <p className="font-semibold text-gray-800">{rec.namaSkema}</p>
                            <p className="text-[11px] text-gray-500">
                              {rec.tanggalKeputusan || rec.tanggalAsesmen || '-'} • {rec.tuk || '-'}
                            </p>
                          </td>
                          <td className="py-3 px-4">
                            <p className="font-medium text-gray-800">{rec.asesorName}</p>
                            <p className="text-[11px] text-gray-500">{rec.asesorNoReg || '-'}</p>
                          </td>
                          <td className="py-3 px-4 text-center font-bold">
                            <span className="text-emerald-700">{kUnits} K</span> /{' '}
                            <span className="text-rose-700">{bkUnits} BK</span>
                            <p className="text-[10px] text-gray-400 font-normal">
                              dari {rec.unitDecisions.length} unit
                            </p>
                          </td>
                          <td className="py-3 px-4 text-center">
                            {renderKeputusanBadge(rec.keputusan)}
                          </td>
                          <td className="py-3 px-4 text-center">
                            {renderStatusBadge(rec.status)}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setDetailModalRecord(rec)}
                                className="px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-[11px] inline-flex items-center gap-1"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                {isAsesiRole && rec.status === 'Ditetapkan Asesor'
                                  ? 'Konfirmasi'
                                  : 'Detail'}
                              </button>
                              {canAuthorDecision &&
                                (rec.status !== 'Diterima Asesi' || isAdminRole) && (
                                  <button
                                    type="button"
                                    onClick={() => handleEditInForm(rec)}
                                    className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-gray-700 font-bold text-[11px]"
                                  >
                                    Ubah
                                  </button>
                                )}
                              <button
                                type="button"
                                onClick={() => handleExportPdf([rec])}
                                className="p-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700"
                                title="Unduh PDF FR.AK.02"
                              >
                                <Download className="w-3.5 h-3.5" />
                              </button>
                              {canAuthorDecision &&
                                (rec.status === 'Draft' || isAdminRole) && (
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteDraft(rec)}
                                    className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600"
                                    title="Hapus"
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

              {/* Mobile Cards */}
              <div className="md:hidden space-y-3">
                {filteredRecords.map((rec) => (
                  <div
                    key={rec.id}
                    className="p-4 rounded-xl border border-gray-200 bg-slate-50/70 space-y-3 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-bold text-gray-900 text-sm">{rec.asesiName}</p>
                        <p className="text-[11px] text-gray-600">{rec.namaSkema}</p>
                      </div>
                      {renderStatusBadge(rec.status)}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {renderKeputusanBadge(rec.keputusan)}
                      <span className="text-[11px] text-gray-500">
                        Asesor: {rec.asesorName}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setDetailModalRecord(rec)}
                        className="flex-1 py-2 px-3 rounded-lg bg-[#0D6EFD] text-white font-bold text-xs flex items-center justify-center gap-1"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        {isAsesiRole && rec.status === 'Ditetapkan Asesor'
                          ? 'Konfirmasi & Tandatangani'
                          : 'Lihat Rincian'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleExportPdf([rec])}
                        className="py-2 px-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold text-xs flex items-center gap-1"
                      >
                        <Download className="w-3.5 h-3.5" /> PDF
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* DETAIL & ASESI ACKNOWLEDGMENT MODAL */}
      {detailModalRecord && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-gray-200 shadow-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto p-5 sm:p-6 space-y-5">
            <div className="flex items-start justify-between gap-3 border-b border-gray-100 pb-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded">
                    FR.AK.02 REKAMAN KEPUTUSAN
                  </span>
                  {renderStatusBadge(detailModalRecord.status)}
                  {renderKeputusanBadge(detailModalRecord.keputusan)}
                </div>
                <h3 className="text-lg font-extrabold text-gray-900">
                  {detailModalRecord.asesiName} — {detailModalRecord.namaSkema}
                </h3>
                <p className="text-xs text-gray-500">
                  Asesor: {detailModalRecord.asesorName} • Tanggal Keputusan:{' '}
                  {detailModalRecord.tanggalKeputusan || '-'} • TUK: {detailModalRecord.tuk || '-'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailModalRecord(null)}
                className="p-2 rounded-xl text-gray-400 hover:text-gray-700 hover:bg-gray-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Unit Matrix Summary */}
            <div className="space-y-2">
              <h4 className="font-bold text-xs text-gray-800 uppercase tracking-wider">
                Keputusan Asesor Per Unit Kompetensi
              </h4>
              <div className="overflow-x-auto border border-gray-200 rounded-xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-gray-200 text-[11px] font-bold text-gray-700">
                      <th className="py-2.5 px-3">Unit Kompetensi</th>
                      <th className="py-2.5 px-3">Bukti Relevan</th>
                      <th className="py-2.5 px-3 text-center">Keputusan</th>
                      <th className="py-2.5 px-3">Catatan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {detailModalRecord.unitDecisions.map((u) => {
                      const activeEv = EVIDENCE_COLUMNS.filter((c) => Boolean(u[c.key])).map(
                        (c) => c.fullLabel
                      );
                      return (
                        <tr key={u.unitId}>
                          <td className="py-2.5 px-3">
                            <p className="font-bold text-gray-900">{u.kodeUnit}</p>
                            <p className="text-[11px] text-gray-600">{u.judulUnit}</p>
                          </td>
                          <td className="py-2.5 px-3 text-[11px] text-gray-700">
                            {activeEv.length > 0 ? activeEv.join(', ') : '-'}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <span
                              className={`px-2 py-0.5 rounded font-extrabold text-[11px] ${
                                u.keputusanUnit === 'K'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : u.keputusanUnit === 'BK'
                                    ? 'bg-rose-100 text-rose-800'
                                    : 'bg-gray-100 text-gray-600'
                              }`}
                            >
                              {u.keputusanUnit || '-'}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-[11px] text-gray-600">
                            {u.catatanUnit || '-'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Asesor Notes */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs bg-slate-50 p-4 rounded-xl border border-gray-200">
              <div className="space-y-1">
                <p className="font-bold text-gray-800">Pertimbangan Profesional Asesor</p>
                <p className="text-gray-600">
                  {detailModalRecord.catatanPertimbanganAsesor || '-'}
                </p>
              </div>
              <div className="space-y-1">
                <p className="font-bold text-gray-800">Tindak Lanjut &amp; Kesenjangan</p>
                <p className="text-gray-600">
                  {detailModalRecord.tindakLanjut || '-'}
                  {detailModalRecord.identifikasiKesenjangan
                    ? ` | Kesenjangan: ${detailModalRecord.identifikasiKesenjangan}`
                    : ''}
                </p>
              </div>
            </div>

            {/* Asesi Acknowledgment Block */}
            {isAsesiRole && detailModalRecord.status === 'Ditetapkan Asesor' ? (
              <div className="bg-blue-50/70 border border-blue-200 rounded-2xl p-4 space-y-4 text-xs">
                <div className="flex items-center gap-2 font-extrabold text-blue-900">
                  <ShieldCheck className="w-4 h-4 text-blue-600" />
                  <span>Konfirmasi Penerimaan Keputusan Asesmen (Asesi)</span>
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    Catatan / Umpan Balik Asesi atas Keputusan (Opsional)
                  </label>
                  <textarea
                    rows={2}
                    value={asesiAckFeedback}
                    onChange={(e) => setAsesiAckFeedback(e.target.value)}
                    placeholder="Tuliskan tanggapan Anda terhadap hasil keputusan asesmen..."
                    className="w-full p-2.5 bg-white border border-gray-300 rounded-xl"
                  />
                </div>
                <label className="flex items-start gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={asesiAckChecked}
                    onChange={(e) => setAsesiAckChecked(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-[#0D6EFD]"
                  />
                  <span className="text-gray-700">
                    Saya menyatakan telah menerima penjelasan mengenai keputusan asesmen dan
                    memahami hak untuk mengajukan banding (FR.AK.04) apabila diperlukan.
                  </span>
                </label>
                <SignaturePad
                  label="Tanda Tangan Digital Asesi"
                  value={asesiAckSig}
                  onChange={setAsesiAckSig}
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={handleAsesiAcknowledge}
                    className="px-5 py-2.5 rounded-xl bg-[#0D6EFD] hover:bg-blue-700 text-white font-bold text-xs shadow-md flex items-center gap-1.5"
                  >
                    <CheckCheck className="w-4 h-4" />
                    {isSaving ? 'Menyimpan...' : 'Konfirmasi & Tandatangani Penerimaan'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="p-3.5 rounded-xl border border-gray-200 space-y-2">
                  <p className="font-bold text-gray-800">Tanda Tangan Asesor</p>
                  {detailModalRecord.tandaTanganAsesor ? (
                    <img
                      src={detailModalRecord.tandaTanganAsesor}
                      alt="TTD Asesor"
                      className="h-20 object-contain border border-gray-100 rounded bg-white p-1"
                    />
                  ) : (
                    <p className="text-gray-400 italic">Belum ada tanda tangan asesor</p>
                  )}
                  <p className="text-[11px] text-gray-500">
                    {detailModalRecord.asesorName} •{' '}
                    {detailModalRecord.tanggalTandaTanganAsesor || '-'}
                  </p>
                </div>

                <div className="p-3.5 rounded-xl border border-gray-200 space-y-2">
                  <p className="font-bold text-gray-800">Tanda Tangan Penerimaan Asesi</p>
                  {detailModalRecord.tandaTanganAsesi ? (
                    <img
                      src={detailModalRecord.tandaTanganAsesi}
                      alt="TTD Asesi"
                      className="h-20 object-contain border border-gray-100 rounded bg-white p-1"
                    />
                  ) : (
                    <p className="text-gray-400 italic">Menunggu konfirmasi tanda tangan Asesi</p>
                  )}
                  <p className="text-[11px] text-gray-500">
                    {detailModalRecord.asesiName} •{' '}
                    {detailModalRecord.tanggalTandaTanganAsesi || '-'}
                  </p>
                </div>
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2 border-t border-gray-100 pt-3">
              <button
                type="button"
                onClick={() => handleExportPdf([detailModalRecord])}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5"
              >
                <Download className="w-4 h-4" /> Unduh PDF FR.AK.02
              </button>
              <button
                type="button"
                onClick={() => setDetailModalRecord(null)}
                className="px-4 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-xs"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      <SweetAlert
        isOpen={alertState.isOpen}
        type={alertState.type}
        title={alertState.title}
        message={alertState.message}
        confirmText={alertState.confirmText}
        cancelText={alertState.cancelText}
        onConfirm={alertState.onConfirm}
        onClose={() => setAlertState((prev) => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
};

export const AK02KeputusanForm: React.FC<AK02KeputusanFormProps> = (props) => (
  <AK02ErrorBoundary>
    <AK02KeputusanContent {...props} />
  </AK02ErrorBoundary>
);
