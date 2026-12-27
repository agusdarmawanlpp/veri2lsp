import React, { Component, ErrorInfo, ReactNode, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, User as FirebaseUser } from 'firebase/auth';
import {
  AlertTriangle,
  Calendar,
  CheckCheck,
  CheckCircle2,
  ClipboardList,
  Cloud,
  CloudOff,
  Download,
  FileCheck2,
  Lock,
  MessageSquareHeart,
  Printer,
  Save,
  Search,
  Send,
  ShieldCheck,
  Star,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  UserCheck,
  XCircle
} from 'lucide-react';
import { auth, googleAuthProvider } from '../../firebase';
import { INITIAL_ASESOR, INITIAL_SKEMA } from '../../data/mockData';
import {
  AK03FeedbackData,
  AK03KomponenItem,
  APL01Data,
  Asesi,
  Asesor,
  JadwalUji,
  SkemaSertifikasi,
  User
} from '../../types';
import {
  acknowledgeAK03FeedbackAsAsesor,
  buildAk03DocId,
  buildDefaultKomponenItems,
  deleteAK03FeedbackFromFirestore,
  saveAK03FeedbackAsAsesi,
  subscribeAK03Feedbacks
} from '../../utils/ak03Firestore';
import { exportAk03Pdf } from '../../utils/ak03PdfExport';
import { sanitizeSafeId } from '../../utils/ia01Firestore';
import { SignaturePad } from '../common/SignaturePad';
import { AlertType, SweetAlert } from '../common/SweetAlert';

