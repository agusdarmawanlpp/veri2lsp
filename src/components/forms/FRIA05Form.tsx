import React, {
  Component,
  ErrorInfo,
  ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react';
import {
  AlertTriangle,
  Award,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Cloud,
  CloudOff,
  Download,
  Edit3,
  FileText,
  Layers,
  Lock,
  Play,
  Plus,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  XCircle
} from 'lucide-react';
import { INITIAL_SKEMA } from '../../data/mockData';
import {
  APL01Data,
  Asesi,
  IA05AnswerItem,
  IA05BankQuestion,
  IA05ExamAttempt,
  IA05ExamKeyBundle,
  IA05ExamKeyItem,
  IA05ExamPackage,
  IA05QuestionType,
  IA05SafeExamQuestion,
  JadwalUji,
  MasterMUK,
  SkemaSertifikasi,
  UnitKompetensi,
  User
} from '../../types';
import { sanitizeSafeId } from '../../utils/ia01Firestore';
import {
  autoGradeObjectiveAnswers,
  autosaveOrSubmitIA05Attempt,
  deleteIA05BankQuestion,
  getIA05ExamKeys,
  gradeIA05Attempt,
  saveIA05BankQuestion,
  saveIA05ExamPackageWithKeys,
  startIA05AttemptWithServerTimer,
  subscribeIA05Attempts,
  subscribeIA05BankQuestions,
  subscribeIA05Exams
} from '../../utils/ia05Firestore';
import { exportIa05Pdf } from '../../utils/ia05PdfExport';
import {
  getAuthenticatedUser,
  isSheetsSessionActive,
  subscribeAuthSession
} from '../../utils/sheetsApiClient';
import { SignaturePad } from '../common/SignaturePad';
import { SweetAlert } from '../common/SweetAlert';
import { getSkemasForRole } from '../../utils/skemaAccess';
import type { Asesor, AsesorSkemaRelation } from '../../types';

interface FRIA05FormProps {
  currentUser?: User | null;
  submissions?: APL01Data[];
  skemaList?: SkemaSertifikasi[];
  masterMukList?: MasterMUK[];
  asesiList?: Asesi[];
  asesorList?: Asesor[];
  asesorSkemaList?: AsesorSkemaRelation[];
  jadwalList?: JadwalUji[];
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

class IA05ErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  declare readonly props: Readonly<{ children: ReactNode }>;
  declare setState: (
    state: ErrorBoundaryState | ((prevState: Readonly<ErrorBoundaryState>) => ErrorBoundaryState)
  ) => void;
  state: ErrorBoundaryState = { hasError: false, errorMessage: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, errorMessage: error.message };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('FRIA05 ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="bg-white rounded-2xl border border-rose-200 p-6 space-y-3 text-xs">
          <div className="flex items-center gap-2 text-rose-700 font-bold text-sm">
            <AlertTriangle className="w-5 h-5" />
            <span>Terjadi Kesalahan Sinkronisasi Modul FR.IA.05</span>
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

type IA05Tab = 'bank-soal' | 'paket-ujian' | 'ujian-asesi' | 'koreksi';

const QUESTION_TYPES: IA05QuestionType[] = [
  'Pilihan Ganda',
  'Benar / Salah',
  'Isian Singkat',
  'Uraian'
];

const seededShuffle = <T,>(items: T[], seedStr: string): T[] => {
  const arr = [...items];
  let seed = 2166136261;
  for (let i = 0; i < seedStr.length; i += 1) {
    seed ^= seedStr.charCodeAt(i);
    seed = Math.imul(seed, 16777619);
  }
  for (let i = arr.length - 1; i > 0; i -= 1) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    const j = seed % (i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
};

const formatCountdown = (seconds: number): string => {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
};

const ATTEMPT_DRAFT_PREFIX = 'lsp_unindra_ia05_draft_';

const FRIA05FormContent: React.FC<FRIA05FormProps> = ({
  currentUser,
  submissions = [],
  skemaList = INITIAL_SKEMA,
  masterMukList = [],
  asesiList = [],
  jadwalList = []
}) => {
  const isAsesiRole = currentUser?.role === 'asesi';
  const [activeTab, setActiveTab] = useState<IA05Tab>(() =>
    currentUser?.role === 'asesi' ? 'ujian-asesi' : 'bank-soal'
  );

  useEffect(() => {
    if (isAsesiRole) {
      setActiveTab('ujian-asesi');
    }
  }, [isAsesiRole]);

  const [sessionUser, setSessionUser] = useState<User | null>(() => getAuthenticatedUser());
  const activeSessionReady = Boolean(sessionUser || isSheetsSessionActive());
  const activeUid = sessionUser?.id || currentUser?.id || '';
  const activeEmail = sessionUser?.email || currentUser?.email || '';

  const [firestoreError, setFirestoreError] = useState<string>('');

  const [bankQuestions, setBankQuestions] = useState<IA05BankQuestion[]>([]);
  const [exams, setExams] = useState<IA05ExamPackage[]>([]);
  const [attempts, setAttempts] = useState<IA05ExamAttempt[]>([]);

  useEffect(() => {
    const unsub = subscribeAuthSession((u) => {
      setSessionUser(u);
      if (!u) {
        setBankQuestions([]);
        setExams([]);
        setAttempts([]);
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!activeSessionReady) return;
    setFirestoreError('');
    const unsubs: (() => void)[] = [];

    if (!isAsesiRole) {
      unsubs.push(
        subscribeIA05BankQuestions(
          activeUid,
          activeEmail,
          setBankQuestions,
          (err) => setFirestoreError(err.message)
        )
      );
    }

    unsubs.push(
      subscribeIA05Exams(
        activeUid,
        activeEmail,
        setExams,
        (err) => setFirestoreError(err.message)
      ),
      subscribeIA05Attempts(
        activeUid,
        activeEmail,
        setAttempts,
        (err) => setFirestoreError(err.message)
      )
    );

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [activeSessionReady, activeUid, activeEmail, isAsesiRole]);

  // Master MUK & Skema context
  const [selectedSkemaId, setSelectedSkemaId] = useState<string>(
    () => skemaList[0]?.id || INITIAL_SKEMA[0]?.id || 'SKM-001'
  );

  const activeSkema = useMemo(
    () => skemaList.find((s) => s.id === selectedSkemaId) || skemaList[0] || INITIAL_SKEMA[0],
    [skemaList, selectedSkemaId]
  );

  const activeMuk = useMemo(
    () => masterMukList.find((m) => m.skemaId === activeSkema?.id && m.status === 'Aktif') ||
      masterMukList.find((m) => m.skemaId === activeSkema?.id),
    [masterMukList, activeSkema]
  );

  const activeIa05MukInstrument = useMemo(
    () => (activeMuk?.instruments || []).find((i) => i.jenisFRIA === 'FR.IA.05'),
    [activeMuk]
  );

  const unitList: UnitKompetensi[] = useMemo(
    () => activeSkema?.unitKompetensiList || [],
    [activeSkema]
  );

  const [selectedUnitId, setSelectedUnitId] = useState<string>(() => unitList[0]?.id || '');

  useEffect(() => {
    if (unitList.length > 0 && !unitList.some((u) => u.id === selectedUnitId)) {
      setSelectedUnitId(unitList[0].id);
    }
  }, [unitList, selectedUnitId]);

  const activeUnit = useMemo(
    () => unitList.find((u) => u.id === selectedUnitId) || unitList[0],
    [unitList, selectedUnitId]
  );

  const elemenList = useMemo(() => activeUnit?.elemenList || [], [activeUnit]);
  const [selectedElemenId, setSelectedElemenId] = useState<string>('');
  useEffect(() => {
    if (elemenList.length > 0 && !elemenList.some((e) => e.id === selectedElemenId)) {
      setSelectedElemenId(elemenList[0].id);
    } else if (elemenList.length === 0) {
      setSelectedElemenId('');
    }
  }, [elemenList, selectedElemenId]);

  const activeElemen = useMemo(
    () => elemenList.find((e) => e.id === selectedElemenId) || elemenList[0],
    [elemenList, selectedElemenId]
  );

  const kukList = useMemo(() => activeElemen?.kukList || [], [activeElemen]);
  const [selectedKukId, setSelectedKukId] = useState<string>('');
  useEffect(() => {
    if (kukList.length > 0 && !kukList.some((k) => k.id === selectedKukId)) {
      setSelectedKukId(kukList[0].id);
    } else if (kukList.length === 0) {
      setSelectedKukId('');
    }
  }, [kukList, selectedKukId]);

  const activeKuk = useMemo(
    () => kukList.find((k) => k.id === selectedKukId) || kukList[0],
    [kukList, selectedKukId]
  );

  // ==========================================
  // TAB 1: BANK SOAL (ASESOR)
  // ==========================================
  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null);
  const [qTipe, setQTipe] = useState<IA05QuestionType>('Pilihan Ganda');
  const [qKesulitan, setQKesulitan] = useState<'Dasar' | 'Menengah' | 'Lanjut'>('Menengah');
  const [qBobot, setQBobot] = useState<number>(10);
  const [qPertanyaan, setQPertanyaan] = useState<string>('');
  const [qOpsiList, setQOpsiList] = useState<string[]>(['', '', '', '']);
  const [qKunci, setQKunci] = useState<string>('');
  const [qRubrik, setQRubrik] = useState<string>('');
  const [isSavingQuestion, setIsSavingQuestion] = useState(false);

  const [filterBankType, setFilterBankType] = useState<string>('ALL');
  const [filterBankSearch, setFilterBankSearch] = useState<string>('');

  const resetQuestionEditor = () => {
    setEditingQuestionId(null);
    setQTipe('Pilihan Ganda');
    setQKesulitan('Menengah');
    setQBobot(10);
    setQPertanyaan('');
    setQOpsiList(['', '', '', '']);
    setQKunci('');
    setQRubrik('');
  };

  const handleLoadQuestionToEdit = (q: IA05BankQuestion) => {
    setEditingQuestionId(q.id);
    setSelectedSkemaId(q.skemaId);
    setSelectedUnitId(q.unitId);
    setSelectedElemenId(q.elemenId);
    setSelectedKukId(q.kukId);
    setQTipe(q.tipe);
    setQKesulitan(q.tingkatKesulitan);
    setQBobot(q.bobot);
    setQPertanyaan(q.pertanyaan);
    setQOpsiList(
      q.tipe === 'Pilihan Ganda'
        ? [...q.opsiList, '', '', '', ''].slice(0, Math.max(4, q.opsiList.length))
        : ['', '', '', '']
    );
    setQKunci(q.kunciJawaban || '');
    setQRubrik(q.rubrikUraian || '');
  };

  const handleSaveBankQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSessionReady || !activeUid) {
      await SweetAlert.fire('Login Diperlukan', 'Silakan login terlebih dahulu untuk menyimpan Bank Soal.', 'warning');
      return;
    }
    if (!activeSkema || !activeUnit) {
      await SweetAlert.fire('Data MUK Belum Lengkap', 'Pilih Skema dan Unit Kompetensi terlebih dahulu.', 'warning');
      return;
    }
    if (!qPertanyaan.trim()) {
      await SweetAlert.fire('Pertanyaan Kosong', 'Isi teks pertanyaan terlebih dahulu.', 'warning');
      return;
    }

    const cleanOpsi = qOpsiList.map((o) => o.trim()).filter(Boolean);
    if (qTipe === 'Pilihan Ganda') {
      if (cleanOpsi.length < 2) {
        await SweetAlert.fire('Opsi Kurang', 'Masukkan minimal 2 pilihan jawaban untuk soal Pilihan Ganda.', 'warning');
        return;
      }
      if (!qKunci.trim() || !cleanOpsi.includes(qKunci.trim())) {
        await SweetAlert.fire('Kunci Belum Dipilih', 'Pilih salah satu opsi sebagai kunci jawaban yang benar.', 'warning');
        return;
      }
    } else if (qTipe === 'Benar / Salah') {
      if (qKunci !== 'Benar' && qKunci !== 'Salah') {
        await SweetAlert.fire('Kunci Belum Dipilih', 'Pilih kunci jawaban Benar atau Salah.', 'warning');
        return;
      }
    } else if (qTipe === 'Isian Singkat' && !qKunci.trim()) {
      await SweetAlert.fire('Kunci Kosong', 'Masukkan kunci jawaban untuk penilaian otomatis Isian Singkat.', 'warning');
      return;
    }

    setIsSavingQuestion(true);
    try {
      const existsInDb = Boolean(editingQuestionId && bankQuestions.some((b) => b.id === editingQuestionId));
      const questionPayload: IA05BankQuestion = {
        id: editingQuestionId || sanitizeSafeId(`QIA05_${Date.now()}`, `QIA05_${Date.now()}`),
        skemaId: activeSkema.id,
        kodeSkema: activeSkema.kodeSkema,
        namaSkema: activeSkema.namaSkema,
        unitId: activeUnit.id,
        kodeUnit: activeUnit.kodeUnit,
        judulUnit: activeUnit.judulUnit,
        elemenId: activeElemen?.id || activeUnit.id,
        kodeElemen: activeElemen?.kodeElemen || 'EL-01',
        kukId: activeKuk?.id || activeElemen?.id || activeUnit.id,
        kodeKuk: activeKuk?.kodeKuk || 'KUK-01',
        deskripsiKuk: activeKuk?.deskripsi || activeElemen?.namaElemen || activeUnit.judulUnit,
        kodeMuk: activeMuk?.kodeMuk || '',
        tipe: qTipe,
        pertanyaan: qPertanyaan.trim(),
        opsiList: qTipe === 'Pilihan Ganda' ? cleanOpsi : qTipe === 'Benar / Salah' ? ['Benar', 'Salah'] : [],
        kunciJawaban: qTipe === 'Uraian' ? '' : qKunci.trim(),
        rubrikUraian: qTipe === 'Uraian' ? qRubrik.trim() : '',
        bobot: Math.max(1, Math.min(100, Number(qBobot) || 10)),
        tingkatKesulitan: qKesulitan
      };
      await saveIA05BankQuestion(questionPayload, activeUid);
      resetQuestionEditor();
      await SweetAlert.fire('Tersimpan', 'Butir soal FR.IA.05 berhasil disimpan ke Bank Soal.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan soal';
      await SweetAlert.fire('Gagal Menyimpan', msg, 'error');
    } finally {
      setIsSavingQuestion(false);
    }
  };

  const handleGenerateStarterQuestions = async () => {
    if (!activeSessionReady || !activeUid) {
      await SweetAlert.fire('Login Diperlukan', 'Silakan login terlebih dahulu.', 'warning');
      return;
    }
    if (!activeSkema || !activeUnit) return;

    const kuks = (activeUnit.elemenList || []).flatMap((el) =>
      (el.kukList || []).map((k) => ({ el, k }))
    );
    const firstKuk = kuks[0];
    const secondKuk = kuks[1] || firstKuk;
    const thirdKuk = kuks[2] || firstKuk;
    const fourthKuk = kuks[3] || firstKuk;

    const starters: IA05BankQuestion[] = [
      {
        id: sanitizeSafeId(`QIA05_PG_${Date.now()}_1`, `Q1_${Date.now()}`),
        skemaId: activeSkema.id,
        kodeSkema: activeSkema.kodeSkema,
        namaSkema: activeSkema.namaSkema,
        unitId: activeUnit.id,
        kodeUnit: activeUnit.kodeUnit,
        judulUnit: activeUnit.judulUnit,
        elemenId: firstKuk?.el.id || activeUnit.id,
        kodeElemen: firstKuk?.el.kodeElemen || 'EL-01',
        kukId: firstKuk?.k.id || activeUnit.id,
        kodeKuk: firstKuk?.k.kodeKuk || '1.1',
        deskripsiKuk: firstKuk?.k.deskripsi || activeUnit.judulUnit,
        kodeMuk: activeMuk?.kodeMuk || '',
        tipe: 'Pilihan Ganda',
        pertanyaan: `Berdasarkan unit "${activeUnit.judulUnit}", pendekatan paling tepat untuk memenuhi KUK "${firstKuk?.k.deskripsi || activeUnit.judulUnit}" adalah...`,
        opsiList: [
          'Mengikuti prosedur standar kerja, verifikasi hasil, dan dokumentasi terukur',
          'Melewati tahap verifikasi untuk mempercepat pengerjaan tanpa catatan',
          'Mengabaikan spesifikasi teknis yang ditetapkan pada skema sertifikasi',
          'Menunda pencatatan bukti hingga seluruh proses selesai tanpa validasi'
        ],
        kunciJawaban: 'Mengikuti prosedur standar kerja, verifikasi hasil, dan dokumentasi terukur',
        rubrikUraian: '',
        bobot: 20,
        tingkatKesulitan: 'Dasar'
      },
      {
        id: sanitizeSafeId(`QIA05_BS_${Date.now()}_2`, `Q2_${Date.now()}`),
        skemaId: activeSkema.id,
        kodeSkema: activeSkema.kodeSkema,
        namaSkema: activeSkema.namaSkema,
        unitId: activeUnit.id,
        kodeUnit: activeUnit.kodeUnit,
        judulUnit: activeUnit.judulUnit,
        elemenId: secondKuk?.el.id || activeUnit.id,
        kodeElemen: secondKuk?.el.kodeElemen || 'EL-01',
        kukId: secondKuk?.k.id || activeUnit.id,
        kodeKuk: secondKuk?.k.kodeKuk || '1.2',
        deskripsiKuk: secondKuk?.k.deskripsi || activeUnit.judulUnit,
        kodeMuk: activeMuk?.kodeMuk || '',
        tipe: 'Benar / Salah',
        pertanyaan: `Pernyataan: Pelaksanaan KUK "${secondKuk?.k.deskripsi || activeUnit.judulUnit}" wajib mengacu pada standar operasional dan bukti kerja yang dapat diverifikasi.`,
        opsiList: ['Benar', 'Salah'],
        kunciJawaban: 'Benar',
        rubrikUraian: '',
        bobot: 15,
        tingkatKesulitan: 'Dasar'
      },
      {
        id: sanitizeSafeId(`QIA05_IS_${Date.now()}_3`, `Q3_${Date.now()}`),
        skemaId: activeSkema.id,
        kodeSkema: activeSkema.kodeSkema,
        namaSkema: activeSkema.namaSkema,
        unitId: activeUnit.id,
        kodeUnit: activeUnit.kodeUnit,
        judulUnit: activeUnit.judulUnit,
        elemenId: thirdKuk?.el.id || activeUnit.id,
        kodeElemen: thirdKuk?.el.kodeElemen || 'EL-01',
        kukId: thirdKuk?.k.id || activeUnit.id,
        kodeKuk: thirdKuk?.k.kodeKuk || '1.3',
        deskripsiKuk: thirdKuk?.k.deskripsi || activeUnit.judulUnit,
        kodeMuk: activeMuk?.kodeMuk || '',
        tipe: 'Isian Singkat',
        pertanyaan: `Sebutkan kode atau singkatan dokumen acuan nasional yang digunakan BNSP untuk unit "${activeUnit.kodeUnit}" (contoh: SKKNI).`,
        opsiList: [],
        kunciJawaban: 'SKKNI|SOP',
        rubrikUraian: '',
        bobot: 15,
        tingkatKesulitan: 'Menengah'
      },
      {
        id: sanitizeSafeId(`QIA05_UR_${Date.now()}_4`, `Q4_${Date.now()}`),
        skemaId: activeSkema.id,
        kodeSkema: activeSkema.kodeSkema,
        namaSkema: activeSkema.namaSkema,
        unitId: activeUnit.id,
        kodeUnit: activeUnit.kodeUnit,
        judulUnit: activeUnit.judulUnit,
        elemenId: fourthKuk?.el.id || activeUnit.id,
        kodeElemen: fourthKuk?.el.kodeElemen || 'EL-01',
        kukId: fourthKuk?.k.id || activeUnit.id,
        kodeKuk: fourthKuk?.k.kodeKuk || '1.4',
        deskripsiKuk: fourthKuk?.k.deskripsi || activeUnit.judulUnit,
        kodeMuk: activeMuk?.kodeMuk || '',
        tipe: 'Uraian',
        pertanyaan: `Jelaskan langkah-langkah teknis, alat bantu yang digunakan, serta cara Anda memastikan kualitas keluaran pada kriteria "${fourthKuk?.k.deskripsi || activeUnit.judulUnit}".`,
        opsiList: [],
        kunciJawaban: '',
        rubrikUraian: 'Skor penuh (50): menjelaskan alur kerja sistematis, memilih alat/metode tepat, dan mencantumkan pengendalian mutu/validasi.',
        bobot: 50,
        tingkatKesulitan: 'Lanjut'
      }
    ];

    setIsSavingQuestion(true);
    try {
      for (const item of starters) {
        await saveIA05BankQuestion(item, activeUid);
      }
      await SweetAlert.fire(
        '4 Draft Soal Dibuat',
        'Bank Soal diisi dengan 4 tipe soal (Pilihan Ganda, Benar/Salah, Isian Singkat, Uraian) berbasis KUK Master MUK.',
        'success'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal membuat draft soal';
      await SweetAlert.fire('Gagal', msg, 'error');
    } finally {
      setIsSavingQuestion(false);
    }
  };

  const handleDeleteQuestion = async (q: IA05BankQuestion) => {
    const res = await SweetAlert.fire({
      title: 'Hapus Butir Soal?',
      text: 'Soal akan dihapus permanen dari Bank Soal.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Ya, Hapus',
      cancelButtonText: 'Batal'
    });
    if (!res.isConfirmed) return;
    try {
      await deleteIA05BankQuestion(q.id);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menghapus soal';
      await SweetAlert.fire('Gagal', msg, 'error');
    }
  };

  const filteredBankQuestions = useMemo(() => {
    return bankQuestions.filter((q) => {
      if (q.skemaId !== activeSkema?.id) return false;
      if (filterBankType !== 'ALL' && q.tipe !== filterBankType) return false;
      if (
        filterBankSearch.trim() &&
        !`${q.pertanyaan} ${q.kodeUnit} ${q.kodeKuk || ''}`
          .toLowerCase()
          .includes(filterBankSearch.trim().toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [bankQuestions, activeSkema, filterBankType, filterBankSearch]);

  // ==========================================
  // TAB 2: PAKET UJIAN (ASESOR)
  // ==========================================
  const [editingExamId, setEditingExamId] = useState<string | null>(null);
  const [examTitle, setExamTitle] = useState<string>('');
  const [examJadwalId, setExamJadwalId] = useState<string>(() => jadwalList[0]?.id || 'JDW-001');
  const [examDuration, setExamDuration] = useState<number>(60);
  const [examPassingGrade, setExamPassingGrade] = useState<number>(70);
  const [examAcakSoal, setExamAcakSoal] = useState<boolean>(true);
  const [examStatus, setExamStatus] = useState<IA05ExamPackage['status']>('Diterbitkan');
  const [examInstructions, setExamInstructions] = useState<string>(
    'Bacalah setiap pertanyaan tertulis dengan cermat. Jawaban tersimpan otomatis secara berkala dan ujian akan terkirim otomatis ketika waktu server berakhir.'
  );
  const [selectedBankIds, setSelectedBankIds] = useState<string[]>([]);
  const [isSavingExam, setIsSavingExam] = useState(false);

  const selectedExamBankObjects = useMemo(
    () => bankQuestions.filter((q) => selectedBankIds.includes(q.id)),
    [bankQuestions, selectedBankIds]
  );

  const packageTotalBobot = useMemo(
    () => selectedExamBankObjects.reduce((acc, q) => acc + q.bobot, 0),
    [selectedExamBankObjects]
  );

  const resetExamBuilder = () => {
    setEditingExamId(null);
    setExamTitle('');
    setExamDuration(60);
    setExamPassingGrade(70);
    setExamAcakSoal(true);
    setExamStatus('Diterbitkan');
    setSelectedBankIds([]);
  };

  const handleEditExam = (ex: IA05ExamPackage) => {
    setEditingExamId(ex.id);
    setSelectedSkemaId(ex.skemaId);
    setExamTitle(ex.judulUjian);
    setExamJadwalId(ex.jadwalId);
    setExamDuration(ex.durasiMenit);
    setExamPassingGrade(ex.passingGrade);
    setExamAcakSoal(ex.acakSoal);
    setExamStatus(ex.status);
    setExamInstructions(ex.petunjukUjian || '');
    setSelectedBankIds(ex.questions.map((q) => q.id));
  };

  const handleSaveExamPackage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSessionReady || !activeUid) {
      await SweetAlert.fire('Login Diperlukan', 'Silakan login terlebih dahulu.', 'warning');
      return;
    }
    if (!activeSkema) return;
    if (!examTitle.trim()) {
      await SweetAlert.fire('Judul Kosong', 'Masukkan judul paket ujian FR.IA.05.', 'warning');
      return;
    }
    if (selectedExamBankObjects.length === 0) {
      await SweetAlert.fire('Soal Belum Dipilih', 'Pilih minimal 1 soal dari Bank Soal untuk paket ujian ini.', 'warning');
      return;
    }

    const jadwal = jadwalList.find((j) => j.id === examJadwalId) || jadwalList[0];
    const examId = editingExamId || sanitizeSafeId(`EXAM_IA05_${Date.now()}`, `EXAM_${Date.now()}`);

    const safeQuestions: IA05SafeExamQuestion[] = selectedExamBankObjects.map((q) => ({
      id: q.id,
      unitId: q.unitId,
      kodeUnit: q.kodeUnit,
      judulUnit: q.judulUnit,
      elemenId: q.elemenId,
      kodeElemen: q.kodeElemen,
      kukId: q.kukId,
      kodeKuk: q.kodeKuk,
      deskripsiKuk: q.deskripsiKuk,
      tipe: q.tipe,
      pertanyaan: q.pertanyaan,
      opsiList: q.opsiList,
      bobot: q.bobot,
      tingkatKesulitan: q.tingkatKesulitan
    }));

    const keyItems: IA05ExamKeyItem[] = selectedExamBankObjects.map((q) => ({
      questionId: q.id,
      tipe: q.tipe,
      kunciJawaban: q.kunciJawaban,
      rubrikUraian: q.rubrikUraian,
      bobot: q.bobot
    }));

    const pkg: IA05ExamPackage = {
      id: examId,
      skemaId: activeSkema.id,
      kodeSkema: activeSkema.kodeSkema,
      namaSkema: activeSkema.namaSkema,
      kodeMuk: activeMuk?.kodeMuk || '',
      kodeInstrumen: activeIa05MukInstrument?.kodeInstrumen || 'FR.IA.05-01',
      jadwalId: jadwal?.id || examJadwalId || 'JDW_DEFAULT',
      kodeJadwal: jadwal?.kodeJadwal || 'JDW-LSP-01',
      namaJadwal: jadwal?.namaKegiatan || 'Uji Kompetensi',
      tuk: jadwal?.tuk || 'TUK Kampus UNINDRA',
      asesorName: currentUser?.name || jadwal?.asesorName || 'Asesor Kompetensi',
      judulUjian: examTitle.trim(),
      petunjukUjian: examInstructions.trim(),
      durasiMenit: Math.max(1, Math.min(300, Number(examDuration) || 60)),
      passingGrade: Math.max(0, Math.min(100, Number(examPassingGrade) || 70)),
      acakSoal: examAcakSoal,
      status: examStatus,
      questions: safeQuestions,
      totalSoal: safeQuestions.length,
      totalBobot: packageTotalBobot
    };

    setIsSavingExam(true);
    try {
      await saveIA05ExamPackageWithKeys({
        exam: pkg,
        keys: keyItems,
        ownerUid: activeUid
      });
      resetExamBuilder();
      await SweetAlert.fire(
        'Paket Ujian Tersimpan',
        examStatus === 'Diterbitkan'
          ? 'Paket ujian diterbitkan tanpa menyertakan kunci jawaban dan siap dikerjakan Asesi.'
          : 'Paket ujian berhasil disimpan sebagai Draft/Ditutup.',
        'success'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan paket ujian';
      await SweetAlert.fire('Gagal', msg, 'error');
    } finally {
      setIsSavingExam(false);
    }
  };

  // ==========================================
  // TAB 3: UJIAN TERTULIS (ASESI RUNNER)
  // ==========================================
  const matchedAsesiRecord = useMemo(() => {
    const emailLower = (currentUser?.email || '').toLowerCase();
    return (
      asesiList.find((a) => a.id === currentUser?.asesiId) ||
      asesiList.find((a) => emailLower && a.email.toLowerCase() === emailLower) ||
      submissions.find((s) => s.asesiId === currentUser?.asesiId) ||
      asesiList[0]
    );
  }, [asesiList, submissions, currentUser]);

  const activeAsesiId =
    currentUser?.asesiId ||
    (matchedAsesiRecord && 'asesiId' in matchedAsesiRecord
      ? matchedAsesiRecord.asesiId
      : matchedAsesiRecord?.id) ||
    currentUser?.id ||
    'ASI-2026-001';

  const activeAsesiName =
    currentUser?.name ||
    (matchedAsesiRecord && 'nama' in matchedAsesiRecord
      ? matchedAsesiRecord.nama
      : matchedAsesiRecord && 'namaLengkap' in matchedAsesiRecord
        ? matchedAsesiRecord.namaLengkap
        : 'Asesi');

  const publishedExams = useMemo(
    () => exams.filter((ex) => ex.status === 'Diterbitkan'),
    [exams]
  );

  const [activeRunnerExamId, setActiveRunnerExamId] = useState<string | null>(null);
  const [activeAttempt, setActiveAttempt] = useState<IA05ExamAttempt | null>(null);
  const [draftAnswers, setDraftAnswers] = useState<Record<string, string>>({});
  const [currentQIdx, setCurrentQIdx] = useState<number>(0);
  const [remainingSec, setRemainingSec] = useState<number>(0);
  const [autosaveStatus, setAutosaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [lastAutosavedLabel, setLastAutosavedLabel] = useState<string>('');
  const [isStartingExam, setIsStartingExam] = useState(false);
  const [isSubmittingExam, setIsSubmittingExam] = useState(false);

  const activeRunnerExam = useMemo(
    () => exams.find((ex) => ex.id === activeRunnerExamId) || null,
    [exams, activeRunnerExamId]
  );

  const orderedRunnerQuestions: IA05SafeExamQuestion[] = useMemo(() => {
    if (!activeRunnerExam) return [];
    if (!activeRunnerExam.acakSoal || !activeAttempt) return activeRunnerExam.questions;
    return seededShuffle(activeRunnerExam.questions, activeAttempt.id);
  }, [activeRunnerExam, activeAttempt]);

  const buildAnswersArrayFromMap = useCallback(
    (exam: IA05ExamPackage, map: Record<string, string>): IA05AnswerItem[] =>
      exam.questions.map((q) => ({
        questionId: q.id,
        jawabanAsesi: map[q.id] || '',
        skorDiperoleh: 0,
        bobotMaksimal: q.bobot,
        isAutoGraded: q.tipe !== 'Uraian',
        isBenar: false,
        catatanAsesor: '',
        sudahDinilai: false
      })),
    []
  );

  const performAutosave = useCallback(
    async (attempt: IA05ExamAttempt, exam: IA05ExamPackage, map: Record<string, string>, submit = false) => {
      if (attempt.status !== 'Sedang Mengerjakan') return;
      setAutosaveStatus('saving');
      try {
        const updated = await autosaveOrSubmitIA05Attempt({
          attempt,
          answers: buildAnswersArrayFromMap(exam, map),
          submit
        });
        setActiveAttempt(updated);
        setAutosaveStatus('saved');
        setLastAutosavedLabel(new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
        if (submit) {
          try {
            localStorage.removeItem(`${ATTEMPT_DRAFT_PREFIX}${attempt.id}`);
          } catch {
            // ignore
          }
        }
      } catch {
        setAutosaveStatus('error');
      }
    },
    [buildAnswersArrayFromMap]
  );

  const handleStartOrResumeExam = async (exam: IA05ExamPackage) => {
    if (!activeSessionReady || !activeUid) {
      await SweetAlert.fire('Login Diperlukan', 'Silakan login terlebih dahulu untuk memulai ujian berbasis server.', 'warning');
      return;
    }
    setIsStartingExam(true);
    try {
      const existing = attempts.find(
        (a) => a.examId === exam.id && a.asesiUid === activeUid && a.asesiId === activeAsesiId
      ) || attempts.find((a) => a.examId === exam.id && a.asesiUid === activeUid);

      const started = await startIA05AttemptWithServerTimer({
        exam,
        asesiId: activeAsesiId,
        asesiName: activeAsesiName,
        asesiUid: activeUid,
        existingAttempt: existing
      });

      const mergedMap: Record<string, string> = {};
      started.answers.forEach((a) => {
        mergedMap[a.questionId] = a.jawabanAsesi || '';
      });
      try {
        const localRaw = localStorage.getItem(`${ATTEMPT_DRAFT_PREFIX}${started.id}`);
        if (localRaw && started.status === 'Sedang Mengerjakan') {
          const parsed = JSON.parse(localRaw) as Record<string, string>;
          Object.entries(parsed).forEach(([k, v]) => {
            if (typeof v === 'string' && v.length > (mergedMap[k] || '').length) {
              mergedMap[k] = v;
            }
          });
        }
      } catch {
        // ignore local draft errors
      }

      setActiveRunnerExamId(exam.id);
      setActiveAttempt(started);
      setDraftAnswers(mergedMap);
      setCurrentQIdx(0);
      setAutosaveStatus('saved');
      setLastAutosavedLabel(new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memulai sesi ujian';
      await SweetAlert.fire('Gagal Memulai Ujian', msg, 'error');
    } finally {
      setIsStartingExam(false);
    }
  };

  // Sync live attempt updates from Google Sheets if graded externally
  useEffect(() => {
    if (!activeAttempt) return;
    const latest = attempts.find((a) => a.id === activeAttempt.id);
    if (latest && latest.status !== activeAttempt.status) {
      setActiveAttempt((prev) =>
        prev
          ? {
              ...latest,
              serverOffsetMs: prev.serverOffsetMs
            }
          : latest
      );
    }
  }, [attempts, activeAttempt]);

  // Server-based countdown timer + automatic submit on timeout
  const autoSubmitTriggeredRef = useRef(false);
  useEffect(() => {
    autoSubmitTriggeredRef.current = false;
  }, [activeAttempt?.id]);

  useEffect(() => {
    if (!activeAttempt || !activeRunnerExam || activeAttempt.status !== 'Sedang Mengerjakan') {
      return;
    }

    const computeRemaining = (): number => {
      const startedMs = activeAttempt.startedAtMs || Date.now();
      const offset = activeAttempt.serverOffsetMs || 0;
      const deadlineMs = startedMs + activeRunnerExam.durasiMenit * 60 * 1000;
      const serverNowMs = Date.now() + offset;
      return Math.max(0, Math.floor((deadlineMs - serverNowMs) / 1000));
    };

    setRemainingSec(computeRemaining());

    const timer = window.setInterval(() => {
      const rem = computeRemaining();
      setRemainingSec(rem);
      if (rem <= 0 && !autoSubmitTriggeredRef.current) {
        autoSubmitTriggeredRef.current = true;
        performAutosave(activeAttempt, activeRunnerExam, draftAnswers, true);
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [activeAttempt, activeRunnerExam, draftAnswers, performAutosave]);

  // Debounced autosave (~1.5s after change)
  const answerDirtyRef = useRef(false);
  const handleChangeAsesiAnswer = (questionId: string, val: string) => {
    if (!activeAttempt || activeAttempt.status !== 'Sedang Mengerjakan' || remainingSec <= 0) return;
    answerDirtyRef.current = true;
    setDraftAnswers((prev) => {
      const next = { ...prev, [questionId]: val };
      try {
        localStorage.setItem(`${ATTEMPT_DRAFT_PREFIX}${activeAttempt.id}`, JSON.stringify(next));
      } catch {
        // ignore quota errors
      }
      return next;
    });
  };

  useEffect(() => {
    if (!activeAttempt || !activeRunnerExam || activeAttempt.status !== 'Sedang Mengerjakan') return;
    if (!answerDirtyRef.current) return;
    const t = window.setTimeout(() => {
      answerDirtyRef.current = false;
      performAutosave(activeAttempt, activeRunnerExam, draftAnswers, false);
    }, 1500);
    return () => window.clearTimeout(t);
  }, [draftAnswers, activeAttempt, activeRunnerExam, performAutosave]);

  // Periodic 20s autosave heartbeat
  useEffect(() => {
    if (!activeAttempt || !activeRunnerExam || activeAttempt.status !== 'Sedang Mengerjakan') return;
    const heartbeat = window.setInterval(() => {
      performAutosave(activeAttempt, activeRunnerExam, draftAnswers, false);
    }, 20000);
    return () => window.clearInterval(heartbeat);
  }, [activeAttempt, activeRunnerExam, draftAnswers, performAutosave]);

  const handleManualSubmitExam = async () => {
    if (!activeAttempt || !activeRunnerExam) return;
    const unanswered = activeRunnerExam.questions.filter(
      (q) => !(draftAnswers[q.id] || '').trim()
    ).length;

    const confirm = await SweetAlert.fire({
      title: 'Kumpulkan Jawaban Ujian?',
      text:
        unanswered > 0
          ? `Masih ada ${unanswered} soal yang belum diisi. Yakin ingin mengumpulkan sekarang?`
          : 'Semua soal telah dijawab. Jawaban akan dikunci dan dikirim ke Asesor.',
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Ya, Kumpulkan',
      cancelButtonText: 'Periksa Lagi'
    });
    if (!confirm.isConfirmed) return;

    setIsSubmittingExam(true);
    try {
      await performAutosave(activeAttempt, activeRunnerExam, draftAnswers, true);
      await SweetAlert.fire(
        'Ujian Terkirim',
        'Lembar jawaban Anda telah tersimpan aman dan diteruskan ke Asesor untuk penilaian.',
        'success'
      );
    } finally {
      setIsSubmittingExam(false);
    }
  };

  // ==========================================
  // TAB 4: KOREKSI & PENILAIAN (ASESOR)
  // ==========================================
  const [selectedAttemptId, setSelectedAttemptId] = useState<string>('');
  const [loadedKeyBundle, setLoadedKeyBundle] = useState<IA05ExamKeyBundle | null>(null);
  const [gradingAnswers, setGradingAnswers] = useState<IA05AnswerItem[]>([]);
  const [gradingFeedback, setGradingFeedback] = useState<string>('');
  const [gradingRekomendasi, setGradingRekomendasi] = useState<'Proses' | 'Kompeten' | 'Belum Kompeten'>('Proses');
  const [gradingSig, setGradingSig] = useState<string>('');
  const [isLoadingKeys, setIsLoadingKeys] = useState(false);
  const [isSavingGrade, setIsSavingGrade] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  const selectedAttempt = useMemo(
    () => attempts.find((a) => a.id === selectedAttemptId) || attempts[0] || null,
    [attempts, selectedAttemptId]
  );

  const selectedAttemptExam = useMemo(
    () => (selectedAttempt ? exams.find((e) => e.id === selectedAttempt.examId) || null : null),
    [exams, selectedAttempt]
  );

  useEffect(() => {
    if (isAsesiRole || !selectedAttempt || !selectedAttemptExam || !activeSessionReady) {
      setLoadedKeyBundle(null);
      return;
    }

    let cancelled = false;
    setIsLoadingKeys(true);
    getIA05ExamKeys(selectedAttemptExam.id)
      .then((bundle) => {
        if (cancelled) return;
        setLoadedKeyBundle(bundle);
        if (bundle) {
          const auto = autoGradeObjectiveAnswers(
            selectedAttemptExam,
            bundle,
            selectedAttempt.answers
          );
          setGradingAnswers(auto.gradedAnswers);
          setGradingRekomendasi(
            selectedAttempt.rekomendasi !== 'Proses'
              ? selectedAttempt.rekomendasi
              : auto.hasEssay && !auto.allEssaysGraded
                ? 'Proses'
                : auto.nilaiPersen >= selectedAttemptExam.passingGrade
                  ? 'Kompeten'
                  : 'Belum Kompeten'
          );
        } else {
          setGradingAnswers(selectedAttempt.answers);
          setGradingRekomendasi(selectedAttempt.rekomendasi);
        }
        setGradingFeedback(selectedAttempt.umpanBalikAsesor || '');
        setGradingSig(selectedAttempt.tandaTanganAsesor || '');
      })
      .finally(() => {
        if (!cancelled) setIsLoadingKeys(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isAsesiRole, selectedAttempt, selectedAttemptExam, activeSessionReady]);

  const gradingSummary = useMemo(() => {
    if (!selectedAttemptExam) {
      return { skorObjektif: 0, skorUraian: 0, skorTotal: 0, totalBobot: 0, nilaiPersen: 0, hasEssay: false, ungradedEssays: 0 };
    }
    const qMap = new Map<string, IA05SafeExamQuestion>(
      selectedAttemptExam.questions.map((q): [string, IA05SafeExamQuestion] => [q.id, q])
    );
    let skorObjektif = 0;
    let skorUraian = 0;
    let totalBobot = 0;
    let hasEssay = false;
    let ungradedEssays = 0;

    gradingAnswers.forEach((a) => {
      const q = qMap.get(a.questionId);
      totalBobot += a.bobotMaksimal;
      if (q?.tipe === 'Uraian' || !a.isAutoGraded) {
        hasEssay = true;
        skorUraian += a.skorDiperoleh;
        if (!a.sudahDinilai) ungradedEssays += 1;
      } else {
        skorObjektif += a.skorDiperoleh;
      }
    });

    const skorTotal = skorObjektif + skorUraian;
    const nilaiPersen = totalBobot > 0 ? Math.min(100, Math.round((skorTotal / totalBobot) * 100)) : 0;
    return { skorObjektif, skorUraian, skorTotal, totalBobot, nilaiPersen, hasEssay, ungradedEssays };
  }, [gradingAnswers, selectedAttemptExam]);

  const handleUpdateEssayGrade = (questionId: string, score: number, note?: string) => {
    setGradingAnswers((prev) =>
      prev.map((a) => {
        if (a.questionId !== questionId) return a;
        const clampedScore = Math.max(0, Math.min(a.bobotMaksimal, Math.round(score)));
        return {
          ...a,
          skorDiperoleh: clampedScore,
          isBenar: clampedScore >= a.bobotMaksimal * 0.6,
          catatanAsesor: note !== undefined ? note : a.catatanAsesor,
          sudahDinilai: true
        };
      })
    );
  };

  const handleSaveGrading = async (finalize: boolean) => {
    if (!selectedAttempt || !selectedAttemptExam) return;
    if (finalize && gradingSummary.ungradedEssays > 0) {
      await SweetAlert.fire(
        'Soal Uraian Belum Selesai Dinilai',
        `Masih terdapat ${gradingSummary.ungradedEssays} soal uraian yang belum diberikan skor manual.`,
        'warning'
      );
      return;
    }

    const finalRekom: 'Proses' | 'Kompeten' | 'Belum Kompeten' = finalize
      ? gradingRekomendasi === 'Proses'
        ? gradingSummary.nilaiPersen >= selectedAttemptExam.passingGrade
          ? 'Kompeten'
          : 'Belum Kompeten'
        : gradingRekomendasi
      : 'Proses';

    setIsSavingGrade(true);
    try {
      await gradeIA05Attempt({
        attempt: selectedAttempt,
        answers: gradingAnswers,
        exam: selectedAttemptExam,
        rekomendasi: finalRekom,
        umpanBalikAsesor: gradingFeedback,
        tandaTanganAsesor: gradingSig,
        status: finalize ? 'Selesai Dinilai' : 'Menunggu Koreksi Uraian'
      });
      await SweetAlert.fire(
        finalize ? 'Penilaian Difinalisasi' : 'Progres Koreksi Tersimpan',
        finalize
          ? `Keputusan akhir (${finalRekom}) dan skor ${gradingSummary.nilaiPersen}% telah disimpan.`
          : 'Skor objektif & koreksi uraian sementara telah disimpan.',
        'success'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan penilaian';
      await SweetAlert.fire('Gagal', msg, 'error');
    } finally {
      setIsSavingGrade(false);
    }
  };

  const handleExportPdf = async (attempt: IA05ExamAttempt, exam: IA05ExamPackage) => {
    setIsExportingPdf(true);
    try {
      await exportIa05Pdf(attempt, exam, isAsesiRole ? null : loadedKeyBundle);
    } finally {
      setIsExportingPdf(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-50 text-[#0D6EFD] border border-blue-200">
                FR.IA.05 · BNSP
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                Kunci Jawaban Terisolasi & Timer Server
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-gray-900">
              FR.IA.05 — Pertanyaan Tertulis (Bank Soal, Paket Ujian & Evaluasi)
            </h2>
            <p className="text-xs text-gray-600">
              Terintegrasi dengan Master MUK (Unit Kompetensi, Elemen & KUK), mendukung Pilihan Ganda, Benar/Salah, Isian Singkat (penilaian otomatis), dan Uraian (pemeriksaan manual Asesor).
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {activeSessionReady ? (
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
                <Cloud className="w-4 h-4 text-emerald-600" />
                <span>Google Sheets Terhubung: {activeEmail || activeUid}</span>
              </div>
            ) : (
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold">
                <CloudOff className="w-4 h-4 text-amber-600" />
                <span>Login Diperlukan untuk Sinkronisasi</span>
              </div>
            )}
          </div>
        </div>

        {firestoreError && (
          <div className="mt-3 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>Sinkronisasi database: {firestoreError}</span>
          </div>
        )}

        {/* Role-aware Tabs */}
        <div className="mt-4 pt-4 border-t border-gray-100 flex flex-wrap gap-2">
          {!isAsesiRole && (
            <>
              <button
                type="button"
                onClick={() => setActiveTab('bank-soal')}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors ${
                  activeTab === 'bank-soal'
                    ? 'bg-[#0D6EFD] text-white shadow-sm'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                <BookOpen className="w-4 h-4" />
                <span>Bank Soal (Master MUK)</span>
                <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-white/20">
                  {bankQuestions.length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('paket-ujian')}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors ${
                  activeTab === 'paket-ujian'
                    ? 'bg-[#0D6EFD] text-white shadow-sm'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                <Layers className="w-4 h-4" />
                <span>Paket Ujian</span>
                <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-white/20">
                  {exams.length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('koreksi')}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors ${
                  activeTab === 'koreksi'
                    ? 'bg-[#0D6EFD] text-white shadow-sm'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                <ClipboardCheck className="w-4 h-4" />
                <span>Koreksi & Penilaian</span>
                <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-white/20">
                  {attempts.length}
                </span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setActiveTab('ujian-asesi')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors ${
              activeTab === 'ujian-asesi'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            <Play className="w-4 h-4" />
            <span>{isAsesiRole ? 'Ujian Tertulis Saya' : 'Simulasi Ujian Asesi'}</span>
            <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-white/20">
              {publishedExams.length}
            </span>
          </button>
        </div>
      </div>

      {/* =========================================================
          TAB 1: BANK SOAL (ASESOR)
         ========================================================= */}
      {!isAsesiRole && activeTab === 'bank-soal' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Form Editor Soal */}
          <form
            onSubmit={handleSaveBankQuestion}
            className="lg:col-span-5 bg-white rounded-2xl border border-gray-200 shadow-sm p-5 space-y-4 h-fit"
          >
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div className="flex items-center gap-2">
                <Plus className="w-4 h-4 text-[#0D6EFD]" />
                <h3 className="text-sm font-bold text-gray-900">
                  {editingQuestionId ? 'Edit Butir Soal Bank' : 'Tambah Soal Baru ke Bank'}
                </h3>
              </div>
              <button
                type="button"
                onClick={handleGenerateStarterQuestions}
                disabled={isSavingQuestion || !activeUnit}
                className="px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-bold flex items-center gap-1 disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Auto-Draft 4 Tipe</span>
              </button>
            </div>

            {/* Skema & Master MUK */}
            <div className="space-y-2.5 text-xs">
              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  Skema Sertifikasi
                </label>
                <select
                  value={activeSkema?.id || ''}
                  onChange={(e) => setSelectedSkemaId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-gray-300 bg-white focus:ring-2 focus:ring-blue-500 outline-none"
                >
                  {skemaList.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.kodeSkema} - {s.namaSkema}
                    </option>
                  ))}
                </select>
                {activeMuk && (
                  <p className="mt-1 text-[11px] text-emerald-700 font-medium">
                    Master MUK: {activeMuk.kodeMuk} ({activeMuk.namaMuk})
                  </p>
                )}
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  Unit Kompetensi (Master MUK)
                </label>
                <select
                  value={activeUnit?.id || ''}
                  onChange={(e) => setSelectedUnitId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-gray-300 bg-white focus:ring-2 focus:ring-blue-500 outline-none"
                >
                  {unitList.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.kodeUnit} - {u.judulUnit}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    Elemen Kompetensi
                  </label>
                  <select
                    value={activeElemen?.id || ''}
                    onChange={(e) => setSelectedElemenId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-gray-300 bg-white outline-none"
                  >
                    {elemenList.length === 0 ? (
                      <option value="">Umum Unit</option>
                    ) : (
                      elemenList.map((el) => (
                        <option key={el.id} value={el.id}>
                          {el.kodeElemen} - {el.namaElemen}
                        </option>
                      ))
                    )}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    KUK (Kriteria Unjuk Kerja)
                  </label>
                  <select
                    value={activeKuk?.id || ''}
                    onChange={(e) => setSelectedKukId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-gray-300 bg-white outline-none"
                  >
                    {kukList.length === 0 ? (
                      <option value="">Umum Elemen</option>
                    ) : (
                      kukList.map((k) => (
                        <option key={k.id} value={k.id}>
                          {k.kodeKuk} - {k.deskripsi}
                        </option>
                      ))
                    )}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div className="col-span-2">
                  <label className="block font-semibold text-gray-700 mb-1">
                    Tipe Pertanyaan
                  </label>
                  <select
                    value={qTipe}
                    onChange={(e) => {
                      const next = e.target.value as IA05QuestionType;
                      setQTipe(next);
                      setQKunci(next === 'Benar / Salah' ? 'Benar' : '');
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-gray-300 bg-white font-semibold outline-none"
                  >
                    {QUESTION_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    Bobot Skor
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={qBobot}
                    onChange={(e) => setQBobot(Number(e.target.value) || 10)}
                    className="w-full px-3 py-2 rounded-xl border border-gray-300 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  Tingkat Kesulitan
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['Dasar', 'Menengah', 'Lanjut'] as const).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setQKesulitan(lvl)}
                      className={`py-1.5 rounded-xl border text-xs font-semibold ${
                        qKesulitan === lvl
                          ? 'bg-blue-50 border-[#0D6EFD] text-[#0D6EFD]'
                          : 'bg-white border-gray-200 text-gray-600'
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  Teks Pertanyaan Tertulis
                </label>
                <textarea
                  rows={3}
                  maxLength={1000}
                  value={qPertanyaan}
                  onChange={(e) => setQPertanyaan(e.target.value)}
                  placeholder="Tuliskan pertanyaan berbasis KUK..."
                  className="w-full px-3 py-2 rounded-xl border border-gray-300 focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>

              {/* Dynamic Answer Key Editor */}
              {qTipe === 'Pilihan Ganda' && (
                <div className="space-y-2 p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-800 flex items-center gap-1">
                      <Lock className="w-3.5 h-3.5 text-emerald-600" />
                      Opsi & Kunci Jawaban Benar
                    </span>
                    {qOpsiList.length < 6 && (
                      <button
                        type="button"
                        onClick={() => setQOpsiList((p) => [...p, ''])}
                        className="text-[11px] font-bold text-[#0D6EFD]"
                      >
                        + Opsi
                      </button>
                    )}
                  </div>
                  {qOpsiList.map((opt, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="pg_key"
                        checked={Boolean(opt.trim()) && qKunci === opt.trim()}
                        onChange={() => setQKunci(opt.trim())}
                        title="Tandai sebagai kunci jawaban benar"
                      />
                      <span className="text-[11px] font-bold text-gray-500 w-4">
                        {String.fromCharCode(65 + idx)}.
                      </span>
                      <input
                        type="text"
                        maxLength={250}
                        value={opt}
                        onChange={(e) => {
                          const val = e.target.value;
                          const wasKey = qKunci === opt.trim();
                          setQOpsiList((prev) => prev.map((x, i) => (i === idx ? val : x)));
                          if (wasKey) setQKunci(val.trim());
                        }}
                        placeholder={`Opsi ${String.fromCharCode(65 + idx)}`}
                        className="flex-1 px-2.5 py-1.5 rounded-lg border border-gray-300 bg-white text-xs outline-none"
                      />
                    </div>
                  ))}
                  <p className="text-[10px] text-gray-500">
                    Pilih tombol radio di sebelah kiri opsi untuk menetapkan kunci jawaban otomatis.
                  </p>
                </div>
              )}

              {qTipe === 'Benar / Salah' && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <span className="font-bold text-slate-800 flex items-center gap-1">
                    <Lock className="w-3.5 h-3.5 text-emerald-600" />
                    Kunci Jawaban Benar / Salah
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    {['Benar', 'Salah'].map((choice) => (
                      <button
                        key={choice}
                        type="button"
                        onClick={() => setQKunci(choice)}
                        className={`py-2 rounded-xl border font-bold text-xs ${
                          qKunci === choice
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'bg-white border-gray-300 text-gray-700'
                        }`}
                      >
                        {choice}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {qTipe === 'Isian Singkat' && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                  <label className="font-bold text-slate-800 flex items-center gap-1">
                    <Lock className="w-3.5 h-3.5 text-emerald-600" />
                    Kunci Jawaban Singkat (Auto-Grade)
                  </label>
                  <input
                    type="text"
                    maxLength={600}
                    value={qKunci}
                    onChange={(e) => setQKunci(e.target.value)}
                    placeholder="Contoh: SKKNI|Standar Kompetensi Kerja Nasional"
                    className="w-full px-3 py-2 rounded-lg border border-gray-300 bg-white text-xs outline-none"
                  />
                  <p className="text-[10px] text-gray-500">
                    Pisahkan alternatif jawaban benar dengan tanda | (tidak peka huruf besar/kecil).
                  </p>
                </div>
              )}

              {qTipe === 'Uraian' && (
                <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 space-y-1.5">
                  <label className="font-bold text-amber-900 flex items-center gap-1">
                    <Lock className="w-3.5 h-3.5 text-amber-700" />
                    Rubrik / Acuan Koreksi Manual Asesor
                  </label>
                  <textarea
                    rows={3}
                    maxLength={1000}
                    value={qRubrik}
                    onChange={(e) => setQRubrik(e.target.value)}
                    placeholder="Tuliskan poin jawaban yang diharapkan dan kriteria pembagian skor uraian..."
                    className="w-full px-3 py-2 rounded-lg border border-amber-300 bg-white text-xs outline-none"
                  />
                </div>
              )}

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="submit"
                  disabled={isSavingQuestion}
                  className="flex-1 py-2.5 rounded-xl bg-[#0D6EFD] hover:bg-blue-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  <span>{isSavingQuestion ? 'Menyimpan...' : editingQuestionId ? 'Perbarui Soal' : 'Simpan ke Bank Soal'}</span>
                </button>
                {editingQuestionId && (
                  <button
                    type="button"
                    onClick={resetQuestionEditor}
                    className="px-3.5 py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-xs"
                  >
                    Batal
                  </button>
                )}
              </div>
            </div>
          </form>

          {/* Daftar Bank Soal */}
          <div className="lg:col-span-7 bg-white rounded-2xl border border-gray-200 shadow-sm p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-gray-900">
                  Daftar Bank Soal ({filteredBankQuestions.length})
                </h3>
                <p className="text-[11px] text-gray-500">
                  Kunci jawaban & rubrik terisolasi penuh — hanya terlihat oleh Asesor pembuat.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={filterBankType}
                  onChange={(e) => setFilterBankType(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-gray-300 text-xs bg-white outline-none"
                >
                  <option value="ALL">Semua Tipe</option>
                  {QUESTION_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={filterBankSearch}
                  onChange={(e) => setFilterBankSearch(e.target.value)}
                  placeholder="Cari soal / KUK..."
                  className="px-2.5 py-1.5 rounded-lg border border-gray-300 text-xs outline-none w-40"
                />
              </div>
            </div>

            {filteredBankQuestions.length === 0 ? (
              <div className="p-8 text-center bg-gray-50 rounded-xl border border-dashed border-gray-300 space-y-2">
                <BookOpen className="w-8 h-8 text-gray-400 mx-auto" />
                <p className="text-xs font-semibold text-gray-700">
                  Belum ada soal di Bank Soal untuk skema {activeSkema?.namaSkema}.
                </p>
                <p className="text-[11px] text-gray-500">
                  Gunakan formulir di kiri atau klik "Auto-Draft 4 Tipe" untuk membuat soal berbasis Master MUK.
                </p>
              </div>
            ) : (
              <div className="space-y-3 max-h-[680px] overflow-y-auto pr-1">
                {filteredBankQuestions.map((q, idx) => (
                  <div
                    key={q.id}
                    className="p-3.5 rounded-xl border border-gray-200 hover:border-blue-300 bg-white space-y-2 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="px-2 py-0.5 rounded-md bg-gray-100 text-gray-700 text-[10px] font-bold">
                          #{idx + 1}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-blue-50 text-[#0D6EFD] text-[10px] font-bold">
                          {q.tipe}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                          Bobot: {q.bobot}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-medium">
                          {q.kodeUnit} · KUK {q.kodeKuk}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleLoadQuestionToEdit(q)}
                          className="p-1.5 rounded-lg text-blue-600 hover:bg-blue-50"
                          title="Edit Soal"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteQuestion(q)}
                          className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                          title="Hapus Soal"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <p className="text-xs font-medium text-gray-900">{q.pertanyaan}</p>

                    {q.tipe === 'Pilihan Ganda' && q.opsiList.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-[11px] pl-1">
                        {q.opsiList.map((o, oIdx) => {
                          const isKey = o.trim() === (q.kunciJawaban || '').trim();
                          return (
                            <div
                              key={oIdx}
                              className={`px-2 py-1 rounded-lg border ${
                                isKey
                                  ? 'bg-emerald-50 border-emerald-300 text-emerald-800 font-semibold'
                                  : 'bg-gray-50 border-gray-200 text-gray-600'
                              }`}
                            >
                              {String.fromCharCode(65 + oIdx)}. {o} {isKey ? '✓' : ''}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {q.tipe === 'Benar / Salah' && (
                      <p className="text-[11px] text-emerald-700 font-semibold">
                        Kunci Jawaban: {q.kunciJawaban}
                      </p>
                    )}

                    {q.tipe === 'Isian Singkat' && (
                      <p className="text-[11px] text-emerald-700 font-semibold">
                        Kunci Diterima: {q.kunciJawaban}
                      </p>
                    )}

                    {q.tipe === 'Uraian' && (
                      <p className="text-[11px] text-amber-800 bg-amber-50 px-2.5 py-1.5 rounded-lg border border-amber-200">
                        <strong>Rubrik:</strong> {q.rubrikUraian || 'Dinilai manual oleh Asesor'}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* =========================================================
          TAB 2: PAKET UJIAN (ASESOR)
         ========================================================= */}
      {!isAsesiRole && activeTab === 'paket-ujian' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={handleSaveExamPackage}
            className="lg:col-span-7 bg-white rounded-2xl border border-gray-200 shadow-sm p-5 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <h3 className="text-sm font-bold text-gray-900">
                {editingExamId ? 'Edit Paket Ujian FR.IA.05' : 'Rakit Paket Ujian Baru'}
              </h3>
              <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200">
                {selectedExamBankObjects.length} Soal · Total Bobot {packageTotalBobot}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  Skema Sertifikasi
                </label>
                <select
                  value={activeSkema?.id || ''}
                  onChange={(e) => setSelectedSkemaId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-gray-300 bg-white outline-none"
                >
                  {skemaList.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.kodeSkema} - {s.namaSkema}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  Jadwal Uji Kompetensi
                </label>
                <select
                  value={examJadwalId}
                  onChange={(e) => setExamJadwalId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-gray-300 bg-white outline-none"
                >
                  {jadwalList.length === 0 ? (
                    <option value="JDW-LSP-01">JDW-LSP-01 - Jadwal Reguler</option>
                  ) : (
                    jadwalList.map((j) => (
                      <option key={j.id} value={j.id}>
                        {j.kodeJadwal} - {j.namaKegiatan} ({j.tanggalUji})
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block font-semibold text-gray-700 mb-1">
                  Judul Paket Ujian Tertulis
                </label>
                <input
                  type="text"
                  maxLength={250}
                  value={examTitle}
                  onChange={(e) => setExamTitle(e.target.value)}
                  placeholder={`Ujian Tertulis FR.IA.05 - ${activeSkema?.namaSkema || ''}`}
                  className="w-full px-3 py-2 rounded-xl border border-gray-300 outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  Durasi Server (Menit)
                </label>
                <input
                  type="number"
                  min={1}
                  max={300}
                  value={examDuration}
                  onChange={(e) => setExamDuration(Number(e.target.value) || 60)}
                  className="w-full px-3 py-2 rounded-xl border border-gray-300 outline-none"
                />
              </div>
              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  Ambang Batas Kompeten (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={examPassingGrade}
                  onChange={(e) => setExamPassingGrade(Number(e.target.value) || 70)}
                  className="w-full px-3 py-2 rounded-xl border border-gray-300 outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  Status Paket Ujian
                </label>
                <select
                  value={examStatus}
                  onChange={(e) => setExamStatus(e.target.value as IA05ExamPackage['status'])}
                  className="w-full px-3 py-2 rounded-xl border border-gray-300 bg-white font-semibold outline-none"
                >
                  <option value="Draft">Draft (Disembunyikan dari Asesi)</option>
                  <option value="Diterbitkan">Diterbitkan (Aktif di Dashboard Asesi)</option>
                  <option value="Ditutup">Ditutup</option>
                </select>
              </div>
              <div className="flex items-end pb-1.5">
                <label className="flex items-center gap-2 cursor-pointer font-semibold text-gray-700">
                  <input
                    type="checkbox"
                    checked={examAcakSoal}
                    onChange={(e) => setExamAcakSoal(e.target.checked)}
                    className="w-4 h-4 rounded text-[#0D6EFD]"
                  />
                  <span>Acak Urutan Soal per Asesi</span>
                </label>
              </div>

              <div className="sm:col-span-2">
                <label className="block font-semibold text-gray-700 mb-1">
                  Petunjuk Pengerjaan Ujian
                </label>
                <textarea
                  rows={2}
                  maxLength={3000}
                  value={examInstructions}
                  onChange={(e) => setExamInstructions(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-gray-300 outline-none"
                />
              </div>
            </div>

            {/* Pilih Butir Soal dari Bank Soal */}
            <div className="space-y-2 border-t border-gray-100 pt-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-gray-800">
                  Pilih Butir Soal dari Bank Soal ({filteredBankQuestions.length} tersedia)
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedBankIds(filteredBankQuestions.map((q) => q.id))}
                    className="text-[11px] font-bold text-[#0D6EFD]"
                  >
                    Pilih Semua
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedBankIds([])}
                    className="text-[11px] font-bold text-gray-500"
                  >
                    Kosongkan
                  </button>
                </div>
              </div>

              <div className="max-h-64 overflow-y-auto space-y-1.5 border border-gray-200 rounded-xl p-2.5 bg-gray-50">
                {filteredBankQuestions.length === 0 ? (
                  <p className="text-xs text-gray-500 text-center py-4">
                    Belum ada soal untuk skema ini. Tambahkan soal di tab Bank Soal terlebih dahulu.
                  </p>
                ) : (
                  filteredBankQuestions.map((q) => {
                    const checked = selectedBankIds.includes(q.id);
                    return (
                      <label
                        key={q.id}
                        className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer text-xs transition-colors ${
                          checked
                            ? 'bg-blue-50 border-blue-300'
                            : 'bg-white border-gray-200 hover:bg-gray-100/60'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedBankIds((prev) => [...prev, q.id]);
                            } else {
                              setSelectedBankIds((prev) => prev.filter((id) => id !== q.id));
                            }
                          }}
                          className="mt-0.5 w-4 h-4 rounded text-[#0D6EFD]"
                        />
                        <div className="flex-1 space-y-0.5">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-bold text-[#0D6EFD]">{q.tipe}</span>
                            <span className="text-gray-400">·</span>
                            <span className="font-semibold text-gray-700">{q.kodeUnit}</span>
                            <span className="text-gray-400">·</span>
                            <span className="text-emerald-700 font-bold">Bobot {q.bobot}</span>
                          </div>
                          <p className="text-gray-800 line-clamp-2">{q.pertanyaan}</p>
                        </div>
                      </label>
                    );
                  })
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={isSavingExam}
                className="flex-1 py-2.5 rounded-xl bg-[#0D6EFD] hover:bg-blue-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>
                  {isSavingExam
                    ? 'Menyimpan Paket & Mengisolasi Kunci...'
                    : editingExamId
                      ? 'Perbarui Paket Ujian'
                      : 'Simpan & Terbitkan Paket Ujian'}
                </span>
              </button>
              {editingExamId && (
                <button
                  type="button"
                  onClick={resetExamBuilder}
                  className="px-3.5 py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-xs"
                >
                  Batal
                </button>
              )}
            </div>
          </form>

          {/* Daftar Paket Ujian Tersimpan */}
          <div className="lg:col-span-5 bg-white rounded-2xl border border-gray-200 shadow-sm p-5 space-y-4">
            <div className="border-b border-gray-100 pb-3">
              <h3 className="text-sm font-bold text-gray-900">
                Paket Ujian Terdaftar ({exams.length})
              </h3>
              <p className="text-[11px] text-gray-500">
                Paket berstatus <strong>Diterbitkan</strong> otomatis muncul di Dashboard Asesi tanpa membawa kunci jawaban.
              </p>
            </div>

            {exams.length === 0 ? (
              <div className="p-6 text-center bg-gray-50 rounded-xl border border-dashed border-gray-300 text-xs text-gray-500">
                Belum ada paket ujian FR.IA.05 yang dirakit.
              </div>
            ) : (
              <div className="space-y-3 max-h-[600px] overflow-y-auto pr-1">
                {exams.map((ex) => (
                  <div
                    key={ex.id}
                    className="p-3.5 rounded-xl border border-gray-200 space-y-2 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold mb-1 ${
                            ex.status === 'Diterbitkan'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : ex.status === 'Ditutup'
                                ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                : 'bg-amber-50 text-amber-700 border border-amber-200'
                          }`}
                        >
                          {ex.status}
                        </span>
                        <h4 className="font-bold text-gray-900">{ex.judulUjian}</h4>
                        <p className="text-[11px] text-gray-500">{ex.namaSkema}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleEditExam(ex)}
                        className="px-2.5 py-1 rounded-lg bg-blue-50 text-[#0D6EFD] font-bold text-[11px] hover:bg-blue-100 shrink-0"
                      >
                        Edit
                      </button>
                    </div>
                    <div className="flex items-center gap-3 text-[11px] text-gray-600 flex-wrap">
                      <span>{ex.totalSoal} Soal</span>
                      <span>·</span>
                      <span>{ex.durasiMenit} Menit</span>
                      <span>·</span>
                      <span>Bobot {ex.totalBobot}</span>
                      <span>·</span>
                      <span>PG {ex.passingGrade}%</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* =========================================================
          TAB 3: UJIAN TERTULIS (ASESI RUNNER)
         ========================================================= */}
      {activeTab === 'ujian-asesi' && (
        <div className="space-y-5">
          {/* Active Exam Runner */}
          {activeRunnerExam && activeAttempt ? (
            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
              {/* Top Runner Header with Server Timer & Autosave Badge */}
              <div className="p-4 sm:p-5 bg-slate-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-[11px] text-blue-200 font-semibold">
                    <span>FR.IA.05 PERTANYAAN TERTULIS</span>
                    <span>·</span>
                    <span>{activeRunnerExam.namaSkema}</span>
                  </div>
                  <h3 className="text-base font-bold">{activeRunnerExam.judulUjian}</h3>
                  <p className="text-[11px] text-slate-300">
                    Peserta: {activeAttempt.asesiName} ({activeAttempt.asesiId})
                  </p>
                </div>

                <div className="flex items-center gap-3 flex-wrap">
                  {activeAttempt.status === 'Sedang Mengerjakan' && (
                    <>
                      <div className="px-3 py-1.5 rounded-xl bg-white/10 border border-white/15 text-[11px] flex items-center gap-1.5">
                        <RefreshCw
                          className={`w-3.5 h-3.5 ${
                            autosaveStatus === 'saving' ? 'animate-spin text-amber-300' : 'text-emerald-300'
                          }`}
                        />
                        <span>
                          {autosaveStatus === 'saving'
                            ? 'Menyimpan...'
                            : autosaveStatus === 'error'
                              ? 'Mode cadangan lokal'
                              : `Tersimpan otomatis ${lastAutosavedLabel}`}
                        </span>
                      </div>

                      <div
                        className={`px-3.5 py-1.5 rounded-xl font-mono text-sm font-bold flex items-center gap-1.5 ${
                          remainingSec <= 300
                            ? 'bg-rose-600 text-white animate-pulse'
                            : 'bg-emerald-600 text-white'
                        }`}
                      >
                        <Clock className="w-4 h-4" />
                        <span>{formatCountdown(remainingSec)}</span>
                      </div>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setActiveRunnerExamId(null);
                      setActiveAttempt(null);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold"
                  >
                    Daftar Ujian
                  </button>
                </div>
              </div>

              {activeAttempt.status !== 'Sedang Mengerjakan' ? (
                <div className="p-6 space-y-4">
                  <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-600 text-white">
                        {activeAttempt.status}
                      </span>
                      <h4 className="text-sm font-bold text-emerald-950">
                        Jawaban Ujian Anda Telah Disimpan & Dikunci
                      </h4>
                      <p className="text-xs text-emerald-800">
                        {activeAttempt.status === 'Selesai Dinilai'
                          ? `Nilai Akhir: ${activeAttempt.nilaiPersen}% (${activeAttempt.skorTotal}/${activeAttempt.totalBobot}) · Rekomendasi: ${activeAttempt.rekomendasi}`
                          : 'Penilaian soal objektif dan pemeriksaan manual soal uraian sedang diproses oleh Asesor.'}
                      </p>
                      {activeAttempt.umpanBalikAsesor && (
                        <p className="text-xs text-gray-700 pt-1">
                          <strong>Umpan Balik Asesor:</strong> {activeAttempt.umpanBalikAsesor}
                        </p>
                      )}
                    </div>
                    {activeAttempt.status === 'Selesai Dinilai' && (
                      <button
                        type="button"
                        onClick={() => handleExportPdf(activeAttempt, activeRunnerExam)}
                        disabled={isExportingPdf}
                        className="px-4 py-2 rounded-xl bg-[#0D6EFD] text-white text-xs font-bold flex items-center gap-1.5 shrink-0"
                      >
                        <Download className="w-4 h-4" />
                        <span>Unduh Hasil FR.IA.05 PDF</span>
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
                  {/* Question Area */}
                  <div className="lg:col-span-8 space-y-4">
                    {activeRunnerExam.petunjukUjian && (
                      <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200 text-xs text-blue-900">
                        <strong>Petunjuk:</strong> {activeRunnerExam.petunjukUjian}
                      </div>
                    )}

                    {orderedRunnerQuestions[currentQIdx] && (() => {
                      const q = orderedRunnerQuestions[currentQIdx];
                      const currentVal = draftAnswers[q.id] || '';
                      return (
                        <div className="p-5 rounded-2xl border border-gray-200 bg-white space-y-4">
                          <div className="flex items-center justify-between gap-2 flex-wrap border-b border-gray-100 pb-3">
                            <div className="flex items-center gap-2">
                              <span className="px-2.5 py-1 rounded-lg bg-[#0D6EFD] text-white text-xs font-bold">
                                Soal {currentQIdx + 1} / {orderedRunnerQuestions.length}
                              </span>
                              <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold">
                                {q.tipe}
                              </span>
                            </div>
                            <span className="text-xs font-semibold text-gray-500">
                              {q.kodeUnit} · KUK {q.kodeKuk || '-'} · Bobot {q.bobot}
                            </span>
                          </div>

                          <p className="text-sm font-semibold text-gray-900 leading-relaxed whitespace-pre-wrap">
                            {q.pertanyaan}
                          </p>

                          {q.tipe === 'Pilihan Ganda' && (
                            <div className="space-y-2">
                              {q.opsiList.map((opt, oIdx) => {
                                const selected = currentVal === opt;
                                return (
                                  <button
                                    key={oIdx}
                                    type="button"
                                    disabled={remainingSec <= 0}
                                    onClick={() => handleChangeAsesiAnswer(q.id, opt)}
                                    className={`w-full text-left p-3.5 rounded-xl border text-xs flex items-center gap-3 transition-colors ${
                                      selected
                                        ? 'bg-blue-50 border-[#0D6EFD] text-blue-950 font-semibold'
                                        : 'bg-white border-gray-200 hover:bg-gray-50 text-gray-800'
                                    }`}
                                  >
                                    <span
                                      className={`w-6 h-6 rounded-full flex items-center justify-center font-bold text-[11px] shrink-0 ${
                                        selected
                                          ? 'bg-[#0D6EFD] text-white'
                                          : 'bg-gray-100 text-gray-600'
                                      }`}
                                    >
                                      {String.fromCharCode(65 + oIdx)}
                                    </span>
                                    <span>{opt}</span>
                                  </button>
                                );
                              })}
                            </div>
                          )}

                          {q.tipe === 'Benar / Salah' && (
                            <div className="grid grid-cols-2 gap-3">
                              {['Benar', 'Salah'].map((choice) => {
                                const selected = currentVal === choice;
                                return (
                                  <button
                                    key={choice}
                                    type="button"
                                    disabled={remainingSec <= 0}
                                    onClick={() => handleChangeAsesiAnswer(q.id, choice)}
                                    className={`py-3.5 rounded-xl border text-xs font-bold transition-colors ${
                                      selected
                                        ? 'bg-blue-50 border-[#0D6EFD] text-[#0D6EFD]'
                                        : 'bg-white border-gray-200 hover:bg-gray-50 text-gray-700'
                                    }`}
                                  >
                                    {choice}
                                  </button>
                                );
                              })}
                            </div>
                          )}

                          {q.tipe === 'Isian Singkat' && (
                            <div className="space-y-1.5">
                              <label className="text-xs font-semibold text-gray-700">
                                Jawaban Singkat Anda:
                              </label>
                              <input
                                type="text"
                                maxLength={500}
                                disabled={remainingSec <= 0}
                                value={currentVal}
                                onChange={(e) => handleChangeAsesiAnswer(q.id, e.target.value)}
                                placeholder="Ketik jawaban singkat dengan tepat..."
                                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                              />
                            </div>
                          )}

                          {q.tipe === 'Uraian' && (
                            <div className="space-y-1.5">
                              <label className="text-xs font-semibold text-gray-700">
                                Jawaban Uraian Lengkap Anda:
                              </label>
                              <textarea
                                rows={6}
                                maxLength={3000}
                                disabled={remainingSec <= 0}
                                value={currentVal}
                                onChange={(e) => handleChangeAsesiAnswer(q.id, e.target.value)}
                                placeholder="Jelaskan jawaban Anda secara sistematis berdasarkan konsep & praktik kompetensi..."
                                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-xs leading-relaxed focus:ring-2 focus:ring-blue-500 outline-none"
                              />
                              <p className="text-[11px] text-gray-400 text-right">
                                {currentVal.length} / 3000 karakter
                              </p>
                            </div>
                          )}

                          <div className="flex items-center justify-between pt-3 border-t border-gray-100">
                            <button
                              type="button"
                              disabled={currentQIdx === 0}
                              onClick={() => setCurrentQIdx((p) => Math.max(0, p - 1))}
                              className="px-4 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold disabled:opacity-40"
                            >
                              Sebelumnya
                            </button>

                            {currentQIdx < orderedRunnerQuestions.length - 1 ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setCurrentQIdx((p) =>
                                    Math.min(orderedRunnerQuestions.length - 1, p + 1)
                                  )
                                }
                                className="px-4 py-2 rounded-xl bg-[#0D6EFD] hover:bg-blue-700 text-white text-xs font-bold"
                              >
                                Soal Berikutnya
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={handleManualSubmitExam}
                                disabled={isSubmittingExam}
                                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5"
                              >
                                <Send className="w-3.5 h-3.5" />
                                <span>{isSubmittingExam ? 'Mengirim...' : 'Kumpulkan Ujian'}</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })()}
                  </div>

                  {/* Navigator & Submit */}
                  <div className="lg:col-span-4 space-y-4">
                    <div className="p-4 rounded-2xl border border-gray-200 bg-gray-50 space-y-3">
                      <h4 className="text-xs font-bold text-gray-800">
                        Navigasi Nomor Soal
                      </h4>
                      <div className="grid grid-cols-5 gap-2">
                        {orderedRunnerQuestions.map((q, idx) => {
                          const answered = Boolean((draftAnswers[q.id] || '').trim());
                          const isCurrent = idx === currentQIdx;
                          return (
                            <button
                              key={q.id}
                              type="button"
                              onClick={() => setCurrentQIdx(idx)}
                              className={`h-9 rounded-xl text-xs font-bold border transition-colors ${
                                isCurrent
                                  ? 'bg-[#0D6EFD] text-white border-[#0D6EFD]'
                                  : answered
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                                    : 'bg-white text-gray-600 border-gray-300 hover:bg-gray-100'
                              }`}
                            >
                              {idx + 1}
                            </button>
                          );
                        })}
                      </div>

                      <div className="pt-2 border-t border-gray-200 text-[11px] text-gray-600 space-y-1">
                        <div className="flex justify-between">
                          <span>Terjawab</span>
                          <strong className="text-emerald-700">
                            {orderedRunnerQuestions.filter((q) => Boolean((draftAnswers[q.id] || '').trim())).length} / {orderedRunnerQuestions.length}
                          </strong>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={handleManualSubmitExam}
                        disabled={isSubmittingExam}
                        className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                      >
                        <Send className="w-4 h-4" />
                        <span>{isSubmittingExam ? 'Mengirim Jawaban...' : 'Selesai & Kumpulkan Ujian'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5 space-y-4">
              <div className="border-b border-gray-100 pb-3">
                <h3 className="text-sm font-bold text-gray-900">
                  Daftar Paket Ujian Tertulis FR.IA.05 Tersedia ({publishedExams.length})
                </h3>
                <p className="text-[11px] text-gray-500">
                  Klik "Mulai / Lanjutkan Ujian" untuk mengerjakan pertanyaan tertulis dengan timer server dan penyimpanan otomatis.
                </p>
              </div>

              {publishedExams.length === 0 ? (
                <div className="p-8 text-center bg-gray-50 rounded-xl border border-dashed border-gray-300 space-y-2">
                  <FileText className="w-8 h-8 text-gray-400 mx-auto" />
                  <p className="text-xs font-semibold text-gray-700">
                    Belum ada paket ujian FR.IA.05 yang diterbitkan oleh Asesor.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {publishedExams.map((ex) => {
                    const existingAttempt = attempts.find(
                      (a) =>
                        a.examId === ex.id &&
                        activeUid &&
                        a.asesiUid === activeUid &&
                        a.asesiId === activeAsesiId
                    ) || attempts.find((a) => a.examId === ex.id && activeUid && a.asesiUid === activeUid);

                    return (
                      <div
                        key={ex.id}
                        className="p-4 rounded-2xl border border-gray-200 bg-white space-y-3 hover:border-blue-300 transition-colors"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-[#0D6EFD] border border-blue-200">
                              {ex.namaSkema}
                            </span>
                            <h4 className="text-sm font-bold text-gray-900 mt-1.5">
                              {ex.judulUjian}
                            </h4>
                            <p className="text-[11px] text-gray-500">
                              Asesor: {ex.asesorName} · {ex.tuk || 'TUK UNINDRA'}
                            </p>
                          </div>
                          {existingAttempt && (
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                                existingAttempt.status === 'Selesai Dinilai'
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : existingAttempt.status === 'Sedang Mengerjakan'
                                    ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                    : 'bg-blue-50 text-blue-700 border border-blue-200'
                              }`}
                            >
                              {existingAttempt.status}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-3 text-[11px] text-gray-600">
                          <span>{ex.totalSoal} Pertanyaan</span>
                          <span>·</span>
                          <span>{ex.durasiMenit} Menit</span>
                          <span>·</span>
                          <span>Passing Grade {ex.passingGrade}%</span>
                        </div>

                        {existingAttempt?.status === 'Selesai Dinilai' && (
                          <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center justify-between">
                            <span>
                              Nilai: <strong>{existingAttempt.nilaiPersen}%</strong> ({existingAttempt.rekomendasi})
                            </span>
                            <button
                              type="button"
                              onClick={() => handleExportPdf(existingAttempt, ex)}
                              className="text-[11px] font-bold text-[#0D6EFD] flex items-center gap-1"
                            >
                              <Download className="w-3.5 h-3.5" />
                              PDF
                            </button>
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() => handleStartOrResumeExam(ex)}
                          disabled={isStartingExam}
                          className="w-full py-2.5 rounded-xl bg-[#0D6EFD] hover:bg-blue-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
                        >
                          <Play className="w-4 h-4" />
                          <span>
                            {!existingAttempt
                              ? 'Mulai Ujian Tertulis'
                              : existingAttempt.status === 'Sedang Mengerjakan'
                                ? 'Lanjutkan Ujian (Timer Server)'
                                : 'Lihat Ringkasan Hasil'}
                          </span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* =========================================================
          TAB 4: KOREKSI & PENILAIAN (ASESOR)
         ========================================================= */}
      {!isAsesiRole && activeTab === 'koreksi' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Daftar Submisi Asesi */}
          <div className="lg:col-span-4 bg-white rounded-2xl border border-gray-200 shadow-sm p-4 space-y-3 h-fit">
            <h3 className="text-sm font-bold text-gray-900 border-b border-gray-100 pb-2.5">
              Lembar Jawaban Asesi ({attempts.length})
            </h3>
            {attempts.length === 0 ? (
              <p className="text-xs text-gray-500 py-6 text-center">
                Belum ada Asesi yang mengerjakan ujian FR.IA.05.
              </p>
            ) : (
              <div className="space-y-2 max-h-[640px] overflow-y-auto pr-1">
                {attempts.map((att) => {
                  const isSelected = selectedAttempt?.id === att.id;
                  return (
                    <button
                      key={att.id}
                      type="button"
                      onClick={() => setSelectedAttemptId(att.id)}
                      className={`w-full text-left p-3 rounded-xl border text-xs space-y-1 transition-colors ${
                        isSelected
                          ? 'bg-blue-50 border-[#0D6EFD]'
                          : 'bg-white border-gray-200 hover:bg-gray-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-gray-900">{att.asesiName}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            att.status === 'Selesai Dinilai'
                              ? 'bg-emerald-50 text-emerald-700'
                              : att.status === 'Terkirim' || att.status === 'Menunggu Koreksi Uraian'
                                ? 'bg-amber-50 text-amber-700'
                                : 'bg-gray-100 text-gray-600'
                          }`}
                        >
                          {att.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-gray-600 line-clamp-1">{att.judulUjian}</p>
                      <p className="text-[11px] font-semibold text-[#0D6EFD]">
                        Nilai: {att.nilaiPersen}% · {att.rekomendasi}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Panel Koreksi Otomatis + Manual Uraian */}
          <div className="lg:col-span-8 bg-white rounded-2xl border border-gray-200 shadow-sm p-5 space-y-4">
            {!selectedAttempt || !selectedAttemptExam ? (
              <div className="p-8 text-center text-xs text-gray-500">
                Pilih lembar jawaban Asesi di sebelah kiri untuk melakukan pemeriksaan otomatis & koreksi uraian.
              </div>
            ) : (
              <>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-3">
                  <div>
                    <h3 className="text-sm font-bold text-gray-900">
                      Koreksi Jawaban: {selectedAttempt.asesiName}
                    </h3>
                    <p className="text-xs text-gray-500">
                      {selectedAttemptExam.judulUjian} · Ambang Kompeten {selectedAttemptExam.passingGrade}%
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleExportPdf(selectedAttempt, selectedAttemptExam)}
                    disabled={isExportingPdf}
                    className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold flex items-center gap-1.5 shrink-0"
                  >
                    <Download className="w-4 h-4" />
                    <span>{isExportingPdf ? 'Mencetak...' : 'Cetak FR.IA.05 PDF'}</span>
                  </button>
                </div>

                {/* Skor Ringkas */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-blue-50 border border-blue-200">
                    <span className="text-[11px] text-blue-700 font-semibold">Skor Objektif (Auto)</span>
                    <p className="text-base font-bold text-blue-950">{gradingSummary.skorObjektif}</p>
                  </div>
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
                    <span className="text-[11px] text-amber-800 font-semibold">Skor Uraian (Manual)</span>
                    <p className="text-base font-bold text-amber-950">{gradingSummary.skorUraian}</p>
                  </div>
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                    <span className="text-[11px] text-emerald-700 font-semibold">Total Skor</span>
                    <p className="text-base font-bold text-emerald-950">
                      {gradingSummary.skorTotal} / {gradingSummary.totalBobot}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-100 border border-slate-200">
                    <span className="text-[11px] text-slate-600 font-semibold">Nilai Akhir (%)</span>
                    <p className="text-base font-bold text-slate-900">{gradingSummary.nilaiPersen}%</p>
                  </div>
                </div>

                {isLoadingKeys ? (
                  <p className="text-xs text-gray-500 py-4">Memuat kunci jawaban privat Asesor...</p>
                ) : (
                  <div className="space-y-3 max-h-[520px] overflow-y-auto pr-1">
                    {selectedAttemptExam.questions.map((q, idx) => {
                      const ans = gradingAnswers.find((a) => a.questionId === q.id);
                      const keyInfo = loadedKeyBundle?.keys.find((k) => k.questionId === q.id);
                      const isEssay = q.tipe === 'Uraian';

                      return (
                        <div
                          key={q.id}
                          className={`p-4 rounded-xl border space-y-2.5 text-xs ${
                            isEssay
                              ? 'border-amber-200 bg-amber-50/30'
                              : ans?.isBenar
                                ? 'border-emerald-200 bg-emerald-50/30'
                                : 'border-rose-200 bg-rose-50/30'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-gray-900">No. {idx + 1}</span>
                              <span className="px-2 py-0.5 rounded-md bg-white border border-gray-200 font-semibold text-[10px]">
                                {q.tipe}
                              </span>
                              <span className="text-[11px] text-gray-500">
                                {q.kodeUnit} · KUK {q.kodeKuk || '-'}
                              </span>
                            </div>
                            {!isEssay ? (
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 ${
                                  ans?.isBenar
                                    ? 'bg-emerald-600 text-white'
                                    : 'bg-rose-600 text-white'
                                }`}
                              >
                                {ans?.isBenar ? (
                                  <CheckCircle2 className="w-3 h-3" />
                                ) : (
                                  <XCircle className="w-3 h-3" />
                                )}
                                {ans?.isBenar ? `Benar (+${ans.skorDiperoleh})` : `Salah (0/${q.bobot})`}
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-600 text-white">
                                Koreksi Manual (Maks {q.bobot})
                              </span>
                            )}
                          </div>

                          <p className="font-semibold text-gray-900">{q.pertanyaan}</p>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <div className="p-2.5 rounded-lg bg-white border border-gray-200">
                              <span className="block text-[10px] font-bold text-gray-500 uppercase">
                                Jawaban Asesi
                              </span>
                              <p className="text-gray-900 mt-0.5 whitespace-pre-wrap">
                                {ans?.jawabanAsesi || '(Tidak dijawab)'}
                              </p>
                            </div>
                            <div className="p-2.5 rounded-lg bg-white border border-gray-200">
                              <span className="block text-[10px] font-bold text-emerald-700 uppercase">
                                {isEssay ? 'Rubrik Penilaian Asesor' : 'Kunci Jawaban Resmi'}
                              </span>
                              <p className="text-gray-800 mt-0.5 whitespace-pre-wrap">
                                {isEssay
                                  ? keyInfo?.rubrikUraian || 'Tidak ada rubrik khusus'
                                  : keyInfo?.kunciJawaban || '-'}
                              </p>
                            </div>
                          </div>

                          {isEssay && (
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                              <div>
                                <label className="block text-[11px] font-bold text-amber-900 mb-1">
                                  Skor Uraian (0 - {q.bobot})
                                </label>
                                <input
                                  type="number"
                                  min={0}
                                  max={q.bobot}
                                  value={ans?.skorDiperoleh ?? 0}
                                  onChange={(e) =>
                                    handleUpdateEssayGrade(q.id, Number(e.target.value) || 0)
                                  }
                                  className="w-full px-3 py-1.5 rounded-lg border border-amber-300 bg-white font-bold outline-none"
                                />
                              </div>
                              <div className="sm:col-span-2">
                                <label className="block text-[11px] font-bold text-amber-900 mb-1">
                                  Catatan Koreksi Asesor
                                </label>
                                <input
                                  type="text"
                                  maxLength={500}
                                  value={ans?.catatanAsesor || ''}
                                  onChange={(e) =>
                                    handleUpdateEssayGrade(
                                      q.id,
                                      ans?.skorDiperoleh ?? 0,
                                      e.target.value
                                    )
                                  }
                                  placeholder="Catatan penilaian uraian..."
                                  className="w-full px-3 py-1.5 rounded-lg border border-amber-300 bg-white outline-none"
                                />
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Keputusan K/BK & Tanda Tangan Asesor */}
                <div className="border-t border-gray-200 pt-4 space-y-3 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-gray-800 mb-1 flex items-center gap-1">
                        <Award className="w-4 h-4 text-[#0D6EFD]" />
                        Rekomendasi Kelulusan FR.IA.05
                      </label>
                      <select
                        value={gradingRekomendasi}
                        onChange={(e) =>
                          setGradingRekomendasi(
                            e.target.value as 'Proses' | 'Kompeten' | 'Belum Kompeten'
                          )
                        }
                        className="w-full px-3 py-2 rounded-xl border border-gray-300 bg-white font-bold outline-none"
                      >
                        <option value="Proses">Proses (Masih Menunggu Koreksi)</option>
                        <option value="Kompeten">Kompeten (K)</option>
                        <option value="Belum Kompeten">Belum Kompeten (BK)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-bold text-gray-800 mb-1">
                        Umpan Balik Asesor
                      </label>
                      <input
                        type="text"
                        maxLength={2000}
                        value={gradingFeedback}
                        onChange={(e) => setGradingFeedback(e.target.value)}
                        placeholder="Ringkasan pencapaian kompetensi tertulis..."
                        className="w-full px-3 py-2 rounded-xl border border-gray-300 outline-none"
                      />
                    </div>
                  </div>

                  <SignaturePad
                    label="Tanda Tangan Digital Asesor Kompetensi"
                    initialValue={gradingSig}
                    onSave={setGradingSig}
                  />

                  <div className="flex flex-wrap gap-2 pt-2">
                    <button
                      type="button"
                      disabled={isSavingGrade}
                      onClick={() => handleSaveGrading(false)}
                      className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs disabled:opacity-50"
                    >
                      Simpan Koreksi Sementara
                    </button>
                    <button
                      type="button"
                      disabled={isSavingGrade}
                      onClick={() => handleSaveGrading(true)}
                      className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{isSavingGrade ? 'Menyimpan...' : 'Finalisasi Penilaian (K/BK)'}</span>
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export const FRIA05Form: React.FC<FRIA05FormProps> = (props) => {
  const baseList = props.skemaList && props.skemaList.length > 0 ? props.skemaList : INITIAL_SKEMA;
  const scopedSkemaList = useMemo(() => {
    const res = getSkemasForRole(
      baseList,
      props.currentUser,
      props.asesorList || [],
      props.asesorSkemaList || []
    );
    return res.length > 0 ? res : baseList;
  }, [baseList, props.currentUser, props.asesorList, props.asesorSkemaList]);

  return (
    <IA05ErrorBoundary>
      <FRIA05FormContent {...props} skemaList={scopedSkemaList} />
    </IA05ErrorBoundary>
  );
};