interface AK03UmpanBalikFormProps {
  currentUser?: User | null;
  submissions?: APL01Data[];
  skemaList?: SkemaSertifikasi[];
  asesiList?: Asesi[];
  asesorList?: Asesor[];
  jadwalList?: JadwalUji[];
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

class AK03ErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  declare readonly props: Readonly<{ children: ReactNode }>;
  declare setState: (
    state: ErrorBoundaryState | ((prevState: Readonly<ErrorBoundaryState>) => ErrorBoundaryState)
  ) => void;
  state: ErrorBoundaryState = { hasError: false, errorMessage: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, errorMessage: error.message };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('AK03UmpanBalik ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="bg-white rounded-2xl border border-rose-200 p-6 space-y-3 text-xs">
          <div className="flex items-center gap-2 text-rose-700 font-bold text-sm">
            <AlertTriangle className="w-5 h-5" />
            <span>Terjadi Kesalahan Sinkronisasi Modul FR.AK.03 Umpan Balik Asesi</span>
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

const AK03_LOCAL_PREFIX = 'lsp_unindra_ak03_v1_';
const AK03_LOCAL_INDEX = 'lsp_unindra_ak03_index_v1';

const loadLocalAk03 = (docId: string): AK03FeedbackData | null => {
  try {
    const raw = localStorage.getItem(`${AK03_LOCAL_PREFIX}${docId}`);
    return raw ? (JSON.parse(raw) as AK03FeedbackData) : null;
  } catch {
    return null;
  }
};

const loadAllLocalAk03 = (): AK03FeedbackData[] => {
  try {
    const rawIdx = localStorage.getItem(AK03_LOCAL_INDEX);
    if (!rawIdx) return [];
    const ids = JSON.parse(rawIdx) as string[];
    if (!Array.isArray(ids)) return [];
    return ids.map((id) => loadLocalAk03(id)).filter((x): x is AK03FeedbackData => Boolean(x));
  } catch {
    return [];
  }
};

const saveLocalAk03 = (data: AK03FeedbackData): void => {
  try {
    localStorage.setItem(`${AK03_LOCAL_PREFIX}${data.id}`, JSON.stringify(data));
    const rawIdx = localStorage.getItem(AK03_LOCAL_INDEX);
    const ids: string[] = rawIdx ? JSON.parse(rawIdx) : [];
    if (!ids.includes(data.id)) {
      localStorage.setItem(AK03_LOCAL_INDEX, JSON.stringify([...ids, data.id]));
    }
  } catch {
    // ignore quota errors
  }
};

const removeLocalAk03 = (docId: string): void => {
  try {
    localStorage.removeItem(`${AK03_LOCAL_PREFIX}${docId}`);
    const rawIdx = localStorage.getItem(AK03_LOCAL_INDEX);
    if (rawIdx) {
      const ids = (JSON.parse(rawIdx) as string[]).filter((id) => id !== docId);
      localStorage.setItem(AK03_LOCAL_INDEX, JSON.stringify(ids));
    }
  } catch {
    // ignore storage errors
  }
};

const RATING_LABELS: Record<number, string> = {
  1: 'Sangat Kurang',
  2: 'Kurang Memuaskan',
  3: 'Cukup Baik',
  4: 'Memuaskan',
  5: 'Sangat Memuaskan'
};

const AK03UmpanBalikContent: React.FC<AK03UmpanBalikFormProps> = ({
  currentUser,
  submissions = [],
  skemaList = INITIAL_SKEMA,
  asesiList = [],
  asesorList = INITIAL_ASESOR,
  jadwalList = []
}) => {
  const isAsesiRole = currentUser?.role === 'asesi';
  const isPimpinanOrTuk =
    currentUser?.role === 'pimpinan' || currentUser?.role === 'adminTUK';
  const canAcknowledgeAsAsesor =
    currentUser?.role === 'asesor' || currentUser?.role === 'admin';

  const [activeTab, setActiveTab] = useState<'form' | 'review'>(() =>
    currentUser?.role === 'asesi' ? 'form' : 'review'
  );

  useEffect(() => {
    if (isAsesiRole) {
      setActiveTab('form');
    }
  }, [isAsesiRole]);

  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(() => auth.currentUser);
  const [isConnectingAuth, setIsConnectingAuth] = useState(false);
  const [firestoreError, setFirestoreError] = useState<string>('');
  const [firestoreRecords, setFirestoreRecords] = useState<Record<string, AK03FeedbackData>>({});
  const [localTick, setLocalTick] = useState(0);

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
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!firebaseUser) return;
    setFirestoreError('');
    const unsub = subscribeAK03Feedbacks(
      firebaseUser.uid,
      firebaseUser.email,
      (list) => {
        const next: Record<string, AK03FeedbackData> = {};
        list.forEach((rec) => {
          next[rec.id] = rec;
          saveLocalAk03(rec);
        });
        setFirestoreRecords(next);
      },
      (err) => {
        setFirestoreError(err.message);
      }
    );
    return () => unsub();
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
    const map = new Map<string, AK03FeedbackData>();
    loadAllLocalAk03().forEach((rec) => map.set(rec.id, rec));
    (Object.values(firestoreRecords) as AK03FeedbackData[]).forEach((rec) => map.set(rec.id, rec));
    return Array.from(map.values()).sort((a, b) =>
      (b.tanggalTandaTanganAsesi || b.tanggalAsesmen || '').localeCompare(
        a.tanggalTandaTanganAsesi || a.tanggalAsesmen || ''
      )
    );
  }, [firestoreRecords, localTick]);

  // Asesi candidates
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
    if (byId.size === 0 && currentUser) {
      byId.set(currentUser.asesiId || currentUser.id, {
        asesiId: currentUser.asesiId || currentUser.id,
        nama: currentUser.name,
        email: currentUser.email,
        skemaId: skemaList[0]?.id || 'SKM-001',
        namaSkema: skemaList[0]?.namaSkema || 'Skema Sertifikasi'
      });
    }
    return Array.from(byId.values());
  }, [submissions, asesiList, currentUser, skemaList]);

  const ownAsesiCandidate = useMemo(() => {
    if (!currentUser) return asesiCandidates[0];
    const emailLower = (currentUser.email || '').toLowerCase();
    return (
      asesiCandidates.find(
        (c) =>
          (currentUser.asesiId && c.asesiId === currentUser.asesiId) ||
          (emailLower && c.email.toLowerCase() === emailLower) ||
          c.nama.toLowerCase() === currentUser.name.toLowerCase()
      ) || asesiCandidates[0]
    );
  }, [asesiCandidates, currentUser]);

  const [selectedAsesiId, setSelectedAsesiId] = useState<string>(
    () =>
      ownAsesiCandidate?.asesiId ||
      asesiCandidates[0]?.asesiId ||
      'ASI-2026-001'
  );

  useEffect(() => {
    if (isAsesiRole && ownAsesiCandidate) {
      setSelectedAsesiId(ownAsesiCandidate.asesiId);
    }
  }, [isAsesiRole, ownAsesiCandidate]);

  const activeCandidate = useMemo(
    () =>
      asesiCandidates.find((c) => c.asesiId === selectedAsesiId) ||
      ownAsesiCandidate ||
      asesiCandidates[0],
    [asesiCandidates, selectedAsesiId, ownAsesiCandidate]
  );

  const [selectedSkemaId, setSelectedSkemaId] = useState<string>(
    () => activeCandidate?.skemaId || skemaList[0]?.id || 'SKM-001'
  );

  useEffect(() => {
    if (activeCandidate?.skemaId && skemaList.some((s) => s.id === activeCandidate.skemaId)) {
      setSelectedSkemaId(activeCandidate.skemaId);
    }
  }, [activeCandidate, skemaList]);

  const activeSkema = useMemo(
    () => skemaList.find((s) => s.id === selectedSkemaId) || skemaList[0] || INITIAL_SKEMA[0],
    [skemaList, selectedSkemaId]
  );

  const [selectedJadwalId, setSelectedJadwalId] = useState<string>(
    () => jadwalList[0]?.id || 'JDW-LSP-01'
  );

  const activeJadwal = useMemo(() => {
    return (
      jadwalList.find((j) => j.id === selectedJadwalId) ||
      jadwalList.find(
        (j) =>
          j.namaSkema.toLowerCase() === (activeSkema?.namaSkema || '').toLowerCase()
      ) ||
      jadwalList[0]
    );
  }, [jadwalList, selectedJadwalId, activeSkema]);

  const activeApl01 = useMemo(
    () =>
      submissions.find(
        (s) =>
          s.asesiId === activeCandidate?.asesiId &&
          (!activeSkema || s.skemaId === activeSkema.id)
      ) || submissions.find((s) => s.asesiId === activeCandidate?.asesiId),
    [submissions, activeCandidate, activeSkema]
  );

  const resolvedAsesor = useMemo(() => {
    const targetName =
      activeApl01?.direviewOlehAsesor ||
      activeApl01?.asesorTujuanNama ||
      activeJadwal?.asesorName ||
      (currentUser?.role === 'asesor' ? currentUser.name : asesorList[0]?.nama || 'Asesor Kompetensi');

    const matched = asesorList.find(
      (a) =>
        a.nama.toLowerCase() === targetName.toLowerCase() ||
        (activeApl01?.asesorTujuanId && a.id === activeApl01.asesorTujuanId)
    );
    return {
      asesorId: matched?.id || activeApl01?.asesorTujuanId || '',
      asesorName: matched?.nama || targetName,
      asesorEmail: matched?.email || ''
    };
  }, [activeApl01, activeJadwal, asesorList, currentUser]);

  const activeDocId = useMemo(
    () =>
      buildAk03DocId(
        activeCandidate?.asesiId || 'ASI_DEFAULT',
        activeSkema?.id || 'SKM_DEFAULT',
        activeJadwal?.id || selectedJadwalId || 'JDW_DEFAULT'
      ),
    [activeCandidate, activeSkema, activeJadwal, selectedJadwalId]
  );

  const buildFreshForm = (): AK03FeedbackData => {
    const today = new Date().toISOString().slice(0, 10);
    const items = buildDefaultKomponenItems();
    return {
      id: activeDocId,
      asesiId: sanitizeSafeId(activeCandidate?.asesiId || 'ASI_DEFAULT', 'ASI_DEFAULT'),
      asesiUid: firebaseUser?.uid || 'local-user',
      asesiEmail: firebaseUser?.email || activeCandidate?.email || currentUser?.email || '',
      asesiName: activeCandidate?.nama || currentUser?.name || 'Asesi',
      asesorId: resolvedAsesor.asesorId,
      asesorUid: '',
      asesorEmail: resolvedAsesor.asesorEmail,
      asesorName: resolvedAsesor.asesorName,
      skemaId: sanitizeSafeId(activeSkema?.id || 'SKM_DEFAULT', 'SKM_DEFAULT'),
      kodeSkema: activeSkema?.kodeSkema || '',
      namaSkema: activeSkema?.namaSkema || 'Skema Sertifikasi',
      jadwalId: sanitizeSafeId(activeJadwal?.id || selectedJadwalId || 'JDW_DEFAULT', 'JDW_DEFAULT'),
      kodeJadwal: activeJadwal?.kodeJadwal || 'JDW-LSP-01',
      namaJadwal: activeJadwal?.namaKegiatan || 'Uji Kompetensi',
      tuk: activeJadwal?.tuk || 'TUK Kampus UNINDRA',
      tanggalAsesmen: activeJadwal?.tanggalUji || today,
      komponenItems: items,
      yaCount: 0,
      tidakCount: 0,
      ratingKepuasan: 5,
      catatanTambahanAsesi: '',
      tandaTanganAsesi: activeApl01?.tandaTanganAsesi || '',
      tanggalTandaTanganAsesi: today,
      tanggapanAsesor: '',
      tandaTanganAsesor: '',
      tanggalTanggapanAsesor: '',
      status: 'Draft'
    };
  };

  const [formState, setFormState] = useState<AK03FeedbackData>(() => {
    return firestoreRecords[activeDocId] || loadLocalAk03(activeDocId) || buildFreshForm();
  });

  useEffect(() => {
    const fromCloud = firestoreRecords[activeDocId];
    const fromLocal = loadLocalAk03(activeDocId);
    if (fromCloud) {
      setFormState(fromCloud);
    } else if (fromLocal) {
      setFormState(fromLocal);
    } else {
      setFormState(buildFreshForm());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeDocId, firestoreRecords]);

  const existsInFirestore = Boolean(firestoreRecords[formState.id]);
  const isLockedForAsesi =
    formState.status === 'Dikirim Asesi' || formState.status === 'Ditindaklanjuti Asesor';

  const handleToggleKomponen = (itemId: string, hasil: 'Ya' | 'Tidak') => {
    if (isLockedForAsesi && currentUser?.role !== 'admin') return;
    setFormState((prev) => {
      const nextItems = prev.komponenItems.map((it) =>
        it.id === itemId ? { ...it, hasil } : it
      );
      return {
        ...prev,
        komponenItems: nextItems,
        yaCount: nextItems.filter((k) => k.hasil === 'Ya').length,
        tidakCount: nextItems.filter((k) => k.hasil === 'Tidak').length
      };
    });
  };

  const handleUpdateKomponenNote = (itemId: string, catatan: string) => {
    if (isLockedForAsesi && currentUser?.role !== 'admin') return;
    setFormState((prev) => ({
      ...prev,
      komponenItems: prev.komponenItems.map((it) =>
        it.id === itemId ? { ...it, catatan } : it
      )
    }));
  };

  const handleMarkAllYes = () => {
    if (isLockedForAsesi && currentUser?.role !== 'admin') return;
    setFormState((prev) => {
      const nextItems: AK03KomponenItem[] = prev.komponenItems.map((it) => ({
        ...it,
        hasil: 'Ya'
      }));
      return {
        ...prev,
        komponenItems: nextItems,
        yaCount: nextItems.length,
        tidakCount: 0
      };
    });
  };

  const executeSaveAsesiForm = async (submitFinal: boolean) => {
    const today = new Date().toISOString().slice(0, 10);
    const yaCount = formState.komponenItems.filter((k) => k.hasil === 'Ya').length;
    const tidakCount = formState.komponenItems.filter((k) => k.hasil === 'Tidak').length;

    const payload: AK03FeedbackData = {
      ...formState,
      asesiEmail:
        firebaseUser?.email ||
        formState.asesiEmail ||
        activeCandidate?.email ||
        currentUser?.email ||
        '',
      asesorId: resolvedAsesor.asesorId || formState.asesorId,
      asesorEmail: resolvedAsesor.asesorEmail || formState.asesorEmail,
      asesorName: resolvedAsesor.asesorName || formState.asesorName,
      yaCount,
      tidakCount,
      tanggalTandaTanganAsesi: formState.tanggalTandaTanganAsesi || today,
      status: submitFinal ? 'Dikirim Asesi' : 'Draft'
    };

    setIsSaving(true);
    try {
      if (firebaseUser) {
        const saved = await saveAK03FeedbackAsAsesi({
          data: payload,
          authUid: firebaseUser.uid,
          existsInFirestore
        });
        saveLocalAk03(saved);
        setFormState(saved);
        setLocalTick((t) => t + 1);
        showAlert(
          'success',
          submitFinal ? 'Umpan Balik Terkirim' : 'Draft Tersimpan',
          submitFinal
            ? 'Formulir FR.AK.03 Umpan Balik Asesi berhasil dikirim ke database dan siap ditindaklanjuti Asesor.'
            : 'Draft umpan balik berhasil disimpan ke database cloud.'
        );
      } else {
        saveLocalAk03(payload);
        setFormState(payload);
        setLocalTick((t) => t + 1);
        showAlert(
          'info',
          'Tersimpan di Penyimpanan Lokal',
          'Akun Google belum dihubungkan. Data disimpan lokal terlebih dahulu; hubungkan akun Google untuk sinkronisasi ke database cloud.'
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan umpan balik.';
      showAlert('error', 'Gagal Menyimpan', msg);
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveAsesiForm = (submitFinal: boolean) => {
    if (submitFinal) {
      const unanswered = formState.komponenItems.filter((k) => !k.hasil).length;
      if (unanswered > 0) {
        showAlert(
          'warning',
          'Komponen Belum Lengkap',
          `Masih terdapat ${unanswered} komponen FR.AK.03 yang belum dipilih Ya/Tidak.`
        );
        return;
      }
      if (!formState.tandaTanganAsesi) {
        showAlert(
          'warning',
          'Tanda Tangan Diperlukan',
          'Silakan bubuhkan dan simpan tanda tangan digital Asesi terlebih dahulu.'
        );
        return;
      }
      showAlert(
        'confirm',
        'Kirim Umpan Balik FR.AK.03?',
        'Setelah dikirim, jawaban tidak dapat diubah lagi oleh Asesi dan akan diteruskan ke Asesor/LSP.',
        {
          confirmText: 'Ya, Kirim Sekarang',
          cancelText: 'Periksa Kembali',
          onConfirm: () => {
            void executeSaveAsesiForm(true);
          }
        }
      );
      return;
    }

    void executeSaveAsesiForm(false);
  };

  const handleDeleteDraft = () => {
    if (formState.status !== 'Draft' && currentUser?.role !== 'admin') return;
    showAlert(
      'confirm',
      'Hapus Draft Umpan Balik?',
      'Data draft FR.AK.03 ini akan dihapus permanen.',
      {
        confirmText: 'Ya, Hapus',
        cancelText: 'Batal',
        onConfirm: async () => {
          try {
            if (firebaseUser && existsInFirestore) {
              await deleteAK03FeedbackFromFirestore(formState.id);
            }
            removeLocalAk03(formState.id);
            setFormState(buildFreshForm());
            setLocalTick((t) => t + 1);
            showAlert('success', 'Draft Dihapus', 'Draft umpan balik berhasil dihapus.');
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Gagal menghapus draft.';
            showAlert('error', 'Gagal Menghapus', msg);
          }
        }
      }
    );
  };

  // =========================================================
  // REVIEW & TINDAK LANJUT (ASESOR / ADMIN / PIMPINAN)
  // =========================================================
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedReviewId, setSelectedReviewId] = useState<string>('');
  const [asesorNoteDraft, setAsesorNoteDraft] = useState<string>('');
  const [asesorSigDraft, setAsesorSigDraft] = useState<string>('');
  const [isAcknowledging, setIsAcknowledging] = useState(false);

  const visibleReviewRecords = useMemo(() => {
    return allRecords.filter((rec) => {
      if (isAsesiRole && ownAsesiCandidate && rec.asesiId !== ownAsesiCandidate.asesiId) {
        return false;
      }
      if (filterStatus !== 'ALL' && rec.status !== filterStatus) return false;
      if (
        searchQuery.trim() &&
        !`${rec.asesiName} ${rec.namaSkema} ${rec.asesorName} ${rec.tuk || ''}`
          .toLowerCase()
          .includes(searchQuery.trim().toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [allRecords, isAsesiRole, ownAsesiCandidate, filterStatus, searchQuery]);

  const selectedReviewRecord = useMemo(
    () =>
      visibleReviewRecords.find((r) => r.id === selectedReviewId) ||
      visibleReviewRecords[0] ||
      null,
    [visibleReviewRecords, selectedReviewId]
  );

  useEffect(() => {
    if (selectedReviewRecord) {
      setAsesorNoteDraft(selectedReviewRecord.tanggapanAsesor || '');
      setAsesorSigDraft(selectedReviewRecord.tandaTanganAsesor || '');
    }
  }, [selectedReviewRecord]);

  const kpiStats = useMemo(() => {
    const source = isAsesiRole
      ? allRecords.filter((r) => !ownAsesiCandidate || r.asesiId === ownAsesiCandidate.asesiId)
      : allRecords;
    const total = source.length;
    const avgRating =
      total > 0
        ? (source.reduce((acc, r) => acc + (r.ratingKepuasan || 5), 0) / total).toFixed(1)
        : '0.0';
    const totalYa = source.reduce((acc, r) => acc + r.yaCount, 0);
    const totalTidak = source.reduce((acc, r) => acc + r.tidakCount, 0);
    const yaPercent =
      totalYa + totalTidak > 0 ? Math.round((totalYa / (totalYa + totalTidak)) * 100) : 0;
    const pendingFollowUp = source.filter((r) => r.status === 'Dikirim Asesi').length;
    const completedFollowUp = source.filter((r) => r.status === 'Ditindaklanjuti Asesor').length;
    return { total, avgRating, yaPercent, pendingFollowUp, completedFollowUp };
  }, [allRecords, isAsesiRole, ownAsesiCandidate]);

  const handleAcknowledgeAsesor = async () => {
    if (!selectedReviewRecord) return;
    if (!firebaseUser) {
      showAlert('warning', 'Login Diperlukan', 'Hubungkan akun Google terlebih dahulu untuk menindaklanjuti umpan balik.');
      return;
    }
    if (!asesorNoteDraft.trim()) {
      showAlert('warning', 'Catatan Kosong', 'Masukkan tanggapan atau catatan tindak lanjut Asesor terlebih dahulu.');
      return;
    }

    setIsAcknowledging(true);
    try {
      const updated = await acknowledgeAK03FeedbackAsAsesor({
        data: {
          ...selectedReviewRecord,
          tanggapanAsesor: asesorNoteDraft.trim(),
          tandaTanganAsesor: asesorSigDraft,
          tanggalTanggapanAsesor: new Date().toISOString().slice(0, 10)
        },
        authUid: firebaseUser.uid
      });
      saveLocalAk03(updated);
      setLocalTick((t) => t + 1);
      showAlert(
        'success',
        'Tindak Lanjut Tersimpan',
        `Umpan balik dari ${updated.asesiName} telah ditandai sebagai Ditindaklanjuti Asesor.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan tindak lanjut Asesor.';
      showAlert('error', 'Gagal Menyimpan', msg);
    } finally {
      setIsAcknowledging(false);
    }
  };

  const handleExportPdf = async (records: AK03FeedbackData[]) => {
    if (records.length === 0) return;
    setIsExportingPdf(true);
    try {
      await exportAk03Pdf(records);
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
                FR.AK.03 · BNSP
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                Tersinkronisasi Database Cloud
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-gray-900">
              FR.AK.03 — Umpan Balik & Catatan Asesmen Asesi
            </h2>
            <p className="text-xs text-gray-600">
              Formulir evaluasi mutu pelayanan dan objektivitas proses asesmen oleh Asesi, lengkap dengan rating kepuasan, tanda tangan digital, tindak lanjut Asesor, dan arsip PDF resmi BNSP.
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {firebaseUser ? (
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
                <Cloud className="w-4 h-4 text-emerald-600" />
                <span>Terhubung: {firebaseUser.email}</span>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleConnectGoogle}
                disabled={isConnectingAuth}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0D6EFD] hover:bg-blue-700 text-white text-xs font-bold shadow-sm transition-colors disabled:opacity-60"
              >
                <CloudOff className="w-4 h-4" />
                <span>
                  {isConnectingAuth ? 'Menghubungkan...' : 'Hubungkan Akun Google (Database)'}
                </span>
              </button>
            )}
          </div>
        </div>

        {firestoreError && (
          <div className="mt-3 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>Sinkronisasi database: {firestoreError}</span>
          </div>
        )}

        {/* KPI Cards */}
        <div className="mt-4 grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <span className="text-[11px] font-semibold text-slate-500">Total Umpan Balik</span>
            <p className="text-lg font-extrabold text-slate-900 mt-0.5">{kpiStats.total}</p>
          </div>
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200">
            <span className="text-[11px] font-semibold text-amber-800">Rata-rata Kepuasan</span>
            <p className="text-lg font-extrabold text-amber-950 mt-0.5 flex items-center gap-1">
              <span>{kpiStats.avgRating}</span>
              <Star className="w-4 h-4 fill-amber-400 text-amber-500" />
              <span className="text-xs font-normal text-amber-700">/ 5.0</span>
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200">
            <span className="text-[11px] font-semibold text-emerald-700">Indeks Respon "Ya"</span>
            <p className="text-lg font-extrabold text-emerald-950 mt-0.5">{kpiStats.yaPercent}%</p>
          </div>
          <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200">
            <span className="text-[11px] font-semibold text-blue-700">Status Tindak Lanjut</span>
            <p className="text-xs font-bold text-blue-950 mt-1">
              {kpiStats.pendingFollowUp} Menunggu · {kpiStats.completedFollowUp} Selesai
            </p>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mt-4 pt-4 border-t border-gray-100 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('form')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors ${
              activeTab === 'form'
                ? 'bg-[#0D6EFD] text-white shadow-sm'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            <MessageSquareHeart className="w-4 h-4" />
            <span>{isAsesiRole ? 'Isi Umpan Balik (FR.AK.03)' : 'Formulir Umpan Balik'}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('review')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors ${
              activeTab === 'review'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            <ClipboardList className="w-4 h-4" />
            <span>
              {isAsesiRole ? 'Riwayat Umpan Balik Saya' : 'Rekap & Tindak Lanjut Asesor'}
            </span>
            <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-white/20">
              {visibleReviewRecords.length}
            </span>
          </button>
        </div>
      </div>

      {/* =========================================================
          TAB 1: FORMULIR UMPAN BALIK FR.AK.03
         ========================================================= */}
      {activeTab === 'form' && (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5 space-y-5">
          {/* Identitas Sesi Asesmen */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs bg-slate-50 p-4 rounded-xl border border-slate-200">
            <div>
              <label className="block font-semibold text-gray-700 mb-1">
                Asesi / Peserta
              </label>
              {isAsesiRole ? (
                <div className="px-3 py-2 rounded-xl bg-white border border-gray-200 font-bold text-gray-900">
                  {activeCandidate?.nama || currentUser?.name}
                </div>
              ) : (
                <select
                  value={activeCandidate?.asesiId || ''}
                  onChange={(e) => setSelectedAsesiId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-gray-300 bg-white outline-none"
                >
                  {asesiCandidates.map((c) => (
                    <option key={c.asesiId} value={c.asesiId}>
                      {c.nama} ({c.asesiId})
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <label className="block font-semibold text-gray-700 mb-1">
                Skema Sertifikasi
              </label>
              <select
                value={activeSkema?.id || ''}
                onChange={(e) => setSelectedSkemaId(e.target.value)}
                disabled={isLockedForAsesi && currentUser?.role !== 'admin'}
                className="w-full px-3 py-2 rounded-xl border border-gray-300 bg-white outline-none disabled:bg-gray-100"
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
                Jadwal & Asesor Penguji
              </label>
              <select
                value={activeJadwal?.id || selectedJadwalId}
                onChange={(e) => setSelectedJadwalId(e.target.value)}
                disabled={isLockedForAsesi && currentUser?.role !== 'admin'}
                className="w-full px-3 py-2 rounded-xl border border-gray-300 bg-white outline-none disabled:bg-gray-100"
              >
                {jadwalList.length === 0 ? (
                  <option value="JDW-LSP-01">JDW-LSP-01 - Jadwal Reguler</option>
                ) : (
                  jadwalList.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.kodeJadwal} · {j.tanggalUji} ({j.asesorName})
                    </option>
                  ))
                )}
              </select>
              <p className="mt-1 text-[11px] text-gray-500">
                Asesor: <strong>{formState.asesorName}</strong> · TUK: {formState.tuk || '-'}
              </p>
            </div>
          </div>

          {/* Status & Action Toolbar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-3">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className={`px-3 py-1 rounded-full text-xs font-bold border ${
                  formState.status === 'Ditindaklanjuti Asesor'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : formState.status === 'Dikirim Asesi'
                      ? 'bg-blue-50 text-[#0D6EFD] border-blue-200'
                      : 'bg-amber-50 text-amber-700 border-amber-200'
                }`}
              >
                Status: {formState.status}
              </span>
              {isLockedForAsesi && (
                <span className="text-[11px] text-gray-600 flex items-center gap-1">
                  <Lock className="w-3.5 h-3.5 text-emerald-600" />
                  Umpan balik sudah dikirim dan terkunci untuk menjaga integritas.
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {(!isLockedForAsesi || currentUser?.role === 'admin') && (
                <button
                  type="button"
                  onClick={handleMarkAllYes}
                  className="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-bold flex items-center gap-1.5"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>Pilih Semua "Ya"</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => handleExportPdf([formState])}
                disabled={isExportingPdf}
                className="px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{isExportingPdf ? 'Mencetak...' : 'Cetak FR.AK.03 PDF'}</span>
              </button>
            </div>
          </div>

          {/* 10 Komponen Evaluasi BNSP FR.AK.03 - Desktop Table */}
          <div className="hidden md:block overflow-x-auto rounded-xl border border-gray-200">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-100 text-slate-800 font-bold">
                <tr>
                  <th className="p-3 w-12 text-center border-b border-gray-200">No</th>
                  <th className="p-3 border-b border-gray-200">Komponen Umpan Balik Asesmen</th>
                  <th className="p-3 w-40 text-center border-b border-gray-200">Hasil (Ya / Tidak)</th>
                  <th className="p-3 w-72 border-b border-gray-200">Catatan / Komentar Asesi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {formState.komponenItems.map((item) => (
                  <tr
                    key={item.id}
                    className={
                      item.hasil === 'Tidak' ? 'bg-rose-50/40' : 'bg-white hover:bg-slate-50/60'
                    }
                  >
                    <td className="p-3 text-center font-bold text-gray-700">{item.no}</td>
                    <td className="p-3 text-gray-800 leading-relaxed">{item.komponen}</td>
                    <td className="p-3">
                      <div className="flex items-center justify-center gap-2">
                        <button
                          type="button"
                          disabled={isLockedForAsesi && currentUser?.role !== 'admin'}
                          onClick={() => handleToggleKomponen(item.id, 'Ya')}
                          className={`px-3 py-1.5 rounded-lg border font-bold text-xs flex items-center gap-1 transition-colors ${
                            item.hasil === 'Ya'
                              ? 'bg-emerald-600 border-emerald-600 text-white'
                              : 'bg-white border-gray-300 text-gray-600 hover:bg-gray-50'
                          }`}
                        >
                          <ThumbsUp className="w-3 h-3" />
                          <span>Ya</span>
                        </button>
                        <button
                          type="button"
                          disabled={isLockedForAsesi && currentUser?.role !== 'admin'}
                          onClick={() => handleToggleKomponen(item.id, 'Tidak')}
                          className={`px-2.5 py-1.5 rounded-lg border font-bold text-xs flex items-center gap-1 transition-colors ${
                            item.hasil === 'Tidak'
                              ? 'bg-rose-600 border-rose-600 text-white'
                              : 'bg-white border-gray-300 text-gray-600 hover:bg-gray-50'
                          }`}
                        >
                          <ThumbsDown className="w-3 h-3" />
                          <span>Tidak</span>
                        </button>
                      </div>
                    </td>
                    <td className="p-3">
                      <input
                        type="text"
                        maxLength={400}
                        disabled={isLockedForAsesi && currentUser?.role !== 'admin'}
                        value={item.catatan}
                        onChange={(e) => handleUpdateKomponenNote(item.id, e.target.value)}
                        placeholder="Catatan opsional..."
                        className="w-full px-2.5 py-1.5 rounded-lg border border-gray-300 bg-white outline-none disabled:bg-gray-100"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* 10 Komponen Evaluasi - Mobile Cards */}
          <div className="md:hidden space-y-3">
            {formState.komponenItems.map((item) => (
              <div
                key={item.id}
                className={`p-3.5 rounded-xl border space-y-2.5 text-xs ${
                  item.hasil === 'Tidak'
                    ? 'border-rose-200 bg-rose-50/40'
                    : 'border-gray-200 bg-white'
                }`}
              >
                <div className="flex items-start gap-2">
                  <span className="px-2 py-0.5 rounded-md bg-slate-100 font-bold text-slate-700 shrink-0">
                    {item.no}
                  </span>
                  <p className="text-gray-800 font-medium leading-relaxed">{item.komponen}</p>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={isLockedForAsesi && currentUser?.role !== 'admin'}
                    onClick={() => handleToggleKomponen(item.id, 'Ya')}
                    className={`py-2 rounded-lg border font-bold flex items-center justify-center gap-1 ${
                      item.hasil === 'Ya'
                        ? 'bg-emerald-600 border-emerald-600 text-white'
                        : 'bg-white border-gray-300 text-gray-600'
                    }`}
                  >
                    <ThumbsUp className="w-3.5 h-3.5" />
                    <span>Ya</span>
                  </button>
                  <button
                    type="button"
                    disabled={isLockedForAsesi && currentUser?.role !== 'admin'}
                    onClick={() => handleToggleKomponen(item.id, 'Tidak')}
                    className={`py-2 rounded-lg border font-bold flex items-center justify-center gap-1 ${
                      item.hasil === 'Tidak'
                        ? 'bg-rose-600 border-rose-600 text-white'
                        : 'bg-white border-gray-300 text-gray-600'
                    }`}
                  >
                    <ThumbsDown className="w-3.5 h-3.5" />
                    <span>Tidak</span>
                  </button>
                </div>
                <input
                  type="text"
                  maxLength={400}
                  disabled={isLockedForAsesi && currentUser?.role !== 'admin'}
                  value={item.catatan}
                  onChange={(e) => handleUpdateKomponenNote(item.id, e.target.value)}
                  placeholder="Catatan / komentar opsional..."
                  className="w-full px-3 py-1.5 rounded-lg border border-gray-300 bg-white outline-none disabled:bg-gray-100"
                />
              </div>
            ))}
          </div>

          {/* Rating Kepuasan & Catatan Tambahan */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 pt-2">
            <div className="p-4 rounded-2xl border border-gray-200 bg-slate-50/70 space-y-3 text-xs">
              <label className="block font-bold text-gray-800">
                Penilaian Kepuasan Pelaksanaan Asesmen (1–5 Bintang)
              </label>
              <div className="flex items-center gap-2 flex-wrap">
                {[1, 2, 3, 4, 5].map((star) => {
                  const active = star <= formState.ratingKepuasan;
                  return (
                    <button
                      key={star}
                      type="button"
                      disabled={isLockedForAsesi && currentUser?.role !== 'admin'}
                      onClick={() =>
                        setFormState((prev) => ({ ...prev, ratingKepuasan: star }))
                      }
                      className={`p-2 rounded-xl border transition-all ${
                        active
                          ? 'bg-amber-50 border-amber-300 text-amber-500'
                          : 'bg-white border-gray-200 text-gray-300'
                      }`}
                    >
                      <Star className={`w-5 h-5 ${active ? 'fill-amber-400' : ''}`} />
                    </button>
                  );
                })}
                <span className="ml-1 font-bold text-amber-900">
                  {formState.ratingKepuasan}/5 ({RATING_LABELS[formState.ratingKepuasan] || 'Baik'})
                </span>
              </div>

              <div>
                <label className="block font-bold text-gray-800 mb-1">
                  Catatan / Saran Tambahan Asesi
                </label>
                <textarea
                  rows={3}
                  maxLength={2000}
                  disabled={isLockedForAsesi && currentUser?.role !== 'admin'}
                  value={formState.catatanTambahanAsesi || ''}
                  onChange={(e) =>
                    setFormState((prev) => ({
                      ...prev,
                      catatanTambahanAsesi: e.target.value
                    }))
                  }
                  placeholder="Tuliskan saran perbaikan atau apresiasi terhadap pelaksanaan uji kompetensi..."
                  className="w-full px-3 py-2 rounded-xl border border-gray-300 bg-white outline-none disabled:bg-gray-100"
                />
              </div>
            </div>

            <div className="p-4 rounded-2xl border border-gray-200 bg-white space-y-3 text-xs">
              <SignaturePad
                label="Tanda Tangan Digital Asesi"
                initialValue={formState.tandaTanganAsesi}
                onSave={(sig) =>
                  setFormState((prev) => ({
                    ...prev,
                    tandaTanganAsesi: sig,
                    tanggalTandaTanganAsesi: new Date().toISOString().slice(0, 10)
                  }))
                }
              />

              {formState.status === 'Ditindaklanjuti Asesor' && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1">
                  <p className="font-bold text-emerald-900 flex items-center gap-1">
                    <UserCheck className="w-4 h-4" />
                    Tindak Lanjut Asesor ({formState.tanggalTanggapanAsesor || '-'})
                  </p>
                  <p className="text-emerald-800">{formState.tanggapanAsesor || '-'}</p>
                </div>
              )}
            </div>
          </div>

          {/* Save / Submit Actions */}
          {(!isLockedForAsesi || currentUser?.role === 'admin') && (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-gray-100">
              <div>
                {formState.status === 'Draft' && (existsInFirestore || loadLocalAk03(formState.id)) && (
                  <button
                    type="button"
                    onClick={handleDeleteDraft}
                    className="px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold flex items-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Hapus Draft</span>
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => handleSaveAsesiForm(false)}
                  className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  <span>{isSaving ? 'Menyimpan...' : 'Simpan Draft'}</span>
                </button>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => handleSaveAsesiForm(true)}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Send className="w-4 h-4" />
                  <span>{isSaving ? 'Mengirim...' : 'Kirim Umpan Balik (Final)'}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* =========================================================
          TAB 2: REKAP & TINDAK LANJUT ASESOR / RIWAYAT ASESI
         ========================================================= */}
      {activeTab === 'review' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* List & Filter */}
          <div className="lg:col-span-4 bg-white rounded-2xl border border-gray-200 shadow-sm p-4 space-y-3 h-fit">
            <div className="flex items-center justify-between gap-2 border-b border-gray-100 pb-2.5">
              <h3 className="text-sm font-bold text-gray-900">
                Daftar Umpan Balik ({visibleReviewRecords.length})
              </h3>
              {visibleReviewRecords.length > 0 && (
                <button
                  type="button"
                  onClick={() => handleExportPdf(visibleReviewRecords)}
                  disabled={isExportingPdf}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 text-white text-[11px] font-bold flex items-center gap-1"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Arsip Massal</span>
                </button>
              )}
            </div>

            <div className="space-y-2 text-xs">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama asesi, skema, asesor..."
                  className="w-full pl-8 pr-3 py-2 rounded-xl border border-gray-300 outline-none"
                />
              </div>
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-300 bg-white outline-none"
              >
                <option value="ALL">Semua Status</option>
                <option value="Dikirim Asesi">Menunggu Tindak Lanjut (Dikirim Asesi)</option>
                <option value="Ditindaklanjuti Asesor">Sudah Ditindaklanjuti Asesor</option>
                <option value="Draft">Draft</option>
              </select>
            </div>

            {visibleReviewRecords.length === 0 ? (
              <div className="p-6 text-center bg-gray-50 rounded-xl border border-dashed border-gray-300 text-xs text-gray-500">
                Belum ada data Umpan Balik Asesi FR.AK.03 yang tercatat.
              </div>
            ) : (
              <div className="space-y-2 max-h-[600px] overflow-y-auto pr-1">
                {visibleReviewRecords.map((rec) => {
                  const selected = selectedReviewRecord?.id === rec.id;
                  return (
                    <button
                      key={rec.id}
                      type="button"
                      onClick={() => setSelectedReviewId(rec.id)}
                      className={`w-full text-left p-3 rounded-xl border text-xs space-y-1 transition-colors ${
                        selected
                          ? 'bg-blue-50 border-[#0D6EFD]'
                          : 'bg-white border-gray-200 hover:bg-gray-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-gray-900">{rec.asesiName}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                            rec.status === 'Ditindaklanjuti Asesor'
                              ? 'bg-emerald-50 text-emerald-700'
                              : rec.status === 'Dikirim Asesi'
                                ? 'bg-blue-50 text-[#0D6EFD]'
                                : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          {rec.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-gray-600 line-clamp-1">{rec.namaSkema}</p>
                      <div className="flex items-center justify-between text-[11px] text-gray-500 pt-0.5">
                        <span className="flex items-center gap-1 text-amber-700 font-semibold">
                          <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                          {rec.ratingKepuasan}/5
                        </span>
                        <span>
                          {rec.yaCount} Ya · {rec.tidakCount} Tidak
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Detail & Tindak Lanjut */}
          <div className="lg:col-span-8 bg-white rounded-2xl border border-gray-200 shadow-sm p-5 space-y-4">
            {!selectedReviewRecord ? (
              <div className="p-8 text-center text-xs text-gray-500">
                Pilih salah satu Umpan Balik Asesi di sebelah kiri untuk meninjau detail & melakukan tindak lanjut.
              </div>
            ) : (
              <>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-3">
                  <div>
                    <h3 className="text-sm font-bold text-gray-900">
                      Detail FR.AK.03 — {selectedReviewRecord.asesiName}
                    </h3>
                    <p className="text-xs text-gray-500 flex items-center gap-1.5 flex-wrap mt-0.5">
                      <span>{selectedReviewRecord.namaSkema}</span>
                      <span>·</span>
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        {selectedReviewRecord.tanggalAsesmen || '-'}
                      </span>
                      <span>·</span>
                      <span>Asesor: {selectedReviewRecord.asesorName}</span>
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleExportPdf([selectedReviewRecord])}
                    disabled={isExportingPdf}
                    className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold flex items-center gap-1.5 shrink-0"
                  >
                    <Download className="w-4 h-4" />
                    <span>Cetak FR.AK.03 PDF</span>
                  </button>
                </div>

                {/* Ringkasan Hasil Asesi */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
                    <span className="text-[11px] font-semibold text-amber-800">Kepuasan Asesi</span>
                    <p className="font-bold text-amber-950 mt-0.5">
                      {selectedReviewRecord.ratingKepuasan} / 5 ({RATING_LABELS[selectedReviewRecord.ratingKepuasan] || 'Baik'})
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                    <span className="text-[11px] font-semibold text-emerald-700">Respon Positif (Ya)</span>
                    <p className="font-bold text-emerald-950 mt-0.5">
                      {selectedReviewRecord.yaCount} dari {selectedReviewRecord.komponenItems.length} Komponen
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200">
                    <span className="text-[11px] font-semibold text-rose-700">Perlu Perhatian (Tidak)</span>
                    <p className="font-bold text-rose-950 mt-0.5">
                      {selectedReviewRecord.tidakCount} Komponen
                    </p>
                  </div>
                </div>

                {/* Rincian 10 Komponen */}
                <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                  {selectedReviewRecord.komponenItems.map((item) => (
                    <div
                      key={item.id}
                      className={`p-3 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                        item.hasil === 'Tidak'
                          ? 'bg-rose-50/60 border-rose-200'
                          : 'bg-slate-50/70 border-gray-200'
                      }`}
                    >
                      <div className="space-y-0.5 flex-1">
                        <p className="font-semibold text-gray-900">
                          {item.no}. {item.komponen}
                        </p>
                        {item.catatan && (
                          <p className="text-[11px] text-gray-600 italic">
                            Catatan Asesi: "{item.catatan}"
                          </p>
                        )}
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold flex items-center gap-1 shrink-0 w-fit ${
                          item.hasil === 'Ya'
                            ? 'bg-emerald-600 text-white'
                            : item.hasil === 'Tidak'
                              ? 'bg-rose-600 text-white'
                              : 'bg-gray-200 text-gray-700'
                        }`}
                      >
                        {item.hasil === 'Ya' ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : item.hasil === 'Tidak' ? (
                          <XCircle className="w-3 h-3" />
                        ) : null}
                        <span>{item.hasil || 'Belum Diisi'}</span>
                      </span>
                    </div>
                  ))}
                </div>

                {selectedReviewRecord.catatanTambahanAsesi && (
                  <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200 text-xs">
                    <strong className="text-blue-900">Catatan Tambahan Asesi:</strong>
                    <p className="text-blue-800 mt-0.5">
                      {selectedReviewRecord.catatanTambahanAsesi}
                    </p>
                  </div>
                )}

                {/* Panel Tindak Lanjut Asesor */}
                <div className="border-t border-gray-200 pt-4 space-y-3 text-xs">
                  {selectedReviewRecord.status === 'Ditindaklanjuti Asesor' ? (
                    <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-2">
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <span className="font-bold text-emerald-900 flex items-center gap-1.5">
                          <FileCheck2 className="w-4 h-4" />
                          Sudah Ditindaklanjuti Asesor ({selectedReviewRecord.tanggalTanggapanAsesor || '-'})
                        </span>
                      </div>
                      <p className="text-emerald-900">
                        {selectedReviewRecord.tanggapanAsesor || '-'}
                      </p>
                    </div>
                  ) : !isAsesiRole && !isPimpinanOrTuk && canAcknowledgeAsAsesor && selectedReviewRecord.status === 'Dikirim Asesi' ? (
                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                      <h4 className="font-bold text-gray-900 flex items-center gap-1.5">
                        <UserCheck className="w-4 h-4 text-[#0D6EFD]" />
                        Tindak Lanjut & Verifikasi Asesor
                      </h4>
                      <div>
                        <label className="block font-semibold text-gray-700 mb-1">
                          Tanggapan / Catatan Tindak Lanjut Asesor
                        </label>
                        <textarea
                          rows={2}
                          maxLength={2000}
                          value={asesorNoteDraft}
                          onChange={(e) => setAsesorNoteDraft(e.target.value)}
                          placeholder="Tuliskan tanggapan atau tindak lanjut atas umpan balik Asesi..."
                          className="w-full px-3 py-2 rounded-xl border border-gray-300 bg-white outline-none"
                        />
                      </div>

                      <SignaturePad
                        label="Tanda Tangan Digital Asesor"
                        initialValue={asesorSigDraft}
                        onSave={setAsesorSigDraft}
                      />

                      <button
                        type="button"
                        disabled={isAcknowledging}
                        onClick={handleAcknowledgeAsesor}
                        className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5 disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>
                          {isAcknowledging
                            ? 'Menyimpan Tindak Lanjut...'
                            : 'Simpan & Tandai Sudah Ditindaklanjuti'}
                        </span>
                      </button>
                    </div>
                  ) : (
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900">
                      Status saat ini: <strong>{selectedReviewRecord.status}</strong>.{' '}
                      {selectedReviewRecord.status === 'Draft'
                        ? 'Menunggu Asesi mengirimkan formulir final.'
                        : 'Menunggu tindak lanjut dari Asesor penguji.'}
                    </div>
                  )}
                </div>
              </>
            )}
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

export const AK03UmpanBalikForm: React.FC<AK03UmpanBalikFormProps> = (props) => (
  <AK03ErrorBoundary>
    <AK03UmpanBalikContent {...props} />
  </AK03ErrorBoundary>
);
